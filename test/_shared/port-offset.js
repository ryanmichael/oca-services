'use strict';

/**
 * Per-checkout port offset, so two checkouts can run their suites at once.
 *
 * ── WHY ──────────────────────────────────────────────────────────────────────
 *
 * Every git worktree has its own copy of `storage/oca.db`, so between
 * worktrees the only thing two sessions still share is PORTS: 90 contract
 * tests each pin `const PORT = NNNN`, e2e boots on one fixed port, and the
 * audit scripts all talk to :3000. A sibling worktree's suite broke a
 * production push on 2026-11-29 that way: same port, the second server hung,
 * the test reported only "server did not start".
 *
 * ── THE RULE ─────────────────────────────────────────────────────────────────
 *
 *   offsetPort(base) === base + OFFSET
 *
 *   - The main checkout (`.git` is a DIRECTORY) and CI clones: OFFSET = 0.
 *     Nothing changes for them.
 *   - A linked worktree (`.git` is a FILE): slot 1..8 from a stable hash of
 *     the worktree's real path, OFFSET = SLOT_OFFSETS[slot]. That is 200 ×
 *     slot, except two slots that landed on ports a worktree cannot use
 *     (found 2026-12-21; port-ledger.test.js INV-5 guards it):
 *       slot 5: 1000 put 3190 on :4190, a fetch "bad port"     -> 1800
 *       slot 8: 1600 put 3137-3156 on the `dg serve` board's
 *               4737-4756                                       -> 2200
 *     (2000 is skipped: the dev port would be :5000, macOS AirPlay.)
 *   - `OCA_PORT_OFFSET` overrides both (any integer, including 0).
 *
 * Eight slots means two worktrees can hash to the same one. That only matters
 * if they run suites at the same moment; when it happens, set OCA_PORT_OFFSET
 * in one of them. The offset is printed once per run (per process tree) so a
 * collision is diagnosable from the output.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const SLOT_SPACING = 200;
const SLOT_COUNT = 8;
/**
 * Offset per slot. Slots that were fine keep 200 × slot, so a worktree's
 * ports do not move under it; only 5 and 8 changed (see the header). A remap
 * must stay a multiple of 200 and clear of every other slot's block.
 */
const SLOT_OFFSETS = Object.freeze({
  1: 200, 2: 400, 3: 600, 4: 800, 5: 1800, 6: 1200, 7: 1400, 8: 2200,
});
const DEV_BASE_PORT = 3000;
// Playwright's base port. Was 3098 until 2026-12-12, which was ALSO
// patron-of-temple's contract port; the port ledger now reserves this one.
const E2E_BASE_PORT = 3080;

/**
 * WHATWG Fetch "bad ports": `fetch()` refuses them outright ("fetch failed:
 * bad port") without opening a socket, so a test server bound to one is
 * unreachable from Node's fetch. https://fetch.spec.whatwg.org/#port-blocking
 * Checked against Node v25.8.0 by fetching every port in 3000-7999 on
 * 2026-12-21: exactly 3659 4045 4190 5060 5061 6000 6566 6665-6669 6679 6697.
 */
const FETCH_BAD_PORTS = [
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79,
  87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135, 137,
  139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532,
  540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723,
  2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669,
  6679, 6697, 10080,
];

/**
 * Ports other tools on a dev machine already listen on. A test server there
 * gets EADDRINUSE (and exits 0, see port-ledger.test.js) or, worse, its test
 * talks to the OTHER server and fails on a 302/404 that names nothing.
 */
const TOOL_PORT_RANGES = [
  { from: 4737, to: 4756, owner: 'DispatchGraph web board (`dg serve`, `npm run backlog`): 4737, then the next free of 20 per extra project' },
  { from: 5000, to: 5000, owner: 'macOS AirPlay receiver (ControlCenter)' },
  { from: 7000, to: 7000, owner: 'macOS AirPlay receiver (ControlCenter)' },
];

/** Why a port must not be a test/dev listening port, or null if it is fine. */
function blockedPortReason(port) {
  if (FETCH_BAD_PORTS.includes(port)) return 'fetch bad port (Node fetch throws "bad port")';
  const tool = TOOL_PORT_RANGES.find(r => port >= r.from && port <= r.to);
  return tool ? tool.owner : null;
}

/** Is ROOT a linked git worktree (its `.git` is a file, not a directory)? */
function isLinkedWorktree(root = ROOT) {
  try {
    return fs.statSync(path.join(root, '.git')).isFile();
  } catch {
    return false; // no .git at all (tarball, Railway build): treat as main
  }
}

/** Slot 1..SLOT_COUNT for a worktree path. Stable across runs and machines. */
function slotFor(root) {
  let real = root;
  try { real = fs.realpathSync(root); } catch { /* keep as given */ }
  const h = crypto.createHash('sha1').update(real).digest();
  return (h.readUInt32BE(0) % SLOT_COUNT) + 1;
}

/** The port offset a worktree slot gets. */
function offsetForSlot(slot) {
  const off = SLOT_OFFSETS[slot];
  if (off === undefined) throw new Error(`offsetForSlot: no slot ${slot} (1..${SLOT_COUNT})`);
  return off;
}

/** Resolve the offset and say where it came from. */
function resolveOffset(env = process.env, root = ROOT) {
  const raw = env.OCA_PORT_OFFSET;
  if (raw !== undefined && raw !== '') {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) {
      throw new Error(`OCA_PORT_OFFSET must be a non-negative integer, got ${JSON.stringify(raw)}`);
    }
    return { offset: n, source: 'OCA_PORT_OFFSET' };
  }
  if (!isLinkedWorktree(root)) return { offset: 0, source: 'main checkout' };
  const slot = slotFor(root);
  return { offset: offsetForSlot(slot), source: `worktree slot ${slot}/${SLOT_COUNT}` };
}

const { offset: OFFSET, source: SOURCE } = resolveOffset();

/** Print the offset once per process tree (children inherit the env flag). */
function announce() {
  if (process.env.OCA_PORT_OFFSET_ANNOUNCED) return;
  process.env.OCA_PORT_OFFSET_ANNOUNCED = '1';
  process.stderr.write(
    `[port-offset] OFFSET=${OFFSET} (${SOURCE}; ${ROOT}) — dev :${DEV_BASE_PORT + OFFSET}\n`);
}

function offsetPort(base) {
  if (!Number.isInteger(base)) throw new Error(`offsetPort: base must be an integer, got ${base}`);
  announce();
  return base + OFFSET;
}

/** The dev/audit server this checkout should talk to. */
function devBaseUrl(env = process.env) {
  return env.OCA_BASE_URL || `http://localhost:${DEV_BASE_PORT + OFFSET}`;
}

module.exports = {
  offsetPort, devBaseUrl, announce,
  OFFSET, SOURCE, DEV_BASE_PORT, DEV_PORT: DEV_BASE_PORT + OFFSET, E2E_BASE_PORT,
  SLOT_SPACING, SLOT_COUNT, SLOT_OFFSETS,
  // exported for the contract test
  resolveOffset, isLinkedWorktree, slotFor, offsetForSlot,
  FETCH_BAD_PORTS, TOOL_PORT_RANGES, blockedPortReason,
};

// `node test/_shared/port-offset.js` prints the dev port (for shell callers);
// `--url` prints the base URL, `--offset` the bare offset.
if (require.main === module) {
  const flag = process.argv[2];
  if (flag === '--url') process.stdout.write(devBaseUrl() + '\n');
  else if (flag === '--offset') process.stdout.write(OFFSET + '\n');
  else process.stdout.write(String(DEV_BASE_PORT + OFFSET) + '\n');
}
