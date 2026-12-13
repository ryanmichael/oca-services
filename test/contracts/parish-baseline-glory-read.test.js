/**
 * Feature contract: the parish-selection baseline reads OUR doxastikon from the
 * position of the Glory, not from whatever hymn follows "Glory to the Father".
 *
 * scripts/ocanwa-baseline.js compares the ocanwa parish's Lord-I-Call Glory
 * saint against the saint whose doxastikon we sing. Since 87cfa4e (2026-10-27)
 * a weekday saint with no Glory of his own sings ONE combined "Glory… now and
 * ever…" over the Menaion's own Theotokion, a hymn with source 'menaion' and
 * label 'Theotokion'. The harness took that label for our saint, so 0718,
 * 1029 and 1210 turned up as NEW `rank` divergences in issue #6 (2026-12-13)
 * while the parish's saint was still our principal.
 *
 * The rule: under a Glory-ONLY doxology the next Menaion hymn is the
 * doxastikon; under the combined Glory-and-Now it is the Theotokion and names
 * no one. Blocks below are cut from the real renders of those dates.
 *
 * Run: node --test test/contracts/parish-baseline-glory-read.test.js
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { readLordICall, classify } = require('../../scripts/ocanwa-baseline.js');
const fixed = require('../../fixed-texts/vespers-fixed.json');

const LIC = 'Lord, I Have Cried';
const sticheron = (id, label, source = 'menaion') =>
  ({ id, section: LIC, type: 'hymn', source, label, text: '…' });
const dox = (id, text) => ({ id, section: LIC, type: 'doxology', text });

// 2026-12-09 eve (liturgical 12-10): Menas, Hermogenes and Eugraphus, no
// doxastikon of their own.
const MENAS = 'Martyrs Menas, Hermogenes, and Eugraphus, of Alexandria';
const combinedShape = [
  sticheron('lic-hymn-v6', 'Octoechos', 'octoechos'),
  sticheron('lic-hymn-v3', MENAS),
  sticheron('lic-hymn-v2', MENAS),
  sticheron('lic-hymn-v1', MENAS),
  dox('lic-glory-now-label', fixed.doxology.gloryNow),
  sticheron('lic-glory-hymn', 'Theotokion'),
];

// 2026-07-21 eve (liturgical 7-22): Mary Magdalene's own Glory, then a Now.
const MAGDALENE = 'Myrrhbearer and Equal of the Apostles Mary Magdalene';
const gloryOnlyShape = [
  sticheron('lic-hymn-v3', MAGDALENE),
  sticheron('lic-hymn-v2', 'the hieromartyr'),
  sticheron('lic-hymn-v1', 'the hieromartyr'),
  dox('lic-glory-label', fixed.doxology.gloryOnly),
  sticheron('lic-glory-hymn', MAGDALENE),
  dox('lic-now-label', fixed.doxology.nowOnly),
  sticheron('lic-now-hymn', 'Theotokion'),
];

describe('parish baseline: reading our Lord-I-Call Glory', () => {
  it('the fixture doxologies are the ones the assembler prints', () => {
    // Falsification guard: if the fixed text stopped saying "now and ever",
    // INV-1 would pass for the wrong reason (or the harness would need a new
    // signal). Pin both forms.
    assert.match(fixed.doxology.gloryNow, /^Glory to the Father.*now and ever/i);
    assert.match(fixed.doxology.gloryOnly, /^Glory to the Father/);
    assert.doesNotMatch(fixed.doxology.gloryOnly, /now and ever/i);
  });

  it('INV-1: a combined Glory-and-Now Theotokion is not our doxastikon', () => {
    const r = readLordICall(combinedShape);
    assert.equal(r.gloryLabel, null,
      'the hymn under "Glory… now and ever" is the Theotokion; its label names no saint');
    assert.equal(r.menCount, 3);
  });

  it('INV-2: a Glory-only doxastikon is read as our saint', () => {
    const r = readLordICall(gloryOnlyShape);
    assert.equal(r.gloryLabel, MAGDALENE);
    assert.equal(r.menCount, 3, 'only stichera BEFORE the Glory are counted');
  });

  it('INV-3: with no doxastikon, the parish saint is compared with our principal', () => {
    const { gloryLabel } = readLordICall(combinedShape);
    const ours = { gloryLabel, principal: MENAS, commems: [{ title: MENAS, isPrincipal: true }] };
    assert.equal(classify('Martyrs Mennas Hermogenes Eugraphus', ours).cls, 'match');
  });

  it('INV-4: a mislabelled doxastikon is still caught as `rank`', () => {
    // The 0722 shape before migration 2026-12-13-magdalene-0722-label-bleed:
    // her own Glory printed as "the hieromartyr". The harness must keep
    // flagging that, so the INV-1 rule may not swallow Glory-only slots.
    const shape = gloryOnlyShape.map(b =>
      b.id === 'lic-glory-hymn' ? { ...b, label: 'the hieromartyr' } : b);
    const { gloryLabel } = readLordICall(shape);
    const ours = { gloryLabel, principal: MAGDALENE, commems: [{ title: MAGDALENE, isPrincipal: true }] };
    assert.equal(classify('Holy Myrrhbearer Mary Magdalene', ours).cls, 'rank');
  });
});
