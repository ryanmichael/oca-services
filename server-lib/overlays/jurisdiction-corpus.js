'use strict';

// Serving a jurisdiction's service from its corpus when the Guide has no file
// for the date (GL-131). Design: projects/antiochian-liturgy/design/any-date.md
// ("Precedence when serving").
//
//   1. A Guide file for the date and service: the propers swap, as before
//      (jurisdiction-propers.js). The Guide wins; nothing here runs.
//   2. No file: the engine render from the layers (the private variable-source
//      overlays, GL-119, and the Menaion layer, GL-133) is OFFERED, with
//      `jurisdictionPropers.status = 'corpus'`, only when BOTH hold:
//        complete   every variable slot of the render sings the
//                   jurisdiction's text. A variable slot is
//                     - a block with a source address (`src`, GL-134) of type
//                       hymn, verse or response: the hymns and verses the
//                       layer filler (scripts/antiochian/fill-layers.js
//                       renderSlots) fills, and a refrain a book supplies (a
//                       feast's antiphon refrains, the festal megalynarion);
//                     - a hymn or verse with NO address, unless it is one of
//                       the INVARIABLE texts below (the ordinary: the same
//                       words on every date it is sung, translated by the
//                       fixed-text overlay, never by the corpus). Fail closed:
//                       an unaddressed hymn nobody listed is a gap, and so is
//                       any unaddressed block whose `source` names a book.
//                   Its text is the jurisdiction's when its address carries
//                   the jurisdiction's layer mark (src-address.js layerOf) or
//                   a propers file put it there (the evening's Litia insert).
//                   An unaddressed variable hymn can only be the latter.
//                   Never filled silently with OCA text: one translation per
//                   service.
//        threshold  the service and season pass the oracle (GL-130) in the
//                   jurisdiction's scorecard: at least
//                   `minMatchOrDiffersPct` % match + differs and at most
//                   `maxWrongHymn` wrong-hymn, scored over the last
//                   `windowYears` archived years. The numbers live in ONE
//                   config, data/jurisdiction-corpus-threshold.json.
//      Otherwise the status stays what the lookup said (`no-file`, …) and the
//      response names the missing sections and why the gate failed.
//   3. A PREVIEW host (JURISDICTION_PREVIEW=1: dev, staging) may show the
//      incomplete render with its gap blocks flagged (`corpusGap: true`). A
//      production host never flags; its render is the one it served before
//      this existed.
//
// THE SCORECARD is the oracle's `--report` JSON (keys and counts only, never a
// text), written with `--window-years <n>` so it records the window it scored.
// It sits beside the jurisdiction's propers files and has their guards:
//
//   local-sources/<jurisdiction>/oracle-scorecard.json       a dev checkout
//   $JURISDICTION_PROPERS_DIR/<jurisdiction>/oracle-scorecard.json
//                     the private store, read ONLY when JURISDICTION_PUBLIC
//                     lists the jurisdiction
//
// JURISDICTION_SCORECARD_DIR replaces local-sources/ as the local root (tests).
// A local scorecard wins. No scorecard, a scorecard of another window, or no
// row for the service and season: nothing serves from the corpus (fail closed).
// Read per request, cached by path, size and mtime: replacing the file applies
// at once, no restart.
//
// /healthz counts the next 4 Sundays by source (guide, corpus, none): it may
// only stat, so it reads the decision the last Liturgy render of that Sunday
// recorded here (recordDecision), re-checks the threshold (a cached read), and
// counts a Sunday nobody has rendered yet as `none` and lists it `unchecked`.

const fs   = require('fs');
const path = require('path');
const { layerOf } = require('../sources/src-address');

const ROOT = path.resolve(__dirname, '..', '..');
const THRESHOLD_FILE = path.join(ROOT, 'data', 'jurisdiction-corpus-threshold.json');
const SCORECARD_NAME = 'oracle-scorecard.json';
const SLOT_TYPES = new Set(['hymn', 'verse']);
// The books a variable text comes from (test/_shared/src-resolve.js BOOKS): a
// block whose `source` is one of them sings that book's text, addressed or not.
const BOOKS = new Set(['octoechos', 'menaion', 'triodion', 'pentecostarion', 'feast', 'general-menaion',
  'daily-propers', 'liturgy-defaults', 'seasonal-communion-hymns', 'parish', 'unknown']);
