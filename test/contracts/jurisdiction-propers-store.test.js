'use strict';

/**
 * Contract: the private jurisdiction-propers store, end to end (GL-057).
 *
 * The deployed server reads a jurisdiction's own Liturgy variables from
 * JURISDICTION_PROPERS_DIR (a Railway volume, GL-056), and only for a
 * jurisdiction JURISDICTION_PUBLIC lists. Here: a temp dir with ONE synthetic
 * file among the next 4 Sundays, and JURISDICTION_PUBLIC=antiochian.
 *   - the file's date: its Troparia replace the OCA Troparia IN PLACE, with no
 *     ?preview= (the token is gone);
 *   - another Sunday: the render is the file-less one, and the response says
 *     the jurisdiction had no file (not silent). The three antiphon sections
 *     are left out of both comparisons: they follow the jurisdiction's rubric
 *     antiphons.sundayRefrainsOnly with or without a file (GL-062);
 *   - /healthz: 1 of the next 4 Sundays has a file, and which are missing.
 * The closed side (JURISDICTION_PUBLIC unset) is church-list.test.js INV-19e;
 * the loader's every branch is jurisdiction-propers.test.js.
 *
 * Synthetic text only: the real files are licensed (projects/antiochian-liturgy).
 *
 * FALSIFIED (2026-12-18): with the isPublic() gate inverted, INV-1 fails;
 * with the no-file report removed from api-liturgy.js, INV-2 fails; with the
 * healthz hook removed, INV-3 fails.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { nextSundays } = require('../../server-lib/overlays/jurisdiction-propers');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3181); // distinct: see sibling contract tests for the port ledger
const BASE = `http://localhost:${PORT}`;

// A git-ignored local-sources/ file outranks the store, so use only Sundays
// that have none in this checkout.
const hasLocal = d => fs.existsSync(path.join(ROOT, 'local-sources', 'antiochian', 'liturgy', `${d}.json`));
const SUNDAYS = nextSundays(4);
const [WITH_FILE, WITHOUT_FILE] = SUNDAYS.filter(d => !hasLocal(d));
const SENTINEL = 'store contract: synthetic troparion';

const STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'propers-store-'));
fs.mkdirSync(path.join(STORE_DIR, 'antiochian', 'liturgy'), { recursive: true });
fs.writeFileSync(path.join(STORE_DIR, 'antiochian', 'liturgy', `${WITH_FILE}.json`), JSON.stringify({
  _source: 'synthetic', date: WITH_FILE, jurisdiction: 'antiochian', service: 'liturgy',
  sections: { Troparia: [{ id: 'st-trop', type: 'hymn', speaker: 'choir', text: SENTINEL }] },
}));

let serverProcess;

async function getJson(p) {
  const r = await fetch(BASE + p);
  assert.equal(r.status, 200, `${p} → ${r.status}`);
  return r.json();
}
// The antiphons follow the jurisdiction's own rubric with or without a file
// (antiphons.sundayRefrainsOnly: refrains, the resurrectional troparion, no
// Beatitudes; asserted in antiochian-liturgy-structure.test.js, GL-062), so the
// block-for-block comparisons with the OCA leave those three sections out.
const ANTIPHONS = new Set(['First Antiphon', 'Second Antiphon', 'Third Antiphon']);
const outsideAntiphons = (blocks) => blocks.filter(b => !ANTIPHONS.has(b.section));

const liturgy = (date, translation) =>
  getJson(`/api/liturgy?date=${date}&translation=${encodeURIComponent(translation)}`);

before(async () => {
  assert.ok(WITH_FILE && WITHOUT_FILE, 'fewer than two of the next 4 Sundays lack a local-sources file');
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
    try { if ((await fetch(`${BASE}/healthz`)).ok) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`server did not start on :${PORT}`);
});

after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE_DIR, { recursive: true, force: true });
});

// The Antiochian render leaves out the OCA "Dismissal Troparia" repeat with
// or without a file (rubric liturgy.omitDismissalTroparia, GL-150). It is on
// feast and Pentecostarion Sundays only, so whether these rolling dates have
// it depends on the week: compare against the OCA render without it.
const withoutDismissalRepeat = blocks => blocks.filter(b => b.section !== 'Dismissal Troparia');

// The antiochian overlay names Metropolitan SABA at the Great Entrance, a
// block the OCA render does not have (GL-066, antiochian-hierarch-
// commemoration.test.js): the OCA order plus that one block, before
// "All of you Orthodox Christians".
function withGreatEntranceHierarch(ids) {
  const out = [...ids];
  const at = out.indexOf('ge-comm');
  assert.ok(at > 0, 'the OCA render has no Great Entrance common commemoration');
  out.splice(at, 0, 'ge-hierarch');
  return out;
}

describe('Jurisdiction propers: the private store', () => {

  it('INV-1: a listed jurisdiction gets its store file with no ?preview, Troparia replaced in place', async () => {
    const [ocaR, antR] = await Promise.all([liturgy(WITH_FILE, 'oca'), liturgy(WITH_FILE, 'antiochian')]);
    const oca = { blocks: outsideAntiphons(withoutDismissalRepeat(ocaR.blocks)) }, ant = { ...antR, blocks: outsideAntiphons(antR.blocks) };
    const ocaIds = oca.blocks.map(b => b.id);
    const first = oca.blocks.findIndex(b => b.section === 'Troparia');
    assert.ok(first > 0, `${WITH_FILE}: the OCA render has no Troparia`);
    const expected = withGreatEntranceHierarch(ocaIds.filter((id, i) => oca.blocks[i].section !== 'Troparia'));
    expected.splice(first, 0, 'st-trop');
    assert.deepEqual(ant.blocks.map(b => b.id), expected,
      'the store file did not replace the Troparia, and only them, where the OCA Troparia sat');
    assert.ok(antR.blocks.some(b => b.section === 'Third Antiphon'), 'the Antiochian render lost its Third Antiphon');
    const trop = ant.blocks[first];
    assert.equal(trop.text, SENTINEL);
    assert.equal(trop.section, 'Troparia');
    assert.equal(trop.source, 'antiochian-propers');
    assert.equal(ant.jurisdictionPropers.status, 'store');
    assert.equal(ant.jurisdictionPropers.applied, true);
    assert.deepEqual(ant.jurisdictionPropers.replaced, [
      { section: 'Troparia', before: oca.blocks.filter(b => b.section === 'Troparia').length, after: 1 }]);
  });

  it('INV-2: a Sunday with no file renders unchanged, and the response says there was no file', async () => {
    const [oca, ant] = await Promise.all([liturgy(WITHOUT_FILE, 'oca'), liturgy(WITHOUT_FILE, 'antiochian')]);
    assert.deepEqual(outsideAntiphons(ant.blocks).map(b => b.id), withGreatEntranceHierarch(outsideAntiphons(withoutDismissalRepeat(oca.blocks)).map(b => b.id)),
      `${WITHOUT_FILE}: with no file the Antiochian render must keep the OCA block order`);
    assert.ok(!ant.blocks.some(b => b.source === 'antiochian-propers' || b.text === SENTINEL));
    const { corpus, ...unapplied } = ant.jurisdictionPropers;
    assert.deepEqual(unapplied, { jurisdiction: 'antiochian', status: 'no-file', applied: false });
    // No scorecard in the store: the corpus does not serve, and says why and
    // which sections have no Antiochian text (GL-131).
    assert.equal(corpus.gate.pass, false);
    assert.equal(corpus.gate.why, 'no-scorecard');
    assert.ok(corpus.missing.length > 0 && corpus.missing.every(m => typeof m.section === 'string' && m.slots > 0));
    assert.equal(oca.jurisdictionPropers, undefined, 'an OCA render carries no jurisdiction report');
  });

  it('INV-3: /healthz says how many of the next 4 Sundays have a file', async () => {
    const h = await getJson('/healthz');
    assert.equal(h.ok, true);
    const { sources, unchecked, ...ant } = h.jurisdictionPropers.jurisdictions.antiochian;
    assert.deepEqual({ ...h.jurisdictionPropers, jurisdictions: { antiochian: ant } }, {
      store: 'mounted',
      jurisdictions: { antiochian: { nextSundays: 4, withFile: 1, missing: SUNDAYS.filter(d => d !== WITH_FILE) } },
    });
    // By source (GL-131): no scorecard, so nothing is served from the corpus.
    assert.deepEqual(sources, { guide: 1, corpus: 0, none: 3 });
    assert.ok(unchecked.every(d => SUNDAYS.includes(d) && d !== WITH_FILE));
    assert.ok(!JSON.stringify(h).includes(STORE_DIR), '/healthz must not reveal the store path');
  });
});
