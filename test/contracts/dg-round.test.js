'use strict';

// Contract: the dg round reviews before it builds, and resolves only the
// conflicts it may (scripts/dg-round.js, lib/round-phase.js, lib/round-resolve.js).
// The CLI cases run the real script in a throwaway repo with a stand-in `dg`
// and `pgrep`; nothing here reads or changes this repo's board.
//
// INV-1  open review work is never held by Ready tickets: DRAIN, then review.
// INV-2  a review phase never starts while an agent or another lane runs.
// INV-3  parked tickets always come back: fill / resume, never IDLE.
// INV-4  drain parks only agent-ok Ready tickets, remembers them, and resume
//        restores exactly those a human has not moved.
// INV-5  a branch the train dropped is not recorded as measured.
// INV-6  resolve moves the branch only when nothing but the conflicting files
//        changed, no marker is left, and the tests pass.
// INV-7  a conflict outside the round's reach becomes CHANGES, branch untouched.
// INV-9  one round at a time: while a round's claim is live, nothing without
//        its code changes the board; a dead round's claim can be taken over.
// INV-10 a dead pickup worker is STALLED, never BUILDING: it is reported even
//        beside a busy machine, once per stall, and never holds a review back.
// INV-8  a ticket's NOTES.md entry never conflicts with a sibling's.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { decidePhase } = require('../../scripts/lib/round-phase');
const { tooHard, hasMarkers } = require('../../scripts/lib/round-resolve');

const REPO = path.resolve(__dirname, '../..');
const Q = o => ({ ready: 0, claimed: 0, agents: false, busy: false, pickup: true, actionable: 0, unpushed: 0,
  conflicted: 0, unmeasured: 0, unjudged: 0, blocked: 0, parked: 0, eligible: 0, ...o });
const REVIEW = [['actionable', 'ACT'], ['unpushed', 'ACT'], ['conflicted', 'RESOLVE'], ['unmeasured', 'MEASURE'], ['unjudged', 'JUDGE']];

for (const [k, phase] of REVIEW) {
  test(`INV-1/2: ${k} -> ${phase} when quiet; drained first; never beside other work`, () => {
    assert.equal(decidePhase(Q({ [k]: 1 })), phase);
    assert.equal(decidePhase(Q({ [k]: 1, parked: 3, eligible: 2 })), phase, 'parked and eligible tickets wait');
    assert.equal(decidePhase(Q({ [k]: 1, ready: 7 })), 'DRAIN');
    assert.equal(decidePhase(Q({ [k]: 1, claimed: 1 })), 'DRAIN');
    assert.equal(decidePhase(Q({ [k]: 1, agents: true, busy: true })), 'DRAIN');
    assert.equal(decidePhase(Q({ [k]: 1, busy: true })), 'BUSY');
  });
}
test('review order: land, then resolve, then measure, then judge', () => {
  const all = { actionable: 1, conflicted: 1, unmeasured: 1, unjudged: 1 };
  const seen = [];
  for (const k of Object.keys(all)) { seen.push(decidePhase(Q(all))); all[k] = 0; }
  assert.deepEqual(seen, ['ACT', 'RESOLVE', 'MEASURE', 'JUDGE']);
});
test('INV-3 and the no-review phases', () => {
  const cases = [
    [{ parked: 1 }, 'RESUME'], [{ parked: 1, eligible: 1 }, 'FILL'], [{ parked: 1, eligible: 1, pickup: false }, 'RESUME'],
    [{ parked: 1, eligible: 1, blocked: 4 }, 'RESUME'], [{ parked: 1, ready: 2, claimed: 1 }, 'RESUME'],
    [{ eligible: 1 }, 'FILL'], [{ eligible: 1, ready: 1, claimed: 2 }, 'FILL'], [{ eligible: 1, ready: 2 }, 'BUILDING'],
    [{ eligible: 1, pickup: false }, 'FILL-NO-PICKUP'], [{ eligible: 1, blocked: 4 }, 'WAITING'],
    [{ eligible: 1, busy: true }, 'BUSY'], [{ claimed: 1 }, 'BUILDING'],
    [{ claimed: 1, pickup: false }, 'STALLED'], [{ ready: 3, pickup: false }, 'STALLED'], [{ ready: 3, claimed: 2, pickup: false, busy: true, blocked: 1 }, 'STALLED'],
    [{ claimed: 1, agents: true, busy: true, pickup: false }, 'BUILDING'], [{ ready: 1, parked: 1, pickup: false }, 'RESUME'],
    [{ claimed: 1, unmeasured: 1, pickup: false }, 'MEASURE'], [{ claimed: 1, unmeasured: 1, agents: true, pickup: false }, 'DRAIN'], [{ agents: true, busy: true }, 'BUILDING'],
    [{ blocked: 1 }, 'WAITING'], [{}, 'IDLE'],
  ];
  for (const [q, want] of cases) assert.equal(decidePhase(Q(q)), want, JSON.stringify(q));
});

