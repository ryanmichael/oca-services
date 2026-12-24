/**
 * Feature contract: Tyler's Nativity Eve hymns are the ones on its choir sheet
 * (docs/choir-packets/2026-12-17: royal-hours, vesperal-liturgy, matins).
 *
 * The site printed the OCA wording while the choir sang the sheet's, and every
 * audit passed: both are good texts of the right hymn. So each hymn is asserted
 * at its POSITION, and the base must keep its own.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3203);
let server;
before(async () => {
  server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'), env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`http://localhost:${PORT}/healthz`); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error('server did not start');
});
after(() => server?.kill());

const TYLER = '&translation=st-john-damascus-tyler';
const blocks = async (svc, date, q = '') => {
  const r = await fetch(`http://localhost:${PORT}/api/${svc}?date=${date}${q}`);
  assert.equal(r.status, 200);
  return (await r.json()).blocks;
};
const text = (bs, id) => { const b = bs.find(x => x.id === id); assert.ok(b, `${id} is missing`); return b.text; };
/** Each [id, start] is that block, and it starts so. */
const starts = (bs, rows) => { for (const [id, s] of rows) assert.ok(text(bs, id).startsWith(s), `${id}: ${text(bs, id).slice(0, 70)}`); };

describe('Tyler sings its own sheet on the Eve of the Nativity', () => {
  it('INV-1: Royal Hours: three stichera an Hour, each once, in the sheet\'s order and words', async () => {
    const bs = await blocks('royal-hours', '2026-12-24', TYLER);
    const want = {
      First: [['Make ready, Bethlehem.', 8], ['Now the prophecy approaches', 3], ['Joseph said to the Virgin:\nWhat has happened to you', 8]],
      Third: [['He is our God:\nThere is no other', 6], ['Before Your birth, O Lord', 8], ['Tell us, O Joseph:', 3]],
      Sixth: [['Come, O God-inspired faithful', 1], ['Listen, heaven!', 4], ['Come, Christ-bearing people!', 5]],
      Ninth: [['Herod was filled with alarm', 7], ['When Joseph went up to Bethlehem', 2], ['Today He Who holds the whole creation in His hands\n', 6]],
    };
    for (const [h, rows] of Object.entries(want)) {
      const sec = bs.filter(b => b.section === `${h} Hour — Stichera`);
      const sung = sec.filter(b => b.type === 'hymn');
      assert.equal(sung.length, 3, `${h}: each sticheron once`);
      rows.forEach(([s, tone], i) => {
        assert.ok(sung[i].text.startsWith(s), `${h} ${i + 1}: ${sung[i].text.slice(0, 60)}`);
        assert.equal(sung[i].tone, tone, `${h} ${i + 1}: tone`);
      });
      assert.deepEqual(sec.filter(b => b.type !== 'hymn' && b.type !== 'rubric').map(b => b.type), ['verse', 'doxology'], h);
      const t = bs.find(b => b.section === `${h} Hour — Troparia` && b.type === 'hymn');
      assert.match(t.text, /Christ is born, raising up the image that fell of old!$/);
    }
    starts(bs, [['fi-prok-refrain', 'The Lord said unto me'], ['ni-prok-refrain2', 'Zion is my mother, a man shall say']]);
  });

  it('INV-2: Vesperal Liturgy: the troparia between the readings, and all else in place', async () => {
    const [bs, base] = [await blocks('vesperal-liturgy', '2026-12-24', TYLER), await blocks('vesperal-liturgy', '2026-12-24')];
    // The sheet prints another translation (p12-13), but the choir sang the OCA one
    // on 12-24-2026 (Ryan, in church): "The star led the Wise Men to worship Thee".
    const trop = (x) => x.filter(b => /^rg[12]-trop/.test(b.id)).map(b => [b.id, b.text]);
    assert.ok(trop(bs).length >= 26, 'both troparia with their verses');
    assert.deepEqual(trop(bs), trop(base));
    assert.match(text(bs, 'rg1-trop-r0'), /^The star led the Wise Men to worship Thee/);
    assert.match(text(bs, 'rg2-trop-r0'), /^Thou hast led the Wise Men to worship Thee/);
    assert.match(text(bs, 'lic-hymn-v8'), /the wall which divided[\s\S]*born of a Virgin, have mercy on us/);
    // The readings beside the changed troparia are still all there, unchanged.
    const readings = (x) => x.filter(b => /^reading-\d-/.test(b.id)).map(b => b.text);
    assert.equal(readings(bs).length, 16);
    assert.deepEqual(readings(bs), readings(base));
  });

  it('INV-3: Matins: the Ypakoe, post-Gospel hymns and Praises of the sheet; Ode 9 irmos twice, no rubric sung', async () => {
    for (const [svc, date, p] of [['vigil', '2026-12-24', 'mt-'], ['matins', '2026-12-25', '']]) {
      const bs = await blocks(svc, date, TYLER);
      const pre = p;
      starts(bs, [['canon-sed3-0', 'Calling the Magi by a star'], ['pg-sticheron', 'All things are filled with joy today'],
        ['lauds-hymn-0', 'Celebrate, O righteous'], ['lauds-hymn-1', 'It was the good pleasure of the Father:\nThe Word became flesh'],
        ['lauds-hymn-2', 'O Virgin Theotokos, you have borne'], ['lauds-hymn-3', 'Come, let us sing the praises'],
        ['lauds-doxastikon', 'When it was time for Your coming'], ['lauds-theotokion', 'Today Christ is born of the Virgin in Bethlehem!'],
      ].map(([id, s]) => [pre + id, s]));
      // The sheet's own irmoi are a licensed translation: they must not be in the public repo.
      assert.ok(text(bs, `${pre}canon-ode9-katav`).endsWith(text(bs, `${pre}canon-ode9-irmos`)), 'Ode 9 katavasia repeats the irmos');
      assert.doesNotMatch(text(bs, `${pre}canon-ode9-katav`), /second canon/);
      for (const id of ['trop-1', 'trop-3', 'trop-after-dox']) assert.match(text(bs, pre + id), /dawned upon the world/);
      for (const n of [0, 1, 2, 3]) assert.match(text(bs, `${pre}lauds-verse-${n}`), /^V\. Praise Him/);
    }
    for (const id of ['gc-p2-kontakion', 'mt-canon-kontakion']) assert.match(text(await blocks('vigil', '2026-12-24', TYLER), id), /with a star,/, id);
    for (const id of ['gc-p1-troparion', 'gc-troparion-1-3']) assert.match(text(await blocks('vigil', '2026-12-24', TYLER), id), /dawned upon the world/);
  });

  it('INV-5: Festal Liturgy: the sheet\'s troparion, antiphons, entrance and ending', async () => {
    const [bs, base] = [await blocks('liturgy', '2026-12-25', TYLER), await blocks('liturgy', '2026-12-25')];
    // p7 strikes "has shone to the world" for the "New Version", wherever it is sung.
    for (const id of ['a3-r0', 'a3-r1', 'a3-r2', 'trop-0', 'dt-trop', 'pot-close-troparion']) assert.match(text(bs, id), /dawned upon the world/, id);
    assert.ok(!bs.some(b => /has shone to the world/.test(b.text || '')));
    assert.deepEqual(['a1', 'a2', 'a3'].map(p => bs.filter(b => new RegExp(`^${p}-v\\d`).test(b.id)).length), [3, 4, 3]);
    assert.equal(text(bs, 'a1-r0'), 'Through the prayers of the Theotokos, save us, O Savior!');
    assert.match(text(bs, 'kont-0'), /with a star,\s+since for our sake the Eternal God is born/);
    // p21: the last troparion alone, Glory/Now struck.
    assert.deepEqual(bs.filter(b => b.section === 'Dismissal Troparia').map(b => b.id), ['dt-rubric', 'dt-trop']);
    // Base: OCA's own antiphon verses, troparion and ending.
    assert.match(text(base, 'a1-v0'), /I will make all Thy wonders known\.$/);
    assert.equal(text(base, 'a3-v1'), '“Until I make Thine enemies Thy footstool!”');
    assert.match(text(base, 'trop-0'), /has shone to the world/);
    assert.ok(base.some(b => b.id === 'dt-kont'));
  });

  it('INV-4: the OCA base keeps its own text', async () => {
    starts(await blocks('royal-hours', '2026-12-24'), [['fi-stich-0', 'Make ready, O Bethlehem!'], ['fi-stich-1', 'Make ready, O Bethlehem!']]);
    starts(await blocks('vesperal-liturgy', '2026-12-24'), [['rg1-trop', 'In the secrecy of a cave']]);
    starts(await blocks('vigil', '2026-12-24'), [['mt-canon-ode1-irmos', 'Christ is born, glorify Him!'], ['mt-lauds-hymn-0', 'Make glad, O you righteous!']]);
  });
});
