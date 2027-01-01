'use strict';

// Principal-commemoration picker shared by Liturgy, Vespers, and Matins.
//
// The menaion DB's row order matches the OCA web page's commemoration list,
// but OCA's *liturgical* principal is sometimes different — a stichera-rich
// lesser saint sits ahead of a canonical principal who has only a troparion
// (e.g. Apostle Mark Apr 25, Apostle Andrew Nov 30, Spyridon Dec 12). The
// `getMenaionRanked` heuristic in menaion.js correctly prefers stichera-
// content-richness for the unguided case, but that loses on dates where the
// canonical principal lives at a different row.
//
// Orthocal's `saints[]`/`feasts[]`/`summary_title` already encode OCA's
// principal ordering for fixed-calendar saints. We use those as the override
// signal — but conservatively, since orthocal's principal disagrees with our
// menaion pick in two distinct ways:
//
//   (a) Picker accident — we elevate a stichera-rich lesser saint over the
//       OCA principal. Fix: rebind to whoever orthocal lists first.
//   (b) Deliberate OCA-cycle disagreement — Mary of Egypt on Apr 1, where OCA
//       elevates the moveable-cycle Lenten commemoration over orthocal's
//       fixed-calendar pick (Euthymius of Suzdal). Fix: keep our pick.
//
// We distinguish via the conservative guard: if our default's title matches
// ANY orthocal saint hint, we keep it (case b — orthocal acknowledges our
// saint, just doesn't lead with them). We only rebind when our default is
// nowhere in orthocal's pool (case a — picker accident).

const fs   = require('fs');
const path = require('path');
const { applyOrthocalCorrections } = require('../cache/orthocal-corrections');

const PICKER_RANK_WORDS = new Set([
  'martyr','martyrs','hieromartyr','hieromartyrs','venerable','ven','holy','father','fathers','mother','mothers',
  'saint','saints','sts','st','our','new','translation','trans','relics','rel','uncovering','unc','synaxis',
  'forefathers','hierarch','hierarchs','apostle','apostles','prophet','prophets','confessor','confessors',
  'patriarch','pope','bishop','archbishop','metropolitan','deacon','deacons','presbyter','priest','priests',
  'reader','nun','nuns','monk','monks','wonderworker','wonderworkers','unmercenaries','unmercenary','healer',
  'brother','brothers','sister','sisters','widow','maiden','virgin','queen','king','empress','emperor',
  'tsar','tsaritsa','prince','princess','abbot','abbots','abbess','righteous','great','equal','greatmartyr',
  'greatmartyrs','protomartyr','passionbearer','forerunner','baptist','enlightener','illuminator',
  'wonderworking','blessed','god','bearing','bearer','bearers','cross','icon','image','founder','companion',
  'companions','disciples','disciple','six','seven','three','two','first','second','third','near',
  'theotokos','his','her',
]);
const PICKER_STOPWORDS = new Set(['the','of','and','to','in','on','at','from','for','with','their','as','this','a','an','also','was','were','is','are','be','by','or','but']);

function tokenizeTitle(title) {
  let t = String(title || '').replace(/\([^)]*\)/g, ' ');
  t = t.replace(/&[a-z]+;/gi, ' ');                       // HTML entities
  t = t.replace(/\b\d+(?:st|nd|rd|th)?\s*c\.?\b/gi, ' '); // "5th c."
  t = t.replace(/\b\d+\b/g, ' ');
  const words = t.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return words.filter(w => !PICKER_RANK_WORDS.has(w) && !PICKER_STOPWORDS.has(w) && w.length > 1);
}

// Normalize Greek/Slavonic transliteration drift (k↔c, y↔i, ph↔f, oe↔e,
// doubled-consonant collapse). Mirrors A2-saint-aligns-orthocal's normalizer
// so the picker and the audit rule agree on what counts as the same name.
//   Joannicius ↔ Joannicus → joannicus (after y/i collapse + doubled-i fold)
//   Niketas ↔ Nicetas      → nicetas
//   Poemen   ↔ Pemen        → pemen
function normalizeToken(t) {
  return t
    .replace(/ph/g, 'f')
    .replace(/k/g, 'c')
    .replace(/y/g, 'i')
    .replace(/oe/g, 'e')
    .replace(/(.)\1+/g, '$1');
}

