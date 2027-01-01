'use strict';

/**
 * The Great Blessing of Waters, as the OCA file prints it: the procession
 * stichera, three Isaiah lessons, prokeimenon, Epistle, Alleluia, Gospel,
 * the troparion; after the Blessing a sticheron, the troparion and the
 * kontakion. The litany and the prayers of the Blessing are in no held
 * source: one rubric stands in their place.
 *
 * `order` is a parish's own marks on that order (great-feast-variants.json
 * #theophany.postAmbonRite.order; Tyler serves the rite after the feast's Liturgy):
 *   plungeRubric          printed over the first troparion
 *   troparionRubric       printed over the second
 *   gloryNowBeforeKontakion   the doxology between troparion and kontakion
 *   closingSticheronLast  the closing sticheron after the kontakion, not before
 */
function assembleBlessingOfWaters(bw, S, order = {}) {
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
  if (order.plungeRubric) out.push(S('bw-plunge-rubric', sec, 'rubric', null, order.plungeRubric));
  out.push(S('bw-troparion', sec, 'hymn', 'choir', bw.troparion.text, { tone: bw.troparion.tone, label: 'Troparion of the Feast' }));
  const closing = [
    S('bw-closing-rubric', sec, 'rubric', null, bw.closingRubric),
    S('bw-closing-sticheron', sec, 'hymn', 'choir', bw.closingSticheron.text, { tone: bw.closingSticheron.tone }),
  ];
  if (!order.closingSticheronLast) out.push(...closing);
  if (order.troparionRubric) out.push(S('bw-troparion-rubric', sec, 'rubric', null, order.troparionRubric));
  out.push(S('bw-troparion-2', sec, 'hymn', 'choir', bw.troparionAgain.text, { tone: bw.troparionAgain.tone, label: 'Troparion of the Feast' }));
  if (order.gloryNowBeforeKontakion) {
    out.push(S('bw-kontakion-glory-now', sec, 'doxology', null,
      'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever, and unto ages of ages. Amen.'));
  }
  out.push(S('bw-kontakion', sec, 'hymn', 'choir', bw.kontakion.text, { tone: bw.kontakion.tone, label: 'Kontakion of the Feast' }));
  if (order.closingSticheronLast) out.push(closing[1]);
  return out;
}

module.exports = { assembleBlessingOfWaters };
