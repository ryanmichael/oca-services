'use strict';

const fs   = require('fs');
const path = require('path');

const { loadJSON }              = require('../_shared/load-json');
const { generateCalendarEntry } = require('../../calendar-rules');
const { layerRankOn }           = require('./jurisdiction-calendar');

const ROOT = path.resolve(__dirname, '..', '..');

/**
 * Returns a calendar entry for the date, or null if unavailable.
 * Priority:
 *   1. calendar-rules.js auto-generation (for supported seasons)
 *   2. Hand-authored calendar JSON (for Lenten/special dates)
 *
 * When both exist, the auto-generated entry is used as the base (vespers),
 * and any `liturgy` field from the hand-authored file is merged in.
 */
function getCalendarEntry(dateStr, style = 'new', opts = {}) {
  const calPath     = path.join(ROOT, 'variable-sources', 'calendar', `${dateStr}.json`);
  const handAuthored = fs.existsSync(calPath) ? loadJSON(`variable-sources/calendar/${dateStr}.json`) : null;

  // A jurisdiction's calendar layer may appoint a Vigil, or Great Vespers with
  // Litya, for a saint it keeps on this day (St Raphael on the Saturday before
  // 8 November; Ignatius of Antioch): the same lift as a temple patron.
  const layerRank  = layerRankOn(opts.rubrics, dateStr, style);
  const templeDay  = isTemplePatronDay(dateStr, style, opts.rubrics);
  const skipVigil  = serviceSetFor(dateStr, style, opts.rubrics)?.serviceType === 'dailyVespers';
  let generated = generateCalendarEntry(dateStr, style,
    { skipVigil, elevateVigil: templeDay || layerRank != null });
  // Lifted by the layer alone: not the temple patron's day, and not a Vigil
  // without the layer (its own rank, a Great Feast).
  const plain = layerRank != null && !templeDay
    && generated?.vespers?.serviceType === 'all-night-vigil'
    ? generateCalendarEntry(dateStr, style, { skipVigil, elevateVigil: false })
    : null;
  if (plain && plain.vespers?.serviceType !== 'all-night-vigil') {
    // The hymns do not follow the layer yet: the day's Menaion is the OCA's
    // six-stichera saint, whose service may print no Aposticha and no Glory
    // at Lord, I Call. A Vigil entry ships both empty for the Menaion to fill,
    // so the lift sang no Aposticha at all (2026-11-06, 2026-12-18,
    // 2028-11-03: review of 2026-12-19). `weekdayOctoechos` hands the
    // assembler the unlifted service's Octoechos Aposticha, to sing when the
    // Menaion has none, and asks for the weekday Theotokia at Lord, I Call
    // (assemble/for-date.js).
    const vespers = { ...generated.vespers, weekdayOctoechos: true };
    const plainApost = plain.vespers?.aposticha;
    if (plainApost?.slots?.some(s => s.source === 'octoechos')) {
      vespers.weekdayAposticha = JSON.parse(JSON.stringify(plainApost));
    }
    // The layer's 'litya' rank is Great Vespers with Litya and no Matins
    // joined to it (Ignatius of Antioch, Friday evening 2026-12-18).
    if (layerRank === 'litya') vespers.servedAlone = true;
    generated = { ...generated, vespers };
  }

  if (generated && handAuthored) {
    // Merge: auto-generated base + hand-authored liturgy (and commemorations if present)
    if (handAuthored.liturgy)         generated.liturgy         = handAuthored.liturgy;
    if (handAuthored.commemorations)  generated.commemorations  = handAuthored.commemorations;
    return applyVigilOnlyOn(
      applyVigilServedAlone(applyLityaPolicy(generated, dateStr, style, opts.rubrics), dateStr, style, opts.rubrics),
      dateStr, style, opts.rubrics, layerRank);
  }

  return applyVigilOnlyOn(
    applyVigilServedAlone(applyLityaPolicy(generated ?? handAuthored, dateStr, style, opts.rubrics), dateStr, style, opts.rubrics),
    dateStr, style, opts.rubrics, layerRank);
}

