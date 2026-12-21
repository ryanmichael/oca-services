'use strict';

const makeBlock      = require('./_shared/make-block');
const warnings       = require('./_shared/warnings');

const { assembleOpening, assemblePsalm103 }              = require('./vespers-parts/opening');
const { assembleGreatLitany, assembleLittleLitany,
        assembleAugmentedLitany, assembleEveningLitany } = require('./vespers-parts/litanies');
const { assembleKathisma }                               = require('./vespers-parts/kathisma');
const assembleLordICall                                  = require('./vespers-parts/lord-i-call');
const assembleOTReadings                                 = require('./vespers-parts/ot-readings');
const assembleProkeimenon                                = require('./vespers-parts/prokeimenon');
const assembleAposticha                                  = require('./vespers-parts/aposticha');
const assembleNuncDimittis                               = require('./vespers-parts/nunc-dimittis');
const { assembleLitya, assembleBlessingOfBread,
        assembleArtoklasia, LITIA_ARTOKLASIA }           = require('./vespers-parts/litya');
const assembleEpitaphion                                 = require('./vespers-parts/epitaphion');

const assembleTroparia                                   = require('./common-parts/troparia');
const assembleDismissal                                  = require('./common-parts/dismissal');

/**
 * Assembles the complete Vespers service for a given calendar day.
 *
 * @param {Object} calendarDay  - Parsed calendar/YYYY-MM-DD.json
 * @param {Object} fixedTexts   - Parsed fixed-texts/vespers-fixed.json
 * @param {Object} sources      - { triodion, menaion, octoechos, prokeimena }
 * @returns {ServiceBlock[]}
 */
