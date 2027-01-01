'use strict';

// Builds a liturgy spec object from orthocal.info API data. Used when no
// hand-authored liturgy key exists for the date.
//
// Provides: variant, entrance hymn, epistle (with full text), gospel (with full text),
//           megalynarion, communion hymn, dismissal (with day-of-week patron),
//           troparia/kontakia from Octoechos + Menaion DB.

const {
  calculatePascha,
  fixedFeastDate,
  getDayOfWeek,
  getFeastRank,
  getGreatFeastKey,
  getLiturgicalSeason,
  getLiturgyVariant,
  getTone,
  getTrisagionSubstitution,
  isSoulSaturday,
  getWeekOfLent,
} = require('../../calendar-rules');

const { getMenaionRanked }      = require('./menaion');
const { buildBeatitudesTroparia } = require('./beatitudes');
const { loadVariableSourceJSON } = require('./variable-source-overlay');
const { srcOf, srcAt, withSrc }  = require('./src-address');
/** A new object built from `from`'s fields keeps `from`'s address (GL-134). */
const keepSrc = (obj, from) => withSrc(obj, srcOf(from));
/** A new `{ text }` object whose text is the string at node[key]: the address
 *  of that string (the node's address plus `key`). */
const textAt = (obj, node, key) => withSrc(obj, srcAt(node, [String(key)]));
const WE_HAVE_SEEN_SRC = Symbol.for('gladsomelight.src.weHaveSeen');

// Source address (GL-134) of a hymn whose text is written into this module
// (MENAION_HYMN_OVERRIDES): kind 'code', since no translation layer reaches it.
const THIS_FILE = 'server-lib/sources/liturgy-from-orthocal.js';
const overrideSrc = (title, field) =>
  ({ kind: 'code', file: THIS_FILE, name: `MENAION_HYMN_OVERRIDES[${JSON.stringify(title)}].${field}` });

// Per-commemoration overrides applied when the Menaion DB injects a known
// troparion or kontakion. Lookup is by exact menaion title. Lets us swap the
// translation/wording for hymns where the DB's translation differs from the
// parish wording. Keyed on title; each entry may override the troparion text,
// kontakion text, tone, or the rubric prefix. Source attribution lives in the
// value so the choice is auditable.
//
// HTM = Holy Transfiguration Monastery, Boston — the classic "crimson and
// fine linen" rendering of the Synaxis of All Saints troparion (Greek
// πορφύρα → crimson rather than purple). Default chosen because the OCA
// wording from Orthocal reads "purple and linen", but several parishes (and
// most published booklets) sing the HTM wording.
const MENAION_HYMN_OVERRIDES = {
  'Synaxis of All Saints': {
    _source: 'HTM-Boston',
    troparion: {
      tone: 4,
      text: 'As with crimson and fine linen is Thy Church adorned throughout the world with the blood of Thy Martyrs; through them she crieth out to Thee, O Christ God: Send down upon Thy people Thy compassions, grant peace to Thy commonwealth, and to our souls great mercy.',
    },
    kontakion: {
      tone: 8,
      text: 'As first-fruits of nature unto the Planter of created things, the world doth offer to Thee, O Lord, the God-bearing Martyrs. By their entreaties, through the Theotokos, preserve Thy Church and the fullness thereof in profound peace, O most merciful One.',
    },
  },
};
const { propersFor } = require('./propers');
const { saintNames } = require('./dismissal-spec');
const { movableEntry } = require('./movable-commemorations');

// ── Provenance tags ─────────────────────────────────────────────────────────
// Every variable text this builder hands the assembler carries `source`: the
// BOOK it came from where the selection logic below names one unambiguously
// (octoechos, menaion, triodion, pentecostarion, feast, general-menaion), the
// non-book source where it does not (orthocal for the readings, the
// daily-propers / liturgy-defaults tables, 'parish' for a stack's own text).
// `sourceRef` adds the specific file, table key or parish variant where that
// says more. `_source` stays what it is everywhere else: a TRANSLATION tag
// carried by the data (HTM-Boston, stSergius-pentecostarion…), which
// `audit --print` lists as a provenance gap — so attribution detail never goes
// there. The assembler copies all three onto the ServiceBlock, which is what
// the provenance ratchet (scripts/provenance-sweep.js) and D23 read.
//
// Tagging never mutates a shared table: GREAT_FEAST_VARIANTS and friends are
// module-level caches, so every tag is a shallow copy. An existing `source`
// on a data entry wins (the Beatitudes blend sets its own).
function tagged(obj, source, extra) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj, source: obj.source || source };
  if (extra && extra.sourceRef) out.sourceRef = extra.sourceRef;
  return out;
}
const taggedAll = (arr, source, extra) => (arr || []).map(x => tagged(x, source, extra));

// The Menaion table also holds the year's Triodion and Pentecostarion
// commemorations, keyed by their distance from Pascha (`pascha_offset`). A row
// with an offset is a moveable-cycle text, whichever table it is stored in —
// up to All Saints (+56), where the Pentecostarion ends. A later keyed row is
// a movable Menaion commemoration (the Synaxis of the Saints of North America,
// +63) and keeps its book.
const PENTECOSTARION_LAST_DAY = 56;
function bookOfComm(comm) {
  const off = comm?.paschaOffset;
  if (off === null || off === undefined) return 'menaion';
  if (off > PENTECOSTARION_LAST_DAY) return 'menaion';
  return off < 0 ? 'triodion' : 'pentecostarion';
}
/** One book for a group of commemorations sharing a hymn; 'unknown' if mixed. */
function bookOfComms(comms) {
  const books = new Set(comms.map(bookOfComm));
  return books.size === 1 ? [...books][0] : 'unknown';
}

/** Did the stack's variable-source cascade change what `pick` reads? Then the
 *  text is the parish's own, not the base table's. */
function stackSupplied(file, stack, pick) {
  if (!stack) return false;
  const mine = pick(loadVariableSourceJSON(file, stack) || {});
  if (mine === undefined || mine === null) return false;
  return JSON.stringify(mine) !== JSON.stringify(pick(loadVariableSourceJSON(file, null) || {}));
}

const { pickPrincipalByOrthocalOrder, applyPrincipalOverride, applyTemplePrincipal,
        FEAST_CYCLE_TITLE,
        windowClaimsNowAndEver,
        feastWindowCoCommemorations } = require('./menaion-principal');

// A Sunday inside a Great Feast's afterfeast (through the leavetaking) sings
// the feast's Liturgy propers beside the Sunday's: Resurrection + Feast
// prokeimenon and alleluia, the festal megalynarion instead of "It is truly
// meet", and the feast koinonikon after "Praise the Lord from the heavens".
// Every OCA order in reference/orders/ for such a Sunday prints this —
// 2022-0206/2023-0205 Meeting, 2022-0807 Transfiguration, 2022-0821/2023-0820
// Dormition, 2022-0911/2023-0910 Nativity of the Theotokos, 2026-1122 Entry,
// 2023-0326 Annunciation. The texts already live in great-feast-variants.json;
// before 2026-11-20 nothing attached them on the Sunday, so the Entry,
// Meeting and Nativity-of-the-Theotokos afterfeast Sundays sang "It is truly
// meet" and none of these Sundays had the feast prokeimenon or koinonikon.
//
// Excluded on purpose: Theophany, the Elevation and the Nativity of Christ
// have their own "Sunday After" sets (the orders print those, not the feast's);
// the Beheading is a lesser feast whose order prints no feast propers.
// Keyed off the window commemoration's TITLE, which is the feast calendar's
// own statement that the day lies in the window.
const AFTERFEAST_SUNDAY_FEASTS = [
  [/\bMeeting of our Lord\b/i,                       'meeting'],
  [/\bTransfiguration\b/i,                           'transfiguration'],
  [/\bDormition\b/i,                                 'dormition'],
  [/\bNativity of the (?:Mother of God|Theotokos)\b/i, 'nativityTheotokos'],
  [/\bEntry of the Most Holy\b/i,                    'entryTheotokos'],
  [/\bAnnunciation\b/i,                              'annunciation'],
];
const AFTERFEAST_WINDOW_TITLE = /^(?:Afterfeast|Leavetaking) of /i;

// Falls back from the menaion DB's `saint_type` column when it's missing —
// most commonly on "Uncovering of the relics of …", "Translation of the relics
// of …", "Repose of …", "Glorification of …" rows where the scraper left
// saint_type blank but the saint's category is clear from the title text.
// Order matters: check more-specific terms (Hieromartyr) before less-specific
// (Bishop, Hierarch, Martyr).
function inferSaintTypeFromTitle(title) {
  if (!title) return null;
  if (/Hieromartyr/i.test(title))                            return 'hieromartyr';
  if (/\bVenerable\b/i.test(title))                          return 'monastic';
  if (/\bApostle/i.test(title))                              return 'apostle';
  if (/\bProphet\b/i.test(title))                            return 'prophet';
  if (/\b(Bishops?|Archbishops?|Patriarchs?|Metropolitans?|Popes?|Hierarchs?)\b/i.test(title)) return 'hierarch';
  if (/\bMartyr/i.test(title))                               return 'martyr';
  return null;
}

/** Joins saint titles with commas and a trailing "and" for the troparion/kontakion
 *  rubric when multiple commemorations share a hymn (e.g. "X, Y, and Z"). */
function joinTitles(titles) {
  if (titles.length === 1) return titles[0];
  if (titles.length === 2) return `${titles[0]} and ${titles[1]}`;
  return `${titles.slice(0, -1).join(', ')}, and ${titles[titles.length - 1]}`;
}

/** Dedup key for grouping commemorations that share a troparion/kontakion.
 *
 * For commemorations without a saint_type (feasts, synaxes): byte-exact text
 * is the only safe key — two distinct feasts may share part of a hymn.
 *
 * For typed saints (prophet/hierarch/monastic/martyr/etc): the General Menaion
 * uses the same template across saints of a type, with only a vocative name
 * substituted ("O our holy father Methodius/Elisha/Niphon, pray to Christ…").
 * Bucket by (saint_type, tone, first sentence) — distinct troparia of the
 * same saint_type don't share opening phrases like "By a flood of tears", so
 * this collapses generic templates without over-merging. */
// Commemorations (other than the principal) that orthocal lists among the
// day's FEASTS — the saints the order sings beside a movable Sunday. Matched
// on two or more shared name words, since orthocal abbreviates ("Repose Ven.
// Herman of Alaska, Wonderworker of All America" vs our "Repose of Venerable
// Herman of Alaska, …").
const NAME_STOPWORDS = new Set(['saint', 'saints', 'holy', 'venerable', 'repose',
  'sunday', 'martyr', 'martyrs', 'with', 'their', 'those', 'from', 'that']);
function nameWords(t) {
  return new Set(String(t || '').toLowerCase().split(/[^a-z]+/)
    .filter(w => w.length >= 4 && !NAME_STOPWORDS.has(w)));
}
function orthocalFeastCommemorations(notable, principal, feasts) {
  const feastWords = (feasts || []).map(nameWords);
  return (notable || []).filter(c => {
    if (!principal || c.id === principal.id) return false;
    const w = nameWords(c.title);
    return feastWords.some(fw => [...w].filter(x => fw.has(x)).length >= 2);
  });
}

function dedupKey(commType, tone, text) {
  if (!commType) return `exact\t${tone}\t${text}`;
  const firstSentence = (text.split(/[.!?\n]/)[0] || '').trim();
  return `template\t${commType}\t${tone}\t${firstSentence}`;
}

// Given orthocal's list of readings for a service-source, return the primary
// reading and the secondary reading per OCA practice. Special-cycle overrides
// (Sunday-before/after-X, Forefathers, Forefeast, Great Feast on Sunday) come
// from orthocal with description != "" and sit at slot [0]; their presence
// suppresses the regular Sunday-cycle reading in slot [1] (description == "").
// A co-celebrated saint reading further down (description != "") survives as
// the secondary. When the primary itself is empty-desc (regular cycle), the
// next reading is the secondary regardless of its description.
//
// When multiple saint-co-celebration readings exist and a principal-title hint
// is provided, prefer the saint reading whose description-keyword overlaps the
// principal commemoration title (e.g., "Angels" wins over "Unmercenaries" when
// the principal is "Synaxis of the Archangel Michael"). Falls back to first
// non-empty-desc reading when no match.
function pickPrimaryAndSecondary(all, principalTitle) {
  const first = all[0] || null;
  if (!first) return [null, null];
  const saintReadings = all.slice(1).filter(r => r.description);
  const pickSaint = () => {
    if (saintReadings.length === 0) return null;
    if (saintReadings.length === 1 || !principalTitle) return saintReadings[0];
    const titleLower = principalTitle.toLowerCase();
    const score = r => {
      const descWords = r.description.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
      let s = 0;
      for (const w of descWords) {
        if (titleLower.includes(w)) { s += 2; continue; }
        // Stem fallback: "Angels" → "angel" matches "archangel"
        if (w.endsWith('s') && titleLower.includes(w.slice(0, -1))) { s += 1; continue; }
        if (w.endsWith('ies') && titleLower.includes(w.slice(0, -3) + 'y')) { s += 1; continue; }
      }
      return s;
    };
    const ranked = saintReadings.slice().sort((a, b) => score(b) - score(a));
    return score(ranked[0]) > 0 ? ranked[0] : saintReadings[0];
  };
  if (first.description) return [first, pickSaint()];
  return [first, pickSaint() || all[1] || null];
}

/** Identity of a reading for duplicate detection — the pericope citation, which
 *  is what a reader would announce. Falls back to the display string. */
function readingKey(r) {
  if (!r) return null;
  return String(r.display || r.pericope?.display || r.desc || '').trim().toLowerCase();
}

/** Pauline epistles addressed to a person: announced "to Timothy", not "to the". */
const PAULINE_TO_A_PERSON = new Set(['Timothy', 'Titus', 'Philemon']);