// Lev-1: true iff a and b are within edit distance 1.
function levenshtein1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length === l.length) {
    let diffs = 0;
    for (let i = 0; i < s.length; i++) if (s[i] !== l[i]) if (++diffs > 1) return false;
    return true;
  }
  for (let i = 0, j = 0; j < l.length; j++) {
    if (i < s.length && s[i] === l[j]) i++;
    else if (j > i) return false;
  }
  return true;
}

// Returns true if any normalized token in `setA` is "equivalent" (exact,
// prefix-5, or Lev-1) to token `tb`. Used in place of strict Set.has so the
// picker is robust to transliteration drift (Joannicius ↔ Joannicus, etc.)
function fuzzyMatch(setA, tb) {
  const nb = normalizeToken(tb);
  for (const ta of setA) {
    const na = normalizeToken(ta);
    if (na === nb) return true;
    const minLen = Math.min(na.length, nb.length);
    if (minLen >= 5 && na.slice(0, 5) === nb.slice(0, 5)) return true;
    if (minLen >= 5 && levenshtein1(na, nb)) return true;
  }
  return false;
}

// Titles that came in via the moveable cycle (Triodion/Pentecostarion/
// forefeast-afterfeast). Orthocal doesn't represent these — its arrays only
// list fixed-calendar saints. If the menaion picker has already landed on one
// of these, we must NOT rebind to whoever orthocal has listed first.
const MOVEABLE_CYCLE_TITLE = new RegExp(
  '^(?:'
  + 'Afterfeast '
  + '|Forefeast '
  + '|Leavetaking '
  + '|Bright (?:Mon|Tues|Wednes|Thurs|Fri|Satur)day'
  + '|Great and Holy '
  + '|HOLY PASCHA'
  + '|Holy Pentecost\\b'
  + '|Holy Saturday\\b'
  + '|Lazarus'
  + '|The Raising of Lazarus'
  + '|Saturday of (?:Cheese|Meat)fare'
  + '|Sunday of (?:Cheesefare|Meatfare|the |Orthodoxy)'
  + '|\\d+(?:st|nd|rd|th) (?:Saturday|Sunday) of Great Lent'
  + '|Antipascha\\b'
  + '|Memorial Saturday '
  + '|Midfeast of '
  + '|Postfeast of '
  + '|Synaxis of (?:All Saints|the Saints of)'
  + '|Second Day of the Nativity'
  + '|Third Day of the Nativity'
  + '|Commemoration of the Holy Righteous David'
  + ')'
);

// The strict subset of MOVEABLE_CYCLE_TITLE that denotes a *fixed-feast window*
// commemoration — the days surrounding a Great Feast, which carry that feast's
// own troparion and kontakion. Used when a saint outranks the window and the
// Feast's hymns must still be sung at the "Now and ever…" slot (Vespers
// troparia, Liturgy kontakia). Deliberately narrower than MOVEABLE_CYCLE_TITLE:
// Pascha, Holy Week and the Lenten Sundays are feast-only services whose hymns
// are supplied by the Triodion/Pentecostarion, not by a Menaion row.
//
// The Eve of the Nativity (12-24) is the last day of that Forefeast under its
// own title: Raphaela's December 24 and the parish's 2026-12-23 sheets sing it
// exactly as 12-20/21/23 — 3 Eve stichera + 3 of St Eugenia, "Glory… Now and
// ever…" of the Eve, Eugenia's troparion then the Eve's. Without it the day
// fell back to the weekday Octoechos (review 2026-12-17, D1–D4). Named
// exactly; the Theophany Eve (01-05) has its own unbuilt service.
const FEAST_CYCLE_TITLE =
  /^(?:(?:Afterfeast|Forefeast|Leavetaking|Midfeast|Postfeast) |Eve of the Nativity of our Lord$)/;

