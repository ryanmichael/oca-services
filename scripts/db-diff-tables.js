#!/usr/bin/env node
'use strict';

// Which tables differ between two SQLite files?  (parallel lanes Phase 5)
//
//   node scripts/db-diff-tables.js <old.db> <new.db> [--json]
//   node scripts/db-diff-tables.js --rev <git-rev> [<new.db>]
//       --rev compares storage/oca.db as committed at <git-rev> against
//       <new.db> (default: the working-tree storage/oca.db).
//
// Prints one line per changed table: rows before -> after, and whether the
// table was added or dropped. Exit 0 always (it reports; callers decide).
// Hashes every row in rowid order, so it sees UPDATEs that keep the count.
//
// The pre-push hook uses it to tell a hand edit of oca.db (tables other than
// the bookkeeping ones changed, and no migration file in the range) from the
// routine DB commits: applying migrations and stamping corrections_log.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');

function tableDigests(file) {
  // Read-only and immutable: never creates or replays a -wal next to `file`.
  const db = new DatabaseSync(`file:${path.resolve(file)}?immutable=1`, { readOnly: true });
  try {
    const tables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    ).all().map(r => r.name);
    const out = {};
    for (const t of tables) {
      const q = `"${t.replace(/"/g, '""')}"`;
      const h = crypto.createHash('sha256');
      let n = 0;
      let rows;
      try { rows = db.prepare(`SELECT * FROM ${q} ORDER BY rowid`).iterate(); }
      catch { rows = db.prepare(`SELECT * FROM ${q}`).iterate(); }   // WITHOUT ROWID
      for (const r of rows) {
        h.update(JSON.stringify(Object.values(r), (_, v) =>
          (v instanceof Uint8Array ? Buffer.from(v).toString('base64') : typeof v === 'bigint' ? String(v) : v)));
        h.update('\n');
        n++;
      }
      out[t] = { rows: n, sha: h.digest('hex') };
    }
    return out;
  } finally { db.close(); }
}

function diff(oldFile, newFile) {
  const a = tableDigests(oldFile), b = tableDigests(newFile);
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const changed = [];
  for (const t of names) {
    if (!a[t]) changed.push({ table: t, change: 'added', before: 0, after: b[t].rows });
    else if (!b[t]) changed.push({ table: t, change: 'dropped', before: a[t].rows, after: 0 });
    else if (a[t].sha !== b[t].sha) changed.push({ table: t, change: 'changed', before: a[t].rows, after: b[t].rows });
  }
  return changed;
}

function blobAt(rev) {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oca-dbdiff-')), 'old.db');
  fs.writeFileSync(tmp, execFileSync('git', ['show', `${rev}:storage/oca.db`], { maxBuffer: 1 << 30 }));
  return tmp;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const pos = args.filter(a => a !== '--json');
  let oldFile, newFile;
  if (pos[0] === '--rev') {
    oldFile = blobAt(pos[1]);
    newFile = pos[2] || 'storage/oca.db';
  } else {
    [oldFile, newFile] = pos;
  }
  if (!oldFile || !newFile) {
    console.error('usage: db-diff-tables.js <old.db> <new.db> [--json] | --rev <rev> [<new.db>]');
    process.exit(64);
  }
  const changed = diff(oldFile, newFile);
  if (json) { console.log(JSON.stringify(changed)); process.exit(0); }
  if (!changed.length) console.log('(no table differs)');
  for (const c of changed) console.log(`${c.table}\t${c.change}\t${c.before} -> ${c.after} rows`);
}

module.exports = { diff, tableDigests };
