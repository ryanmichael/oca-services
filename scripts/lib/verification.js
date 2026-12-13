'use strict';

/**
 * Verification completeness — the pure half of scripts/verification-report.js.
 *
 * THE QUESTION. Of what the choir sings at each major service, how much has a
 * director's source confirmed? Not "do we print what is on the sheet" — that
 * is scripts/choir-packet-diff.js, read from the sheet's side. This reads from
 * the RENDER's side, so a part no sheet ever carries shows up as unchecked
 * instead of being invisible.
 *
 * WHAT COUNTS AS CHECKED. Two kinds of evidence, nothing inferred:
 *   1. a block choir-packet-diff matched on a weekly sheet at its verbatim
 *      threshold (letter dice ≥ 0.92) AND with no word differing
 *      (scripts/lib/word-hunks.js). Dice alone let "hast"/"has" through: of 111
 *      verbatim matches on 2026-12-11 only 80 were word-for-word;
 *   2. a hand entry in audit/verification/<parish>.json citing a source the
 *      packets never carry (the parish choir book).
 *
 * HOW A CHECK CARRIES TO OTHER DATES. Evidence is keyed by the block's TEXT
 * (sha of folded letters) within (service family, section, kind). The same
 * resurrection sticheron on every Tone 4 Saturday is one check; the same text
 * in a DIFFERENT section is not.
 *
 * WHAT IS REMEMBERED (step 2). audit/verification/<parish>.ledger.json, written
 * only by `--record`, holds the hash each confirmed SLOT had when it was
 * confirmed — a slot is (family, render date, block id), i.e. a structure
 * position, not a label. When the text at a recorded slot later changes and no
 * sheet confirms the new text, it is "changed since checked": flagged, never
 * silently dropped to "never checked", and never a gate. Hand entries get the
 * same treatment against the hashes recorded for them, and a hand entry tied
 * to a variant pick is RESET when the parish's pick changes.
 *
 * Pure: no fs, no network. Tested by test/verification.test.js.
 */

const crypto = require('crypto');

const STATES = ['ok', 'diff', 'recheck', 'part', 'none', 'na'];
const STATE_LABEL = {
  // 'diff': choir-packet-diff found the text on the sheet but could not confirm
  // it word for word — real wording ("hast"/"has") as often as OCR noise on
  // music pages (the hand-confirmed Steadfast Protectress scores 0.63–0.73
  // weekly). Not called a defect; it asks a person to read the sheet.
  ok: 'Checked', diff: 'Seen, wording unconfirmed', recheck: 'Changed since checked',
  part: 'Partly checked', none: 'Never checked', na: 'Not measured',
};
// Best evidence first. A fresh sheet match outranks a stale record.
const RANK = { ok: 0, diff: 1, recheck: 2, none: 3, na: 4 };
const COUNTS_AS_CHECKED = new Set(['checked', 'abridged', 'approved']);
const HAND_STATUSES = new Set([...COUNTS_AS_CHECKED, 'pick']);

const CLASSES = {
  'sat-great-vespers': { label: 'Saturday Great Vespers', short: 'Great Vespers', family: 'vespers', unit: 'Saturdays' },
  'wed-daily-vespers': { label: 'Wednesday Daily Vespers', short: 'Daily Vespers', family: 'vespers', unit: 'Wednesdays' },
  'sun-liturgy':       { label: 'Sunday Divine Liturgy', short: 'Divine Liturgy', family: 'liturgy', unit: 'Sundays' },
  'feast-liturgy':     { label: 'Great-feast Liturgy', short: 'Divine Liturgy', family: 'liturgy', unit: 'feasts' },
};
const KINDS = ['fixed', 'tone', 'saint', 'season', 'feast'];

// Choir-sung only: litany responses are too short to measure and reader parts
// never appear on a choir sheet. Both are stated on the report, not hidden.
const LITANY = /Litan/;
const SEASONAL = new Set(['preLenten', 'greatLent', 'holyWeek', 'brightWeek', 'pentecostarion']);
const LIT_PROPER_SECTIONS = new Set(['Troparia', 'Kontakia', 'Prokeimenon', 'Alleluia', 'Communion Hymn',
                                     'Third Antiphon', 'Dismissal Troparia']);
