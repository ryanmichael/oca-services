'use strict';

const makeBlock = require('./_shared/make-block');
const warnings  = require('./_shared/warnings');

const { assemblePsalm103 }      = require('./vespers-parts/opening');
const { assembleGreatLitany }   = require('./vespers-parts/litanies');

const { _litLittleLitany }                              = require('./liturgy-parts/antiphons');
const { _litAugmentedLitany, _litCatechumens,
        _litLitaniesFaithful }                          = require('./liturgy-parts/litanies');
const { _litGreatEntrance, _litSupplication }           = require('./liturgy-parts/great-entrance');
const { _litAnaphora, _litLordsPrayer }                 = require('./liturgy-parts/anaphora');
const { _litPreCommunion, _litCommunionPrayer,
        _litPostCommunion }                             = require('./liturgy-parts/communion');
const { _litThanksgiving, _litBlessedBeTheName,
        _litClosingDoxology, _litPsalm33 }              = require('./liturgy-parts/thanksgiving');
const { _litTrisagion }                                 = require('./liturgy-parts/trisagion');
const { _litAlleluia }                                  = require('./liturgy-parts/readings');
const { _litDismissal }                                 = require('./liturgy-parts/dismissal');

/**
 * Assembles the Vesperal Liturgy of St. Basil the Great (Holy Saturday morning).
 * Combines Vespers (with 15 OT readings) and the Liturgy of St. Basil.
 *
 * Structure:
 *   VESPERS PORTION:
 *     Opening → Psalm 103 → Great Litany → Lord I Call (stichera) →
 *     Entrance → Gladsome Light → 15 Old Testament Readings →
 *     Song of the Three Youths → "Arise, O God" →
 *   LITURGY PORTION:
 *     Baptismal Hymn → Small Litany → Epistle → Gospel →
 *     Augmented Litany → Catechumens → Faithful Litanies →
 *     Cherubic Hymn ("Let all mortal flesh") → Great Entrance →
 *     Creed → Anaphora of St. Basil → Megalynarion →
 *     Lord's Prayer → Pre-Communion → Communion Hymn →
 *     Post-Communion → Thanksgiving → Dismissal
 *
 * @param {Object} vf   - Parsed fixed-texts/vesperal-liturgy-fixed.json (unique content)
 * @param {Object} vesp - Parsed fixed-texts/vespers-fixed.json (shared vespers texts)
 * @param {Object} lf   - Parsed fixed-texts/liturgy-fixed.json (shared liturgy texts)
 * @param {Object} [opts]
 * @param {Object} [opts.prokeimenon]   - evening prokeimenon of the day (prokeimena.json
 *                                        weekday entry), when vf.prokeimenonOfTheDay
 * @param {Object} [opts.dismissalSpec] - ordinary Liturgy dismissal spec, when vf has
 *                                        no dismissal of its own
 * @returns {ServiceBlock[]}
 *
 * One builder, three days (calendar/holy-week-services.js getVesperalLiturgyKind):
 * Holy Saturday (vesperal-liturgy-fixed.json) and the Eves of the Nativity and
 * Theophany (vesperal-liturgy-{nativity,theophany}-fixed.json). Every Nativity-only part is driven by
 * a field Holy Saturday's file does not carry, so its output is unchanged.
 */