const JUR_RE = /^[a-z-]+$/;

// ── The threshold ───────────────────────────────────────────────────────────

let thresholdCache = null;
/** The config's numbers. Throws on a malformed config: a typo must not open
 *  the gate (or silently close it everywhere). */
function loadThreshold(file = THRESHOLD_FILE) {
  if (thresholdCache && thresholdCache.file === file) return thresholdCache.value;
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const num = (k, lo, hi) => {
    const v = raw[k];
    if (!Number.isFinite(v) || v < lo || v > hi) {   // Number.isFinite('98') is false
      throw new Error(`${path.basename(file)}: ${k} must be a number in [${lo}, ${hi}]`);
    }
    return v;
  };
  const value = {
    minMatchOrDiffersPct: num('minMatchOrDiffersPct', 0, 100),
    maxWrongHymn: num('maxWrongHymn', 0, Infinity),
    windowYears: num('windowYears', 1, 100),
  };
  thresholdCache = { file, value };
  return value;
}

// ── Seasons: the oracle's own (scripts/antiochian/oracle.js uses this) ──────

const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** The season of the day a service belongs to: a Vespers (and its Litia) is
 *  named by its civil evening and sings the next day. */
function seasonOf(date, service) {
  const { getLiturgicalSeason } = require('../../calendar/seasons');
  const day = service === 'vespers' || service === 'litia' ? addDays(date, 1) : date;
  return getLiturgicalSeason(new Date(`${day}T12:00:00Z`));
}

// ── The scorecard ───────────────────────────────────────────────────────────

// The store's own guard (jurisdiction-propers.js), not a copy of it.
const isPublic = (jur, env) => require('./jurisdiction-propers').isPublic(jur, env);
const scorecardCache = new Map();   // abs path → { sig, card }

function readCard(file) {
  let st;
  try { st = fs.statSync(file); } catch (_) { return null; }
  const sig = `${st.size}:${st.mtimeMs}`;
  const hit = scorecardCache.get(file);
  if (hit && hit.sig === sig) return hit.card;
  let card = null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed?.byService)) card = parsed;
    else console.error(`Corpus scorecard ${path.basename(path.dirname(file))}/${SCORECARD_NAME}: no byService, skipped`);
  } catch (_) {
    console.error(`Corpus scorecard ${path.basename(path.dirname(file))}/${SCORECARD_NAME}: not valid JSON, skipped`);
  }
  scorecardCache.set(file, { sig, card });
  return card;
}

/** The jurisdiction's oracle scorecard, or null. { card, root: 'local' | 'store' } */
function readScorecard(jurisdiction, { env = process.env, localDir } = {}) {
  if (!JUR_RE.test(jurisdiction || '')) return null;
  const local = localDir || env.JURISDICTION_SCORECARD_DIR || require('./jurisdiction-propers').LOCAL_DIR;
  const fromLocal = readCard(path.join(local, jurisdiction, SCORECARD_NAME));
  if (fromLocal) return { card: fromLocal, root: 'local' };
  if (!env.JURISDICTION_PROPERS_DIR || !isPublic(jurisdiction, env)) return null;
  const stored = readCard(path.join(env.JURISDICTION_PROPERS_DIR, jurisdiction, SCORECARD_NAME));
  return stored ? { card: stored, root: 'store' } : null;
}

/**
 * Does the oracle let this service and season serve from the corpus?
 * Returns { pass, season, why?, score? }; `why` is one of
 *   no-scorecard     the jurisdiction has none (or it is unreadable)
 *   window           it was not scored over the last `windowYears` years
 *   no-score         it has no row, or no hymns, for the service and season
 *   below-threshold  match + differs under `minMatchOrDiffersPct`
 *   wrong-hymn       more wrong hymns than `maxWrongHymn`
 * `score` is { files, hymns, matchOrDiffers, wrongHymn } when there is a row.
 */
