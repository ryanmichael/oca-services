#!/usr/bin/env node
/**
 * falsify-guards: break each condition your change adds, and check that a test fails.
 *
 *   node scripts/falsify-guards.js                     # mutate, run the changed tests
 *   node scripts/falsify-guards.js --list              # only list the mutations
 *   node scripts/falsify-guards.js --test test/contracts/x.test.js [--test …]
 *   node scripts/falsify-guards.js --base <ref>        # default: merge-base with staging
 *   node scripts/falsify-guards.js --max 60 --timeout 600
 *
 * WHY. In the week of 2026-12-14 the most common reason a reviewer sent an agent
 * ticket back was a guard with no test (GL-004, 006, 037, 047, 075, 081). The
 * reviewer deleted a condition (`&& dayOfWeek === 'sunday'`,
 * `if (!spec.isSunday)`), every test stayed green, and 20 to 162 renders
 * changed. Each send-back cost a review round. This script runs the reviewer's
 * check before handoff.
 *
 * WHAT IT MUTATES. Only conditions on lines this branch ADDS (git diff against
 * the base, plus untracked .js files), in non-test .js files:
 *   - `if (COND)`: COND -> true, COND -> false (an early-return guard that
 *     never fires, a branch that always runs).
 *   - every `&&` / `||` chain, in an if-condition or on an added line: each
 *     operand dropped in turn (the `&& dayOfWeek === 'sunday'` case).
 * One mutation at a time: write the file, `node --check` it (a mutation that
 * does not parse is skipped), run the tests, restore the file. A mutation that
 * leaves every test green SURVIVED: nothing tests that guard.
 *
 * TESTS. By default, the test files (`*.test.js`) the branch adds or changes,
 * run with `node --test --test-concurrency=1` (the private-root tests share
 * `local-sources/` and interfere in parallel). They must pass unmutated first.
 *
 * WHAT TO DO WITH A SURVIVOR. Add a test that fails when that condition is
 * broken (assert the position on a real date, as the review comments did),
 * re-run, and paste the final table into the handoff. If a survivor is truly
 * benign (it changes no render: say which renders you diffed), say so in the
 * handoff line by line; the reviewer re-runs this script.
 *
 * SAFETY. Originals are copied to a temp dir before the first write and put
 * back after each mutation, on exit, and on Ctrl-C; the copy's path is printed
 * so a killed run can be restored by hand. Test runs get their own process
 * group, killed whole on timeout (no leaked servers).
 *
 * Exit: 0 every mutation killed (or none to make), 1 survivors, 2 error
 * (baseline tests fail, no tests, git error).
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');

const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const opts = n => argv.flatMap((a, i) => (a === n ? [argv[i + 1]] : []));
const opt = (n, d) => opts(n)[0] ?? d;

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const git = args => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
const MAX = Number(opt('--max', 40));
const TIMEOUT_S = Number(opt('--timeout', 600));

function die(msg, code = 2) { console.error(`falsify-guards: ${msg}`); process.exit(code); }

// ---------- what changed ----------
function baseRef() {
  const b = opt('--base', null);
  if (b) return b;
  try { return git(['merge-base', 'HEAD', 'staging']).trim(); } catch { die('no merge-base with staging; pass --base <ref>.'); }
}

const isTest = f => /(^|\/)test\//.test(f) || /\.test\.js$/.test(f);

/** { file -> Set(added line numbers, 1-based) } for non-test .js; plus the changed test files. */
function changes(base) {
  const added = new Map();
  const diff = git(['diff', '-U0', '--no-color', '--diff-filter=AM', base, '--', '*.js']);
  let file = null;
  for (const line of diff.split('\n')) {
    let m;
    if ((m = line.match(/^\+\+\+ b\/(.*)$/))) { file = m[1]; continue; }
    if ((m = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/)) && file) {
      const start = Number(m[1]); const n = m[2] === undefined ? 1 : Number(m[2]);
      if (!added.has(file)) added.set(file, new Set());
      for (let i = 0; i < n; i++) added.get(file).add(start + i);
    }
  }
  const untracked = git(['ls-files', '--others', '--exclude-standard', '--', '*.js']).split('\n').filter(Boolean);
  for (const f of untracked) {
    const n = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').length;
    added.set(f, new Set(Array.from({ length: n }, (_, i) => i + 1)));
  }
  const tests = [...new Set([
    ...git(['diff', '--name-only', '--diff-filter=AM', base]).split('\n'),
    ...untracked,
  ])].filter(f => f && /\.test\.js$/.test(f) && fs.existsSync(path.join(ROOT, f)));
  for (const f of [...added.keys()]) if (isTest(f) || f.startsWith('node_modules/')) added.delete(f);
  return { added, tests };
}

