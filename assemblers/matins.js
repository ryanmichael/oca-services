'use strict';

const makeBlock                              = require('./_shared/make-block');
const warnings                               = require('./_shared/warnings');
const { getPsalter, psalmBody }              = require('../oca-psalter');

const { assembleOpening }                    = require('./vespers-parts/opening');
const { assembleGreatLitany,
        assembleAugmentedLitany }            = require('./vespers-parts/litanies');
const { assembleKathismaReading }            = require('./vespers-parts/kathisma');
const assembleTroparia                       = require('./common-parts/troparia');
const assembleDismissal                      = require('./common-parts/dismissal');
const { inflecting, departedEvlogitaria,
        departedLittleLitany }               = require('./common-parts/departed');
const { isMemorialSaturday }                 = require('../calendar/seasons');
const { srcOf, srcAt, srcOfItem }            = require('../server-lib/sources/src-address');

// ── Source addresses (GL-134) ────────────────────────────────────────────────
// Every variable hymn block carries `src`, where its text came from (see
// server-lib/sources/src-address.js). The spec (server-lib/sources/
// matins-spec.js) hands most hymns over as stamped nodes or rows; two extra
// Symbol-keyed maps it sets cover the rest: FIELD_SRC for a string field that
// came from somewhere other than its object's own node, ITEM_SRC for an array
// concatenated from several sources.
const FIELD_SRC = Symbol.for('gladsomelight.src.fields');
const ITEM_SRC  = Symbol.for('gladsomelight.src.items');
/** Address of a hymn object's `text`. */
const hymnSrc = (h) => srcOf(h);
/** Address of a string field of `obj` (a bare-string hymn held by key). */
function fieldSrc(obj, field) {
  if (!obj || typeof obj !== 'object') return null;
  const v = obj[field];
  if (v && typeof v === 'object') return srcOf(v);
  return obj[FIELD_SRC]?.[field] || srcAt(obj, [field]);
}
/** Address of item i of an array of hymns (objects or bare strings). */
function itemSrc(arr, i) {
  if (!Array.isArray(arr)) return null;
  return srcOf(arr[i]) || arr[ITEM_SRC]?.[i] || srcOfItem(arr, i);
}

/**
 * Assembles the regular Matins (Orthros) service for a given calendar day.
 *
 * Unlike the Holy Week matins assemblers (Bridegroom, Paschal, Passion Gospels,
 * Lamentations) which are 100% fixed, regular Matins draws variable content
 * from Octoechos, Menaion, and Triodion via the calendar entry's matins spec.
 *
 * The matins spec (calendarDay.matins) drives:
 *   - godIsTheLord vs alleluia
 *   - troparia (resurrectional / saint)
 *   - kathisma schedule
 *   - polyeleios / magnification (feasts)
 *   - prokeimenon + gospel (Sundays / feasts)
 *   - canon (stub for now)
 *   - kontakion / ikos
 *   - exapostilarion
 *   - lauds stichera
 *   - great vs small doxology
 *   - aposticha (Lenten weekdays)
 *
 * @param {Object} calendarDay   - Parsed calendar entry with .matins spec
 * @param {Object} matinsFixed   - Parsed fixed-texts/matins-fixed.json
 * @param {Object} vespersFixed  - Parsed fixed-texts/vespers-fixed.json (shared texts)
 * @param {Object} sources       - { octoechos, menaion, triodion, ... }
 * @returns {ServiceBlock[]}
 */