const KONTAKION_THEOTOKION = /^(Steadfast Protectress|O Protection of Christians|O Protectress of Christians)/i;

const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]+/g, '');
const textKey = (s) => crypto.createHash('sha256').update(letters(s)).digest('hex').slice(0, 16);

/** Is this block choir-sung content the report is about? */
function inScope(b) {
  if (!b || b.type === 'rubric') return false;
  if (!['choir', 'all'].includes(b.speaker)) return false;
  if (LITANY.test(b.section || '')) return false;
  return letters(b.text).length > 0;
}

/** Could choir-packet-diff have matched this block at all? (Mirrors its pool.) */
const scorable = (b) => b.type === 'hymn' && String(b.text || '').length > 40;

/**
 * Which book a block comes from: fixed / tone / saint / season / feast.
 * ctx: { cls, season, rubric } — `rubric` is the nearest preceding rubric in
 * the same section (the Liturgy labels its troparia that way). Liturgy blocks
 * have carried `source` too since 2026-12-13, but this classifier was built and
 * baselined on position + rubric and still reads those, not the tag.
 */
function classify(b, ctx) {
  const fam = CLASSES[ctx.cls].family;
  const seasonal = SEASONAL.has(ctx.season);
  if (fam === 'vespers') {
    switch (b.source) {
      case 'octoechos': return 'tone';
      case 'menaion': return 'saint';
      case 'triodion': case 'pentecostarion': return 'season';
      case 'feast': return 'feast';
      default: return 'fixed';
    }
  }
  const s = b.section, id = b.id || '', rub = ctx.rubric || '';
  // A Great Feast sings its own antiphons (Nativity: "I will give thanks unto
  // Thee"), its own entrance hymn and its megalynarion in place of "It Is
  // Truly Meet"; only "Only-begotten Son" stays from the ordinary.
  if (ctx.cls === 'feast-liturgy' && id !== 'only-begotten-son' &&
      /^((First|Second|Third) Antiphon|Entrance Hymn|Hymn to the Theotokos)$/.test(s)) return 'feast';
  if (!LIT_PROPER_SECTIONS.has(s)) return 'fixed';
  if (s === 'Third Antiphon' && /^beat-(open|v\d)/.test(id)) return 'fixed';
  if (s === 'Kontakia' && KONTAKION_THEOTOKION.test(String(b.text || '').trim())) return 'fixed';
  if ((s === 'Troparia' || s === 'Kontakia') && /Patron of the Temple/i.test(rub)) return 'fixed';
  if (ctx.cls === 'feast-liturgy') return 'feast';
  // The Paschal-season troparia/kontakia sung at the dismissal (Thomas Sunday's
  // "From the sealed tomb") are the season's, not part of the ordinary.
  if (s === 'Dismissal Troparia') return seasonal ? 'season' : 'saint';
  if (s === 'Troparia' || s === 'Kontakia') {
    if (/of the Resurrection/i.test(rub)) return 'tone';
    return seasonal || /Pascha/i.test(rub) ? 'season' : 'saint';
  }
  if (s === 'Prokeimenon' || s === 'Alleluia') {
    if (/^prok-2/.test(id)) return 'saint';
    return seasonal ? 'season' : 'tone';
  }
  if (s === 'Communion Hymn') {
    if (id === 'ch-text') return seasonal ? 'season' : 'fixed';
    return 'saint';
  }
  if (s === 'Third Antiphon') return seasonal ? 'season' : 'tone';
  return 'fixed';
}

/** Walk a render's blocks, yielding in-scope blocks with kind and rubric context. */
function scopedBlocks(blocks, ctx) {
  const out = [];
  let rubric = '', section = null;
  (blocks || []).forEach((b, pos) => {
    if (b.section !== section) { section = b.section; rubric = ''; }
    if (b.type === 'rubric') { rubric = b.text || ''; return; }
    if (!inScope(b)) return;
    out.push({ id: b.id, section: b.section, pos, text: b.text, key: textKey(b.text),
               scorable: scorable(b), kind: classify(b, { ...ctx, rubric }) });
  });
  return out;
}