// ---------- a code mask: strings, comments and regex literals blanked ----------
// Same length as the source and newlines kept, so indices and line numbers
// match; paren matching and operator search then never see quoted text.
function mask(src) {
  const out = src.split('');
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  let i = 0;
  let lastSig = ''; // last significant code char, to tell a regex from a division
  while (i < src.length) {
    const c = src[i]; const d = src[i + 1];
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; blank(i, end); i = end; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; blank(i, end); i = end; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; }
      blank(i + 1, j); i = j + 1; lastSig = c; continue;
    }
    if (c === '/' && (lastSig === '' || '(,=:[!&|?{};+-*%<>~^'.includes(lastSig) || /\b(return|typeof|case|in|of)$/.test(src.slice(Math.max(0, i - 8), i).trimEnd()))) {
      let j = i + 1; let cls = false;
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false;
        else if (src[j] === '/' && !cls) break;
        j++;
      }
      if (src[j] === '/') { blank(i + 1, j); i = j + 1; lastSig = '/'; continue; }
    }
    if (!/\s/.test(c)) lastSig = c;
    i++;
  }
  return out.join('');
}

function matchParen(m, open) {
  let depth = 0;
  for (let k = open; k < m.length; k++) {
    if (m[k] === '(' || m[k] === '[' || m[k] === '{') depth++;
    else if (m[k] === ')' || m[k] === ']' || m[k] === '}') { depth--; if (depth === 0) return k; }
  }
  return -1;
}

/** Top-level `&&` / `||` operators in m[a,b): [{at, len}] */
function topOps(m, a, b) {
  const ops = []; let depth = 0;
  for (let k = a; k < b; k++) {
    const c = m[k];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && (m.startsWith('&&', k) || m.startsWith('||', k))) { ops.push({ at: k, len: 2 }); k++; }
  }
  return ops;
}

/** Drop-each-operand mutations of the chain in [a,b), recursing into parenthesised operands. */
function chainMutations(src, m, a, b, out, seen) {
  const key = `${a}:${b}`;
  if (seen.has(key)) return; seen.add(key);
  const ops = topOps(m, a, b);
  if (ops.length) {
    const bounds = [a, ...ops.flatMap(o => [o.at, o.at + o.len]), b];
    const operands = [];
    for (let k = 0; k < bounds.length; k += 2) operands.push([bounds[k], bounds[k + 1]]);
    operands.forEach(([s, e], idx) => {
      // remove the operand with the operator before it (or after it, for the first)
      const cut = idx === 0 ? [s, operands[1][0]] : [ops[idx - 1].at, e];
      const dropped = src.slice(s, e).trim().replace(/\s+/g, ' ');
      if (!dropped) return;
      out.push({ start: cut[0], end: cut[1], replacement: '', what: `drop \`${short(dropped)}\`` });
    });
    for (const [s, e] of operands) {
      const t = src.slice(s, e); const lead = t.length - t.trimStart().length;
      const ps = s + lead;
      if (m[ps] === '(') { const pe = matchParen(m, ps); if (pe > 0 && pe < e) chainMutations(src, m, ps + 1, pe, out, seen); }
      // also a chain inside a call's arguments, e.g. f(a && b)
      for (let k = s; k < e; k++) if (m[k] === '(') { const pe = matchParen(m, k); if (pe > 0 && pe < e) { chainMutations(src, m, k + 1, pe, out, seen); k = pe; } }
    }
  }
}

const isTernaryQ = (m, k) => m[k] === '?' && m[k + 1] !== '.' && m[k + 1] !== '?' && m[k - 1] !== '?';
const CONT_END = '&|(=,?:+-*/<>!';
const startsCont = t => /^(&&|\|\||\?\?|\?(?!\.)|:|\.)/.test(t);
/** Does the expression continue over the newline at index nl? */
function continuesOver(m, nl) {
  const before = m.slice(0, nl).replace(/\s+$/, '');
  const after = m.slice(nl + 1).replace(/^\s+/, '');
  return CONT_END.includes(before.slice(-1)) || startsCont(after);
}