test('INV-7: what the round may resolve', () => {
  for (const ok of ['test/contracts/a.test.js', 'server-lib/x.js', 'fixed-texts/translations/antiochian/manifest.json']) assert.equal(tooHard([ok]), null, ok);
  for (const no of ['storage/oca.db', 'storage/migrations/x.sql', 'audit/p-baseline.json', 'data/x.json', 'variable-sources/octoechos.json',
    'fixed-texts/liturgy-fixed.json', 'fixed-texts/translations/st-john-damascus-tyler/liturgy-fixed.json', '.githooks/pre-push',
    '.github/workflows/ci.yml', '.claude/settings.json', 'package.json', 'package-lock.json']) assert.ok(tooHard([no]), no);
  assert.ok(tooHard([]));
  assert.equal(tooHard(['a', 'b', 'c', 'd', 'e']), null);
  assert.ok(tooHard(['a', 'b', 'c', 'd', 'e', 'f']));
  assert.ok(tooHard(['a.js'], ['a.js']), 'deleted on one side');
});
test('markers: every kind is seen, prose is not', () => {
  for (const m of ['<<<<<<< HEAD', '=======', '>>>>>>> abc', '||||||| base']) assert.ok(hasMarkers(`a\n${m}\nb`), m);
  assert.ok(!hasMarkers('a\n========\n== b\n'));
});

