'use strict';

// Applies a parish's named Menaion service set (variable-sources/
// menaion-service-sets.json) to the Vespers spec after the generic Menaion
// injection has run. The set is the parish's whole answer for the day's
// Lord-I-Call / Aposticha / Troparia, so it replaces those specs rather than
// patching them — patching the generic Vigil-or-Daily result is what produced
// four wrong shapes for 10-1 before.
//
// First (and so far only) set: Tyler's Daily Vespers of the Protection, from
// the 10.01.26 packet. Found/added 2026-09-24.

/**
 * Resolve one hymn entry: `{ ref: { comm, section, order } }` or
 * `{ ref: { comm, type } }` into the day's DB rows, or an inline
 * `{ text, tone, label }`. Returns { text, tone, label } or null.
 */
const { withSrcOf, srcOfItem } = require('../sources/src-address');
const { VERSE_SRC } = require('../../assemblers/_shared/verse-src');

// Source addresses (GL-134): an inline hymn answers with its node in
// menaion-service-sets.json, a referenced one with its DB row.
function resolveHymn(entry, comms) {
  if (!entry) return null;
  if (!entry.ref) return entry.text ? withSrcOf({ text: entry.text, tone: entry.tone, label: entry.label }, entry) : null;
  const { comm, section, order, type } = entry.ref;
  const c = (comms || []).find(x => (x.title || '').includes(comm));
  if (!c) return null;
  const row = type
    ? (c.troparia || []).find(t => t.type === type)
    : (c.stichera || []).find(s => s.section === section && s.order === order);
  return row ? withSrcOf({ text: row.text, tone: row.tone, label: row.label || c.title }, row) : null;
}

/**
 * @param {object} set          resolved set (serviceSetFor)
 * @param {object} vespers      calendarEntry.vespers (mutated)
 * @param {object} autoSlot     the menaion auto slot for this date (mutated)
 * @param {object[]} comms      ranked.all — the day's commemorations with rows
 * @param {string} date         liturgical date (auto key)
 * @param {string[]|null} apostVerses proper Aposticha verses, if any
 * @returns {boolean} whether the set was applied in full
 */
