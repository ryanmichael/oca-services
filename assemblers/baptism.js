'use strict';

const makeBlock = require('./_shared/make-block');
const warnings  = require('./_shared/warnings');

/**
 * Holy Baptism and Chrismation — the OCA order (Reception into the
 * Catechumenate, Baptism, Chrismation, Epistle and Gospel, Ablution and
 * Tonsure, Augmented Litany, optional Churching, Dismissal and Many Years).
 *
 * On-demand like the Panikhida: no calendar entry, no service-structure
 * skeleton. Texts from fixed-texts/baptism-fixed.json; see its `_inflection`
 * note for the token and variant scheme. Spec: features/baptism.md.
 */

/**
 * Generic by design: no names are entered (a parish may receive thirty at
 * once). The prayers are said in the plural ("Thy servants, N."); a formula
 * said over EACH person prints once in the OCA book's own "he (she)" form.
 *
 * @param {Object} f - Parsed baptism-fixed.json
 * @param {Object} [opts]
 * @param {string}   [opts.age]          'child' (Sponsors answer; default) | 'adult'
 * @param {boolean}  [opts.tonsure=true] Ablution and Tonsure after the Gospel
 * @param {boolean}  [opts.churching]    Churching before the dismissal (child only)
 * @returns {ServiceBlock[]}
 */
