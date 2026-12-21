#!/usr/bin/env node
'use strict';
/**
 * Review train: gather the evidence for a whole review queue in ONE pass.
 *
 *   node scripts/review-train.js GL-046 GL-047            # tickets in `review`
 *   node scripts/review-train.js --all-review             # every ticket in `review`
 *   node scripts/review-train.js --branch 38c1273^2=GL-006 --branch 46e0fa2^2=GL-007 \
 *        --base 38c1273^1                                  # replay already-merged work
 *
 * Options:
 *   --base <ref>            what the trains merges onto (default: staging)
 *   --years 2026,2027       years to render whole (default: this year and next)
 *   --services a,b          default vespers,vigil,matins,liturgy
 *   --translations a,b      default base,st-john-damascus-tyler
 *   --fields a,b            render-diff fields (default: all)
 *   --walk all|unexplained|none
 *                           re-render merge by merge to pin each changed date
 *                           on the branch that changed it (default: all;
 *                           unexplained = only dates no ticket names, which
 *                           credits a date two tickets name to BOTH)
 *   --no-tests              skip each ticket's tests and the falsification
 *   --checks "cmd;cmd"      repo-wide checks run once on the merged train
 *                           (default: drift:check, the four DB drift guards and
 *                           the provenance ratchet). A command containing
 *                           {http} gets a server of its own, booted in that
 *                           worktree for the one check: {http} is its URL.
 *   --allow-busy            run although agents, servers or tests are running
 *                           (the numbers are then NOT a measurement)
 *   --keep                  keep the worktrees and print their paths
 *   --out <dir>             report folder (default: reviews/train-<stamp>/,
 *                           which is gitignored)
 *
 * Why: the agent-review skill checked one branch at a time: a trial merge,
 * two servers, a whole-year render, a push and a CI run per ticket. On
 * 2026-12-17 nine tickets took about 2.5 h and eight staging pushes, and three
 * integration problems (a port clash, a fixture naming a row another branch
 * split, a provenance baseline) only showed up after a push. A train merges
 * every branch once, renders the year once, and finds those before anything
 * lands.
 *
 * What it does (all in throwaway worktrees; it never touches staging, never
 * merges into a real branch, never pushes, never changes a ticket):
 *   1. Merges each branch in order onto <base> (--no-ff). A conflicting branch
 *      is aborted and reported CONFLICT; the train goes on without it.
 *   2. Per branch: changed files, red-flag paths, migrations, and
 *      scripts/baseline-growth.js against the ticket.
 *   3. scripts/db-merge.sh once on the merged train, then the Raphaela parish
 *      layer rebuilt if the train's stichera made it stale (the corpus is
 *      linked in from the main checkout; db-merge alone cannot rebuild in a
 *      worktree, and a stale layer detaches Tyler's overrides: false Tyler
 *      render changes). Every later reset of a worktree (checkout --force puts
 *      back the committed, unmigrated oca.db) re-runs both.
 *   4. Two servers (<base> and the train); one whole-year render diff.
 *   5. Attribution. The walk re-renders the changed dates after each merge to
 *      find the branch that actually changed them. Without it (--walk none, or
 *      a date --walk unexplained skips) a changed date belongs to every ticket
 *      that names it (ISO or MM-DD anywhere in the ticket; Vespers/Vigil also
 *      ±1 day for the eve shift).
 *   5b. The repo-wide checks, once, on the merged train. drift:check is what
 *      caught GL-011 on 2026-12-17: its DELETE was written before staging split
 *      the row it targeted, and the other half stayed behind. The provenance
 *      ratchet is what CI caught after GL-135 merged (2026-12-21): deleting
 *      mis-keyed rows sent 06-22 to the General Menaion, and no train check
 *      measured it, because it needs a server ({http} above).
 *   6. Per ticket: its added/changed test files, run one at a time on the
 *      train; then the falsification: its source files and migrations taken
 *      back out, the same tests MUST fail; then restored.
 *   7. Writes train-report.md (one section per ticket) and train-report.json.
 *
 * It does NOT judge. The report is evidence for the reviewer, who still reads
 * each ticket's "Done when" against it and decides MERGE / CHANGES / BLOCK.
 *
 * Exit: 0 report written (read it; a CONFLICT or a failed test is in it),
 *       2 usage, precondition or infrastructure error.
 */

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { execFileSync, spawn, spawnSync } = require('node:child_process');

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const COMMON = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
const MAIN = path.dirname(COMMON);                       // the main checkout
const RENDER_DIFF = path.join(ROOT, '.claude/skills/agent-review/render-diff.js');
const { reviewTier, antiochianLive } = require('./lib/review-tier');
const ISSUES = path.join(MAIN, '.dg/issues');             // the LIVE dg space

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const optAll = n => argv.flatMap((a, i) => (a === n ? [argv[i + 1]] : []));
const flag = n => argv.includes(n);
const VALUED = new Set(['--base', '--years', '--services', '--translations', '--fields', '--walk', '--out', '--branch', '--checks']);
const positional = argv.filter((a, i) => !a.startsWith('--') && !VALUED.has(argv[i - 1]));

