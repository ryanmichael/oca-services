'use strict';

const fs   = require('fs');
const path = require('path');

const ROOT   = path.resolve(__dirname, '..', '..');
// OCA_DB_PATH points the server (and anything else opening the DB through
// here) at another copy. The e2e suite uses it so a run that writes (a
// parish-admin token, its last_used_at) never touches the git-tracked
// storage/oca.db (playwright.config.js). Unset everywhere else.
const DB_PATH = process.env.OCA_DB_PATH
  ? path.resolve(process.env.OCA_DB_PATH)
  : path.join(ROOT, 'storage', 'oca.db');

// How long a connection waits for another connection's lock before SQLite
// gives up with SQLITE_BUSY ("database is locked"). Before GL-136 it was 0:
// two servers sharing storage/oca.db (a boot migration check, the WAL
// checkpoint when a write connection closes) made a read fail at once, and
// the reader's catch rendered the service with that source's saints missing.
// OCA_DB_BUSY_TIMEOUT_MS is for tests (the locked-DB contract holds a lock
// longer than a short timeout); read on every open.
const DEFAULT_BUSY_TIMEOUT_MS = 5000;
function busyTimeoutMs() {
  const v = parseInt(process.env.OCA_DB_BUSY_TIMEOUT_MS, 10);   // unset, '' or junk → NaN
  return v >= 0 ? v : DEFAULT_BUSY_TIMEOUT_MS;
}

// NOTE (GL-136): this used to pass `{ readonly: true }`. node:sqlite spells
// the option `readOnly` and ignores unknown keys, so these handles have always
// been read-write (checked: an INSERT through one succeeds). Kept read-write
// here so no caller changes behaviour; making them truly read-only is its own
// change (every caller must be checked for writes, and a read-only handle
// cannot create a missing -shm file).
function openDb() {
  const { DatabaseSync } = require('node:sqlite');
  if (!fs.existsSync(DB_PATH)) return null;
  return new DatabaseSync(DB_PATH, { timeout: busyTimeoutMs() });
}

function openDbWrite() {
  const { DatabaseSync } = require('node:sqlite');
  if (!fs.existsSync(DB_PATH)) return null;
  return new DatabaseSync(DB_PATH, { timeout: busyTimeoutMs() });
}

/**
 * A source reader could not read the database (locked past the busy timeout,
 * a missing table, a corrupt file). Thrown instead of returning the reader's
 * "nothing here" value ({} / [] / null): a service rendered from an empty
 * source is a service with its commemorations missing, served as if correct
 * (GL-136). The routes answer it with a 5xx.
 */
class DbReadError extends Error {
  constructor(where, cause) {
    super(`${where}: ${cause?.message}`, { cause });
    this.name    = 'DbReadError';
    this.where   = where;
    this.errcode = cause?.errcode;   // 5 = SQLITE_BUSY
  }
}

/** True for an error raised by node:sqlite (open, prepare or step). */
function isDbError(err) {
  return !!err && (err.code === 'ERR_SQLITE_ERROR' || err instanceof DbReadError);
}

/**
 * For a reader's catch: a database error is rethrown as a DbReadError (and
 * logged); anything else returns, so the caller keeps its old handling.
 */
function surfaceDbError(err, where) {
  if (!isDbError(err)) return;
  if (err instanceof DbReadError) throw err;
  console.error(`${where} DB error:`, err.message);
  throw new DbReadError(where, err);
}

module.exports = {
  openDb, openDbWrite, DbReadError, isDbError, surfaceDbError,
  busyTimeoutMs, DEFAULT_BUSY_TIMEOUT_MS,
};
