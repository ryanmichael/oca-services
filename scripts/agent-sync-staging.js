#!/usr/bin/env node
'use strict';

/**
 * agent-sync-staging: rebase an agent worktree's branch onto staging.
 *
 *   node scripts/agent-sync-staging.js              # rebase onto staging
 *   node scripts/agent-sync-staging.js --onto <ref> # onto another ref
 *   node scripts/agent-sync-staging.js --continue   # after resolving conflicts
 *   node scripts/agent-sync-staging.js --abort      # give up; the branch is unchanged
 *
 * WHY. A dg claim worktree's `.dg` is a symlink to the live board, with every
 * tracked `.dg/` path marked skip-worktree. `git rebase staging` and
 * `git merge staging` both abort ("untracked working tree files would be
 * overwritten: .dg") whenever staging changed a `.dg/` file, which is always.
 * Agents rebuilt rebases by hand with merge-tree and commit-tree (GL-047, 058,
 * 069, 072, 075, 090, 123): slow, and easy to get wrong.
 *
 * HOW. The rebase runs in a temporary ordinary worktree (detached, at this
 * branch's HEAD), where `.dg` is a plain directory, so git's own rebase works,
 * conflicts included. This worktree and its branch are not touched until the
 * rebase has finished. Then: every non-`.dg/` file that differs is written
 * from the new commit, the branch and index move with `git reset --mixed`
 * (the worktree, so the `.dg` symlink, is left alone), and the `.dg/` paths
 * are marked skip-worktree again. storage/oca.db is reset
 * before (`scripts/db-merge.sh --reset`) and migrated after
 * (`scripts/db-merge.sh`), as the lane rules do for a merge of staging.
 *
 * On a conflict it stops and prints the temporary worktree and the files.
 * Resolve them THERE (the union of both sides, when both features must stay),
 * `git -C <tmp> add <files>`, then run this with --continue.
 *
 * Needs: no uncommitted change outside `.dg/` and storage/oca.db.
 * Exit: 0 done, 1 stopped on a conflict (or refused), 2 error.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

const run = (args, cwd, extra = {}) => spawnSync('git', args, { cwd, encoding: 'utf8', ...extra });
function git(args, cwd) {
  const r = run(args, cwd);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}
function die(msg, code = 2) { console.error(`agent-sync-staging: ${msg}`); process.exit(code); }

const ROOT = git(['rev-parse', '--show-toplevel'], process.cwd());
const GIT_DIR = path.resolve(ROOT, git(['rev-parse', '--git-dir'], ROOT));
const STATE = path.join(GIT_DIR, 'agent-sync-staging.json');
const dgIsLink = () => { try { return fs.lstatSync(path.join(ROOT, '.dg')).isSymbolicLink(); } catch { return false; } };

function loadState() { return fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : null; }
function saveState(s) { fs.writeFileSync(STATE, JSON.stringify(s, null, 2) + '\n'); }

function dirtyOutsideDg() {
  return git(['status', '--porcelain', '--untracked-files=no'], ROOT).split('\n').filter(Boolean)
    .map(l => l.slice(3)).filter(f => !f.startsWith('.dg') && f !== 'storage/oca.db');
}

function conflicted(tmp) {
  return run(['diff', '--name-only', '--diff-filter=U'], tmp).stdout.split('\n').filter(Boolean);
}

function stopOnConflict(st, out) {
  const files = conflicted(st.tmp);
  console.log(out.trim().split('\n').slice(-6).join('\n'));
  console.log(`\nCONFLICT while rebasing onto ${st.onto}. Resolve these in the temporary worktree ${st.tmp}:`);
  for (const f of files) console.log(`  ${path.join(st.tmp, f)}`);
  console.log(`then:  git -C ${st.tmp} add <files>  &&  node scripts/agent-sync-staging.js --continue`);
  console.log('(or --abort: your branch has not been touched)');
  process.exit(1);
}

function start() {
  if (loadState()) die('a sync is already in progress: --continue or --abort it.', 1);
  const branch = git(['symbolic-ref', '--short', 'HEAD'], ROOT);
  const onto = opt('--onto', 'staging');
  const ontoSha = git(['rev-parse', `${onto}^{commit}`], ROOT);
  const head = git(['rev-parse', 'HEAD'], ROOT);
  if (run(['merge-base', '--is-ancestor', ontoSha, head], ROOT).status === 0) {
    console.log(`${branch} already contains ${onto} (${ontoSha.slice(0, 7)}): nothing to do.`);
    return 0;
  }
  const dirty = dirtyOutsideDg();
  if (dirty.length) die(`uncommitted changes outside .dg/ and storage/oca.db: ${dirty.join(', ')}. Commit them first.`, 1);
  if (!dgIsLink()) console.log('note: .dg is not a symlink here; a plain `git rebase` would work too. Continuing the same way.');

  if (run(['diff', '--quiet', '--', 'storage/oca.db'], ROOT).status !== 0) {
    console.log('storage/oca.db differs from the branch: scripts/db-merge.sh --reset');
    const r = spawnSync('scripts/db-merge.sh', ['--reset'], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) die('scripts/db-merge.sh --reset failed; nothing changed.');
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `sync-${branch.replace(/[^\w.-]/g, '_')}-`));
  fs.rmdirSync(tmp);
  git(['worktree', 'add', '--detach', tmp, head], ROOT);
  const st = { branch, onto, ontoSha, oldHead: head, tmp };
  saveState(st);
  console.log(`rebasing ${branch} (${head.slice(0, 7)}) onto ${onto} (${ontoSha.slice(0, 7)}) in ${tmp}`);
  const r = run(['rebase', ontoSha], tmp, { env: { ...process.env, GIT_EDITOR: 'true' } });
  if (r.status !== 0) stopOnConflict(st, r.stdout + r.stderr);
  return finish(st);
}

function cont() {
  const st = loadState();
  if (!st) die('no sync in progress.', 1);
  const left = conflicted(st.tmp);
  if (left.length) die(`still unresolved in ${st.tmp}: ${left.join(', ')}. Edit them, then git -C ${st.tmp} add <files>.`, 1);
  const r = run(['rebase', '--continue'], st.tmp, { env: { ...process.env, GIT_EDITOR: 'true' } });
  if (r.status !== 0) {
    if (conflicted(st.tmp).length) stopOnConflict(st, r.stdout + r.stderr);
    die(`git rebase --continue failed: ${(r.stderr || r.stdout).trim()}`);
  }
  return finish(st);
}

function abort() {
  const st = loadState();
  if (!st) die('no sync in progress.', 1);
  run(['rebase', '--abort'], st.tmp);
  run(['worktree', 'remove', '--force', st.tmp], ROOT);
  fs.unlinkSync(STATE);
  console.log(`aborted; ${st.branch} is unchanged at ${st.oldHead.slice(0, 7)}.`);
  return 0;
}

function finish(st) {
  if (fs.existsSync(path.join(git(['rev-parse', '--git-dir'], st.tmp), 'rebase-merge'))) die('the rebase in the temporary worktree has not finished.');
  const next = git(['rev-parse', 'HEAD'], st.tmp);
  const now = git(['rev-parse', 'HEAD'], ROOT);
  if (now !== st.oldHead) die(`${st.branch} moved during the sync (${st.oldHead.slice(0, 7)} -> ${now.slice(0, 7)}); --abort and start again.`);

  // 1. files: every non-.dg path that differs between the old and new commit
  const changes = git(['diff', '--name-status', '--no-renames', st.oldHead, next, '--', '.', ':(exclude).dg'], ROOT)
    .split('\n').filter(Boolean).map(l => { const [s, ...p] = l.split('\t'); return { s, p: p.join('\t') }; });
  for (const { s, p } of changes) {
    const abs = path.join(ROOT, p);
    if (s === 'D') { fs.rmSync(abs, { force: true }); continue; }
    const entry = git(['ls-tree', next, '--', p], ROOT); // "<mode> blob <sha>\t<path>"
    const [mode, , sha] = entry.split(/\s+/);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    if (mode === '120000') {
      fs.rmSync(abs, { force: true });
      fs.symlinkSync(git(['cat-file', 'blob', sha], ROOT), abs);
    } else {
      const blob = spawnSync('git', ['cat-file', 'blob', sha], { cwd: ROOT, maxBuffer: 1 << 30 });
      if (blob.status !== 0) die(`could not read ${p} from ${next.slice(0, 7)}`);
      fs.writeFileSync(abs, blob.stdout);
      fs.chmodSync(abs, mode === '100755' ? 0o755 : 0o644);
    }
  }
  // 2. the branch and the index (`reset --mixed` leaves the worktree alone, so
  //    the .dg symlink stays), 3. skip-worktree on the .dg paths again
  if (git(['rev-parse', 'HEAD'], ROOT) !== st.oldHead) die(`${st.branch} moved while files were written; nothing else changed. Check git status.`);
  git(['reset', '-q', '--mixed', next], ROOT);
  const dgPaths = git(['ls-files', '--', '.dg'], ROOT).split('\n').filter(Boolean);
  for (let i = 0; i < dgPaths.length; i += 500) git(['update-index', '--skip-worktree', '--', ...dgPaths.slice(i, i + 500)], ROOT);

  run(['worktree', 'remove', '--force', st.tmp], ROOT);
  fs.unlinkSync(STATE);
  const left = dirtyOutsideDg();
  console.log(`${st.branch}: ${st.oldHead.slice(0, 7)} -> ${next.slice(0, 7)} (on ${st.onto} ${st.ontoSha.slice(0, 7)}); ${changes.length} file(s) updated in this worktree.`);
  if (left.length) console.log(`WARNING: these differ from the new commit after the sync: ${left.join(', ')}`);

  if (fs.existsSync(path.join(ROOT, 'scripts', 'db-merge.sh'))) {
    const r = spawnSync('scripts/db-merge.sh', [], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) console.log('WARNING: scripts/db-merge.sh failed after the sync: read its message, fix, re-run it.');
  }
  console.log('Now re-run your tests: the branch sits on a newer staging.');
  return 0;
}

try {
  process.exitCode = flag('--continue') ? cont() : flag('--abort') ? abort() : start();
} catch (err) { die(err.message); }