function assembleMatins(calendarDay, matinsFixed, vespersFixed, sources, opts = {}) {
  warnings.reset();
  const { rubrics } = opts;
  const blocks = [];
  const spec = calendarDay.matins;
  if (!spec) {
    console.warn('No matins spec in calendar entry');
    return blocks;
  }

  const S = (id, section, type, speaker, text, extras) =>
    makeBlock(id, section, type, speaker, text, extras);

  const isSunday       = spec.isSunday || false;
  const isGreatFeast   = spec.feastRank === 'greatFeast';
  // Great Doxology is sung on Sundays + doxology-rank feasts, UNLESS overridden
  // (e.g. Annunciation on a Lenten weekday uses Small Doxology per rubrics)
  const hasDoxology    = spec.useSmallDoxology ? false
    : (isSunday || ['greatFeast', 'polyeleos', 'doxology'].includes(spec.feastRank));
  const hasAposticha   = spec.aposticha != null;
  const hasGospel      = spec.gospel != null;
  const isAlleluiaDay  = spec.alleluia === true;
  const isVigil        = spec.serviceType === 'all-night-vigil';

  // Matins structure knobs (`rubrics.matins.*`, data/rubric-registry.json).
  // All default off: with none set the render is the OCA order, unchanged.
  // The Antiochian manifest turns them on (GL-081, features/antiochian-
  // orthros-structure.md).
  const mr = rubrics?.matins || {};
  // The tone of the WEEK. spec.tone can be a menaion file's own tone (the
  // saint's), so rules the typikon ties to "the tone of the week" read this.
  const weekTone = calendarDay.liturgicalContext?.tone ?? spec.tone ?? null;
  // rubrics.matins.endsIntoLiturgy (GL-082): Orthros ends after the troparion
  // that follows the Great Doxology (and any veneration stichera) and the
  // Divine Liturgy begins: no Litany of Fervent Supplication, no Morning
  // Litany, no Dismissal. The Guide's Sunday, Festal and Daily Orthros all end
  // there [S4]. Only the Great Doxology ending: a Small Doxology Matins (Lenten
  // weekday, Saturday) is not followed by the Liturgy. Never at a Vigil: the
  // Matins dismissal there is the whole vigil's only one, and the Liturgy is
  // the next morning.
  const runsIntoLiturgy = mr.endsIntoLiturgy === true && hasDoxology && !isVigil;
  // rubrics.matins.soulSaturdayKathisma17 (GL-097): on a Saturday of the
  // departed (calendar/seasons.js isMemorialSaturday) Kathisma 17, the Amomos,
  // is read even where the Psalter kathismata are omitted, and the Evlogitaria
  // of the departed and the Little Litany for the departed with its prayer
  // follow it in place of its Little Litany; then its sessional hymns. The
  // Guide's Saturday Orthros of every Soul Saturday prints them so, after the
  // first kathisma hymns (projects/antiochian-liturgy/research/
  // other-services.md §4). Texts: panikhida-fixed.json, through the cascade
  // (opts.panikhidaFixed), plural and nameless: all the departed.
  const amomos = mr.soulSaturdayKathisma17 === true
    && isMemorialSaturday(new Date(`${calendarDay.date}T00:00:00Z`));
  const departedAfterAmomos = () => {
    const pf = opts.panikhidaFixed;
    if (!pf) throw new Error('matins.soulSaturdayKathisma17: no panikhida fixed texts (opts.panikhidaFixed)');
    const B = inflecting(pf.forms.plural);
    return [
      ...departedEvlogitaria(pf, B, 'departed-evlog', 'Evlogitaria for the Departed'),
      ...departedLittleLitany(pf, B, 'departed-lit', 'Litany for the Departed'),
    ];
  };

  // ── 1. Opening ──────────────────────────────────────────────────────────────
  if (!isVigil) {
    blocks.push(...assembleOpening(vespersFixed, false, rubrics));
  }

  // ── 1b. Royal Office (Psalms 19 & 20) — often omitted in parish practice ──
  if (spec.includeRoyalOffice && matinsFixed.royalOffice) {
    const section = 'Royal Office';
    const ro = matinsFixed.royalOffice;
    const psalter = getPsalter();

    // Trisagion → Our Father → Lord have mercy ×12
    blocks.push(S('ro-trisagion', section, 'prayer', 'reader', vespersFixed.prayers.trisagion));
    blocks.push(S('ro-glory', section, 'doxology', 'reader', vespersFixed.doxology.gloryNow));
    blocks.push(S('ro-our-father', section, 'prayer', 'reader', vespersFixed.prayers.ourFather));
    blocks.push(S('ro-kingdom', section, 'prayer', 'priest', vespersFixed.prayers['ourFather.doxology']));
    blocks.push(S('ro-lhm12', section, 'response', 'reader', 'Lord, have mercy. (×12)'));

    // Psalms 19 & 20
    for (const n of ro.psalmNumbers) {
      const ps = psalter[String(n)];
      if (ps) {
        blocks.push(S(`ro-ps${n}-intro`, section, 'instruction', null, `Psalm ${n} — ${ps.verses[0]}`));
        blocks.push(S(`ro-ps${n}`, section, 'prayer', 'reader', ps.verses.slice(1).join('\n')));
      }
    }

    // Trisagion → Our Father (again)
    blocks.push(S('ro-trisagion2', section, 'prayer', 'reader', vespersFixed.prayers.trisagion));
    blocks.push(S('ro-glory2', section, 'doxology', 'reader', vespersFixed.doxology.gloryNow));
    blocks.push(S('ro-our-father2', section, 'prayer', 'reader', vespersFixed.prayers.ourFather));
    blocks.push(S('ro-kingdom2', section, 'prayer', 'priest', vespersFixed.prayers['ourFather.doxology']));

    // Troparia
    ro.troparia.forEach((t, i) => {
      if (t.label) {
        blocks.push(S(`ro-trop-label-${i}`, section, 'rubric', null, t.label));
      }
      blocks.push(S(`ro-trop-${i}`, section, 'prayer', 'reader', t.text));
    });

    // Abbreviated Augmented Litany exclamation
    blocks.push(S('ro-litany-excl', section, 'prayer', 'priest', ro.litanyExclamation));
    blocks.push(S('ro-litany-amen', section, 'response', 'reader', 'Amen.'));

    // Transition to Six Psalms
    blocks.push(S('ro-transition', section, 'prayer', 'reader', ro.transition));
    blocks.push(S('ro-trinity', section, 'prayer', 'priest', ro.trinityGlory));
    blocks.push(S('ro-trinity-amen', section, 'response', 'reader', 'Amen.'));
  }

  // ── 2. Six Psalms ───────────────────────────────────────────────────────────
  {
    const section = 'Six Psalms';
    const psalter = getPsalter();
    blocks.push(S('6ps-intro', section, 'rubric', 'reader', matinsFixed.sixPsalms.intro));

    const andAgain = matinsFixed.sixPsalms.andAgain || {};

    for (const n of [3, 37, 62]) {
      const ps = psalter[String(n)];
      if (ps) {
        const verses = psalmBody(ps);
        blocks.push(S(`6ps-${n}`, `Psalm ${n}`, 'prayer', 'reader', verses.join('\n')));
        if (andAgain[String(n)]) {
          blocks.push(S(`6ps-${n}-again`, `Psalm ${n}`, 'prayer', 'reader', andAgain[String(n)]));
        }
      }
    }

    blocks.push(S('6ps-mid-glory', section, 'doxology', 'reader', matinsFixed.sixPsalms.midGlory));

    for (const n of [87, 102, 142]) {
      const ps = psalter[String(n)];
      if (ps) {
        const verses = psalmBody(ps);
        blocks.push(S(`6ps-${n}`, `Psalm ${n}`, 'prayer', 'reader', verses.join('\n')));
        if (andAgain[String(n)]) {
          blocks.push(S(`6ps-${n}-again`, `Psalm ${n}`, 'prayer', 'reader', andAgain[String(n)]));
        }
      }
    }

    blocks.push(S('6ps-closing', section, 'doxology', 'reader',
      'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.\n\nAlleluia, alleluia, alleluia. Glory to Thee, O God. (×3)'));
  }

  // ── 3. Great Litany ─────────────────────────────────────────────────────────
  blocks.push(...assembleGreatLitany(vespersFixed));

  // ── 4/5. God is the Lord + the Troparia that follow it ──────────────────────
  //
  // "God is the Lord" is sung in the tone of the troparion that immediately
  // follows it — announcing a tone is how the choir is told what to sing next.
  // So the troparia are BUILT first (into a local array, not pushed), their
  // tone read off, and only then is §4 emitted; §5 pushes the array unchanged.
  //
  // Building them first is what makes this correct on every path. `spec.tone`
  // is set by several different spec builders, and on any date without a
  // menaion file (there is no september-07.json, for one) it is simply the tone
  // of the week — so 9-07's Forefeast Matins announced Tone 5 over a Tone 4
  // Forefeast troparion. Deriving the tone from the blocks that actually get
  // emitted cannot drift from them. Found 2026-09-07; see audit rule
  // M29-matins-god-is-the-lord-tone.
  const tropBlocks = [];
  if (spec.troparia) {
    tropBlocks.push(...assembleTroparia(spec.troparia, sources));
  } else if (spec.feastTroparion && spec.troparion) {
    // Afterfeast pattern: feast×2 → Glory: saint → Both-now: feast×1
    const section = 'Troparia';
    const ft = spec.feastTroparion;
    const st = spec.troparion;
    tropBlocks.push(S('trop-1', section, 'hymn', 'choir', ft.text, { tone: ft.tone, label: ft.label, src: hymnSrc(ft) }));
    tropBlocks.push(S('trop-2', section, 'hymn', 'choir', ft.text, { tone: ft.tone, src: hymnSrc(ft) }));
    tropBlocks.push(S('trop-glory', section, 'doxology', null, vespersFixed.doxology.gloryOnly));
    tropBlocks.push(S('trop-saint', section, 'hymn', 'choir', st.text, { tone: st.tone, label: st.label, src: hymnSrc(st) }));
    tropBlocks.push(S('trop-now', section, 'doxology', null, vespersFixed.doxology.nowOnly));
    tropBlocks.push(S('trop-3', section, 'hymn', 'choir', ft.text, { tone: ft.tone, src: hymnSrc(ft) }));
  } else if (spec.gloryTroparion && spec.nowTheotokion && spec.troparion) {
    // Sunday with a movable commemoration at the Glory (the Fathers' Sundays,
    // matins-spec.js _applyMovableGlory): Resurrection ×2 → Glory: the
    // commemoration → Now and ever: Resurrectional Dismissal Theotokion.
    const section = 'Troparia';
    const rt = spec.troparion;
    const gt = spec.gloryTroparion;
    const nt = spec.nowTheotokion;
    tropBlocks.push(S('trop-1', section, 'hymn', 'choir', rt.text, { tone: rt.tone, label: rt.label, src: hymnSrc(rt) }));
    tropBlocks.push(S('trop-2', section, 'hymn', 'choir', rt.text, { tone: rt.tone, src: hymnSrc(rt) }));
    tropBlocks.push(S('trop-glory', section, 'doxology', null, vespersFixed.doxology.gloryOnly));
    tropBlocks.push(S('trop-saint', section, 'hymn', 'choir', gt.text, { tone: gt.tone, label: gt.label, src: hymnSrc(gt) }));
    tropBlocks.push(S('trop-now', section, 'doxology', null, vespersFixed.doxology.nowOnly));
    tropBlocks.push(S('trop-3', section, 'hymn', 'choir', nt.text, { tone: nt.tone, label: nt.label, src: hymnSrc(nt) }));
  } else if (spec.troparion) {
    // Simple case: single troparion repeated ×3 (e.g. great feast)
    const section = 'Troparia';
    const t = spec.troparion;
    tropBlocks.push(S('trop-1', section, 'hymn', 'choir', t.text, { tone: t.tone, label: t.label, src: hymnSrc(t) }));
    tropBlocks.push(S('trop-glory', section, 'doxology', null, vespersFixed.doxology.gloryOnly));
    tropBlocks.push(S('trop-2', section, 'hymn', 'choir', t.text, { tone: t.tone, src: hymnSrc(t) }));
    tropBlocks.push(S('trop-now', section, 'doxology', null, vespersFixed.doxology.nowOnly));
    tropBlocks.push(S('trop-3', section, 'hymn', 'choir', t.text, { tone: t.tone, src: hymnSrc(t) }));
  }
  // On a Sunday with no Great Feast the resurrectional troparion governs and
  // spec.tone (the tone of the week) is already right; elsewhere the troparion
  // that follows wins.
  const followingTroparionTone =
    tropBlocks.find(b => b.type === 'hymn' && b.tone != null)?.tone ?? null;

  if (isAlleluiaDay) {
    const section = 'Alleluia';
    const a = matinsFixed.alleluia;
    blocks.push(S('alleluia', section, 'hymn', 'choir',
      a.refrain, { tone: a.tone }));
    for (let i = 0; i < a.verses.length; i++) {
      blocks.push(S(`alleluia-v${i}`, section, 'verse', 'reader', a.verses[i]));
      blocks.push(S(`alleluia-rep-${i}`, section, 'hymn', 'choir',
        a.refrain, { tone: a.tone }));
    }
  } else {
    const section = 'God is the Lord';
    const g = matinsFixed.godIsTheLord;
    const tone = followingTroparionTone ?? spec.tone ?? 4;
    blocks.push(S('gitl-refrain', section, 'hymn', 'choir', g.refrain, { tone }));
    for (let i = 0; i < g.verses.length; i++) {
      blocks.push(S(`gitl-v${i}`, section, 'verse', 'reader', g.verses[i]));
      blocks.push(S(`gitl-rep-${i}`, section, 'hymn', 'choir', g.refrain, { tone }));
    }
  }

  // ── 5. Troparia after God is the Lord ───────────────────────────────────────
  // Built in §4 above so the tone announced there matches what is sung here.
  blocks.push(...tropBlocks);

  // ── 6. Kathisma Readings ────────────────────────────────────────────────────
  // The hymn after Kathisma k+1, with its own "Glory… now and ever…" hymn when
  // the day has one (`gloryNow`; Theophany prints a second after each Kathisma).
  const sessionalHymn = (k) => {
    const sed = spec.sedalion?.[k];
    if (!sed) return [];
    const sec = `Kathisma ${k + 1}`;
    const out = [S(`sedalen-${k}`, sec, 'hymn', 'choir',
      sed.text, { tone: sed.tone, source: sed.source, label: sed.label, src: itemSrc(spec.sedalion, k) })];
    if (sed.gloryNow) {
      out.push(S(`sedalen-${k}-glory-now`, sec, 'doxology', null, vespersFixed.doxology.gloryNow));
      out.push(S(`sedalen-${k}-now-hymn`, sec, 'hymn', 'choir', sed.gloryNow.text,
        { tone: sed.gloryNow.tone, label: sed.gloryNow.label, src: hymnSrc(sed.gloryNow) }));
    }
    return out;
  };

  if (mr.omitPsalterKathismata) {
    // No Psalter kathismata: "If the Psalms are omitted, the 3 poetic kathisma
    // are read together" (Antiochian typikon, IV "The Psalter and the
    // Polyeleos"). So the sessional hymns follow the troparia with no psalms
    // and no Little Litany between them; the Antiochian Orthros sheets print
    // the kathisma hymns only. Same ids and sections as the OCA path, so a
    // hymn is the same block either way.
    const kathismaCount = spec.kathismaCount || (isSunday ? 3 : 2);
    for (let k = 0; k < kathismaCount; k++) {
      // A Soul Saturday's Amomos is read all the same, before its sessional
      // hymns (rubrics.matins.soulSaturdayKathisma17, above).
      if (amomos && (spec.kathismaNumbers || [])[k] === 17) {
        blocks.push(...assembleKathismaReading(17, `Kathisma ${k + 1}`), ...departedAfterAmomos());
      }
      blocks.push(...sessionalHymn(k));
    }
  } else {
    const kathismaCount = spec.kathismaCount || (isSunday ? 3 : 2);
    const kathismaNumbers = spec.kathismaNumbers || [];

    for (let k = 0; k < kathismaCount; k++) {
      const kathNum = kathismaNumbers[k];
      if (kathNum) {
        blocks.push(...assembleKathismaReading(kathNum, `Kathisma ${k + 1}`));
      } else {
        blocks.push(S(`kathisma-${k + 1}-rubric`, `Kathisma ${k + 1}`, 'rubric', null,
          `[Kathisma ${k + 1} — number to be determined by schedule]`));
      }
      if (amomos && kathNum === 17) {
        // A Soul Saturday: the parts for the departed in the Little Litany's
        // place (rubrics.matins.soulSaturdayKathisma17, above).
        blocks.push(...departedAfterAmomos());
      } else {
        // Little Litany after each kathisma
        const llSection = `Little Litany (after Kathisma ${k + 1})`;
        const lit = vespersFixed.litanies.little;
        blocks.push(S(`ll-${k}-opening`, llSection, 'prayer', 'deacon', lit.opening));
        blocks.push(S(`ll-${k}-response`, llSection, 'response', 'choir', lit.response));
        blocks.push(S(`ll-${k}-petition`, llSection, 'prayer', 'deacon', lit.petition));
        blocks.push(S(`ll-${k}-comm`, llSection, 'prayer', 'deacon', lit.commemoration));
        blocks.push(S(`ll-${k}-comm-r`, llSection, 'response', 'choir', lit.commemorationResponse));
        blocks.push(S(`ll-${k}-excl`, llSection, 'prayer', 'priest',
          k % 2 === 0 ? lit.exclamation1 : lit.exclamation2));
        blocks.push(S(`ll-${k}-amen`, llSection, 'response', 'choir', 'Amen.'));
      }

      // Sessional hymn (sedalen) after each kathisma — variable
      blocks.push(...sessionalHymn(k));
    }
  }

  // ── 7. Polyeleios ──────────────────────────────────────────────────────────
  if (isSunday || ['greatFeast', 'polyeleos'].includes(spec.feastRank)) {
    const section = 'Polyeleios';
    const poly = matinsFixed.polyeleios;

    // Psalm 134
    blocks.push(S('poly-ps134-hd', section, 'rubric', null, poly.psalm134.label));
    for (let i = 0; i < poly.psalm134.verses.length; i++) {
      blocks.push(S(`poly-ps134-v${i}`, section, 'verse', 'choir', poly.psalm134.verses[i]));
      blocks.push(S(`poly-ps134-r${i}`, section, 'response', 'choir', poly.psalm134.refrain));
    }

    // Psalm 135
    blocks.push(S('poly-ps135-hd', section, 'rubric', null, poly.psalm135.label));
    for (let i = 0; i < poly.psalm135.verses.length; i++) {
      blocks.push(S(`poly-ps135-v${i}`, section, 'verse', 'choir', poly.psalm135.verses[i]));
      blocks.push(S(`poly-ps135-r${i}`, section, 'response', 'choir', poly.psalm135.refrain));
    }

    // Magnification (for great feasts)
    if (spec.magnification) {
      const mag = spec.magnification;
      const magTone = mag.tone;
      const magRefrainSrc = fieldSrc(mag, 'refrain');
      blocks.push(S('magnification', section, 'hymn', 'choir', mag.refrain, { tone: magTone, label: 'Magnification', src: magRefrainSrc }));
      // Accept either `psalmVerses: [{ text, ref }]` (Annunciation-style) or
      // `verses: ["...", "..."]` (Pentecost/Ascension/Dormition-style).
      const verses = mag.psalmVerses
        ? mag.psalmVerses.map(v => v.text || v)
        : (mag.verses || []);
      const verseList = mag.psalmVerses || mag.verses || [];
      for (let i = 0; i < verses.length; i++) {
        blocks.push(S(`mag-v${i}`, section, 'verse', 'reader', verses[i], { src: itemSrc(verseList, i) }));
        blocks.push(S(`mag-r${i}`, section, 'hymn', 'choir', mag.refrain, { tone: magTone, src: magRefrainSrc }));
      }
    }

    // "Glory… now and ever…" and the magnification once more, where the day's
    // text asks for it (`magnification.gloryNow`; the Tyler Theophany sheets).
    if (spec.magnification?.gloryNow) {
      const mag = spec.magnification;
      blocks.push(S('mag-glory-now', section, 'doxology', null, vespersFixed.doxology.gloryNow));
      blocks.push(S('mag-final', section, 'hymn', 'choir', mag.refrain, { tone: mag.tone, src: fieldSrc(mag, 'refrain') }));
    }

    // Little Litany after Polyeleios
    const llSection = 'Little Litany (after Polyeleios)';
    const lit = vespersFixed.litanies.little;
    blocks.push(S('poly-ll-opening', llSection, 'prayer', 'deacon', lit.opening));
    blocks.push(S('poly-ll-response', llSection, 'response', 'choir', lit.response));
    blocks.push(S('poly-ll-petition', llSection, 'prayer', 'deacon', lit.petition));
    blocks.push(S('poly-ll-comm', llSection, 'prayer', 'deacon', lit.commemoration));
    blocks.push(S('poly-ll-comm-r', llSection, 'response', 'choir', lit.commemorationResponse));
    blocks.push(S('poly-ll-excl', llSection, 'prayer', 'priest', lit.exclamation2));
    blocks.push(S('poly-ll-amen', llSection, 'response', 'choir', 'Amen.'));
  }

  // ── 8. Evlogitaria (Sundays only, except great feasts of the Lord) ────────
  if (isSunday && !spec.isGreatFeastOfLord) {
    blocks.push(S('evlog-refrain', 'Evlogitaria', 'hymn', 'choir',
      matinsFixed.evlogitaria.refrain, { tone: matinsFixed.evlogitaria.tone }));
    matinsFixed.evlogitaria.troparia.forEach((t, i) => {
      if (typeof t === 'string') {
        blocks.push(S(`evlog-${i}`, 'Evlogitaria', 'hymn', 'choir', t,
          { tone: matinsFixed.evlogitaria.tone }));
        blocks.push(S(`evlog-r${i}`, 'Evlogitaria', 'hymn', 'choir',
          matinsFixed.evlogitaria.refrain, { tone: matinsFixed.evlogitaria.tone }));
      } else {
        // Glory or Now troparion
        blocks.push(S(`evlog-${i}-prefix`, 'Evlogitaria', 'doxology', null, t.prefix));
        blocks.push(S(`evlog-${i}`, 'Evlogitaria', 'hymn', 'choir', t.text,
          { tone: matinsFixed.evlogitaria.tone }));
      }
    });
    blocks.push(S('evlog-final', 'Evlogitaria', 'response', 'choir',
      matinsFixed.evlogitaria.finalRefrain));
  }

  // ── 9. Hypakoë (Sundays only) ──────────────────────────────────────────────
  if (isSunday && spec.hypakoë) {
    blocks.push(S('hypakoë', 'Hypakoë', 'hymn', 'choir', spec.hypakoë.text,
      { tone: spec.hypakoë.tone, source: 'octoechos', src: hymnSrc(spec.hypakoë) }));
  }

  // ── 10. Antiphons of Degrees (Sundays only) ────────────────────────────────
  if (isSunday && spec.antiphons) {
    blocks.push(S('antiphons', 'Antiphons of Degrees', 'hymn', 'choir', spec.antiphons.text,
      { tone: spec.antiphons.tone, source: 'octoechos', _source: spec.antiphons._source, src: hymnSrc(spec.antiphons) }));
  }

  // ── 10b. Sessional hymn after Polyeleios (Triodion overlays, etc.) ─────────
  if (spec.sessionalHymnAfterPolyeleios) {
    const s = spec.sessionalHymnAfterPolyeleios;
    const section = 'Sessional Hymn (after Polyeleios)';
    if (s.label) {
      blocks.push(S('shap-label', section, 'rubric', null, s.label));
    }
    (s.stichera || []).forEach((st, i) => {
      if (st.verse) {
        blocks.push(S(`shap-v${i}`, section, 'verse', 'reader', `V. ${st.verse}`, { src: fieldSrc(st, 'verse') }));
      }
      blocks.push(S(`shap-${i}`, section, 'hymn', 'choir', st.text,
        { tone: st.tone, _source: s._source, src: itemSrc(s.stichera, i) }));
    });
    if (s.glory) {
      blocks.push(S('shap-glory', section, 'doxology', null, vespersFixed.doxology.gloryOnly));
      blocks.push(S('shap-glory-hymn', section, 'hymn', 'choir', s.glory.text,
        { tone: s.glory.tone, _source: s._source, src: hymnSrc(s.glory) }));
    }
    if (s.bothNow) {
      blocks.push(S('shap-bn', section, 'doxology', null, vespersFixed.doxology.nowOnly));
      blocks.push(S('shap-bn-hymn', section, 'hymn', 'choir', s.bothNow.text,
        { tone: s.bothNow.tone, label: s.bothNow.label || s.bothNow._label, _source: s._source, src: hymnSrc(s.bothNow) }));
    }
  }

  // ── 11. Prokeimenon + Let Everything That Breathes + Gospel ────────────────
  if (hasGospel) {
    // Prokeimenon
    if (spec.prokeimenon) {
      const section = 'Matins Prokeimenon';
      const prok = spec.prokeimenon;
      blocks.push(S('mat-prok-intro', section, 'prayer', 'deacon',
        matinsFixed.prokeimenon.intro));
      blocks.push(S('mat-prok-refrain', section, 'hymn', 'choir', prok.refrain,
        { tone: prok.tone, _source: prok._source, src: fieldSrc(prok, 'refrain') }));
      if (prok.verse) {
        blocks.push(S('mat-prok-verse', section, 'verse', 'reader', prok.verse,
          { _source: prok._source, src: fieldSrc(prok, 'verse') }));
        blocks.push(S('mat-prok-refrain-2', section, 'hymn', 'choir', prok.refrain,
          { tone: prok.tone, _source: prok._source, src: fieldSrc(prok, 'refrain') }));
      }
    }

    // Let everything that breathes
    blocks.push(S('let-everything', 'Let Everything That Breathes', 'hymn', 'choir',
      matinsFixed.letEverythingThatBreathes.text));

    // Gospel intro
    const section = 'Matins Gospel';
    blocks.push(S('gospel-intro', section, 'prayer', 'deacon', matinsFixed.gospel.intro));
    blocks.push(S('gospel-response', section, 'response', 'choir', matinsFixed.gospel.response));
    blocks.push(S('gospel-excl', section, 'prayer', 'priest', matinsFixed.gospel.exclamation));
    blocks.push(S('gospel-amen', section, 'response', 'choir', matinsFixed.gospel.amen));

    // Gospel reading
    const g = spec.gospel;
    blocks.push(S('gospel-reading', section, 'prayer', 'priest',
      g.text || `[Gospel: ${g.reading}]`,
      { label: g.reading, source: g.source || 'gospel', ...(g.text ? { density: 'compact' } : {}) }));
  }

  // ── 12. Having Beheld the Resurrection ─────────────────────────────────────
  // Default: Sundays sing it, except great feasts of the Lord (which replace
  // the resurrectional hymnography). Weekday feasts can opt back in via
  // `spec.includeHavingBeheld` (e.g., Ascension matins per OCA rubric).
  const renderHavingBeheld = spec.includeHavingBeheld != null
    ? spec.includeHavingBeheld
    : (isSunday && !spec.isGreatFeastOfLord);
  if (renderHavingBeheld) {
    blocks.push(S('having-beheld', 'Having Beheld the Resurrection', 'hymn', 'choir',
      matinsFixed.havingBeheld.text));
  }

  // ── 13. Psalm 50 ───────────────────────────────────────────────────────────
  {
    const psalter = getPsalter();
    const ps50 = psalter['50'];
    if (ps50) {
      blocks.push(S('ps50', 'Psalm 50', 'prayer', 'reader', psalmBody(ps50).join('\n')));
    }
  }

  // ── 14. Post-Gospel Stichera ────────────────────────────────────────────────
  if (hasGospel && spec.postGospelDoxasticon && spec.postGospelSticheron) {
    // Feast-of-the-Lord form (Nativity, Theophany): the feast sticheron at
    // the Glory AND at the Now, then "Have mercy on me" and the doxasticon.
    // OCA labels the sticheron "twice with Glory/Now/Both"; the Tyler packet
    // 2026-12-17 (matins p7) and Raphaela (Dec 25, 439-463) print exactly this.
    const section = 'Post-Gospel Stichera';
    const st = spec.postGospelSticheron;
    const stExtras = () => ({ tone: st.tone, source: st.source, label: st.author,
      _source: st._source, src: hymnSrc(st) });
    blocks.push(S('pg-glory', section, 'doxology', null, vespersFixed.doxology.gloryOnly));
    blocks.push(S('pg-sticheron-glory', section, 'hymn', 'choir', st.text, stExtras()));
    blocks.push(S('pg-now', section, 'doxology', null, vespersFixed.doxology.nowOnly));
    blocks.push(S('pg-sticheron', section, 'hymn', 'choir', st.text, stExtras()));
    blocks.push(S('pg-ps50-verse', section, 'verse', 'reader',
      matinsFixed.postGospel.verse10));
    const dx = spec.postGospelDoxasticon;
    blocks.push(S('pg-doxasticon', section, 'hymn', 'choir', dx.text,
      { tone: dx.tone, label: dx.label, _source: dx._source, src: hymnSrc(dx) }));
    blocks.push(S('pg-petition', section, 'prayer', 'deacon',
      matinsFixed.postGospel.petition));
    blocks.push(S('pg-petition-excl', section, 'prayer', 'priest',
      matinsFixed.postGospel.petitionExclamation));
    blocks.push(S('pg-petition-amen', section, 'response', 'choir', 'Amen.'));
  } else if (hasGospel) {
    const section = 'Post-Gospel Stichera';
    blocks.push(S('pg-glory', section, 'doxology', null, vespersFixed.doxology.gloryOnly));
    // The Glory intercession names the day's celebrant. "Through the prayers of
    // the Apostles" is the Sunday form; on a feast of the Theotokos BOTH the
    // Glory and the Now-and-ever take the Theotokos form — verified against
    // OCA 2025-0908-texts-tt.docx, which prints the Theotokion twice. Before
    // this, 9-08 asked the Apostles to intercede on the Theotokos's own feast.
    // Found 2026-09-07. A saint's-feast form ("of Thy saint N.") is a further
    // gap — see audit rule M-post-gospel-order KNOWN_SOURCE_GAPS.
    blocks.push(S('pg-glory-verse', section, 'verse', 'reader',
      spec.feastType === 'theotokos'
        ? matinsFixed.postGospel.theotokion
        : matinsFixed.postGospel.gloryVerse));

    blocks.push(S('pg-now', section, 'doxology', null, vespersFixed.doxology.nowOnly));
    blocks.push(S('pg-theotokion', section, 'verse', 'reader',
      matinsFixed.postGospel.theotokion));

    // Have mercy on me + sticheron on Psalm 50
    blocks.push(S('pg-ps50-verse', section, 'verse', 'reader',
      matinsFixed.postGospel.verse10));

    // The post-Gospel sticheron is sung LAST, after "Have mercy on me, O God" —
    // it is the sticheron ON Psalm 50, not an interjection between the Glory and
    // the Now-and-ever. It sat two slots early, so on 9-08 "This is the day of
    // the Lord!" split the Glory from its Now-and-ever pair. Order verified
    // against OCA 2025-0908-texts-tt.docx. Found 2026-09-07.
    if (spec.postGospelSticheron) {
      blocks.push(S('pg-sticheron', section, 'hymn', 'choir',
        spec.postGospelSticheron.text,
        { tone: spec.postGospelSticheron.tone, source: spec.postGospelSticheron.source,
          label: spec.postGospelSticheron.author, _source: spec.postGospelSticheron._source,
          src: hymnSrc(spec.postGospelSticheron) }));
    }

    // Petition: "Save, O God, Thy people…" + Exclamation
    blocks.push(S('pg-petition', section, 'prayer', 'deacon',
      matinsFixed.postGospel.petition));
    blocks.push(S('pg-petition-excl', section, 'prayer', 'priest',
      matinsFixed.postGospel.petitionExclamation));
    blocks.push(S('pg-petition-amen', section, 'response', 'choir', 'Amen.'));
  }

  // ── 15. Canon ──────────────────────────────────────────────────────────────
  if (spec.canon) {
    _assembleCanon(blocks, spec.canon, matinsFixed, vespersFixed, sources,
      { katavasiaeOnly: !!mr.canonKatavasiaeOnly });
  } else if (mr.canonKatavasiaeOnly) {
    blocks.push(S('canon-rubric', 'Canon', 'rubric', null,
      '[The katavasiae of the season are chanted here, Odes 1–9, with the Magnificat before Ode 9.]'));
  } else {
    blocks.push(S('canon-rubric', 'Canon', 'rubric', null,
      '[The Canon is chanted here. Odes 1–9 with troparia and katavasia.]'));
  }

  // ── 16. Kontakion + Ikos (after Ode 6, but placed here if canon is stubbed) ─
  if (spec.kontakion && !spec.canon) {
    blocks.push(S('kontakion', 'Kontakion', 'hymn', 'choir', spec.kontakion.text,
      { tone: spec.kontakion.tone, label: spec.kontakion.label, src: hymnSrc(spec.kontakion) }));
    if (spec.ikos) {
      blocks.push(S('ikos', 'Kontakion', 'hymn', 'reader', spec.ikos.text, { src: hymnSrc(spec.ikos) }));
    }
  }

  // ── 17. Exapostilarion ─────────────────────────────────────────────────────
  if (spec.exapostilaria) {
    const section = 'Exapostilarion';
    spec.exapostilaria.forEach((ex, i) => {
      blocks.push(S(`exapost-${i}`, section, 'hymn', 'choir', ex.text,
        { tone: ex.tone, label: ex.melody || ex.label, source: ex.source, _source: ex._source,
          src: itemSrc(spec.exapostilaria, i) }));
    });
  } else if (spec.exapostilarion) {
    // Single exapostilarion (possibly repeated)
    const section = 'Exapostilarion';
    const ex = spec.exapostilarion;
    const count = ex.repeat || 1;
    for (let i = 0; i < count; i++) {
      blocks.push(S(`exapost-${i}`, section, 'hymn', 'choir', ex.text,
        { tone: ex.tone, label: i === 0 ? (ex.label || ex.melody) : null, source: ex.source, _source: ex._source,
          src: hymnSrc(ex) }));
    }
  }

  // ── 18. Lauds (Praises) ────────────────────────────────────────────────────
  if (spec.lauds) {
    const section = 'Lauds';
    const laudsSpec = spec.lauds;

    // Psalm verses (read or sung)
    if (laudsSpec.read) {
      blocks.push(S('lauds-rubric', section, 'rubric', null,
        'The Praises are read, not sung.'));
    }

    // The choir's sung intonation, where the day's text asks for it.
    if (laudsSpec.sungOpening && matinsFixed.lauds?.sungOpening) {
      matinsFixed.lauds.sungOpening.verses.forEach((v, i) => blocks.push(
        S(`lauds-opening-${i}`, section, 'hymn', 'choir', v, { tone: laudsSpec.tone })));
    }

    // Stichera
    const fourPlusFour = mr.laudsFourPlusFour
      ? _laudsFourPlusFour(spec, laudsSpec, weekTone, sources, calendarDay.liturgicalContext?.season)
      : null;
    if (fourPlusFour) {
      fourPlusFour.forEach((slot, i) => {
        blocks.push(S(`lauds-verse-${i}`, section, 'verse', 'reader', `V. ${slot.verse}`,
          { src: slot.verseSrc }));
        blocks.push(S(`lauds-hymn-${i}`, section, 'hymn', 'choir', slot.text,
          { tone: slot.tone, label: slot.label, src: slot.src }));
      });
    } else if (laudsSpec.stichera) {
      laudsSpec.stichera.forEach((st, i) => {
        if (st.verse) {
          blocks.push(S(`lauds-verse-${i}`, section, 'verse', 'reader', `V. ${st.verse}`,
            { src: fieldSrc(st, 'verse') }));
        }
        if (st.repeat) {
          // Repeat previous sticheron
          const prev = laudsSpec.stichera[i - 1];
          if (prev) {
            blocks.push(S(`lauds-hymn-${i}`, section, 'hymn', 'choir', prev.text,
              { tone: prev.tone || laudsSpec.tone, src: itemSrc(laudsSpec.stichera, i - 1) }));
          }
        } else if (st.text) {
          blocks.push(S(`lauds-hymn-${i}`, section, 'hymn', 'choir', st.text,
            { tone: st.tone || laudsSpec.tone, label: st.melody, src: itemSrc(laudsSpec.stichera, i) }));
        }
      });
    }

    // Glory + Doxastikon
    if (laudsSpec.doxastikon) {
      // If a Both-now theotokion follows, emit Glory-only; otherwise Glory-Now.
      const gloryText = laudsSpec.theotokion
        ? vespersFixed.doxology.gloryOnly
        : vespersFixed.doxology.gloryNow;
      blocks.push(S('lauds-glory', section, 'doxology', null, gloryText));
      blocks.push(S('lauds-doxastikon', section, 'hymn', 'choir', laudsSpec.doxastikon.text,
        { tone: laudsSpec.doxastikon.tone, label: laudsSpec.doxastikon.author, _source: laudsSpec.doxastikon._source,
          src: hymnSrc(laudsSpec.doxastikon) }));
    }

    // Both now + Theotokion (e.g. Cross Sunday's "Most blessed art thou…")
    if (laudsSpec.theotokion) {
      blocks.push(S('lauds-bothnow', section, 'doxology', null, vespersFixed.doxology.nowOnly));
      blocks.push(S('lauds-theotokion', section, 'hymn', 'choir', laudsSpec.theotokion.text,
        { tone: laudsSpec.theotokion.tone, label: laudsSpec.theotokion.label, _source: laudsSpec.theotokion._source,
          src: hymnSrc(laudsSpec.theotokion) }));
    }
  }

  // ── 19. Great Doxology / Small Doxology ────────────────────────────────────
  //
  // The ending of Matins branches depending on whether aposticha are present:
  //
  // WITHOUT aposticha (Sunday / festal with Great Doxology):
  //   Great Doxology → Troparion → Augmented Litany → Morning Litany → Dismissal
  //
  // WITH aposticha (Lenten weekday, even if great feast):
  //   Small Doxology → Aposticha → "It is good…" → Trisagion/Our Father →
  //   Troparion → Augmented Litany → Morning Litany → Dismissal
  //
  // Priest's exclamation before either Doxology
  blocks.push(S('glory-shown-light', hasDoxology ? 'Great Doxology' : 'Small Doxology',
    'prayer', 'priest', 'Glory to Thee Who hast shown us the light!'));

  if (hasDoxology) {
    // rubrics.matins.greatDoxologyInDoxastikonTone: "We chant the Great
    // Doxology on Sundays and great feasts in the tone of the 'Glory…' of the
    // Praises" (Antiochian typikon, XVIII "The Doxology"). With no Doxastikon
    // the block stays toneless, as in the base.
    const doxTone = mr.greatDoxologyInDoxastikonTone
      ? (spec.lauds?.doxastikon?.tone ?? null)
      : null;
    blocks.push(S('great-doxology', 'Great Doxology', 'hymn', 'choir',
      matinsFixed.greatDoxology.text, { tone: doxTone }));
    blocks.push(S('great-doxology-trisagion', 'Great Doxology', 'hymn', 'choir',
      matinsFixed.greatDoxology.trisagion));

    // Troparion after the Great Doxology
    if (spec.troparionAfterDoxology) {
      blocks.push(S('trop-after-dox', 'Great Doxology', 'hymn', 'choir',
        spec.troparionAfterDoxology.text,
        { tone: spec.troparionAfterDoxology.tone, src: hymnSrc(spec.troparionAfterDoxology) }));
    } else if (isSunday) {
      // Default: odd tones → "Today salvation", even tones → "Having risen".
      // rubrics.matins.troparionAfterDoxologyByToneBlock: "In modern North
      // American Antiochian usage, we chant 'Today salvation…' when the Tone of
      // the Week is 1, 2, 3, or 4 and 'Having risen…' when the Tone of the week
      // is 5, 6, 7, or 8" (Antiochian typikon, "The Troparion of Sunday
      // Matins", note 25). Keyed to the tone of the WEEK, not spec.tone.
      const tone = spec.tone || 4;
      const byBlock = mr.troparionAfterDoxologyByToneBlock && weekTone >= 1 && weekTone <= 8;
      const todaySalvation = byBlock ? weekTone <= 4 : (tone % 2 === 1);
      const trop = todaySalvation
        ? matinsFixed.troparionAfterDoxology.todaySalvation
        : matinsFixed.troparionAfterDoxology.havingRisen;
      blocks.push(S('trop-after-dox', 'Great Doxology', 'hymn', 'choir',
        trop.text, { tone: trop.tone }));
    }

    // ── Veneration stichera (Elevation of the Cross procession, etc.) ──
    // After the Great Doxology and the festal troparion, when the clergy
    // and faithful venerate (e.g. the Cross on Sep 14), a sequence of
    // idiomela is sung during the procession.
    if (spec.venerationStichera) {
      const v = spec.venerationStichera;
      const section = v.section || 'Veneration';
      if (v.rubric) {
        blocks.push(S('ven-rubric', section, 'rubric', null, v.rubric));
      }
      (v.stichera || []).forEach((s, i) => {
        blocks.push(S(`ven-${i}`, section, 'hymn', 'choir', s.text,
          { tone: s.tone, label: s.label || s.author, _source: s._source, src: itemSrc(v.stichera, i) }));
      });
      if (v.glory) {
        blocks.push(S('ven-glory', section, 'doxology', null,
          vespersFixed.doxology.gloryNow));
        blocks.push(S('ven-glory-hymn', section, 'hymn', 'choir', v.glory.text,
          { tone: v.glory.tone, label: v.glory.label || v.glory.author, _source: v.glory._source,
            src: hymnSrc(v.glory) }));
      }
      if (v.closingRubric) {
        blocks.push(S('ven-closing', section, 'rubric', null, v.closingRubric));
      }
    }

    // ── Litanies (no-aposticha path) ──────────────────────────────────────
    // Dropped when Orthros runs into the Liturgy (matins.endsIntoLiturgy).
    if (!runsIntoLiturgy) {
      blocks.push(...assembleAugmentedLitany(vespersFixed));
      blocks.push(..._assembleMorningLitany(matinsFixed, vespersFixed));
    }

  } else {
    // Small (read) Doxology — weekdays without doxology-rank feast
    blocks.push(S('small-doxology', 'Small Doxology', 'prayer', 'reader',
      matinsFixed.smallDoxology.text));

    // ── Morning Litany (right after Doxology per OCA rubrics) ────────────
    blocks.push(..._assembleMorningLitany(matinsFixed, vespersFixed));

    // ── 20. Aposticha (Lenten weekday matins, after Morning Litany) ──────
    if (hasAposticha) {
      const section = 'Aposticha';
      const ap = spec.aposticha;
      if (ap.stichera) {
        ap.stichera.forEach((st, i) => {
          if (st.verse) {
            blocks.push(S(`apost-verse-${i}`, section, 'verse', 'reader', st.verse,
              { src: fieldSrc(st, 'verse') }));
          }
          blocks.push(S(`apost-hymn-${i}`, section, 'hymn', 'choir', st.text,
            { tone: st.tone, source: st.source, label: st.label, src: itemSrc(ap.stichera, i) }));
        });
      }
      if (ap.glory) {
        // Split Glory + Now when a separate `now` slot is present (saint's
        // doxastikon at Glory + Octoechos Theotokion at Now). Otherwise the
        // single glory slot carries the combined "Glory ... now and ever".
        const gloryText = ap.now ? vespersFixed.doxology.gloryOnly : vespersFixed.doxology.gloryNow;
        blocks.push(S('apost-glory', section, 'doxology', null, gloryText));
        blocks.push(S('apost-glory-hymn', section, 'hymn', 'choir', ap.glory.text,
          { tone: ap.glory.tone, source: ap.glory.source, label: ap.glory.author, src: hymnSrc(ap.glory) }));
      }
      if (ap.now) {
        blocks.push(S('apost-now', section, 'doxology', null, vespersFixed.doxology.nowOnly));
        blocks.push(S('apost-now-hymn', section, 'hymn', 'choir', ap.now.text,
          { tone: ap.now.tone, source: ap.now.source, label: ap.now.author || ap.now.label || 'Theotokion',
            src: hymnSrc(ap.now) }));
      }
    }

    // ── 21. "It is good to give thanks…" + Trisagion + Our Father ─────────
    {
      const section = 'Closing Prayers';
      blocks.push(S('it-is-good', section, 'prayer', 'reader',
        matinsFixed.itIsGood.text));
      blocks.push(S('trisagion-close', section, 'prayer', 'reader', vespersFixed.prayers.trisagion));
      blocks.push(S('glory-now-close', section, 'doxology', 'reader', vespersFixed.doxology.gloryNow));
      blocks.push(S('our-father-close', section, 'prayer', 'reader', vespersFixed.prayers.ourFather));
      blocks.push(S('kingdom-close', section, 'prayer', 'priest', vespersFixed.prayers['ourFather.doxology']));
    }

    // ── Troparion (Apolytikon — after aposticha path) ─────────────────────
    if (spec.finalTroparion) {
      blocks.push(S('final-trop', 'Closing Prayers', 'hymn', 'choir', spec.finalTroparion.text,
        { tone: spec.finalTroparion.tone, label: spec.finalTroparion.label, src: hymnSrc(spec.finalTroparion) }));
    } else if (spec.troparion) {
      blocks.push(S('final-trop', 'Closing Prayers', 'hymn', 'choir', spec.troparion.text,
        { tone: spec.troparion.tone, label: spec.troparion.label, src: hymnSrc(spec.troparion) }));
    }

    // ── Augmented Litany (after troparion in aposticha path) ─────────────
    blocks.push(...assembleAugmentedLitany(vespersFixed));
  }

  // ── 23. Dismissal ─────────────────────────────────────────────────────────
  // `spec.dismissal` is the day's dismissal spec (festal introit, day patron,
  // saints). Without it assembleDismissal falls back to the literal
  // "[Proper Dismissal for the day]" placeholder.
  //
  // At a Vigil this is the ONE dismissal of the whole service — Great Vespers
  // has none of its own — so /api/vigil hands down the spec the Vespers half
  // computed, keeping the festal introit ("…Who was transfigured in glory on
  // Mount Tabor…") that would otherwise disappear from the entire vigil.
  //
  // Matins served ALONE still renders the placeholder: the spec is composed in
  // assembleForDate on the Vespers path and nothing computes it for a bare
  // Matins. Pre-existing gap, unchanged here — see M31-matins-dismissal-proper.
  //
  // No dismissal when Orthros runs into the Liturgy (matins.endsIntoLiturgy):
  // the Liturgy's own dismissal ends the morning.
  if (!runsIntoLiturgy) {
    blocks.push(...assembleDismissal(vespersFixed, spec.dismissal));
  }

  blocks._warnings = warnings.get();
  return blocks;
}