const ledgerKey = (family, b) => `${family}|${b.section}|${b.kind}|${b.key}`;
const minDate = (a, b) => (!a ? b : a < b ? a : b);
const best = (...states) => states.filter(Boolean).sort((a, b) => RANK[a] - RANK[b])[0];

/**
 * What one detail row of choir-packet-diff proves about the block it matched.
 * Verbatim with no word hunks → ok. Anything else located → diff. A verbatim
 * row WITHOUT a hunks array (an older packet-diff) proves nothing word-level,
 * so it is diff, not ok — fail toward unchecked.
 */
function verdictOf(d) {
  if (d.verdict === 'verbatim') return Array.isArray(d.hunks) && d.hunks.length === 0 ? 'ok' : 'diff';
  if (d.verdict === 'located') return 'diff';
  return null;
}

/**
 * The ledger: what the sheets confirmed, keyed by (family, section, kind, text).
 * `sheets` is choir-packet-diff's --detail-json `sheets`; `renderOf(sheet)`
 * returns { family, blocks } — the in-scope blocks of the render that sheet
 * was aligned to. Each entry keeps the evidence behind its state: the sheet,
 * and for a word-level difference the differing words.
 */
function buildLedger(sheets, renderOf) {
  const ledger = new Map();
  for (const sh of sheets) {
    const byId = new Map();
    for (const d of sh.detail || []) {
      const v = d.matched && verdictOf(d);
      if (!v) continue;
      const prev = byId.get(d.matched);
      if (!prev || RANK[v] < RANK[prev.state] || (v === prev.state && (d.vscore || 0) > (prev.vscore || 0)))
        byId.set(d.matched, { state: v, vscore: d.vscore || 0, hunks: d.hunks || [] });
    }
    const r = renderOf(sh);
    if (!r) continue;
    for (const b of r.blocks) {
      const ev = byId.get(b.id);
      if (!ev) continue;
      const k = ledgerKey(r.family, b);
      const cur = ledger.get(k);
      const first = minDate(cur?.first, sh.date);
      if (!cur || RANK[ev.state] < RANK[cur.state] || (ev.state === cur.state && ev.vscore > cur.vscore)) {
        ledger.set(k, { state: ev.state, first, sheet: sh.name, vscore: ev.vscore, hunks: ev.state === 'ok' ? [] : ev.hunks,
                        section: b.section, kind: b.kind, text: b.text });
      } else {
        cur.first = first;
      }
    }
  }
  return ledger;
}

/** One block's state: fresh sheet evidence, else a stale record, else none / na. */
function blockState(ledger, family, b, recheckKeys) {
  const hit = ledger.get(ledgerKey(family, b));
  if (hit) return hit.state;
  if (recheckKeys && recheckKeys.has(ledgerKey(family, b))) return 'recheck';
  return b.scorable ? 'none' : 'na';
}

/**
 * Many states → one. All checked → ok. Any text changed since checked →
 * recheck, whatever else is there: it is the one warning the report exists
 * to surface, and averaging it into "partly" hid it (falsified 2026-12-11).
 * All seen but some unconfirmed → diff; any seen → part; else none.
 */
function aggregate(states) {
  const m = states.filter(s => s !== 'na');
  if (!m.length) return 'na';
  if (m.every(s => s === 'ok')) return 'ok';
  if (m.includes('recheck')) return 'recheck';
  if (m.every(s => s === 'ok' || s === 'diff')) return 'diff';
  if (m.some(s => s !== 'none')) return 'part';
  return 'none';
}

// ── the recorded slots (step 2) ───────────────────────────────────────────

const slotId = (s) => `${s.family}|${s.date}|${s.id}`;

/**
 * Slots this run confirmed word for word, from the sheets.
 * renderOf(sheet) → { family, cls, date, blocks }.
 */
function confirmedSlots(sheets, renderOf, ledger) {
  const out = [];
  for (const sh of sheets) {
    const r = renderOf(sh);
    if (!r) continue;
    const ids = new Set((sh.detail || []).filter(d => d.matched && verdictOf(d) === 'ok').map(d => d.matched));
    for (const b of r.blocks) {
      if (!ids.has(b.id) || ledger.get(ledgerKey(r.family, b))?.state !== 'ok') continue;
      out.push({ family: r.family, cls: r.cls, date: r.date, id: b.id, section: b.section, kind: b.kind,
                 hash: b.key, sheet: sh.name, checkedOn: sh.date });
    }
  }
  return out;
}