function corpusGate(jurisdiction, service, date, { env = process.env, localDir, threshold } = {}) {
  const t = threshold || loadThreshold();
  const season = seasonOf(date, service);
  const sc = readScorecard(jurisdiction, { env, localDir });
  if (!sc) return { pass: false, season, why: 'no-scorecard' };
  if (sc.card.window?.years !== t.windowYears) return { pass: false, season, why: 'window' };
  const row = sc.card.byService.find(r => r && r.service === service && r.season === season);
  if (!row || !(row.hymns > 0)) return { pass: false, season, why: 'no-score' };
  const hymns = row.hymns;
  // The gate compares the exact share; only the reported number is rounded
  // (1959 of 2000 is 97.95 %: below 98, though it prints as 98.0).
  const pct = (((row.match || 0) + (row.differs || 0)) / hymns) * 100;
  const wrongHymn = row['wrong-hymn'] || 0;
  const score = { files: row.files || 0, hymns, matchOrDiffers: Math.round(pct * 10) / 10, wrongHymn };
  if (wrongHymn > t.maxWrongHymn) return { pass: false, season, why: 'wrong-hymn', score };
  if (pct < t.minMatchOrDiffersPct) return { pass: false, season, why: 'below-threshold', score };
  return { pass: true, season, score };
}

// ── Completeness ────────────────────────────────────────────────────────────

/**
 * THE INVARIABLE TEXTS: hymns and verses that carry no source address because
 * they are the ordinary of the service, the same words on every date they are
 * sung (or one of a fixed pair the rubric picks). They come from fixed-texts/
 * and a jurisdiction's wording of them is its fixed-text overlay's business
 * (fixed-texts/translations/<id>/), not the corpus's: they are not slots.
 * Matched by block id, and never for a block whose `source` names a book.
 * Anything else that is a hymn or verse with no address is a variable slot
 * (fail closed). Measured on the 2027 renders of Vespers, Matins and the
 * Liturgy (notes: projects/antiochian-liturgy/notes/GL-131.md).
 *
 * NOT here, on purpose (a gap until they carry an address and a layer):
 *   litya-hymn-N, litya-now-hymn   the Ascension and Pentecost Litia stichera
 *                                  (hand-loaded into vespers-fixed.json)
 *   apost-hymn-N, apost-now-hymn   the Paschal stichera at the Aposticha
 *   pm-odeN-irm, pm-odeN-trop-N,   the Paschal Matins canon, its Ode IX
 *   pm-ode9-ref-N, pm-ode9-irm-ref megalynaria, hypakoe, kontakion, ikos,
 *   pm-hypakoe, pm-kont, pm-ikos,  exapostilarion, stichera of the Praises
 *   pm-exap-N, pm-lauds-rs-N,      and of Pascha, the Chrysostom troparion,
 *   pm-lauds-ps-N, pm-chr-trop,    and "Thy Resurrection, O Christ Savior":
 *   pm-proc                        the Pentecostarion's propers of the day
 */
