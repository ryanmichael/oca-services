'use strict';

/**
 * Contract (GL-149): a propers file's `placement` inserts a section the
 * render LACKS, before or after a named section, through the same
 * placeholder-then-swap the Litia insert uses (GL-076, now its first user).
 *
 * Rules (server-lib/overlays/jurisdiction-propers.js, header "placement"):
 *   1. `before: X` puts the section directly before X's FIRST block; `after: X`
 *      directly after X's LAST. Asserted by the NEIGHBOURS on a real Vespers
 *      render, not by the label: every other block keeps its order.
 *   2. The anchor missing: the section is skipped (in `skipped`), `notPlaced`
 *      says why, and nothing is thrown, even strict.
 *   3. The render HAS the section: placement is ignored; replaced in place.
 *   4. The inserted section takes the file's source tags; a `keep` in it is a
 *      missing keep (nothing to keep), which strict throws on.
 *
 * Synthetic text only. A private store in a temp dir stands in for the
 * licensed files; nothing here reads local-sources/.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { applyJurisdictionPropers, applyLitiaPropers, placementsOf, LITIA_SECTION } =
  require('../../server-lib/overlays/jurisdiction-propers');

const PORT  = offsetPort(3279); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const ANT   = '&translation=antiochian';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl149-propers-'));
const SRC   = 'synthetic (GL-149 contract)';
const DATE  = '2027-01-16';   // plain Saturday Great Vespers (civil evening)

const BEFORE_S = 'Synthetic Before';   // placed before the Aposticha
const AFTER_S  = 'Synthetic After';    // placed after the Evening Prokeimenon
const ORPHAN_S = 'Synthetic Orphan';   // anchored on a section no render has

const entry = (id, text) => ({ id, type: 'hymn', speaker: 'choir', tone: 1, text });

let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json, body });
      });
    }).on('error', reject);
  });
}

async function service(q = ANT) {
  const r = await get(`/api/service?date=${DATE}${q}`);
  assert.equal(r.status, 200, `/api/service ${DATE}${q}: ${r.status}`);
  return r.json;
}

function writeVespers(file) {
  const dir = path.join(STORE, JUR, 'vespers');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${DATE}.json`), JSON.stringify({
    _source: SRC, jurisdiction: JUR, service: 'vespers', date: DATE, ...file }));
}
const removeVespers = () => fs.rmSync(path.join(STORE, JUR, 'vespers', `${DATE}.json`), { force: true });

before(async () => {
  fs.mkdirSync(STORE, { recursive: true });
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe',
    env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR },
  });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
});
after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE, { recursive: true, force: true });
});

describe('propers placement (GL-149)', () => {
  it('INV-1: on a real Vespers render, `before` and `after` insert at the neighbours; an unknown anchor is skipped with a reason', async () => {
    removeVespers();
    const r0 = (await service()).blocks;
    const ids0 = r0.map(b => b.id);
    const firstApost = r0.findIndex(b => b.section === 'Aposticha');
    const lastProk = r0.findLastIndex(b => b.section === 'Evening Prokeimenon');
    assert.ok(firstApost > 0 && lastProk > 0 && lastProk + 1 < firstApost, 'the base render has both anchors, apart');
    for (const s of [BEFORE_S, AFTER_S, ORPHAN_S]) assert.ok(!r0.some(b => b.section === s));

    writeVespers({
      placement: [
        { section: BEFORE_S, before: 'Aposticha' },
        { section: AFTER_S, after: 'Evening Prokeimenon' },
        { section: ORPHAN_S, before: 'No Such Section' },
      ],
      sections: {
        [BEFORE_S]: [entry('j-pl-b1', 'Synthetic placed hymn before.'), entry('j-pl-b2', 'Synthetic placed hymn before, two.')],
        [AFTER_S]:  [entry('j-pl-a1', 'Synthetic placed hymn after.')],
        [ORPHAN_S]: [entry('j-pl-o1', 'Synthetic orphan hymn.')],
      },
    });
    try {
      const json = await service();
      const bs = json.blocks;
      const ids = bs.map(b => b.id);

      // Every base block is still there, in its order; only the two inserts are new.
      const added = ids.filter(id => !ids0.includes(id));
      assert.deepEqual(added, ['j-pl-a1', 'j-pl-b1', 'j-pl-b2']);
      assert.deepEqual(ids.filter(id => !added.includes(id)), ids0, 'no other block moved');

      // `before`: directly after the block that preceded the first Aposticha
      // block, directly before that Aposticha block.
      const b = ids.indexOf('j-pl-b1');
      assert.equal(ids[b - 1], ids0[firstApost - 1], 'before: preceded by what preceded the Aposticha');
      assert.equal(ids[b + 2], ids0[firstApost], 'before: followed by the first Aposticha block');
      assert.equal(ids[b + 1], 'j-pl-b2', 'before: the file\'s order');
      // `after`: directly after the LAST Evening Prokeimenon block.
      const a = ids.indexOf('j-pl-a1');
      assert.equal(ids[a - 1], ids0[lastProk], 'after: preceded by the last Prokeimenon block');
      assert.equal(ids[a + 1], ids0[lastProk + 1], 'after: followed by what followed the Prokeimenon');

      // Source tags as any swapped-in section.
      for (const id of added) {
        const blk = bs.find(x => x.id === id);
        assert.equal(blk.source, `${JUR}-propers`);
        assert.equal(blk.attribution, JUR);
      }
      assert.ok(!bs.some(x => x.section === ORPHAN_S || /^__placed:/.test(x.id)), 'no orphan, no placeholder left');

      const rep = json.jurisdictionPropers;
      assert.deepEqual(rep.inserted, [
        { section: BEFORE_S, before: 'Aposticha', blocks: 2 },
        { section: AFTER_S, after: 'Evening Prokeimenon', blocks: 1 },
      ]);
      assert.deepEqual(rep.skipped, [ORPHAN_S]);
      assert.deepEqual(rep.notPlaced, [{ section: ORPHAN_S, before: 'No Such Section',
        why: "the render has no 'No Such Section'" }]);

      // The file is the jurisdiction's: the OCA render is untouched.
      const base = (await service('')).blocks;
      assert.ok(!base.some(x => added.includes(x.id)));
    } finally { removeVespers(); }
  });

  it('INV-2: unit: before the FIRST block, after the LAST; chained; the anchor missing skips, never throws', () => {
    const base = [
      { id: 'x1', section: 'X' }, { id: 'y1', section: 'Y' }, { id: 'y2', section: 'Y' },
      { id: 'z1', section: 'Z' }, { id: 'y3', section: 'Y' }, { id: 'w1', section: 'W' },
    ];
    const file = {
      _source: SRC, jurisdiction: JUR,
      placement: [{ section: 'B', before: 'Y' }, { section: 'A', after: 'Y' },
                  { section: 'C', after: 'A' }, { section: 'O', after: 'Nowhere' }],
      sections: { B: [entry('b', 'b')], A: [entry('a', 'a')], C: [entry('c', 'c')], O: [entry('o', 'o')] },
    };
    const { blocks, report } = applyJurisdictionPropers(base, file, { strict: true });
    assert.deepEqual(blocks.map(b => b.id), ['x1', 'b', 'y1', 'y2', 'z1', 'y3', 'a', 'c', 'w1']);
    assert.equal(blocks.find(b => b.id === 'c').section, 'C');
    assert.deepEqual(report.replaced, []);
    assert.deepEqual(report.skipped, ['O']);
    assert.deepEqual(report.notPlaced, [{ section: 'O', after: 'Nowhere', why: "the render has no 'Nowhere'" }]);
    assert.deepEqual(report.inserted.map(i => i.section), ['B', 'A', 'C']);
    assert.equal(base.length, 6, 'input not mutated');

    // A file with no placement reports no placement keys (the report shape the
    // Liturgy and Vespers routes return is unchanged).
    const plain = applyJurisdictionPropers(base, { jurisdiction: JUR, sections: { Y: [{ keepPrefix: 'y' }] } });
    assert.deepEqual(Object.keys(plain.report).sort(), ['missingKeeps', 'replaced', 'skipped', 'source']);
    // …and a section with no placement the render lacks is skipped bare, as before.
    const bare = applyJurisdictionPropers(base, { jurisdiction: JUR, sections: { Q: [entry('q', 'q')] } });
    assert.deepEqual(bare.report.skipped, ['Q']);
    assert.equal(bare.report.notPlaced, undefined);
    assert.deepEqual(bare.blocks.map(b => b.id), base.map(b => b.id));
  });

  it('INV-3: the render HAS the section: placement is ignored and the section is replaced in place', () => {
    const base = [{ id: 'x1', section: 'X' }, { id: 'y1', section: 'Y' }, { id: 'w1', section: 'W' }];
    const file = { jurisdiction: JUR, placement: { section: 'Y', after: 'W' },
                   sections: { Y: [entry('ny', 'new y'), { keep: 'y1' }] } };
    const { blocks, report } = applyJurisdictionPropers(base, file, { strict: true });
    assert.deepEqual(blocks.map(b => b.id), ['x1', 'ny', 'y1', 'w1']);
    assert.deepEqual(report.replaced, [{ section: 'Y', before: 1, after: 2 }]);
    assert.equal(report.inserted, undefined);
  });

  it('INV-4: an inserted section has nothing to keep: a keep is a missing keep (strict throws); optional is not', () => {
    const base = [{ id: 'x1', section: 'X' }];
    const file = (e) => ({ jurisdiction: JUR, date: '1999-01-01', placement: { section: 'N', after: 'X' },
                           sections: { N: [entry('n', 'n'), e] } });
    assert.throws(() => applyJurisdictionPropers(base, file({ keep: 'x1' }), { strict: true }), /keep names no base block: x1/);
    const opt = applyJurisdictionPropers(base, file({ keep: 'x1', optional: true }), { strict: true });
    assert.deepEqual(opt.blocks.map(b => b.id), ['x1', 'n']);
    // An empty list placed inserts nothing and is not an error.
    const empty = applyJurisdictionPropers(base, { jurisdiction: JUR, placement: { section: 'N', after: 'X' },
                                                   sections: { N: [] } }, { strict: true });
    assert.deepEqual(empty.blocks.map(b => b.id), ['x1']);
    assert.deepEqual(empty.report.inserted, [{ section: 'N', after: 'X', blocks: 0 }]);
  });

  it('INV-5: placementsOf reads one object or a list; an entry with no section or no side is ignored', () => {
    assert.deepEqual([...placementsOf({ placement: { section: 'A', before: 'X', placed: false, why: 'w' } })],
      [['A', { where: 'before', anchor: 'X' }]]);
    assert.deepEqual([...placementsOf({ placement: [{ section: 'A', after: 'X' }, { before: 'Y' }, { section: 'B' }, null] })],
      [['A', { where: 'after', anchor: 'X' }]]);
    assert.equal(placementsOf({}).size, 0);
    assert.equal(placementsOf(null).size, 0);
  });

  it('INV-6: the Litia rides the shared mechanism: the file\'s placement is honoured; the default stays the Aposticha', () => {
    const base = [
      { id: 'prok', section: 'Evening Prokeimenon' },
      { id: 'el-bow-amen', section: 'Litany of Completion' },
      { id: 'apost-1', section: 'Aposticha' },
    ];
    const on = { vespers: { litiaArtoklasia: true } };
    const sections = { [LITIA_SECTION]: [entry('j-lit-1', 'synthetic litia')] };

    const dflt = applyLitiaPropers(base, { jurisdiction: JUR, sections }, on, { strict: true });
    assert.deepEqual(dflt.blocks.map(b => b.id), ['prok', 'el-bow-amen', 'j-lit-1', 'apost-1']);
    assert.equal(dflt.report.before, 'Aposticha');

    const aft = applyLitiaPropers(base, { jurisdiction: JUR, sections,
      placement: { section: LITIA_SECTION, after: 'Evening Prokeimenon' } }, on, { strict: true });
    assert.deepEqual(aft.blocks.map(b => b.id), ['prok', 'j-lit-1', 'el-bow-amen', 'apost-1']);
    assert.equal(aft.report.mode, 'inserted');
    assert.equal(aft.report.afterSection, 'Evening Prokeimenon');
    assert.equal(aft.report.after, 1, 'the report\'s `after` is still the block count');

    // A placement naming ANOTHER section does not steer the Litia.
    const other = applyLitiaPropers(base, { jurisdiction: JUR, sections,
      placement: { section: 'Something Else', after: 'Evening Prokeimenon' } }, on, { strict: true });
    assert.deepEqual(other.blocks.map(b => b.id), dflt.blocks.map(b => b.id));

    const missing = applyLitiaPropers(base, { jurisdiction: JUR, sections,
      placement: { section: LITIA_SECTION, before: 'Nowhere' } }, on, { strict: true });
    assert.equal(missing.blocks, base, 'skipped: the same array');
    assert.equal(missing.report.why, "the render has no 'Nowhere'");
  });
});
