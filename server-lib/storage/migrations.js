'use strict';

const fs   = require('fs');
const path = require('path');
const { openDbWrite } = require('../cache/sqlite');

const ROOT       = path.resolve(__dirname, '..', '..');
const MIGRATIONS = path.join(ROOT, 'storage', 'migrations');

function listMigrationFiles(dir = MIGRATIONS) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.sql'))
    .sort();
}

function ensureMigrationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    )
  `);
}

function appliedSet(db) {
  const rows = db.prepare('SELECT filename FROM _schema_migrations').all();
  return new Set(rows.map(r => r.filename));
}

// Brownfield bootstrap: the project shipped 3 SQL files in storage/migrations/
// that were applied by hand before the runner existed. On first creation of
// _schema_migrations, we mark every existing file as already-applied without
// running it, so the runner doesn't try to replay them.
function bootstrapHistorical(db, dir = MIGRATIONS) {
  const files = listMigrationFiles(dir);
  const stmt = db.prepare(
    'INSERT INTO _schema_migrations (filename, applied_at) VALUES (?, ?)'
  );
  const now = Date.now();
  for (const f of files) stmt.run(f, now);
  return files.length;
}

function applyOne(db, file, dir = MIGRATIONS) {
  const sql = fs.readFileSync(path.join(dir, file), 'utf8');
  // Each .sql file is responsible for its own BEGIN/COMMIT if it wants atomicity.
  // We do not wrap here because some files (e.g. CREATE INDEX) cannot run in
  // an implicit txn alongside other DDL in the same exec().
  db.exec(sql);
  db.prepare(
    'INSERT INTO _schema_migrations (filename, applied_at) VALUES (?, ?)'
  ).run(file, Date.now());
}

// Last result of runMigrations() in this process, for /healthz. null until the
// first run. See getMigrationStatus().
let lastStatus = null;

/**
 * Apply pending migrations in filename order.
 *
 * STOPS at the first file that fails and REPORTS it: `failed` names the file
 * and the error, `pending` lists every file not run. Before 2026-12-12 the
 * loop threw on the first failure, boot swallowed the error, and /healthz said
 * ok:true — 11 of 22 migrations sat unrecorded for three months and any new
 * migration would silently never have run (see
 * project_migrations_abort_silently). Order matters (a later file may depend
 * on an earlier one), so it stops rather than skipping ahead.
 *
 * `dbPath` / `dir` are for tests; production uses storage/oca.db and
 * storage/migrations/.
 */
function runMigrations({ verbose = false, dbPath = null, dir = null } = {}) {
  const migrationsDir = dir || MIGRATIONS;
  let db;
  if (dbPath) {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(dbPath);
  } else {
    db = openDbWrite();
  }
  if (!db) {
    if (verbose) console.warn('[migrate] storage/oca.db not found; skipping');
    lastStatus = { ok: true, applied: [], pending: [], failed: null, skipped: 'no database' };
    return { applied: [], bootstrapped: 0, pending: [], failed: null };
  }
  try {
    const tableExisted = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='_schema_migrations'"
    ).get();
    ensureMigrationsTable(db);

    let bootstrapped = 0;
    if (!tableExisted) {
      bootstrapped = bootstrapHistorical(db, migrationsDir);
      if (verbose && bootstrapped > 0) {
        console.log(`[migrate] bootstrapped ${bootstrapped} historical migration(s) as already-applied`);
      }
    }

    const already = appliedSet(db);
    const pending = listMigrationFiles(migrationsDir).filter(f => !already.has(f));
    const applied = [];
    let failed = null;
    for (const file of pending) {
      if (verbose) console.log(`[migrate] applying ${file}`);
      try {
        applyOne(db, file, migrationsDir);
        applied.push(file);
      } catch (err) {
        // A file that opened BEGIN and failed mid-way leaves the transaction
        // open; roll it back so nothing half-applied is committed on close.
        try { db.exec('ROLLBACK'); } catch (_) { /* no open transaction */ }
        failed = { file, error: err.message };
        break;
      }
    }
    const notRun = pending.filter(f => !applied.includes(f));
    if (verbose && applied.length === 0 && bootstrapped === 0 && !failed) {
      console.log('[migrate] up to date');
    }
    lastStatus = { ok: !failed, applied, pending: notRun, failed };
    return { applied, bootstrapped, pending: notRun, failed };
  } finally {
    db.close();
  }
}

/** The last runMigrations() result in this process, or null if none ran. */
function getMigrationStatus() {
  return lastStatus;
}

module.exports = { runMigrations, listMigrationFiles, getMigrationStatus };