// ---------- the CLI in a throwaway repo ----------
function sandbox(t) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-round-'));
  t.after(() => fs.rmSync(top, { recursive: true, force: true }));
  const dir = path.join(top, 'repo');
  const bin = path.join(top, 'bin');
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  for (const k of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX)$/.test(k) || k === 'NODE_TEST_CONTEXT') delete env[k];
  const put = (f, s, mode) => { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); if (mode) fs.chmodSync(p, mode); };
  const git = (...a) => execFileSync('git', a, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'pgrep'), '#!/bin/sh\ncase "$2" in "dg pickup") cat "$(dirname "$0")/worker";; esac\n', { mode: 0o755 });
  const worker = s => fs.writeFileSync(path.join(bin, 'worker'), s);
  worker('1 node /x/bin/dg pickup --labels agent-ok\n');
  fs.writeFileSync(path.join(bin, 'dg'), `#!/usr/bin/env node
const fs=require('fs');const [,,g,c,id,to]=process.argv;const f='.dg/issues/'+id+'.md';
if(c==='show')console.log(JSON.stringify({}));
if(c==='move'||c==='prepare'){const s=fs.readFileSync(f,'utf8');fs.writeFileSync(f,s.replace(/^status: .*$/m,'status: '+(c==='move'?to:'ready')));}
if(c==='comment')fs.appendFileSync('comments.log',id+': '+to+'\\n');
`, { mode: 0o755 });
  for (const f of ['scripts/dg-round.js', 'scripts/lib/round-phase.js', 'scripts/lib/round-resolve.js', 'scripts/lib/round-claim.js', 'scripts/lib/review-tier.js', '.gitattributes']) put(f, fs.readFileSync(path.join(REPO, f), 'utf8'));
  // Stand-in train: drops the tickets named in drop.txt, as the real one does.
  put('scripts/review-train.js', `const fs=require('fs'),p=require('path');const a=process.argv.slice(2);const out=a[a.indexOf('--out')+1];
fs.mkdirSync(out,{recursive:true});const drop=fs.existsSync('drop.txt')?fs.readFileSync('drop.txt','utf8'):'';
fs.writeFileSync(p.join(out,'train-report.md'),'x');
fs.writeFileSync(p.join(out,'train-report.json'),JSON.stringify({tickets:a.filter(x=>/^GL-/.test(x)).map(id=>({id,merge:drop.includes(id)?'CONFLICT':'clean'}))}));`);
  put('.gitignore', 'reviews\ncomments.log\ndrop.txt\n.dg\n');
  put('lib/a.js', "module.exports = [\n  'base',\n];\n");
  put('lib/other.js', 'module.exports = 1;\n');
  put('projects/p/NOTES.md', '# Notes\n\n## old\n- old\n');
  put('audit/x-baseline.json', '{\n  "n": 0\n}\n');
  git('init', '-q', '-b', 'staging'); git('config', 'user.email', 't@example.invalid'); git('config', 'user.name', 't');
  git('add', '-A'); git('commit', '-qm', 'base');
  const ticket = (id, status, labels = ['agent-ok'], order = id) => put(`.dg/issues/${id}.md`,
    `---\nid: ${id}\ntitle: ${id}\nstatus: ${status}\npriority: low\nlabels:\n${labels.map(l => `  - ${l}\n`).join('')}order: ${order}\n---\n`);
  const branch = (id, files) => {
    git('checkout', '-q', '-b', `agent/${id.toLowerCase()}`, 'staging~0');
    for (const [f, s] of Object.entries(files)) put(f, s);
    git('add', '-A'); git('commit', '-qm', id); git('checkout', '-q', 'staging');
  };
  const land = files => { for (const [f, s] of Object.entries(files)) put(f, s); git('add', '-A'); git('commit', '-qm', 'land'); };
  return { dir, worker, put, git, ticket, branch, land,
    round: (...a) => { const r = spawnSync('node', ['scripts/dg-round.js', ...a], { cwd: dir, env, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; },
    phase() { const r = this.round('--json'); assert.equal(r.code, 0, r.out); return JSON.parse(r.out); },
    status: id => fs.readFileSync(path.join(dir, `.dg/issues/${id}.md`), 'utf8').match(/^status: (.*)$/m)[1],
    state: () => JSON.parse(fs.readFileSync(path.join(dir, 'reviews/round-state.json'), 'utf8')),
    work: id => path.join(top, '.review-worktrees', `resolve-${id}`) };
}

test('INV-4: drain parks agent-ok Ready tickets; resume restores those nobody moved', t => {
  const s = sandbox(t);
  s.ticket('GL-001', 'review'); s.branch('GL-001', { 'lib/new.js': '1;\n' });
  s.ticket('GL-002', 'ready'); s.ticket('GL-003', 'ready', ['mine']); s.ticket('GL-004', 'ready');
  assert.equal(s.phase().phase, 'DRAIN');
  const d = s.round('drain', '--wait', '0');
  assert.equal(d.code, 0, d.out);
  assert.deepEqual(['GL-002', 'GL-003', 'GL-004'].map(s.status), ['backlog', 'ready', 'backlog']);
  const p = s.phase();
  assert.equal(p.phase, 'MEASURE');
  assert.deepEqual(p.parked, ['GL-002', 'GL-004']);
  s.ticket('GL-004', 'done');
  assert.equal(s.round('resume').code, 0);
  assert.deepEqual([s.status('GL-002'), s.status('GL-004'), s.state().parked], ['ready', 'done', []]);
});

test('INV-4: drain gives up on a ticket still claimed, and keeps Ready parked', t => {
  const s = sandbox(t);
  s.ticket('GL-001', 'review'); s.branch('GL-001', { 'lib/new.js': '1;\n' });
  s.ticket('GL-002', 'ready'); s.ticket('GL-003', 'claimed');
  assert.equal(s.round('drain', '--wait', '0').code, 1);
  assert.deepEqual([s.status('GL-002'), s.status('GL-003')], ['backlog', 'claimed']);
});

test('INV-5: a branch dropped by the train stays unmeasured', t => {
  const s = sandbox(t);
  for (const id of ['GL-001', 'GL-002']) { s.ticket(id, 'review'); s.branch(id, { [`lib/${id}.js`]: '1;\n' }); }
  s.put('drop.txt', 'GL-002');
  const m = s.round('measure');
  assert.equal(m.code, 0, m.out);
  assert.deepEqual(Object.keys(s.state().tickets), ['GL-001']);
  assert.equal(s.round('mark', 'GL-002', 'MERGE').code, 1, 'no verdict without evidence');
  s.put('drop.txt', 'GL-001 GL-002');
  assert.equal(s.round('measure').code, 2, 'a train that merged nothing records nothing');
});

const T = want => `const t=require('node:test');const a=require('node:assert/strict');t('x',()=>{for(const w of ${JSON.stringify(want)})a.ok(require('../../lib/a.js').includes(w),w);});\n`;
const LIST = (...x) => `module.exports = [\n  'base',\n${x.map(v => `  '${v}',\n`).join('')}];\n`;
function conflict(t) {
  const s = sandbox(t);
  s.ticket('GL-001', 'review');
  s.branch('GL-001', { 'lib/a.js': LIST('mine'), 'test/contracts/mine.test.js': T(['mine']) });
  s.land({ 'lib/a.js': LIST('theirs'), 'test/contracts/theirs.test.js': T(['theirs']) });
  assert.equal(s.phase().phase, 'RESOLVE');
  const r = s.round('resolve', 'GL-001');
  assert.equal(r.code, 0, r.out);
  const write = (f, x) => fs.writeFileSync(path.join(s.work('GL-001'), f), x);
  return { s, write, before: s.git('rev-parse', 'agent/gl-001'), cont: () => s.round('resolve', 'GL-001', '--continue') };
}

test('INV-6: a union resolution moves the branch, and only it', t => {
  const { s, write, before, cont } = conflict(t);
  const at = () => s.git('rev-parse', 'agent/gl-001');
  const refused = why => { const r = cont(); assert.equal(r.code, 1, r.out); assert.match(r.out, why); assert.equal(at(), before); };
  refused(/conflict markers/);
  write('lib/a.js', 'module.exports = [;\n'); refused(/not valid JavaScript/);
  write('lib/a.js', LIST('mine')); refused(/tests fail/);    // staging's side dropped: ITS test catches it
  write('lib/a.js', LIST('theirs')); refused(/tests fail/);  // the ticket's side dropped
  write('lib/a.js', LIST('mine', 'theirs'));
  write('lib/other.js', 'module.exports = 2;\n'); refused(/changed outside the conflict: lib\/other.js/);
  write('lib/other.js', 'module.exports = 1;\n');
  const staging = s.git('rev-parse', 'staging');
  const r = cont();
  assert.equal(r.code, 0, r.out);
  assert.equal(s.git('rev-parse', 'agent/gl-001^1'), before);
  assert.equal(s.git('rev-parse', 'agent/gl-001^2'), staging);
  assert.equal(s.git('rev-parse', 'staging'), staging);
  assert.deepEqual(s.git('diff', '--name-only', 'staging', 'agent/gl-001').split('\n'), ['lib/a.js', 'test/contracts/mine.test.js']);
  assert.ok(!fs.existsSync(s.work('GL-001')));
  assert.equal(s.phase().phase, 'MEASURE', 'the result is reviewed like any rework');
});

test('INV-6: a branch or staging that moved meanwhile is not overwritten', t => {
  const { s, write, cont } = conflict(t);
  write('lib/a.js', LIST('mine', 'theirs'));
  s.land({ 'lib/late.js': '1;\n' });
  const before = s.git('rev-parse', 'agent/gl-001');
  assert.equal(cont().code, 1);
  assert.equal(s.git('rev-parse', 'agent/gl-001'), before);
});

test('INV-7: --give-up and an out-of-reach conflict become CHANGES', t => {
  const { s } = conflict(t);
  const before = s.git('rev-parse', 'agent/gl-001');
  assert.equal(s.round('resolve', 'GL-001', '--give-up', 'needs a new file').code, 0);
  assert.equal(s.state().tickets['GL-001'].verdict, 'CHANGES');
  assert.equal(s.phase().phase, 'ACT');

  s.ticket('GL-002', 'review');
  s.git('branch', 'agent/gl-002', 'staging');
  s.git('checkout', '-q', 'agent/gl-002'); s.put('audit/x-baseline.json', '{\n  "n": 1\n}\n'); s.git('commit', '-qam', 'b'); s.git('checkout', '-q', 'staging');
  s.land({ 'audit/x-baseline.json': '{\n  "n": 2\n}\n' });
  s.ticket('GL-001', 'done');
  const r = s.round('resolve', 'GL-002');
  assert.equal(r.code, 0, r.out);
  assert.match(s.state().tickets['GL-002'].note, /audit baseline/);
  assert.equal(s.git('rev-parse', 'agent/gl-001'), before);
  assert.ok(!fs.existsSync(s.work('GL-002')));
});

test('INV-8: two entries at the top of NOTES.md merge, both kept', t => {
  const s = sandbox(t);
  s.ticket('GL-001', 'review');
  s.branch('GL-001', { 'projects/p/NOTES.md': '# Notes\n\n## GL-001\n- one\n\n## old\n- old\n' });
  s.land({ 'projects/p/NOTES.md': '# Notes\n\n## GL-002\n- two\n\n## old\n- old\n' });
  assert.equal(s.phase().phase, 'MEASURE');
  s.git('merge', '-q', '--no-edit', 'agent/gl-001');
  const n = fs.readFileSync(path.join(s.dir, 'projects/p/NOTES.md'), 'utf8');
  for (const l of ['## GL-001', '- one', '## GL-002', '- two', '- old']) assert.equal(n.split('\n').filter(x => x === l).length, 1, l);
});

// act, with a local bare origin
function withOrigin(s) {
  s.put('scripts/db-merge.sh', '#!/bin/sh\nexit 0\n', 0o755);
  s.put('test/contracts/port-ledger.test.js', "require('node:test')('ok',()=>{});\n");
  s.git('add', '-A'); s.git('commit', '-qm', 'tools');
  const origin = path.join(s.dir, '..', 'origin.git');
  s.git('init', '-q', '--bare', origin); s.git('remote', 'add', 'origin', origin); s.git('push', '-q', 'origin', 'staging');
}

test('act: the sibling lands, the conflicting MERGE goes to RESOLVE, and a send-back is parked meanwhile', t => {
  const s = sandbox(t);
  withOrigin(s);
  for (const [id, v] of [['GL-001', 'mine'], ['GL-002', 'theirs']]) { s.ticket(id, 'review'); s.branch(id, { 'lib/a.js': LIST(v) }); }
  s.ticket('GL-003', 'review'); s.branch('GL-003', { 'lib/c.js': '1;\n' });
  assert.equal(s.round('measure').code, 0);
  for (const [id, v] of [['GL-001', 'MERGE'], ['GL-002', 'MERGE'], ['GL-003', 'CHANGES']]) assert.equal(s.round('mark', id, v).code, 0);
  const a = s.round('act');
  assert.equal(a.code, 0, a.out);
  s.ticket('GL-001', 'done'); // the stand-in dg does not complete
  assert.equal(s.git('rev-parse', 'origin/staging'), s.git('rev-parse', 'staging'));
  assert.deepEqual([s.status('GL-002'), s.status('GL-003')], ['review', 'backlog']);
  const p = s.phase();
  assert.deepEqual([p.phase, p.parked], ['RESOLVE', ['GL-003']]);
});

test('act: with nothing else to review a send-back goes straight to Ready', t => {
  const s = sandbox(t);
  withOrigin(s);
  s.ticket('GL-003', 'review'); s.branch('GL-003', { 'lib/c.js': '1;\n' });
  s.round('measure'); s.round('mark', 'GL-003', 'CHANGES');
  const a = s.round('act');
  assert.equal(a.code, 0, a.out);
  assert.equal(s.status('GL-003'), 'ready');
});

// ---------- INV-9 ----------
const code = r => { const m = r.out.match(/^RUN: (\w+)/m); assert.ok(m, r.out); return m[1]; };
const claimFile = s => path.join(s.dir, 'reviews/round-claim.json');
const age = (s, min, pid) => {
  const c = JSON.parse(fs.readFileSync(claimFile(s), 'utf8'));
  fs.writeFileSync(claimFile(s), JSON.stringify({ ...c, pid, touchedAt: new Date(Date.now() - min * 60000).toISOString() }));
};
function claimed(t) {
  const s = sandbox(t);
  s.ticket('GL-001', 'review'); s.branch('GL-001', { 'lib/new.js': '1;\n' });
  s.ticket('GL-002', 'ready');
  const run = code(s.round('begin'));
  assert.equal(s.round('drain', '--wait', '0', '--run', run).code, 0);
  assert.equal(s.status('GL-002'), 'backlog');
  return { s, run };
}

test('INV-9: a second round ends at begin, and no command without the code changes anything', t => {
  const { s, run } = claimed(t);
  const b = s.round('begin');
  assert.equal(b.code, 0);
  assert.match(b.out, /^PHASE: OTHER-RUN/m);
  assert.doesNotMatch(b.out, /^RUN:/m);
  const before = JSON.stringify(s.state());
  for (const a of [['resume'], ['measure'], ['fill'], ['act'], ['drain'], ['mark', 'GL-001', 'BLOCK'], ['resolve', 'GL-001'],
    ['resume', '--run', 'wrong'], ['end', '--run', 'wrong'], ['resume', '--run']]) {
    const r = s.round(...a);
    assert.equal(r.code, 1, `${a.join(' ')}: ${r.out}`);
    assert.match(r.out, /another round is active|claim .* is gone/, a.join(' '));
  }
  assert.equal(JSON.stringify(s.state()), before);
  assert.equal(s.status('GL-002'), 'backlog', 'still parked');
  assert.equal(s.round('--json').code, 0, 'looking is always allowed');
  // the round itself goes on, and its verdict note does not swallow the code
  assert.equal(s.round('measure', '--run', run).code, 0);
  assert.equal(s.round('mark', 'GL-001', 'BLOCK', 'a ruling', '--run', run).code, 0);
  assert.equal(s.state().tickets['GL-001'].note, 'a ruling');
});

test('INV-9: end releases the parked tickets and the claim; --keep-parked only the claim', t => {
  const { s, run } = claimed(t);
  assert.equal(s.round('end', '--run', run, '--keep-parked').code, 0);
  assert.equal(s.status('GL-002'), 'backlog');
  const next = code(s.round('begin'));
  assert.equal(s.round('end', '--run', next).code, 0);
  assert.equal(s.status('GL-002'), 'ready');
  assert.ok(!fs.existsSync(claimFile(s)));
});

test('INV-9: quiet 59 min is live, 61 is dead, and a running command keeps it live', t => {
  const { s, run } = claimed(t);
  age(s, 59); assert.match(s.round('begin').out, /OTHER-RUN/);
  age(s, 61, process.pid); assert.match(s.round('begin').out, /OTHER-RUN/, 'its command still runs');
  age(s, 361, process.pid); // too old to trust the pid
  const b = s.round('begin');
  assert.match(b.out, new RegExp(`took over the dead round ${run}`));
  assert.equal(s.round('resume', '--run', run).code, 1, 'the dead round may not come back');
  assert.equal(s.round('end', '--run', code(b)).code, 0);
  assert.equal(s.status('GL-002'), 'ready', 'what the dead round parked is released');
});

test('INV-9: a command renews the claim; by hand none is needed, and end --force clears a dead one', t => {
  const { s, run } = claimed(t);
  age(s, 50);
  assert.equal(s.round('status', '--run', run).code, 0);
  assert.ok(Date.now() - Date.parse(JSON.parse(fs.readFileSync(claimFile(s), 'utf8')).touchedAt) < 60000);
  age(s, 50, process.pid); // a drain running in the background
  assert.equal(s.round('status', '--run', run).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(claimFile(s), 'utf8')).pid, process.pid, 'the long command is still on record');
  assert.equal(s.round('end', '--force').code, 0);
  assert.equal(s.round('resume').code, 0);
  assert.equal(s.status('GL-002'), 'ready');
  assert.ok(!fs.existsSync(claimFile(s)), 'a hand command leaves no claim behind');
});