function die(msg) { console.error(`review-train: ${msg}`); process.exit(2); }

const thisYear = new Date().getFullYear();
const base = opt('--base', 'staging');
const years = opt('--years', `${thisYear},${thisYear + 1}`).split(',').map(Number);
const services = opt('--services', 'vespers,vigil,matins,liturgy').split(',');
const translations = opt('--translations', 'base,st-john-damascus-tyler').split(',');
const fields = opt('--fields', null);
const walk = opt('--walk', 'all');
if (!['unexplained', 'all', 'none'].includes(walk)) die(`--walk must be unexplained, all or none`);
const runTests = !flag('--no-tests');
const checks = opt('--checks', 'npm run drift:check;npm run audit:plural-address;npm run audit:glory-theotokion;' +
  'npm run audit:movable-projection;npm run audit:paschal-commemorations;' +
  'npm run -s audit:provenance:check -- --http {http}').split(';').map(c => c.trim()).filter(Boolean);
const keep = flag('--keep');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve(opt('--out', path.join(MAIN, 'reviews', `train-${stamp}`)));

// ---------- helpers ----------
const git = (args, cwd = ROOT, opts = {}) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
const gitOk = (args, cwd) => spawnSync('git', args, { cwd, encoding: 'utf8' });
const log = m => console.log(`review-train: ${m}`);