function applyServiceSet(set, vespers, autoSlot, comms, date, apostVerses, weekTone) {
  const r = (e) => resolveHymn(e, comms);
  const prov = 'OCA';

  // ── Lord, I Call: the day's Octoechos, then the set's Menaion stichera ────
  //
  // Optional, like `set.aposticha` below. A set may carry only the part of the
  // service that differs: 10-8 changes one troparion and nothing else, and
  // re-specifying Lord I Call wholesale to reach it would risk the parts that
  // already match the parish's own books.
  if (set.lordICall) {
  const licHymns = (set.lordICall?.menaion || []).map(r);
  // `gloryNow` (one hymn takes both) or `glory` alone, leaving the day's Now
  // as the calendar had it. 12-4 (Tyler patronal booklet) prints only
  // "Glory… (Tone 6)"; what follows at "Now and ever" is not in the packet,
  // so the set must not claim it.
  const licGloryOnly = !set.lordICall?.gloryNow && !!set.lordICall?.glory;
  const licGloryNow = r(set.lordICall?.gloryNow || set.lordICall?.glory);
  if (licHymns.some(h => !h) || !licGloryNow) {
    console.warn(`menaionServiceSet '${set.name}': a Lord-I-Call hymn did not resolve; using the default service`);
    return false;
  }
  const lic = vespers.lordICall;
  const octo = (lic.slots || []).find(s => s.source === 'octoechos');
  const nMen = licHymns.length;
  const verses = [6, 5, 4, 3, 2, 1];
  lic.slots = [
    ...(octo && nMen < 6 ? [{ ...octo, verses: verses.slice(0, 6 - nMen), count: 6 - nMen }] : []),
    { verses: verses.slice(6 - nMen), count: nMen, source: 'menaion', provenance: prov,
      key: `auto.${date}.lordICall`, tone: licHymns[0].tone, label: licHymns[0].label },
  ];
  lic.glory = { source: 'menaion', provenance: prov, key: `auto.${date}.lordICall.glory`,
    tone: licGloryNow.tone, label: licGloryNow.label, combinesGloryNow: !licGloryOnly };
  if (!licGloryOnly) lic.now = null;
  // `now: { dogmatikon: 'weekTone' }` — the Saturday Great Vespers Dogmatikon
  // in the week's tone. Keyed by tone, never by text, because a set is keyed
  // M-D and the week's tone moves every year. 12-4: "Use the standard one from
  // Great Vespers" (Tyler choir director, 2026-11-30).
  if (licGloryOnly && set.lordICall?.now?.dogmatikon === 'weekTone' && weekTone) {
    lic.now = { source: 'octoechos', key: `tone${weekTone}.saturday.vespers.dogmatikon`,
      tone: weekTone, label: 'Theotokion — Dogmatikon' };
  }
  autoSlot.lordICall = { hymns: licHymns, glory: licGloryNow };
  }

  // ── Aposticha: the feast's own stichera with proper verses ───────────────
  if (set.aposticha) {
    const hymns = (set.aposticha.hymns || []).map(r).filter(Boolean);
    // `gloryNow`: the doxastikon takes "Now and ever" too, no Theotokion
    // (12-4 booklet: "Glory… + NE, Tone 6").
    const apGloryNow = !!set.aposticha.gloryNow;
    const glory = r(set.aposticha.gloryNow || set.aposticha.glory);
    const now   = apGloryNow ? null : r(set.aposticha.now);
    // A set may print its own verses (the General Menaion's "Precious in the
    // sight of the Lord…"); otherwise the date's proper verses, if any.
    const verses = Array.isArray(set.aposticha.verses) ? set.aposticha.verses : apostVerses;
    const ap = vespers.aposticha;
    ap.slots = hymns.map((h, i) => ({
      position: i + 1, source: 'menaion', provenance: prov,
      key: `auto.${date}.aposticha.hymns.${i}`, tone: h.tone, label: h.label,
      ...(i >= 1 && verses?.[i - 1] ? { verse: verses[i - 1], [VERSE_SRC]: srcOfItem(verses, i - 1) } : {}),
    }));
    ap.glory = glory ? { source: 'menaion', provenance: prov, key: `auto.${date}.aposticha.glory`,
      tone: glory.tone, label: glory.label, combinesGloryNow: apGloryNow } : null;
    ap.now = apGloryNow ? null
      : now ? { source: 'menaion', provenance: prov, key: `auto.${date}.aposticha.now`,
      tone: now.tone, label: 'Theotokion' } : ap.now;
    autoSlot.aposticha = { hymns, ...(glory ? { glory } : {}), ...(now ? { now } : {}) };
  }

  // ── Litya: the set's stichera; a `gloryNow` hymn closes them ────────────
  // 12-4: the booklet compiles three of St John's canon troparia as the Litya,
  // the third under "Glory… now and ever…" (pen: "GNE").
  if (set.litya && vespers.litya) {
    const hymns = (set.litya.hymns || []).map(r).filter(Boolean);
    const gn    = r(set.litya.gloryNow);
    const li = vespers.litya;
    li.slots = hymns.map((h, i) => ({
      position: i + 1, source: 'menaion', provenance: prov,
      key: `auto.${date}.litya.hymns.${i}`, tone: h.tone, label: h.label,
    }));
    li.glory = gn ? { source: 'menaion', provenance: prov, key: `auto.${date}.litya.glory`,
      tone: gn.tone, label: gn.label, combinesGloryNow: true } : null;
    li.now = null;
    autoSlot.litya = { hymns, ...(gn ? { glory: gn } : {}) };
  }

  // ── Troparia: first, then "Glory… now and ever…" ─────────────────────────
  if (set.troparia) {
    const first = r(set.troparia.first);
    const gn    = r(set.troparia.gloryNow);
    if (first && gn) {
      vespers.troparia.slots = [
        { order: 1, source: 'menaion', provenance: prov, key: `auto.${date}.troparion`,
          tone: first.tone, label: first.label },
        { position: 'now', combinesGloryNow: true, source: 'menaion', provenance: prov,
          key: `auto.${date}.feastTroparion`, tone: gn.tone, label: gn.label },
      ];
      autoSlot.troparion      = first;
      autoSlot.feastTroparion = gn;
    } else if (first) {
      // Troparion only: swap it in place and carry the dismissal Theotokion to
      // its tone. for-date.js does that re-keying itself ("Богородичен по гласу
      // Славы", guarded by D16) but has already run by the time a set applies,
      // so it is repeated here rather than relied upon.
      const slots  = vespers.troparia.slots || [];
      const tropIx = slots.findIndex(sl => sl.position !== 'now');
      if (tropIx !== -1) {
        slots[tropIx] = { ...slots[tropIx], source: 'menaion', provenance: prov,
          key: `auto.${date}.troparion`, tone: first.tone, label: first.label };
      }
      const nowIx = slots.findIndex(sl => sl.position === 'now');
      if (nowIx !== -1 && slots[nowIx].source === 'octoechos'
          && typeof slots[nowIx].key === 'string') {
        slots[nowIx] = { ...slots[nowIx], tone: first.tone,
          key: slots[nowIx].key.replace(/^tone\d+\./, `tone${first.tone}.`) };
      }
      autoSlot.troparion = first;
    }
  }
  return true;
}

module.exports = { applyServiceSet, resolveHymn };
