'use strict';

// Contract: the LIGHT review tier (scripts/lib/review-tier.js, Option E of
// the 12-21 velocity review) is granted only to work that cannot reach anyone
// yet, and every gate that guards that claim can take it away on its own.
//
// INV-1  a clean Antiochian ticket with passing, falsified tests, no render
//        change, no red flag and no shared surface is light.
// INV-2  each gate ALONE makes it full (one case per gate).
// INV-3  Antiochian live (church list ready/partial, or GL-070 done) makes
//        every ticket full; an unreadable church list counts as live.
// INV-4  the real repo today: Antiochian is not live (if this fails because
//        the church was turned on, the light tier has ended by design: drop
//        INV-4 and keep INV-3).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { reviewTier, antiochianLive } = require('../../scripts/lib/review-tier');

const LIGHT = () => ({
  labels: ['antiochian', 'antiochian-p5', 'agent-ok'],
  merge: 'clean', redFlags: [], migrations: [], baselineGrowth: { exit: 0 },
  testResults: [{ file: 'test/contracts/x.test.js', pass: true }],
  falsification: "ok: every test fails with GL-999's change removed",
  files: ['server-lib/overlays/jurisdiction-propers.js', 'test/contracts/x.test.js', 'fixed-texts/translations/antiochian/manifest.json'],
});
const CTX = () => ({ live: null, renderChanges: 0, orphanChanges: 0, newCheckFailures: 0 });

test('INV-1: clean, dark Antiochian work is light', () => {
  const r = reviewTier(LIGHT(), CTX());
  assert.deepEqual(r, { tier: 'light', why: [] });
});

const GATES = [
  ['not Antiochian', t => { t.labels = ['infra', 'agent-ok']; }, null],
  ['merge conflict', t => { t.merge = 'CONFLICT'; }, null],
  ['red flag', t => { t.redFlags = ['package.json (package*.json)']; }, null],
  ['migration', t => { t.migrations = ['storage/migrations/2026-12-21-x.sql']; }, null],
  ['baseline growth', t => { t.baselineGrowth = { exit: 1 }; }, null],
  ['tests not run', t => { delete t.testResults; }, null],
  ['no tests', t => { t.testResults = []; }, null],
  ['failing test', t => { t.testResults = [{ file: 'a', pass: false }]; }, null],
  ['weak falsification', t => { t.falsification = 'WEAK: with GL-999 removed these still PASS: a'; }, null],
  ['nothing falsified', t => { t.falsification = 'no test files changed: nothing to falsify'; }, null],
  ['render change', null, c => { c.renderChanges = 1; }],
  ['unexplained render change', null, c => { c.orphanChanges = 2; }],
  ['new repo-wide failure', null, c => { c.newCheckFailures = 1; }],
  ['UI', t => { t.files.push('public/scripts/app.js'); }, null],
  ['day list', t => { t.files.push('server-lib/search/service-catalog.js'); }, null],
  ['base fixed text', t => { t.files.push('fixed-texts/liturgy-fixed.json'); }, null],
  ['Tyler overlay', t => { t.files.push('fixed-texts/translations/st-john-damascus-tyler/liturgy-fixed.json'); }, null],
  ['variable source', t => { t.files.push('variable-sources/octoechos.json'); }, null],
  ['database', t => { t.files.push('storage/oca.db'); }, null],
  ['live', null, c => { c.live = 'GL-070 (turn-on) is done'; }],
];
for (const [name, mt, mc] of GATES) {
  test(`INV-2: ${name} alone makes it full`, () => {
    const t = LIGHT(); const c = CTX();
    if (mt) mt(t); if (mc) mc(c);
    const r = reviewTier(t, c);
    assert.equal(r.tier, 'full', name);
    assert.equal(r.why.length, 1, `exactly one reason: ${r.why.join(' | ')}`);
  });
}

function fakeRoot({ readiness, gl070 }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'review-tier-'));
  fs.mkdirSync(path.join(root, 'server-lib/overlays'), { recursive: true });
  fs.mkdirSync(path.join(root, '.dg/issues'), { recursive: true });
  const entry = readiness === undefined ? "{ id: 'antiochian' }" : `{ id: 'antiochian', readiness: '${readiness}' }`;
  fs.writeFileSync(path.join(root, 'server-lib/overlays/churches.js'),
    readiness === 'throw' ? "throw new Error('broken');" : `module.exports = { getChurches: () => [{ id: 'oca', readiness: 'ready' }, ${entry}] };`);
  if (gl070) fs.writeFileSync(path.join(root, '.dg/issues/GL-070.md'), `---\nid: GL-070\nstatus: ${gl070}\n---\n`);
  return root;
}

test('INV-3: live detection', () => {
  assert.equal(antiochianLive(fakeRoot({ gl070: 'backlog' })), null, 'coming + GL-070 open = not live');
  assert.match(antiochianLive(fakeRoot({ readiness: 'ready' })), /ready/);
  assert.match(antiochianLive(fakeRoot({ readiness: 'partial' })), /partial/);
  assert.match(antiochianLive(fakeRoot({ gl070: 'done' })), /GL-070/);
  assert.match(antiochianLive(fakeRoot({ readiness: 'throw' })), /treated as live/);
});

test('INV-4: Antiochian is not live in this repo today', () => {
  assert.equal(antiochianLive(path.resolve(__dirname, '../..')), null);
});