function assembleVesperalLiturgy(vf, vesp, lf, opts = {}) {
  warnings.reset();
  const blocks = [];
  const S = (id, section, type, speaker, text, extras) =>
    makeBlock(id, section, type, speaker, text, extras);

  // ═══════════════════════════════════════════════════════════════════════════
  // VESPERS PORTION
  // ═══════════════════════════════════════════════════════════════════════════

  // ── Opening ────────────────────────────────────────────────────────────────
  blocks.push(S('opening-excl', 'Opening', 'prayer', 'priest', vesp.opening.exclamation));
  blocks.push(S('opening-amen', 'Opening', 'response', 'choir', vesp.responses.amen));

  // ── Psalm 103 ──────────────────────────────────────────────────────────────
  blocks.push(...assemblePsalm103(vesp));

  // ── Great Litany ───────────────────────────────────────────────────────────
  blocks.push(...assembleGreatLitany(vesp));

  // ── Lord, I Have Cried ─────────────────────────────────────────────────────
  {
    const section = 'Lord, I Have Cried';
    const psalmVerses = vesp.lordICall.psalmVerses;
    blocks.push(S('lic-refrain', section, 'prayer', 'choir', vesp.lordICall.refrain));

    // Psalms 140, 141 (read in full, so one size down: features/booklet-density-tiers.md)
    blocks.push(S('ps140', section, 'prayer', 'reader', psalmVerses.psalm140.text, { density: 'compact' }));
    blocks.push(S('ps141', section, 'prayer', 'reader', psalmVerses.psalm141.text, { density: 'compact' }));

    // Psalm 129 + 116 verses with stichera interleaved (dynamic count: On 6 or On 8)
    const stichera = vf.lordICall.stichera;
    const licSource = vf.lordICall.source || 'triodion';
    const sticheraMap = {};
    const count = stichera.length;
    for (let i = 0; i < count; i++) {
      sticheraMap[count - i] = stichera[i];
    }

    const maxVerse = Math.max(...Object.keys(sticheraMap).map(Number));
    const allVerses = [...psalmVerses.psalm129.verses, ...psalmVerses.psalm116.verses];
    for (const verse of allVerses) {
      if (verse.number > maxVerse) continue; // skip verses above stichera count
      blocks.push(S(`lic-verse-${verse.number}`, section, 'verse', 'reader',
        `V. (${verse.number}) ${verse.text}`));
      if (sticheraMap[verse.number]) {
        const h = sticheraMap[verse.number];
        const extras = { tone: h.tone, source: licSource };
        if (h.label) extras.label = h.label;
        blocks.push(S(`lic-hymn-v${verse.number}`, section, 'hymn', 'choir', h.text, extras));
      }
    }

    if (vf.lordICall.gloryNow) {
      // Nativity: ONE hymn under "Glory… now and ever…" (Cassia's "When Augustus").
      const gn = vf.lordICall.gloryNow;
      blocks.push(S('lic-glory', section, 'doxology', null,
        'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.'));
      blocks.push(S('lic-glory-hymn', section, 'hymn', 'choir', gn.text,
        gn.label ? { tone: gn.tone, source: licSource, label: gn.label } : { tone: gn.tone, source: licSource }));
    } else {
      // Glory
      blocks.push(S('lic-glory', section, 'doxology', null,
        'Glory to the Father, and to the Son, and to the Holy Spirit.'));
      blocks.push(S('lic-glory-hymn', section, 'hymn', 'choir', vf.lordICall.glory.text,
        { tone: vf.lordICall.glory.tone, source: 'triodion' }));

      // Now
      blocks.push(S('lic-now', section, 'doxology', null,
        'Now and ever and unto ages of ages. Amen.'));
      blocks.push(S('lic-now-hymn', section, 'hymn', 'choir', vf.lordICall.now.text,
        { source: 'triodion' }));
    }
  }

  // ── Entrance ───────────────────────────────────────────────────────────────
  blocks.push(S('entrance', 'Entrance', 'rubric', 'deacon', vesp.entrance.wisdom));

  // ── Gladsome Light ─────────────────────────────────────────────────────────
  blocks.push(S('gladsome-light', 'Gladsome Light', 'hymn', 'choir', vesp['gladsome-light']));

  // ── Evening prokeimenon of the day (Nativity Eve) ─────────────────────────
  if (vf.prokeimenonOfTheDay && opts.prokeimenon) {
    const p = opts.prokeimenon;
    const section = 'Prokeimenon';
    blocks.push(S('prok-announce', section, 'rubric', 'deacon', `The prokeimenon in Tone ${p.tone}.`));
    blocks.push(S('prok-refrain', section, 'hymn', 'choir', p.refrain, { tone: p.tone }));
    (p.verses || []).forEach((v, i) => {
      blocks.push(S(`prok-v${i}`, section, 'verse', 'deacon', v.text));
      blocks.push(S(`prok-refrain-rep-${i}`, section, 'hymn', 'choir', p.refrain));
    });
  }

  // ── Old Testament Readings (Holy Saturday: 15; Nativity: 8 in three groups,
  //    the first two each closed by a troparion sung with verses) ────────────
  const emitReading = (reading) => {
    const section = reading.label;
    blocks.push(S(`reading-${reading.order}-label`, section, 'rubric', 'deacon',
      `${reading.book} (${reading.pericope})`));
    blocks.push(S(`reading-${reading.order}-text`, section, 'prayer', 'reader',
      reading.text, { density: 'compact' }));
  };
  if (vf.readingGroups) {
    vf.readingGroups.forEach((group, g) => {
      group.readings.forEach(emitReading);
      const t = group.troparion;
      if (!t) return;
      const section = 'Troparion with Verses';
      const id = `rg${g + 1}-trop`;
      if (t.rubric) blocks.push(S(`${id}-rubric`, section, 'rubric', null, t.rubric));
      blocks.push(S(`${id}`, section, 'hymn', 'choir', t.text, { tone: t.tone }));
      t.verses.forEach((v, i) => {
        blocks.push(S(`${id}-v${i}`, section, 'verse', 'reader', `V. ${v}`));
        blocks.push(S(`${id}-r${i}`, section, 'hymn', 'choir', t.refrain, { tone: t.tone }));
      });
      blocks.push(S(`${id}-glory`, section, 'doxology', null,
        'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.'));
      blocks.push(S(`${id}-final`, section, 'hymn', 'choir', t.text, { tone: t.tone }));
    });
  } else {
    for (const reading of vf.readings) emitReading(reading);
  }

  // ── Song of the Three Youths ───────────────────────────────────────────────
  if (vf.songOfThreeYouths) {
    const section = 'Song of the Three Youths';
    blocks.push(S('song-3-label', section, 'rubric', null, vf.songOfThreeYouths.label));
    blocks.push(S('song-3-text', section, 'hymn', 'choir', vf.songOfThreeYouths.text,
      { tone: vf.songOfThreeYouths.tone }));
  }

  // ── "Arise, O God" ─────────────────────────────────────────────────────────
  if (vf.ariseOGod) {
    const section = 'Arise, O God';
    blocks.push(S('arise-hymn', section, 'hymn', 'choir', vf.ariseOGod.text,
      { tone: vf.ariseOGod.tone, label: vf.ariseOGod.label }));
    for (let i = 0; i < vf.ariseOGod.verses.length; i++) {
      blocks.push(S(`arise-v${i}`, section, 'verse', 'reader', vf.ariseOGod.verses[i]));
      blocks.push(S(`arise-rep-${i}`, section, 'hymn', 'choir', vf.ariseOGod.text,
        { tone: vf.ariseOGod.tone }));
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LITURGY PORTION (St. Basil the Great)
  // ═══════════════════════════════════════════════════════════════════════════

  const isBasil = true;

  if (vf.baptismalHymn) {
    // ── Baptismal Hymn (replaces Trisagion) ──────────────────────────────────
    blocks.push(S('baptismal-rubric', 'Baptismal Hymn', 'rubric', null,
      'In place of the Trisagion:'));
    blocks.push(S('baptismal-hymn', 'Baptismal Hymn', 'hymn', 'choir',
      vf.baptismalHymn.text, { label: vf.baptismalHymn.label }));

    // ── Little Litany (after Baptismal Hymn) ─────────────────────────────────
    blocks.push(..._litLittleLitany(lf, 'exclamation2', 'vl-post-bapt'));
  } else {
    // Nativity: "Then the Little Litany and the Trisagion" (OCA file).
    blocks.push(..._litLittleLitany(lf, 'exclamation2', 'vl-pre-tris'));
    blocks.push(..._litTrisagion(null, lf));
  }

  // ── Peace → Prokeimenon transition (the ordinary Trisagion carries its own) ─
  if (vf.baptismalHymn) {
    blocks.push(S('vl-peace', 'Epistle', 'prayer', 'priest', 'Peace be unto all.'));
    blocks.push(S('vl-peace-resp', 'Epistle', 'response', 'choir', 'And to thy spirit.'));
  }

  // ── Epistle ────────────────────────────────────────────────────────────────
  // Note: No Alleluia at this service — "Arise, O God" (rendered above) replaces it
  {
    const section = 'Epistle';
    const ep = vf.epistle;
    blocks.push(S('ep-prok', section, 'hymn', 'reader',
      `Prokeimenon, Tone ${ep.prokeimenon.tone}:\n${ep.prokeimenon.refrain}`,
      { tone: ep.prokeimenon.tone }));
    blocks.push(S('ep-prok-v', section, 'verse', 'reader', ep.prokeimenon.verse));
    blocks.push(S('ep-announce', section, 'rubric', 'deacon',
      `The Reading from ${ep.book} (${ep.pericope}).`));
    blocks.push(S('ep-text', section, 'prayer', 'reader', ep.text, { density: 'compact' }));
  }

  // ── Alleluia (Nativity; Holy Saturday sings "Arise, O God" instead) ───────
  if (vf.alleluia) blocks.push(..._litAlleluia(vf.alleluia, lf));

  // ── Gospel ─────────────────────────────────────────────────────────────────
  {
    const section = 'Gospel';
    blocks.push(S('gospel-glory', section, 'doxology', 'deacon',
      'Glory to Thee, O Lord, glory to Thee!'));
    blocks.push(S('gospel-label', section, 'rubric', 'deacon',
      `${vf.gospel.label} (${vf.gospel.book} ${vf.gospel.pericope})`));
    blocks.push(S('gospel-text', section, 'prayer', 'priest', vf.gospel.text, { density: 'compact' }));
    blocks.push(S('gospel-glory-end', section, 'doxology', 'choir',
      'Glory to Thee, O Lord, glory to Thee!'));
  }

  // ── Augmented Litany ───────────────────────────────────────────────────────
  blocks.push(..._litAugmentedLitany(lf));

  // ── Catechumens + Faithful ─────────────────────────────────────────────────
  blocks.push(..._litCatechumens(lf));
  blocks.push(..._litLitaniesFaithful(lf));

  // ── Cherubic Hymn: "Let All Mortal Flesh Keep Silence" ─────────────────────
  if (vf.cherubic) {
    // Nativity: the ordinary Cherubic Hymn, Part 1 before the Great Entrance
    // and Part 2 after it — as assemblers/liturgy.js sings it (the parish's
    // setting reaches it through liturgy-fixed).
    const ch = lf[vf.cherubic];
    const section = 'Cherubic Hymn';
    if (ch.rubric1) blocks.push(S('cherubic-rubric', section, 'rubric', null, ch.rubric1));
    blocks.push(S('cherubic-part1', section, 'hymn', 'choir', ch.part1));
    blocks.push(S('cherubic-amen', section, 'response', 'choir', ch.amen));
    blocks.push(..._litGreatEntrance(lf));
    if (ch.rubric2) blocks.push(S('cherubic-rubric2', section, 'rubric', null, ch.rubric2));
    blocks.push(S('cherubic-part2', section, 'hymn', 'choir', ch.part2));
    blocks.push(S('cherubic-alleluia', section, 'hymn', 'choir', ch.alleluia));
  } else {
    blocks.push(S('cherubic-hymn', 'Let All Mortal Flesh Keep Silence', 'hymn', 'choir',
      lf['cherubic-great-saturday']));

    // ── Great Entrance ───────────────────────────────────────────────────────
    blocks.push(..._litGreatEntrance(lf));
  }

  // ── Supplication + Creed ───────────────────────────────────────────────────
  blocks.push(..._litSupplication(lf));
  blocks.push(S('creed', 'The Creed', 'prayer', 'all', lf['creed']));

  // ── Anaphora of St. Basil — includes the Megalynarion ("Do not lament Me,
  //    O Mother", replacing "All of creation") at the liturgically correct
  //    point between the megalynarion cue and the intercessions exclamation.
  //    Nativity Eve sings St Basil's own "All of creation rejoices" (the OCA
  //    file prints it; liturgy-fixed megalynarion-basil is the same text).
  blocks.push(..._litAnaphora(isBasil, lf, vf.megalynarion ?? 'basil-liturgy'));

  // ── Lord's Prayer ──────────────────────────────────────────────────────────
  blocks.push(..._litLordsPrayer(isBasil, lf));

  // ── Pre-Communion ──────────────────────────────────────────────────────────
  blocks.push(..._litPreCommunion(isBasil, lf));

  // ── Communion Hymn ─────────────────────────────────────────────────────────
  blocks.push(S('communion-hymn', 'Communion Hymn', 'hymn', 'choir',
    vf.communionHymn.text));

  // ── Communion Prayer ───────────────────────────────────────────────────────
  blocks.push(..._litCommunionPrayer(lf));

  // ── Post-Communion ─────────────────────────────────────────────────────────
  blocks.push(..._litPostCommunion({}, lf));

  // ── Hymn of Thanksgiving ───────────────────────────────────────────────────
  blocks.push(S('hot-always', 'Hymn of Thanksgiving', 'prayer', 'priest',
    lf['always-now-and-ever']));
  blocks.push(S('hot-amen', 'Hymn of Thanksgiving', 'response', 'choir',
    lf['amen']));
  blocks.push(S('let-our-mouths', 'Hymn of Thanksgiving', 'hymn', 'choir',
    lf['let-our-mouths']));

  // ── Thanksgiving Litany ────────────────────────────────────────────────────
  blocks.push(..._litThanksgiving(isBasil, lf));

  // ── Prayer behind the Ambon ────────────────────────────────────────────────
  blocks.push(S('prayer-ambon', 'Prayer behind the Ambon', 'prayer', 'priest',
    lf['prayer-ambon-basil'], { density: 'compact' }));

  // ── The Great Blessing of Waters (Theophany Eve) ──────────────────────────
  // "After the prayer before the ambo, the Great Blessing of Waters takes
  // place" (OCA 2026-0105 vesplit); its texts are the OCA 2025-0106 file's.
  if (vf.greatBlessingOfWaters) blocks.push(...assembleBlessingOfWaters(vf.greatBlessingOfWaters, S));

  // ── Blessed be the Name + Closing Doxology + Psalm 33 ─────────────────────
  blocks.push(..._litBlessedBeTheName(lf));
  blocks.push(..._litClosingDoxology(false));
  blocks.push(..._litPsalm33(lf));

  // ── Dismissal ──────────────────────────────────────────────────────────────
  if (vf.dismissal) {
    blocks.push(S('dismissal', 'Dismissal', 'prayer', 'priest', vf.dismissal.text));
    blocks.push(S('dismissal-amen', 'Dismissal', 'response', 'choir', vf.dismissal.response));
  } else {
    blocks.push(..._litDismissal(opts.dismissalSpec || {}, true, false, lf));
  }

  // ── Troparion + Kontakion of the feast before the icon (Nativity) ─────────
  if (vf.afterDismissal) {
    const a = vf.afterDismissal;
    const section = 'Troparion and Kontakion of the Feast';
    blocks.push(S('feast-rubric', section, 'rubric', null, a.rubric));
    blocks.push(S('feast-troparion', section, 'hymn', 'choir', a.troparion.text, { tone: a.troparion.tone }));
    blocks.push(S('feast-glory', section, 'doxology', null,
      'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.'));
    blocks.push(S('feast-kontakion', section, 'hymn', 'choir', a.kontakion.text, { tone: a.kontakion.tone }));
  }

  blocks._warnings = warnings.get();
  return blocks;
}

/**
 * The Great Blessing of Waters, as the OCA file prints it: the procession
 * stichera, three Isaiah lessons, prokeimenon, Epistle, Alleluia, Gospel,
 * the troparion; after the Blessing a sticheron, the troparion and the
 * kontakion. The litany and the prayers of the Blessing are in no held
 * source: one rubric stands in their place.
 */
function assembleBlessingOfWaters(bw, S) {
  const out = [];
  const sec = 'The Great Blessing of Waters';
  const TIMES = { 2: '(twice)', 3: '(thrice)' };
  out.push(S('bw-rubric', sec, 'rubric', null, bw.rubric));
  bw.stichera.forEach((h, i) => {
    out.push(S(`bw-sticheron-${i}`, sec, 'hymn', 'choir', h.text, { tone: h.tone, label: h.label }));
    if (TIMES[h.times]) out.push(S(`bw-sticheron-${i}-times`, sec, 'rubric', null, TIMES[h.times]));
  });
  out.push(S('bw-glory-now', sec, 'doxology', null,
    'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever, and unto ages of ages. Amen.'));
  out.push(S('bw-glory-now-hymn', sec, 'hymn', 'choir', bw.gloryNow.text, { tone: bw.gloryNow.tone }));

  for (const r of bw.readings) {
    out.push(S(`bw-reading-${r.order}-label`, sec, 'rubric', 'deacon', `${r.book} (${r.pericope})`));
    out.push(S(`bw-reading-${r.order}-text`, sec, 'prayer', 'reader', r.text, { density: 'compact' }));
  }
  const p = bw.prokeimenon;
  out.push(S('bw-prok', sec, 'hymn', 'reader', `Prokeimenon, Tone ${p.tone}:\n${p.refrain}`, { tone: p.tone }));
  out.push(S('bw-prok-v', sec, 'verse', 'reader', p.verse));
  out.push(S('bw-ep-announce', sec, 'rubric', 'deacon', `The Reading from ${bw.epistle.book} (${bw.epistle.pericope}).`));
  out.push(S('bw-ep-text', sec, 'prayer', 'reader', bw.epistle.text, { density: 'compact' }));
  out.push(S('bw-alleluia', sec, 'hymn', 'choir', 'Alleluia, Alleluia, Alleluia!', { tone: bw.alleluia.tone }));
  bw.alleluia.verses.forEach((v, i) => out.push(S(`bw-alleluia-v${i}`, sec, 'verse', 'reader', `V. ${v}`)));
  out.push(S('bw-gospel-label', sec, 'rubric', 'deacon', `${bw.gospel.label} (${bw.gospel.book} ${bw.gospel.pericope})`));
  out.push(S('bw-gospel-text', sec, 'prayer', 'priest', bw.gospel.text, { density: 'compact' }));
  out.push(S('bw-gospel-glory', sec, 'doxology', 'choir', 'Glory to Thee, O Lord, glory to Thee!'));

  out.push(S('bw-prayers-rubric', sec, 'rubric', null, bw.prayersRubric));
  out.push(S('bw-troparion', sec, 'hymn', 'choir', bw.troparion.text, { tone: bw.troparion.tone, label: 'Troparion of the Feast' }));
  out.push(S('bw-closing-rubric', sec, 'rubric', null, bw.closingRubric));
  out.push(S('bw-closing-sticheron', sec, 'hymn', 'choir', bw.closingSticheron.text, { tone: bw.closingSticheron.tone }));
  out.push(S('bw-troparion-2', sec, 'hymn', 'choir', bw.troparionAgain.text, { tone: bw.troparionAgain.tone, label: 'Troparion of the Feast' }));
  out.push(S('bw-kontakion', sec, 'hymn', 'choir', bw.kontakion.text, { tone: bw.kontakion.tone, label: 'Kontakion of the Feast' }));
  return out;
}

module.exports = assembleVesperalLiturgy;
