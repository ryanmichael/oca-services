#!/usr/bin/env node
'use strict';
/**
 * Baseline growth: which "known" entries did a branch ADD to the audit's
 * escape hatches, and is each one a finding that was already known?
 *
 *   node scripts/baseline-growth.js                       # working tree vs merge-base with staging
 *   node scripts/baseline-growth.js --head agent/gl-042   # a branch, as committed
 *   node scripts/baseline-growth.js --head agent/gl-042 --ticket .dg/issues/GL-042.md
 *
 * Why: an entry added to a baseline silences a check for good. On 2026-12-18
 * GL-042's handoff said its 13 new movable-projection keys were all already
 * baselined; 4 were not, and one hid a live defect (Lent 5 Monday singing the
 * Annunciation Forefeast after the feast, now GL-045). Nothing caught the
 * claim but a by-hand review.
 *
 * What it reads, in every audit/*.json at the base and the head:
 *   - a `keys` array of strings (the *-baseline.json files)
 *   - an array of objects that carry a string `id` (known-issues.json,
 *     judge-known-divergences.json), as `<array path>:<id>`
 * Numeric ratchets (packet-baseline, provenance-baseline) have no entries and
 * are left to their own audits.
 *
 * Each ADDED entry is classed by its SUBJECT (the key without a trailing
 * `:<bucket>` such as `:menaion-in-movable` or `:lordICall`):
 *   related     the base baseline already holds the same subject under another
 *               bucket (a new label on a known finding)
 *   NEW FINDING nothing about this subject was in the base baseline: the entry
 *               hides a finding nobody has triaged
 *
 * --ticket <file>: every added entry must appear verbatim in that file (an
 * agent's handoff is a comment in its .dg/issues/<ID>.md). Exit 1 names the
 * undisclosed ones. Without --ticket it only reports (exit 0).
 *
 * Exit: 0 ok, 1 undisclosed additions (with --ticket), 2 usage or git error.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const DIR = 'audit';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function git(...args) {
  return execFileSync('git', args, {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function die(msg) {
  console.error(`[baseline-growth] ${msg}`);
  process.exit(2);
}

const headRef = arg('--head');                 // undefined = working tree
const ticket = arg('--ticket');
const json = process.argv.includes('--json');
let base;
try {
  base = git('rev-parse', '--verify',
    `${arg('--base') || git('merge-base', headRef || 'HEAD', 'staging').trim()}^{commit}`).trim();
  if (headRef) git('rev-parse', '--verify', `${headRef}^{commit}`);
} catch (e) {
  die(`cannot resolve refs: ${String(e.message).split('\n')[0]}`);
}

/** audit/*.json paths and a reader, at a ref or in the working tree. */
function side(ref) {
  if (!ref) {
    const abs = path.join(ROOT, DIR);
    const files = fs.readdirSync(abs).filter(f => f.endsWith('.json')).map(f => `${DIR}/${f}`);
    return { files, read: p => fs.readFileSync(path.join(ROOT, p), 'utf8') };
  }
  const files = git('ls-tree', '--name-only', ref, `${DIR}/`)
    .split('\n').filter(f => f.endsWith('.json'));
  return { files, read: p => git('show', `${ref}:${p}`) };
}

/** Every baseline entry in one parsed file: key -> 'key' | 'id'. */
function entries(doc) {
  const out = new Map();
  (function walk(node, at) {
    if (Array.isArray(node)) {
      const last = at[at.length - 1];
      if (last === 'keys' && node.every(x => typeof x === 'string')) {
        node.forEach(k => out.set(k, 'key'));
        return;
      }
      node.forEach(x => {
        if (x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string') {
          out.set(`${at.join('.')}:${x.id}`, 'id');
        }
      });
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, [...at, k]);
    }
  })(doc, []);
  return out;
}

/**
 * The thing a key is about: drop a trailing `:<bucket>` (a word, not a
 * number). An `id` entry is its own subject: `divergences:<id>` is one
 * divergence, not a bucket of the subject "divergences".
 */
function subject(key, kind) {
  if (kind === 'id') return key;
  const i = key.lastIndexOf(':');
  if (i <= 0) return key;
  return /^[A-Za-z][\w-]*$/.test(key.slice(i + 1)) ? key.slice(0, i) : key;
}

function load(s, file) {
  if (!s.files.includes(file)) return new Map();
  try { return entries(JSON.parse(s.read(file))); } catch (_) { return new Map(); }
}

const before = side(base);
const after = side(headRef);
const files = [...new Set([...before.files, ...after.files])].sort();

const report = [];
for (const file of files) {
  const b = load(before, file);
  const a = load(after, file);
  const added = [...a.keys()].filter(k => !b.has(k)).sort();
  const removed = [...b.keys()].filter(k => !a.has(k)).sort();
  if (!added.length && !removed.length) continue;
  const bySubject = new Map();
  for (const [k, kind] of b) {
    const s = subject(k, kind);
    if (!bySubject.has(s)) bySubject.set(s, []);
    bySubject.get(s).push(k);
  }
  report.push({
    file,
    added: added.map(k => {
      const subj = subject(k, a.get(k));
      const known = (bySubject.get(subj) || []).filter(x => x !== k);
      return { key: k, subject: subj, known, status: known.length ? 'related' : 'NEW FINDING' };
    }),
    removed,
  });
}

let undisclosed = [];
if (ticket) {
  let text;
  try { text = fs.readFileSync(path.resolve(ticket), 'utf8'); } catch (e) { die(`cannot read --ticket ${ticket}`); }
  undisclosed = report.flatMap(r => r.added.filter(x => !text.includes(x.key)).map(x => `${r.file}: ${x.key}`));
}

if (json) {
  console.log(JSON.stringify({ base, head: headRef || '(working tree)', report, undisclosed }, null, 2));
} else {
  const short = base.slice(0, 7);
  if (!report.length) {
    console.log(`[baseline-growth] no baseline entries added or removed vs ${short}.`);
  } else {
    console.log(`Baseline changes vs ${short} (${headRef || 'working tree'}):`);
    for (const r of report) {
      const nNew = r.added.filter(x => x.status === 'NEW FINDING').length;
      console.log(`\n${r.file}: +${r.added.length} (${nNew} NEW FINDING) / -${r.removed.length}`);
      for (const x of r.added) {
        console.log(x.status === 'related'
          ? `- \`${x.key}\`: related, already baselined as ${x.known.map(k => `\`${k}\``).join(', ')}`
          : x.subject === x.key
            ? `- \`${x.key}\`: NEW FINDING, not in the base baseline`
            : `- \`${x.key}\`: NEW FINDING, nothing for \`${x.subject}\` in the base baseline`);
      }
      for (const k of r.removed) console.log(`- removed \`${k}\``);
    }
  }
  if (ticket) {
    console.log(undisclosed.length
      ? `\n[baseline-growth] ${undisclosed.length} added entr${undisclosed.length === 1 ? 'y is' : 'ies are'} not in ${ticket}:\n  ${undisclosed.join('\n  ')}`
      : `\n[baseline-growth] every added entry is disclosed in ${ticket}.`);
  }
}

process.exit(undisclosed.length ? 1 : 0);