function readTicket(id) {
  const file = path.join(ISSUES, `${id}.md`);
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  const fm = (text.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
  const field = k => ((fm.match(new RegExp(`^${k}:\\s*"?(.*?)"?\\s*$`, 'm')) || [])[1] || '').trim();
  const body = text.slice(fm ? fm.length + 8 : 0);
  const doneWhen = (body.match(/## Done when\n([\s\S]*?)(?=\n## |\n### |$)/) || [])[1] || '';
  const labels = [...((fm.match(/^labels:\n((?:\s+- .*\n?)*)/m) || [])[1] || '').matchAll(/- (\S+)/g)].map(m => m[1]);
  return { id, file, text, body, title: field('title'), status: field('status'), branch: field('branch'), labels, doneWhen: doneWhen.trim() };
}

/** Every date a ticket names, expanded over the rendered years. */
function ticketDates(t) {
  const out = new Set();
  // Drop comment headers ("@ 2026-12-18T01:09") and ISO timestamps: those are
  // when someone wrote, not which service is wrong.
  const body = t.body.replace(/@ \d{4}-\d\d-\d\dT[\d:.]+Z?/g, '').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z?/g, '');
  for (const m of body.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) out.add(`${m[1]}-${m[2]}-${m[3]}`);
  const noIso = body.replace(/\b20\d\d-\d\d-\d\d\b/g, '');
  for (const m of noIso.matchAll(/(?<![\w-])(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?![\w-])/g)) {
    for (const y of years) out.add(`${y}-${m[1]}-${m[2]}`);
  }
  return out;
}

const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function names(t, d, s) {
  if (t.dates.has(d)) return true;
  return (s === 'vespers' || s === 'vigil') && (t.dates.has(shift(d, 1)) || t.dates.has(shift(d, -1)));
}

const RED_FLAGS = [
  [/^storage\/oca\.db$/, 'commits the binary DB'],
  [/^\.claude\//, '.claude/'], [/^\.githooks\//, '.githooks/'], [/^\.dg\//, '.dg/'],
  [/^package(-lock)?\.json$/, 'package*.json'],
  [/^audit\/.*-baseline\.json$/, 'an audit baseline'],
  [/^audit\/(known-issues|judge-known-divergences)\.json$/, 'an audit allow-list'],
  [/snapshot/i, 'a snapshot file'],
];

function freePort(from) {
  return new Promise(resolve => {
    const tryPort = p => {
      const srv = net.createServer().once('error', () => tryPort(p + 1))
        .once('listening', () => srv.close(() => resolve(p))).listen(p, '127.0.0.1');
    };
    tryPort(from);
  });
}

const servers = [];
async function bootServer(cwd, label) {
  const port = await freePort(5101 + servers.length * 7);
  const logFile = path.join(outDir, `server-${label}-${port}.log`);
  const child = spawn('node', ['server.js', '--port', String(port)], {
    cwd, stdio: ['ignore', fs.openSync(logFile, 'w'), fs.openSync(logFile, 'a')],
  });
  servers.push(child);
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server ${label} exited; see ${logFile}`);
    try { if ((await fetch(url + '/healthz')).ok) return { url, child }; } catch { /* booting */ }
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error(`server ${label} did not answer /healthz in 120 s; see ${logFile}`);
}
async function stopServer(s) {
  if (!s || s.child.exitCode !== null) return;
  s.child.kill('SIGTERM');
  await new Promise(r => { s.child.once('exit', r); setTimeout(r, 5000); });
}

function renderDiff(before, after, extra) {
  const args = [RENDER_DIFF, '--before', before, '--after', after,
    '--services', services.join(','), '--translations', translations.join(','), '--json', ...extra];
  if (fields) args.push('--fields', fields);
  const r = spawnSync('node', args, { encoding: 'utf8', maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`render-diff failed: ${r.stderr.slice(-500)}`);
  return JSON.parse(r.stdout);
}

// The Raphaela corpus is gitignored, so only the main checkout has it. Linked
// into each review worktree (under the ignored corpus/ dir, so git never sees
// it), the train can rebuild Tyler's parish layer the way the services lane's
// db-merge does after a merge.
const RAPHAELA_CORPUS = path.join(MAIN, 'reference/raphaela/corpus/txt');
const RAPHAELA_BUILD = 'scripts/menaion-ingest/raphaela-parish-build.js';
const RAPHAELA_LAYER = 'variable-sources/parish-texts/raphaela-menaion.json';
const RAPHAELA_PARISH = 'st-john-damascus-tyler';

const worktrees = [];
function addWorktree(name, ref) {
  const dir = path.join(path.dirname(MAIN), '.review-worktrees', `${stamp}-${name}`);
  git(['worktree', 'add', '--detach', dir, ref], MAIN);
  fs.symlinkSync(path.join(MAIN, 'node_modules'), path.join(dir, 'node_modules'));
  if (fs.existsSync(RAPHAELA_CORPUS)) {
    fs.mkdirSync(path.join(dir, 'reference/raphaela/corpus'), { recursive: true });
    fs.symlinkSync(RAPHAELA_CORPUS, path.join(dir, 'reference/raphaela/corpus/txt'));
  }
  worktrees.push(dir);
  return dir;
}

/** Rebuild the Raphaela layer if this checkout's DB made it stale. */
const raphaela = {};                                     // dir -> last state
function syncRaphaela(dir) {
  if (!fs.existsSync(path.join(dir, RAPHAELA_BUILD))) return (raphaela[dir] = 'no builder on this commit');
  const c = spawnSync('node', [RAPHAELA_BUILD, '--check'], { cwd: dir, encoding: 'utf8' });
  if (c.status === 0) return (raphaela[dir] = 'current');
  if (c.status === 3) return (raphaela[dir] = 'NOT REBUILT (no corpus)');
  if (c.status !== 1) throw new Error(`${RAPHAELA_BUILD} --check exited ${c.status} in ${dir}:\n${c.stdout}${c.stderr}`);
  const b = spawnSync('node', [RAPHAELA_BUILD], { cwd: dir, encoding: 'utf8' });
  if (b.status !== 0) throw new Error(`Raphaela rebuild failed in ${dir}:\n${b.stdout}${b.stderr}`);
  return (raphaela[dir] = 'rebuilt');
}

/** Migrations (db-merge.sh), then the Raphaela layer. */
function dbMerge(dir) {
  const r = spawnSync('scripts/db-merge.sh', [], { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`db-merge.sh failed in ${dir}:\n${r.stdout}${r.stderr}`);
  return `${r.stdout}review-train: Raphaela layer ${syncRaphaela(dir)}.\n`;
}
function checkoutDetached(dir, ref) {
  for (const f of ['storage/oca.db-wal', 'storage/oca.db-shm']) fs.rmSync(path.join(dir, f), { force: true });
  git(['checkout', '--force', '--detach', ref], dir);
  git(['clean', '-fdq', '--', 'storage/migrations'], dir);
}
/**
 * Back to `ref` AND its derived state. checkout --force restores the TRACKED
 * oca.db to the commit's copy, which has none of the train's migrations (and
 * the committed Raphaela layer), so every reset must re-run dbMerge: on
 * 2026-12-18 a reset after GL-009 (no migrations) left GL-034's contract test
 * running on an unmigrated DB, a false FAIL.
 */
function resetTo(dir, ref) {
  checkoutDetached(dir, ref);
  return dbMerge(dir);
}

// A check whose command holds {http} gets its own server in `dir`, for that
// check only (the provenance ratchet renders a whole year over HTTP).
async function runCheck(cmd, dir) {
  const t0 = Date.now();
  let srv = null, run = cmd;
  if (cmd.includes('{http}')) {
    srv = await bootServer(dir, `check-${path.basename(dir)}`);
    run = cmd.split('{http}').join(srv.url);
  }
  let r;
  try {
    r = spawnSync('sh', ['-c', run], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 15 * 60 * 1000 });
  } finally {
    await stopServer(srv);
  }
  const out = (r.stdout || '') + (r.stderr || '');
  // Lines that report something; drop npm banners, timings and "clean" lines.
  const lines = out.split('\n').map(l => l.trim())
    .filter(l => l && !/^>|clean|^\d+(\.\d+)?\s*m?s$|duration/i.test(l));
  return { cmd, pass: r.status === 0, seconds: Math.round((Date.now() - t0) / 1000), lines };
}

function runTestFiles(dir, files) {
  return files.map(f => {
    const t0 = Date.now();
    const r = spawnSync('node', ['--require', './test/_shared/server-stderr-tap.js', '--test', f],
      { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 15 * 60 * 1000 });
    const out = (r.stdout || '') + (r.stderr || '');
    const summary = (out.match(/ℹ (tests|pass|fail) \d+/g) || []).join(', ');
    return { file: f, pass: r.status === 0, seconds: Math.round((Date.now() - t0) / 1000), summary, tail: out.split('\n').slice(-25).join('\n') };
  });
}

// ---------- main ----------
async function main() {
  // Which branches.
  let trains = [];
  for (const spec of optAll('--branch')) {
    const [ref, id] = spec.split('=');
    trains.push({ ref, id: id || ref });
  }
  let ids = positional;
  if (flag('--all-review')) {
    ids = fs.readdirSync(ISSUES).filter(f => /\.md$/.test(f)).map(f => f.replace(/\.md$/, ''))
      .filter(id => (readTicket(id) || {}).status === 'review').sort();
  }
  for (const id of ids) trains.push({ id, ref: null });
  if (!trains.length) die('name tickets (GL-046 GL-047), --all-review, or --branch <ref>=<ID>. --help: read the header.');

  for (const tr of trains) {
    tr.ticket = readTicket(tr.id);
    if (!tr.ref) {
      if (!tr.ticket) die(`${tr.id}: no ${path.join(ISSUES, tr.id + '.md')}`);
      if (tr.ticket.status !== 'review') die(`${tr.id} is ${tr.ticket.status || 'no status'}, not review. A claimed ticket is still being worked.`);
      tr.ref = tr.ticket.branch || `agent/${tr.id.toLowerCase()}`;
    }
    if (gitOk(['rev-parse', '--verify', '--quiet', `${tr.ref}^{commit}`], MAIN).status !== 0) die(`${tr.id}: no commit ${tr.ref}`);
    tr.sha = git(['rev-parse', `${tr.ref}^{commit}`], MAIN);
    tr.dates = tr.ticket ? ticketDates(tr.ticket) : new Set();
  }
  const baseSha = git(['rev-parse', `${base}^{commit}`], MAIN);

  // Quiet machine.
  const busy = spawnSync('pgrep', ['-fl', 'claude -p|node .*server.js|--test'], { encoding: 'utf8' }).stdout.trim();
  if (busy && !flag('--allow-busy')) {
    die(`the machine is not quiet (agents, servers or tests are running):\n${busy}\n` +
      `Wait, stop pickup (dg pickup stop), or pass --allow-busy (then the report says it is not a measurement).`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const report = { base, baseSha, years, services, translations, walk, busy: busy || null, started: new Date().toISOString(), tickets: [] };
  log(`${trains.length} branch(es) onto ${base} (${baseSha.slice(0, 7)}); report in ${outDir}`);

  // 1-2. Merge each branch onto the train.
  const TRAIN = addWorktree('train', baseSha);
  let prev = baseSha;
  for (const tr of trains) {
    const files = git(['diff', '--name-only', `${baseSha}...${tr.sha}`], MAIN).split('\n').filter(Boolean);
    tr.files = files;
    tr.redFlags = files.flatMap(f => RED_FLAGS.filter(([re]) => re.test(f)).map(([, why]) => `${f} (${why})`));
    tr.migrations = files.filter(f => /^storage\/migrations\/.*\.sql$/.test(f));
    tr.sources = files.filter(f => !/^test\//.test(f) && !/^\.dg\//.test(f) && !/^docs\//.test(f) && !/\.md$/.test(f)
      && !/^storage\/(oca\.db|migrations\/)/.test(f) && !/^audit\/.*\.json$/.test(f));
    tr.behind = git(['rev-list', '--count', `${tr.sha}..${baseSha}`], MAIN);

    if (tr.ticket) {
      // From this script's own checkout: an older base may not have the script.
      const bg = spawnSync('node', [path.join(__dirname, 'baseline-growth.js'), '--head', tr.sha, '--ticket', tr.ticket.file],
        { cwd: MAIN, encoding: 'utf8' });
      tr.baselineGrowth = { exit: bg.status, out: (bg.stdout + bg.stderr).trim() };
    }

    const m = gitOk(['merge', '--no-ff', '--no-edit', '-m', `train: ${tr.id}`, tr.sha], TRAIN);
    if (m.status !== 0) {
      tr.merge = 'CONFLICT';
      tr.conflicts = git(['diff', '--name-only', '--diff-filter=U'], TRAIN).split('\n').filter(Boolean);
      gitOk(['merge', '--abort'], TRAIN);
      log(`${tr.id}: CONFLICT (${tr.conflicts.join(', ')}); continuing without it`);
      continue;
    }
    tr.merge = 'clean';
    tr.prevSha = prev;
    tr.trainSha = git(['rev-parse', 'HEAD'], TRAIN);
    prev = tr.trainSha;
    log(`${tr.id}: merged (${files.length} files${tr.migrations.length ? `, ${tr.migrations.length} migration(s)` : ''})`);
  }
  const merged = trains.filter(t => t.merge === 'clean');
  if (!merged.length) { writeReport(report, trains); return; }

  // 3. DB.
  report.dbMerge = dbMerge(TRAIN).trim().split('\n').slice(-7).join('\n');
  report.raphaela = raphaela[TRAIN];

  // 4. One whole-year render diff.
  const BEFORE = addWorktree('before', baseSha);
  dbMerge(BEFORE);            // the same derived state as the train, so only the merges differ
  report.raphaelaBase = raphaela[BEFORE];
  // The same repo-wide checks on the base first, so the train's report shows
  // only what the merges ADDED (a check can already fail on staging).
  const baseChecks = [];
  for (const cmd of checks) baseChecks.push(await runCheck(cmd, BEFORE));
  let sB = await bootServer(BEFORE, 'before');
  let sA = await bootServer(TRAIN, 'train');
  const all = [];
  for (const y of years) {
    log(`rendering ${y} (${services.join(',')} × ${translations.join(',')}) on both servers...`);
    const r = renderDiff(sB.url, sA.url, ['--from', `${y}-01-01`, '--to', `${y}-12-31`]);
    all.push(...r.changed);
    report[`renders${y}`] = r.summary.renders;
  }
  log(`${all.length} render(s) changed on ${new Set(all.map(c => c.d)).size} date(s)`);

  // 5. Attribution.
  for (const c of all) {
    c.namedBy = merged.filter(t => names(t, c.d, c.s)).map(t => t.id);
    c.changedBy = null;
  }
  const toWalk = walk === 'none' ? [] : [...new Set(all.filter(c => walk === 'all' || !c.namedBy.length).map(c => c.d))].sort();
  for (const c of all) c.walked = toWalk.includes(c.d) && merged.length > 1;
  if (toWalk.length && merged.length > 1) {
    log(`walking ${merged.length} merges over ${toWalk.length} date(s) to find which branch changed them...`);
    // `sB` serves the base; step k serves the train after merge k, alternating
    // between two worktrees so the previous step's server stays up to diff against.
    const STEP = [BEFORE, addWorktree('step', baseSha)];
    let prevSrv = sB;
    await stopServer(sA);
    for (let k = 0; k < merged.length; k++) {
      const dir = STEP[(k + 1) % 2];
      resetTo(dir, merged[k].trainSha);
      const cur = await bootServer(dir, `step${k + 1}`);
      const r = renderDiff(prevSrv.url, cur.url, ['--dates', toWalk.join(',')]);
      for (const ch of r.changed) {
        for (const c of all) if (c.d === ch.d && c.s === ch.s && c.t === ch.t) {
          c.changedBy = [...(c.changedBy || []), merged[k].id];
          (c.stepChanges = c.stepChanges || {})[merged[k].id] = ch.changes;   // what THIS merge changed
        }
      }
      await stopServer(prevSrv);
      prevSrv = cur;
    }
    await stopServer(prevSrv);
  } else {
    // One branch: base -> train IS that branch, every change is its own.
    if (merged.length === 1) for (const c of all) c.changedBy = [merged[0].id];
    await stopServer(sB); await stopServer(sA);
  }
  // Without the Raphaela layer rebuilt, a Tyler render that changed may only
  // be the parish overrides detaching from re-authored base rows.
  const raphaelaStale = [report.raphaela, report.raphaelaBase].some(s => /NOT REBUILT/.test(s || ''));
  for (const c of all) if (raphaelaStale && c.t === RAPHAELA_PARISH) c.raphaelaCaveat = true;
  report.changed = all.map(({ d, s, t, path: p, changes, namedBy, changedBy, walked, stepChanges, raphaelaCaveat }) =>
    ({ d, s, t, path: p, blocks: changes.length, namedBy, changedBy, walked, stepChanges, raphaelaCaveat, changes }));

  // 5b. Repo-wide checks on the merged train.
  resetTo(TRAIN, prev);
  report.checks = [];
  for (const [i, cmd] of checks.entries()) {
    const c = await runCheck(cmd, TRAIN);
    const seen = new Set(baseChecks[i].lines);
    c.basePass = baseChecks[i].pass;
    c.newLines = c.lines.filter(l => !seen.has(l));        // output the base did not print
    c.verdict = c.pass ? 'ok' : c.newLines.length ? 'NEW' : 'same as base';
    log(`check ${c.verdict.padEnd(12)} ${cmd}`);
    delete c.lines;
    report.checks.push(c);
  }

  // 6. Tests and the falsification, one file at a time, on the merged train.
  if (runTests) {
    for (const tr of merged) {
      const tests = tr.files.filter(f => /^test\/.*\.test\.js$/.test(f) && fs.existsSync(path.join(TRAIN, f)));
      if (!tests.length) { tr.testResults = []; tr.falsification = 'no test files changed: nothing to falsify'; continue; }
      log(`${tr.id}: ${tests.length} test file(s) on the train...`);
      tr.testResults = runTestFiles(TRAIN, tests);

      // Falsify: take this branch's sources and migrations back to base.
      const srcs = tr.sources.filter(f => f !== 'storage/oca.db');
      for (const f of srcs) {
        if (gitOk(['cat-file', '-e', `${baseSha}:${f}`], TRAIN).status === 0) git(['checkout', baseSha, '--', f], TRAIN);
        else fs.rmSync(path.join(TRAIN, f), { force: true });
      }
      if (tr.migrations.length) {
        for (const f of tr.migrations) fs.rmSync(path.join(TRAIN, f), { force: true });
        git(['checkout', prev, '--', 'storage/oca.db'], TRAIN);
        for (const f of ['storage/oca.db-wal', 'storage/oca.db-shm']) fs.rmSync(path.join(TRAIN, f), { force: true });
        const mig = spawnSync('node', ['scripts/migrate.js'], { cwd: TRAIN, encoding: 'utf8' });
        if (mig.status !== 0) throw new Error(`falsification migrate failed for ${tr.id}:\n${mig.stdout}${mig.stderr}`);
      }
      if (!srcs.length && !tr.migrations.length) {
        tr.falsification = 'branch changed no source or migration: nothing to falsify';
      } else {
        const fr = runTestFiles(TRAIN, tests);
        tr.falsifyResults = fr;
        const stillPass = fr.filter(r => r.pass).map(r => r.file);
        tr.falsification = stillPass.length
          ? `WEAK: with ${tr.id}'s change removed these still PASS: ${stillPass.join(', ')}`
          : `ok: every test fails with ${tr.id}'s change removed`;
      }
      resetTo(TRAIN, prev);          // EVERY ticket: the reset drops the train's migrations
      const dirty = git(['status', '--porcelain', '--untracked-files=no'], TRAIN).split('\n')
        .filter(l => l && !/storage\/oca\.db/.test(l) && !l.endsWith(RAPHAELA_LAYER));
      if (dirty.length) throw new Error(`train not clean after falsifying ${tr.id}: ${dirty.join('; ')}`);
    }
  }

  writeReport(report, trains);
}

