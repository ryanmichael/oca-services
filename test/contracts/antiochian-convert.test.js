'use strict';

// Contract: the Guide converter puts each part in its section, in order, and
// refuses what it does not understand. The fixture copies the LAYOUT of a
// Guide file; every word in it is made up (the real texts are licensed).

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('node:path');
const { toPropers, outputDir } = require('../../scripts/antiochian-convert');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');

const P = (t) => `<p class="p4">${t}</p>`;
const I = (t) => `<p class="p5"><i>${t}</i></p>`;
const H = (t) => `<p class="p5"><span class="s1">${t}</span></p>`;
const fixture = () => ['<html><body>',
  '<p class="p1"><b>Divine Liturgy Variables on Sunday, January 3, 1999</b></p>',
  '<p class="p2">Synthetic commemorations</p><p class="p3"><br></p>',
  '<ul><li class="li4"><i>Instruction before the hymns.</i></li></ul>',
  H('FIRST APOLYTIKION IN TONE FOUR'), P('alpha &amp; omega'),
  H('APOLYTIKION OF THE SECOND THING IN TONE TWO'), I('(**melody**)'), P('beta'),
  '<ul><li class="li4"><i>Instruction about the patron.</i></li></ul>',
  H('KONTAKION OF THE THIRD THING IN TONE THREE'), P('gamma'),
  H('THE EPISTLE'), P('(For the day)'), I('refrain words'), I('verse words'),
  P('<b>The reading from the Epistle of nobody. (1:2-3)</b>'), P('epistle body'),
  H('THE GOSPEL'), P('(For the day)'),
  P('<b>The reading from the Gospel of nobody. (4:5)</b>'), P('gospel body'),
  '<ul><li class="li4"><i>The Liturgy continues as usual.</i></li></ul>',
  H('THE DISMISSAL'),
  '<p><span>Priest:<span class="Apple-tab-span"> </span></span><i>May</i> delta</p>',
  P('Priest: epsilon'), P('Choir: Amen.'),
  I('Portions of the texts are Copyright of nobody.'),
  '</body></html>'].join('\n');

const texts = (entries) => entries.map(e => e.text || `keep ${e.keep || e.keepPrefix}`);

test('each part lands in its section, in the order printed', () => {
  const f = toPropers(fixture(), 'synthetic.rtf');
  assert.strictEqual(f.date, '1999-01-03');
  assert.match(f._notice, /^Portions of/);
  assert.deepStrictEqual(texts(f.sections.Troparia), ['First Apolytikion, Tone 4:', 'alpha & omega',
    'Apolytikion of the Second Thing, Tone 2:', 'beta']);
  assert.deepStrictEqual(texts(f.sections.Kontakia),
    ['Kontakion of the Third Thing, Tone 3:', 'gamma', 'keep pre-tris-']);
  assert.deepStrictEqual(texts(f.sections.Prokeimenon), ['refrain words', 'verse words', 'refrain words']);
  assert.deepStrictEqual(texts(f.sections['Epistle Reading']), ['keep ep-wisdom', '1:2-3',
    'The reading from the Epistle of nobody.', 'keep ep-attend', 'epistle body',
    'keep ep-peace', 'keep ep-peace-r']);
  assert.deepStrictEqual(texts(f.sections['Gospel Reading']), ['keep gos-deacon', 'keep gos-peace',
    'keep gos-peace-r', '4:5', 'The reading from the Gospel of nobody.', 'keep gos-attend',
    'gospel body', 'keep gos-end']);
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']), ['keep ch-text', 'keep ch-2-']);
  assert.deepStrictEqual(texts(f.sections.Dismissal), ['May delta', 'keep dis-amen', 'epsilon', 'Amen.']);
  assert.ok(!JSON.stringify(f.sections).includes('Instruction'), 'chanters’ notes are not sung');
});

test('every keep names a block the Liturgy emits', () => {
  const f = toPropers(fixture(), 'synthetic.rtf');
  const base = Object.entries(f.sections).flatMap(([section, entries]) => [{ id: `${section}-x`, section },
    ...entries.filter(e => e.keep || e.keepPrefix)
      .map(e => ({ id: e.keep || `${e.keepPrefix}a`, section }))]);
  assert.deepStrictEqual(applyJurisdictionPropers(base, f).report.missingKeeps, []);
  const fs = require('node:fs');
  const root = path.join(__dirname, '..', '..', 'assemblers');
  const src = ['liturgy.js', ...fs.readdirSync(path.join(root, 'liturgy-parts')).map(x => `liturgy-parts/${x}`)]
    .map(x => fs.readFileSync(path.join(root, x), 'utf8')).join('\n');
  const keeps = Object.values(f.sections).flat().map(e => e.keep || e.keepPrefix).filter(Boolean);
  for (const id of keeps) assert.ok(new RegExp(`['\`]${id}`).test(src), id);
});

test('an unknown heading or a missing part stops the run, without echoing text', () => {
  const odd = fixture().replace('THE GOSPEL</span>', 'A NEW HEADING</span>');
  assert.throws(() => toPropers(odd, 'x'), /unknown heading "A NEW HEADING"/);
  const noGospel = fixture().replace(/<p class="p4">gospel body<\/p>/, '');
  assert.throws(() => toPropers(noGospel, 'x'), (e) => /missing: the Gospel/.test(e.message)
    && !/body|alpha/.test(e.message));
});

test('licensed output never lands in the checkout outside local-sources/', () => {
  const root = path.join(__dirname, '..', '..');
  assert.throws(() => outputDir(path.join(root, 'test')), /refusing/);
  assert.throws(() => outputDir(path.join(root, 'local-sources', '..', 'docs')), /refusing/);
  assert.strictEqual(outputDir(null), path.join(root, 'local-sources'));
  assert.strictEqual(outputDir('/var/data/propers'), '/var/data/propers');
});