/**
 * Is `dateStr` the day of the parish's temple patron?
 *
 * A temple keeps its patron at vigil rank even where the general calendar
 * ranks him lower, so this lifts the Vespers of the eve to Great Vespers with
 * Litya for that parish alone. `rubrics.temple.naturalKey` is "MM-DD/slug"
 * (e.g. "12-04/john-of-damascus"), written by buildRubrics from
 * parish_settings.patron_natural_key.
 *
 * Compared against the FIXED-feast date, the same adjustment getFeastRank
 * makes, so an Old-Calendar parish's patron lands on its own reckoning rather
 * than thirteen days out.
 */
function isTemplePatronDay(dateStr, style, rubrics) {
  const key = rubrics?.temple?.naturalKey;
  if (typeof key !== 'string') return false;
  const m = /^(\d{1,2})-(\d{1,2})\b/.exec(key);
  if (!m) return false;
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  const { fixedFeastDate } = require('../../calendar-rules');
  const adj = fixedFeastDate(date, style);
  return (adj.getUTCMonth() + 1) === Number(m[1]) && adj.getUTCDate() === Number(m[2]);
}

/**
 * The parish's named service set for this date, if it picked one:
 * rubrics.menaionServiceSet {"M-D": "<set>"} resolved against
 * variable-sources/menaion-service-sets.json. A set with serviceType
 * 'dailyVespers' makes a vigil-rank feast render as Daily Vespers for that
 * parish only (Tyler serves the Protection so — 10.01.26 packet); for-date.js
 * then fills the set's hymns. Unknown names warn and fall back to the default.
 */
let _serviceSets = null;
function serviceSetFor(dateStr, style, rubrics) {
  const picks = rubrics?.menaionServiceSet;
  if (!picks) return null;
  const { fixedFeastDate } = require('../../calendar-rules');
  const adj = fixedFeastDate(new Date(`${dateStr}T00:00:00Z`), style);
  const md  = `${adj.getUTCMonth() + 1}-${adj.getUTCDate()}`;
  const name = picks[md];
  if (!name) return null;
  _serviceSets ??= loadJSON('variable-sources/menaion-service-sets.json');
  const set = _serviceSets[md]?.sets?.[name];
  if (!set) {
    console.warn(`menaionServiceSet: unknown set '${name}' for ${md}; using the default service`);
    return null;
  }
  return { name, md, ...set };
}

/**
 * Whether the parish serves a Litya and Blessing of the Loaves, applied AFTER
 * the calendar entry is built.
 *
 * The saint's RANK and the SERVICE the parish actually serves are two different
 * facts, and conflating them is what has blocked rank corrections: setting a
 * saint to vigil rank — which is what drives paremias, the Magnification and
 * festal propers — also started printing a Litya the parish may never serve, so
 * the honest rank produced the wrong service. This separates them. `getFeastRank`
 * stays a statement about the saint; this is a statement about the parish.
 *
 * The OCA order documents make the same distinction themselves: a Great Feast
 * prints "Litya" plainly, while an ordinary vigil-rank saint's day prints
 * "[Litya]" — bracketed, which those documents' own header defines as
 * "commonly omitted in parish practice".
 *
 *   always           every day whose entry carries one (the default; today's output)
 *   greatFeastsOnly  Great Feasts keep theirs, vigil-rank saints' days drop it
 *   never            no Litya at all
 *
 * Subtractive only: this removes a Litya the entry already has and never adds
 * one. Vigil-rank SUNDAYS currently have no Litya block to control — see
 * features/vigil-rank-sunday.md.
 */
function applyLityaPolicy(entry, dateStr, style, rubrics) {
  const policy = rubrics?.vespers?.servesLitya || 'always';
  if (policy === 'always') return entry;
  if (!entry?.vespers?.litya) return entry;

  if (policy === 'greatFeastsOnly') {
    const { getGreatFeastKey } = require('../../calendar-rules');
    const date = new Date(`${dateStr}T12:00:00Z`);
    if (getGreatFeastKey(date, style)) return entry;
  }

  const vespers = { ...entry.vespers };
  delete vespers.litya;
  return { ...entry, vespers };
}

