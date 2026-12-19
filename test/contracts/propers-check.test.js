'use strict';

/**
 * Contract: the jurisdiction-propers check for the next 4 Sundays (GL-069).
 *
 * A server with a synthetic store (JURISDICTION_PROPERS_DIR) answers
 * /healthz/propers, rendering each Sunday's Liturgy and applying that date's
 * file, and scripts/antiochian-check.js --upcoming prints it. By NAME only:
 *   INV-1  a Sunday with no file is reported missing.
 *   INV-2  a section the render does not have is reported NOT APPLIED; a kept
 *          block that is gone is reported as a section not applied in full.
 *   INV-3  still-OCA sections are MEASURED on the render: the swapped
 *          sections are not listed, the untouched variable ones are.
 *   INV-4  a jurisdiction not yet public is checked too (applied only to be
 *          measured): its file's section is not still-OCA, while the site
 *          itself still serves the OCA render.
 *   INV-5  an unreadable file is a problem, not a missing file.
 *   INV-6  no text from a file and no store path is in the JSON or the CLI
 *          output; the CLI exits 1 on these findings.
 *
 * Two jurisdictions in one store: antiochian is listed in JURISDICTION_PUBLIC
 * (the route applies the file and the check reads its report), rocor is not
 * (the check applies the file itself). Synthetic text only: the real files
 * are licensed (projects/antiochian-liturgy/CLAUDE.md).
 *
 * FALSIFIED (2026-12-19): with report.skipped ignored in checkRendered, INV-2
 * fails; with stillOca read off the file instead of the render (every
 * variable section listed), INV-3 and INV-4 fail; with the not-public branch
 * skipping the apply, INV-4 fails; with no-file rows counted as files, INV-1
 * fails.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn, spawnSync } = require('node:child_process');
const { nextSundays } = require('../../server-lib/overlays/jurisdiction-propers');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3190); // distinct: checked by port-ledger.test.js
const BASE = `http://localhost:${PORT}`;

// A git-ignored local-sources/ file outranks the store, so the antiochian
// cases use only Sundays that have none in this checkout.
const hasLocal = (jur, d) => fs.existsSync(path.join(ROOT, 'local-sources', jur, 'liturgy', `${d}.json`));
const SUNDAYS = nextSundays(4);
const [BAD, MISSING] = SUNDAYS.filter(d => !hasLocal('antiochian', d));
const [R_OK, R_BROKEN] = SUNDAYS.filter(d => !hasLocal('rocor', d));
const SENTINEL = 'propers check contract: synthetic words';

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'propers-check-'));
function put(jur, date, body) {
  fs.mkdirSync(path.join(STORE_DIR, jur, 'liturgy'), { recursive: true });
  fs.writeFileSync(path.join(STORE_DIR, jur, 'liturgy', `${date}.json`),
    typeof body === 'string' ? body : JSON.stringify(body));
}
const file = (jur, date, sections) => ({ _source: 'synthetic', date, jurisdiction: jur, service: 'liturgy', sections });

// BAD: Troparia applies; "Hymn of Entrance" is no section of the render (a
// misnamed heading); Kontakia keeps a block id the render does not have.
put('antiochian', BAD, file('antiochian', BAD, {
  Troparia:          [{ id: 'pc-trop', type: 'hymn', speaker: 'choir', text: `${SENTINEL} 1` }],
  'Hymn of Entrance': [{ id: 'pc-ent', type: 'hymn', speaker: 'choir', text: `${SENTINEL} 2` }],
  Kontakia:          [{ id: 'pc-kont', type: 'hymn', speaker: 'choir', text: `${SENTINEL} 3` },
                      { keep: 'pc-no-such-block' }],
}));
// Every other antiochian Sunday but MISSING gets a clean file.
for (const d of SUNDAYS) {
  if (d !== BAD && d !== MISSING && !hasLocal('antiochian', d)) {
    put('antiochian', d, file('antiochian', d, { Troparia: [{ id: 'pc-trop', type: 'hymn', speaker: 'choir', text: `${SENTINEL} 4` }] }));
  }
}
put('rocor', R_OK, file('rocor', R_OK, { Troparia: [{ id: 'pc-trop', type: 'hymn', speaker: 'choir', text: `${SENTINEL} 5` }] }));
put('rocor', R_BROKEN, `{"_source": "synthetic", "sections": {"Troparia": [{"text": "${SENTINEL} 6"`);
// Not a jurisdiction: GL-058 keeps fixed texts under the same root.
fs.mkdirSync(path.join(STORE_DIR, 'fixed-texts'), { recursive: true });

let serverProcess, result;

async function getJson(p) {
  const r = await fetch(BASE + p);
  assert.equal(r.status, 200, `${p} → ${r.status}`);
  return r.json();
}
const row = (jur, date) => result.jurisdictions[jur].dates.find(r => r.date === date);

before(async () => {
  assert.ok(BAD && MISSING, 'fewer than two of the next 4 Sundays lack a local-sources antiochian file');
  assert.ok(R_OK && R_BROKEN, 'fewer than two of the next 4 Sundays lack a local-sources rocor file');
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), LOG_LEVEL: 'silent',
           JURISDICTION_PROPERS_DIR: STORE_DIR, JURISDICTION_PUBLIC: 'antiochian' },
    stdio: 'pipe',
  });
  serverProcess.stdout.resume();
  serverProcess.stderr.resume();
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try { if ((await fetch(`${BASE}/healthz`)).ok) break; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  result = await getJson('/healthz/propers');
});

after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE_DIR, { recursive: true, force: true });
});

describe('propers check: next 4 Sundays against the store (GL-069)', () => {
  it('checks the store\'s jurisdictions, public or not, and nothing else', () => {
    assert.deepEqual(result.sundays, SUNDAYS);
    assert.deepEqual(Object.keys(result.jurisdictions).sort(), ['antiochian', 'rocor']);
    assert.equal(result.jurisdictions.antiochian.public, true);
    assert.equal(result.jurisdictions.rocor.public, false);
  });

  it('INV-1: a Sunday with no file is reported missing', () => {
    const r = row('antiochian', MISSING);
    assert.equal(r.file, 'no-file');
    assert.equal(r.ok, false);
    assert.equal(r.stillOca, null, 'no file: the whole Liturgy is OCA');
    const expectFiles = SUNDAYS.filter(d => d !== MISSING).length;
    assert.equal(result.jurisdictions.antiochian.withFile, expectFiles);
  });

  it('INV-2: a section the render lacks, and a kept block that is gone, are reported not applied', () => {
    const r = row('antiochian', BAD);
    assert.equal(r.file, 'store');
    assert.equal(r.ok, false);
    assert.deepEqual(r.notApplied, ['Hymn of Entrance']);
    assert.deepEqual(r.partlyApplied, [{ section: 'Kontakia', missingKeeps: ['pc-no-such-block'] }]);
  });

  it('INV-3: still-OCA sections are measured on the render', () => {
    const r = row('antiochian', BAD);
    assert.ok(!r.stillOca.includes('Troparia'), `Troparia was swapped: ${r.stillOca}`);
    assert.ok(!r.stillOca.includes('Kontakia'), `Kontakia was swapped: ${r.stillOca}`);
    for (const s of ['Prokeimenon', 'Epistle Reading', 'Gospel Reading', 'Communion Hymn']) {
      assert.ok(r.stillOca.includes(s), `${s} untouched, so still OCA: ${r.stillOca}`);
    }
    const clean = SUNDAYS.filter(d => d !== BAD && d !== MISSING && !hasLocal('antiochian', d));
    for (const d of clean) {
      const c = row('antiochian', d);
      assert.equal(c.ok, true, `${d}: ${JSON.stringify(c)}`);
      assert.ok(!c.stillOca.includes('Troparia') && c.stillOca.includes('Prokeimenon'));
    }
  });

  it('INV-4: a not-public jurisdiction is measured but still not served', async () => {
    const r = row('rocor', R_OK);
    assert.equal(r.file, 'store');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(!r.stillOca.includes('Troparia'), `the file's Troparia measured as applied: ${r.stillOca}`);
    assert.ok(r.stillOca.includes('Prokeimenon'));
    const served = await getJson(`/api/liturgy?date=${R_OK}&translation=rocor`);
    assert.equal(served.jurisdictionPropers.status, 'not-public');
    assert.ok(!JSON.stringify(served.blocks).includes(SENTINEL), 'a not-public file reached the render');
  });

  it('INV-5: an unreadable file is a problem, not a missing file', () => {
    const r = row('rocor', R_BROKEN);
    assert.equal(r.file, 'unreadable');
    assert.equal(r.ok, false);
    assert.ok(r.errors.length);
  });

  it('INV-6: names only, and the CLI exits 1 on the findings', () => {
    const json = JSON.stringify(result);
    assert.ok(!json.includes(SENTINEL), 'a file text is in /healthz/propers');
    assert.ok(!json.includes(STORE_DIR) && !json.includes(path.basename(STORE_DIR)), 'the store path is in /healthz/propers');
    const cli = spawnSync('node', ['scripts/antiochian-check.js', '--upcoming', '--http', BASE], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(cli.status, 1, cli.stdout + cli.stderr);
    assert.match(cli.stdout, new RegExp(`${MISSING}\\s+MISSING FILE`));
    assert.match(cli.stdout, /NOT APPLIED: Hymn of Entrance/);
    assert.match(cli.stdout, /NOT APPLIED IN FULL: Kontakia/);
    assert.match(cli.stdout, /still OCA text: .*Prokeimenon/);
    assert.ok(!cli.stdout.includes(SENTINEL) && !cli.stdout.includes(path.basename(STORE_DIR)));
  });

  it('/healthz itself does not render: it still answers with counts only', async () => {
    const h = await getJson('/healthz');
    assert.equal(h.ok, true);
    assert.equal(h.jurisdictionPropers.jurisdictions.antiochian.withFile,
      SUNDAYS.filter(d => d !== MISSING && !hasLocal('antiochian', d)).length);
    assert.ok(!('dates' in h.jurisdictionPropers.jurisdictions.antiochian));
  });
});
