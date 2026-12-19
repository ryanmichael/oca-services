'use strict';

// Every ticket in .dg/issues and .dg/archive, read from the files themselves.
//
// Not `dg search --json`: it returns at most 50 issues (silently), and it reads
// a cached index (.dg/.project/index.json) that hand edits do not refresh.
// With 120 tickets on 2026-12-18 the milestone rollup saw 11 of GL-031's 19
// children and none of the later milestones.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..', '..');

function splitFrontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  return m ? { fm: m[1], body: m[2] } : { fm: '', body: text };
}

function fmScalar(fm, key) {
  const m = new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(fm);
  if (!m) return null;
  let v = m[1].trim();
  if (!v) return null;
  if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch { v = v.slice(1, -1); } }
  else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
  return v;
}

/** A top-level YAML list of scalars (`key:` then `  - item` lines). */
function fmList(fm, key) {
  const m = new RegExp(`^${key}:[ \\t]*\\n((?:[ \\t]+-[^\\n]*\\n?)*)`, 'm').exec(fm);
  if (!m) return [];
  return m[1].split('\n').map(l => /^\s+-\s+(.*)$/.exec(l)).filter(Boolean)
    .map(x => x[1].trim().replace(/^["']|["']$/g, ''))
    .filter(v => !v.includes(': '));   // skip object entries (e.g. `blockers` items)
}

function loadTickets(root = ROOT) {
  const out = [];
  for (const [dir, archived] of [[path.join(root, '.dg', 'issues'), false], [path.join(root, '.dg', 'archive'), true]]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter(n => /\.md$/.test(n)).sort()) {
      const text = fs.readFileSync(path.join(dir, f), 'utf8');
      const { fm, body } = splitFrontmatter(text);
      const id = fmScalar(fm, 'id') || f.replace(/\.md$/, '');
      const status = fmScalar(fm, 'status') || 'backlog';
      out.push({
        id, title: fmScalar(fm, 'title') || id, status,
        priority: fmScalar(fm, 'priority'),
        labels: fmList(fm, 'labels'),
        parent: fmScalar(fm, 'parent'),
        dependsOn: fmList(fm, 'depends_on'),
        archived,
        closed: status === 'done' || archived,
        text, body,
      });
    }
  }
  // dg shows a ticket as blocked while a dependency is open; so do we.
  const byId = new Map(out.map(t => [t.id, t]));
  for (const t of out) {
    t.blocked = t.status === 'blocked' || t.dependsOn.some(d => byId.has(d) && !byId.get(d).closed);
  }
  return out;
}

module.exports = { loadTickets, splitFrontmatter, fmScalar, fmList };