// ...but only a GREAT Feast's window claims "Now and ever…" outright,
// displacing the Kontakion-Theotokion ("Protection of Christians…") and the
// Vespers dismissal Theotokion. A lesser feast's window is sung in an ordinary
// slot ahead of the Glory, and the Theotokion still closes.
//
// Evidence, `reference/orders/`: all 16 orders that print a window kontakion
// give it "Now and ever…", and every one of them is a Great Feast (Theophany,
// Nativity, Dormition, Entry, Meeting, Annunciation, Nativity of the
// Theotokos, Midfeast). Against that, 2026-0830 — inside the Afterfeast of the
// Beheading of the Forerunner, which is NOT one of the Twelve — reads
// "Kontakion of the Forerunner, Tone 5" as a plain line and closes with
// "Now and ever… 'Steadfast Protectress…', Tone 6".
//
// Of the 27 window titles in `commemorations` today, exactly one is not a
// Great Feast: "Forefeast of the Procession of the Honorable and Lifegiving
// Cross of the Lord" (August 1). The Beheading window is the second, once it
// is inserted.
const GREAT_FEAST_WINDOW = new RegExp(
  '^Eve of the Nativity of our Lord$|'
  + '^(?:Afterfeast|Forefeast|Leavetaking|Midfeast|Postfeast)\\b.*\\b(?:'
  + 'Dormition'
  + '|Elevation of the Cross'
  + '|Entry (?:of|into) the'
  + '|Meeting of our Lord'
  + '|Nativity of our Lord'
  + '|Nativity of the (?:Mother of God|Theotokos)'
  + '|Theophany'
  + '|Transfiguration'
  + '|Annunciation'
  + '|Pentecost'
  + ')\\b', 'i');

/**
 * True when this feast-window commemoration's kontakion/troparion takes the
 * "Now and ever…" slot rather than an ordinary slot ahead of the Glory.
 * Non-window titles are always false.
 */
function windowClaimsNowAndEver(title) {
  return GREAT_FEAST_WINDOW.test(title || '');
}