const INVARIABLE = [
  // Psalm verses (the Psalter): the psalm a rubric appoints, not a hymn.
  [/^lic-verse-\d+$/,           'Lord, I Have Cried: verses of Psalms 140, 141, 129, 116'],
  [/^apost-verse-\d+$/,         'Aposticha: the psalm verses the day appoints'],
  [/^a[123]-v\d+$/,             'Liturgy antiphons: psalm verses'],
  [/^gitl-v\d+$/,               'God is the Lord: verses of Psalm 117'],
  [/^poly-ps\d+-v\d+$/,         'Polyeleos: verses of Psalms 134, 135'],
  [/^pg-ps\d+-verse$/,          'after the Matins Gospel: Psalm 50'],
  [/^alleluia-v\d+$/,           'the Lenten Alleluia: verses of Isaiah 26'],
  [/^pm-stichos-\d+$|^pm-lauds-(open|v\d+|pv-\d+|rs-st-\d+|ps-st-\d+)$/,
                                'Paschal Matins: verses of Psalms 67, 148-150'],
  // The Beatitudes and the canticles: Scripture, every time.
  [/^beat-v\d+$/,               'the Beatitudes (Matthew 5)'],
  [/^mag-verse-\d+$/,           'the Magnificat (Luke 1)'],
  // Refrains and the ordinary's hymns: fixed-texts, one text (or a fixed pair).
  [/^gitl-(refrain|rep-\d+)$/,  'God is the Lord, the refrain'],
  [/^mag-refrain-(\d+|final)$/, 'More honorable than the Cherubim'],
  [/^alleluia(-refrain)?(-rep-\d+)?$|^all-(text|r\d+|\d+-r\d+)$/, 'Alleluia (the refrain alone)'],
  [/^evlog-(\d+|refrain|r\d+)$/, 'the Sunday Evlogitaria: the same troparia every Sunday'],
  [/^departed-evlog-(\d+|ref-\d+|triad|theot)$/, 'the Evlogitaria for the departed: the same every Soul Saturday'],
  [/^(having-beheld|pm-hb-\d+)$/, 'Having beheld the Resurrection'],
  [/^pg-(glory-verse|theotokion)$/, 'Through the prayers of the Apostles / of the Theotokos'],
  [/^let-everything$/,          'Let everything that breathes'],
  [/^great-doxology(-trisagion)?$/, 'the Great Doxology'],
  [/^trop-after-dox$/,          'Today salvation / Having risen from the tomb: the Horologion pair, by tone'],
  [/^gladsome-light$/,          'O Gladsome Light'],
  [/^art-(rejoice|troparion-\d+)$/, 'the Artoklasia: Rejoice, O Virgin; Rich men have turned poor'],
  [/^only-begotten-son$/,       'Only-begotten Son'],
  [/^tris-(text|final|bapt-\d+|bapt-final|cross-\d+|cross-final)$/,
                                'the Trisagion and its festal replacements (As many as; Before Thy Cross)'],
  [/^cherubic-(part\d+|alleluia|hymn)$/, 'the Cherubic Hymn and its replacements (Let all mortal flesh; Of Thy Mystical Supper)'],
  [/^sanctus$/,                 'Holy, holy, holy'],
  [/^megalynarion$/,            'It is truly meet / All of creation (St Basil): a feast\'s own is addressed'],
  [/^cof-body-of-christ$/,      'Receive the Body of Christ'],
  [/^we-have-seen$/,            'We have seen the true Light (Christ is risen in Paschaltide)'],
  [/^let-our-mouths$/,          'Let our mouths be filled'],
  [/^bbn-text$/,                'Blessed be the Name of the Lord'],
  [/^kont-\d+$/,                'Protection of Christians, the kontakion-theotokion: every other kontakion is addressed'],
  // "Christ is risen" and the Paschal refrains, wherever the Paschal order sings them.
  [/^cd-paschal$|^dis-(christ-is-risen-(priest|choir|thrice)|unto-us)$/, 'Christ is risen, at the dismissal'],
  [/^pm-(pt-(cl|ch)-\d+|stichos-resp-\d+|glory-resp|now-resp|split-(pr|ch)|cl-split-(cl|ch)|dis-ft-\d+|dis-dox|ode\d+-kat|lauds-pt-\d+|lauds-final)$/,
                                'Paschal Matins: Christ is risen, and the doxology'],
  [/^pm-ode[1-8]-ref-\d+$/,     'Paschal canon, Odes I-VIII: Christ is risen / O Most Holy Trinity'],
];
const isInvariable = (b) => !BOOKS.has(b.source) && INVARIABLE.some(([re]) => re.test(String(b.id)));

/** An addressed slot: a block with a source address that sings a hymn or a
 *  verse, or a refrain a book supplies. (The ones the layers can replace.) */
const isSlot = (b) => !!b?.src && (SLOT_TYPES.has(b.type) || b.type === 'response');