/** Who a changed render belongs to: the walk's answer where it walked, else the tickets that name the date. */
const owners = c => (c.walked ? c.changedBy || [] : c.changedBy || c.namedBy);

function writeReport(report, trains) {
  report.finished = new Date().toISOString();
  const changed = report.changed || [];
  // Review tier (scripts/lib/review-tier.js): light = cannot reach anyone yet.
  const live = antiochianLive(MAIN);
  const orphanCount = changed.filter(c => !owners(c).length).length;
  const newChecks = (report.checks || []).filter(c => c.verdict === 'NEW').length;
  for (const t of trains) {
    const tierIn = { labels: t.ticket ? t.ticket.labels : [], merge: t.merge, redFlags: t.redFlags, migrations: t.migrations,
      baselineGrowth: t.baselineGrowth, testResults: t.testResults, falsification: t.falsification, files: t.files };
    Object.assign(t, reviewTier(tierIn, { live, renderChanges: changed.filter(c => owners(c).includes(t.id)).length,
      orphanChanges: orphanCount, newCheckFailures: newChecks }));
  }
  report.tickets = trains.map(t => ({
    id: t.id, ref: t.ref, sha: t.sha, title: t.ticket ? t.ticket.title : '', merge: t.merge, conflicts: t.conflicts,
    behindBase: t.behind, files: t.files, redFlags: t.redFlags, migrations: t.migrations,
    baselineGrowth: t.baselineGrowth, tests: t.testResults, falsification: t.falsification, falsifyResults: t.falsifyResults,
    datesNamed: [...t.dates].sort(), tier: t.tier, tierWhy: t.why,
  }));
  fs.writeFileSync(path.join(outDir, 'train-report.json'), JSON.stringify(report, null, 2));

  const L = [];
  L.push(`# Review train ${report.started.slice(0, 16)}`, '');
  L.push(`Base \`${report.base}\` (${report.baseSha.slice(0, 7)}). Years ${report.years.join(', ')}; ${report.services.join(', ')} × ${report.translations.join(', ')}.`);
  if (report.busy) L.push('', `**NOT A MEASUREMENT:** run with --allow-busy while these ran:`, '```', report.busy, '```');
  if (report.raphaela) L.push('', `Raphaela parish layer: train ${report.raphaela}, base ${report.raphaelaBase || '-'}.` +
    (changed.some(c => c.raphaelaCaveat) ? ` **${RAPHAELA_PARISH} render changes are marked "Raphaela not rebuilt: not evidence"**: ` +
      'without the corpus the layer could not be rebuilt, so a changed stichera row detaches its parish override and the render falls back to base text.' : ''));
  L.push('', '| Ticket | Tier | Merge | Files | Red flags | Migrations | Baseline growth | Tests | Falsification | Changed dates (named / other) |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const t of trains) {
    const mine = changed.filter(c => owners(c).includes(t.id));
    const named = new Set(mine.filter(c => c.namedBy.includes(t.id)).map(c => c.d));
    const other = new Set(mine.filter(c => !c.namedBy.includes(t.id)).map(c => c.d));
    const tests = t.testResults ? (t.testResults.length ? `${t.testResults.filter(r => r.pass).length}/${t.testResults.length} pass` : 'none') : '-';
    L.push(`| ${t.id} | ${t.tier} | ${t.merge || '-'} | ${(t.files || []).length} | ${(t.redFlags || []).length || ''} | ${(t.migrations || []).length || ''} | ` +
      `${t.baselineGrowth ? (t.baselineGrowth.exit === 0 ? 'ok' : `exit ${t.baselineGrowth.exit}`) : '-'} | ${tests} | ` +
      `${t.falsification ? t.falsification.split(':')[0] : '-'} | ${named.size} / ${other.size} |`);
  }
  if (report.checks) {
    L.push('', '**Repo-wide checks on the merged train** (vs. the same check on the base): ' +
      report.checks.map(c => `${c.verdict === 'NEW' ? '**NEW FAILURE**' : c.verdict} \`${c.cmd}\``).join(' · '));
    for (const c of report.checks.filter(c => c.verdict === 'NEW')) {
      L.push('', `\`${c.cmd}\`: lines the base did not print (check which ticket's paths or rows they name):`, '```', ...c.newLines.slice(0, 40), '```');
    }
  }
  const orphan = changed.filter(c => !owners(c).length);
  if (orphan.length) L.push('', `**${new Set(orphan.map(c => c.d)).size} changed date(s) no single merge explains** ` +
    `(no ticket names them and no walk ran, or the walk saw no step change them: an interaction between branches): ` +
    [...new Set(orphan.map(c => c.d))].join(', '));

  for (const t of trains) {
    const title = t.ticket ? t.ticket.title : '';
    L.push('', `## ${t.id}: ${title || t.ref}`, '');
    L.push(`Branch \`${t.ref}\` (${(t.sha || '').slice(0, 7)}), ${t.behind || 0} commit(s) behind ${report.base}. Merge: **${t.merge}**${t.conflicts ? ` (${t.conflicts.join(', ')})` : ''}.`);
    L.push('', t.tier === 'light'
      ? '**Review tier: LIGHT** (cannot reach anyone yet; questions of Antiochian practice may be deferred to the turn-on review, GL-070; `mark <ID> MERGE --light`).'
      : `**Review tier: full**: ${t.why.join('; ')}.`);
    if (t.ticket && t.ticket.doneWhen) L.push('', '**Done when** (from the ticket; check each against the evidence below):', '', t.ticket.doneWhen);
    if (t.redFlags && t.redFlags.length) L.push('', '**Red-flag paths:**', ...t.redFlags.map(f => `- ${f}`));
    if (t.migrations && t.migrations.length) L.push('', '**Migrations:** ' + t.migrations.join(', '));
    if (t.baselineGrowth) L.push('', `**Baseline growth** (exit ${t.baselineGrowth.exit}):`, '```', t.baselineGrowth.out || '(none)', '```');
    if (t.testResults) {
      L.push('', '**Tests on the train:**');
      for (const r of t.testResults) L.push(`- ${r.pass ? 'PASS' : '**FAIL**'} ${r.file} (${r.seconds}s; ${r.summary})`);
      if (!t.testResults.length) L.push('- none changed');
      L.push('', `**Falsification:** ${t.falsification}`);
      for (const r of t.testResults.filter(r => !r.pass)) L.push('', `\`${r.file}\` tail:`, '```', r.tail, '```');
    }
    const mine = changed.filter(c => owners(c).includes(t.id));
    const byDate = {};
    for (const c of mine) (byDate[c.d] = byDate[c.d] || []).push(c);
    L.push('', `**Render changes:** ${mine.length} render(s) on ${Object.keys(byDate).length} date(s).`);
    for (const [d, cs] of Object.entries(byDate).sort()) {
      const inTicket = cs[0].namedBy.includes(t.id);
      const own = c => (c.stepChanges && c.stepChanges[t.id]) || c.changes;   // this branch's step, else base→train
      L.push(`- ${d}${inTicket ? '' : ' **(not named in the ticket)**'}: ` + cs.map(c => `${c.s}/${c.t} ${own(c).length} block(s)` +
        (c.raphaelaCaveat ? ' (Raphaela not rebuilt: not evidence)' : '')).join(', '));
      for (const c of cs) for (const ch of own(c).slice(0, 12)) {
        if (ch.kind === 'changed') L.push(`  - ~ ${c.s}/${c.t} ${ch.block}: ` + Object.entries(ch.diffs).map(([f, [a, b]]) => `${f} ${JSON.stringify(String(a ?? '').slice(0, 60))} → ${JSON.stringify(String(b ?? '').slice(0, 60))}`).join(' | '));
        else if (ch.kind !== 'error') L.push(`  - ${ch.kind === 'added' ? '+' : '-'} ${c.s}/${c.t} ${ch.block} ${String((ch.before || ch.after || {}).label || '').slice(0, 60)}`);
      }
    }
  }

  const ok = trains.filter(t => t.merge === 'clean');
  if (ok.length) {
    L.push('', '## To land the approved ones (main checkout, staging, in this order)', '', '```bash');
    for (const t of ok) L.push(`git merge --no-ff --no-commit ${t.ref} && scripts/db-merge.sh && git commit -m "Merge ${t.ref}: ${((t.ticket && t.ticket.title) || '').replace(/"/g, "'")} (${t.id})"`);
    L.push('# then: dg issue complete <ID> --commit <merge sha> for each, ONE chore(dg) commit, ONE push (agent-review Step 5)', '```');
  }
  fs.writeFileSync(path.join(outDir, 'train-report.md'), L.join('\n') + '\n');
  log(`report: ${path.join(outDir, 'train-report.md')}`);
}

async function cleanup() {
  for (const s of servers) if (s.exitCode === null) s.kill('SIGTERM');
  await new Promise(r => setTimeout(r, 1500));
  if (keep) { log(`kept worktrees:\n  ${worktrees.join('\n  ')}`); return; }
  for (const w of worktrees) spawnSync('git', ['worktree', 'remove', '--force', w], { cwd: MAIN });
  spawnSync('git', ['worktree', 'prune'], { cwd: MAIN });
}

process.on('SIGINT', () => { cleanup().then(() => process.exit(130)); });
main().then(cleanup).catch(async e => {
  console.error(`review-train: FAILED — ${e.stack || e.message}`);
  await cleanup();
  process.exit(2);
});
