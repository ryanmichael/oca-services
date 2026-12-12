'use strict';

/**
 * Feature contract: each checkout gets its own block of test ports.
 *
 * Worktrees each have their own oca.db, so between two checkouts the only
 * shared thing left is ports. A sibling worktree's suite broke a production
 * push on 2026-11-29 by binding the same port. test/_shared/port-offset.js
 * adds a per-checkout offset to every base port: 0 in the main checkout,
 * 200 × slot (slot 1..8, from the worktree path) in a linked worktree.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PO = require('../_shared/port-offset.js');

function tmpCheckout(kind) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `oca-port-offset-${kind}-`));
  if (kind === 'main') fs.mkdirSync(path.join(dir, '.git'));
  if (kind === 'worktree') fs.writeFileSync(path.join(dir, '.git'), 'gitdir: /nowhere\n');
  return dir;
}

describe('Feature contract: per-checkout port offset', () => {

  it('INV-1: the main checkout (and a CI clone) keeps offset 0', () => {
    // FALSIFIED BY: offsetting every checkout — the main checkout's ports and
    // CI's :3000 server would move under everyone's feet.
    const r = PO.resolveOffset({}, tmpCheckout('main'));
    assert.equal(r.offset, 0);
    assert.equal(PO.resolveOffset({}, tmpCheckout('bare')).offset, 0, 'no .git at all = main');
  });

  it('INV-2: a linked worktree lands in its own block, clear of the base range', () => {
    // FALSIFIED BY: returning 0 for a worktree (the 2026-11-29 collision), or
    // a spacing under 200 (two slots' blocks overlap: bases span 3000-3199).
    const offsets = new Set();
    for (let i = 0; i < 40; i++) {
      const { offset } = PO.resolveOffset({}, tmpCheckout('worktree'));
      assert.ok(offset >= PO.SLOT_SPACING, `worktree offset ${offset} must be >= ${PO.SLOT_SPACING}`);
      assert.equal(offset % PO.SLOT_SPACING, 0);
      assert.ok(offset <= PO.SLOT_SPACING * PO.SLOT_COUNT);
      assert.ok(3199 + offset < 5000, 'must stay below macOS AirPlay on :5000');
      offsets.add(offset);
    }
    assert.ok(PO.SLOT_SPACING >= 200, 'base ports span 3000-3199; blocks must not overlap');
    assert.ok(offsets.size >= 4, `40 random worktree paths used only ${offsets.size} slots; the hash is not spreading`);
  });

  it('INV-3: the slot is stable for a path', () => {
    // Two processes of the same run must agree, or a test and its server
    // would disagree on the port.
    const dir = tmpCheckout('worktree');
    assert.equal(PO.resolveOffset({}, dir).offset, PO.resolveOffset({}, dir).offset);
  });

  it('INV-4: OCA_PORT_OFFSET overrides, and nonsense is refused', () => {
    // FALSIFIED BY: ignoring the env var — then a slot collision between two
    // worktrees has no escape hatch.
    assert.equal(PO.resolveOffset({ OCA_PORT_OFFSET: '0' }, tmpCheckout('worktree')).offset, 0);
    assert.equal(PO.resolveOffset({ OCA_PORT_OFFSET: '1400' }, tmpCheckout('main')).offset, 1400);
    assert.throws(() => PO.resolveOffset({ OCA_PORT_OFFSET: 'abc' }), /non-negative integer/);
    assert.throws(() => PO.resolveOffset({ OCA_PORT_OFFSET: '-200' }), /non-negative integer/);
  });

  it('INV-5: offsetPort and devBaseUrl apply THIS checkout\'s offset', () => {
    assert.equal(PO.offsetPort(3177), 3177 + PO.OFFSET);
    assert.equal(PO.devBaseUrl({}), `http://localhost:${3000 + PO.OFFSET}`);
    assert.equal(PO.devBaseUrl({ OCA_BASE_URL: 'http://x:1' }), 'http://x:1');
    assert.throws(() => PO.offsetPort('3177'));
  });

  it('INV-6: e2e, smoke and every dev-server caller go through the offset', () => {
    // Guards the wiring, not the arithmetic. FALSIFIED BY: reverting any of
    // these to a literal port.
    const ROOT = path.join(__dirname, '..', '..');
    const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.match(read('playwright.config.js'), /offsetPort\(E2E_BASE_PORT\)/);
    assert.match(read('playwright.config.js'), /reuseExistingServer:\s*false/);
    assert.match(read('.githooks/pre-push'), /node test\/_shared\/port-offset\.js/);
    const literal = [];
    for (const dir of ['scripts', 'audit']) {
      for (const f of fs.readdirSync(path.join(ROOT, dir))) {
        if (!f.endsWith('.js')) continue;
        read(`${dir}/${f}`).split('\n').forEach((line, i) => {
          if (/^\s*(\/\/|\*)/.test(line)) return;           // comments / docs
          if (/localhost:3000/.test(line)) literal.push(`${dir}/${f}:${i + 1}`);
        });
      }
    }
    assert.deepEqual(literal, [], 'use devBaseUrl() from test/_shared/port-offset.js');
    assert.doesNotMatch(read('package.json'), /localhost:3000/);
  });
});
