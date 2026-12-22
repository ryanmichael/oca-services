'use strict';

/**
 * Contract: an Antiochian Liturgy has no "Dismissal Troparia" repeat (GL-150).
 *
 * The OCA ending repeats the feast's troparion and kontakion (a great feast)
 * or the Liturgy's troparia and kontakia (a Pentecostarion Sunday) after the
 * Closing Doxology, before the priest's dismissal
 * (assemblers/liturgy-parts/dismissal.js `_litDismissalTroparia`). The
 * Archdiocese's Guide prints no such repeat, and a propers file never names
 * the section, so before GL-150 an Antiochian render kept the OCA text there
 * even with a file, and the propers check did not report it. The rubric
 * `liturgy.omitDismissalTroparia` (on in the antiochian rubrics/liturgy.json) leaves it
 * out, with or without a file.
 *
 * Synthetic Guide files (test/fixtures/antiochian/read-files.js) → converter →
 * a temp store → /api/liturgy, on:
 *   2027-08-15  Dormition on a Sunday, WITH a file (greatFeast shape)
 *   2027-08-06  Transfiguration (a Lord's feast), NO file
 *   2027-05-16  a Pentecostarion Sunday, WITH a file (paschal shape)
 *
 *   INV-1  the OCA render of each date has the repeat, and it sits right
 *          after the Closing Doxology (control: the dates exercise the code).
 *   INV-2  the antiochian render has no block of that section, the block
 *          right after the Closing Doxology's last block is the Dismissal's
 *          first block, and none of the OCA repeat's hymns is anywhere
 *          between them (by position and text, not by section label alone).
 *   INV-3  scripts/antiochian-check.js `checkRendered` reports the OCA
 *          render's repeat as still-OCA text, and reports nothing for it on
 *          the antiochian render.
 *
 * FALSIFIED (2026-12-21, again 2026-12-22 after the GL-147 move): with
 * fixed-texts/translations/antiochian/rubrics/liturgy.json deleted (the
 * knob was in manifest.json before GL-147), INV-2 fails on all three
 * dates and INV-3's antiochian half fails; with 'Dismissal Troparia' dropped
 * from SOMETIMES_SECTIONS in the check, INV-3's OCA half fails.
 *
 * Synthetic text only: the real files are licensed
 * (projects/antiochian-liturgy/CLAUDE.md).
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3070); // distinct: checked by port-ledger.test.js
const BASE = `http://localhost:${PORT}`;

const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert.js'));
const { checkRendered } = require(path.join(ROOT, 'scripts', 'antiochian-check.js'));
const F = require('../fixtures/antiochian/read-files.js');

const FEAST_WITH_FILE = '2027-08-15';
const FEAST_NO_FILE   = '2027-08-06';
const PENTECOSTARION  = '2027-05-16';
const DATES = [FEAST_WITH_FILE, FEAST_NO_FILE, PENTECOSTARION];

// A git-ignored local-sources/ file outranks the store.
const hasLocal = d => fs.existsSync(path.join(ROOT, 'local-sources', 'antiochian', 'liturgy', `${d}.json`));

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dismissal-troparia-'));
const FILES = {
  [FEAST_WITH_FILE]: toPropers(F.greatFeast(), 'Aug 15 READ.rtf', { year: 2027 }),
  [PENTECOSTARION]:  toPropers(F.paschal(), '9-Paschal-READ.rtf', { date: PENTECOSTARION }),
};
fs.mkdirSync(path.join(STORE_DIR, 'antiochian', 'liturgy'), { recursive: true });
for (const [d, f] of Object.entries(FILES)) {
  fs.writeFileSync(path.join(STORE_DIR, 'antiochian', 'liturgy', `${d}.json`), JSON.stringify(f));
}

let serverProcess;
const renders = {};   // `${date}|${translation}` -> response JSON

async function getJson(p) {
  const r = await fetch(BASE + p);
  assert.equal(r.status, 200, `${p} → ${r.status}`);
  return r.json();
}

/** The blocks between the Closing Doxology's last block and the Dismissal's
 *  first, found by position: `cd-` ids end the doxology. */