// Commemorations that fall on a day whose principal is a feast window and are
// NOT saints the picker would elevate (no stichera of their own, or not a
// saint at all), but whose troparion and kontakion the OCA order still sings.
// A PRINCIPAL_OVERRIDES entry is the wrong tool: rebinding the principal
// would swap the feast's proper stichera for General-Menaion generics. So they
// are co-commemorated — the feast keeps its stichera and "Now and ever…", the
// co-commemoration's hymns are sung beside it. Named by title substring.
//
// `vespersTroparion` says whether the co-commemoration ALSO takes the Glory of
// the Vespers troparia (weekday: leads; Saturday eve: after the Resurrection).
// It is carried per entry, not derived from rank, because the three orders in
// hand disagree by rank and three dates are not a rule:
//   8-13 (2024 text, weekday)  Troparion St Tikhon / Glory now: Feast   → true
//   9-13 (2026 order, Sat eve) Resurrection / Glory Founding / Now Forefeast → true
//   9-21 (2025 text, Sunday)   Resurrection / Glory now: Feast — no Quadratus → false
// Shared by the Liturgy (liturgy-from-orthocal.js) and Vespers (for-date.js).
const FEAST_WINDOW_COCOMMEMORATIONS = new Map([
  // Forefeast of the Theophany + Prophet Malachi.
  // reference/orders/2027-0103-order-services.txt: the Vespers troparia and the
  // Liturgy troparia name no Prophet (Resurrection / Forefeast / Church), but the
  // Liturgy kontakia are Resurrection / Church / "Glory… Prophet, Tone 4" / "Now
  // and ever… Forefeast". The Tyler packet (docs/choir-packets/2026-12-31,
  // Divine Liturgy pp.5–8) prints the same sheets. So on a
  // Sunday he brings his kontakion alone: `sundayLiturgyTroparion: false`. (On a
  // weekday the OCA text prints the saint's troparion after the Forefeast's.)
  // Added 2027-01-01.
  ['1-3', { match: 'Malachi', vespersTroparion: false, sundayLiturgyTroparion: false }],
  // Forefeast of the Theophany + Synaxis of the Seventy Apostles.
  // reference/orders/2026-0104-order-services.txt, "Or, if Great Vespers alone
  // is served": Resurrectional Troparion, Tone 5 / Glory… Troparion of the
  // Apostles, Tone 3 / Now and ever… Troparion of the Forefeast, Tone 4. At the
  // Liturgy: Resurrection / Forefeast / (Church) / Apostles — the Apostles
  // FOLLOW the Forefeast, so no `liturgyBeforeWindow`. The weekday OCA text
  // (reference/scrape/2024-01-04, a Thursday) agrees: Vespers "Apostles /
  // Glory… now and ever… Forefeast"; Liturgy "Forefeast, Apostles"; kontakia
  // Apostles, then Forefeast. This was the 01-03 eve D21 held in
  // KNOWN_GLORY_GAPS. Added 2026-12-15 (GL-014).
  ['1-4', { match: 'Synaxis of the Seventy Apostles', vespersTroparion: true }],
  // Afterfeast of the Dormition + Translation of the Image Not-Made-by-Hands.
  // reference/orders/2026-0816-order-services.txt, "Or, if Great Vespers alone
  // is served": Resurrectional Troparion, Tone 2 / Glory… Troparion of the
  // Image, Tone 2 / Now and ever… Troparion of the Feast, Tone 1. At the
  // Liturgy the Image LEADS: Resurrection / Image / Feast. The weekday OCA text
  // (reference/scrape/2024-08-16, a Friday) agrees: Vespers "Image / Glory…
  // now and ever… Dormition"; Liturgy "Image, Dormition"; kontakia Image, then
  // Dormition. This was the 08-15 eve D21 held in KNOWN_GLORY_GAPS. Added
  // 2026-12-15 (GL-014).
  ['8-16', { match: 'Image “Not-Made-By-Hands”', vespersTroparion: true, liturgyBeforeWindow: true }],
  // Leavetaking of the Transfiguration + St Tikhon of Zadonsk
  ['8-13', { match: 'Tikhon, Bishop of Voronezh', vespersTroparion: true }],
  // Forefeast of the Elevation + Founding of the Church of the Resurrection.
  // Only the missing hymns are restored; the kontakia SHAPE (which takes
  // Glory / Now) is left to the standard restructure — see memory
  // feedback_kontakia_shape_needs_measured_evidence.
  // At the Liturgy the Founding's troparion LEADS, ahead of the Forefeast's
  // (reference/scrape/2024-09-13.docx: Founding / Forefeast / St Cornelius) —
  // as does 8-16's Image (above); see `liturgyBeforeWindow`.
  ['9-13', { match: 'Founding of the Church', vespersTroparion: true, liturgyBeforeWindow: true }],
  // Afterfeast of the Elevation + Greatmartyr Eustathius Placidas.
  // reference/orders/2026-0920-order-services.txt, "Or, if Great Vespers alone
  // is served": Resurrectional Troparion, Tone 7 / Glory… Troparion of St.
  // Eustathius, Tone 4 / Now and ever… Troparion of the Feast, Tone 1 — and the
  // parish packet for 2026-09-19 prints exactly those three sheets. Without this
  // entry no co-commemoration was found, so windowCombinesGloryNow fired and the
  // Cross troparion sang under a combined "Glory… now and ever…" with Eustathius
  // absent from the service entirely. This is the 09-19 row that D21 was holding
  // in KNOWN_GLORY_GAPS as "not derivable"; the order and the packet both name
  // him, so it is now derived. Added 2026-09-19.
  ['9-20', { match: 'Eustáthios', vespersTroparion: true }],
  // Leavetaking of the Elevation + Apostle Quadratus of the Seventy
  ['9-21', { match: 'Quadratus', vespersTroparion: false }],
  // Afterfeast of the Entry + Apostles Philemon, Archippus, Apphia, Onesimus.
  // reference/orders/2026-1122-order-services.txt, "Or, if Great Vespers alone
  // is served": Resurrectional Troparion, Tone 8 / Glory… Troparion of the
  // Apostles, Tone 3 / Now and ever… Troparion of the Feast, Tone 4; and at the
  // Liturgy the Apostles' troparion after the Feast/Church, the kontakion at
  // "Glory…". The Tyler packet (docs/choir-packets/2026-11-19) prints the same
  // sheets with "Glory" pencilled over the Apostles. Without this entry the
  // Apostles were absent from both services. Added 2026-11-20; the 9-20 shape.
  ['11-22', { match: 'Philemon and Archippus', vespersTroparion: true }],
  // Forefeast of the Nativity, weekdays. The OCA texts for 2024-12-20, -21 and
  // -23 (reference/scrape/) print at Vespers "Troparion of the saint, Tone 4 /
  // Glory… now and ever… Troparion of the Forefeast, Tone 4", and at the
  // Liturgy the Forefeast troparion, then the saint's; kontakia saint, then
  // Forefeast. Without these entries the saint was absent from Vespers and the
  // Forefeast troparion was followed by a Dismissal Theotokion. 12-22 has no
  // weekday OCA text in reference/; Raphaela's December 22 prints St
  // Anastasia's troparion and kontakion after the Forefeast's Vespers, the same
  // shape. On a Sunday (the Holy Fathers on 12-20) the principal is the movable
  // Sunday, not the Forefeast, so FEAST_CYCLE_TITLE keeps these off it.
  // Added 2026-12-12.
  ['12-20', { match: 'Ignatius the God-Bearer', vespersTroparion: true }],
  ['12-21', { match: 'Juliana of Nicomedia', vespersTroparion: true }],
  ['12-22', { match: 'Great Martyr Anastasia', vespersTroparion: true }],
  ['12-23', { match: '10 Holy Martyrs of Crete', vespersTroparion: true }],
  // The Eve (FEAST_CYCLE_TITLE above) + Nun-Martyr Eugenia: the parish's
  // 2026-12-23 sheets print her troparion, then the Eve's (pp.7–9).
  ['12-24', { match: 'Eugenia of Rome', vespersTroparion: true }],
]);