/**
 * Whether the parish serves the eve of a vigil-appointed day as Great Vespers
 * ALONE — no Matins after it. Applied after the entry is built, like the Litya
 * policy: the day's RANK still says "vigil" (8 stichera, paremias, Litya,
 * troparion thrice, Blessing of the Loaves); only the ending changes, from
 * "Matins follows immediately" to the Vespers dismissal. The OCA order prints
 * both endings as alternatives — "If a Vigil is Served" / "Or, if Great
 * Vespers alone is served" (reference/orders/2024-0908-order-services.txt).
 *
 * Per day, not per rule: Tyler kept a full vigil for the Nativity of the
 * Theotokos (2026-09-07) and the Transfiguration, but serves the Entry
 * (2026-11-20) as "Great Vespers w/Litya" with no Matins — choir blast and
 * rector's schedule of 2026-11-16, docs/choir-packets/2026-11-16/body.md.
 *
 * `rubrics.vespers.greatVespersAloneOn` is a list of "M-D" liturgical days
 * (the day whose Vespers this is, i.e. the content date), compared on the
 * fixed-feast reckoning like the other per-date picks.
 */
function applyVigilServedAlone(entry, dateStr, style, rubrics) {
  const days = rubrics?.vespers?.greatVespersAloneOn;
  if (!Array.isArray(days) || days.length === 0) return entry;
  if (entry?.vespers?.serviceType !== 'all-night-vigil') return entry;
  const { fixedFeastDate } = require('../../calendar-rules');
  const adj = fixedFeastDate(new Date(`${dateStr}T00:00:00Z`), style);
  const md  = `${adj.getUTCMonth() + 1}-${adj.getUTCDate()}`;
  if (!days.includes(md)) return entry;
  return { ...entry, vespers: { ...entry.vespers, servedAlone: true } };
}

/**
 * A usage that keeps the All-Night Vigil for a few feasts only
 * (`rubrics.vespers.allNightVigilOnlyOn`, "M-D" content days, GL-091).
 * Antiochian: Great Vespers on Saturday evening and Orthros the next morning;
 * the Guide prints a vigil for St Raphael (its calendar layer appoints it,
 * rank 'vigil') and Nativity Eve only (projects/antiochian-liturgy/
 * RESEARCH-parity.md; research/other-services.md §3).
 *
 * Empty or unset: the entry is unchanged. Otherwise a vigil-rank eve whose day
 * is not listed, and whose vigil is not the calendar layer's own, is served as
 * Great Vespers ALONE: the same `servedAlone` greatVespersAloneOn sets, so the
 * day list, the Vespers title and /api/vigil all read one flag. On a weekday
 * eve of the Nativity or Theophany the OCA vigil opens with Great Compline:
 * Vespers was sung that day at the Vesperal Liturgy, so an unlisted eve has
 * no evening service of its own (`eveNotServed`, as Holy Saturday evening).
 */
function applyVigilOnlyOn(entry, dateStr, style, rubrics, layerRank) {
  const days = rubrics?.vespers?.allNightVigilOnlyOn;
  if (!Array.isArray(days) || days.length === 0) return entry;
  if (entry?.vespers?.serviceType !== 'all-night-vigil' || layerRank === 'vigil') return entry;
  const { fixedFeastDate } = require('../../calendar-rules');
  const adj = fixedFeastDate(new Date(`${dateStr}T00:00:00Z`), style);
  if (days.includes(`${adj.getUTCMonth() + 1}-${adj.getUTCDate()}`)) return entry;
  const { getGreatComplineFeast } = require('../../calendar/holy-week-services');
  const evening = new Date(new Date(`${dateStr}T12:00:00Z`).getTime() - 24 * 60 * 60 * 1000);
  const vespers = { ...entry.vespers, servedAlone: true };
  if (getGreatComplineFeast(evening, style)) vespers.eveNotServed = true;
  return { ...entry, vespers };
}

/**
 * Returns the next calendar date as a YYYY-MM-DD string.
 * Used for the Vespers date-shift: Vespers served on date X is liturgically
 * the first service of date X+1, so we look up the next day's calendar entry.
 */
function getNextDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

module.exports = {
  applyLityaPolicy, getCalendarEntry, getNextDateStr, serviceSetFor, isTemplePatronDay };
