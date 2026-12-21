'use strict';

// Contract: scripts/falsify-guards.js finds the guards a reviewer breaks by hand.
// (Agent rule 9, 2026-12-21. The cases are the send-backs it exists for:
// GL-075's `&& dayOfWeek === 'sunday'` and GL-081's `if (!spec.isSunday)`.)
//
// INV-1  an if-condition on an added line yields -> true and -> false.
// INV-2  each operand of an && / || chain is dropped once, across lines.
// INV-3  only ADDED lines are mutated.
// INV-4  strings, comments, regex literals, optional chaining (?.) and ??
//        never split a chain or end an operand.
// INV-5  every mutation that drops an operand still parses (the run skips the
//        rest, so a parse failure here would hide a guard).

const test = require('node:test');
const assert = require('node:assert/strict');
const { mutationsForSource } = require('../../scripts/falsify-guards');

const lines = n => new Set(Array.from({ length: n }, (_, i) => i + 1));
const whats = muts => muts.map(m => m.what);
const apply = (src, m) => src.slice(0, m.start) + m.replacement + src.slice(m.end);

const GL075 = [
  'function kathisma(rubrics, vespers, dayOfWeek) {',
  "  if (rubrics?.vespers?.omitSaturdayKathisma",
  "      && vespers.serviceType === 'greatVespers' && dayOfWeek === 'sunday') return [];",
  '  return 1;',
  '}',
].join('\n');

test('INV-1/2: the GL-075 guard: if -> true/false and every operand dropped, over two lines', () => {
  const w = whats(mutationsForSource(GL075, lines(5)));
  assert.ok(w.some(x => /-> true$/.test(x)) && w.some(x => /-> false$/.test(x)), w.join('\n'));
  for (const op of ['rubrics?.vespers?.omitSaturdayKathisma', "vespers.serviceType === 'greatVespers'", "dayOfWeek === 'sunday'"]) {
    assert.ok(w.includes(`drop \`${op}\``), `missing drop of ${op}:\n${w.join('\n')}`);
  }
});

test('INV-1: the GL-081 early-return guard can be forced off', () => {
  const src = 'function lauds(spec) {\n  if (!spec.isSunday) return base;\n  return fourPlusFour;\n}';
  const muts = mutationsForSource(src, new Set([2]));
  const off = muts.find(m => m.what === 'if (!spec.isSunday) -> false');
  assert.ok(off, whats(muts).join('\n'));
  assert.match(apply(src, off), /if \(false\) return base;/);
});

test('INV-2: a chain in an assignment, a return, and a line that starts with &&', () => {
  const src = [
    'const isSplit = isWeekday && !isGreat && !ownService',
    "  && entry.vespers?.slots?.[0]?.source === 'octoechos';",
    'function f(v) { return v !== null && typeof v === "object"; }',
    'const isPlain = (v) => v !== null && !Array.isArray(v);',
    'const tail = isVigil &&',                          // the operator ENDS the line
    '  hasLitya;',
  ].join('\n');
  const w = whats(mutationsForSource(src, lines(6)));
  for (const op of ['isWeekday', '!isGreat', '!ownService', "entry.vespers?.slots?.[0]?.source === 'octoechos'",
    'v !== null', 'typeof v === "object"', '!Array.isArray(v)', 'isVigil', 'hasLitya']) {
    assert.ok(w.includes(`drop \`${op}\``), `missing drop of ${op}:\n${w.join('\n')}`);
  }
  assert.ok(!w.some(x => x.includes('=>')), `an arrow head was taken as an operand:\n${w.join('\n')}`);
});

test('INV-3: lines the branch did not add are never mutated', () => {
  const src = 'if (a && b) x();\nif (c && d) y();';
  const muts = mutationsForSource(src, new Set([2]));
  assert.ok(muts.length > 0);
  assert.ok(muts.every(m => m.line === 2), muts.map(m => `${m.line} ${m.what}`).join('\n'));
});

test('INV-4: strings, comments, regexes, ?. and ?? do not split operands', () => {
  const src = [
    "const s = 'a && b' + x;",                          // no chain at all
    '// if (q && r) comment',                           // no chain at all
    'const re = /&&|\\(/.test(t) && ok;',               // two operands, regex intact
    'const v = cfg?.a ?? def && other;',                // ?? stays inside the first operand
  ].join('\n');
  const w = whats(mutationsForSource(src, lines(4)));
  assert.ok(!w.some(x => x.includes("'a")), w.join('\n'));
  assert.ok(!w.some(x => x.includes('q')), w.join('\n'));
  assert.ok(w.includes('drop `/&&|\\(/.test(t)`') && w.includes('drop `ok`'), w.join('\n'));
  assert.ok(w.includes('drop `cfg?.a ?? def`') && w.includes('drop `other`'), w.join('\n'));
});

test('INV-5: every operand-drop mutation of the samples parses', () => {
  const vm = require('node:vm');
  for (const src of [GL075, 'function g(a,b,c){ return (a && (b || c)) && !a; }']) {
    for (const m of mutationsForSource(src, lines(src.split('\n').length))) {
      assert.doesNotThrow(() => new vm.Script(apply(src, m)), `${m.what} does not parse:\n${apply(src, m)}`);
    }
  }
});