/** Bounds [a,b) of the && / || chain around the operator at k, over lines if it continues. */
function chainBounds(m, k) {
  let depth = 0; let a = k;
  while (a > 0) {
    const c = m[a - 1];
    if (c === '\n') { if (depth === 0 && !continuesOver(m, a - 1)) break; a--; continue; }
    if (')]}'.includes(c)) depth++;
    else if ('([{'.includes(c)) { if (depth === 0) break; depth--; }
    else if (depth === 0) {
      if (',;:'.includes(c) || isTernaryQ(m, a - 1)) break;
      if (c === '>' && m[a - 2] === '=') break;                               // arrow body
      if (c === '=' && !'=!<>'.includes(m[a - 2]) && m[a] !== '=' && m[a] !== '>') break; // assignment
      if (/\breturn\s*$/.test(m.slice(Math.max(0, a - 12), a))) break;
    }
    a--;
  }
  depth = 0; let b = k;
  while (b < m.length) {
    const c = m[b];
    if (c === '\n') { if (depth === 0 && !continuesOver(m, b)) break; b++; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) break; depth--; }
    else if (depth === 0 && (',;:'.includes(c) || isTernaryQ(m, b))) break;
    b++;
  }
  return [a, b];
}

const short = s => (s.length > 60 ? `${s.slice(0, 57)}...` : s);

/** All mutations for one file, given its added line numbers. */
function mutationsFor(file, addedLines) {
  return mutationsForSource(fs.readFileSync(path.join(ROOT, file), 'utf8'), addedLines)
    .map(x => ({ ...x, file }));
}

/** Mutations for source text, given its added line numbers (exported for the contract test). */
function mutationsForSource(src, addedLines) {
  const m = mask(src);
  const lineOf = idx => src.slice(0, idx).split('\n').length;
  const out = []; const seen = new Set(); const covered = [];

  // 1. if-conditions that start on an added line
  for (const hit of m.matchAll(/\bif\s*\(/g)) {
    const open = hit.index + hit[0].length - 1;
    if (!addedLines.has(lineOf(hit.index))) continue;
    const close = matchParen(m, open);
    if (close < 0) continue;
    const cond = src.slice(open + 1, close).trim().replace(/\s+/g, ' ');
    out.push({ start: open + 1, end: close, replacement: 'true', what: `if (${short(cond)}) -> true` });
    out.push({ start: open + 1, end: close, replacement: 'false', what: `if (${short(cond)}) -> false` });
    chainMutations(src, m, open + 1, close, out, seen);
    covered.push([open, close]);
  }

  // 2. && / || chains elsewhere on added lines (return x && y; const z = a || b;
  //    a chain may continue over several lines, e.g. a line that starts with &&)
  const lines = src.split('\n'); let off = 0;
  const lineStart = [];
  for (const l of lines) { lineStart.push(off); off += l.length + 1; }
  for (const ln of [...addedLines].sort((x, y) => x - y)) {
    const ls = lineStart[ln - 1]; if (ls === undefined) continue;
    const le = ls + lines[ln - 1].length;
    for (let k = ls; k < le - 1; k++) {
      if (!(m.startsWith('&&', k) || m.startsWith('||', k))) continue;
      if (covered.some(([a, b]) => k >= a && k < b)) continue;
      const [a, b] = chainBounds(m, k);
      chainMutations(src, m, a, b, out, seen);
      covered.push([a, b]);
      k = Math.max(k + 1, Math.min(b, le));
    }
  }
  return out.map(x => ({ ...x, line: lineOf(x.start) }));
}

// ---------- running ----------
function runTests(tests) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', '--test-concurrency=1', ...tests], {
      cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: process.env,
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, TIMEOUT_S * 1000);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      try { process.kill(-child.pid, 'SIGKILL'); } catch {} // any server a test left behind
      resolve({ code, signal, out });
    });
  });
}

