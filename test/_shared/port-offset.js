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
 *   - A linked worktree (`.git` is a FILE): OFFSET = 200 × slot, slot 1..8,
 *     from a stable hash of the worktree's real path. So ports land in
 *     3200–4799, clear of the 3000–3199 base range and below macOS's AirPlay
 *     receiver on :5000.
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
const DEV_BASE_PORT = 3000;
// Playwright's base port. Was 3098 until 2026-12-12, which was ALSO
// patron-of-temple's contract port; the port ledger now reserves this one.
const E2E_BASE_PORT = 3080;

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
  return { offset: slot * SLOT_SPACING, source: `worktree slot ${slot}/${SLOT_COUNT}` };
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
  SLOT_SPACING, SLOT_COUNT,
  // exported for the contract test
  resolveOffset, isLinkedWorktree, slotFor,
};

// `node test/_shared/port-offset.js` prints the dev port (for shell callers);
// `--url` prints the base URL, `--offset` the bare offset.
if (require.main === module) {
  const flag = process.argv[2];
  if (flag === '--url') process.stdout.write(devBaseUrl() + '\n');
  else if (flag === '--offset') process.stdout.write(OFFSET + '\n');
  else process.stdout.write(String(DEV_BASE_PORT + OFFSET) + '\n');
}
