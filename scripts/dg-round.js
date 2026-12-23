#!/usr/bin/env node
/**
 * dg round: run the agent backlog in rounds, REVIEW FIRST: finished work is
 * reviewed and landed before agents take new work.
 *
 *   node scripts/dg-round.js                 # status: which phase is due, and why
 *   node scripts/dg-round.js --json          # the same, machine-readable
 *   node scripts/dg-round.js fill [--dry-run] [--no-commit]
 *                                            # prepare every eligible agent-ok ticket
 *   node scripts/dg-round.js measure [review-train options]
 *                                            # review-train on the unmeasured review tickets
 *   node scripts/dg-round.js mark <ID> <MERGE|CHANGES|BLOCK> [--light] ["note"]
 *                                            # record the judged verdict for the ticket's branch sha
 *   node scripts/dg-round.js act [--dry-run] # merge MERGE verdicts + push; send CHANGES back
 *   node scripts/dg-round.js drain [--wait <min>]
 *                                            # park Ready, wait for running agents (default 90)
 *   node scripts/dg-round.js resume          # release the parked tickets to Ready
 *   node scripts/dg-round.js begin           # claim the board for one round; prints RUN: <code>
 *   node scripts/dg-round.js end --run <code> [--keep-parked]
 *                                            # release the parked tickets and the claim
 *   node scripts/dg-round.js alert           # STALLED / FILL-NO-PICKUP: the message to send, once per stall
 *   node scripts/dg-round.js end --force     # by hand: drop a claim whose round is dead
 *   node scripts/dg-round.js resolve <ID>    # open a branch's conflict with staging
 *   node scripts/dg-round.js resolve <ID> --continue | --give-up "why"
 *
 * Why two phases: a review is a measurement and needs a quiet machine (no
 * `claude -p`, no servers, no tests). The pickup worker runs agents while it
 * has Ready work and cannot be paused (its lowest concurrency is 1), so when
 * review work waits the round PARKS the Ready queue (agent-ok tickets go to
 * backlog, listed in the state file), lets the running agents finish, and
 * measures the review queue on one trial merge (review-train.js). `fill` and
 * `resume` put parked tickets back. Until 2026-12-22 building came first, and
 * one send-back could hold every review for hours.
 * dg's own `verification` stage runs beside the build agents and starts a
 * second agent on the branch, so it is never used here.
 *
 * Phases (status prints the first that applies; scripts/lib/round-phase.js):
 *   With review work open:
 *   DRAIN      agents run or Ready is not empty: `drain`.
 *   BUSY       another lane runs a server or tests: wait.
 *   ACT        judged MERGE / CHANGES tickets, or merges not yet pushed.
 *   RESOLVE    a branch conflicts with staging: `resolve` it, in this run.
 *   MEASURE    review tickets whose branch sha has not been measured. One the
 *              train drops (it conflicts with a SIBLING) stays unmeasured: it
 *              is taken again once the sibling has landed.
 *   JUDGE      measured, no verdict yet: run the agent-review skill on the
 *              report, then `mark` each ticket.
 *   With none:
 *   FILL       eligible tickets wait, Ready is nearly empty, and fewer than
 *              --max-pending BLOCK tickets wait for the human. Also releases
 *              the parked tickets.
 *   RESUME     only parked tickets to release: `resume`.
 *   BUILDING   agents are working and nothing waits for review.
 *   WAITING    BLOCK tickets wait for the human (a ruling, a file, a go-ahead).
 *   IDLE       nothing to do.
 *
 * Eligible to fill: status backlog, label agent-ok, none of the HOLD labels,
 * no open human blocker, no unfinished dependency (dg's own view).
 *
 * `act` (Ryan, 2026-12-21: the round acts on its own verdicts; standing
 * merge-on-pass OK of 2026-12-19). In the main checkout on staging, with a
 * quiet machine, no other tracked change but .dg/, and staging not behind
 * origin, it:
 *   1. merges each MERGE ticket AT THE SHA THAT WAS JUDGED (lane rule:
 *      merge --no-ff --no-commit, scripts/db-merge.sh, commit), then
 *      `dg issue complete`. A conflict aborts that merge and drops the
 *      verdict, so the ticket is resolved and measured again (RESOLVE). Any
 *      other failure stops everything, no push.
 *   2. one bookkeeping commit for .dg/, the port ledger on the merged tree,
 *      ONE push of staging (FAST pre-push), checked against `git ls-remote`
 *      (the exit code is not proof).
 *   3. sends each CHANGES ticket back: a comment pointing at the review's
 *      "To fix", then `dg issue move <ID> ready` (pickup takes it again), or
 *      parked while other review work is still open.
 *      Committed locally, not pushed (the next push carries it).
 * A MERGE marked --light (only when the train measured the ticket light-tier,
 * scripts/lib/review-tier.js: Antiochian work that cannot reach anyone yet)
 * is merged the same way, then labelled `turn-on-review` with a comment, so
 * the full review before turn-on (GL-070) finds it. act re-checks that
 * Antiochian is still not live and skips a light MERGE if it is.
 * BLOCK tickets are never touched. This script never labels a ticket
 * agent-ok, never promotes, never pushes anything but staging. `fill`
 * commits only .dg/ ticket files on staging, and only when nothing else is
 * staged.
 *
 * `resolve` merges staging into the ticket's branch in a throwaway worktree. The
 * session edits ONLY the conflicting files there; --continue refuses leftover
 * markers, a change to any other file, broken JSON or JS, and failing tests
 * (the branch's own, and those of the staging commits that touched the same
 * files), and only then moves the branch. The new sha is measured and judged
 * like any rework. Conflicts it may not touch (scripts/lib/round-resolve.js),
 * and --give-up, become a CHANGES verdict that act sends back.
 *
 * One round at a time (scripts/lib/round-claim.js): `begin` claims the board, and
 * while that claim is live every command that changes something needs its
 * `--run <code>`. A second `begin` prints PHASE: OTHER-RUN. With no live claim
 * a command run by hand needs no code; it holds the claim while it runs.
 *
 * State: reviews/round-state.json (gitignored): per ticket, the branch sha
 * measured, the report, and the verdict. A rework changes the sha, so the
 * ticket is measured again.
 *
 * Exit: 0 ok, 1 the command could not run in this phase, 2 usage/infra error.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { antiochianLive } = require('./lib/review-tier');
const { decidePhase } = require('./lib/round-phase');
const claim = require('./lib/round-claim');
const { tooHard, hasMarkers } = require('./lib/round-resolve');

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const COMMON = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
const MAIN = path.dirname(COMMON);
const ISSUES = path.join(MAIN, '.dg/issues');
const STATE_FILE = path.join(MAIN, 'reviews/round-state.json');
const CLAIM_FILE = path.join(MAIN, 'reviews/round-claim.json');
const TRAIN = path.join(MAIN, 'scripts/review-train.js');

const HOLD = ['needs-ruling', 'source-gap', 'human-action', 'services-lane', 'milestone', 'umbrella'];
const PRIORITY = { critical: 0, high: 1, medium: 2, low: 3 };
const BUSY_RE = 'claude -p|node .*server.js|--test';

const argv = process.argv.slice(2);
// Taken out of argv so no command mistakes the code for one of its arguments.
const runAt = argv.indexOf('--run');
const runCode = runAt >= 0 ? argv.splice(runAt, 2)[1] || '' : null;
const flag = n => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const maxPending = Number(opt('--max-pending', 4));

function die(msg, code = 2) { console.error(`dg-round: ${msg}`); process.exit(code); }
const git = (args, cwd = MAIN) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const gitOk = (args, cwd = MAIN) => spawnSync('git', args, { cwd, encoding: 'utf8' }).status === 0;
const pgrep = re => (spawnSync('pgrep', ['-fl', re], { encoding: 'utf8' }).stdout || '').trim();

// ---------- tickets ----------
function readTicket(file) {
  const text = fs.readFileSync(file, 'utf8');
  const fm = (text.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
  const field = k => ((fm.match(new RegExp(`^${k}:\\s*['"]?(.*?)['"]?\\s*$`, 'm')) || [])[1] || '').trim();
  const list = k => {
    const m = fm.match(new RegExp(`^${k}:\\s*\\n((?:\\s+- .*\\n?)*)`, 'm'));
    return m ? [...m[1].matchAll(/^\s+- (.*)$/gm)].map(x => x[1].trim().replace(/^['"]|['"]$/g, '')) : [];
  };
  return {
    id: field('id') || path.basename(file, '.md'),
    title: field('title'), status: field('status'), priority: field('priority') || 'low',
    labels: list('labels'), branch: field('branch'), order: field('order'),
  };
}
const allTickets = () => fs.readdirSync(ISSUES).filter(f => /^GL-\d+\.md$/.test(f))
  .map(f => readTicket(path.join(ISSUES, f)));

function dgShow(id) {
  const r = spawnSync('dg', ['issue', 'show', id, '--json'], { cwd: MAIN, encoding: 'utf8' });
  if (r.status !== 0) die(`dg issue show ${id} failed: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

function branchSha(t) {
  const ref = t.branch || `agent/${t.id.toLowerCase()}`;
  return gitOk(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]) ? git(['rev-parse', `${ref}^{commit}`]) : null;
}

// ---------- state ----------
const loadState = () => (fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : { tickets: {} });
function saveState(s) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2) + '\n');
}

// Merge commits of agent branches on local staging that origin/staging lacks
// (a push that failed, or a merge made by hand and never pushed). Uses the
// last fetched origin/staging; act fetches first.
function unpushedMerges() {
  if (!gitOk(['rev-parse', '--verify', '--quiet', 'origin/staging'])) return [];
  const out = spawnSync('git', ['log', '--merges', '--format=%h %s', '--grep=^Merge agent/', 'origin/staging..staging'], { cwd: MAIN, encoding: 'utf8' });
  return out.status === 0 ? out.stdout.trim().split('\n').filter(Boolean) : [];
}

// Files in which `sha` conflicts with local staging; [] when it merges cleanly.
function conflictsWithStaging(sha) {
  const r = spawnSync('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', 'staging', sha], { cwd: MAIN, encoding: 'utf8' });
  if (r.status === 0) return [];
  if (r.status !== 1) die(`git merge-tree staging ${sha.slice(0, 7)} failed: ${r.stderr.trim()}`);
  return r.stdout.trim().split('\n').slice(1).filter(Boolean);
}

// ---------- status ----------
// The worker itself, not a shell whose command line only mentions it.
const pickupWorker = () => pgrep('dg pickup').split('\n').filter(l => l && !/^\d+ (\S*\/)?-?(zsh|bash|sh) /.test(l)).join('\n');

function survey() {
  const tickets = allTickets();
  const by = s => tickets.filter(t => t.status === s);
  const state = loadState();
  const agents = pgrep('claude -p');
  const busy = pgrep(BUSY_RE);
  const pickup = pickupWorker();

  const review = by('review').map(t => {
    const sha = branchSha(t);
    const st = state.tickets[t.id];
    const measured = !!(st && sha && st.sha === sha);
    return { id: t.id, title: t.title, sha, measured, conflicts: sha && !measured ? conflictsWithStaging(sha) : [], report: measured ? st.report : null,
      verdict: measured ? st.verdict || null : null };
  });
  const conflicted = review.filter(r => r.conflicts.length);
  const unmeasured = review.filter(r => !r.measured && !r.conflicts.length);
  const unjudged = review.filter(r => r.measured && !r.verdict);
  const judged = review.filter(r => r.measured && r.verdict);
  const actionable = judged.filter(r => r.verdict === 'MERGE' || r.verdict === 'CHANGES');
  const blocked = judged.filter(r => r.verdict === 'BLOCK');
  const unpushed = unpushedMerges();

  // Parked tickets still where the round put them; one a human moved is theirs.
  const parked = (state.parked || []).filter(id => by('backlog').some(t => t.id === id));
  const ready = by('ready').filter(t => t.labels.includes('agent-ok'));
  const candidates = by('backlog').filter(t => !parked.includes(t.id)).filter(t => t.labels.includes('agent-ok') && !t.labels.some(l => HOLD.includes(l)));
  const eligible = [];
  const held = [];
  for (const t of candidates) {
    const j = dgShow(t.id);
    if (j.human_blocked || j.dependency_blocked || j.blocked) held.push({ id: t.id, why: j.human_blocked ? 'human blocker' : 'dependency' });
    else eligible.push(t);
  }
  eligible.sort((a, b) => (PRIORITY[a.priority] ?? 9) - (PRIORITY[b.priority] ?? 9) || a.id.localeCompare(b.id, 'en', { numeric: true }));

  const phase = decidePhase({
    ready: ready.length, claimed: by('claimed').length, agents: !!agents, busy: !!busy, pickup: !!pickup,
    actionable: actionable.length, unpushed: unpushed.length, conflicted: conflicted.length,
    unmeasured: unmeasured.length, unjudged: unjudged.length, blocked: blocked.length,
    parked: parked.length, eligible: eligible.length,
  }, { maxPending });
  const ids = rs => rs.map(r => r.id).join(' ');
  const building = `${ready.length} agent-ok ready, ${by('claimed').length} claimed${agents ? ', agents running' : ''}`;
  const why = {
    DRAIN: () => `review work waits (${ids(review.filter(r => r.verdict !== 'BLOCK')) || 'unpushed merges'}); ${building}`,
    BUSY: () => `another lane is running:\n${busy}`,
    ACT: () => [actionable.length && `${actionable.map(r => `${r.id} ${r.verdict}`).join(', ')} judged`,
      unpushed.length && `${unpushed.length} merge commit(s) on staging not on origin`].filter(Boolean).join('; '),
    RESOLVE: () => conflicted.map(r => `${r.id} conflicts with staging in ${r.conflicts.join(', ')}`).join('; '),
    MEASURE: () => `${ids(unmeasured)} not measured at their branch sha`,
    JUDGE: () => `${ids(unjudged)} measured, no verdict`,
    FILL: () => [eligible.length && `${ids(eligible)} eligible`, parked.length && `${parked.join(' ')} parked`].filter(Boolean).join('; '),
    'FILL-NO-PICKUP': () => `${ids(eligible)} eligible; no \`dg pickup\` worker is running, so nobody would take them`,
    RESUME: () => `${parked.join(' ')} parked, nothing left to review`,
    STALLED: () => `no \`dg pickup\` worker and no agent is running; ${[ready.length && `ready: ${ids(ready)}`,
      by('claimed').length && `cut off while claimed: ${ids(by('claimed'))}`].filter(Boolean).join('; ')}`,
    BUILDING: () => building,
    WAITING: () => `${judged.map(r => `${r.id} ${r.verdict}`).join(', ')} wait for the human (ruling / input)`,
    IDLE: () => 'no eligible tickets and nothing in review',
  }[phase]();

  return {
    phase, why,
    counts: Object.fromEntries(['backlog', 'ready', 'claimed', 'review', 'verification'].map(s => [s, by(s).length])),
    pickupRunning: !!pickup, quiet: !busy,
    review, unpushed, parked, ready: ready.map(t => t.id), eligible: eligible.map(t => ({ id: t.id, priority: t.priority, title: t.title })), held,
  };
}

function printStatus(s) {
  console.log(`PHASE: ${s.phase}`);
  console.log(`  ${s.why}`);
  console.log(`  columns: ${Object.entries(s.counts).map(([k, v]) => `${k} ${v}`).join(', ')}; pickup worker ${s.pickupRunning ? 'running' : 'NOT running'}; machine ${s.quiet ? 'quiet' : 'busy'}`);
  if (s.review.length) {
    console.log('  review:');
    for (const r of s.review) {
      console.log(`    ${r.id} ${r.sha ? r.sha.slice(0, 7) : '(no branch)'} ${r.measured ? (r.verdict ? `verdict ${r.verdict}` : 'measured, unjudged') : r.conflicts.length ? `CONFLICT with staging: ${r.conflicts.join(', ')}` : 'unmeasured'}${r.report ? ` — ${path.relative(MAIN, r.report)}` : ''}`);
    }
  }
  const c = claim.read(CLAIM_FILE);
  if (claim.isLive(c)) console.log(`  active: ${describe(c)}${c.code === runCode ? ' (this one)' : ''}`);
  if (s.parked.length) console.log(`  parked by the round (released by fill / resume): ${s.parked.join(', ')}`);
  if (s.unpushed.length) console.log(`  unpushed merges: ${s.unpushed.join('; ')}`);
  if (s.eligible.length) console.log(`  eligible to fill: ${s.eligible.map(t => `${t.id} [${t.priority}]`).join(', ')}`);
  if (s.held.length) console.log(`  agent-ok but held: ${s.held.map(h => `${h.id} (${h.why})`).join(', ')}`);
}

// ---------- one round at a time ----------
const minutesAgo = iso => Math.round((Date.now() - Date.parse(iso)) / 60000);
const describe = c => `round ${c.code}, last active ${minutesAgo(c.touchedAt)} min ago`;

// Before any command that changes something. Exits when another round is live.
function guard() {
  if (runCode !== null) {
    if (!claim.touch(CLAIM_FILE, runCode, process.pid)) {
      const c = claim.read(CLAIM_FILE);
      die(`this round's claim (${runCode || 'no code given'}) is gone${c ? `; the board is held by ${describe(c)}` : ''}. Nothing changed. Stop here.`, 1);
    }
    process.on('exit', () => claim.touch(CLAIM_FILE, runCode));
    return;
  }
  const t = claim.take(CLAIM_FILE, { pid: process.pid });
  if (t.other) die(`another round is active (${describe(t.other)}). Nothing changed. A round passes --run <code>; if that round is dead: node scripts/dg-round.js end --force`, 1);
  process.on('exit', () => claim.drop(CLAIM_FILE, t.code));
}

function begin() {
  const t = claim.take(CLAIM_FILE);
  if (t.other) {
    console.log(`PHASE: OTHER-RUN\n  another round is active (${describe(t.other)}). End now and change nothing.`);
    return;
  }
  console.log(`RUN: ${t.code}${t.tookOver ? ` (took over the dead round ${t.tookOver})` : ''}`);
  const s = survey();
  const state = loadState();
  if (s.pickupRunning && state.stallAlertAt) { delete state.stallAlertAt; saveState(state); } // the next stall is a new one
  printStatus(s);
}

// Rounds run every 3 h: tell Ryan once per stall, and again after REMIND_H.
const REMIND_H = 12;
function alert() {
  const s = survey();
  if (!['STALLED', 'FILL-NO-PICKUP'].includes(s.phase)) { console.log(`NO ALERT: phase ${s.phase}`); return; }
  const state = loadState();
  const h = state.stallAlertAt ? (Date.now() - Date.parse(state.stallAlertAt)) / 3600000 : Infinity;
  if (h < REMIND_H) { console.log(`NO ALERT: already sent ${Math.round(h)} h ago for this stall`); return; }
  state.stallAlertAt = new Date().toISOString();
  saveState(state);
  const n = s.counts.claimed;
  const wait = s.phase === 'STALLED' ? s.ready.length : s.eligible.length;
  console.log(`NOTIFY: dg round: building stopped, no dg pickup worker is running. ${wait} ticket(s) waiting${n ? `, ${n} cut off mid-work` : ''}. Restart dg pickup.`);
}

function end() {
  if (flag('--force')) {
    const c = claim.read(CLAIM_FILE);
    if (c) claim.drop(CLAIM_FILE, c.code);
    console.log(c ? `dropped the claim of ${describe(c)}. Parked tickets, if any: run resume.` : 'no claim to drop.');
    return;
  }
  if (runCode === null) die('usage: end --run <code> [--keep-parked]   (or end --force)');
  guard();
  if (!flag('--keep-parked')) release();
  claim.drop(CLAIM_FILE, runCode);
  console.log(`ENDED: ${runCode}`);
}

// ---------- drain / resume ----------
const orderKey = (a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0);

// Ready agent-ok tickets -> backlog, remembered in board order.
function parkReady() {
  for (const t of allTickets().filter(x => x.status === 'ready' && x.labels.includes('agent-ok')).sort(orderKey)) {
    // Read again right before the move: the pickup worker may just have claimed it.
    if (readTicket(path.join(ISSUES, `${t.id}.md`)).status !== 'ready') continue;
    park(t.id);
  }
}
function park(id) {
  // State first: a crash between the two leaves a listed ticket, never a lost one.
  const state = loadState();
  state.parked = [...new Set([...(state.parked || []), id])];
  saveState(state);
  const m = spawnSync('dg', ['issue', 'move', id, 'backlog'], { cwd: MAIN, encoding: 'utf8' });
  if (m.status !== 0) die(`could not park ${id}: ${m.stderr.trim()}`);
  console.log(`${id}: parked`);
}

function release() {
  const state = loadState();
  const released = [];
  for (const id of state.parked || []) {
    if (readTicket(path.join(ISSUES, `${id}.md`)).status !== 'backlog') continue; // a human moved it
    const m = spawnSync('dg', ['issue', 'move', id, 'ready'], { cwd: MAIN, encoding: 'utf8' });
    if (m.status !== 0) { console.log(`${id}: could not release: ${m.stderr.trim()}`); continue; }
    released.push(id);
  }
  const failed = (state.parked || []).filter(id => !released.includes(id) && readTicket(path.join(ISSUES, `${id}.md`)).status === 'backlog');
  state.parked = failed;
  saveState(state);
  console.log(`released to ready: ${released.join(' ') || 'none'}`);
  if (failed.length) die(`still parked: ${failed.join(' ')}`);
  return released;
}

function drain() {
  const s = survey();
  if (s.phase !== 'DRAIN') { printStatus(s); die(`drain runs only in phase DRAIN (now ${s.phase}).`, 1); }
  const wait = Number(opt('--wait', 90));
  if (!Number.isFinite(wait) || wait < 0) die('--wait takes minutes');
  const until = Date.now() + wait * 60000;
  for (;;) {
    parkReady();
    const claimed = allTickets().filter(t => t.status === 'claimed').map(t => t.id);
    // With no worker, a claim is what a dead agent left: waiting won't end it.
    if (!pgrep('claude -p') && (!claimed.length || !pickupWorker())) break;
    if (Date.now() >= until) {
      die(`agents still running after ${wait} min (${claimed.join(' ') || 'claude -p'}). Ready stays parked so the next run can review.`, 1);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20000);
  }
  console.log('DRAINED: no agent is running');
}

// ---------- fill ----------
function fill() {
  const s = survey();
  if (s.phase !== 'FILL' && !(flag('--dry-run') && s.phase === 'FILL-NO-PICKUP')) {
    printStatus(s);
    die(`fill runs only in phase FILL (now ${s.phase}).`, 1);
  }
  const ids = s.eligible.map(t => t.id);
  console.log(`${flag('--dry-run') ? 'would prepare' : 'preparing'}: ${ids.join(' ')}${s.parked.length ? `; release ${s.parked.join(' ')}` : ''}`);
  if (flag('--dry-run')) return;

  const doCommit = !flag('--no-commit');
  if (doCommit) {
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch !== 'staging') die(`the main checkout is on ${branch}, not staging; not committing. Re-run with --no-commit.`);
    if (fs.existsSync(path.join(COMMON, 'MERGE_HEAD'))) die('a merge is in progress in the main checkout; not touching it.');
    if (git(['diff', '--cached', '--name-only'])) die('something is already staged in the main checkout; not committing over it. Re-run with --no-commit.');
  }
  const released = s.parked.length ? release() : [];
  for (const id of ids) {
    const r = spawnSync('dg', ['issue', 'prepare', id], { cwd: MAIN, encoding: 'utf8' });
    process.stdout.write(r.stdout || '');
    if (r.status !== 0) die(`dg issue prepare ${id} failed: ${r.stderr}`);
  }
  if (doCommit) {
    const paths = [...[...released, ...ids].map(id => `.dg/issues/${id}.md`), '.dg/.project/events.jsonl'];
    execFileSync('git', ['add', '--', ...paths], { cwd: MAIN });
    execFileSync('git', ['commit', '-q', '-m',
      `chore(dg): round fill: ${ids.join(', ')} ready\n\nPrepared by scripts/dg-round.js fill.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
      '--', ...paths], { cwd: MAIN, stdio: 'inherit' });
    console.log(`committed ${git(['rev-parse', '--short', 'HEAD'])} (not pushed)`);
  }
}

// ---------- measure ----------
function measure() {
  const s = survey();
  if (s.phase !== 'MEASURE') { printStatus(s); die(`measure runs only in phase MEASURE (now ${s.phase}).`, 1); }
  const todo = s.review.filter(r => !r.measured && !r.conflicts.length);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const out = path.join(MAIN, 'reviews', `train-${stamp}`);
  const pass = argv.slice(argv.indexOf('measure') + 1);
  console.log(`measuring ${todo.map(r => `${r.id}@${r.sha.slice(0, 7)}`).join(' ')} → ${path.relative(MAIN, out)}`);
  const r = spawnSync('node', [TRAIN, ...todo.map(t => t.id), '--out', out, ...pass], { cwd: MAIN, stdio: 'inherit' });
  const report = path.join(out, 'train-report.md');
  if (r.status !== 0 || !fs.existsSync(report)) die(`review-train exited ${r.status}; nothing recorded.`);
  // A branch the train dropped (it conflicts with a sibling on the train) was
  // not measured: recording it would let it be judged on no evidence.
  const dropped = JSON.parse(fs.readFileSync(path.join(out, 'train-report.json'), 'utf8')).tickets
    .filter(t => t.merge === 'CONFLICT').map(t => t.id);
  const measured = todo.filter(t => !dropped.includes(t.id));
  if (!measured.length) die('the train merged no branch; nothing recorded.');
  if (dropped.length) console.log(`NOT MEASURED (conflicts with a sibling on this train; taken again after the sibling lands): ${dropped.join(' ')}`);
  const state = loadState();
  for (const t of measured) state.tickets[t.id] = { sha: t.sha, report, measuredAt: new Date().toISOString() };
  saveState(state);
  console.log(`REPORT: ${report}`);
}

// ---------- mark ----------
// The tier the train measured for this ticket (scripts/lib/review-tier.js),
// or null when the report has none.
function measuredTier(st, id) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(path.dirname(st.report), 'train-report.json'), 'utf8'));
    const t = (j.tickets || []).find(x => x.id === id);
    return t ? { tier: t.tier || null, why: t.tierWhy || [] } : null;
  } catch { return null; }
}

function mark() {
  const light = flag('--light');
  const [, id, verdict, ...note] = argv.slice(argv.indexOf('mark')).filter(a => a !== '--light');
  if (!id || !['MERGE', 'CHANGES', 'BLOCK'].includes(verdict)) die('usage: mark <ID> <MERGE|CHANGES|BLOCK> [--light] ["note"]');
  if (light && verdict !== 'MERGE') die('--light goes only with MERGE.');
  const state = loadState();
  const st = state.tickets[id];
  const t = allTickets().find(x => x.id === id);
  if (!t) die(`no ticket ${id}`);
  const sha = branchSha(t);
  if (!st || st.sha !== sha) die(`${id} has not been measured at its branch sha ${sha ? sha.slice(0, 7) : '(none)'}; run measure first.`, 1);
  if (light) {
    const m = measuredTier(st, id);
    if (!m || m.tier !== 'light') die(`${id} is not light-tier in its train report (${m ? `full: ${m.why.join('; ')}` : 'no tier recorded'}): judge it at the full bar.`, 1);
    const live = antiochianLive(MAIN);
    if (live) die(`no light tier once Antiochian is live (${live}): judge ${id} at the full bar.`, 1);
  }
  Object.assign(st, { verdict, tier: light ? 'light' : undefined, note: note.join(' ') || undefined, verdictAt: new Date().toISOString() });
  saveState(state);
  console.log(`${id} @${sha.slice(0, 7)}: ${verdict}${light ? ' (light tier)' : ''}`);
}

// ---------- resolve ----------
const resolveDir = id => path.join(MAIN, '..', '.review-worktrees', `resolve-${id}`);

function sendBackVerdict(id, sha, note) {
  const state = loadState();
  const now = new Date().toISOString();
  state.tickets[id] = { sha, report: null, measuredAt: now, verdict: 'CHANGES', note, verdictAt: now };
  saveState(state);
  console.log(`${id} @${sha.slice(0, 7)}: CHANGES (${note})`);
}
function dropResolve(id) {
  const dir = resolveDir(id);
  if (fs.existsSync(dir)) git(['worktree', 'remove', '--force', dir]);
  const state = loadState();
  if (state.resolving) delete state.resolving[id];
  saveState(state);
}
const handBack = files => `it conflicts with staging in ${files.join(', ')}. Resolve as the union of both sides (both features stay), keep the tests of both, and re-run them`;

function resolve() {
  const args = argv.slice(argv.indexOf('resolve') + 1);
  const id = args.find(a => /^GL-\d+$/.test(a));
  if (!id) die('usage: resolve <ID> [--continue | --give-up "why"]');
  const t = allTickets().find(x => x.id === id);
  if (!t || t.status !== 'review') die(`${id} is not in review.`, 1);
  const st = (loadState().resolving || {})[id];
  if (flag('--continue') || flag('--give-up')) {
    if (!st) die(`no resolution of ${id} is open.`, 1);
    if (flag('--give-up')) {
      const why = opt('--give-up');
      if (!why) die('--give-up needs a reason');
      dropResolve(id);
      return sendBackVerdict(id, st.sha, `${why}: ${handBack(st.files)}`);
    }
    return resolveContinue(id, t, st);
  }

  const s = survey();
  if (s.phase !== 'RESOLVE') { printStatus(s); die(`resolve runs only in phase RESOLVE (now ${s.phase}).`, 1); }
  const r = s.review.find(x => x.id === id);
  if (!r.conflicts.length) die(`${id} does not conflict with staging.`, 1);
  if (st) dropResolve(id); // left over from a run that died
  const branch = t.branch || `agent/${id.toLowerCase()}`;
  if (git(['worktree', 'list', '--porcelain']).split('\n').includes(`branch refs/heads/${branch}`)) die(`${branch} is checked out in a worktree; not touching it.`, 1);

  const dir = resolveDir(id);
  const staging = git(['rev-parse', 'staging']);
  git(['worktree', 'add', '--detach', dir, r.sha]);
  spawnSync('git', ['merge', '--no-ff', '--no-commit', staging], { cwd: dir, encoding: 'utf8' });
  const stages = {};
  for (const l of git(['ls-files', '-u'], dir).split('\n').filter(Boolean)) {
    const [meta, f] = l.split('\t');
    (stages[f] = stages[f] || new Set()).add(meta.split(' ')[2]);
  }
  const files = Object.keys(stages);
  const oneSided = files.filter(f => !(stages[f].has('2') && stages[f].has('3')));
  const hard = tooHard(files, oneSided);
  if (hard) { dropResolve(id); return sendBackVerdict(id, r.sha, `not a conflict the round may resolve, ${hard}: ${handBack(files.length ? files : r.conflicts)}`); }

  // What git merged by itself; --continue holds every other file to it.
  git(['add', '--', ...files], dir);
  const auto = git(['write-tree'], dir);
  const state = loadState();
  state.resolving = { ...(state.resolving || {}), [id]: { sha: r.sha, staging, branch, files, auto } };
  saveState(state);
  console.log(`RESOLVE ${id} in ${dir}\nEdit ONLY these (both sides stay):`);
  for (const f of files) console.log(`  ${path.join(dir, f)}`);
  console.log(`then: node scripts/dg-round.js resolve ${id} --continue   (or --give-up "why")`);
}

// Test files to run on the resolution: the branch's own, and those that landed
// on staging with a change to one of the conflicting files.
function testsForResolution(st) {
  const isTest = f => /^test\/.*\.test\.js$/.test(f) && !f.startsWith('test/e2e/');
  const lines = a => git(a).split('\n').filter(Boolean);
  const base = git(['merge-base', st.sha, st.staging]);
  const out = new Set(lines(['diff', '--name-only', base, st.sha]).filter(isTest));
  for (const c of lines(['log', '--first-parent', '--format=%H', `${base}..${st.staging}`, '--', ...st.files])) {
    lines(['diff', '--name-only', `${c}^1`, c]).filter(isTest).forEach(f => out.add(f));
  }
  return [...out];
}

function resolveContinue(id, t, st) {
  const dir = resolveDir(id);
  if (branchSha(t) !== st.sha) { dropResolve(id); die(`${id}: the branch moved during the resolution; start again.`, 1); }
  if (git(['rev-parse', 'staging']) !== st.staging) { dropResolve(id); die(`${id}: staging moved during the resolution; start again.`, 1); }
  for (const f of st.files) {
    const abs = path.join(dir, f);
    if (!fs.existsSync(abs)) die(`${f} is gone; keep both sides, or --give-up.`, 1);
    const text = fs.readFileSync(abs, 'utf8');
    if (hasMarkers(text)) die(`${f} still has conflict markers.`, 1);
    if (f.endsWith('.json')) { try { JSON.parse(text); } catch (e) { die(`${f} is not valid JSON: ${e.message}`, 1); } }
    if (f.endsWith('.js') && spawnSync('node', ['--check', abs]).status !== 0) die(`${f} is not valid JavaScript.`, 1);
  }
  git(['add', '-A'], dir);
  const tree = git(['write-tree'], dir);
  const stray = git(['diff', '--name-only', st.auto, tree]).split('\n').filter(Boolean).filter(f => !st.files.includes(f));
  if (stray.length) die(`changed outside the conflict: ${stray.join(', ')}. Undo it, or --give-up.`, 1);

  const tests = testsForResolution(st).filter(f => fs.existsSync(path.join(dir, f)));
  if (tests.length) {
    const nm = path.join(dir, 'node_modules');
    if (!fs.existsSync(nm) && fs.existsSync(path.join(MAIN, 'node_modules'))) fs.symlinkSync(path.join(MAIN, 'node_modules'), nm);
    if (git(['diff', '--name-only', st.staging, tree, '--', 'storage/migrations'])) {
      if (spawnSync('scripts/db-merge.sh', [], { cwd: dir, stdio: 'inherit' }).status !== 0) die(`${id}: db-merge failed on the resolution; the branch is unchanged.`, 1);
    }
    console.log(`testing the resolution: ${tests.join(' ')}`);
    const r = spawnSync('node', ['--test', '--test-concurrency=1', ...tests], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 });
    // Put back what the tests or db-merge touched, so a second --continue sees only the resolution.
    fs.rmSync(nm, { force: true });
    git(['read-tree', tree], dir);
    git(['checkout-index', '-f', '-a'], dir);
    if (r.status !== 0) {
      console.log((r.stdout || '').split('\n').filter(l => /^\s*(not ok|✖)/.test(l)).slice(0, 20).join('\n'));
      die(`${id}: tests fail on the resolution; the branch is unchanged. Fix it, or --give-up.`, 1);
    }
  }
  const sha = git(['commit-tree', tree, '-p', st.sha, '-p', st.staging, '-m',
    `Merge staging into ${st.branch}: conflict resolved by the dg round (${id})\n\nFiles: ${st.files.join(', ')}\n\n${ATTRIB}`]);
  git(['update-ref', `refs/heads/${st.branch}`, sha, st.sha]);
  dropResolve(id);
  const state = loadState();
  delete state.tickets[id];
  saveState(state);
  run('dg', ['issue', 'comment', id, `Conflict with staging resolved by the dg round ${today()}, ${st.sha.slice(0, 7)} -> ${sha.slice(0, 7)} (files: ${st.files.join(', ')}). ${tests.length} test file(s) passed on the result. It is measured and judged again at the new sha.`, '--actor', 'claude']);
  console.log(`RESOLVED: ${id} ${st.sha.slice(0, 7)} -> ${sha.slice(0, 7)}; measure it next`);
}

// ---------- act ----------
const ATTRIB = 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>';
const LOCK = path.join(MAIN, 'reviews/round-act.lock');
const today = () => new Date().toISOString().slice(0, 10);
const run = (cmd, args, extra = {}) => spawnSync(cmd, args, { cwd: MAIN, encoding: 'utf8', ...extra });

function takeLock() {
  fs.mkdirSync(path.dirname(LOCK), { recursive: true });
  try {
    fs.writeFileSync(LOCK, `${process.pid} ${new Date().toISOString()}\n`, { flag: 'wx' });
  } catch {
    const age = (Date.now() - fs.statSync(LOCK).mtimeMs) / 60000;
    if (age < 120) die(`another act holds ${path.relative(MAIN, LOCK)} (${Math.round(age)} min old); not acting.`, 1);
    fs.writeFileSync(LOCK, `${process.pid} ${new Date().toISOString()} (took over a stale lock)\n`);
  }
  process.on('exit', () => { try { fs.unlinkSync(LOCK); } catch {} });
}

// The checkout must belong to nobody else right now: staging, no merge in
// progress, no tracked change outside .dg/ (a human or another session at
// work), and staging not behind origin (someone pushed from elsewhere).
function checkCheckout() {
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch !== 'staging') die(`the main checkout is on ${branch}, not staging; not acting.`, 1);
  if (fs.existsSync(path.join(COMMON, 'MERGE_HEAD'))) die('a merge is in progress in the main checkout; not acting.', 1);
  const dirty = git(['diff', '--name-only', 'HEAD']).split('\n').filter(Boolean)
    .filter(f => !f.startsWith('.dg/'));
  if (dirty.length) die(`tracked changes outside .dg/ (someone is working here): ${dirty.join(', ')}; not acting.`, 1);
  const f = run('git', ['fetch', '-q', 'origin', 'staging']);
  if (f.status !== 0) die(`git fetch origin staging failed: ${f.stderr.trim()}`);
  if (!gitOk(['merge-base', '--is-ancestor', 'origin/staging', 'HEAD'])) {
    die('origin/staging has commits local staging lacks; the services lane must pull first. Not acting.', 1);
  }
}

function sendBack(id, why, hold) {
  const c = run('dg', ['issue', 'comment', id,
    `Sent back ${today()} (dg round, automatically, per the review verdict above). ${why} ` +
    'First rebase onto the current staging (it may have moved since the review). ' +
    'Answer each point in the handoff, with the falsification for every guard you add.', '--actor', 'claude']);
  if (c.status !== 0) return `comment failed: ${c.stderr.trim()}`;
  if (hold) { park(id); return null; }
  const m = run('dg', ['issue', 'move', id, 'ready']);
  if (m.status !== 0) return `move to ready failed: ${m.stderr.trim()}`;
  return null;
}

function act() {
  const dry = flag('--dry-run');
  const s = survey();
  if (s.phase !== 'ACT') { printStatus(s); die(`act runs only in phase ACT (now ${s.phase}).`, 1); }
  const merges = s.review.filter(r => r.verdict === 'MERGE');
  const changes = s.review.filter(r => r.verdict === 'CHANGES');
  console.log(`${dry ? 'would act' : 'acting'}: merge ${merges.map(r => `${r.id}@${r.sha.slice(0, 7)}`).join(' ') || '(none)'}; ` +
    `send back ${changes.map(r => r.id).join(' ') || '(none)'}${s.unpushed.length ? `; push ${s.unpushed.length} unpushed merge(s)` : ''}`);
  if (dry) return;

  takeLock();
  checkCheckout();
  const state = loadState();
  const merged = [];
  const back = changes.map(r => ({ id: r.id, why: `To fix: the review's "To fix" / CHANGES comment above${state.tickets[r.id]?.note ? ` (${state.tickets[r.id].note})` : ''}.` }));

  // 1. merge each MERGE ticket at the judged sha, in ticket order
  for (const r of merges.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))) {
    const lightTier = state.tickets[r.id]?.tier === 'light';
    if (lightTier) {
      const goneLive = antiochianLive(MAIN);
      if (goneLive) { console.log(`${r.id}: judged MERGE at the light tier, but Antiochian is live now (${goneLive}); skipped. Re-judge it at the full bar (mark again without --light).`); continue; }
    }
    const live = branchSha(allTickets().find(t => t.id === r.id));
    if (live !== r.sha) { console.log(`${r.id}: branch moved since the verdict (${r.sha.slice(0, 7)} -> ${live ? live.slice(0, 7) : 'gone'}); skipped, it will be measured again.`); continue; }
    const m = run('git', ['merge', '--no-ff', '--no-commit', r.sha]);
    if (m.status !== 0) {
      const files = git(['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean);
      run('git', ['merge', '--abort']);
      if (fs.existsSync(path.join(COMMON, 'MERGE_HEAD'))) die(`${r.id}: merge failed and could not be aborted; fix the main checkout by hand. ${m.stderr}`);
      console.log(`${r.id}: CONFLICT with staging in ${files.join(', ') || '(see git output)'}; merge aborted. Verdict dropped: resolve it next (phase RESOLVE).`);
      delete state.tickets[r.id];
      continue;
    }
    const db = run('scripts/db-merge.sh', [], { stdio: 'inherit' });
    if (db.status !== 0) die(`${r.id}: scripts/db-merge.sh failed after the merge. The merge is left IN PROGRESS for a human; nothing pushed, nothing sent back.`);
    const t = allTickets().find(x => x.id === r.id);
    run('git', ['add', '--', `.dg/issues/${r.id}.md`]);
    const c = run('git', ['commit', '-q', '-m', `Merge agent/${r.id.toLowerCase()}: ${t.title} (${r.id})\n\nMerged by scripts/dg-round.js act on the review verdict MERGE${lightTier ? ' (light tier: off in production; full review at turn-on, GL-070)' : ''} at ${r.sha.slice(0, 7)}.\n\n${ATTRIB}`], { stdio: ['ignore', 'inherit', 'inherit'] });
    if (c.status !== 0) die(`${r.id}: the merge commit failed (a hook?). The merge is left in progress for a human; nothing pushed.`);
    const sha = git(['rev-parse', 'HEAD']);
    const done = run('dg', ['issue', 'complete', r.id, '--commit', sha, '--summary', `${t.title}; merged by the dg round`, '--actor', 'claude']);
    if (done.status !== 0) console.log(`${r.id}: merged ${sha.slice(0, 7)} but dg issue complete failed: ${done.stderr.trim()}`);
    if (lightTier) {
      // The turn-on review (GL-070) reads this label: nothing merged light is forgotten.
      const labels = [...new Set([...(allTickets().find(x => x.id === r.id).labels || []), 'turn-on-review'])];
      const lb = run('dg', ['issue', 'update', r.id, '--label', labels.join(',')]);
      run('dg', ['issue', 'comment', r.id, `Merged ${today()} at the LIGHT review tier (Option E): code gates checked in full; questions of Antiochian practice deferred to the full review before turn-on (GL-070). Label turn-on-review.`, '--actor', 'claude']);
      if (lb.status !== 0) console.log(`${r.id}: merged, but adding the turn-on-review label failed: ${lb.stderr.trim()}. Add it by hand.`);
    }
    merged.push({ id: r.id, sha, branch: `agent/${r.id.toLowerCase()}` });
    console.log(`${r.id}: merged ${sha.slice(0, 7)}`);
  }

  // 2. bookkeeping commit + ONE push (merges of this run or unpushed earlier ones)
  if (merged.length) {
    run('git', ['add', '--', '.dg']);
    if (git(['diff', '--cached', '--name-only'])) {
      run('git', ['commit', '-q', '-m', `chore(dg): ${merged.map(m => m.id).join(', ')} done (merged ${merged.map(m => m.sha.slice(0, 7)).join(', ')})\n\n${ATTRIB}`]);
    }
  }
  if (merged.length || unpushedMerges().length) {
    // Each branch passed its OWN tests on the train; two branches can still
    // pick the same offsetPort() and turn CI red only once both are merged
    // (GL-052 + GL-069, 2026-12-19). The ledger checks the merged tree (0.3 s).
    const ledger = run('node', ['--test', 'test/contracts/port-ledger.test.js']);
    if (ledger.status !== 0) {
      die(`port-ledger fails on the merged staging (two merged branches share a test port). Merges stay LOCAL, not pushed: fix the port on staging, then the next act pushes.\n${(ledger.stdout || '').split('\n').filter(l => /not ok|port/i.test(l)).slice(0, 10).join('\n')}`);
    }
    const head = git(['rev-parse', 'HEAD']);
    const p = run('git', ['push', 'origin', 'staging'], { stdio: 'inherit' });
    const remote = (run('git', ['ls-remote', 'origin', 'refs/heads/staging']).stdout || '').split(/\s/)[0];
    if (remote !== head) {
      die(`push of staging ${head.slice(0, 7)} did not land (exit ${p.status}, remote ${remote ? remote.slice(0, 7) : '?'}). Merges stay local; the next act retries the push. Nothing sent back.`);
    }
    console.log(`PUSHED: staging ${head.slice(0, 7)} (remote verified)${p.status !== 0 ? ` although git push exited ${p.status}` : ''}`);
    for (const m of merged) run('git', ['branch', '-d', m.branch]);
    run('git', ['fetch', '-q', 'origin', 'staging']);
  }

  // 3. send-backs, last: pickup starts agents as soon as they are ready. While
  // other review work is open they are parked instead, or the agents they start
  // would hold up that review.
  for (const m of merged) delete state.tickets[m.id];
  saveState(state);
  const after = survey();
  const hold = after.review.some(r => !r.measured || !r.verdict);
  const sent = [];
  for (const b of back) {
    const err = sendBack(b.id, b.why, hold);
    if (err) console.log(`${b.id}: send-back FAILED: ${err}`); else { sent.push(b.id); console.log(`${b.id}: sent back${hold ? ' (parked until the review queue is empty)' : ' to ready'}`); }
  }
  if (sent.length) {
    const paths = [...sent.map(id => `.dg/issues/${id}.md`), '.dg/.project/events.jsonl'];
    run('git', ['add', '--', ...paths]);
    run('git', ['commit', '-q', '-m', `chore(dg): round sent back ${sent.join(', ')}\n\n${ATTRIB}`, '--', ...paths]);
  }
  const end = loadState(); // park() wrote to it
  for (const id of sent) delete end.tickets[id];
  saveState(end);
  console.log(`ACTED: merged ${merged.map(m => `${m.id} ${m.sha.slice(0, 7)}`).join(', ') || 'none'}; sent back ${sent.join(', ') || 'none'}`);
}

// ---------- main ----------
const cmd = argv.find(a => !a.startsWith('--') && !['--max-pending', '--wait'].includes(argv[argv.indexOf(a) - 1]));
if (flag('--help') || flag('-h')) {
  console.log(fs.readFileSync(__filename, 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, ''));
} else if (!cmd || cmd === 'status') {
  if (runCode !== null) guard();
  const s = survey();
  if (flag('--json')) console.log(JSON.stringify(s, null, 2)); else printStatus(s);
} else if (cmd === 'begin') begin();
else if (cmd === 'end') end();
else {
  const run = { fill, measure, mark, act, drain, alert, resume: release, resolve }[cmd];
  if (!run) die(`unknown command ${cmd}; --help`);
  if (!flag('--dry-run')) guard();
  run();
}