test('INV-9: rounds that start together over a dead claim: one wins', async t => {
  const { take, read } = require('../../scripts/lib/round-claim');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-claim-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { spawn } = require('node:child_process');
  const lib = path.join(REPO, 'scripts/lib/round-claim.js');
  for (const dead of [false, true]) {
    const f = path.join(dir, `c-${dead}.json`);
    if (dead) fs.writeFileSync(f, JSON.stringify({ code: 'old', touchedAt: '2026-01-01T00:00:00Z' }));
    const at = Date.now() + 700;
    const out = await Promise.all(Array.from({ length: 6 }, () => new Promise(ok => {
      const c = spawn('node', ['-e', `const l=require(${JSON.stringify(lib)});while(Date.now()<${at});process.stdout.write(l.take(${JSON.stringify(f)}).code||'')`]);
      let o = ''; c.stdout.on('data', d => { o += d; }); c.on('close', () => ok(o));
    })));
    const won = out.filter(Boolean);
    assert.equal(won.length, 1, `dead=${dead}: ${out}`);
    assert.equal(read(f).code, won[0]);
    assert.ok(take(f).other);
  }
  const bad = path.join(dir, 'bad.json');
  fs.writeFileSync(bad, '{');
  assert.ok(take(bad).other, 'an unreadable claim counts as live');
});