function ending(blocks) {
  let last = -1;
  blocks.forEach((b, i) => { if (/^cd-/.test(b.id)) last = i; });
  assert.ok(last >= 0, 'no Closing Doxology block');
  const firstDismissal = blocks.findIndex(b => b.section === 'Dismissal');
  assert.ok(firstDismissal > last, 'the Dismissal does not follow the Closing Doxology');
  return { last, firstDismissal, between: blocks.slice(last + 1, firstDismissal) };
}

before(async () => {
  for (const d of DATES) assert.ok(!hasLocal(d), `local-sources/antiochian/liturgy/${d}.json outranks the test store`);
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), LOG_LEVEL: 'silent',
           JURISDICTION_PROPERS_DIR: STORE_DIR, JURISDICTION_PUBLIC: 'antiochian' },
    stdio: 'pipe',
  });
  serverProcess.stdout.resume();
  serverProcess.stderr.resume();
  const deadline = Date.now() + 30000;
  let up = false;
  while (Date.now() < deadline && !up) {
    try { up = (await fetch(`${BASE}/healthz`)).ok; } catch (_) {}
    if (!up) await new Promise(r => setTimeout(r, 300));
  }
  if (!up) throw new Error(`server did not start on :${PORT}`);
  for (const d of DATES) {
    for (const t of ['oca', 'antiochian']) {
      renders[`${d}|${t}`] = await getJson(`/api/liturgy?date=${d}&translation=${t}`);
    }
  }
});

after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE_DIR, { recursive: true, force: true });
});

describe('Antiochian Liturgy: no Dismissal Troparia repeat (GL-150)', () => {
  it('the files applied where there is one, and not where there is none', () => {
    assert.equal(renders[`${FEAST_WITH_FILE}|antiochian`].jurisdictionPropers?.status, 'store');
    assert.equal(renders[`${PENTECOSTARION}|antiochian`].jurisdictionPropers?.status, 'store');
    assert.equal(renders[`${FEAST_NO_FILE}|antiochian`].jurisdictionPropers?.status, 'no-file');
  });

  for (const d of DATES) {
    it(`INV-1 ${d}: the OCA render repeats the troparia right after the Closing Doxology`, () => {
      const blocks = renders[`${d}|oca`].blocks;
      const { between } = ending(blocks);
      assert.ok(between.some(b => b.type === 'hymn'), 'no hymn between the Closing Doxology and the Dismissal');
      assert.ok(between.every(b => b.section === 'Dismissal Troparia'),
        `not the repeat: ${between.map(b => b.id).join(', ')}`);
    });

    it(`INV-2 ${d}: the antiochian render goes from the Closing Doxology straight to the Dismissal`, () => {
      const blocks = renders[`${d}|antiochian`].blocks;
      assert.deepEqual(blocks.filter(b => b.section === 'Dismissal Troparia').map(b => b.id), []);
      const { last, firstDismissal, between } = ending(blocks);
      assert.equal(firstDismissal, last + 1,
        `blocks between the Closing Doxology and the Dismissal: ${between.map(b => b.id).join(', ')}`);
      // None of the OCA repeat's hymns is sung after the Closing Doxology.
      const ocaRepeat = ending(renders[`${d}|oca`].blocks).between
        .filter(b => b.type === 'hymn').map(b => b.text);
      const tail = blocks.slice(last + 1).map(b => b.text);
      for (const text of ocaRepeat) assert.ok(!tail.includes(text), `an OCA repeat hymn is still sung at the end`);
    });
  }

  it('INV-3: checkRendered reports a leftover OCA repeat, and nothing on the antiochian render', () => {
    for (const d of [FEAST_WITH_FILE, PENTECOSTARION]) {
      const file = FILES[d];
      const oca = checkRendered({ jurisdiction: 'antiochian', file, blocks: renders[`${d}|oca`].blocks, report: {} });
      assert.ok(oca.stillOca.includes('Dismissal Troparia'), `${d}: the OCA repeat is not reported`);
      const ant = checkRendered({ jurisdiction: 'antiochian', file, blocks: renders[`${d}|antiochian`].blocks, report: {} });
      assert.ok(!ant.stillOca.includes('Dismissal Troparia') && !ant.partlyOca.includes('Dismissal Troparia'),
        `${d}: the antiochian render still has the repeat`);
    }
  });
});