/** An unaddressed variable slot: a hymn or verse with no source address that
 *  is not one of the INVARIABLE texts, or any unaddressed block a book sang. */
const isUnaddressedVariable = (b) => !!b && !b.src
  && (SLOT_TYPES.has(b.type) || (b.type === 'response' && BOOKS.has(b.source)))
  && !isInvariable(b);

/** Any variable slot, addressed or not. */
const isVariable = (b) => isSlot(b) || isUnaddressedVariable(b);

/** Is this block's text the jurisdiction's: from its layers or a propers file? */
function isJurisdictionText(b, jurisdiction) {
  if (b.source === `${jurisdiction}-propers`) return true;
  const l = layerOf(b.src);
  return !!l && l.jurisdiction === jurisdiction;
}

/** A variable slot still singing another translation's text. */
const isGap = (b, jurisdiction) => isVariable(b) && !isJurisdictionText(b, jurisdiction);

/** The variable slots still singing another translation's text, by section,
 *  in service order: { slots, gaps, missing: [{ section, slots }] }. */
function corpusGaps(blocks, jurisdiction) {
  const bySection = new Map();
  let slots = 0, gaps = 0;
  for (const b of blocks) {
    if (!isVariable(b)) continue;
    slots++;
    if (isJurisdictionText(b, jurisdiction)) continue;
    gaps++;
    bySection.set(b.section, (bySection.get(b.section) || 0) + 1);
  }
  return { slots, gaps, missing: [...bySection].map(([section, n]) => ({ section, slots: n })) };
}

/**
 * THE decision for a render with no Guide file. Returns
 *   { servable, season, gate: { pass, why?, score? }, slots, gaps, missing }
 * servable is true only when the render has variable slots, every one of
 * them is the jurisdiction's text, and the gate passes.
 */
function decideCorpus(blocks, { jurisdiction, service, date, env = process.env, localDir, threshold } = {}) {
  const { pass, season, why, score } = corpusGate(jurisdiction, service, date, { env, localDir, threshold });
  const { slots, gaps, missing } = corpusGaps(blocks, jurisdiction);
  return {
    servable: pass && slots > 0 && gaps === 0,
    season,
    gate: { pass, ...(why ? { why } : {}), ...(score ? { score } : {}) },
    slots, gaps, missing,
  };
}

/** A preview host shows an incomplete corpus render, its gaps flagged. */
function isPreviewHost(env = process.env) {
  return /^(1|true|yes)$/i.test(String(env.JURISDICTION_PREVIEW).trim());   // unset → 'undefined': no
}

/** A copy of `blocks` with every slot that is not the jurisdiction's text
 *  flagged `corpusGap: true` (new objects; the input is untouched). */
function flagGaps(blocks, jurisdiction) {
  const out = blocks.map(b => (isGap(b, jurisdiction) ? { ...b, corpusGap: true } : b));
  if (blocks._warnings) out._warnings = blocks._warnings;
  return out;
}

// ── What /healthz reads: the last decision per date ─────────────────────────

const decisions = new Map();     // `${jur}|${service}|${date}` → 'corpus' | 'none'
const DECISIONS_MAX = 2000;

function recordDecision(jurisdiction, service, date, source) {
  const k = `${jurisdiction}|${service}|${date}`;
  decisions.delete(k);
  decisions.set(k, source);
  if (decisions.size > DECISIONS_MAX) decisions.delete(decisions.keys().next().value);
}

function decisionOf(jurisdiction, service, date) {
  return decisions.get(`${jurisdiction}|${service}|${date}`) || null;
}

function clearDecisions() { decisions.clear(); }

module.exports = {
  loadThreshold, seasonOf, readScorecard, corpusGate, corpusGaps, decideCorpus, isSlot, isVariable, isUnaddressedVariable,
  isInvariable, isJurisdictionText, isGap, INVARIABLE, BOOKS,
  isPreviewHost, flagGaps, recordDecision, decisionOf, clearDecisions, SCORECARD_NAME, THRESHOLD_FILE,
};
