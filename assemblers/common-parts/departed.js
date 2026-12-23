'use strict';

/**
 * The parts for the departed that more than one service sings, from
 * fixed-texts/panikhida-fixed.json (resolved through the overlay cascade by
 * the caller): the Evlogitaria of the departed and the Little Litany for the
 * departed with its prayer.
 *
 * Callers: the Panikhida (assemblers/panikhida.js) and Soul Saturday Matins
 * after Kathisma 17 (assemblers/matins.js, rubric
 * matins.soulSaturdayKathisma17, GL-097).
 *
 * The texts carry {servant}/{their}/{N}/… tokens (panikhida-fixed.json
 * `_meta._inflection`); `inflect` resolves them against one of its `forms`.
 */

const makeBlock = require('../_shared/make-block');

/**
 * Pick the inflection form for the departed. Plural whenever there is more
 * than one name (or no name at all — the generic "servants of God" form);
 * singular masculine/feminine when exactly one name is given.
 */
function pickForm(names, gender) {
  if (names.length !== 1) return 'plural';
  return gender === 'f' ? 'feminine' : 'masculine';
}

/**
 * Resolve the {servant}/{their}/{N}/… tokens in a text against one of the
 * `forms` tables in panikhida-fixed.json. `{N}` becomes the actual names when
 * supplied, else the table's placeholder — "(N.)" / "(NN.)".
 */
function inflect(text, form, names) {
  return text.replace(/\{(\w+)\}/g, (m, key) => {
    if (key === 'N' && names.length) return names.join(', ');
    return Object.prototype.hasOwnProperty.call(form, key) ? form[key] : m;
  });
}

/** A block factory that inflects every text: S(id, section, type, speaker, text, extras). */
function inflecting(form, names = []) {
  return (id, section, type, speaker, text, extras) =>
    makeBlock(id, section, type, speaker, inflect(text, form, names), extras);
}

/** The Prayer for the Departed, its exclamation and Amen. */
function departedPrayer(f, S, prefix, section) {
  const p = f.prayerForTheDeparted;
  return [
    S(`${prefix}-prayer`, section, 'prayer', 'priest', p.text, { label: 'Prayer for the Departed' }),
    S(`${prefix}-excl`, section, 'prayer', 'priest', p.exclamation),
    S(`${prefix}-amen`, section, 'response', 'choir', p.amen),
  ];
}

/** The Little Litany for the Departed, ending with the Prayer for the Departed. */
function departedLittleLitany(f, S, prefix, section) {
  const l = f.litanyLittle;
  return [
    S(`${prefix}-open`, section, 'prayer', 'deacon', l.opening),
    S(`${prefix}-open-r`, section, 'response', 'choir', l.response),
    ...l.petitions.flatMap((p, i) => [
      S(`${prefix}-p${i}`, section, 'prayer', 'deacon', p),
      S(`${prefix}-p${i}-r`, section, 'response', 'choir', l.response),
    ]),
    S(`${prefix}-ask`, section, 'prayer', 'deacon', l.askPetition),
    S(`${prefix}-ask-r`, section, 'response', 'choir', l.askResponse),
    S(`${prefix}-call`, section, 'prayer', 'deacon', l.deaconCall),
    S(`${prefix}-call-r`, section, 'response', 'choir', l.response),
    ...departedPrayer(f, S, prefix, section),
  ];
}

/** The Evlogitaria of the Departed ("Blessed art Thou, O Lord; teach me Thy
 *  statutes"), with the Triadikon, the Theotokion and the Alleluia. */
function departedEvlogitaria(f, S, prefix, section) {
  const ev = f.evlogitaria;
  return [
    ...ev.troparia.flatMap((t, i) => [
      S(`${prefix}-ref-${i}`, section, 'verse', 'choir', ev.refrain, { tone: ev.tone }),
      S(`${prefix}-${i}`, section, 'hymn', 'choir', t, { tone: ev.tone }),
    ]),
    S(`${prefix}-glory`, section, 'doxology', 'choir', f.glory),
    S(`${prefix}-triad`, section, 'hymn', 'choir', ev.triadikon, { tone: ev.tone, label: 'Triadikon' }),
    S(`${prefix}-now`, section, 'doxology', 'choir', f.now),
    S(`${prefix}-theot`, section, 'hymn', 'choir', ev.theotokion, { tone: ev.tone, label: 'Theotokion' }),
    S(`${prefix}-all`, section, 'response', 'choir', f.alleluiaGlory + ' (Thrice)'),
  ];
}

module.exports = { pickForm, inflect, inflecting, departedPrayer, departedLittleLitany, departedEvlogitaria };