/**
 * Merge this run's confirmations into the recorded slots. Append-only in
 * spirit: a slot NOT confirmed this run keeps its old record (a sheet that
 * stops matching is exactly what the record is for). A slot confirmed with a
 * new text takes the new hash.
 */
function mergeSlots(recorded, fresh) {
  const m = new Map((recorded || []).map(s => [slotId(s), s]));
  for (const s of fresh) {
    const old = m.get(slotId(s));
    if (!old || old.hash !== s.hash) m.set(slotId(s), s);
  }
  return [...m.values()].sort((a, b) => slotId(a).localeCompare(slotId(b)));
}

/**
 * Recorded slots whose text has changed in the current render.
 * blocksAt(family, date) → in-scope blocks of that render (or null).
 * Returns [{ slot, now: block | null }] — now null when the slot is gone.
 */
function changedSlots(recorded, blocksAt) {
  const out = [];
  for (const s of recorded || []) {
    const blocks = blocksAt(s.family, s.date);
    if (!blocks) continue;                             // render failed: say nothing, not "changed"
    const now = blocks.find(b => b.id === s.id) || null;
    if (!now || now.key !== s.hash) out.push({ slot: s, now });
  }
  return out;
}

// ── hand entries ──────────────────────────────────────────────────────────

/** Stable identity of a hand entry; re-attesting (a new checkedOn) makes a new one. */
const handId = (e) => `${e.section}|${e.incipit || ''}|${e.checkedOn}`;

/**
 * Did the parish change the variant pick a hand entry was checked as?
 * picks: { variantKey: variantId } — the parish's current picks.
 */
function variantReset(e, picks) {
  if (!e.variant) return null;
  const [k, id] = e.variant.split('/');
  const now = picks ? picks[k] : undefined;
  return now === id ? null : `reset: checked as ${e.variant}; the parish pick is now ${k}/${now || '(base text)'}`;
}

/**
 * What hand entry `e` says about block `b` of class `cls`, or null if the
 * entry does not speak for it.
 *
 * `e._src` (set by the report from the entry's `transcript` or `variant`) is
 * the letters of the source as transcribed in the repo. With it, the entry
 * covers a block only if the block's text appears IN that transcription — so a
 * section whose texts change with the season (Tyler's "Liturgy #2" from 11-29)
 * is credited only for the texts the cited source holds. Found 2026-12-11:
 * without it, recording the First Antiphon entry attested 38 texts, festal and
 * Liturgy #2 antiphons included, that the choir book never had. Texts under 16
 * letters ("Amen.") never count as contained: any long source "holds" them.
 *
 * `recorded` ({ texts: [hash], ids: { "cls|blockId": [firstDate, lastDate] },
 * recordedOn }) is what --record saw this entry cover. It turns an edit into
 * "changed since checked" instead of silently "never checked":
 *   - contained, but a hash not recorded → the transcription itself was edited;
 *   - NOT contained, at a block id the entry covered on dates spanning this
 *     one → something else in the cascade overrode a checked text.
 * A changed variant pick resets the entry for every text in its section.
 */
const MIN_CONTAINED = 16;
function handCoverage(e, cls, b, date, recorded, picks) {
  if (b.kind !== 'fixed' || e.section !== b.section || !e.services.includes(cls)) return null;
  const t = letters(b.text);
  if (e.incipit && !t.startsWith(letters(e.incipit))) return null;
  const reset = variantReset(e, picks);
  if (reset) return { state: 'none', note: reset };
  const contained = e._src === undefined || (t.length >= MIN_CONTAINED && e._src.includes(t));
  if (contained) {
    if (!COUNTS_AS_CHECKED.has(e.status)) return { state: 'none', note: 'parish pick, not compared with a source' };
    if (recorded && !recorded.texts.includes(b.key))
      return { state: 'recheck', note: `the text differs from what was recorded ${recorded.recordedOn} (checked ${e.checkedOn})` };
    return { state: 'ok', note: '' };
  }
  const span = recorded?.ids?.[`${cls}|${b.id}`];
  if (span && COUNTS_AS_CHECKED.has(e.status) && date >= span[0] && date <= span[1])
    return { state: 'recheck', note: `no longer the text of ${e.source} (checked ${e.checkedOn}, recorded ${recorded.recordedOn})` };
  return null;
}

