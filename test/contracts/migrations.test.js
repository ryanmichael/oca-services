'use strict';

/**
 * Feature contract: a schema migration that fails is REPORTED, by file name,
 * and every migration in storage/migrations/ applies cleanly to the committed
 * database.
 *
 * Until 2026-12-12 `runMigrations` threw on the first failing file, boot
 * swallowed the error, and /healthz said {"ok":true}. 11 of 22 migrations sat
 * unrecorded from 2026-08-29 to 2026-12-12 — their effects had been written to
 * oca.db by hand, so each re-run hit a UNIQUE constraint — and any NEW
 * migration would have been queued behind them and silently never run.
 * See memory: project_migrations_abort_silently.
 *
 * No server, no port: runs the migrator against temp copies.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..', '..');
const DB = path.join(ROOT, 'storage', 'oca.db');
const MIGRATIONS = path.join(ROOT, 'storage', 'migrations');
const { runMigrations, listMigrationFiles, getMigrationStatus } =
  require('../../server-lib/storage/migrations');

let tmp;
before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oca-migrations-')); });
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

/** A consistent copy of oca.db, WAL included (a plain cp can miss the WAL). */
function copyCommittedDb(dest) {
  const src = new DatabaseSync(DB, { readOnly: true });
  try { src.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`); } finally { src.close(); }
}

describe('schema migrations', () => {
  it('INV-1: every migration in storage/migrations/ applies cleanly to the committed DB', () => {
    const files = listMigrationFiles();
    // INV-3 for INV-1: the detector must be looking at real files, or "no
    // failure" would pass over an empty set.
    assert.ok(files.length >= 22, `expected the migration files, found ${files.length}`);

    const copy = path.join(tmp, 'committed.db');
    copyCommittedDb(copy);
    const result = runMigrations({ dbPath: copy });
    assert.equal(result.failed, null,
      result.failed && `migration ${result.failed.file} fails against the committed DB: ` +
      `${result.failed.error}. ${result.pending.length} file(s) not run (it and every file after it): ` +
      result.pending.join(', '));
    assert.deepEqual(result.pending, []);

    const recorded = new DatabaseSync(copy, { readOnly: true });
    try {
      const names = new Set(recorded.prepare('SELECT filename FROM _schema_migrations').all().map(r => r.filename));
      for (const f of files) assert.ok(names.has(f), `${f} not recorded after a clean run`);
    } finally { recorded.close(); }
  });

  it('INV-2: a failing migration is named, later files are not run, earlier ones are kept', () => {
    const dir = path.join(tmp, 'broken');
    fs.mkdirSync(dir);
    const db = path.join(tmp, 'broken.db');
    const seed = new DatabaseSync(db);
    seed.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT UNIQUE)');
    // Recorded table already exists, so nothing is bootstrapped as applied.
    seed.exec('CREATE TABLE _schema_migrations (filename TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
    seed.close();

    fs.writeFileSync(path.join(dir, '001-good.sql'), "INSERT INTO t (v) VALUES ('a');");
    // Fails on its SECOND statement, inside a transaction: the first insert
    // must not survive.
    fs.writeFileSync(path.join(dir, '002-bad.sql'),
      "BEGIN;\nINSERT INTO t (v) VALUES ('b');\nINSERT INTO t (v) VALUES ('a');\nCOMMIT;");
    fs.writeFileSync(path.join(dir, '003-later.sql'), "INSERT INTO t (v) VALUES ('c');");

    const result = runMigrations({ dbPath: db, dir });
    assert.deepEqual(result.applied, ['001-good.sql']);
    assert.ok(result.failed, 'a failing migration must be reported, not thrown away');
    assert.equal(result.failed.file, '002-bad.sql');
    assert.match(result.failed.error, /UNIQUE/);
    assert.deepEqual(result.pending, ['002-bad.sql', '003-later.sql']);

    const status = getMigrationStatus();
    assert.equal(status.ok, false, '/healthz status must show the failure');
    assert.equal(status.failed.file, '002-bad.sql');

    const check = new DatabaseSync(db, { readOnly: true });
    try {
      const vals = check.prepare('SELECT v FROM t ORDER BY v').all().map(r => r.v);
      assert.deepEqual(vals, ['a'], 'the failed file left nothing half-applied; the later file did not run');
      const rec = check.prepare('SELECT filename FROM _schema_migrations ORDER BY filename').all().map(r => r.filename);
      assert.deepEqual(rec, ['001-good.sql']);
    } finally { check.close(); }
  });

  it('INV-3: once the bad file is fixed, the queue drains', () => {
    const dir = path.join(tmp, 'broken');
    const db = path.join(tmp, 'broken.db');
    fs.writeFileSync(path.join(dir, '002-bad.sql'), "INSERT INTO t (v) VALUES ('b');");
    const result = runMigrations({ dbPath: db, dir });
    assert.equal(result.failed, null);
    assert.deepEqual(result.applied, ['002-bad.sql', '003-later.sql']);
    assert.equal(getMigrationStatus().ok, true);
  });
});
