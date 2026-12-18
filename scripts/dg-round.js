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
 *   node scripts/dg-round.js mark <ID> <MERGE|CHANGES|BLOCK> ["note"]
 *                                            # record the judged verdict for the ticket's branch sha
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
 *   JUDGE      measured, no verdict yet: run the agent-review skill on the
 *              report, then `mark` each ticket.
 *   FILL       nothing to review, eligible tickets wait, and fewer than
 *              --max-pending judged tickets wait for the human's merge.
 *   WAITING    judged tickets wait for the human (merge / send back).
 *   IDLE       nothing to do.
 *
 * Eligible to fill: status backlog, label agent-ok, none of the HOLD labels,
 * no open human blocker, no unfinished dependency (dg's own view).
 *
 * The human gate does not move: this script never labels a ticket agent-ok,
 * never merges, pushes, completes or promotes. `fill` commits only .dg/ ticket
 * files on staging, and only when nothing else is staged.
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
  } else if (unmeasured.length) {
    phase = 'MEASURE'; why = `${unmeasured.map(r => r.id).join(' ')} not measured at their branch sha`;
  } else if (unjudged.length) {
    phase = 'JUDGE'; why = `${unjudged.map(r => r.id).join(' ')} measured, no verdict`;
  } else if (eligible.length && judged.length < maxPending) {
    phase = pickup ? 'FILL' : 'FILL-NO-PICKUP';
    why = `${eligible.map(t => t.id).join(' ')} eligible` + (pickup ? '' : '; no `dg pickup` worker is running, so nobody would take them');
  } else if (judged.length) {
    phase = 'WAITING'; why = `${judged.map(r => `${r.id} ${r.verdict}`).join(', ')} wait for the human's merge / send-back`;
  } else {
    phase = 'IDLE'; why = 'no eligible tickets and nothing in review';
  }

  return {
    phase, why,
    counts: Object.fromEntries(['backlog', 'ready', 'claimed', 'review', 'verification'].map(s => [s, by(s).length])),
    pickupRunning: !!pickup, quiet: !busy,
    review, eligible: eligible.map(t => ({ id: t.id, priority: t.priority, title: t.title })), held,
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
function mark() {
  const [, id, verdict, ...note] = argv.slice(argv.indexOf('mark'));
  if (!id || !['MERGE', 'CHANGES', 'BLOCK'].includes(verdict)) die('usage: mark <ID> <MERGE|CHANGES|BLOCK> ["note"]');
  const state = loadState();
  const st = state.tickets[id];
  const t = allTickets().find(x => x.id === id);
  if (!t) die(`no ticket ${id}`);
  const sha = branchSha(t);
  if (!st || st.sha !== sha) die(`${id} has not been measured at its branch sha ${sha ? sha.slice(0, 7) : '(none)'}; run measure first.`, 1);
  Object.assign(st, { verdict, note: note.join(' ') || undefined, verdictAt: new Date().toISOString() });
  saveState(state);
  console.log(`${id} @${sha.slice(0, 7)}: ${verdict}`);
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
else die(`unknown command ${cmd}; --help`);