// ---------- INV-10 ----------
test('INV-10: a dead worker is alerted once, again after 12 h, and anew after it ran', t => {
  const s = sandbox(t);
  s.ticket('GL-001', 'claimed'); s.ticket('GL-002', 'ready'); s.ticket('GL-003', 'ready');
  assert.equal(s.phase().phase, 'BUILDING');
  assert.match(s.round('alert').out, /^NO ALERT: phase BUILDING/m);
  s.worker('7 /bin/zsh -c pgrep -fl "dg pickup"\n8 -zsh dg pickup\n');
  const p = s.phase();
  assert.equal(p.phase, 'STALLED', 'a shell that only mentions the worker is not one');
  assert.match(p.why, /ready: GL-002 GL-003; cut off while claimed: GL-001/);
  const n = s.round('alert').out.match(/^NOTIFY: (.*)$/m);
  assert.ok(n);
  assert.match(n[1], /2 ticket\(s\) waiting, 1 cut off/);
  assert.ok(n[1].length < 200);
  assert.match(s.round('alert').out, /^NO ALERT: already sent/m);
  const set = h => s.put('reviews/round-state.json', JSON.stringify({ ...s.state(), stallAlertAt: new Date(Date.now() - h * 3600000).toISOString() }));
  set(11); assert.match(s.round('alert').out, /^NO ALERT/m);
  set(13); assert.match(s.round('alert').out, /^NOTIFY/m);
  s.worker('1 dg pickup\n');
  assert.equal(s.round('end', '--run', code(s.round('begin'))).code, 0);
  s.worker('');
  assert.match(s.round('alert').out, /^NOTIFY/m, 'a new stall');
  assert.deepEqual(['GL-001', 'GL-002'].map(s.status), ['claimed', 'ready'], 'it only tells');
});

test('INV-10: a claim left by a dead agent does not hold the review', t => {
  const s = sandbox(t);
  s.ticket('GL-001', 'review'); s.branch('GL-001', { 'lib/new.js': '1;\n' });
  s.ticket('GL-002', 'ready'); s.ticket('GL-003', 'claimed');
  s.worker('');
  assert.equal(s.phase().phase, 'DRAIN');
  const d = s.round('drain', '--wait', '0');
  assert.equal(d.code, 0, d.out);
  assert.equal(s.phase().phase, 'MEASURE');
  assert.equal(s.round('measure').code, 0);
  assert.equal(s.round('mark', 'GL-001', 'BLOCK', 'x').code, 0);
  assert.equal(s.phase().phase, 'RESUME');
  assert.equal(s.round('resume').code, 0);
  assert.equal(s.phase().phase, 'STALLED');
});