function assembleVespers(calendarDay, fixedTexts, sources, opts = {}) {
  warnings.reset();
  const { rubrics } = opts;
  const blocks = [];
  const vespers = calendarDay.vespers;
  const isVigil = vespers.serviceType === 'all-night-vigil';
  const isGreatVespers = isVigil || vespers.serviceType === 'greatVespers';
  // Antiochian order (rubric vespers.litiaArtoklasia, GL-076): the Litia and
  // the Artoklasia are ONE block before the Aposticha, and no Blessing of
  // Bread follows the Troparia. Same days as the OCA Litya; only the shape moves.
  const litiaArtoklasia = isVigil && !!rubrics?.vespers?.litiaArtoklasia;

  // ── 1. Opening ──────────────────────────────────────────────────────────────
  // Pentecostarion Sundays: "Christ is risen" 2½ times before the opening
  if (vespers.paschalOpening) {
    const section = 'Paschal Troparion';
    blocks.push(makeBlock('pt-priest', section, 'prayer', 'priest',
      'Christ is risen from the dead, trampling down death by death, and upon those in the tombs bestowing life! (2½ times)'));
    blocks.push(makeBlock('pt-choir', section, 'response', 'choir',
      'and upon those in the tombs bestowing life!'));
  }
  blocks.push(...assembleOpening(fixedTexts, isGreatVespers, rubrics));

  // ── 2. Psalm 103 ────────────────────────────────────────────────────────────
  blocks.push(...assemblePsalm103(fixedTexts));

  // ── 3. Great Litany ─────────────────────────────────────────────────────────
  blocks.push(...assembleGreatLitany(fixedTexts));

  // ── 4. Kathisma ─────────────────────────────────────────────────────────────
  const kathismaBlocks = assembleKathisma(calendarDay, fixedTexts, rubrics);
  blocks.push(...kathismaBlocks);
  // Little Litany follows kathisma (omitted only when kathisma itself is omitted)
  if (kathismaBlocks.length > 0) {
    blocks.push(...assembleLittleLitany(fixedTexts));
  }

  // ── 5. Lord, I Call ─────────────────────────────────────────────────────────
  blocks.push(...assembleLordICall(vespers.lordICall, fixedTexts, sources));

  // ── 6. Entrance (Great Vespers only) ────────────────────────────────────────
  if (isGreatVespers) {
    blocks.push(makeBlock('entrance-wisdom', 'The Entrance', 'prayer', 'deacon',
      fixedTexts.entrance.wisdom));
  }

  // ── 7. Gladsome Light ───────────────────────────────────────────────────────
  blocks.push(makeBlock('gladsome-light', 'Gladsome Light', 'hymn', 'choir',
    fixedTexts['gladsome-light']));

  // ── 8. Prokeimenon(a) + Lessons ─────────────────────────────────────────────
  blocks.push(...assembleProkeimenon(vespers.prokeimenon, fixedTexts, sources));

  // ── 8b. Old Testament Readings (vigil-rank Sundays with prophecies) ─────────
  if (vespers.otReadings && vespers.otReadings.length > 0) {
    blocks.push(...assembleOTReadings(vespers.otReadings));
  }

  // ── 9. Augmented Litany (Great Vespers) ─────────────────────────────────────
  if (isGreatVespers) {
    blocks.push(...assembleAugmentedLitany(fixedTexts));
  }

  // ── 10. Vouchsafe, O Lord ───────────────────────────────────────────────────
  blocks.push(makeBlock('vouchsafe', 'Vouchsafe, O Lord', 'prayer', 'reader',
    fixedTexts.prayers.vouchsafe));

  // ── 11. Evening Litany ──────────────────────────────────────────────────────
  blocks.push(...assembleEveningLitany(fixedTexts));

  // ── 11b. Litya (All-Night Vigil only) ────────────────────────────────────
  if (litiaArtoklasia) {
    blocks.push(...assembleLitya(vespers.litya, fixedTexts, sources, LITIA_ARTOKLASIA));
    blocks.push(...assembleArtoklasia(fixedTexts));
  } else if (isVigil) {
    blocks.push(...assembleLitya(vespers.litya, fixedTexts, sources));
  }

  // ── 12. Aposticha ───────────────────────────────────────────────────────────
  blocks.push(...assembleAposticha(vespers.aposticha, calendarDay, fixedTexts, sources));

  // Bright Week (paschalEnding): the OCA texts end the service on the
  // Aposticha's "This is the day… Christ is risen (thrice)". There is no
  // "Lord, now lettest Thou", no Trisagion prayers and no Troparia; the
  // Paschal dismissal follows at once. features/bright-week-vespers-ending.md
  const paschalEnding = !!vespers.paschalEnding;

  // ── 13. Nunc Dimittis ───────────────────────────────────────────────────────
  if (!paschalEnding) blocks.push(...assembleNuncDimittis(fixedTexts));

  // ── 14. Troparia ────────────────────────────────────────────────────────────
  if (!paschalEnding && vespers.troparia) {
    blocks.push(...assembleTroparia(vespers.troparia, sources, { repeatThrice: isVigil }));
  }

  // ── 15. Augmented Litany (Daily Vespers — after troparia) ───────────────────
  if (!isGreatVespers) {
    blocks.push(...assembleAugmentedLitany(fixedTexts));
  }

  // ── 15b. Blessing of Bread (All-Night Vigil only) ────────────────────────
  if (isVigil && !litiaArtoklasia) {
    blocks.push(...assembleBlessingOfBread(fixedTexts, { skipRejoiceOVirgin: isVigil }));
  }

  // ── 16. Dismissal ───────────────────────────────────────────────────────────
  // At a Vigil, Great Vespers takes NO dismissal of its own. After the Blessing
  // of Loaves and Psalm 33 the priest gives "The blessing of the Lord be upon
  // you…" and Matins follows immediately with the Six Psalms — the two halves
  // are one continuous service. The full Vespers dismissal ("Wisdom" / "Father,
  // bless" / "Blessed be He Who Is" / …) belongs only to Great Vespers served
  // ALONE; reference/orders/2024-0908-order-services.txt prints the two endings
  // as explicit alternatives under "If a Vigil is Served" and "Or, if Great
  // Vespers alone is served".
  //
  // Reported 2026-09-08 by the user after attending the vigil: our text both
  // dismissed the congregation mid-service and then stopped, omitting Matins
  // entirely. See /api/vigil, which joins the halves.
  //
  // A parish that serves a vigil-rank eve as Great Vespers ALONE
  // (vespers.servedAlone, from rubrics.vespers.greatVespersAloneOn) keeps the
  // Litya and Blessing of the Loaves but takes the Vespers dismissal instead of
  // handing over to Matins.
  if (isVigil && !vespers.servedAlone) {
    // Under litiaArtoklasia the loaves were blessed before the Aposticha, so
    // the hand-over to Matins is not headed "Blessing of Bread".
    const section = litiaArtoklasia ? 'Vigil Blessing' : 'Blessing of Bread';
    blocks.push(makeBlock('vigil-blessing', section, 'prayer', 'priest',
      fixedTexts.prayers.vigilBlessing));
    blocks.push(makeBlock('vigil-blessing-amen', section, 'response', 'choir', 'Amen.'));
    blocks.push(makeBlock('vigil-to-matins', section, 'rubric', null,
      'Matins follows immediately, beginning with the Six Psalms.'));
  } else {
    blocks.push(...assembleDismissal(fixedTexts, vespers.dismissal));
  }

  // ── 17. Epitaphion Procession (Burial Vespers only) ─────────────────────────
  if (vespers.epitaphion) {
    blocks.push(...assembleEpitaphion(vespers.epitaphion, sources));
  }

  blocks._warnings = warnings.get();
  return blocks;
}

module.exports = assembleVespers;