function buildLiturgyFromOrthocal(orthocalData, dateStr, srcs, style = 'new', opts = {}) {
  // opts.includeLesserSaints — when true, include every Menaion commemoration
  //   with a troparion/kontakion at Liturgy. Default (false) renders only the
  //   principal commemoration (the rank-dictating one — i.e., the saint whose
  //   stichera and rank drove the day's order). Lesser-rank co-commemorations
  //   are dropped from Liturgy troparia/kontakia, matching standard OCA parish
  //   practice (they are still kept at Matins). Patron-of-temple and the
  //   Resurrection troparion/kontakion are layered separately and unaffected.
  // opts.includeSecondGospel — when true, render the secondary (feast or
  //   saint) Gospel alongside the primary (Sunday-cycle) Gospel. Default
  //   (false) renders only the primary, matching standard OCA practice of
  //   reading one Gospel even when a polyeleos+ feast appoints its own. Both
  //   Epistles always render unaffected (Epistle doubling is the norm).
  // opts.includeSecondKoinonikon — tri-state, because the two secondary-
  //   koinonikon sources have opposite defaults:
  //     unset (undefined) — cocelebrated-overlay koinonikon off, General-
  //       Menaion (polyeleos+ saint) koinonikon on. Matches OCA practice: on a
  //       polyeleos Sunday the saint's Communion Verse IS sung, whereas a
  //       cocelebrated overlay's is an opt-in extra.
  //     true  — render both sources.
  //     false — render neither; the parish sings one Communion Verse only.
  //   Kept tri-state so an unset parish keeps today's output and an explicit
  //   `false` is actually honored (it used to be a no-op on any day with
  //   General-Menaion propers).
  // opts.stack — the active translation / parish overlay id. Needed because
  //   some variable-source reads happen DEEP in the build (the Beatitudes
  //   blend opens Menaion and feast-canon files itself) rather than through
  //   the already-cascaded `srcs`. Passing it lets those reads go through the
  //   per-stack cascade in sources/variable-source-overlay.js. Omitting it is
  //   safe and yields the shared base text.
  //   It also selects the propers tables (GL-141): great-feast-variants,
  //   pentecostarion-sunday-overrides, daily-propers and the rest are read
  //   through the stack's overlays (propers.js propersFor), so a committed or
  //   private overlay of those files reaches this Liturgy.
  //   And its jurisdiction picks the Liturgy (GL-088): an Antiochian Nativity
  //   or Theophany Eve on a weekend is Chrysostom, and the feast is Basil
  //   (calendar/liturgy-day.js getLordsFeastEveForm).
  const {
    GREAT_FEAST_VARIANTS,
    PENTECOSTARION_SUNDAY_OVERRIDES,
    COCELEBRATED_OVERLAYS,
    LITURGY_DEFAULTS,
    DAY_PATRONS,
    COMMUNION_HYMNS,
    SUNDAY_PROKEIMENA,
    SUNDAY_ALLELUIA,
    WEEKDAY_PROKEIMENA,
    WEEKDAY_ALLELUIA,
    LENTEN_SUNDAY_PROKEIMENA,
    LENTEN_SUNDAY_ALLELUIA,
    LENTEN_SUNDAY_COMMUNION,
    HOLY_FATHERS_PROPER,
    SUNDAY_BEFORE_ELEVATION_PROPER,
    SUNDAY_AFTER_ELEVATION_PROPER,
    FOUNDING_CHURCH_PROPER,
    FOREFATHERS_SUNDAY_PROPER,
    SUNDAY_BEFORE_NATIVITY_PROPER,
    SUNDAY_BEFORE_THEOPHANY_PROPER,
    SUNDAY_AFTER_NATIVITY_PROPER,
    GENERAL_MENAION_PROPERS,
  } = propersFor(opts.stack);
  const includeLesserSaints       = !!opts.includeLesserSaints;
  const includeSecondGospel       = !!opts.includeSecondGospel;
  // Opt-in: only an explicit `true` attaches a cocelebrated-overlay koinonikon.
  const overlayKoinonikonOptIn    = opts.includeSecondKoinonikon === true;
  // Opt-out: only an explicit `false` suppresses the polyeleos+ saint's.
  const secondKoinonikonAllowed      = opts.includeSecondKoinonikon !== false;

  const [yr, mo, dy] = dateStr.split('-').map(Number);
  const date    = new Date(Date.UTC(yr, mo - 1, dy));
  const dow     = getDayOfWeek(date);
  const tone    = getTone(date);
  const jurisdiction = opts.stack
    ? require('../overlays/jurisdiction-propers').jurisdictionOf(opts.stack) : null;
  const variant = getLiturgyVariant(date, style, { jurisdiction });
  const isBasil  = variant === 'basil';
  const isSunday = dow === 'sunday';
  const tk       = `tone${tone}`;

  // ── Paschal period detection ────────────────────────────────────────────────
  // "Christ is risen" opening, Paschal megalynarion, and "We Have Seen" replacement
  // apply from Pascha through the Leavetaking (Wed before Ascension = Pascha + 38).
  const pascha = calculatePascha(date.getUTCFullYear());
  const DAY = 86400000;
  const daysSincePascha = Math.round((date - pascha) / DAY);
  const isPaschalPeriod = daysSincePascha >= 0 && daysSincePascha <= 38;
  // Ascension (Pascha+39) through Apodosis of Ascension (Friday before Pentecost = Pascha+47).
  // During this period the Troparion of the Ascension replaces "We have seen the true Light"
  // and is used as the seasonal Theotokos magnification at the dismissal.
  // Source: OCA Department of Liturgical Music & Translations service text (2026-0521-tt.docx).
  const isAscensionAfterfeast = daysSincePascha >= 39 && daysSincePascha <= 47;
  // Pentecost (Pascha+49) through Apodosis of Pentecost (Saturday after Pentecost = Pascha+55).
  // Same substitution rule as Ascension afterfeast: "We have seen the true Light" is replaced
  // by the Troparion of Pentecost. Pascha+48 is the Saturday of Souls before Pentecost — a
  // memorial day, not part of the feast window. Pascha+56 is All Saints Sunday.
  const isPentecostAfterfeast = daysSincePascha >= 49 && daysSincePascha <= 55;

  // Transfiguration afterfeast (Aug 6 feast through the Aug 13 leavetaking).
  // The festal megalynarion "Magnify, O my soul, the Lord Who was transfigured
  // on Mount Tabor" replaces "It is truly meet" for the whole period, not just
  // on the feast — same rule the Ascension afterfeast already follows for its
  // dismissal introit. Fixed-date, so it goes through fixedFeastDate to stay
  // correct on the old calendar (civil Aug 19-26).
  //
  // Surfaced 2026-08-07 auditing 8-09 (St. Herman of Alaska): the Liturgy sang
  // "It is truly meet" where the OCA order prints the festal megalynarion.
  const tfAdj = fixedFeastDate(date, style);
  const isTransfigurationAfterfeast =
    tfAdj.getUTCMonth() === 7 && tfAdj.getUTCDate() >= 6 && tfAdj.getUTCDate() <= 13;

  // Dormition afterfeast (Aug 15 feast through the Aug 23 leavetaking) — the
  // same rule, for the same reason. The OCA order for 2026-08-16 prints, under
  // "Instead of 'It is truly meet…'", both "The Angels, as they looked…" and
  // "The limits of nature are overcome…"; great-feast-variants.dormition
  // already carries them as one text, and it was rendering only on Aug 15.
  //
  // Surfaced 2026-08-09 by the weekly judge on the 8-16 Liturgy, one of nine
  // findings for a Sunday inside this window.
  const isDormitionAfterfeast =
    tfAdj.getUTCMonth() === 7 && tfAdj.getUTCDate() >= 15 && tfAdj.getUTCDate() <= 23;

  // Elevation of the Cross afterfeast (Sep 14 feast through the Sep 21
  // leavetaking) — the same rule as the Transfiguration and Dormition windows
  // above. Every OCA order in the window prints, under "Instead of 'It is truly
  // meet…'", "Magnify, O my soul, the most precious Cross of the Lord!" and
  // "Thou art a mystical Paradise…" (2023-0917, 2024-0915, 2025-0921,
  // 2026-0920). We sang "It is truly meet" for the whole period.
  // Found 2026-09-19 reviewing the 9-20 choir packet.
  const isElevationAfterfeast =
    tfAdj.getUTCMonth() === 8 && tfAdj.getUTCDate() >= 14 && tfAdj.getUTCDate() <= 21;

  // Pentecostarion Sunday overrides (defined at module scope, see top).
  const pentOverride = isSunday ? PENTECOSTARION_SUNDAY_OVERRIDES[daysSincePascha] : null;

  // Co-celebrated overlays (defined at module scope, see top). A movable
  // commemoration is keyed "pascha+N" (the Synaxis of the Saints of North
  // America, the 2nd Sunday after Pentecost, is "pascha+63") and wins over the
  // day's fixed "M-D" entry; a fixed-date key for a movable day sang it on the
  // wrong day in every year but the one it was written in.
  const paschaKey = daysSincePascha >= 0 ? `pascha+${daysSincePascha}` : null;
  const hasPaschaEntry = paschaKey
    && !!(loadVariableSourceJSON('cocelebrated-overlays.json', opts.stack)?.[paschaKey]
          || COCELEBRATED_OVERLAYS[paschaKey]);
  const overlayKey = hasPaschaEntry ? paschaKey : `${mo}-${dy}`;
  // Read through the variable-source cascade so a stack can carry its own
  // wording for a date's saint propers (Tyler's choir sings St Nicholas'
  // prokeimenon as "The righteous one shall rejoice…", 12-04 packet p.7).
  const overlay = loadVariableSourceJSON('cocelebrated-overlays.json', opts.stack)?.[overlayKey]
               || COCELEBRATED_OVERLAYS[overlayKey] || null;
  // A co-celebrated saint's own propers: Menaion texts, held in
  // cocelebrated-overlays.json — or the parish's wording of them when its
  // stack overrides that field.
  const tagOverlay = (field) => {
    const v = overlay?.[field];
    if (!v) return v;
    return stackSupplied('cocelebrated-overlays.json', opts.stack, d => d?.[overlayKey]?.[field])
      ? tagged(v, 'parish', { sourceRef: `${opts.stack}/cocelebrated-overlays.json` })
      : tagged(v, 'menaion', { sourceRef: 'cocelebrated-overlays.json' });
  };

  // ── Scripture readings from the API ──────────────────────────────────────────
  const readings   = orthocalData.readings || [];
  const epistleAll = readings.filter(r => r.source === 'Epistle');
  const gospelAll  = readings.filter(r => r.source === 'Gospel');
  // Primary/secondary reading selection happens further down — it needs the
  // principal commemoration title so the saint-co-celebration secondary can
  // be matched against it (resolves cases like Nov 8 where orthocal returns
  // both an "Unmercenaries" and an "Angels" reading and we want "Angels" to
  // win because the principal is Synaxis of the Archangel Michael).
  let epistleR, epistleR2, gospelR, gospelR2;

  // orthocal returns the generic book name "Apostol" for all epistles; the
  // actual book lives in the display field (e.g. "Acts 16.16-34",
  // "Romans 6.18-23"). Derive a proper liturgical announcement from it.
  //   Acts → "the Acts of the Holy Apostles"
  //   Pauline → "the Epistle of the Holy Apostle Paul to the X" (to a
  //             church) or "… Paul to X" (to a person: Timothy, Titus, Philemon)
  //   Catholic → "the Epistle of the Holy Apostle X"
  function announceEpistleBook(display) {
    if (!display) return 'Epistle';
    const m = display.match(/^((?:[123] )?[A-Za-z]+)/);
    const book = m ? m[1] : null;
    if (!book) return 'Epistle';
    // Phrasing slots in after "The reading from the " — return the part
    // that follows. (No leading "the".)
    if (/^Acts$/i.test(book)) return 'Acts of the Holy Apostles';
    const paulineMap = {
      Romans: 'Romans',
      '1 Corinthians': 'Corinthians', '2 Corinthians': 'Corinthians',
      Galatians: 'Galatians', Ephesians: 'Ephesians',
      Philippians: 'Philippians', Colossians: 'Colossians',
      '1 Thessalonians': 'Thessalonians', '2 Thessalonians': 'Thessalonians',
      '1 Timothy': 'Timothy', '2 Timothy': 'Timothy',
      Titus: 'Titus', Philemon: 'Philemon', Hebrews: 'Hebrews',
    };
    if (book in paulineMap) {
      // A letter to a church takes the article, one to a person does not:
      // "to the Romans", "to Timothy". OCA's Sluzhebnik (St Tikhon's,
      // Liturgy of St Basil, p. 114): "the first (or second) Epistle of the
      // holy Apostle Paul to (the) ___", for Corinthians or Timothy.
      const addressee = paulineMap[book];
      const to = PAULINE_TO_A_PERSON.has(addressee) ? addressee : `the ${addressee}`;
      return `Epistle of the Holy Apostle Paul to ${to}`;
    }
    const catholicMap = {
      James: 'James', '1 Peter': 'Peter', '2 Peter': 'Peter',
      '1 John': 'John', '2 John': 'John', '3 John': 'John', Jude: 'Jude',
    };
    if (book in catholicMap) {
      return `Catholic Epistle of the Holy Apostle ${catholicMap[book]}`;
    }
    return book;
  }

  // Extract full passage text from orthocal's passage[] array
  function extractPassageText(reading) {
    if (!reading?.passage?.length) return null;
    return reading.passage.map(v => v.content).join(' ');
  }

  // ── Great Feast + season detection (needed by troparia, prokeimenon, etc.) ──
  const season = getLiturgicalSeason(date);
  const feastKey = getGreatFeastKey(date, style);
  const feast    = feastKey ? GREAT_FEAST_VARIANTS[feastKey] : null;

  // Menaion principal commemoration — computed once, used by both the
  // troparia/kontakia injection blocks below AND the General Menaion propers
  // attachment further down (polyeleos+ Sundays get a secondary prokeimenon /
  // alleluia / koinonikon keyed off the principal saint's category).
  // opts carries the parish rubrics, incl. menaionOverrides (see
  // server-lib/sources/menaion-overrides.js).
  // `weekday` moves a movable commemoration stored on a fixed month-day (the
  // Sunday of the Forefathers, on 12-13) onto the Sunday it falls on.
  // `date`: the year's Triodion / Pentecostarion rows land on their own day
  // (pascha_offset), not on the month-day they were scraped on.
  const ranked       = getMenaionRanked(mo, dy, { ...opts, weekday: dow, date: dateStr });
  let menaionPrincipal = ranked?.notable
    ? pickPrincipalByOrthocalOrder(ranked.notable, orthocalData, ranked.principal)
    : null;
  // Per-date principal override (applied post-picker, same as Vespers/Matins).
  // Searches ranked.all so an override saint with no troparion is still reachable.
  menaionPrincipal = applyPrincipalOverride(mo, dy, ranked?.all, menaionPrincipal, opts.principalOverrides);
  // The parish's patron leads on his own feast (feast windows excepted).
  menaionPrincipal = applyTemplePrincipal(mo, dy, ranked?.all, menaionPrincipal, opts.temple);

  // ── Sunday of the Holy Fathers (Ecumenical Councils) detection ──────────────
  // The movable Sunday commemorating the Fathers of the First Six Councils
  // (July 13-19) or the Seventh Council (Oct 11-17). Both carry a complete
  // second set of Liturgy propers — prokeimenon (Tone 4), alleluia (Tone 1),
  // Gospel (John 17:1-13), koinonikon ("Rejoice in the Lord…"), and 4 Ode-3
  // Beatitude troparia — layered on top of the Sunday-cycle propers. Orthocal's
  // second Epistle (Hebrews 13:7-16) already comes through; the rest were
  // silently dropped until this hook (surfaced 2026-07-19 auditing Pent-7).
  // Detect from orthocal's feasts (independent of the menaion principal pick).
  // Guarded to Sundays with no Great Feast / Pentecostarion override so the
  // Paschal "Fathers of the 1st Council" Sunday (handled via pentOverride) and
  // the Sunday-before-Nativity Forefathers are left untouched.
  const holyFathersSunday = isSunday && !feast && !pentOverride
    && (orthocalData.feasts || []).some(t => /fathers\b.*\bcouncil/i.test(t || ''));

  // The Fathers Sundays do NOT share a Beatitudes canon, though one detector
  // used to serve both. Per the OCA orders:
  //   2026-07-19 (First Six Councils) — Ode 3 of the 1st Canon, Tone 6
  //   2026-10-11 (Seventh Council)    — Ode 3,                  Tone 8
  // `holy-fathers-councils.json` is the SIX Councils canon (its own _source
  // cites lit_hf6councils_pent7). Applying it to the Seventh Council Sunday put
  // JULY's hymns into an October Liturgy, where a reader caught it aloud on
  // 2026-10-11. We do not hold the Seventh Council's Tone 8 canon, so that
  // Sunday falls back to the Octoechos Beatitudes rather than borrowing — a
  // missing commemoration is a smaller fault than four wrong hymns read out.
  // See features/beatitudes-fathers-canon.md.
  const sixCouncilsSunday = holyFathersSunday
    // orthocal says "Fathers of the 1st Six Ecumenical Councils" vs "Fathers of
    // the Seventh Ecumenical Council" — the words are not adjacent, so match on
    // `six` alone. "Seventh" contains no word-boundary `six`.
    && (orthocalData.feasts || []).some(t => /\bsix\b.*\bcouncils?\b/i.test(t || ''));
  const fathersBeatitudesCanon = sixCouncilsSunday ? 'holy-fathers-councils' : null;

  // Sunday Before the Exaltation of the Cross (movable, orthocal feast "Sunday
  // before Elevation"). Unlike the Fathers, its prokeimenon (Tone 6) and
  // alleluia (Tone 1) are THE Sunday set — they replace the Octoechos-tone
  // pair rather than attach as a secondary. And unlike the Forefathers /
  // Sunday-before-Nativity overrides that pickPrimaryAndSecondary was written
  // for, the Sunday-cycle Epistle and Gospel are NOT suppressed: the OCA order
  // reads "Galatians 6:11-18 and 2 Corinthians 4:6-15 read as one" (2026-0913;
  // same shape in the 2025-09-07 text). Surfaced 2026-09-13 against the choir
  // packet: we sang the ordinary Tone-6 alleluia and dropped both cycle
  // readings. Narrow regex: "Sunday after Elevation" is a different set.
  const sundayBeforeElevation = isSunday && !feast && !pentOverride
    && (orthocalData.feasts || []).some(t => /sunday before (the )?(elevation|exaltation)/i.test(t || ''));

  // Sunday of the Holy Forefathers (the Sunday between Dec 11 and 17). Its
  // prokeimenon and alleluia REPLACE the Sunday-cycle pair — every Forefathers
  // order prints only "Prokeimenon: Forefathers, Tone 4" (2022-1211 …
  // 2026-1213), where the Holy Fathers orders print "Resurrection … and
  // Fathers" — and "Rejoice in the Lord…" is a prescribed second koinonikon.
  // We sang the Tone-of-the-week pair and one koinonikon in every year.
  // Found 2026-12-10 against the choir packet (docs/choir-packets/2026-12-10).
  const forefathersSunday = isSunday && !feast && !pentOverride
    && (orthocalData.feasts || []).some(t => /sunday of the (holy )?forefathers/i.test(t || ''));
  // The Sunday before the Nativity (the Sunday of the Holy Fathers, Dec 18-23)
  // has the same shape: its prokeimenon and alleluia REPLACE the Sunday pair
  // and "Rejoice in the Lord…" is prescribed beside "Praise the Lord…"
  // (2022-1218, 2024-1222, 2025-1221, 2026-1220). Same prokeimenon as the
  // Forefathers, a different alleluia (Ps. 43). Orthocal's "Sunday before
  // Nativity – Eve of Nativity" (a Sunday 12-24, next 2028) is a different
  // service and is excluded, as in the movable-commemorations registry.
  // Found 2026-12-11: 2026-12-20 sang "O how magnified are Thy works".
  const sundayBeforeNativity = isSunday && !feast && !pentOverride
    && (orthocalData.feasts || []).some(t => /^sunday before (the )?nativity\s*$/i.test(t || ''));
  // The Sunday before the Theophany: its prokeimenon and alleluia replace the
  // Sunday pair too, but it prescribes no second koinonikon (orders 2027-0103,
  // 2026-0104; 2025-0105 prints the same on the Eve itself, orthocal's "– Eve of
  // Theophany"). Found 2027-01-01: 2027-01-03 sang the Tone 6 alleluia for Tone 8.
  const sundayBeforeTheophany = isSunday && !feast && !pentOverride
    && (orthocalData.feasts || []).some(t => /^sunday before (the )?theophany\b/i.test(t || ''));
  const forefathersPropersKey = forefathersSunday ? 'forefathersSundayProper'
    : sundayBeforeNativity ? 'sundayBeforeNativityProper'
    : sundayBeforeTheophany ? 'sundayBeforeTheophanyProper' : null;
  // Per field: a stack may reword one of the three and leave the rest.
  const forefathersPropersTag = (field) => (forefathersPropersKey
    && stackSupplied('daily-propers.json', opts.stack, d => d?.[forefathersPropersKey]?.[field]))
    ? { source: 'parish', sourceRef: `${opts.stack}/daily-propers.json#${forefathersPropersKey}` }
    : { source: 'daily-propers' };
  const forefathersProper = forefathersSunday
    ? (loadVariableSourceJSON('daily-propers.json', opts.stack)?.forefathersSundayProper || FOREFATHERS_SUNDAY_PROPER)
    : sundayBeforeNativity
      ? (loadVariableSourceJSON('daily-propers.json', opts.stack)?.sundayBeforeNativityProper || SUNDAY_BEFORE_NATIVITY_PROPER)
      : sundayBeforeTheophany
        ? (loadVariableSourceJSON('daily-propers.json', opts.stack)?.sundayBeforeTheophanyProper || SUNDAY_BEFORE_THEOPHANY_PROPER)
        : null;

  // Sunday AFTER the Exaltation (orthocal feast "Sunday after Elevation") — a
  // different set from the Sunday Before in two ways that matter:
  //
  //  - Its prokeimenon and alleluia ATTACH AS .secondary rather than replacing
  //    the Octoechos pair. The 2025-0921 order spells it out — "Prokeimenon:
  //    Resurrection, Tone 6 … and Feast, Tone 7" / "Alleluia: Resurrection,
  //    Tone 6 and Feast, Tone 1"; 2023-0917, 2024-0915 and 2026-0920 abbreviate
  //    to the feast half only, which is what made this look like a replacement.
  //  - Its Epistle and Gospel are TWO separate pericopes, not "read as one":
  //    the Sunday-Before order says "read as one" explicitly and these do not,
  //    and reference/scrape/2025-09-21.docx prints them as two numbered
  //    readings. So they take `.secondary`, not `continuation`.
  //
  // Found 2026-09-19 reviewing the 9-20 choir packet against the order: we sang
  // the ordinary Sunday set alone and dropped the entire feast half.
  const sundayAfterElevation = isSunday && !feast && !pentOverride
    && (orthocalData.feasts || []).some(t => /sunday after (the )?(elevation|exaltation)/i.test(t || ''));

  // 9-13, Commemoration of the Founding of the Church of the Resurrection
  // (Holy Sepulchre) at Jerusalem — a doxology-rank commemoration with its own
  // full Liturgy set (prokeimenon Tone 4, alleluia Tone 2, Hebrews 3:1-4,
  // Matthew 16:13-18, koinonikon "I have loved the beauty of Thy house").
  // Orthocal supplies the readings (description "Church"); the rest were
  // silently dropped. Attached as .secondary on the day cycle. Verified on a
  // Sunday (2026-09-13 order); the weekday shape (whether it displaces the
  // daily cycle as primary) is unverified — the 2024-09-13 text is a Friday
  // with transferred readings and does not settle it.
  const foundingChurchDay = mo === 9 && dy === 13 && !feast && !pentOverride;

  // The Fathers head the Liturgy troparia/kontakia AND readings (per OCA order)
  // even though their commemoration is stichera-poor. The stichera-ranked picker
  // would otherwise elevate a stichera-rich co-celebration (e.g. Seraphim of
  // Sarov on 7-19), flipping the troparion/kontakion and the secondary
  // epistle/Gospel to the wrong saint. Force the Fathers as principal BEFORE the
  // readings pick so Hebrews 13:7-16 / John 17:1-13 resolve as the secondaries.
  if (holyFathersSunday) {
    const fathersComm = (ranked?.all || []).find(c => /fathers\b.*\bcouncil/i.test(c.title || ''));
    if (fathersComm) menaionPrincipal = fathersComm;
  }

  // Afterfeast/forefeast commemoration when it is NOT the principal — i.e. a
  // saint outranks the feast window. Its troparion and kontakion are still sung:
  // the troparion directly after the Resurrection troparion, the kontakion at
  // "Now and ever…" in place of the Kontakion-Theotokion. Per the OCA order for
  // 8-09 (St. Herman of Alaska inside the Transfiguration afterfeast):
  //   Troparion of the Resurrection / of the Feast / of St. Herman
  //   Kontakion of the Resurrection / Glory… St. Herman / Now… the Feast
  // `includeLesserSaints` is false by default, which dropped the feast row
  // entirely — but a feast window is not a lesser saint.
  //
  // A registered movable Sunday can name window rows FEAST_CYCLE_TITLE misses
  // (`feastWindowTitle`): the Nativity's 12-26 and 12-27 rows are "Second /
  // Third Day of the Nativity of our Lord", not "Afterfeast of …", so on the
  // Sunday after the Nativity in 2026 (12-27) and 2027 (12-26) the Feast's
  // troparion and kontakion were never sung (orders 2023-1231 … 2026-1227:
  // "Resurrection / Feast / Righteous Ones; Glory… Righteous Ones / Now and
  // ever… Feast").
  const earlyMovable = movableEntry(menaionPrincipal?.title);
  const isWindowRow = (title) => FEAST_CYCLE_TITLE.test(title || '')
    || !!earlyMovable?.feastWindowTitle?.test(title || '');
  const feastCycleComm = (ranked?.notable || []).find(
    c => c.id !== menaionPrincipal?.id && isWindowRow(c.title));
  const feastCycleTrop = feastCycleComm?.troparia?.find(t => t.type === 'troparion');
  const feastCycleKont = feastCycleComm?.troparia?.find(t => t.type === 'kontakion');

  // The window can also BE the principal — 2026-08-16 is the Afterfeast of the
  // Dormition with the Image Not-Made-by-Hands beside it. `feastCycleComm`
  // deliberately excludes the principal (its hymns come through the ordinary
  // principal path), but the "Now and ever…" claim belongs to the window
  // whichever slot it occupies, so it still has to be marked as one.
  //
  // Without this the Sunday-kontakia restructure in api-liturgy.js sees no
  // feastCycle kontakion, hands "Now and ever…" to the generic
  // Kontakion-Theotokion, and drops the window's kontakion off the end.
  const principalIsFeastWindow =
    !!menaionPrincipal && FEAST_CYCLE_TITLE.test(menaionPrincipal.title || '');

  // Does the feast troparion sing SECOND, immediately after the Resurrection?
  //
  // Measured across every OCA order in reference/orders/ (2022-2026) that
  // prints a feast troparion in the Liturgy "Troparia and Kontakia" block —
  // 35 of 36 read:
  //     Resurrection > Feast > Church (if of Patron Saint) > Saint(s)
  // The code previously generalised from the single order that does NOT
  // (2026-08-16), treating "the window is sung last" as the rule, which put
  // the feast last on every window Sunday. On 2026-09-20 that gave
  // Resurrection > Patron > Eustathius > Cross against the order's
  // Resurrection > Cross > Church > Eustathius. Found 2026-09-19 reviewing the
  // choir packet, whose sheets are stacked in the order's own sequence.
  //
  // Two conditions narrow it, both from orders that contradicted a broader
  // first attempt (each caught by an existing contract, not by reasoning):
  //
  //  1. GREAT feasts only. 2026-08-30's Beheading afterfeast is a LESSER
  //     window: its order prints no "Troparion of the Feast" at all and puts
  //     the Church second — moving the afterfeast up broke
  //     lesser-feast-window INV-3.
  //  2. Named exceptions, where a co-commemoration leads the window:
  //     2026-08-16 (the Image Not-Made-by-Hands) and 2026-09-13 (the Founding
  //     of the Church of the Resurrection, which broke 9-13 INV-5). Two
  //     instances are not a rule and nothing in the data separates "a
  //     co-commemoration that outranks the window" from one that does not, so
  //     they are named rather than derived.
  const GREAT_WINDOW = /(Dormition|Elevation of the Cross|Exaltation of the Cross|Entry (?:of|into) the|Meeting of our Lord|Nativity of our Lord|Nativity of the (?:Mother of God|Theotokos)|Theophany|Transfiguration|Annunciation|Pentecost)/i;
  const WINDOW_TROPARION_SINGS_LAST = new Set(['08-16', '09-13']);
  const windowSingsSecond =
    principalIsFeastWindow
    && GREAT_WINDOW.test(menaionPrincipal.title || '')
    && !WINDOW_TROPARION_SINGS_LAST.has(
         `${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`);

  // Being a window and CLAIMING "Now and ever…" are two different things: only
  // a Great Feast's window displaces the Kontakion-Theotokion. See
  // `windowClaimsNowAndEver`. `principalIsFeastWindow` still governs
  // co-commemoration selection and overlay placement, which are about the
  // window existing, not about which slot it takes.
  const principalWindowClaimsNow =
    !!menaionPrincipal && windowClaimsNowAndEver(menaionPrincipal.title);

  // Co-commemorations on a feast-window day (St Tikhon inside the Transfiguration
  // leavetaking, the Founding of the Church inside the Forefeast of the Cross…):
  // their troparion and kontakion are sung beside the window's. The map lives in
  // menaion-principal.js, shared with the Vespers troparia.
  //
  // A date whose cocelebrated-overlays.json entry already carries the
  // co-commemoration's troparion/kontakion is served by the overlay, which is
  // the Liturgy's carrier for it (and the parish's wording, via the stack).
  // Taking the map entry too sang the saint twice: 8-16's Image — wired into
  // the map for the Vespers Glory (GL-014) — printed its troparion in two
  // translations and its kontakion twice. The map still drives Vespers there.
  const overlayCarriesSaintHymns = !!(overlay?.troparion || overlay?.kontakion);
  const coCommemorations = (!principalIsFeastWindow || includeLesserSaints || overlayCarriesSaintHymns)
    ? []
    : feastWindowCoCommemorations(ranked?.all, menaionPrincipal, mo, dy);

  // The movable Sunday of the Forefathers sings beside a saint that orthocal
  // lists as a FEAST of the day — 2026-12-13: ["Sunday of the Forefathers",
  // "Repose Ven. Herman of Alaska, …"]. The OCA order: troparia Resurrection /
  // Forefathers / St. Herman; kontakia "Glory… St. Herman / Now and ever…
  // Forefathers". The principal-only default dropped Herman from both. A saint
  // orthocal lists only under `saints` (the bracketed "sung whenever the
  // Superior wishes" ones) is not added. Matched on shared name words.
  const movablePrincipal = movableEntry(menaionPrincipal?.title);
  // The Sunday before the Nativity is the opposite case (`displacesSaints`):
  // 2026-1220 prints "Resurrection / Fathers / Forefeast; Glory… Fathers / Now
  // and ever… Forefeast", though orthocal lists St John of Kronstadt among
  // that day's feasts. So are the Fathers of the First Six Councils
  // (`liturgyPrincipalOnly`): every order 2022-0717 … 2026-0719 prints
  // "Resurrection / Fathers; Glory… Fathers", though orthocal lists St Seraphim
  // as a feast of 2026-07-19 (the order brackets him).
  const movableCoComms = (movablePrincipal && !movablePrincipal.displacesSaints
      && !movablePrincipal.liturgyPrincipalOnly && !includeLesserSaints)
    ? orthocalFeastCommemorations(ranked?.notable, menaionPrincipal, orthocalData.feasts)
    : [];

  // Now resolve primary/secondary readings. When orthocal returns a special-
  // cycle override as the primary, the regular Sunday-cycle reading is
  // suppressed; a co-celebrated saint reading further down survives. The
  // principal title disambiguates when multiple saint readings exist.
  const principalTitle = menaionPrincipal?.title || feast?.title || null;
  [epistleR, epistleR2] = pickPrimaryAndSecondary(epistleAll, principalTitle);
  [gospelR,  gospelR2 ] = pickPrimaryAndSecondary(gospelAll,  principalTitle);

  // Sunday Before the Exaltation: the Sunday-cycle reading pickPrimaryAndSecondary
  // just suppressed is read straight after the Sunday-Before pericope, under
  // the one announcement ("read as one"). It is a continuation of the primary,
  // not a second reading — the Founding / saint reading keeps `.secondary`.
  // A movable Sunday that displaces the day's saints displaces their readings
  // too. Orthocal lists St Stephen's Acts 6:8-7:5,47-60 and Matthew 21:33-42
  // beside the Sunday after the Nativity on 2026-12-27; the 2026-1227 order
  // reads only "Galatians 1:11-19 / Matthew 2:13-23". A Theotokos reading is
  // not a displaced saint's: orthocal pairs the Synaxis' Hebrews 2:11-18 with
  // the Sunday on 2027-12-26 (no OCA order in hand for a Sunday 12-26).
  if (movablePrincipal?.displacesSaints) {
    const displaced = r => !!r?.description
      && !/theotokos|nativity|before|after|fathers/i.test(r.description);
    if (displaced(epistleR2)) epistleR2 = null;
    if (displaced(gospelR2))  gospelR2  = null;
  }

  let epistleCont = null, gospelCont = null;
  if (sundayBeforeElevation) {
    const cycle = all => all.find(r => r !== all[0] && !r.description) || null;
    if (epistleR?.description) epistleCont = cycle(epistleAll);
    if (gospelR?.description)  gospelCont  = cycle(gospelAll);
  }

  // Sunday AFTER the Exaltation: same suppression, different remedy. Orthocal
  // tags the FIRST reading "Sunday after Elevation" and leaves the Sunday-cycle
  // reading undescribed, so pickPrimaryAndSecondary — which treats a described
  // first reading as a special-cycle override that suppresses the rest —
  // returned [Gal 2:16-20, null] and dropped 2 Cor 6:1-10 and Matt 25:14-30
  // entirely. The orders read "Galatians 2:16-20 AND 2 Corinthians 6:1-10", with
  // no "read as one", so the cycle reading is a genuine SECOND reading here,
  // not a continuation of the first.
  if (sundayAfterElevation) {
    const cycle = all => all.find(r => r !== all[0] && !r.description) || null;
    if (epistleR?.description && !epistleR2) epistleR2 = cycle(epistleAll);
    if (gospelR?.description  && !gospelR2)  gospelR2  = cycle(gospelAll);
  }

  // Weekday great-saint feast suppression flag.
  // When a Vigil- or Polyeleos-rank saint falls on a weekday (i.e. not Sunday,
  // and not one of the 12 Great Feasts of the Lord/Theotokos which take the
  // `feast` branch), OCA practice is that the saint's propers REPLACE the
  // daily/weekday cycle rather than layering as a secondary:
  //   - prokeimenon / alleluia / koinonikon: saint becomes primary; daily dropped
  //   - epistle / gospel: feast reading becomes primary; daily dropped
  //   - dismissal: dayPatron commemoration ("bodiless Powers of Heaven" on Mon,
  //     "the Forerunner John" on Tue, etc.) is suppressed
  //
  // The principal-feast troparion/kontakion already replace the day's cycle.
  // This flag closes the symmetric gap for prokeimenon/alleluia/koinonikon/
  // readings/dismissal.
  //
  // Surfaced 2026-06-28 by auditing 2026-06-29 SS Peter and Paul (Monday):
  // weekday-Angels prokeimenon/alleluia/epistle/koinonikon all bleeding through,
  // and the feast Gospel was missing entirely (only the daily Matt 12.9-13).
  const feastRank   = getFeastRank(date, style);
  const isWeekdayGreatSaintFeast = !isSunday
                                   && (feastRank === 'vigil' || feastRank === 'polyeleos')
                                   && !feast && !pentOverride;

  if (isWeekdayGreatSaintFeast) {
    // Promote the saint's reading to primary. pickPrimaryAndSecondary returns
    // [daily, saint] when first.description is empty and a later entry has a
    // non-empty description, so flip them.
    //
    // EPISTLE: reorder, do NOT drop. The OCA calendar appoints BOTH on these
    // days — 2026-05-08 lists Acts 10.44-11.10 and 1 John 1.1-7; 2026-06-19
    // lists Romans 9.6-19 and Jude 1-10 — and this file's own opts contract
    // already says "Both Epistles always render unaffected (Epistle doubling is
    // the norm)". Until now the daily was set to null, so only one ever
    // rendered and the contract was quietly false.
    //
    // This over-corrected when it was written (2026-06-28, for SS Peter and Paul
    // on a Monday): the bug there was the daily bleeding through INSTEAD of the
    // feast's, and the fix deleted the daily rather than reordering it. Every
    // polyeleos/vigil weekday since has lost its cycle Epistle — during the
    // Pentecostarion that means losing the daily Acts reading.
    if (epistleR && epistleR2 && !epistleR.description && epistleR2.description) {
      [epistleR, epistleR2] = [epistleR2, epistleR];
    }
    // Read once when the cycle and the saint land on the SAME pericope. On
    // 2026-12-05 (St Savva) orthocal itself lists Galatians 5.22-6.2 twice —
    // the Saturday daily and the venerable-saint reading are the same monastic
    // passage. Faithful to the source, but it is read once, not twice. Only one
    // date in 2026, and invisible until the line above stopped deleting the
    // cycle Epistle.
    if (epistleR && epistleR2 && readingKey(epistleR) === readingKey(epistleR2)) {
      epistleR2 = null;
    }
    // GOSPEL: still drop. One Gospel on these days is deliberate — see
    // opts.includeSecondGospel, "standard OCA practice of reading one Gospel
    // even when a polyeleos+ feast appoints its own", with a parish opt-in.
    if (gospelR && gospelR2 && !gospelR.description && gospelR2.description) {
      [gospelR, gospelR2] = [gospelR2, null];
    }
  }

  // ── Troparia & Kontakia ──────────────────────────────────────────────────────
  // Great Feasts & Pentecostarion feast Sundays: use only the feast's own
  // troparia/kontakia (no resurrectional, no Menaion).
  const troparia = [];
  const kontakia = [];
  const feastOnly = !!feast?.troparia || !!(pentOverride?.feastOnly);

  if (feast?.troparia) {
    troparia.push(...taggedAll(feast.troparia, 'feast'));
  } else if (pentOverride?.troparia) {
    troparia.push(...taggedAll(pentOverride.troparia, 'pentecostarion'));
  } else if (!feastOnly) {
    // Start with resurrectional troparion (Sundays)
    const troparionRaw  = srcs.octoechos?.[tk]?.saturday?.vespers?.troparion;
    const troparionText = typeof troparionRaw === 'object' ? troparionRaw?.text : troparionRaw;
    if (isSunday && troparionText) {
      // `resurrection` marks it for the refrains-only Third Antiphon
      // (rubric antiphons.sundayRefrainsOnly, assemblers/liturgy.js).
      troparia.push(withSrc({ tone, rubric: `Troparion of the Resurrection, Tone ${tone}:`, text: troparionText,
                      source: 'octoechos', resurrection: true }, srcAt(srcs.octoechos, [tk, 'saturday', 'vespers', 'troparion'])));
    }

    // Feast-window troparion (see feastCycleComm above) — sits between the
    // Resurrection troparion and the day's saint. Skipped when the feast window
    // IS the principal, since the loop below already emits it.
    // EXCEPT under a movable Sunday that displaces the day's saints: there the
    // Sunday's own troparion precedes the window's. Every Sunday-before-the-
    // Nativity order inside the Forefeast prints "Resurrection / Fathers /
    // Forefeast" (2024-1222, 2025-1221, 2026-1220); we sang the Forefeast
    // second. Held back here and pushed after the Menaion loop below.
    // (`windowTroparionLast` on the registry entry; the Sunday after the
    // Nativity also displaces the saints but sings the Feast second.)
    const windowAfterPrincipal = !!movablePrincipal?.windowTroparionLast;
    let heldWindowTrop = null;
    if (feastCycleTrop && !includeLesserSaints) {
      (windowAfterPrincipal ? (t => { heldWindowTrop = t; }) : (t => troparia.push(t)))(withSrc({
        tone:   feastCycleTrop.tone,
        rubric: `Troparion of ${feastCycleComm.title}, Tone ${feastCycleTrop.tone}:`,
        text:   feastCycleTrop.text,
        source: bookOfComm(feastCycleComm),
        ...(feastCycleTrop._parishVariant ? { sourceRef: `parish-variant:${feastCycleTrop._parishVariant}` } : {}),
        // Same tag the window path sets: the patron-of-temple insertion in
        // routes/api-liturgy.js must land AFTER the feast. This branch already
        // emits the feast second; without the tag the patron was still spliced
        // in front of it (2026-08-09, 2026-01-11). Gated on GREAT-feast-ness so
        // a lesser window (2026-08-30's Beheading) keeps the Church second.
        feastWindow: GREAT_WINDOW.test(feastCycleComm.title || ''),
      }, srcOf(feastCycleTrop)));
    }

    // Inject Menaion troparia from DB.
    // Group by troparion text so commemorations sharing a generic troparion
    // (e.g. the "By a flood of tears..." monastic troparion used by every
    // venerable) collapse into a single combined rubric like
    // "Troparion of Methodius of Peshnosha, Elisha of Suma, and Niphon of Athos, Tone 8:"
    // — matching OCA OOS practice when multiple saints share a hymn.
    if (ranked?.notable) {
      // The window's troparion leads and the co-commemoration follows: every
      // weekday OCA text in reference/scrape/ prints it so — 2024-08-09 "Feast
      // / St. Herman", 2024-08-13 "Feast / St. Tikhon", 2024-01-03, 2024-01-10,
      // 2024-12-20/21/23 "Forefeast / saint". (The KONTAKIA run the other way,
      // the window last at "Now and ever…" — below.) This used to put the
      // co-commemoration first, which every one of those days sang. The
      // exception is flagged on the entry: 9-13's Founding leads the Forefeast,
      // 8-16's Image leads the Afterfeast of the Dormition.
      // Found 2026-12-12.
      const sourceComms = includeLesserSaints
        ? ranked.notable
        : movablePrincipal
          ? [menaionPrincipal, ...movableCoComms]
          : [...coCommemorations.filter(c => c.liturgyBeforeWindow),
             ...(menaionPrincipal ? [menaionPrincipal] : []),
             ...coCommemorations.filter(c => !c.liturgyBeforeWindow)];
      const groups = new Map();  // key -> { tone, text, titles: [], comms: [], _source, sourceRef }
      for (const comm of sourceComms) {
        // 1-3 on a Sunday: the Prophet brings his kontakion alone (FEAST_WINDOW_COCOMMEMORATIONS).
        if (isSunday && comm.sundayLiturgyTroparion === false) continue;
        const trop = comm.troparia.find(t => t.type === 'troparion');
        if (!trop) continue;
        const ovrEntry = MENAION_HYMN_OVERRIDES[comm.title];
        const ovr  = ovrEntry?.troparion;
        const tone = ovr?.tone ?? trop.tone;
        const text = ovr?.text ?? trop.text;
        const key  = dedupKey(comm.saint_type, tone, text);
        if (groups.has(key)) {
          groups.get(key).titles.push(comm.title);
          groups.get(key).comms.push(comm);
        } else {
          groups.set(key, { tone, text, titles: [comm.title], comms: [comm],
            _source: ovr ? ovrEntry._source : undefined,
            sourceRef: !ovr && trop._parishVariant ? `parish-variant:${trop._parishVariant}` : undefined,
            // The group sings its first commemoration's text, so that is its address.
            src: ovr ? overrideSrc(comm.title, 'troparion') : srcOf(trop) });
        }
      }
      for (const { tone, text, titles, comms, _source, sourceRef, src } of groups.values()) {
        troparia.push(withSrc({ tone, rubric: `Troparion of ${joinTitles(titles)}, Tone ${tone}:`, text,
          source: bookOfComms(comms), ...(_source ? { _source } : {}), ...(sourceRef ? { sourceRef } : {}) }, src));
      }
    }
    if (heldWindowTrop) troparia.push(heldWindowTrop);
  }

  if (feast?.kontakia) {
    // A feast-only day sings its one kontakion under the combined doxology —
    // every feast-only order in reference/orders/ (2023-0806 Transfiguration,
    // 2025-0914 Exaltation) prints "Glory… now and ever… Kontakion of the
    // Feast". The Sunday restructure in api-liturgy.js never touches feastOnly
    // days, so the connector has to be set here. A feast with two kontakia is
    // left alone (no order in hand says how the pair is connected).
    kontakia.push(...taggedAll(feast.kontakia.length === 1
      ? [{ ...feast.kontakia[0], connector: 'Glory to the Father, and to the Son, and to the Holy Spirit. Now and ever, and unto ages of ages. Amen.' }]
      : feast.kontakia, 'feast'));
  } else if (pentOverride?.kontakia) {
    kontakia.push(...taggedAll(pentOverride.kontakia, 'pentecostarion'));
  } else if (!feastOnly) {
    // Start with resurrectional kontakion (Sundays)
    const kontakionRaw = srcs.octoechos?.[tk]?.saturday?.vespers?.kontakion;
    // `noResurrectionKontakion`: the Sunday after the Nativity sings only
    // "Glory… Righteous Ones / Now and ever… Feast" — every order in hand
    // (2023-1231, 2024-1229, 2025-1228, 2026-1227) and the OCA texts of
    // 2024-12-29 and 2025-12-28 print no Resurrection kontakion.
    if (isSunday && kontakionRaw && !movablePrincipal?.noResurrectionKontakion) {
      const kText = typeof kontakionRaw === 'object' ? kontakionRaw.text : kontakionRaw;
      const kTone = typeof kontakionRaw === 'object' ? (kontakionRaw.tone ?? tone) : tone;
      if (kText) kontakia.push(withSrc({ tone: kTone, rubric: `Kontakion of the Resurrection, Tone ${kTone}:`, text: kText,
                                 source: 'octoechos' }, srcAt(srcs.octoechos, [tk, 'saturday', 'vespers', 'kontakion'])));
    }

    // Inject Menaion kontakia from DB. Group by text like troparia above so
    // shared kontakia (less common but possible for paired saints) collapse.
    if (ranked?.notable) {
      // The feast window is pulled out of the saint pool here and re-appended
      // below, because its kontakion claims the "Now and ever…" slot at the END
      // rather than a saint slot — it must not become the Glory kontakion.
      const sourceComms = (includeLesserSaints
        ? ranked.notable
        : movablePrincipal
          ? [...movableCoComms, menaionPrincipal]
          : [...coCommemorations, ...(menaionPrincipal ? [menaionPrincipal] : [])]
      ).filter(c => c.id !== feastCycleComm?.id);
      const groups = new Map();
      for (const comm of sourceComms) {
        const kont = comm.troparia.find(t => t.type === 'kontakion');
        if (!kont) continue;
        const ovrEntry = MENAION_HYMN_OVERRIDES[comm.title];
        const ovr  = ovrEntry?.kontakion;
        const tone = ovr?.tone ?? kont.tone;
        const text = ovr?.text ?? kont.text;
        const key  = dedupKey(comm.saint_type, tone, text);
        if (groups.has(key)) {
          groups.get(key).titles.push(comm.title);
          groups.get(key).comms.push(comm);
        } else {
          groups.set(key, { tone, text, titles: [comm.title], comms: [comm],
            _source: ovr ? ovrEntry._source : undefined,
            sourceRef: !ovr && kont._parishVariant ? `parish-variant:${kont._parishVariant}` : undefined,
            src: ovr ? overrideSrc(comm.title, 'kontakion') : srcOf(kont) });
        }
      }
      for (const { tone, text, titles, comms, _source, sourceRef, src } of groups.values()) {
        // The Forefathers' kontakion holds "Now and ever…" like a Great
        // Feast's window: "Glory… now and ever… Kontakion of the Forefathers"
        // alone (orders 2022-2025), "Now and ever…" after St Herman (2026).
        const isWindow = (principalWindowClaimsNow || !!movablePrincipal?.claimsNowAndEver)
                      && titles.includes(menaionPrincipal.title);
        kontakia.push(withSrc({
          tone, rubric: `Kontakion of ${joinTitles(titles)}, Tone ${tone}:`, text,
          source: bookOfComms(comms), ...(_source ? { _source } : {}), ...(sourceRef ? { sourceRef } : {}),
          ...(isWindow ? { feastCycle: true } : {}),
        }, src));
      }
    }

    // Feast-window kontakion, last — it holds "Now and ever…". `feastCycle`
    // tags it so the Sunday-kontakia restructure puts it where the
    // Kontakion-Theotokion ("Protection of Christians…") would otherwise go
    // instead of mistaking it for a second saint kontakion.
    if (feastCycleKont) {
      kontakia.push(withSrc({
        tone:   feastCycleKont.tone,
        rubric: `Kontakion of ${feastCycleComm.title}, Tone ${feastCycleKont.tone}:`,
        text:   feastCycleKont.text,
        source: bookOfComm(feastCycleComm),
        ...(feastCycleKont._parishVariant ? { sourceRef: `parish-variant:${feastCycleKont._parishVariant}` } : {}),
        // Untagged for a lesser feast's window: it is pushed last, so the
        // Sunday restructure reads it as an ordinary kontakion, sings it ahead
        // of the Glory, and leaves "Now and ever…" to the Theotokion — which
        // is what the 2026-08-30 order prints for the Beheading.
        ...((windowClaimsNowAndEver(feastCycleComm.title)
             || movablePrincipal?.feastWindowTitle?.test(feastCycleComm.title || ''))
          ? { feastCycle: true } : {}),
      }, srcOf(feastCycleKont)));
    }
  }

  // If no kontakia at all, add the default Theotokos kontakion as the final kontakion
  // (OCA rubric: when no other kontakion is appointed, "O protection of Christians..." is sung)
  // This is already handled by the dismissal troparia section, so leave kontakia empty if none found.

  // Layer co-celebrated saints onto troparia/kontakia. The saint's troparion is
  // appended after the feast troparion; the saint's kontakion is inserted BEFORE
  // the feast kontakion (per OCA combined-service layout — "Glory…" then saint
  // kontakion, then "Now and ever…" then feast kontakion).
  if (overlay?.troparion) {
    // The feast window's troparion is sung last, at "Now and ever…", so an
    // overlay saint goes IN FRONT of it — the OCA order for 2026-08-16 reads
    // Resurrection Tone 2, Image Tone 2, Feast Tone 1. Off a feast window the
    // append is unchanged.
    const windowTropIdx = principalIsFeastWindow
      ? troparia.findIndex(t => (t.rubric || '').includes(menaionPrincipal.title))
      : -1;
    if (windowTropIdx >= 0) troparia.splice(windowTropIdx, 0, tagOverlay('troparion'));
    else troparia.push(tagOverlay('troparion'));
  }

  // Move the window troparion into second place (see `windowSingsSecond`).
  if (windowSingsSecond) {
    const winIdx = troparia.findIndex(t => (t.rubric || '').includes(menaionPrincipal.title));
    const resIdx = troparia.findIndex(t => /Troparion of the Resurrection/.test(t.rubric || ''));
    if (resIdx >= 0 && winIdx > resIdx + 1) {
      const [win] = troparia.splice(winIdx, 1);
      troparia.splice(resIdx + 1, 0, win);
    }
    // Tag it so the patron-of-temple insertion in routes/api-liturgy.js lands
    // AFTER the feast — the orders read "Church (if of Patron Saint)" third.
    const taggedIdx = troparia.findIndex(t => (t.rubric || '').includes(menaionPrincipal.title));
    if (taggedIdx >= 0) troparia[taggedIdx].feastWindow = true;
  }

  const feastCycleKontIdx = kontakia.findIndex(k => k && k.feastCycle);
  if (overlay?.kontakion && feastCycleKontIdx >= 0) {
    // Feast-WINDOW date (afterfeast / forefeast / leavetaking). The window's
    // kontakion already sits last holding "Now and ever…", and anything the
    // overlay adds belongs immediately before it, at "Glory…" — so the order
    // reads Resurrection, Glory… saint, Now and ever… Feast, which is what the
    // OCA order prints for 2026-08-16 (Resurrection Tone 2, Image Tone 2,
    // Dormition Tone 2).
    //
    // The unshift branch below cannot serve this case: it assumes kontakia[0]
    // IS the feast kontakion, which holds on a Great Feast (5-21 Ascension +
    // Constantine and Helen) but not on a Sunday inside a feast window, where
    // kontakia[0] is the Resurrection. Applied there it would have moved the
    // "Now and ever…" onto the Resurrection kontakion and pushed the Image
    // ahead of it.
    kontakia.splice(feastCycleKontIdx, 0, {
      ...tagOverlay('kontakion'),
      connector: overlay.kontakion.connector
              || 'Glory to the Father, and to the Son, and to the Holy Spirit.',
    });
  } else if (overlay?.kontakion && kontakia.length > 0) {
    // Force "Now and ever..." connector onto the feast kontakion (was implicit default)
    kontakia[0] = { ...kontakia[0], connector: 'Now and ever, and unto ages of ages. Amen.' };
    kontakia.unshift(tagOverlay('kontakion'));
  } else if (overlay?.kontakion) {
    kontakia.push(tagOverlay('kontakion'));
  }

  // Communion hymn, Sunday/weekday/Lenten prokeimena and alleluia maps are loaded
  // at module scope from variable-sources/daily-propers.json. See top of file.

  // ── Cherubic Hymn override ───────────────────────────────────────────────────
  let cherubicOverride = null;
  if (season === 'holyWeek' && dow === 'thursday') cherubicOverride = 'great-thursday';
  if (season === 'holyWeek' && dow === 'saturday') cherubicOverride = 'great-saturday';

  // ── Build prokeimenon & alleluia ────────────────────────────────────────────
  let prokeimenon = null;
  let alleluia = null;

  // Determine Lenten Sunday key (if applicable)
  let lentenKey = null;
  if (isSunday && season === 'greatLent') {
    lentenKey = getWeekOfLent(date);
  } else if (isSunday && season === 'preLenten') {
    const pascha = calculatePascha(date.getUTCFullYear());
    const DAY = 86400000;
    const cheesefareDate = new Date(pascha.getTime() - 49 * DAY);
    const meatfareDate   = new Date(pascha.getTime() - 56 * DAY);
    if (date.getTime() === cheesefareDate.getTime()) lentenKey = 'cheesefare';
    if (date.getTime() === meatfareDate.getTime())   lentenKey = 'meatfare';
  }

  // Sunday inside a Great Feast's afterfeast — see AFTERFEAST_SUNDAY_FEASTS.
  // The window commemoration is the principal (11-22) or sits beside a saint
  // who outranks it (feastCycleComm). Lenten Sundays keep their own second set.
  const afterfeastWindowComm = principalIsFeastWindow ? menaionPrincipal : feastCycleComm;
  const afterfeastSundayKey =
    (isSunday && !feast && !pentOverride && lentenKey === null
      && AFTERFEAST_WINDOW_TITLE.test(afterfeastWindowComm?.title || ''))
      ? (AFTERFEAST_SUNDAY_FEASTS.find(([re]) => re.test(afterfeastWindowComm.title))?.[1] ?? null)
      : null;
  // The Sunday after the Nativity (Dec 26-31) carries the Righteous Ones' set
  // the same way: second prokeimenon, alleluia and koinonikon, and the
  // Nativity's "Magnify, O my soul… I behold a strange…" for "It is truly
  // meet" (daily-propers.json sundayAfterNativityProper; orders 2024-1229,
  // 2025-1228, 2026-1227). Its 12-26 and 12-27 window rows are not titled
  // "Afterfeast of …", and the Nativity is deliberately not in
  // AFTERFEAST_SUNDAY_FEASTS: on this Sunday the second set is the Righteous
  // Ones', not the Feast's. Before 2026-12-13 we sang the Sunday pair alone
  // and "It is truly meet".
  const sundayAfterNativity = isSunday && !feast && !pentOverride && !afterfeastSundayKey
    && (orthocalData.feasts || []).some(t => /^sunday after (the )?nativity\s*$/i.test(t || ''));
  const afterfeastSundayFeast = afterfeastSundayKey ? GREAT_FEAST_VARIANTS[afterfeastSundayKey]
    : sundayAfterNativity
      ? (loadVariableSourceJSON('daily-propers.json', opts.stack)?.sundayAfterNativityProper
         || SUNDAY_AFTER_NATIVITY_PROPER || null)
      : null;
  // Provenance of that second set: the Great-Feast variants, or daily-propers.
  const afterfeastSource = sundayAfterNativity ? 'daily-propers' : 'feast';
  const afterfeastLabel = afterfeastSundayFeast?.label || null;

  // Great Feast / Pentecostarion Sunday prokeimenon/alleluia override (highest priority)
  if (feast?.prokeimenon) {
    const fp = feast.prokeimenon;
    prokeimenon = keepSrc({ tone: fp.tone, refrain: fp.refrain, verse: fp.verse, source: 'feast' }, fp);
  } else if (pentOverride?.prokeimenon) {
    const pp = pentOverride.prokeimenon;
    prokeimenon = keepSrc({ tone: pp.tone, refrain: pp.refrain, verse: pp.verse, source: 'pentecostarion' }, pp);
  } else if (lentenKey !== null && LENTEN_SUNDAY_PROKEIMENA[lentenKey]) {
    const lp = LENTEN_SUNDAY_PROKEIMENA[lentenKey];
    prokeimenon = keepSrc({ tone: lp.tone, refrain: lp.refrain, verse: lp.verse,
                    source: 'triodion', sourceRef: 'daily-propers.json' }, lp);
    // Lenten commemoration Sundays (Palamas week 2, Climacus 4, Mary of Egypt 5)
    // sing the saint's proper prokeimenon in addition to the Sunday cycle.
    // Secondary is authored in daily-propers.json against the general-menaion
    // hierarch/monastic common. Cross Sunday (week 3) and Orthodoxy (week 1)
    // are self-contained — no secondary.
    if (lp.secondary) prokeimenon.secondary = tagged({ ...lp.secondary }, 'general-menaion', { sourceRef: 'daily-propers.json' });
  } else if (forefathersProper?.prokeimenon) {
    const fp = forefathersProper.prokeimenon;
    prokeimenon = keepSrc({ tone: fp.tone, label: fp.label, refrain: fp.refrain, verse: fp.verse,
                    ...forefathersPropersTag('prokeimenon') }, fp);
  } else if (sundayBeforeElevation && SUNDAY_BEFORE_ELEVATION_PROPER?.prokeimenon) {
    // Replaces the Octoechos-tone pair: this IS the Sunday's set.
    const bp = SUNDAY_BEFORE_ELEVATION_PROPER.prokeimenon;
    prokeimenon = keepSrc({ tone: bp.tone, label: bp.label, refrain: bp.refrain, verse: bp.verse, source: 'daily-propers' }, bp);
  } else if (isSunday && SUNDAY_PROKEIMENA[tone]) {
    // Read through the variable-source cascade so a stack can carry its own
    // wording (variable-sources/translations/<stack>/daily-propers.json).
    // St John of Damascus (Tyler) sings the Tone 1 verse as "Rejoice in the
    // Lord, ye righteous; praise becometh the upright" (Liturgy packet
    // 11.29.26 p.7). The module-level table stays the fallback.
    const sp = loadVariableSourceJSON('daily-propers.json', opts.stack)?.sundayProkeimena?.[tone]
            || SUNDAY_PROKEIMENA[tone];
    prokeimenon = keepSrc({ tone, refrain: sp.refrain, verse: sp.verse,
      ...(stackSupplied('daily-propers.json', opts.stack, d => d?.sundayProkeimena?.[tone])
        ? { source: 'parish', sourceRef: `${opts.stack}/daily-propers.json` }
        : { source: 'daily-propers' }) }, sp);
  } else if (!isSunday && !isWeekdayGreatSaintFeast && WEEKDAY_PROKEIMENA[dow]) {
    const wp = WEEKDAY_PROKEIMENA[dow];
    prokeimenon = keepSrc({ tone: wp.tone, refrain: wp.refrain, verse: wp.verse, source: 'daily-propers' }, wp);
  }

  // Attach co-celebrated secondary prokeimenon (e.g., Constantine & Helen on Ascension)
  if (prokeimenon && overlay?.prokeimenon) {
    prokeimenon = { ...prokeimenon, secondary: tagOverlay('prokeimenon') };
  } else if (!prokeimenon && isWeekdayGreatSaintFeast && overlay?.propersOnly && overlay.prokeimenon) {
    // Weekday great-saint feast: the daily cycle is suppressed above, so a
    // `propersOnly` entry — the saint's OWN prokeimenon, standing in for the
    // General Menaion category common — is the primary set, and the common
    // below must not stack on it (12-06 St Nicholas on a weekday would
    // otherwise sing the hierarch common's Tone 1 instead of his Tone 7).
    // Only `propersOnly` entries: 5-21's Constantine & Helen entry carries no
    // verse and is a co-celebration secondary, not a replacement.
    prokeimenon = { ...tagOverlay('prokeimenon'), ownPropers: true };
  }
  // Holy Fathers Sunday: the Fathers' Tone-4 prokeimenon alongside the Sunday one.
  if (holyFathersSunday && prokeimenon && !prokeimenon.secondary && HOLY_FATHERS_PROPER?.prokeimenon) {
    prokeimenon = { ...prokeimenon, secondary: tagged(HOLY_FATHERS_PROPER.prokeimenon, 'daily-propers') };
  }
  // 9-13 Founding of the Church: its Tone-4 prokeimenon alongside the day's.
  if (foundingChurchDay && prokeimenon && !prokeimenon.secondary && FOUNDING_CHURCH_PROPER?.prokeimenon) {
    prokeimenon = { ...prokeimenon, secondary: tagged(FOUNDING_CHURCH_PROPER.prokeimenon, 'daily-propers') };
  }
  // Sunday After the Exaltation: the feast's Tone-7 prokeimenon beside the
  // Sunday one. Refrain only, no verse — the OCA co-celebrated convention, and
  // reference/scrape/2025-09-21.docx prints no stichos for the feast half.
  if (sundayAfterElevation && prokeimenon && !prokeimenon.secondary && SUNDAY_AFTER_ELEVATION_PROPER?.prokeimenon) {
    prokeimenon = { ...prokeimenon, secondary: tagged(SUNDAY_AFTER_ELEVATION_PROPER.prokeimenon, 'daily-propers') };
  }

  // ── Polyeleos+ saint secondary propers ──────────────────────────────────────
  // On polyeleos/vigil Sundays (and weekdays), the General Menaion provides a
  // prokeimenon / alleluia / koinonikon keyed by saint category. Attach as
  // .secondary on top of the Sunday- or weekday-cycle propers. Overlay path
  // wins when both exist on the same date (cocelebration with a Great Feast
  // is already a complete secondary set; layering would double up).
  // On weekday vigil/polyeleos feasts the daily cycle is suppressed above, so
  // we promote the saint propers to PRIMARY rather than attaching as secondary.
  const isPolyeleos = (feastRank === 'polyeleos' || feastRank === 'vigil')
                      && !feast && !pentOverride;
  // Saint category: prefer the DB's saint_type column, but our scraper leaves
  // it blank on "Uncovering / Translation / Repose / Glorification" rows where
  // the type is embedded in the title text (e.g. "Uncovering of the relics of
  // Venerable Sergius of Radonezh" — clearly monastic, but saint_type is null).
  // Infer from the title in that case.
  const gmpKey      = menaionPrincipal?.saint_type
                      || inferSaintTypeFromTitle(menaionPrincipal?.title);
  const gmp         = isPolyeleos && gmpKey ? GENERAL_MENAION_PROPERS[gmpKey] : null;
  const gmpLabel    = gmp && menaionPrincipal ? menaionPrincipal.title : null;
  if (prokeimenon?.ownPropers) {
    // The saint's own propers already stand in for the category common.
  } else if (gmp && !prokeimenon && isWeekdayGreatSaintFeast) {
    // Weekday great-saint feast: daily cycle suppressed; gmp becomes primary.
    prokeimenon = { ...gmp.prokeimenon, label: gmpLabel, source: 'general-menaion' };
  } else if (gmp && prokeimenon && !prokeimenon.secondary) {
    prokeimenon = { ...prokeimenon, secondary: { ...gmp.prokeimenon, label: gmpLabel, source: 'general-menaion' } };
  }
  // Afterfeast Sunday: the feast's prokeimenon beside the Sunday one. Refrain
  // only — the OCA co-celebrated convention ("and Feast, Tone 3: My soul doth
  // magnify the Lord…" names no stichos). Attached AFTER the polyeleos saint
  // on purpose: a polyeleos saint inside the window takes the second set
  // (reference/orders/2026-0809: "Resurrection… and St. Herman", the feast
  // keeping only the megalynarion), the same precedence the alleluia and
  // koinonikon blocks below already give it.
  if (afterfeastSundayFeast?.prokeimenon && prokeimenon && !prokeimenon.secondary) {
    const fp = afterfeastSundayFeast.prokeimenon;
    prokeimenon = { ...prokeimenon, secondary: keepSrc({ tone: fp.tone, label: afterfeastLabel, refrain: fp.refrain, source: afterfeastSource }, fp) };
  }
  // Safety: if we suppressed the weekday cascade but no General Menaion entry
  // exists for this saint's category (Forerunner, Theotokos icons, generic
  // synaxes whose saint_type is null), fall back to the daily prokeimenon
  // rather than emit nothing. Better to render a weekday-cycle prokeimenon
  // than to drop the section.
  if (!prokeimenon && isWeekdayGreatSaintFeast && WEEKDAY_PROKEIMENA[dow]) {
    const wp = WEEKDAY_PROKEIMENA[dow];
    prokeimenon = keepSrc({ tone: wp.tone, refrain: wp.refrain, verse: wp.verse, source: 'daily-propers' }, wp);
  }

  if (feast?.alleluia) {
    const fa = feast.alleluia;
    alleluia = keepSrc({ tone: fa.tone, verses: fa.verses, source: 'feast' }, fa);
  } else if (pentOverride?.alleluia) {
    const pa = pentOverride.alleluia;
    alleluia = keepSrc({ tone: pa.tone, verses: pa.verses, source: 'pentecostarion' }, pa);
  } else if (lentenKey !== null && LENTEN_SUNDAY_ALLELUIA[lentenKey]) {
    const la = LENTEN_SUNDAY_ALLELUIA[lentenKey];
    alleluia = keepSrc({ tone: la.tone, verses: la.verses, source: 'triodion', sourceRef: 'daily-propers.json' }, la);
    if (la.secondary) alleluia.secondary = tagged({ ...la.secondary }, 'general-menaion', { sourceRef: 'daily-propers.json' });
  } else if (forefathersProper?.alleluia) {
    const fa = forefathersProper.alleluia;
    alleluia = keepSrc({ tone: fa.tone, label: fa.label, verses: fa.verses, ...forefathersPropersTag('alleluia') }, fa);
  } else if (sundayBeforeElevation && SUNDAY_BEFORE_ELEVATION_PROPER?.alleluia) {
    const ba = SUNDAY_BEFORE_ELEVATION_PROPER.alleluia;
    alleluia = keepSrc({ tone: ba.tone, label: ba.label, verses: ba.verses, source: 'daily-propers' }, ba);
  } else if (isSunday && SUNDAY_ALLELUIA[tone]) {
    alleluia = { tone, verses: SUNDAY_ALLELUIA[tone], source: 'daily-propers' };
  } else if (!isSunday && !isWeekdayGreatSaintFeast && WEEKDAY_ALLELUIA[dow]) {
    const wa = WEEKDAY_ALLELUIA[dow];
    alleluia = keepSrc({ tone: wa.tone, verses: wa.verses, source: 'daily-propers' }, wa);
  }

  // ── Entrance hymn: feast override → Paschal period → Sunday → weekday ────
  // From Pascha through the Apodosis of Pascha (daysSincePascha 0..38), OCA
  // Liturgikon prescribes the paschal entrance verse ("In the gathering
  // places bless ye God the Lord, from the wellsprings of Israel…")
  // regardless of day of week. On Pascha day proper this also lands via
  // feast.entranceHymn, but the rest of the cycle previously reverted to
  // "Come, let us worship" — this is the fix.
  let entranceHymn;
  if (feast?.entranceHymn) {
    // On a Great Feast of the Lord the proper eisodikon (entrance verse) is
    // intoned before the entrance hymn — Transfiguration: "Send out Thy light
    // and Thy truth…" (Ps. 42:3). Only feasts that carry `entranceVerse` get
    // one; the rest render the entrance hymn alone as before.
    entranceHymn = textAt({ text: feast.entranceHymn, verse: feast.entranceVerse || null,
      verseOnly: feast.entranceVerseOnly === true, source: 'feast',
      // The verse's own address (GL-134), beside the hymn's; read by entrance.js.
      [Symbol.for('gladsomelight.src.entranceVerse')]: feast.entranceVerse ? srcAt(feast, ['entranceVerse']) : null },
      feast, 'entranceHymn');
  } else if (isPaschalPeriod) {
    entranceHymn = textAt({ text: GREAT_FEAST_VARIANTS.pascha.entranceHymn, source: 'feast', sourceRef: 'great-feast-variants.json#pascha' }, GREAT_FEAST_VARIANTS.pascha, 'entranceHymn');
  } else if (isSunday) {
    // `kind` lets a parish's dated seasonal layer replace the Sunday form alone
    // (server-lib/overlays/seasonal-layers.js) without matching on wording.
    // Read through the variable-source cascade (GL-151), like the Sunday
    // prokeimenon below: a stack's own wording of the ordinary Sunday form,
    // committed or from the private root (the Antiochian Guide's eisodikon),
    // replaces the words only. Which form a day takes is decided above.
    const eh = loadVariableSourceJSON('liturgy-defaults.json', opts.stack)?.entranceHymn || LITURGY_DEFAULTS.entranceHymn;
    entranceHymn = textAt({ text: eh.resurrection, kind: 'resurrection',
      ...(stackSupplied('liturgy-defaults.json', opts.stack, d => d?.entranceHymn?.resurrection)
        ? { source: 'parish', sourceRef: `${opts.stack}/liturgy-defaults.json` }
        : { source: 'liturgy-defaults' }) }, eh, 'resurrection');
  } else {
    entranceHymn = textAt({ text: LITURGY_DEFAULTS.entranceHymn.saints, kind: 'saints', source: 'liturgy-defaults' }, LITURGY_DEFAULTS.entranceHymn, 'saints');
  }

  // ── Megalynarion: feast → Paschal period → Basil → typical ─────────────────
  let megalynarion;
  if (feast?.megalynarion) {
    megalynarion = textAt({ text: feast.megalynarion, source: 'feast' }, feast, 'megalynarion');
  } else if (pentOverride?.megalynarion) {
    megalynarion = textAt({ text: pentOverride.megalynarion, source: 'pentecostarion' }, pentOverride, 'megalynarion');
  } else if (isTransfigurationAfterfeast && GREAT_FEAST_VARIANTS.transfiguration?.megalynarion) {
    megalynarion = textAt({ text: GREAT_FEAST_VARIANTS.transfiguration.megalynarion, source: 'feast' }, GREAT_FEAST_VARIANTS.transfiguration, 'megalynarion');
  } else if (isDormitionAfterfeast && GREAT_FEAST_VARIANTS.dormition?.megalynarion) {
    megalynarion = textAt({ text: GREAT_FEAST_VARIANTS.dormition.megalynarion, source: 'feast' }, GREAT_FEAST_VARIANTS.dormition, 'megalynarion');
  } else if (isElevationAfterfeast && GREAT_FEAST_VARIANTS.elevation?.megalynarion) {
    megalynarion = textAt({ text: GREAT_FEAST_VARIANTS.elevation.megalynarion, source: 'feast' }, GREAT_FEAST_VARIANTS.elevation, 'megalynarion');
  } else if (afterfeastSundayFeast?.megalynarion) {
    // Entry / Meeting / Nativity of the Theotokos / Annunciation afterfeast
    // Sundays (Transfiguration and Dormition are covered window-wide above).
    megalynarion = textAt({ text: afterfeastSundayFeast.megalynarion, source: afterfeastSource }, afterfeastSundayFeast, 'megalynarion');
  } else if (isPaschalPeriod) {
    megalynarion = textAt({ text: LITURGY_DEFAULTS.paschalMegalynarion, source: 'liturgy-defaults' }, LITURGY_DEFAULTS, 'paschalMegalynarion');
  } else if (isBasil) {
    megalynarion = 'basil-liturgy';
  } else {
    megalynarion = null;
  }

  // Attach co-celebrated secondary alleluia (e.g., Constantine & Helen on Ascension)
  if (alleluia && overlay?.alleluia) {
    alleluia = { ...alleluia, secondary: tagOverlay('alleluia') };
  } else if (!alleluia && isWeekdayGreatSaintFeast && overlay?.propersOnly && overlay.alleluia) {
    // Same precedence as the prokeimenon above: the saint's own alleluia is
    // primary on a weekday great-saint feast, ahead of the category common.
    alleluia = { ...tagOverlay('alleluia'), ownPropers: true };
  }
  if (alleluia?.ownPropers) {
    // The saint's own propers already stand in for the category common.
  } else if (gmp && !alleluia && isWeekdayGreatSaintFeast) {
    alleluia = { ...gmp.alleluia, label: gmpLabel, source: 'general-menaion' };
  } else if (gmp && alleluia && !alleluia.secondary) {
    alleluia = { ...alleluia, secondary: { ...gmp.alleluia, label: gmpLabel, source: 'general-menaion' } };
  }
  // Holy Fathers Sunday: the Fathers' Tone-1 alleluia alongside the Sunday one.
  if (holyFathersSunday && alleluia && !alleluia.secondary && HOLY_FATHERS_PROPER?.alleluia) {
    alleluia = { ...alleluia, secondary: tagged(HOLY_FATHERS_PROPER.alleluia, 'daily-propers') };
  }
  // 9-13 Founding of the Church: its Tone-2 alleluia alongside the day's.
  if (foundingChurchDay && alleluia && !alleluia.secondary && FOUNDING_CHURCH_PROPER?.alleluia) {
    alleluia = { ...alleluia, secondary: tagged(FOUNDING_CHURCH_PROPER.alleluia, 'daily-propers') };
  }
  // Sunday After the Exaltation: the feast's Tone-1 alleluia beside the Sunday
  // one — a single verse (Ps. 73:2), where the feast day itself sings two.
  if (sundayAfterElevation && alleluia && !alleluia.secondary && SUNDAY_AFTER_ELEVATION_PROPER?.alleluia) {
    alleluia = { ...alleluia, secondary: tagged(SUNDAY_AFTER_ELEVATION_PROPER.alleluia, 'daily-propers') };
  }
  // Afterfeast Sunday: the feast's alleluia beside the Sunday one — its first
  // verse only, the same single-verse convention as the Sunday After the
  // Exaltation (the feast day itself sings both).
  if (afterfeastSundayFeast?.alleluia && alleluia && !alleluia.secondary) {
    const fa = afterfeastSundayFeast.alleluia;
    alleluia = { ...alleluia, secondary: keepSrc({ tone: fa.tone, label: afterfeastLabel, verses: (fa.verses || []).slice(0, 1), source: afterfeastSource }, fa) };
  }
  // Safety fallback (parallel to prokeimenon): weekday daily alleluia when no
  // saint-category propers exist for this rank.
  if (!alleluia && isWeekdayGreatSaintFeast && WEEKDAY_ALLELUIA[dow]) {
    const wa = WEEKDAY_ALLELUIA[dow];
    alleluia = keepSrc({ tone: wa.tone, verses: wa.verses, source: 'daily-propers' }, wa);
  }

  // ── Communion hymn: feast → Pentecostarion Sunday → day-of-week ───────────
  let communionHymn;
  if (feast?.communionHymn) {
    communionHymn = textAt({ text: feast.communionHymn, source: 'feast' }, feast, 'communionHymn');
  } else if (pentOverride?.communionHymn) {
    communionHymn = textAt({ text: pentOverride.communionHymn, source: 'pentecostarion' }, pentOverride, 'communionHymn');
  } else if (isWeekdayGreatSaintFeast && gmp) {
    // Weekday great-saint feast: saint koinonikon replaces the day-of-week one.
    communionHymn = { ...gmp.communionHymn, label: gmpLabel, source: 'general-menaion' };
  } else {
    // Includes the safety fallback for weekday great-saint feasts where gmp
    // is null: just use the day-of-week koinonikon. Read through the
    // variable-source cascade (GL-151): a stack's own wording of the table,
    // committed or from the private root, replaces the words only.
    const ch = loadVariableSourceJSON('daily-propers.json', opts.stack)?.communionHymns || COMMUNION_HYMNS;
    const chKey = ch[dow] ? dow : 'sunday';
    communionHymn = textAt({ text: ch[chKey],
      ...(stackSupplied('daily-propers.json', opts.stack, d => d?.communionHymns?.[chKey])
        ? { source: 'parish', sourceRef: `${opts.stack}/daily-propers.json` }
        : { source: 'daily-propers' }) }, ch, chKey);
  }
  // `prescribed: true` marks an overlay koinonikon the OCA order actually
  // prints for the day, as opposed to the opt-in extra the default assumes.
  // 8-16 is the case: the order lists both "Praise the Lord from the heavens…"
  // and the Image's "O Lord, we shall walk in the light of Thy countenance…",
  // so leaving it behind an opt-in would mean an OCA-prescribed verse never
  // rendering. An explicit parish `includeSecondKoinonikon: false` still wins —
  // a parish that sings one verse sings one verse.
  const overlayKoinonikonPrescribed =
    overlay?.communionHymn?.prescribed === true && secondKoinonikonAllowed;
  if (overlay?.communionHymn && (overlayKoinonikonOptIn || overlayKoinonikonPrescribed)) {
    communionHymn = { ...communionHymn, secondary: tagOverlay('communionHymn') };
  }
  // Polyeleos+ saint koinonikon — rendered unless the parish opted out. On a
  // polyeleos Sunday the second Communion Verse IS sung at OCA parishes, so
  // this defaults on where the cocelebrated-overlay path above defaults off;
  // that path covers principal-feast cases where the feast koinonikon claims
  // the only slot. On a weekday great-saint feast the saint koinonikon is
  // already primary (above) so there's nothing to attach as secondary.
  if (gmp && secondKoinonikonAllowed && !communionHymn.secondary && !isWeekdayGreatSaintFeast) {
    communionHymn = { ...communionHymn, secondary: { ...gmp.communionHymn, label: gmpLabel, source: 'general-menaion' } };
  }
  // The OCA order PRESCRIBES both communion verses on these days, exactly as it
  // prescribes both Gospels (see the `secondary` gospel below, which forces the
  // same set past `includeSecondGospel`). `includeSecondKoinonikon: false` is a
  // parish saying "skip the optional saint's verse" — the polyeleos `gmp` path
  // above — not "drop a verse the order prints". Same intent as the
  // `prescribed: true` overlay flag. Surfaced 2026-10-08: Tyler has the toggle
  // off, so the Fathers' "Rejoice in the Lord, O ye righteous…" vanished from
  // 2026-10-11 while the second Gospel rendered — yet the choir packet for that
  // Sunday carries the music for it.
  const prescribedSecondKoinonikon = holyFathersSunday || sundayAfterElevation || forefathersSunday || sundayBeforeNativity
    || !!afterfeastSundayFeast
    || (lentenKey !== null && ['1', '2', '3', '4', '5'].includes(String(lentenKey)));

  // Lenten commemoration Sundays (Palamas week 2, Climacus 4, Mary of Egypt 5)
  // sing the saint's koinonikon in addition to the standard Sunday one.
  if (lentenKey !== null && (secondKoinonikonAllowed || prescribedSecondKoinonikon) && LENTEN_SUNDAY_COMMUNION && LENTEN_SUNDAY_COMMUNION[lentenKey] && !communionHymn.secondary) {
    communionHymn = { ...communionHymn, secondary: tagged(LENTEN_SUNDAY_COMMUNION[lentenKey], 'general-menaion', { sourceRef: 'daily-propers.json' }) };
  }
  // Holy Fathers Sunday: the Fathers' koinonikon ("Rejoice in the Lord, O ye
  // righteous…") alongside the standard Sunday one.
  if (holyFathersSunday && (secondKoinonikonAllowed || prescribedSecondKoinonikon) && !communionHymn.secondary && HOLY_FATHERS_PROPER?.communionHymn) {
    communionHymn = { ...communionHymn, secondary: tagged(HOLY_FATHERS_PROPER.communionHymn, 'daily-propers') };
  }
  // Sunday of the Forefathers, and the Sunday before the Nativity: "Rejoice
  // in the Lord, O you righteous…".
  if (forefathersProper?.communionHymn && !communionHymn.secondary) {
    communionHymn = { ...communionHymn, secondary: { ...forefathersProper.communionHymn, prescribed: true, ...forefathersPropersTag('communionHymn') } };
  }
  // Sunday After the Exaltation: "The light of Thy countenance…" beside
  // "Praise the Lord from the heavens…". Subject to the parish
  // secondKoinonikon toggle at render time, like every other second koinonikon.
  if (sundayAfterElevation && (secondKoinonikonAllowed || prescribedSecondKoinonikon) && !communionHymn.secondary && SUNDAY_AFTER_ELEVATION_PROPER?.communionHymn) {
    communionHymn = { ...communionHymn, secondary: tagged(SUNDAY_AFTER_ELEVATION_PROPER.communionHymn, 'daily-propers') };
  }
  // Afterfeast Sunday: the feast koinonikon ("I will receive the cup of
  // salvation…" for the Theotokos feasts) after "Praise the Lord…". Prescribed
  // by the order, so it renders past a parish's optional-verse toggle.
  if (afterfeastSundayFeast?.communionHymn && !communionHymn.secondary) {
    communionHymn = { ...communionHymn, secondary: textAt({ label: afterfeastLabel, text: afterfeastSundayFeast.communionHymn, prescribed: true, source: afterfeastSource }, afterfeastSundayFeast, 'communionHymn') };
  }
  // 9-13 Founding of the Church: "I have loved the beauty of Thy house…"
  // alongside the day's koinonikon.
  if (foundingChurchDay && secondKoinonikonAllowed && !communionHymn.secondary && FOUNDING_CHURCH_PROPER?.communionHymn) {
    communionHymn = { ...communionHymn, secondary: tagged(FOUNDING_CHURCH_PROPER.communionHymn, 'daily-propers') };
  }

  // ── A stack's own propers for one date (variable-source cascade) ─────────
  // `datePropers["MM-DD"]` in a stack's daily-propers.json REPLACES the
  // prokeimenon / alleluia / koinonikon it names, and nothing else. The base
  // file has none, so no parish without one can move. First use: Tyler's
  // patronal Liturgy 12-04 sings Tone 4 "God is wondrous in His saints" and
  // "Rejoice in the Lord" (11-30 packet), not the Friday set. Added 2026-11-30.
  {
    const dp = loadVariableSourceJSON('daily-propers.json', opts.stack)?.datePropers?.[dateStr.slice(5)];
    // The base file holds no datePropers, so any entry is the stack's own.
    const dpTag = { source: 'parish', sourceRef: `${opts.stack}/daily-propers.json#datePropers` };
    if (dp?.prokeimenon) prokeimenon = { ...dp.prokeimenon, ...dpTag };
    if (dp?.alleluia)    alleluia    = { ...dp.alleluia, ...dpTag };
    if (dp?.communionHymn) communionHymn = { ...dp.communionHymn, ...dpTag };
  }

  // ── Feast antiphons (Lord's feasts only) ──────────────────────────────────
  // A parish may sing a different psalm selection than the OCA DLMT default.
  // Named alternatives live in `feast.antiphonSets`; a parish opts in via
  // rubrics_extra_json.antiphonSet = { "<feastKey>": "<setName>" }. Antiphon
  // text lives in variable-sources/, which the fixed-texts overlay cascade
  // cannot reach (memory: overlay-variable-sources-gap), so this named-set +
  // rubric pick is the parish-scoped path. Unknown set name → default set.
  let feastAntiphons = (feast?.type === 'lord' && feast.antiphons) ? feast.antiphons : null;
  const antiphonSetName = opts.antiphonSet && feastKey ? opts.antiphonSet[feastKey] : null;
  if (feastAntiphons && antiphonSetName) {
    const alt = feast.antiphonSets?.[antiphonSetName];
    if (alt) feastAntiphons = alt;
    else console.warn(`antiphonSet '${antiphonSetName}' not found for feast '${feastKey}' — using default`);
  }
  if (feastAntiphons) {
    // The parish's named set is still the feast's own psalm selection, read
    // from great-feast-variants.json; `sourceRef` names which set.
    const ex = antiphonSetName && feast.antiphonSets?.[antiphonSetName]
      ? { sourceRef: `great-feast-variants.json#${feastKey}.antiphonSets.${antiphonSetName}` } : undefined;
    feastAntiphons = {
      ...feastAntiphons,
      first:  tagged(feastAntiphons.first,  'feast', ex),
      second: tagged(feastAntiphons.second, 'feast', ex),
      third:  tagged(feastAntiphons.third,  'feast', ex),
    };
  }

  // ── Paschal antiphons for 1st/2nd during Bright Week only ────────────────
  // Most OCA parishes sing Paschal Antiphons (Ps. 65/66) only during Bright
  // Week and revert to Typical Antiphons (Ps. 102/145, "Bless the Lord, O
  // my soul") for the rest of the Paschal period.
  const isBrightWeek = daysSincePascha >= 0 && daysSincePascha <= 6;
  const paschalAntiphons12 = (!feastAntiphons && isBrightWeek)
    ? { first:  tagged(GREAT_FEAST_VARIANTS.pascha.antiphons.first,  'feast', { sourceRef: 'great-feast-variants.json#pascha' }),
        second: tagged(GREAT_FEAST_VARIANTS.pascha.antiphons.second, 'feast', { sourceRef: 'great-feast-variants.json#pascha' }) }
    : null;

  // ── Litany for the Departed (Soul Saturdays) ─────────────────────────────
  const includeDepartedLitany = isSoulSaturday(date);

  // ── Feast-window signal ──────────────────────────────────────────────────
  //
  // "Is today inside a feast's window?" — surfaced so a consumer does not have
  // to re-derive it. Before this, the only window knowledge reaching a route
  // was `feastOnly`, which is true only ON a Great Feast; five hardcoded date
  // ranges in this file (Ascension, Pentecost, Transfiguration, Dormition,
  // Elevation) covered the rest, and those exist to pick megalynaria and
  // dismissals, not to answer this question.
  //
  // Derived from the same evidence-backed predicates the hymn logic already
  // uses, not from new date arithmetic: FEAST_CYCLE_TITLE recognises a window
  // commemoration, and windowClaimsNowAndEver() narrows it to a GREAT feast's
  // window. The window may be the principal (2026-08-16, Afterfeast of the
  // Dormition) or sit beside a saint who outranks it (2026-08-09, St Herman
  // inside the Transfiguration afterfeast), so both sources are consulted.
  //
  // `kind` and `isGreatFeast` are reported separately on purpose. "Afterfeast"
  // is not the same question as "Great Feast window": 2026-08-30 is inside the
  // Afterfeast of the Beheading, which is not one of the Twelve. A consumer
  // that means "the feast displaces everything" wants isGreatFeast; one that
  // means "any day the feast's hymns are sung" wants the kind. Deciding that
  // here would bake one caller's policy into a shared signal.
  const windowComm = feastCycleComm
    || (principalIsFeastWindow ? menaionPrincipal : null);
  let feastWindow = windowComm
    ? {
        kind: (String(windowComm.title).match(FEAST_CYCLE_TITLE) || [''])[0].trim() || null,
        title: windowComm.title,
        isGreatFeast: windowClaimsNowAndEver(windowComm.title),
        isPrincipal: !feastCycleComm && principalIsFeastWindow,
        source: 'commemoration-title',
      }
    : null;

  // The window's own troparion, surfaced as an object so a consumer never has
  // to re-find it by matching rubric text. The existing `feastWindow` tag on a
  // troparion entry is NOT this: it is set only when the window sings second
  // (`windowSingsSecond`), so on 2026-08-16 — where the window sings last, at
  // "Now and ever…" — nothing is tagged at all.
  const windowTrop = feastCycleTrop
    || (principalIsFeastWindow
          ? (menaionPrincipal?.troparia || []).find(t => t.type === 'troparion')
          : null);
  if (feastWindow && windowTrop) {
    feastWindow.troparion = keepSrc({
      text: windowTrop.text,
      tone: windowTrop.tone ?? null,
      rubric: `Troparion of ${windowComm.title}, Tone ${windowTrop.tone}:`,
      source: bookOfComm(windowComm),
      ...(windowTrop._parishVariant ? { sourceRef: `parish-variant:${windowTrop._parishVariant}` } : {}),
    }, windowTrop);
  }

  // The MOVEABLE afterfeasts cannot be title-based: Ascension and Pentecost
  // land on a different calendar date each year, so no fixed-date
  // commemoration row carries "Afterfeast of…" for them. Both windows are
  // already computed above (for megalynaria and the "We have seen the true
  // Light" substitution), so reuse them rather than leaving a hole in a signal
  // whose entire purpose is "is this feast still being sung today".
  //
  // Note the ranges are one day tighter than `isAscensionAfterfeast` /
  // `isPentecostAfterfeast`. Those deliberately INCLUDE the feast itself,
  // because a megalynarion and a dismissal introit apply on the feast and
  // through its window alike. A window signal must not: on the fixed-date side
  // the feast itself reports `feastOnly` with `feastWindow` null (2026-08-15,
  // the Dormition), and reusing the wider range made Ascension report both.
  const ascensionWindow = daysSincePascha >= 40 && daysSincePascha <= 47;
  const pentecostWindow = daysSincePascha >= 50 && daysSincePascha <= 55;
  if (!feastWindow && (ascensionWindow || pentecostWindow)) {
    feastWindow = {
      kind: 'Afterfeast',
      title: ascensionWindow ? 'Afterfeast of the Ascension' : 'Afterfeast of Pentecost',
      isGreatFeast: true,
      isPrincipal: false,
      source: 'paschal-offset',
    };
    // No commemoration row carries a moveable window, so its troparion comes
    // from the feast's own variant entry. Without this the window is detected
    // but has nothing to sing, and a consumer silently falls back.
    const mv = GREAT_FEAST_VARIANTS[ascensionWindow ? 'ascension' : 'pentecost'];
    const mvTrop = (mv?.troparia || [])[0];
    if (mvTrop) {
      feastWindow.troparion = keepSrc({
        text: mvTrop.text, tone: mvTrop.tone ?? null, rubric: mvTrop.rubric, source: 'feast',
      }, mvTrop);
    }
  }

  // Seasonal hymns the choir sings while the clergy commune. Empty in the base;
  // a stack opts in through the variable-source cascade (St John of Damascus
  // sings the Nativity-Fast "Stikhera for the Preparation of Nativity",
  // Liturgy packet 11.29.26 pp.9-11). Ranges are MM-DD, inclusive.
  let preCommunionHymns = null;
  {
    const md = dateStr.slice(5);
    const seasons = loadVariableSourceJSON('seasonal-communion-hymns.json', opts.stack) || {};
    // The NARROWEST matching range wins, so one day can stand inside its
    // season: Tyler sings St John's Praises at Communion on 12-04 instead of
    // the Nativity-Fast stichera (11-30 packet). Key order cannot express that
    // — the base declares the season first and an overlay key merges after it.
    const span = s => (s.to > s.from ? Number(s.to.replace('-', '')) - Number(s.from.replace('-', '')) : 0);
    let best = null;
    for (const [key, s] of Object.entries(seasons)) {
      if (key.startsWith('_') || !s || !Array.isArray(s.hymns) || !s.hymns.length) continue;
      if (md >= s.from && md <= s.to && (!best || span(s) < span(best.s))) best = { key, s };
    }
    if (best) {
      const parish = stackSupplied('seasonal-communion-hymns.json', opts.stack, d => d?.[best.key]);
      preCommunionHymns = { key: best.key, label: best.s.label, hymns: best.s.hymns,
        ...(parish ? { source: 'parish', sourceRef: `${opts.stack}/seasonal-communion-hymns.json#${best.key}` }
                   : { source: 'seasonal-communion-hymns', sourceRef: `seasonal-communion-hymns.json#${best.key}` }) };
    }
  }

  return {
    preCommunionHymns,
    variant,
    feastOnly,
    // Null when today is not inside any feast window. See the derivation above
    // for why `kind` and `isGreatFeast` are reported separately.
    feastWindow,
    // Curated signal for "principal-feast/polyeleos+ commemoration on this date."
    // Used by the patron-of-temple rubric: when true on a Sunday, the patron's
    // kontakion is dropped (single Glory slot is claimed by the principal saint);
    // when false, the patron holds Glory on simple-rank Sundays.
    // A `propersOnly` entry (12-6 St Nicholas) only supplies a saint's own
    // prokeimenon/alleluia; it does not make the day a principal-feast Sunday
    // on which the patron of the temple yields (api-liturgy.js).
    hasCocelebratedOverlay: !!overlay && !overlay.propersOnly,
    feastAntiphons,
    paschalAntiphons12,
    beatitudes: feastAntiphons ? null : { troparia: pentOverride?.beatitudesTroparia
      ? taggedAll(pentOverride.beatitudesTroparia, 'pentecostarion')
      : buildBeatitudesTroparia(isSunday, tone, srcs, dateStr, fathersBeatitudesCanon, opts.stack) },
    includeDepartedLitany,
    entranceHymn,
    troparia,
    kontakia,
    trisagion: { substitution: getTrisagionSubstitution(date, style) },
    prokeimenon,
    // The readings — pericope, announcement book and text — are orthocal's.
    epistle:  epistleR ? {
      source: 'orthocal',
      book: announceEpistleBook(epistleR.display),
      display: epistleR.display,
      text: extractPassageText(epistleR),
      // Sunday-cycle pericope read as one with the primary (no second
      // announcement) — Sunday Before the Exaltation.
      continuation: epistleCont ? {
        display: epistleCont.display,
        text: extractPassageText(epistleCont),
      } : null,
      secondary: epistleR2 ? {
        book: announceEpistleBook(epistleR2.display),
        display: epistleR2.display,
        text: extractPassageText(epistleR2),
      } : null,
    } : null,
    alleluia,
    gospel:   gospelR ? {
      source: 'orthocal',
      book: gospelR.book,
      display: gospelR.display,
      text: extractPassageText(gospelR),
      continuation: gospelCont ? {
        display: gospelCont.display,
        text: extractPassageText(gospelCont),
      } : null,
      // Lenten commemoration Sundays (Palamas week 2, Cross 3, Climacus 4,
      // Mary of Egypt 5) and the Holy Fathers Sunday (John 17:1-13) always sing
      // both Gospels per OCA rubric — force the secondary regardless of the
      // parish-level includeSecondGospel opt-in.
      // NOT the Forefathers Sunday: the OCA order 2026-1213 appoints St Herman's
      // Luke 6:17-23 as a second Gospel, but parishes read one on Sundays
      // (St John, Tyler: "We read 1 gospel on sundays", 2026-12-10). A
      // co-celebrated saint's Gospel stays behind the includeSecondGospel opt-in.
      secondary: (gospelR2 && (includeSecondGospel || holyFathersSunday || sundayAfterElevation || (lentenKey !== null && ['1','2','3','4','5'].includes(String(lentenKey))))) ? {
        book: gospelR2.book,
        display: gospelR2.display,
        text: extractPassageText(gospelR2),
      } : null,
    } : null,
    megalynarion,
    cherubicOverride,
    communionHymn,
    paschalOpening: isPaschalPeriod,
    // Which table supplied the substitution for "We have seen the true Light"
    // (a string, so its tag travels beside it). 'paschal' is a sentinel the
    // assembler resolves to the fixed "Christ is risen", not a text.
    weHaveSeenSource:
      pentOverride?.weHaveSeen ? 'pentecostarion'
      : isPaschalPeriod ? null
      : (isAscensionAfterfeast || isPentecostAfterfeast) ? 'liturgy-defaults'
      : null,
    weHaveSeen:
      pentOverride?.weHaveSeen
      || (isPaschalPeriod ? 'paschal' : null)
      || (isAscensionAfterfeast ? LITURGY_DEFAULTS.weHaveSeenSubstitutions.ascensionAfterfeast : null)
      || (isPentecostAfterfeast ? LITURGY_DEFAULTS.weHaveSeenSubstitutions.pentecostAfterfeast : null),
    // Source address of that substitution (GL-134). A string cannot carry one,
    // so it rides under a Symbol key beside it (invisible to JSON; read by
    // assemblers/liturgy-parts/communion.js).
    [WE_HAVE_SEEN_SRC]:
      pentOverride?.weHaveSeen ? srcAt(pentOverride, ['weHaveSeen'])
      : isPaschalPeriod ? null
      : isAscensionAfterfeast ? srcAt(LITURGY_DEFAULTS, ['weHaveSeenSubstitutions', 'ascensionAfterfeast'])
      : isPentecostAfterfeast ? srcAt(LITURGY_DEFAULTS, ['weHaveSeenSubstitutions', 'pentecostAfterfeast'])
      : null,
    dismissal: {
      // Vigil-rank weekday feasts (Peter & Paul, Forerunner Nativity, Pokrov on
      // a weekday, etc.) read as 'feast' opening — the daily commemoration's
      // dayPatron is suppressed so the saint's own commemoration headlines.
      opening: (feast || isWeekdayGreatSaintFeast) ? 'feast'
             : (isSunday ? 'sunday' : 'weekday'),
      feastLabel: feast?.label || (isWeekdayGreatSaintFeast ? menaionPrincipal?.title : null) || null,
      // A Great Feast of the Lord suppresses the daily cycle too, but never set
      // isWeekdayGreatSaintFeast — that flag requires `!feast` by construction.
      // Without `feast` here, Transfiguration on a Thursday named the Thursday
      // patron ("our father among the saints Nicholas the Wonderworker") in its
      // dismissal. Applies to every Great Feast landing on a weekday.
      dayPatron: (feast || isWeekdayGreatSaintFeast) ? null : (DAY_PATRONS[dow] || null),
      // Dismissal saints: prefer orthocal's "feasts" (major commemorations) over
      // "saints" (minor entries). On a great feast, skip feasts[0] — it's named
      // in the introit. Co-celebrated commemorations (Constantine & Helen on
      // Ascension, etc.) come from feasts[1+]; fall back to minor saints if empty.
      saints: (() => {
        const f = orthocalData.feasts || [];
        const s = orthocalData.saints || [];
        const coCelebrated = feast ? f.slice(1) : f;
        if (feast?.dismissalOmitsDaySaints) return [];
        return saintNames([...coCelebrated, ...s].slice(0, 3));
      })(),
      // Festal dismissal introit and seasonal Theotokos magnification.
      // Apply on the feast itself and through its afterfeast period.
      dismissalIntroit:
        feast?.dismissalIntroit
        || (isAscensionAfterfeast ? GREAT_FEAST_VARIANTS.ascension.dismissalIntroit : null),
      dismissalTheotokos:
        feast?.dismissalTheotokos
        || (isAscensionAfterfeast ? GREAT_FEAST_VARIANTS.ascension.dismissalTheotokos : null),
      // Both sources above are great-feast-variants.json.
      theotokosSource:
        (feast?.dismissalTheotokos || isAscensionAfterfeast) ? 'feast' : null,
    },
    // Dismissal Troparia: repeated after Psalm 33 before the final dismissal.
    // - Great Feast: feast troparion + kontakion (single).
    // - Pentecostarion Sunday with pentOverride: repeat the full set of Liturgy
    //   troparia + kontakia (Sunday's Resurrection + feast troparia, etc.).
    // - Otherwise: fall back to liturgy-saint troparion + default Theotokion
    //   (rendered inside _litDismissalTroparia).
    dismissalTroparia: feast
      ? { troparion: tagged(feast.troparia?.[0], 'feast') || null, 
          // Tyler, Nativity: the troparion alone (the sheet strikes Glory/Now).
          kontakion: feast.dismissalTroparionOnly ? null : tagged(feast.kontakia?.[0], 'feast') || null }
      : pentOverride?.troparia
        ? { troparia: troparia, kontakia: kontakia }
        : null,

    // A rite appended immediately after the Prayer behind the Ambon. Only
    // Transfiguration carries one today (Blessing of Grapes and Fruit); the
    // shape is generic so e.g. a Theophany water blessing can be added later.
    postAmbonRite: feast?.postAmbonRite
      ? { ...feast.postAmbonRite,
          troparion: tagged(feast.troparia?.[0], 'feast') || null,
          kontakion: tagged(feast.kontakia?.[0], 'feast') || null }
      : null,
  };
}

module.exports = { buildLiturgyFromOrthocal };