const failedNames = out => [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map(x => x[1]).slice(0, 3);

async function main() {
  const base = baseRef();
  const { added, tests: changedTests } = changes(base);
  const tests = [...new Set([...changedTests, ...opts('--test')])];
  let muts = [];
  for (const [file, lines] of added) muts.push(...mutationsFor(file, lines));
  console.log(`base ${base.slice(0, 12)}; ${added.size} changed source file(s); ${muts.length} mutation(s)${muts.length > MAX ? `, running the first ${MAX} (--max)` : ''}`);
  if (muts.length > MAX) muts = muts.slice(0, MAX);
  if (flag('--list')) {
    for (const x of muts) console.log(`  ${x.file}:${x.line}  ${x.what}`);
    return 0;
  }
  if (!muts.length) { console.log('No conditions on added lines: nothing to falsify.'); return 0; }
  if (!tests.length) die('no changed *.test.js files; pass --test <file> for the tests that cover this change.');
  console.log(`tests: ${tests.join(' ')}`);

  // backups, restored whatever happens
  const backup = fs.mkdtempSync(path.join(os.tmpdir(), 'falsify-guards-'));
  const originals = new Map();
  for (const f of new Set(muts.map(x => x.file))) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    originals.set(f, text);
    const p = path.join(backup, f.replace(/\//g, '__'));
    fs.writeFileSync(p, text);
  }
  const restoreAll = () => { for (const [f, t] of originals) fs.writeFileSync(path.join(ROOT, f), t); };
  process.on('exit', restoreAll);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { restoreAll(); process.exit(130); });
  console.log(`originals copied to ${backup} (restored automatically)`);

  const t0 = Date.now();
  const baseRun = await runTests(tests);
  if (baseRun.code !== 0) {
    console.log(baseRun.out.split('\n').slice(-30).join('\n'));
    die(`the tests fail WITHOUT any mutation (exit ${baseRun.code}${baseRun.signal ? `, ${baseRun.signal}` : ''}); fix them first.`);
  }
  console.log(`baseline: tests pass (${((Date.now() - t0) / 1000).toFixed(0)} s per run)`);

  const results = [];
  for (const [n, x] of muts.entries()) {
    const orig = originals.get(x.file);
    const text = orig.slice(0, x.start) + x.replacement + orig.slice(x.end);
    const abs = path.join(ROOT, x.file);
    fs.writeFileSync(abs, text);
    let result; let detail = '';
    if (spawnSync(process.execPath, ['--check', abs]).status !== 0) {
      result = 'skipped'; detail = 'does not parse';
    } else {
      const r = await runTests(tests);
      if (r.signal || r.code === null) { result = 'timeout'; detail = `no result in ${TIMEOUT_S} s`; }
      else if (r.code === 0) result = 'SURVIVED';
      else { result = 'killed'; detail = failedNames(r.out).join('; '); }
    }
    fs.writeFileSync(abs, orig);
    results.push({ ...x, result, detail });
    console.log(`[${n + 1}/${muts.length}] ${result.padEnd(8)} ${x.file}:${x.line}  ${x.what}${detail ? `  (${short(detail)})` : ''}`);
  }
  restoreAll();

  const survived = results.filter(r => r.result === 'SURVIVED');
  const killed = results.filter(r => r.result === 'killed');
  console.log('\n## falsify-guards (paste into the handoff)\n');
  console.log(`base \`${base.slice(0, 7)}\`; tests: ${tests.map(t => `\`${t}\``).join(', ')}`);
  console.log(`${results.length} mutations: ${killed.length} killed, ${survived.length} SURVIVED, ${results.length - killed.length - survived.length} skipped/timeout\n`);
  console.log('| file:line | mutation | result | failing test |');
  console.log('|---|---|---|---|');
  for (const r of results) console.log(`| ${r.file}:${r.line} | ${r.what.replace(/\|/g, '\\|')} | ${r.result} | ${(r.detail || '').replace(/\|/g, '\\|')} |`);
  if (survived.length) {
    console.log(`\n${survived.length} SURVIVED: no test fails when that condition is broken. Add a test that does, or explain each one in the handoff.`);
    return 1;
  }
  return 0;
}

module.exports = { mask, mutationsForSource };

if (require.main === module) {
  main().then(code => process.exit(code), e => { console.error(e); process.exit(2); });
}