/** Validate the hand-evidence file; returns a list of problems (empty = ok). */
function validateEvidence(ev) {
  const p = [];
  if (!ev || !Array.isArray(ev.entries)) return ['`entries` must be an array'];
  const ids = new Set();
  ev.entries.forEach((e, i) => {
    const at = `entries[${i}] (${e.section || '?'})`;
    if (!Array.isArray(e.services) || !e.services.length) p.push(`${at}: services must be a non-empty array`);
    else e.services.forEach(s => { if (!CLASSES[s]) p.push(`${at}: unknown service class "${s}"`); });
    if (!e.section) p.push(`${at}: section is required`);
    if (!HAND_STATUSES.has(e.status)) p.push(`${at}: status "${e.status}" is not one of ${[...HAND_STATUSES].join(', ')}`);
    if (!e.citation || String(e.citation).length < 20) p.push(`${at}: a citation is required`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.checkedOn || '')) p.push(`${at}: checkedOn must be YYYY-MM-DD`);
    if (e.incipit !== undefined && (typeof e.incipit !== 'string' || letters(e.incipit).length < 8))
      p.push(`${at}: incipit must be the text's opening words (8+ letters)`);
    if (e.variant !== undefined && !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(e.variant))
      p.push(`${at}: variant must be "<library key>/<variant id>"`);
    if (e.status === 'pick' && !e.variant) p.push(`${at}: a "pick" entry must name its variant`);
    if (e.transcript !== undefined) {
      const refs = Array.isArray(e.transcript) ? e.transcript : [e.transcript];
      if (!refs.length || !refs.every(r => typeof r === 'string' && /^[\w./-]+\.json#[\w.-]+$/.test(r) && !r.includes('..')))
        p.push(`${at}: transcript must be "<repo path>.json#<key>" (or a list of them)`);
    }
    const id = handId(e);
    if (ids.has(id)) p.push(`${at}: duplicate entry (same section, incipit and checkedOn)`);
    ids.add(id);
  });
  return p;
}

// ── word differences, as read by a person ─────────────────────────────────

// A hunk side longer than this is a passage the sheet carries and we do not
// (or the reverse) — name its start, not the whole passage.
const HUNK_WORDS = 10;
/** Word hunks (scripts/lib/word-hunks.js) as one line: deduplicated, capped. */
function hunkText(hunks) {
  const side = (w) => (w.length ? (w.length > HUNK_WORDS ? `${w.slice(0, HUNK_WORDS).join(' ')}… (${w.length} words)` : w.join(' ')) : '—');
  const all = [...new Set(hunks.map(h => `“${side(h.sheet)}” where we print “${side(h.ours)}”`))];
  return all.slice(0, 4).join('; ') + (all.length > 4 ? `; and ${all.length - 4} more` : '');
}

// ── the pre-service prompt (step 3) ───────────────────────────────────────

/** The first words of a text, to find it by on a sheet. */
function incipit(text, words = 8) {
  const w = String(text || '').replace(/\s+/g, ' ').trim().split(' ');
  return w.slice(0, words).join(' ') + (w.length > words ? '…' : '');
}

const isoAdd = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// What a person should do about each state, most urgent first. 'diff' is a
// sheet that differs; 'recheck' is a text WE changed after it was checked.
const PROMPT_ORDER = ['recheck', 'diff', 'none', 'part'];
const PROMPT_HEAD = {
  recheck: 'Changed since it was checked — compare it again',
  diff: 'A sheet shows different words — read the sheet',
  none: 'Never checked — compare it with the sheet before the service',
  part: 'Partly checked',
};

/**
 * The next `days` days' services (from the report's `upcoming`, which runs
 * 14 days) and, for each, every part a director's source has not confirmed,
 * grouped by what to do about it. Fixed parts never checked are kept apart:
 * they are the same every week and would drown the week's propers.
 */
function preServicePrompt(upcoming, asOf, days) {
  const to = isoAdd(asOf, days - 1);
  const counts = { services: 0, recheck: 0, diff: 0, none: 0, part: 0, fixedNever: 0 };
  const services = upcoming.filter(u => u.date >= asOf && u.date <= to).map(u => {
    const groups = Object.fromEntries(PROMPT_ORDER.map(k => [k, []]));
    for (const p of u.parts) if (groups[p.state]) groups[p.state].push(p);
    // A fixed text in a section that also has changing parts (the patron's
    // troparion among the day's troparia) is named by its first words.
    const changing = new Set(u.parts.map(p => p.section));
    const fixedNever = [];
    for (const f of u.fixedTodo || []) {
      if (f.state === 'none') fixedNever.push(changing.has(f.section) && f.incipit ? `${f.section} (“${f.incipit}”)` : f.section);
      else if (groups[f.state]) groups[f.state].push({ section: f.section, kind: 'fixed', state: f.state, note: '', incipit: f.incipit || '' });
    }
    counts.services++;
    for (const k of PROMPT_ORDER) counts[k] += groups[k].length;
    counts.fixedNever += fixedNever.length;
    return { cls: u.cls, date: u.date, label: CLASSES[u.cls].label, day: u.label, packet: u.packet,
             checked: u.parts.filter(p => p.state === 'ok').length, parts: u.parts.length, groups, fixedNever };
  });
  return { from: asOf, to, days, services, counts };
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The prompt as Markdown — read in a terminal or pasted into a message. */
function promptText(pr, { parish = '', asOf = pr.from, report = '' } = {}) {
  const L = [];
  L.push(`# Before the services of the next ${pr.days} days`);
  L.push(`${parish ? `${parish} · ` : ''}${pr.from} to ${pr.to} · as of ${asOf}`);
  L.push('');
  if (!pr.services.length) L.push('No Saturday Great Vespers, Wednesday Daily Vespers, Sunday or Great-feast Liturgy in this window.');
  for (const s of pr.services) {
    const wd = WEEKDAY[new Date(`${s.date}T12:00:00Z`).getUTCDay()];
    L.push(`## ${wd} ${s.date} · ${s.label} — ${s.packet ? 'packet in hand' : 'no packet yet'}`);
    if (s.day) L.push(s.day);
    L.push(`${s.checked} of ${s.parts} changing parts checked word for word.`);
    for (const k of PROMPT_ORDER) {
      const g = s.groups[k];
      if (!g.length) continue;
      L.push('');
      L.push(`**${PROMPT_HEAD[k]}:**`);
      for (const p of g) {
        L.push(`- ${p.section} (${p.kind})${p.incipit ? ` — “${p.incipit}”` : ''}`);
        if (p.note && k !== 'none') L.push(`  ${p.note}`);
      }
    }
    if (s.fixedNever.length) {
      L.push('');
      L.push(`Fixed parts no source has confirmed (the same every week): ${s.fixedNever.join(', ')}.`);
    }
    if (!PROMPT_ORDER.some(k => s.groups[k].length) && !s.fixedNever.length) L.push('Everything in it has been checked.');
    L.push('');
  }
  const c = pr.counts;
  L.push('---');
  L.push(`${c.services} services · ${c.none} parts never checked · ${c.recheck} changed since checked · ` +
         `${c.diff} where a sheet shows different words · ${c.part} partly checked · ${c.fixedNever} fixed parts never confirmed`);
  if (report) L.push(`Full report: ${report}`);
  L.push('A list to read, not a gate: nothing here blocks a push or a service.');
  return L.join('\n') + '\n';
}

module.exports = {
  STATES, STATE_LABEL, RANK, CLASSES, KINDS, COUNTS_AS_CHECKED,
  letters, textKey, inScope, scorable, classify, scopedBlocks, verdictOf,
  buildLedger, ledgerKey, blockState, aggregate, best,
  slotId, confirmedSlots, mergeSlots, changedSlots,
  handId, handCoverage, variantReset, validateEvidence,
  hunkText, incipit, preServicePrompt, promptText,
};