function assembleBaptism(f, opts = {}) {
  warnings.reset();
  const age       = opts.age === 'adult' ? 'adult' : 'child';
  const tonsure   = opts.tonsure !== false;
  const churching = age === 'child' && opts.churching === true;
  // Who answers the priest's questions and says the Creed.
  const answerer  = age === 'adult' ? 'catechumens' : 'sponsor';
  const c = f.common;

  /** Variant pick by age, then token resolution against a form. */
  const resolve = (v, form = f.forms.plural) => {
    if (v && typeof v === 'object') v = v[age];
    if (typeof v !== 'string') {
      warnings.push({ source: 'baptism-fixed', key: 'unresolved variant' });
      return '';
    }
    return v.replace(/\{(\w+)\}/g, (m, k) =>
      Object.prototype.hasOwnProperty.call(form, k) ? form[k] : m);
  };

  const blocks = [];
  // The priest's long prayers and the Psalm are followed, not said, by the
  // pew: one step down, like a litany petition, so the booklet stays short.
  const S = (id, section, type, speaker, text, extras) => {
    const t = resolve(text);
    const long = type === 'prayer' && (speaker === 'priest' || speaker === 'reader') && t.length > 250;
    blocks.push(makeBlock(id, section, type, speaker, t, long ? { density: 'compact', ...extras } : extras));
  };
  const R = (id, section, text) => S(id, section, 'rubric', null, text);

  /** Said over each person in turn: printed once, in the singular. */
  const E = (id, section, type, speaker, text, extras) =>
    blocks.push(makeBlock(id, section, type, speaker, resolve(text, f.forms.each), extras));
  const formula = (id, section, text) => E(id, section, 'prayer', 'priest', text);

  /** "Let us pray to the Lord" / prayer / exclamation / Amen. */
  const prayer = (id, section, text, excl, label) => {
    S(`${id}-call`, section, 'prayer', 'deacon', c.letUsPray);
    S(`${id}-call-r`, section, 'response', 'choir', c.lordHaveMercy);
    S(id, section, 'prayer', 'priest', text, label ? { label } : undefined);
    if (excl) S(`${id}-excl`, section, 'prayer', 'priest', excl);
    S(`${id}-amen`, section, 'response', 'choir', c.amen);
  };
  const peaceAndBow = (id, section) => {
    S(`${id}-peace`, section, 'prayer', 'priest', c.peace);
    S(`${id}-peace-r`, section, 'response', 'choir', c.andWithYourSpirit);
    S(`${id}-bow`, section, 'prayer', 'deacon', c.bowYourHeads);
    S(`${id}-bow-r`, section, 'response', 'choir', c.toTheeOLord);
  };

  // ── 1. Reception into the Catechumenate ──────────────────────────────────
  const k = f.catechumenate;
  let sec = 'Reception into the Catechumenate';
  R('bp-cat-rubric', sec, k.rubricOpening);
  prayer('bp-cat-hand', sec, k.prayerLayingOnOfHands, k.prayerLayingOnOfHandsExcl);

  sec = 'The Exorcisms';
  S('bp-ex1', sec, 'prayer', 'priest', k.exorcism1, { label: 'First Exorcism' });
  S('bp-ex1-excl', sec, 'prayer', 'priest', k.exorcism1Excl);
  S('bp-ex1-amen', sec, 'response', 'choir', c.amen);
  prayer('bp-ex2', sec, k.exorcism2, k.exorcism2Excl, 'Second Exorcism');
  prayer('bp-ex3', sec, k.exorcism3, null, 'Third Exorcism');
  S('bp-ex4-call', sec, 'prayer', 'deacon', c.letUsPray);
  S('bp-ex4-call-r', sec, 'response', 'choir', c.lordHaveMercy);
  S('bp-ex4', sec, 'prayer', 'priest', k.prayer4, { label: 'A Fourth Prayer' });
  R('bp-ex4-rubric', sec, k.rubricBreathes);
  S('bp-ex4-expel', sec, 'prayer', 'priest', k.expel);
  S('bp-ex4b', sec, 'prayer', 'priest', k.prayer4b);

  sec = 'The Renunciation of Satan';
  R('bp-ren-rubric', sec, k.rubricFaceWest);
  S('bp-ren-q', sec, 'prayer', 'priest', k.renounce + ' (Thrice)');
  S('bp-ren-a', sec, 'response', answerer, k.renounceAnswer);
  S('bp-ren-q2', sec, 'prayer', 'priest', k.haveRenounced + ' (Thrice)');
  S('bp-ren-a2', sec, 'response', answerer, k.haveRenouncedAnswer);
  S('bp-ren-spit', sec, 'prayer', 'priest', k.breatheAndSpit);

  sec = 'Union with Christ';
  R('bp-uni-rubric', sec, k.rubricFaceEast);
  S('bp-uni-q', sec, 'prayer', 'priest', k.unite + ' (Thrice)');
  S('bp-uni-a', sec, 'response', answerer, k.uniteAnswer);
  S('bp-uni-q2', sec, 'prayer', 'priest', k.haveUnited);
  S('bp-uni-a2', sec, 'response', answerer, k.haveUnitedAnswer);
  S('bp-uni-q3', sec, 'prayer', 'priest', k.believe);
  S('bp-uni-a3', sec, 'response', answerer, k.believeAnswer);

  sec = 'The Symbol of Faith';
  S('bp-creed', sec, 'prayer', answerer, k.creed, { label: 'The Symbol of Faith' });
  R('bp-creed-rubric', sec, k.rubricAfterCreed);
  S('bp-creed-q', sec, 'prayer', 'priest', k.haveUnited + ' (Thrice)');
  S('bp-creed-a', sec, 'response', answerer, k.haveUnitedAnswer);
  S('bp-bow-q', sec, 'prayer', 'priest', k.bowDown);
  S('bp-bow-a', sec, 'response', answerer, k.bowDownAnswer);
  S('bp-bow-bl', sec, 'prayer', 'priest', k.blessedIsGod);
  S('bp-bow-amen', sec, 'response', 'choir', c.amen);
  prayer('bp-call', sec, k.prayerCall, null);

  // ── 2. Holy Baptism ──────────────────────────────────────────────────────
  const b = f.baptism;
  sec = 'The Order of Holy Baptism';
  R('bp-bap-rubric', sec, b.rubricEnter);
  S('bp-bap-bl', sec, 'prayer', 'priest', b.blessedIsTheKingdom);
  S('bp-bap-amen', sec, 'response', 'choir', c.amen);

  sec = 'Great Litany';
  const gl = b.greatLitany;
  S('bp-gl-open', sec, 'prayer', 'deacon', gl.opening);
  S('bp-gl-open-r', sec, 'response', 'choir', c.lordHaveMercy);
  gl.petitions.forEach((p, i) => {
    S(`bp-gl-p${i}`, sec, 'prayer', 'deacon', p, { density: 'compact' });
    S(`bp-gl-p${i}-r`, sec, 'response', 'choir', c.lordHaveMercy);
  });
  S('bp-gl-help', sec, 'prayer', 'deacon', gl.help);
  S('bp-gl-help-r', sec, 'response', 'choir', c.lordHaveMercy);
  S('bp-gl-comm', sec, 'prayer', 'deacon', gl.commemorating);
  S('bp-gl-comm-r', sec, 'response', 'choir', c.toTheeOLord);
  S('bp-gl-prayer', sec, 'prayer', 'priest', b.priestPrayer);
  S('bp-gl-amen', sec, 'response', 'choir', c.amen);

  sec = 'The Blessing of the Water';
  const w = b.water;
  S('bp-w-great', sec, 'prayer', 'priest', w.greatArtThou);
  S('bp-w-1', sec, 'prayer', 'priest', w.part1);
  R('bp-w-r1', sec, w.rubricBreathes);
  S('bp-w-come', sec, 'prayer', 'priest', w.comeThou);
  S('bp-w-2', sec, 'prayer', 'priest', w.part2);
  R('bp-w-r2', sec, w.rubricCross);
  S('bp-w-crush', sec, 'prayer', 'priest', w.crushed);
  S('bp-w-3', sec, 'prayer', 'priest', w.part3);
  S('bp-w-4', sec, 'prayer', 'priest', w.part4);
  S('bp-w-excl', sec, 'prayer', 'priest', w.excl);
  S('bp-w-amen', sec, 'response', 'choir', c.amen);
  S('bp-w-peace', sec, 'prayer', 'priest', c.peace);
  S('bp-w-peace-r', sec, 'response', 'choir', c.andWithYourSpirit);
  S('bp-w-bow', sec, 'prayer', 'deacon', c.bowYourHeads);
  S('bp-w-bow-r', sec, 'response', 'choir', c.toTheeOLord);

  sec = 'The Blessing of the Oil';
  const o = b.oil;
  R('bp-oil-rubric', sec, o.rubric);
  prayer('bp-oil', sec, o.prayer, null);
  S('bp-oil-attend', sec, 'prayer', 'deacon', o.letUsAttend);
  R('bp-oil-r2', sec, o.rubricAlleluia);
  S('bp-oil-all-p', sec, 'prayer', 'priest', o.alleluiaPriest);
  S('bp-oil-all', sec, 'hymn', 'choir', o.alleluiaPeople, { label: 'Alleluia — to the melody “Their proclamation”' });
  S('bp-oil-bl', sec, 'prayer', 'priest', o.blessedIsGod);
  S('bp-oil-bl-amen', sec, 'response', 'choir', c.amen);

  sec = 'The Anointing';
  const a = b.anointing;
  R('bp-anoint-rubric', sec, 'Over each in turn: ' + a.rubric.charAt(0).toLowerCase() + a.rubric.slice(1));
  R('bp-anoint-fh', sec, 'On the forehead:');
  formula('bp-anoint', sec, a.forehead);
  a.steps.forEach((s, i) => {
    R(`bp-anoint-w${i}`, sec, s.where);
    E(`bp-anoint-s${i}`, sec, 'prayer', 'priest', s.text);
  });

  sec = 'The Baptism';
  R('bp-imm-rubric', sec, b.immersion.rubric);
  formula('bp-imm', sec, b.immersion.formula);

  S('bp-ps31', 'Psalm 31', 'prayer', 'reader', b.psalm31.text, { label: b.psalm31.ref });

  sec = 'The Robe of Light';
  R('bp-robe-rubric', sec, 'Over each in turn: ' + b.garment.rubric.charAt(0).toLowerCase() + b.garment.rubric.slice(1));
  formula('bp-robe', sec, b.garment.formula);
  S('bp-robe-amen', sec, 'response', 'choir', c.amen);
  R('bp-robe-r2', sec, b.garment.troparionRubric);
  S('bp-robe-trop', sec, 'hymn', 'all', b.garment.troparion.text,
    { tone: b.garment.troparion.tone, label: 'Troparion' });

  // ── 3. Holy Chrismation ──────────────────────────────────────────────────
  const ch = f.chrismation;
  sec = 'The Order of Holy Chrismation';
  S('bp-chr-prayer', sec, 'prayer', 'priest', ch.prayer);
  S('bp-chr-excl', sec, 'prayer', 'priest', ch.excl);
  S('bp-chr-amen', sec, 'response', 'choir', c.amen);
  R('bp-chr-rubric', sec, ch.rubric);
  S('bp-chr-seal', sec, 'prayer', 'priest', ch.seal);
  S('bp-chr-seal-r', sec, 'response', 'choir', ch.sealAnswer);
  R('bp-proc-rubric', sec, ch.processionRubric);
  S('bp-proc', sec, 'hymn', 'all', ch.asManyAs, { label: 'As Many as Have Been Baptized' });

  // ── 4. Prokeimenon, Epistle, Gospel ──────────────────────────────────────
  const rd = f.readings, pk = rd.prokeimenon;
  sec = 'Prokeimenon';
  S('bp-pk-attend', sec, 'prayer', 'deacon', rd.letUsAttend);
  S('bp-pk-peace', sec, 'prayer', 'priest', c.peace);
  S('bp-pk-peace-r', sec, 'response', 'reader', c.andWithYourSpirit);
  S('bp-pk-wisdom', sec, 'prayer', 'deacon', rd.wisdom);
  S('bp-pk-ann', sec, 'prayer', 'reader', pk.announce);
  S('bp-pk-1', sec, 'verse', 'reader', pk.refrain, { tone: pk.tone });
  S('bp-pk-1r', sec, 'hymn', 'choir', pk.refrain, { tone: pk.tone, label: 'Prokeimenon — Tone 3' });
  S('bp-pk-v', sec, 'verse', 'reader', `V. ${pk.verse}`);
  S('bp-pk-2r', sec, 'hymn', 'choir', pk.refrain, { tone: pk.tone });
  S('bp-pk-3', sec, 'verse', 'reader', pk.firstHalf);
  S('bp-pk-3r', sec, 'hymn', 'choir', pk.secondHalf, { tone: pk.tone });

  const ep = rd.epistle;
  sec = 'Epistle';
  S('bp-ep-wisdom', sec, 'prayer', 'deacon', rd.wisdom);
  S('bp-ep-ann', sec, 'prayer', 'reader', ep.announce);
  S('bp-ep-attend', sec, 'prayer', 'deacon', 'Let us attend.');
  S('bp-ep', sec, 'prayer', 'reader', ep.text, { label: ep.ref, density: 'compact' });
  S('bp-ep-peace', sec, 'prayer', 'priest', ep.peaceReader);
  S('bp-ep-all', sec, 'prayer', 'reader', ep.readerAlleluia);
  S('bp-ep-all-r', sec, 'hymn', 'choir', ep.alleluia, { label: 'Alleluia' });

  const gs = rd.gospel;
  sec = 'Gospel';
  S('bp-gs-call', sec, 'prayer', 'deacon', gs.call);
  S('bp-gs-peace', sec, 'prayer', 'priest', gs.peace);
  S('bp-gs-peace-r', sec, 'response', 'choir', gs.andToYourSpirit);
  S('bp-gs-ann', sec, 'prayer', 'deacon', gs.announce);
  S('bp-gs-glory', sec, 'response', 'choir', gs.glory);
  S('bp-gs-attend', sec, 'prayer', 'deacon', rd.letUsAttend);
  S('bp-gs', sec, 'prayer', 'priest', gs.text, { label: gs.ref, density: 'compact' });
  S('bp-gs-glory2', sec, 'response', 'choir', gs.glory);

  // ── 5. Ablution and Tonsure (modern practice: straight after the Gospel) ─
  if (tonsure) {
    const ab = f.ablution;
    sec = 'The Ablution';
    prayer('bp-abl1', sec, ab.prayer1, ab.prayer1Excl);
    prayer('bp-abl2', sec, ab.prayer2, ab.prayer2Excl, 'A Second Prayer');
    peaceAndBow('bp-abl', sec);
    S('bp-abl3', sec, 'prayer', 'priest', ab.headsPrayer);
    S('bp-abl3-excl', sec, 'prayer', 'priest', ab.headsPrayerExcl);
    S('bp-abl3-amen', sec, 'response', 'choir', c.amen);
    R('bp-abl-r1', sec, ab.rubricSprinkle);
    S('bp-abl-just', sec, 'prayer', 'priest', ab.justified);
    R('bp-abl-r2', sec, ab.rubricWash);
    S('bp-abl-wash', sec, 'prayer', 'priest', ab.washed);
    S('bp-abl-amen', sec, 'response', 'choir', c.amen);

    const t = f.tonsure;
    sec = 'The Tonsure';
    prayer('bp-ton1', sec, t.prayer1, t.prayer1Excl);
    peaceAndBow('bp-ton', sec);
    S('bp-ton2', sec, 'prayer', 'priest', t.prayer2);
    S('bp-ton2-excl', sec, 'prayer', 'priest', t.prayer2Excl);
    S('bp-ton2-amen', sec, 'response', 'choir', c.amen);
    R('bp-ton-rubric', sec, 'Over each in turn: ' + t.rubric.charAt(0).toLowerCase() + t.rubric.slice(1));
    formula('bp-ton', sec, t.formula);
    S('bp-ton-amen', sec, 'response', 'choir', c.amen);
  }

  // ── 6. Augmented Litany ──────────────────────────────────────────────────
  const al = f.augmentedLitany;
  sec = 'Augmented Litany';
  S('bp-al-open', sec, 'prayer', 'deacon', al.opening);
  S('bp-al-open-r', sec, 'response', 'choir', c.lordHaveMercy3);
  al.petitions.forEach((p, i) => {
    S(`bp-al-p${i}`, sec, 'prayer', 'deacon', p, { density: 'compact' });
    S(`bp-al-p${i}-r`, sec, 'response', 'choir', c.lordHaveMercy3);
  });
  S('bp-al-excl', sec, 'prayer', 'priest', al.excl);
  S('bp-al-amen', sec, 'response', 'choir', c.amen);

  // ── 7. Churching (infants) ───────────────────────────────────────────────
  if (churching) {
    const cg = f.churching;
    sec = 'The Churching';
    E('bp-chu-each', sec, 'rubric', null, 'For each child in turn:');
    E('bp-chu-r1', sec, 'rubric', null, cg.rubricVestibule);
    formula('bp-chu-1', sec, cg.formula);
    E('bp-chu-r2', sec, 'rubric', null, cg.rubricEnter);
    E('bp-chu-enter', sec, 'prayer', 'priest', cg.enters);
    E('bp-chu-r3', sec, 'rubric', null, cg.rubricMidst);
    formula('bp-chu-2', sec, cg.formula);
    E('bp-chu-midst', sec, 'prayer', 'priest', cg.midst);
    E('bp-chu-r4', sec, 'rubric', null, cg.rubricDoor);
    formula('bp-chu-3', sec, cg.formula);
    E('bp-chu-r5', sec, 'rubric', null, cg.rubricSanctuary);
    S('bp-chu-symeon', sec, 'hymn', 'choir', cg.symeon.text,
      { tone: cg.symeon.tone, label: 'The Prayer of St Symeon' });
    E('bp-chu-r6', sec, 'rubric', null, cg.rubricReturn);
  }

  // ── 8. Dismissal and Many Years ──────────────────────────────────────────
  const d = f.dismissal;
  sec = 'Dismissal';
  S('bp-dis-glory', sec, 'prayer', 'priest', d.gloryToThee);
  S('bp-dis-gn', sec, 'response', 'choir', d.gloryNowBless);
  S('bp-dis', sec, 'prayer', 'priest', d.text);
  S('bp-dis-amen', sec, 'response', 'choir', c.amen);
  S('bp-my-call', 'Many Years', 'prayer', 'priest', d.manyYearsCall);
  S('bp-my', 'Many Years', 'hymn', 'all', d.manyYears);

  blocks._warnings = warnings.get();
  return blocks;
}

module.exports = assembleBaptism;