/**
 * The co-commemorations for a feast-window principal on month `mo`, day `dy`
 * (fixed-calendar, already Old-Style-adjusted by the caller if needed).
 * Empty unless the principal is a window and the date has an entry.
 */
function feastWindowCoCommemorations(rankedAll, principal, mo, dy) {
  if (!principal || !FEAST_CYCLE_TITLE.test(principal.title || '')) return [];
  const entry = FEAST_WINDOW_COCOMMEMORATIONS.get(`${mo}-${dy}`);
  if (!entry) return [];
  return (rankedAll || [])
    .filter(c => c.id !== principal.id && (c.title || '').includes(entry.match))
    .map(c => ({ ...c, vespersTroparion: !!entry.vespersTroparion,
                     sundayLiturgyTroparion: entry.sundayLiturgyTroparion !== false,
                     liturgyBeforeWindow: !!entry.liturgyBeforeWindow }));
}

// Co-celebration hints from orthocal use "/" or ";" as separators between
// the day's commemorations, with the FIRST segment being the primary by
// OCA typikon precedence. Example: "St Tikhon, Patriarch of Moscow / Holy
// Apostle James, Son of Alphaeus" — Tikhon is the rank-bearer; the slash
// is co-celebration, not equality. Splitting lets us score each segment
// independently so token-count from the secondary doesn't drown out the
// primary's match (which previously caused 10-09 to land on James).
function splitHintSegments(hint) {
  return hint.split(/\s*[;/]\s*/).map(s => s.trim()).filter(s => s.length);
}

