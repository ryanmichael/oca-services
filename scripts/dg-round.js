#!/usr/bin/env node
/**
 * dg round: run the agent backlog in rounds that alternate BUILD and MEASURE.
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
 *
 * Why two phases: a review is a measurement and needs a quiet machine (no
 * `claude -p`, no servers, no tests). The pickup worker runs agents while it
 * has Ready work, so the round fills Ready, lets the agents drain it, and only
 * then measures the whole review queue on one trial merge (review-train.js).
 * dg's own `verification` stage runs beside the build agents and starts a
 * second agent on the branch, so it is never used here.
 *
 * Phases (status prints the first that applies):
 *   BUILDING   Ready or Claimed is not empty, or an agent is running: wait.
 *   BUSY       another lane runs a server or tests: wait.
 *   MEASURE    review tickets whose branch sha has not been measured.
 *   ACT        judged MERGE / CHANGES tickets, or merges not yet pushed:
 *              `act` lands them (comes before MEASURE, so a new train
 *              measures on the staging those merges produce).
 *   JUDGE      measured, no verdict yet: run the agent-review skill on the
 *              report, then `mark` each ticket.
 *   FILL       nothing to review, eligible tickets wait, and fewer than
 *              --max-pending BLOCK tickets wait for the human.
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
 *      `dg issue complete`. A conflict aborts that merge and turns the
 *      ticket into a send-back. Any other failure stops everything, no push.
 *   2. one bookkeeping commit for .dg/, the port ledger on the merged tree,
 *      ONE push of staging (FAST pre-push), checked against `git ls-remote`
 *      (the exit code is not proof).
 *   3. sends each CHANGES ticket back: a comment pointing at the review's
 *      "To fix", then `dg issue move <ID> ready` (pickup takes it again).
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

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const COMMON = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
const MAIN = path.dirname(COMMON);
const ISSUES = path.join(MAIN, '.dg/issues');
const STATE_FILE = path.join(MAIN, 'reviews/round-state.json');
const TRAIN = path.join(MAIN, 'scripts/review-train.js');

const HOLD = ['needs-ruling', 'source-gap', 'human-action', 'services-lane', 'milestone', 'umbrella'];
const PRIORITY = { critical: 0, high: 1, medium: 2, low: 3 };
const BUSY_RE = 'claude -p|node .*server.js|--test';

const argv = process.argv.slice(2);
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

// ---------- status ----------
function survey() {
  const tickets = allTickets();
  const by = s => tickets.filter(t => t.status === s);
  const state = loadState();
  const agents = pgrep('claude -p');
  const busy = pgrep(BUSY_RE);
  const pickup = pgrep('dg pickup');

  const review = by('review').map(t => {
    const sha = branchSha(t);
    const st = state.tickets[t.id];
    const measured = !!(st && sha && st.sha === sha);
    return { id: t.id, title: t.title, sha, measured, report: measured ? st.report : null,
      verdict: measured ? st.verdict || null : null };
  });
  const unmeasured = review.filter(r => !r.measured);
  const unjudged = review.filter(r => r.measured && !r.verdict);
  const judged = review.filter(r => r.measured && r.verdict);
  const actionable = judged.filter(r => r.verdict === 'MERGE' || r.verdict === 'CHANGES');
  const blocked = judged.filter(r => r.verdict === 'BLOCK');
  const unpushed = unpushedMerges();

  const candidates = by('backlog').filter(t => t.labels.includes('agent-ok') && !t.labels.some(l => HOLD.includes(l)));
  const eligible = [];
  const held = [];
  for (const t of candidates) {
    const j = dgShow(t.id);
    if (j.human_blocked || j.dependency_blocked || j.blocked) held.push({ id: t.id, why: j.human_blocked ? 'human blocker' : 'dependency' });
    else eligible.push(t);
  }
  eligible.sort((a, b) => (PRIORITY[a.priority] ?? 9) - (PRIORITY[b.priority] ?? 9) || a.id.localeCompare(b.id, 'en', { numeric: true }));

  let phase; let why;
  if (by('ready').length || by('claimed').length || agents) {
    phase = 'BUILDING'; why = `${by('ready').length} ready, ${by('claimed').length} claimed${agents ? ', agents running' : ''}`;
  } else if (busy) {
    phase = 'BUSY'; why = `another lane is running:\n${busy}`;
  } else if (actionable.length || unpushed.length) {
    phase = 'ACT';
    why = [actionable.length && `${actionable.map(r => `${r.id} ${r.verdict}`).join(', ')} judged`,
      unpushed.length && `${unpushed.length} merge commit(s) on staging not on origin`].filter(Boolean).join('; ');
  } else if (unmeasured.length) {
    phase = 'MEASURE'; why = `${unmeasured.map(r => r.id).join(' ')} not measured at their branch sha`;
  } else if (unjudged.length) {
    phase = 'JUDGE'; why = `${unjudged.map(r => r.id).join(' ')} measured, no verdict`;
  } else if (eligible.length && blocked.length < maxPending) {
    phase = pickup ? 'FILL' : 'FILL-NO-PICKUP';
    why = `${eligible.map(t => t.id).join(' ')} eligible` + (pickup ? '' : '; no `dg pickup` worker is running, so nobody would take them');
  } else if (judged.length) {
    phase = 'WAITING'; why = `${judged.map(r => `${r.id} ${r.verdict}`).join(', ')} wait for the human (ruling / input)`;
  } else {
    phase = 'IDLE'; why = 'no eligible tickets and nothing in review';
  }

  return {
    phase, why,
    counts: Object.fromEntries(['backlog', 'ready', 'claimed', 'review', 'verification'].map(s => [s, by(s).length])),
    pickupRunning: !!pickup, quiet: !busy,
    review, unpushed, eligible: eligible.map(t => ({ id: t.id, priority: t.priority, title: t.title })), held,
  };
}

function printStatus(s) {
  console.log(`PHASE: ${s.phase}`);
  console.log(`  ${s.why}`);
  console.log(`  columns: ${Object.entries(s.counts).map(([k, v]) => `${k} ${v}`).join(', ')}; pickup worker ${s.pickupRunning ? 'running' : 'NOT running'}; machine ${s.quiet ? 'quiet' : 'busy'}`);
  if (s.review.length) {
    console.log('  review:');
    for (const r of s.review) {
      console.log(`    ${r.id} ${r.sha ? r.sha.slice(0, 7) : '(no branch)'} ${r.measured ? (r.verdict ? `verdict ${r.verdict}` : 'measured, unjudged') : 'unmeasured'}${r.report ? ` — ${path.relative(MAIN, r.report)}` : ''}`);
    }
  }
  if (s.unpushed.length) console.log(`  unpushed merges: ${s.unpushed.join('; ')}`);
  if (s.eligible.length) console.log(`  eligible to fill: ${s.eligible.map(t => `${t.id} [${t.priority}]`).join(', ')}`);
  if (s.held.length) console.log(`  agent-ok but held: ${s.held.map(h => `${h.id} (${h.why})`).join(', ')}`);
}

// ---------- fill ----------
function fill() {
  const s = survey();
  if (s.phase !== 'FILL' && !(flag('--dry-run') && s.phase === 'FILL-NO-PICKUP')) {
    printStatus(s);
    die(`fill runs only in phase FILL (now ${s.phase}).`, 1);
  }
  const ids = s.eligible.map(t => t.id);
  console.log(`${flag('--dry-run') ? 'would prepare' : 'preparing'}: ${ids.join(' ')}`);
  if (flag('--dry-run')) return;

  const doCommit = !flag('--no-commit');
  if (doCommit) {
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch !== 'staging') die(`the main checkout is on ${branch}, not staging; not committing. Re-run with --no-commit.`);
    if (fs.existsSync(path.join(COMMON, 'MERGE_HEAD'))) die('a merge is in progress in the main checkout; not touching it.');
    if (git(['diff', '--cached', '--name-only'])) die('something is already staged in the main checkout; not committing over it. Re-run with --no-commit.');
  }
  for (const id of ids) {
    const r = spawnSync('dg', ['issue', 'prepare', id], { cwd: MAIN, encoding: 'utf8' });
    process.stdout.write(r.stdout || '');
    if (r.status !== 0) die(`dg issue prepare ${id} failed: ${r.stderr}`);
  }
  if (doCommit) {
    const paths = [...ids.map(id => `.dg/issues/${id}.md`), '.dg/.project/events.jsonl'];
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
  const todo = s.review.filter(r => !r.measured);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const out = path.join(MAIN, 'reviews', `train-${stamp}`);
  const pass = argv.slice(argv.indexOf('measure') + 1);
  console.log(`measuring ${todo.map(r => `${r.id}@${r.sha.slice(0, 7)}`).join(' ')} → ${path.relative(MAIN, out)}`);
  const r = spawnSync('node', [TRAIN, ...todo.map(t => t.id), '--out', out, ...pass], { cwd: MAIN, stdio: 'inherit' });
  const report = path.join(out, 'train-report.md');
  if (r.status !== 0 || !fs.existsSync(report)) die(`review-train exited ${r.status}; nothing recorded.`);
  const state = loadState();
  for (const t of todo) state.tickets[t.id] = { sha: t.sha, report, measuredAt: new Date().toISOString() };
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

function sendBack(id, why) {
  const c = run('dg', ['issue', 'comment', id,
    `Sent back ${today()} (dg round, automatically, per the review verdict above). ${why} ` +
    'First rebase onto the current staging (it may have moved since the review). ' +
    'Answer each point in the handoff, with the falsification for every guard you add.', '--actor', 'claude']);
  if (c.status !== 0) return `comment failed: ${c.stderr.trim()}`;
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
      console.log(`${r.id}: CONFLICT with staging in ${files.join(', ') || '(see git output)'}; merge aborted, sending back.`);
      back.push({ id: r.id, why: `The review said MERGE, but it no longer merges into staging ${git(['rev-parse', '--short', 'HEAD'])}: conflict in ${files.join(', ')}. Resolve as the union of both sides (both features stay), keep the tests of both, and re-run them.` });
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

  // 3. send-backs, last: pickup starts agents as soon as they are ready
  const sent = [];
  for (const b of back) {
    const err = sendBack(b.id, b.why);
    if (err) console.log(`${b.id}: send-back FAILED: ${err}`); else { sent.push(b.id); console.log(`${b.id}: sent back to ready`); }
  }
  if (sent.length) {
    const paths = [...sent.map(id => `.dg/issues/${id}.md`), '.dg/.project/events.jsonl'];
    run('git', ['add', '--', ...paths]);
    run('git', ['commit', '-q', '-m', `chore(dg): round sent back ${sent.join(', ')}\n\n${ATTRIB}`, '--', ...paths]);
  }
  for (const id of [...merged.map(m => m.id), ...sent]) delete state.tickets[id];
  saveState(state);
  console.log(`ACTED: merged ${merged.map(m => `${m.id} ${m.sha.slice(0, 7)}`).join(', ') || 'none'}; sent back ${sent.join(', ') || 'none'}`);
}

// ---------- main ----------
const cmd = argv.find(a => !a.startsWith('--') && !['--max-pending'].includes(argv[argv.indexOf(a) - 1]));
if (flag('--help') || flag('-h')) {
  console.log(fs.readFileSync(__filename, 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, ''));
} else if (!cmd || cmd === 'status') {
  const s = survey();
  if (flag('--json')) console.log(JSON.stringify(s, null, 2)); else printStatus(s);
} else if (cmd === 'fill') fill();
else if (cmd === 'measure') measure();
else if (cmd === 'mark') mark();
else if (cmd === 'act') act();
else die(`unknown command ${cmd}; --help`);
