/**
 * Feature contract: Holy Baptism and Chrismation
 * Spec: features/baptism.md
 *
 * Structural checks assert POSITIONS (index relationships between block ids),
 * not labels — see feedback_assert_structure_not_labels. All in-process: the
 * route is a thin wrapper over the assembler, like the Panikhida's.
 *
 * Run: npm run test:contracts
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const assembleBaptism = require('../../assemblers/baptism');
const fixed = require('../../fixed-texts/baptism-fixed.json');
const { SERVICE_CATALOG, matches } = require('../../server-lib/search/service-catalog');

const idx = (blocks, id) => {
  const i = blocks.findIndex(b => b.id === id);
  assert.notEqual(i, -1, `block ${id} missing`);
  return i;
};
const text = (blocks, id) => blocks[idx(blocks, id)].text;

const CHILD   = assembleBaptism(fixed, {});
const ADULT   = assembleBaptism(fixed, { age: 'adult' });
const CHURCH  = assembleBaptism(fixed, { churching: true });
const NOTONS  = assembleBaptism(fixed, { tonsure: false });
const ADULTCH = assembleBaptism(fixed, { age: 'adult', churching: true });
const ALL = { CHILD, ADULT, CHURCH, NOTONS, ADULTCH };
// Each per-person formula and line, printed once in the singular.
const EACH = ['bp-anoint', 'bp-anoint-s0', 'bp-anoint-s1', 'bp-anoint-s2', 'bp-anoint-s3',
  'bp-imm', 'bp-robe', 'bp-ton'];

// Blocks whose his/him/himself are the devil's, Satan's, the priest's or
// "man"'s — never the candidate's. Reviewed by hand 2026-12-12; a NEW block
// in this list is a leak until someone reads it.
const PRONOUN_EXEMPT = new Set(['bp-cat-rubric', 'bp-ex1', 'bp-ex2', 'bp-ex3', 'bp-ex4',
  'bp-ren-q', 'bp-ren-a', 'bp-ren-a2', 'bp-ren-spit', 'bp-gl-prayer', 'bp-w-r2', 'bp-w-3',
  'bp-anoint-rubric', 'bp-ps31', 'bp-chr-prayer', 'bp-ton1', 'bp-chu-r1']);

describe('Baptism contract', () => {

  it('INV-1: no {token} survives, no variant is left unresolved, ids are unique', () => {
    for (const [name, blocks] of Object.entries(ALL)) {
      assert.deepEqual(blocks.filter(b => /\{\w+\}/.test(b.text + (b.label || ''))).map(b => b.id), [], `${name}: tokens`);
      assert.deepEqual(blocks.filter(b => !b.text).map(b => b.id), [], `${name}: empty text`);
      assert.deepEqual(blocks._warnings, [], `${name}: warnings`);
      const seen = new Set();
      assert.deepEqual(blocks.filter(b => seen.has(b.id) || !seen.add(b.id)).map(b => b.id), [], `${name}: duplicate ids`);
    }
  });

  it('INV-2: generic — prayers in the plural with N., formulas once with N. and he (she)', () => {
    const scan = (blocks) => blocks.filter(b => !PRONOUN_EXEMPT.has(b.id) && !EACH.includes(b.id)
      && !b.id.startsWith('bp-chu') && /\b(his|him|her|she|himself|herself)\b/.test(b.text)).map(b => b.id);
    for (const [n, b] of Object.entries(ALL)) assert.deepEqual(scan(b), [], `${n}: singular pronoun in a plural prayer`);
    for (const [n, b] of Object.entries(ALL)) {
      assert.deepEqual(b.filter(x => /\(N\.\)|\(NN\.\)|N\.\./.test(x.text)).map(x => x.id), [], `${n}: stray name or placeholder`);
    }
    assert.match(text(CHILD, 'bp-gl-p11'), /^For them who are now come unto holy Baptism, and for their salvation/);
    assert.match(text(CHILD, 'bp-cat-hand'), /upon Thy servants, N\., who have been found worthy/);
    assert.match(text(CHILD, 'bp-al-p2'), /for the newly-illumined servants of God, N\.$/);
    assert.match(text(CHILD, 'bp-anoint-s3'), /^That he \(she\) may walk/);
    assert.match(text(CHURCH, 'bp-chu-enter'), /^He \(she\) enters into Thy house/);
  });

  it('INV-3: the Sponsor answers for children, the catechumens for themselves as adults', () => {
    for (const id of ['bp-ren-a', 'bp-ren-a2', 'bp-uni-a', 'bp-creed', 'bp-bow-a']) {
      assert.equal(CHILD[idx(CHILD, id)].speaker, 'sponsor', id);
      assert.equal(ADULT[idx(ADULT, id)].speaker, 'catechumens', id);
    }
  });

  it('INV-4: the rites come in the order of the OCA book', () => {
    const order = ['bp-cat-hand', 'bp-ex1', 'bp-ren-q', 'bp-uni-q', 'bp-creed', 'bp-call',
      'bp-bap-bl', 'bp-gl-open', 'bp-gl-prayer', 'bp-w-great', 'bp-w-excl', 'bp-oil', 'bp-oil-all',
      'bp-anoint', 'bp-imm', 'bp-ps31', 'bp-robe', 'bp-robe-trop', 'bp-chr-prayer', 'bp-chr-seal',
      'bp-proc', 'bp-pk-1r', 'bp-ep', 'bp-gs', 'bp-abl1', 'bp-abl-wash', 'bp-ton1', 'bp-ton',
      'bp-al-open', 'bp-al-excl', 'bp-dis', 'bp-my'];
    const pos = order.map(id => idx(CHILD, id));
    for (let i = 1; i < pos.length; i++) {
      assert.ok(pos[i - 1] < pos[i], `${order[i - 1]} should precede ${order[i]}`);
    }
    assert.equal(CHILD[CHILD.length - 1].id, 'bp-my', 'Many Years ends the service');
  });

  it('INV-5: Churching only for a child, between the Augmented Litany and the dismissal', () => {
    assert.ok(idx(CHURCH, 'bp-al-amen') < idx(CHURCH, 'bp-chu-symeon'));
    assert.ok(idx(CHURCH, 'bp-chu-symeon') < idx(CHURCH, 'bp-dis-glory'));
    assert.equal(CHILD.some(b => b.id.startsWith('bp-chu')), false, 'off by default');
    assert.equal(ADULTCH.some(b => b.id.startsWith('bp-chu')), false, 'never for an adult');
  });

  it('INV-6: tonsure=false drops the Ablution and Tonsure and nothing else', () => {
    const dropped = CHILD.filter(b => /^bp-(abl|ton)/.test(b.id)).map(b => b.id);
    assert.ok(dropped.length > 10);
    assert.deepEqual(NOTONS.map(b => b.id), CHILD.map(b => b.id).filter(id => !dropped.includes(id)));
    assert.ok(idx(NOTONS, 'bp-gs-glory2') + 1 === idx(NOTONS, 'bp-al-open'), 'Gospel goes straight to the litany');
  });

  it('INV-7: each per-person formula prints once, after an "over each" rubric', () => {
    for (const id of ['bp-anoint', 'bp-imm', 'bp-robe', 'bp-ton']) {
      assert.equal(CHILD.filter(b => b.id === id).length, 1, id);
      assert.match(text(CHILD, id), /^The servant of God, N\., is /, id);
      const near = CHILD.slice(Math.max(0, idx(CHILD, id) - 3), idx(CHILD, id)).filter(b => b.type === 'rubric');
      assert.ok(near.some(b => /each in turn/i.test(b.text)), `${id}: no "each in turn" rubric just before it`);
    }
  });

  it('INV-8: search finds it as a form service; the Panikhida does not answer "baptism"', () => {
    const bp = SERVICE_CATALOG.find(s => s.key === 'baptism');
    assert.equal(bp.kind, 'form'); assert.equal(bp.form, 'baptism');
    for (const q of ['baptism', 'chrismation', 'godparent', 'christening', 'as many as']) {
      assert.ok(matches(bp, q), `baptism should match "${q}"`);
    }
    assert.equal(matches(SERVICE_CATALOG.find(s => s.key === 'panikhida'), 'baptism'), false);
  });
});
