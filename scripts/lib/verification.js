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
 * WHAT COUNTS AS CHECKED. Exactly two kinds of evidence, nothing inferred:
 *   1. a block that choir-packet-diff matched on a weekly sheet (its own
 *      calibrated matcher: located ≥ 0.55, verbatim ≥ 0.92) — there is no
 *      second matcher here to drift from that one;
 *   2. a hand entry in audit/verification/<parish>.json citing a source the
 *      packets never carry (the parish choir book).
 *
 * HOW A CHECK CARRIES TO OTHER DATES. Evidence is keyed by the block's TEXT
 * (sha of folded letters) within (service family, section, kind). The same
 * resurrection sticheron on every Tone 4 Saturday is one check; the same text
 * in a DIFFERENT section is not. An edited text gets a new key and is
 * unchecked again until a sheet confirms it.
 *
 * Pure: no fs, no network. Tested by test/verification.test.js.
 */

const crypto = require('crypto');

const STATES = ['ok', 'diff', 'part', 'none', 'na'];
const STATE_LABEL = {
  // 'diff' is choir-packet-diff's "located, not verbatim": the text was found on
  // the sheet but its letters agree only 0.55–0.92. That is OCR noise on music
  // pages as often as a real wording change (the hand-confirmed Steadfast
  // Protectress scores 0.63–0.73 weekly), so it is NOT called a defect — it is
  // the one state that asks for a person to read the sheet.
  ok: 'Checked', diff: 'Seen, wording unconfirmed', part: 'Partly checked',
  none: 'Never checked', na: 'Not measured',
};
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
const LIT_PROPER_SECTIONS = new Set(['Troparia', 'Kontakia', 'Prokeimenon', 'Alleluia', 'Communion Hymn', 'Third Antiphon']);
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
 * the same section (the Liturgy labels its troparia that way and carries no
 * `source`; Vespers blocks carry `source`).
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
  if (!LIT_PROPER_SECTIONS.has(s)) return 'fixed';
  if (s === 'Third Antiphon' && /^beat-(open|v\d)/.test(id)) return 'fixed';
  if (s === 'Kontakia' && KONTAKION_THEOTOKION.test(String(b.text || '').trim())) return 'fixed';
  if ((s === 'Troparia' || s === 'Kontakia') && /Patron of the Temple/i.test(rub)) return 'fixed';
  if (ctx.cls === 'feast-liturgy') return 'feast';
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

/** ok > diff — the best evidence a text has ever had. */
const better = (a, b) => (!a ? b : !b ? a : (a === 'ok' || b === 'ok') ? 'ok' : 'diff');

/**
 * The ledger: what the sheets confirmed, keyed by (family, section, kind, text).
 * `sheets` is choir-packet-diff's --detail-json `sheets`; `renderOf(sheet)`
 * returns the in-scope blocks of the render that sheet was aligned to.
 */
function buildLedger(sheets, renderOf) {
  const ledger = new Map();
  for (const sh of sheets) {
    const verdict = new Map();
    for (const d of sh.detail || []) {
      if (!d.matched) continue;
      if (d.verdict === 'verbatim') verdict.set(d.matched, 'ok');
      else if (d.verdict === 'located' && verdict.get(d.matched) !== 'ok') verdict.set(d.matched, 'diff');
    }
    const r = renderOf(sh);
    if (!r) continue;
    for (const b of r.blocks) {
      const v = verdict.get(b.id);
      if (!v) continue;
      const k = ledgerKey(r.family, b);
      ledger.set(k, { state: better(ledger.get(k)?.state, v), first: minDate(ledger.get(k)?.first, sh.date) });
    }
  }
  return ledger;
}
const ledgerKey = (family, b) => `${family}|${b.section}|${b.kind}|${b.key}`;
const minDate = (a, b) => (!a ? b : a < b ? a : b);

/** One block's state from the ledger. Unscorable blocks are 'na', never 'none'. */
function blockState(ledger, family, b) {
  const hit = ledger.get(ledgerKey(family, b));
  if (hit) return hit.state;
  return b.scorable ? 'none' : 'na';
}

/**
 * Many states → one. All checked → ok; all seen but some in other words →
 * diff; any seen → part; nothing measurable → na.
 */
function aggregate(states) {
  const m = states.filter(s => s !== 'na');
  if (!m.length) return 'na';
  if (m.every(s => s === 'ok')) return 'ok';
  if (m.every(s => s === 'ok' || s === 'diff')) return 'diff';
  if (m.some(s => s === 'ok' || s === 'diff' || s === 'part')) return 'part';
  return 'none';
}

/** Validate the hand-evidence file; returns a list of problems (empty = ok). */
function validateEvidence(ev) {
  const p = [];
  if (!ev || !Array.isArray(ev.entries)) return ['`entries` must be an array'];
  ev.entries.forEach((e, i) => {
    const at = `entries[${i}] (${e.section || '?'})`;
    if (!Array.isArray(e.services) || !e.services.length) p.push(`${at}: services must be a non-empty array`);
    else e.services.forEach(s => { if (!CLASSES[s]) p.push(`${at}: unknown service class "${s}"`); });
    if (!e.section) p.push(`${at}: section is required`);
    if (!HAND_STATUSES.has(e.status)) p.push(`${at}: status "${e.status}" is not one of ${[...HAND_STATUSES].join(', ')}`);
    if (!e.citation || String(e.citation).length < 20) p.push(`${at}: a citation is required`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.checkedOn || '')) p.push(`${at}: checkedOn must be YYYY-MM-DD`);
  });
  return p;
}

/** Hand entries as a map "cls|section" → entry. */
function handIndex(ev) {
  const m = new Map();
  for (const e of ev.entries || []) for (const c of e.services) m.set(`${c}|${e.section}`, e);
  return m;
}
const handState = (e) => (COUNTS_AS_CHECKED.has(e.status) ? 'ok' : 'none');

module.exports = {
  STATES, STATE_LABEL, CLASSES, KINDS, COUNTS_AS_CHECKED,
  letters, textKey, inScope, scorable, classify, scopedBlocks,
  buildLedger, ledgerKey, blockState, aggregate, validateEvidence, handIndex, handState,
};