// Returns true if `titleTokens` has a sufficient overlap with `hint` (any
// segment thereof) to consider them the same saint. Threshold: ≥1 shared
// proper-name token AND ≥ half of the segment's tokens land. The conservative
// guard and the override-search use the same heuristic so they agree on what
// counts as a hit.
function hintMatches(titleTokens, hint) {
  for (const segment of splitHintSegments(hint)) {
    const hintTokens = tokenizeTitle(segment);
    if (!hintTokens.length) continue;
    const hintSet = new Set(hintTokens);
    let score = 0;
    for (const t of hintSet) if (fuzzyMatch(titleTokens, t)) score++;
    if (score >= 1 && score * 2 >= hintSet.size) return true;
  }
  return false;
}

/**
 * Picks the principal commemoration whose troparion/kontakion is sung at the
 * service by honoring orthocal's saint ordering, with a conservative guard.
 *
 * Algorithm:
 *   1. If fallback title is a moveable-cycle entry (Afterfeast/Forefeast/
 *      Bright-N/Lenten-Nth-Sunday/etc.), keep fallback. Orthocal doesn't
 *      carry these; rebinding would always be wrong.
 *   2. If fallback title matches ANY orthocal saint hint, keep fallback.
 *      Catches deliberate-OCA-disagreement cases (Mary of Egypt Apr 1)
 *      where orthocal's principal is different but it still acknowledges our
 *      saint somewhere in saints[]/feasts[].
 *   3. Otherwise iterate orthocal hints in order; for each, find the best-
 *      matching candidate in `notable`. Return the first sufficient match.
 *   4. Fall back to the caller-supplied fallback if no candidate matches.
 */
function pickPrincipalByOrthocalOrder(notable, orthocalData, fallback) {
  if (!notable?.length) return fallback ?? null;
  if (fallback?.title && MOVEABLE_CYCLE_TITLE.test(fallback.title)) return fallback;

  const hints = [
    ...(Array.isArray(orthocalData?.feasts) ? orthocalData.feasts : []),
    ...(Array.isArray(orthocalData?.saints) ? orthocalData.saints : []),
  ];
  if (!hints.length) return fallback ?? notable[0];

  // Conservative guard: if our default is in orthocal's pool at all, keep it.
  if (fallback?.title) {
    const fbTokens = new Set(tokenizeTitle(fallback.title));
    if (fbTokens.size > 0 && hints.some(h => hintMatches(fbTokens, h))) {
      return fallback;
    }
  }

  // Default not in pool — search for a better candidate, orthocal order first.
  // Iterate segments within each hint so co-celebration entries surface their
  // primary (e.g. "St Tikhon / Holy Apostle James" yields Tikhon first).
  for (const hint of hints) {
    for (const segment of splitHintSegments(hint)) {
      const hintTokens = tokenizeTitle(segment);
      if (!hintTokens.length) continue;
      const hintSet = new Set(hintTokens);
      let best = null, bestScore = 0;
      for (const comm of notable) {
        const titleSet = new Set(tokenizeTitle(comm.title));
        let score = 0;
        for (const t of hintSet) if (fuzzyMatch(titleSet, t)) score++;
        if (score > bestScore) { best = comm; bestScore = score; }
      }
      if (best && bestScore >= 1 && bestScore * 2 >= hintSet.size) return best;
    }
  }
  return fallback ?? notable[0];
}