/**
 * Assembles the Canon section when canon data is provided in the spec.
 * Handles heirmoi + troparia stubs, little litanies after odes 3/6/9,
 * kontakion/ikos after ode 6, and magnificat before ode 9.
 */
function _assembleCanon(blocks, canonSpec, matinsFixed, vespersFixed, sources, opts = {}) {
  const S = (id, section, type, speaker, text, extras) =>
    makeBlock(id, section, type, speaker, text, extras);
  const section = 'Canon';
  const lit = vespersFixed.litanies.little;

  const tone = canonSpec.tone;
  const odes = [1, 3, 4, 5, 6, 7, 8, 9]; // Ode 2 omitted in practice

  for (const odeNum of odes) {
    const odeKey = `ode${odeNum}`;
    const odeData = canonSpec[odeKey];

    if (opts.katavasiaeOnly) {
      // Katavasiae only (rubrics.matins.canonKatavasiaeOnly): no irmoi, no
      // canon troparia. The Antiochian Orthros sheets print "only katavasiae
      // and magnificat", each ode's katavasia in its own place ("The katabasia
      // are chanted according to the traditional order", typikon intro).
      // Litanies, the sessional hymn after Ode 3, the kontakion after Ode 6 and
      // the Magnificat / megalynarion around Ode 9 are untouched below.
      // Most dates carry no katavasia in our sources: a placeholder holds the
      // ode's place rather than skipping it, the way a stubbed ode does.
      if (odeData?.katavasia) {
        const katTone = odeData.katavasiaTone || canonSpec._katavasiaTone || tone;
        blocks.push(S(`canon-ode${odeNum}-katav`, section, 'hymn', 'choir',
          odeData.katavasia, { tone: katTone, label: 'Katavasia', src: fieldSrc(odeData, 'katavasia') }));
      } else {
        blocks.push(S(`canon-ode${odeNum}-katav-missing`, section, 'rubric', null,
          `[Ode ${odeNum}: katavasia of the season]`));
      }
      if (odeNum === 9 && odeData?.megalynarion) {
        blocks.push(S('canon-ode9-mega', section, 'hymn', 'choir',
          odeData.megalynarion, { label: 'Megalynarion', src: fieldSrc(odeData, 'megalynarion') }));
      }
    } else if (odeData) {
      // Great-feast Ode 9: the megalynarion is the refrain sung BEFORE the
      // irmos (and before each troparion's own refrain), "Repeat Megalynarion
      // and Irmos" (Raphaela Dec 25, 926; Tyler packet 2026-12-17, matins
      // p18-19 prints the refrain, then the irmos). It used to trail the
      // katavasia, so the ode opened on the irmos alone.
      if (odeNum === 9 && odeData.megalynarion) {
        blocks.push(S('canon-ode9-mega', section, 'hymn', 'choir',
          odeData.megalynarion, { label: 'Megalynarion', src: fieldSrc(odeData, 'megalynarion') }));
      }
      // Multi-canon feast detection: irmos2 (and optionally irmos3) present
      // AND troparia explicitly partitioned via t.canon === 'secondCanon' (or
      // 'thirdCanon'). In that case, render in groups (Irmos N → N-canon
      // troparia) rather than the flat single-canon layout.
      const tropList = odeData.troparia || [];
      const isTwoCanonOde = !!odeData.irmos2
        && tropList.some(t => t.canon === 'secondCanon');
      const isThreeCanonOde = isTwoCanonOde
        && !!odeData.irmos3
        && tropList.some(t => t.canon === 'thirdCanon');

      // Per-troparion render helper (refrain + hymn block).
      const emitTroparion = (t, i) => {
        if (t.refrain) {
          blocks.push(S(`canon-ode${odeNum}-ref-${i}`, section, 'verse', 'reader',
            t.refrain, { src: fieldSrc(t, 'refrain') }));
        }
        const label = t.type === 'theotokion' ? 'Theotokion' : undefined;
        blocks.push(S(`canon-ode${odeNum}-trop-${i}`, section, 'hymn', 'choir',
          t.text || t, { tone: t.tone || tone, source: t.source, label, src: itemSrc(tropList, i) }));
      };

      if (isTwoCanonOde) {
        // ── First Canon ─────────────────────────────────────────────────────
        blocks.push(S(`canon-ode${odeNum}-c1-hdr`, section, 'rubric', null,
          `Ode ${odeNum} — First Canon`));
        blocks.push(S(`canon-ode${odeNum}-irmos`, section, 'hymn', 'choir',
          odeData.irmos, { tone, label: 'Irmos', src: fieldSrc(odeData, 'irmos') }));
        tropList.forEach((t, i) => {
          if (t.canon === 'secondCanon' || t.canon === 'thirdCanon') return;
          emitTroparion(t, i);
        });

        // ── Second Canon ────────────────────────────────────────────────────
        blocks.push(S(`canon-ode${odeNum}-c2-hdr`, section, 'rubric', null,
          `Ode ${odeNum} — Second Canon`));
        const tone2 = odeData.tone2 || canonSpec._secondCanonTone || tone;
        blocks.push(S(`canon-ode${odeNum}-irmos2`, section, 'hymn', 'choir',
          odeData.irmos2, { tone: tone2, label: 'Irmos', src: fieldSrc(odeData, 'irmos2') }));
        tropList.forEach((t, i) => {
          if (t.canon !== 'secondCanon') return;
          emitTroparion(t, i);
        });

        // ── Third Canon (rare — Nov 23, three simultaneous canons) ──────────
        if (isThreeCanonOde) {
          blocks.push(S(`canon-ode${odeNum}-c3-hdr`, section, 'rubric', null,
            `Ode ${odeNum} — Third Canon`));
          const tone3 = odeData.tone3 || canonSpec._thirdCanonTone || tone;
          blocks.push(S(`canon-ode${odeNum}-irmos3`, section, 'hymn', 'choir',
            odeData.irmos3, { tone: tone3, label: 'Irmos', src: fieldSrc(odeData, 'irmos3') }));
          tropList.forEach((t, i) => {
            if (t.canon !== 'thirdCanon') return;
            emitTroparion(t, i);
          });
        }
      } else {
        // ── Single canon (existing layout) ──────────────────────────────────
        // Irmos
        if (odeData.irmos) {
          blocks.push(S(`canon-ode${odeNum}-irmos`, section, 'hymn', 'choir',
            odeData.irmos, { tone, label: `Ode ${odeNum} — Irmos`, src: fieldSrc(odeData, 'irmos') }));
        }
        // Second-canon irmos (e.g., Pentecost: 1st canon Tone 7 + 2nd canon Tone 4)
        // Kept for back-compat with data that supplies irmos2 but no per-troparion
        // canon tags (Pentecost today supplies only irmoi, no troparia).
        if (odeData.irmos2) {
          const tone2 = odeData.tone2 || canonSpec._secondCanonTone || tone;
          blocks.push(S(`canon-ode${odeNum}-irmos2`, section, 'hymn', 'choir',
            odeData.irmos2, { tone: tone2, label: `Ode ${odeNum} — Irmos (2nd Canon)`, src: fieldSrc(odeData, 'irmos2') }));
        }

        // Troparia (if provided)
        if (odeData.troparia) {
          let prevCanon = null;
          odeData.troparia.forEach((t, i) => {
            // Insert canon-type heading when switching between canons
            // (Sunday Matins resurrection / cross-resurrection / theotokos).
            if (t.canon && t.canon !== prevCanon) {
              if (t.canon === 'crossResurrection') {
                blocks.push(S(`canon-ode${odeNum}-cross-hdr`, section, 'rubric', null,
                  'Canon of the Cross and Resurrection'));
              } else if (t.canon === 'theotokos') {
                blocks.push(S(`canon-ode${odeNum}-theotokos-hdr`, section, 'rubric', null,
                  'Canon of the Theotokos'));
              } else if (t.canon === 'crossOfTheStudite') {
                blocks.push(S(`canon-ode${odeNum}-cross-studite-hdr`, section, 'rubric', null,
                  'Canon of the Cross by St Theodore the Studite'));
                if (t._irmos) {
                  blocks.push(S(`canon-ode${odeNum}-cross-studite-irmos`, section, 'hymn', 'choir',
                    t._irmos, { tone: t._irmosTone || tone, label: 'Irmos', src: fieldSrc(t, '_irmos') }));
                }
              }
              prevCanon = t.canon;
            }
            emitTroparion(t, i);
          });
        } else {
          blocks.push(S(`canon-ode${odeNum}-troparia`, section, 'rubric', null,
            `[Troparia of Ode ${odeNum} — from Octoechos, Menaion, and/or Triodion]`));
        }
      }

      // "We praise, bless, and worship the Lord…" — sung after the Eighth Ode,
      // before the katavasia, at every Matins with a canon (OCA Office of
      // Daily Matins p. 11; matins-fixed.json ode8Transition). It was held in
      // the fixed texts but never emitted. Tyler packet 2026-12-17, matins p17.
      if (odeNum === 8 && matinsFixed.ode8Transition?.text) {
        blocks.push(S('canon-ode8-we-praise', section, 'hymn', 'choir',
          matinsFixed.ode8Transition.text));
      }

      // Katavasia (may have its own tone — e.g. Ascension uses Tone 5 canon
      // but Tone 4 katavasiai borrowed from the 2nd Pentecost canon)
      if (odeData.katavasia) {
        const katTone = odeData.katavasiaTone || canonSpec._katavasiaTone || tone;
        blocks.push(S(`canon-ode${odeNum}-katav`, section, 'hymn', 'choir',
          odeData.katavasia, { tone: katTone, label: 'Katavasia', src: fieldSrc(odeData, 'katavasia') }));
      }
    } else {
      blocks.push(S(`canon-ode${odeNum}-rubric`, section, 'rubric', null,
        `[Ode ${odeNum}]`));
    }

    // Little Litany after Odes 3, 6, 9
    if (odeNum === 3 || odeNum === 6 || odeNum === 9) {
      const llSect = `Little Litany (after Ode ${odeNum})`;
      blocks.push(S(`canon-ll${odeNum}-opening`, llSect, 'prayer', 'deacon', lit.opening));
      blocks.push(S(`canon-ll${odeNum}-response`, llSect, 'response', 'choir', lit.response));
      blocks.push(S(`canon-ll${odeNum}-petition`, llSect, 'prayer', 'deacon', lit.petition));
      blocks.push(S(`canon-ll${odeNum}-comm`, llSect, 'prayer', 'deacon', lit.commemoration));
      blocks.push(S(`canon-ll${odeNum}-comm-r`, llSect, 'response', 'choir', lit.commemorationResponse));
      blocks.push(S(`canon-ll${odeNum}-excl`, llSect, 'prayer', 'priest', lit.exclamation1));
      blocks.push(S(`canon-ll${odeNum}-amen`, llSect, 'response', 'choir', 'Amen.'));
    }

    // Sessional Hymns after Ode 3
    if (odeNum === 3 && canonSpec.sedalenAfterOde3) {
      const sed = canonSpec.sedalenAfterOde3;
      const hymns = Array.isArray(sed) ? sed : [sed];
      hymns.forEach((h, i) => {
        blocks.push(S(`canon-sed3-${i}`, section, 'hymn', 'choir', h.text,
          { tone: h.tone, label: h.label || 'Sessional Hymn', source: h.source,
            src: Array.isArray(sed) ? itemSrc(sed, i) : hymnSrc(h) }));
      });
    }

    // Second saint's kontakion at the after-Ode-3 slot (joint commemorations
    // sometimes place each saint's kontakion at a different ode — e.g. 06-06
    // Bessarion + Hilarion places Hilarion's kontakion here and Bessarion's
    // at the standard after-Ode-6 slot).
    if (odeNum === 3 && canonSpec.kontakionAfterOde3) {
      const k = canonSpec.kontakionAfterOde3;
      blocks.push(S('canon-kontakion-ode3', 'Kontakion', 'hymn', 'choir',
        k.text, { tone: k.tone, label: k.label, src: hymnSrc(k) }));
      if (k.ikos) {
        // Accept both authored shapes: bare string or { text: ... } object.
        const ikosText = typeof k.ikos === 'string' ? k.ikos : k.ikos.text;
        blocks.push(S('canon-ikos-ode3', 'Kontakion', 'hymn', 'reader', ikosText, { src: fieldSrc(k, 'ikos') }));
      }
    }

    // Kontakion + Ikos after Ode 6
    if (odeNum === 6 && canonSpec.kontakion) {
      blocks.push(S('canon-kontakion', 'Kontakion', 'hymn', 'choir',
        canonSpec.kontakion.text, { tone: canonSpec.kontakion.tone, label: canonSpec.kontakion.label,
          src: hymnSrc(canonSpec.kontakion) }));
      if (canonSpec.ikos) {
        const ikosText = typeof canonSpec.ikos === 'string' ? canonSpec.ikos : canonSpec.ikos.text;
        blocks.push(S('canon-ikos', 'Kontakion', 'hymn', 'reader', ikosText, { src: fieldSrc(canonSpec, 'ikos') }));
      }
    }

    // Magnificat before Ode 9
    if (odeNum === 8 && !canonSpec.skipMagnificat) {
      const section = 'Magnificat';
      const mag = matinsFixed.magnificat;
      for (let i = 0; i < mag.verses.length; i++) {
        blocks.push(S(`mag-refrain-${i}`, section, 'hymn', 'choir', mag.refrain));
        blocks.push(S(`mag-verse-${i}`, section, 'verse', 'reader', mag.verses[i]));
      }
      blocks.push(S('mag-refrain-final', section, 'hymn', 'choir', mag.refrain));
    }
  }
}

