'use strict';

const makeBlock      = require('./_shared/make-block');
const warnings       = require('./_shared/warnings');
const { getPsalter } = require('../oca-psalter');

/**
 * Assembles the Royal Hours service (Nativity Eve, Theophany Eve, Holy Friday).
 * 100% fixed — same every year.
 *
 * @param {Object} f - Parsed royal-hours-fixed.json
 * @param {Object} [opts]
 * @param {Object} [opts.rubrics] - the overlay's rubrics; `royalHours.omitTypika`
 *   ends the Ninth Hour with the Hours' own dismissal instead of the Typika.
 * @returns {ServiceBlock[]}
 */
function assembleRoyalHours(f, opts = {}) {
  const omitTypika = opts.rubrics?.royalHours?.omitTypika === true;
  warnings.reset();
  const blocks = [];
  const S = (id, section, type, speaker, text, extras) =>
    makeBlock(id, section, type, speaker, text, extras);
  const psalter = getPsalter();
  // Read TO the people: psalms, prophecy, Epistle, Gospel step down
  // (features/booklet-density-tiers.md). What is sung, the prayers the people
  // know and the short cues between them stay at body size.
  const READ = { density: 'compact' };

  // ── Opening Prayers ───────────────────────────────────────────────────────
  {
    const sec = 'Opening Prayers';
    blocks.push(S('op-blessing', sec, 'prayer', 'priest', f.opening.blessing));
    blocks.push(S('op-amen', sec, 'response', 'reader', f.opening.amen));
    if (f.opening.trisagion) {
      blocks.push(S('op-trisagion', sec, 'prayer', 'reader', f.opening.trisagion));
      blocks.push(S('op-trinity', sec, 'prayer', 'reader', f.opening.allHolyTrinity));
      blocks.push(S('op-lhm3', sec, 'response', 'reader', f.opening.lordHaveMercy3));
      blocks.push(S('op-our-father', sec, 'prayer', 'reader', f.opening.ourFather));
      blocks.push(S('op-excl', sec, 'prayer', 'priest', f.opening.exclamation));
      blocks.push(S('op-lhm12', sec, 'response', 'reader', f.opening.lordHaveMercy12));
    }
    blocks.push(S('op-comelet', sec, 'prayer', 'reader', f.opening.comeLet));
  }

  // ── Four Hours ────────────────────────────────────────────────────────────
  const hourKeys = ['first', 'third', 'sixth', 'ninth'];
  const hourNames = ['First Hour', 'Third Hour', 'Sixth Hour', 'Ninth Hour'];

  for (let h = 0; h < 4; h++) {
    const key = hourKeys[h];
    const hour = f.hours[key];
    const name = hourNames[h];
    const pfx = key.substring(0, 2); // fi, th, si, ni

    // Psalms. Hours 3, 6 and 9 "begin as usual" with "Come, let us worship"
    // (hourStructure; the First Hour sang it after the opening prayers).
    const hs = f.hourStructure;
    const psSection = `${name} — Psalms`;
    if (hs?.beginWithComeLet && h > 0) {
      blocks.push(S(`${pfx}-comelet`, psSection, 'prayer', 'reader', f.opening.comeLet));
    }
    for (let i = 0; i < hour.psalms.length; i++) {
      const psNum = hour.psalms[i];
      const ps = psalter[String(psNum)];
      if (ps) {
        blocks.push(S(`${pfx}-ps${psNum}-title`, psSection, 'rubric', null,
          `Psalm ${psNum}`));
        blocks.push(S(`${pfx}-ps${psNum}`, psSection, 'prayer', 'reader',
          ps.verses.join('\n'), READ));
      }
    }

    // Troparion
    const tropSection = `${name} — Troparia`;
    if (hs?.afterPsalms) {
      blocks.push(S(`${pfx}-alleluia`, tropSection, 'prayer', 'reader', hs.afterPsalms));
    }
    if (hs?.gloryBeforeTroparion && !hour.glory) {
      blocks.push(S(`${pfx}-glory-label`, tropSection, 'doxology', 'reader', hs.gloryBeforeTroparion));
    }
    blocks.push(S(`${pfx}-trop`, tropSection, 'hymn', 'choir', hour.troparion.text,
      hour.troparion.label ? { tone: hour.troparion.tone, label: hour.troparion.label }
                           : { tone: hour.troparion.tone }));
    if (hour.glory) {
      blocks.push(S(`${pfx}-glory-label`, tropSection, 'doxology', null,
        'Glory to the Father, and to the Son, and to the Holy Spirit.'));
      blocks.push(S(`${pfx}-glory`, tropSection, 'hymn', 'choir', hour.glory.text,
        hour.glory.tone ? { tone: hour.glory.tone } : undefined));
      blocks.push(S(`${pfx}-now-label`, tropSection, 'doxology', null,
        'Now and ever and unto ages of ages. Amen.'));
    } else if (hs?.gloryBeforeTroparion) {
      // Nativity (Tyler packet p1-2): the reader's "Glory…" before the
      // troparion, then "now and ever…" and the Theotokion of the Hour, read.
      blocks.push(S(`${pfx}-now-label`, tropSection, 'doxology', 'reader', hs.nowBeforeTheotokion));
    } else {
      // The troparion, then ONE "Glory… now and ever…" and the Theotokion.
      blocks.push(S(`${pfx}-now-label`, tropSection, 'doxology', null,
        'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.'));
    }
    blocks.push(S(`${pfx}-theot`, tropSection, 'hymn', hs?.theotokionSpeaker || 'choir',
      hour.theotokion.text));

    // Stichera — after the Theotokion, BEFORE the prokeimenon and readings
    // (the Royal Hours' order on both days: OCA 2024-1224 Royal Hours texts and
    // Raphaela's Menaion print "After the troparion and the usual Theotokion of
    // the hour: Stikhera" … then "Prokeimenon", "Readings"). Until 2026-12-11
    // this ran after the Gospel.
    const stiSection = `${name} — Stichera`;
    // Each entry may carry a verse or a doxology before it, a rubric, and
    // `repeat` (the same sticheron sung again — Nativity sings each twice).
    let lastTone = null;
    for (let i = 0; i < hour.stichera.length; i++) {
      const st = hour.stichera[i];
      if (st.verse) {
        blocks.push(S(`${pfx}-stich-${i}-v`, stiSection, 'verse', 'reader', st.verse));
      }
      if (st.doxology) {
        blocks.push(S(`${pfx}-stich-${i}-dox`, stiSection, 'doxology', null, st.doxology));
      }
      if (st.rubric) {
        blocks.push(S(`${pfx}-stich-${i}-rubric`, stiSection, 'rubric', null, st.rubric));
      }
      const tone = st.tone ?? (st.repeat ? lastTone : undefined);
      const extras = { tone };
      if (st.label) extras.label = st.label;
      blocks.push(S(`${pfx}-stich-${i}`, stiSection, 'hymn', 'choir', st.text, extras));
      if (st.tone) lastTone = st.tone;
    }

    // Prokeimenon
    const prokSection = `${name} — Prokeimenon`;
    // The choir sings the refrain (Tyler packet 2026-12-17 prints its music);
    // the reader chants the verse.
    blocks.push(S(`${pfx}-prok-refrain`, prokSection, 'hymn', 'choir',
      hour.prokeimenon.refrain, { tone: hour.prokeimenon.tone }));
    blocks.push(S(`${pfx}-prok-verse`, prokSection, 'verse', 'reader',
      hour.prokeimenon.verse));
    blocks.push(S(`${pfx}-prok-refrain2`, prokSection, 'hymn', 'choir',
      hour.prokeimenon.refrain));

    // Prophecy (OT reading)
    const readSection = `${name} — Readings`;
    blocks.push(S(`${pfx}-proph-intro`, readSection, 'rubric', null,
      `The Reading from the Prophecy of ${hour.prophecy.book} (${hour.prophecy.pericope})`));
    blocks.push(S(`${pfx}-prophecy`, readSection, 'prayer', 'reader',
      hour.prophecy.text, READ));

    // Epistle
    blocks.push(S(`${pfx}-ep-intro`, readSection, 'rubric', null,
      // A reading that is not "to the <Hebrews>" (Acts; Titus) names its own
      // announcement (royal-hours-theophany-fixed.json).
      `The Reading from ${hour.epistle.announce || `the Epistle of the Holy Apostle Paul to the ${hour.epistle.book}`} (${hour.epistle.pericope})`));
    blocks.push(S(`${pfx}-epistle`, readSection, 'prayer', 'reader',
      hour.epistle.text, READ));

    // Gospel
    blocks.push(S(`${pfx}-gos-intro`, readSection, 'rubric', null,
      `The Reading from the Holy Gospel according to ${hour.gospel.book} (${hour.gospel.pericope})`));
    const gd = f.gospelDialogue;
    if (gd) {
      // Tyler packet p5: the dialogue before and after each Hour's Gospel.
      blocks.push(S(`${pfx}-gos-worthy`, readSection, 'prayer', 'priest', gd.worthy));
      blocks.push(S(`${pfx}-gos-lhm`, readSection, 'response', 'choir', gd.lordHaveMercy));
      blocks.push(S(`${pfx}-gos-wisdom`, readSection, 'prayer', 'priest', gd.wisdom));
      blocks.push(S(`${pfx}-gos-spirit`, readSection, 'response', 'choir', gd.andToThySpirit));
      blocks.push(S(`${pfx}-gos-announce`, readSection, 'prayer', 'priest',
        gd.readingFromTemplate.replace('(book)', hour.gospel.book)));
      blocks.push(S(`${pfx}-gos-glory`, readSection, 'response', 'choir', gd.gloryToThee));
      blocks.push(S(`${pfx}-gos-attend`, readSection, 'prayer', 'priest', gd.letUsAttend));
    }
    blocks.push(S(`${pfx}-gospel`, readSection, 'prayer', gd ? 'priest' : 'deacon',
      hour.gospel.text, READ));
    if (gd) {
      blocks.push(S(`${pfx}-gos-glory-after`, readSection, 'response', 'choir', gd.gloryToThee));
    }

    // Trisagion → Our Father before Kontakion
    const closeSec = `${name} — Closing`;
    blocks.push(S(`${pfx}-trisagion`, closeSec, 'prayer', 'reader', f.opening.trisagion));
    blocks.push(S(`${pfx}-our-father`, closeSec, 'prayer', 'reader', f.opening.ourFather));
    blocks.push(S(`${pfx}-excl`, closeSec, 'prayer', 'priest', f.opening.exclamation));

    // Kontakion
    blocks.push(S(`${pfx}-kontakion`, `${name} — Kontakion`, 'hymn', 'choir',
      hour.kontakion.text, hour.kontakion.label
        ? { tone: hour.kontakion.tone, label: hour.kontakion.label }
        : { tone: hour.kontakion.tone }));

    // Lord have mercy ×40 + closing prayer
    blocks.push(S(`${pfx}-lhm40`, closeSec, 'response', 'reader', 'Lord, have mercy. (×40)'));
  }

  // ── Typika (Nativity: only its kontakion is given) ────────────────────────
  // A parish that omits the Typika (rubrics.royalHours.omitTypika) ends the
  // Ninth Hour with the Hours' own dismissal (Tyler packet 2026-12-17 p27).
  const hd = f.hoursDismissal;
  if (f.typika && omitTypika && hd) {
    const sec = 'Dismissal';
    blocks.push(S('hd-meet', sec, 'hymn', 'choir', hd.meetItIs));
    blocks.push(S('hd-more-honorable', sec, 'hymn', 'choir', hd.moreHonorable));
    blocks.push(S('hd-priest-glory', sec, 'prayer', 'priest', hd.priestGlory));
    blocks.push(S('hd-glory-now', sec, 'prayer', 'reader', hd.gloryNowFatherBless));
  } else if (f.typika) {
    blocks.push(S('typika-rubric', 'Typika', 'rubric', null, f.typika.rubric));
    if (f.typika.kontakion) {
      blocks.push(S('typika-kontakion', 'Typika', 'hymn', 'choir', f.typika.kontakion.text,
        { tone: f.typika.kontakion.tone, label: f.typika.kontakion.label }));
    }
  }

  // ── Dismissal ─────────────────────────────────────────────────────────────
  blocks.push(S('dismissal', 'Dismissal', 'prayer', 'priest', f.dismissal.text));
  blocks.push(S('dismissal-amen', 'Dismissal', 'response', 'choir', f.dismissal.response));

  blocks._warnings = warnings.get();
  return blocks;
}

module.exports = assembleRoyalHours;