// Path-A targeted principal overrides. On afterfeast/forefeast days the picker
// keeps the moveable-cycle entry as principal (menaion-principal.js:179), which
// buries a co-commemorated polyeleos/great saint whose doxastikon the parish
// actually sings. A full rank-aware picker is high-blast-radius (56 collision
// days) and needs the rank data curated first; until then this is a small,
// hand-verified per-date map ('M-D' → saint-title substring) that forces the
// principal to the named saint when present. Each entry is checked against the
// ocanwa parish baseline and rendered output. Keep it minimal and cited.
const PRINCIPAL_OVERRIDES = new Map([
  // Nov 15: Martyrs and Confessors Gurias, Samonas and Abibus of Edessa, over
  // Ven. Paisius Velichkovsky. Orthocal's `saints[]` for this date reads
  //     ['Begin Nativity Fast', 'Our Venerable Father Paisius Velichkovsky']
  // and omits the Martyrs ENTIRELY — identically in all four vendored years
  // (2025-2028), so this is settled upstream behaviour, not a one-year glitch.
  // That is why it belongs here and not in orthocal-corrections.js, whose own
  // rule says a disagreement with our menaion data "is NOT a correction; that
  // is what the principal picker is for".
  //
  // The picker's conservative guard keeps our default when it appears anywhere
  // in orthocal's pool; the Martyrs do not appear, so it rebound to Paisius —
  // who has a troparion but NO stichera and saint_type 'monastic'. The
  // sticheraData chain then skipped the donor branch (gated on
  // `!primary.saint_type`) and fell through to the General Menaion MONASTIC
  // set, so Lord-I-Call sang four generic Tone 8 hymns under Paisius's name.
  //
  // Evidence, all outside orthocal:
  //   - reference/orders/2026-1115-order-services.txt heads the day "Holy
  //     Martyrs and Confessors Gurias, Samonas, and Abibus, of Edessa" and
  //     appoints "3 stichera of the Martyrs, Tone 4", "Glory... Martyrs,
  //     Tone 2" at both Lord-I-Call and the Aposticha.
  //   - The choir packet for 2026-11-14 (docs/choir-packets/2026-11-11) prints
  //     exactly those: Tone 4 for the Martyrs, and the Tone 2 Glory "Edessa
  //     rejoices, for she is enriched with the shrine of the three martyrs".
  //   - Our own commemoration 2342 already holds all of them; 2345 (Paisius)
  //     holds none.
  // Substring "Gurias" matches only 2342 among the six commemorations on
  // this date. Surfaced 2026-11-12 reviewing the packet.
  ['11-15', 'Gurias'],
  // Sep 16: Afterfeast of the Elevation + Great Martyr Euphemia the All-praised.
  // Parish sings Euphemia's Glory ("O all-glorious Euphemia") as the doxastikon.
  ['9-16', 'Euphemia'],
  // Aug 9: Afterfeast of the Transfiguration + Glorification of St. Herman of
  // Alaska. Orthocal lists Herman under feasts[], and the OCA order for the day
  // gives him polyeleos rank (Wisdom paremias at Vespers, Magnification at
  // Matins, second Liturgy propers) — but "Afterfeast " matches
  // MOVEABLE_CYCLE_TITLE, so the picker pinned the Afterfeast and buried him.
  // Surfaced 2026-08-07 by the weekly judge against the OCA order file.
  ['8-9', 'Herman'],
  // Jan 11: Afterfeast of the Theophany + Ven. Theodosius the Great, the
  // Cenobiarch, whom the OCA calendar ranks polyeleos. Same shape as 8-9 and
  // 9-16 — "Afterfeast " matches MOVEABLE_CYCLE_TITLE so the picker pins the
  // feast window and buries the saint. Substring is "Theodosius the Great",
  // not "Theodosius": three commemorations on this date match the bare name and
  // only the Cenobiarch (id 72) has his own stichera.
  //
  // Surfaced 2026-08-08 by the rank-coverage sweep. Two sibling cases found the
  // same way are NOT fixed here — 8-13 (Leavetaking of the Transfiguration
  // burying St Tikhon of Zadonsk) and 9-21 (Leavetaking of the Elevation burying
  // Apostle Quadratus) — because neither saint has proper stichera, so an
  // override would swap the feast's own texts for General-Menaion generics.
  // Those need the feast-plus-saint blend that 8-9 required, not a one-line map
  // entry.
  ['1-11', 'Theodosius the Great'],
  // Sep 24: Synaxis of All Saints of Alaska over Protomartyr Thecla. The OCA
  // order (reference/orders/2023-0924-order-services.txt) makes the New Martyrs
  // of Alaska principal and brackets Thecla "sung whenever the Superior
  // wishes"; Tyler sings Alaska first (confirmed by Ryan, 2026-09-23). The
  // picker had only chosen the Synaxis because Thecla's stichera were mis-keyed
  // onto it; re-keying them (435d4cb) handed Thecla the day. The Synaxis still
  // has no stichera of its own — those await the parish booklet.
  ['9-24', 'Synaxis of All Saints of Alaska'],
]);