/**
 * The Praises on a Sunday with a saint, as 8 = 4 Resurrection + 4 saint
 * (rubrics.matins.laudsFourPlusFour; the Antiochian Sunday Orthros sheet,
 * projects/antiochian-liturgy/RESEARCH-all-services.md "Orthros"; the typikon's
 * own 4 + 4 for a feast of the Theotokos on a Sunday, XV "The Praises").
 *
 * Slots 1–4 are the first four Resurrection stichera of the tone of the week,
 * slots 5–8 the saint's first four, all on the eight Octoechos verses in order.
 * The Glory and Now that follow are not touched.
 *
 * Returns the 8 slots, or null to leave the Praises as the base builds them:
 *   - not a Sunday, or a Great Feast of the Lord displaces the Resurrection;
 *   - not ordinary time: the Triodion and Pentecostarion Sundays have their own
 *     Praises (typikon XV gives them separate counts), which this rule does not
 *     source;
 *   - the Praises are not wholly the Menaion's (already Resurrection, or the
 *     Triodion / Pentecostarion), checked by each sticheron's source address;
 *   - the saint has fewer than four (no source says which to repeat), or the
 *     week's Octoechos Praises are not eight with verses. Both warn.
 */
function _laudsFourPlusFour(spec, laudsSpec, weekTone, sources, season) {
  if (!spec.isSunday) return null;
  if (season !== 'ordinaryTime') return null;
  if (spec.isGreatFeastOfLord || (spec.feastType === 'lordsFeast' && spec.feastRank === 'greatFeast')) return null;
  const list = laudsSpec.stichera || [];
  if (!list.length) return null;

  // Resolve `repeat` slots the way the base does (the previous sticheron).
  const saint = list.map((st, i) => {
    const h = st.repeat ? list[i - 1] : st;
    return h ? { h, src: itemSrc(list, st.repeat ? i - 1 : i) } : null;
  });
  if (!saint.every(s => s && typeof s.h.text === 'string'
      && s.src?.kind === 'node' && /^menaion\//.test(s.src.file))) {
    return null;
  }
  if (saint.length < 4) {
    warnings.push(`lauds 4+4: the saint has ${saint.length} Praises stichera, fewer than 4; base Praises kept`);
    return null;
  }

  const oct = sources?.octoechos?.[`tone${weekTone}`]?.sunday?.matins?.laudsStichera;
  if (!Array.isArray(oct) || oct.length < 8 || !oct.slice(0, 8).every(s => s?.text && s?.verse)) {
    warnings.push(`lauds 4+4: no eight Octoechos Praises with verses for tone ${weekTone}; base Praises kept`);
    return null;
  }

  return oct.slice(0, 8).map((o, i) => {
    const verse = o.verse;
    const verseSrc = fieldSrc(o, 'verse');
    if (i < 4) {
      return { verse, verseSrc, text: o.text, tone: o.tone || weekTone, label: o.melody, src: itemSrc(oct, i) };
    }
    const { h, src } = saint[i - 4];
    return { verse, verseSrc, text: h.text, tone: h.tone || laudsSpec.tone, label: h.melody, src };
  });
}

/**
 * Assembles the morning Litany of Completion (parallel to evening litany).
 */
function _assembleMorningLitany(matinsFixed, vespersFixed) {
  const section = 'Morning Litany';
  const lit = matinsFixed.litanies.morning;
  const blocks = [
    makeBlock('ml-opening', section, 'prayer', 'deacon', lit.opening),
    makeBlock('ml-response', section, 'response', 'choir', lit.response),
    makeBlock('ml-petition1', section, 'prayer', 'deacon', lit.petition1),
    makeBlock('ml-p1-response', section, 'response', 'choir', lit.response),
  ];
  lit.petitions.forEach((p, i) => {
    blocks.push(makeBlock(`ml-petition-${i + 2}`, section, 'prayer', 'deacon', p));
    blocks.push(makeBlock(`ml-petition-${i + 2}-response`, section, 'response', 'choir',
      lit.petitionResponse));
  });
  blocks.push(
    makeBlock('ml-commemoration', section, 'prayer', 'deacon', lit.commemoration),
    makeBlock('ml-comm-response', section, 'response', 'choir', lit.commemorationResponse),
    makeBlock('ml-exclamation', section, 'prayer', 'priest', lit.exclamation),
    makeBlock('ml-amen', section, 'response', 'choir', 'Amen.'),
    makeBlock('ml-peace', section, 'prayer', 'priest', vespersFixed.responses.peaceToAll),
    makeBlock('ml-peace-response', section, 'response', 'choir', vespersFixed.responses.andToThySpirit),
    makeBlock('ml-bow', section, 'prayer', 'deacon', 'Let us bow our heads unto the Lord.'),
    makeBlock('ml-bow-response', section, 'response', 'choir', vespersFixed.responses.bowHeads),
    makeBlock('ml-bow-prayer', section, 'prayer', 'priest', matinsFixed.prayers.bowHeadsMorning.prayer),
    makeBlock('ml-bow-excl', section, 'prayer', 'priest', matinsFixed.prayers.bowHeadsMorning.exclamation),
    makeBlock('ml-bow-amen', section, 'response', 'choir', 'Amen.'),
  );
  return blocks;
}

module.exports = assembleMatins;