// If the date has a curated override and a matching commemoration exists in the
// candidate pool, return it; otherwise return the unchanged pick.
// `extraOverrides` (optional) is a per-request 'M-D' → title-substring map,
// e.g. a parish's own overrides; it layers ON TOP of the global map and wins.
// Phase 1 callers pass none (global map only); Phase 2 threads parish overrides.
function applyPrincipalOverride(mm, dd, candidates, primary, extraOverrides) {
  const key  = `${mm}-${dd}`;
  const want = (extraOverrides && (extraOverrides.get ? extraOverrides.get(key) : extraOverrides[key]))
            || PRINCIPAL_OVERRIDES.get(key);
  if (!want || !Array.isArray(candidates)) return primary;
  const match = candidates.find(c => (c.title || '').includes(want));
  return match || primary;
}

// Patron of the temple on HIS OWN feast: the patron is the principal
// commemoration for that parish, whatever the general calendar ranks first.
// `temple` is the parish rubric { commemorationId, naturalKey: "MM-DD/slug" };
// `mm`/`dd` are the FIXED-feast month/day the callers already compute, so an
// Old-Calendar parish matches on its own reckoning.
//
// Only a feast window yields the day back: "if it is a feast or afterfeast,
// St John gets trumped by the feast" (Tyler choir director, 2026-09-24 blast).
// A Great Feast itself never reaches here: its services are feast-only.
//
// Surfaced 2026-11-30 by the Tyler packet for 12-03/12-04. The OCA calendar
// ranks Glorification of Hotovitzky and Barbara ahead of St John of Damascus,
// so the parish's patronal Great Vespers sang Barbara at Lord I Call and
// Hotovitzky's troparion, where the director's booklet is St John throughout.
function isTempleDay(mm, dd, temple) {
  const m = /^(\d{1,2})-(\d{1,2})\b/.exec(temple?.naturalKey || '');
  return !!m && Number(m[1]) === Number(mm) && Number(m[2]) === Number(dd);
}

function applyTemplePrincipal(mm, dd, candidates, primary, temple) {
  if (!temple?.commemorationId || !Array.isArray(candidates)) return primary;
  if (!isTempleDay(mm, dd, temple)) return primary;
  if (primary && MOVEABLE_CYCLE_TITLE.test(primary.title || '')) return primary;
  if (candidates.some(c => FEAST_CYCLE_TITLE.test(c.title || ''))) return primary;
  return candidates.find(c => c.id === temple.commemorationId) || primary;
}

/**
 * Loads orthocal JSON for a civil date (YYYY-MM-DD) from the vendored cache.
 * Returns null when out-of-window or unreadable — callers should treat as
 * "no override signal" and use the menaion default.
 */
function loadOrthocalForDate(date) {
  if (!date) return null;
  const p = path.resolve(__dirname, '..', '..', 'data', 'orthocal', `${date}.json`);
  if (!fs.existsSync(p)) return null;
  // Same upstream corrections the cache layer applies — this reader bypasses
  // fetchOrthocalDay, so it has to ask for them itself or the two disagree.
  try { return applyOrthocalCorrections(date, JSON.parse(fs.readFileSync(p, 'utf8'))); }
  catch { return null; }
}

module.exports = {
  pickPrincipalByOrthocalOrder,
  applyPrincipalOverride,
  applyTemplePrincipal,
  isTempleDay,
  loadOrthocalForDate,
  tokenizeTitle,
  MOVEABLE_CYCLE_TITLE,
  FEAST_CYCLE_TITLE,
  windowClaimsNowAndEver,
  FEAST_WINDOW_COCOMMEMORATIONS,
  feastWindowCoCommemorations,
};
