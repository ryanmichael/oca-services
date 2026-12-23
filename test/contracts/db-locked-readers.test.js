'use strict';

/**
 * Contract: a source reader that cannot read oca.db says so (GL-136).
 *
 * Before GL-136 every Menaion / DB-source reader wrapped its query in
 * `try { … } catch { return {} / [] / null }`, and connections had no busy
 * timeout. Two servers sharing storage/oca.db (a boot migration check, the WAL
 * checkpoint when a write connection closes) made a read fail at once with
 * SQLITE_BUSY, and the render went out with that source's saints MISSING: an
 * /api/liturgy with 1 troparion, 1 kontakion and a 2nd Epistle where the true
 * render has 3 troparia, 2 kontakia, 1 Epistle. Nothing logged it. Seen as
 * jurisdiction-propers-store flaking beside jurisdiction-propers-every-route
 * at --test-concurrency=2 (4 of 6 runs); the same swallow ran in production.
 *
 * The lock: a second connection in WAL mode with locking_mode=EXCLUSIVE and an
 * open write transaction. That blocks readers (a plain BEGIN EXCLUSIVE does
 * not, in WAL). The DB is a temp COPY (OCA_DB_PATH), never storage/oca.db.
 *
 *   INV-1  unlocked, each reader returns its real content (the probe can pass).
 *   INV-2  locked past the busy timeout, each reader THROWS a DbReadError; it
 *          does not return the empty value it returns for "nothing here".
 *          And it waited for the timeout first (the timeout is applied).
 *   INV-3  locked for LESS than the busy timeout (a lock held by another
 *          process, released while the reader waits), the reader returns the
 *          real content: the flake's cause, fixed.
 *   INV-5  the helpers: only a node:sqlite error (or a DbReadError) is a DB
 *          error; anything else is left to the reader's old handling; a
 *          DbReadError passes through a second reader's catch unwrapped; the
 *          busy timeout's env override.
 *   INV-6  route guards, the handler called with a stubbed ctx: /api/days and
 *          /api/choir-prep rethrow a DB error from the day's list but keep
 *          their old "no list" for any other error; a throw in the async body
 *          of /api/matins or /api/kneeling-vespers answers 500, not a hang.
 *   INV-4  over HTTP, a locked DB answers a service request with a 5xx, never
 *          a 200 with the day's commemorations missing (and never a hang:
 *          /api/matins had no catch on its async body and hung for 300 s).
 *
 * FALSIFIED (2026-12-22): with `surfaceDbError(...)` removed from the readers'
 * catch blocks (the old `catch { return [] }`), INV-2 fails for every reader
 * and INV-4 gets 200s (service, liturgy, matins); with `timeout:` removed
 * from openDb(), INV-2 (failed after 1 ms) and INV-3 fail; with the new
 * `.catch` removed from api-matins.js, INV-4 matins hangs until the 30 s abort.
 * scripts/falsify-guards.js: 14 of 16 mutations killed; the 2 survivors are
 * `if (!res.headersSent) -> true` in the new route .catch blocks (reached only
 * by a throw after writeHead).
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3253); // distinct: see sibling contract tests for the port ledger
const BASE = `http://localhost:${PORT}`;

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gl136-locked-db-'));
const DB_COPY = path.join(TMP, 'oca.db');
const BUSY_MS = 300;

// Point THIS process's readers at the copy, with a short busy timeout, before
// anything requires server-lib/cache/sqlite.js (it reads OCA_DB_PATH once).
{
  const { DatabaseSync } = require('node:sqlite');
  const src = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'));
  src.exec(`VACUUM INTO '${DB_COPY.replace(/'/g, "''")}'`);
  src.close();
  const c = new DatabaseSync(DB_COPY);
  c.exec('PRAGMA journal_mode=WAL');
  c.close();
}
process.env.OCA_DB_PATH = DB_COPY;
process.env.OCA_DB_BUSY_TIMEOUT_MS = String(BUSY_MS);

const { DatabaseSync } = require('node:sqlite');
const { DbReadError, isDbError, surfaceDbError, busyTimeoutMs, DEFAULT_BUSY_TIMEOUT_MS } = require('../../server-lib/cache/sqlite');
const menaion = require('../../server-lib/sources/menaion');
const dbSource = require('../../server-lib/sources/db-source');
const { getGeneralMenaionTexts } = require('../../server-lib/sources/general-menaion');

// Each reader with arguments that find real rows in the shipped DB, and the
// check that what came back is that content (not the "nothing here" value).
const nicholasId = () => menaion.getMenaionRanked(12, 6).principal.id;
const READERS = [
  ['buildDbSource',   () => dbSource.buildDbSource('2026-03-24', 'yy'),        r => Object.keys(r).length > 0],
  ['getDbBlocks',     () => dbSource.getDbBlocks('2026-03-24', 'yy'),          r => r.length > 0],
  ['getMenaionRanked', () => menaion.getMenaionRanked(12, 6),                   r => /Nicholas/.test(r?.principal?.title)],
  ['getMenaionDayList', () => menaion.getMenaionDayList(12, 6),                r => /Nicholas/.test(r?.principal)],
  ['getSticheraDay',  () => menaion.getSticheraDay(12, 6),                     r => r?.some(c => c.stichera.length > 0)],
  ['getMenaionDay',   () => menaion.getMenaionDay(12, 6),                      r => r?.some(c => c.troparia.length > 0)],
  ['getMenaionPatron', (id) => menaion.getMenaionPatron(id),                   r => !!r?.troparion?.text],
  ['getLeavetakingFeastStichera', () => menaion.getLeavetakingFeastStichera(8, 23,
      { title: 'Leavetaking of the Dormition' }),                             r => r?.stichera?.length > 0],
  ['getMenaionHymn',  () => menaion.getMenaionHymn({ month: 12, day: 6, title: 'Saint Nicholas',
      section: 'aposticha', order: 1 }),                                      r => !!r?.text],
  ['getGeneralMenaionTexts', () => getGeneralMenaionTexts('martyr', 'Martyr Test', null), r => r?.length > 0],
];

/** Hold a reader-blocking lock on the copy from this process. Returns release(). */
function lockHere() {
  const h = new DatabaseSync(DB_COPY);
  h.exec('PRAGMA locking_mode=EXCLUSIVE');
  h.exec('BEGIN EXCLUSIVE');
  h.exec("CREATE TABLE IF NOT EXISTS _gl136_lock (x)");
  h.exec('INSERT INTO _gl136_lock VALUES (1)');
  return () => { h.exec('ROLLBACK'); h.close(); };
}

/** Hold the same lock from ANOTHER process for `ms`; resolves once it is held. */
function lockElsewhere(ms) {
  const script = `
    const { DatabaseSync } = require('node:sqlite');
    const h = new DatabaseSync(process.argv[1]);
    h.exec('PRAGMA locking_mode=EXCLUSIVE'); h.exec('BEGIN EXCLUSIVE');
    h.exec('CREATE TABLE IF NOT EXISTS _gl136_lock (x)'); h.exec('INSERT INTO _gl136_lock VALUES (1)');
    process.stdout.write('locked\\n');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.argv[2]));
    h.exec('ROLLBACK'); h.close();`;
  const child = spawn(process.execPath, ['-e', script, DB_COPY, String(ms)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const done = new Promise(r => child.on('exit', r));
  return new Promise((resolve, reject) => {
    child.stdout.on('data', d => { if (/locked/.test(String(d))) resolve({ done }); });
    child.on('exit', code => reject(new Error(`lock holder exited (${code}) before locking`)));
  });
}

after(() => fs.rmSync(TMP, { recursive: true, force: true }));

describe('GL-136: DB readers on a locked oca.db', () => {
  let patronId;
  before(() => { patronId = nicholasId(); });

  it('INV-1: unlocked, every reader returns its real content', () => {
    for (const [name, read, isReal] of READERS) {
      assert.ok(isReal(read(patronId)), `${name}: no content from the unlocked copy (the probe could never pass)`);
    }
  });

  it('INV-2: locked past the busy timeout, every reader throws a DbReadError after waiting', () => {
    const release = lockHere();
    try {
      for (const [name, read] of READERS) {
        const t0 = Date.now();
        let got, err;
        try { got = read(patronId); } catch (e) { err = e; }
        const waited = Date.now() - t0;
        assert.ok(err, `${name}: returned ${JSON.stringify(got)?.slice(0, 80)} on a locked DB instead of erroring`);
        assert.ok(err instanceof DbReadError, `${name}: threw ${err && err.name}: ${err && err.message}`);
        assert.match(err.message, /locked|busy/i, `${name}: ${err.message}`);
        assert.equal(err.errcode, 5, `${name}: errcode ${err.errcode}, not SQLITE_BUSY`);
        assert.ok(waited >= BUSY_MS * 0.8, `${name}: failed after ${waited} ms; the ${BUSY_MS} ms busy timeout was not applied`);
      }
    } finally { release(); }
  });

  it('INV-3: a lock released within the busy timeout is waited out, and the reader returns the real content', async () => {
    // The reader below blocks this thread; the holder is another process and
    // releases on its own clock. 150 ms lock < 2000 ms timeout.
    process.env.OCA_DB_BUSY_TIMEOUT_MS = '2000';
    try {
      for (const [name, read, isReal] of READERS) {
        const { done } = await lockElsewhere(150);
        assert.ok(isReal(read(patronId)), `${name}: a 150 ms lock was not waited out`);
        await done;
      }
    } finally { process.env.OCA_DB_BUSY_TIMEOUT_MS = String(BUSY_MS); }
  });
});

describe('GL-136: a service request on a locked DB is an error, not a render with saints missing', () => {
  let server;
  const stderr = [];
  before(async () => {
    server = spawn(process.execPath, ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT), LOG_LEVEL: 'silent',
             OCA_DB_PATH: DB_COPY, OCA_DB_BUSY_TIMEOUT_MS: String(BUSY_MS) },
    });
    server.stdout.resume();
    server.stderr.on('data', d => stderr.push(String(d)));
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      try { if ((await fetch(`${BASE}/healthz`)).ok) return; } catch (_) {}
      await new Promise(r => setTimeout(r, 300));
    }
    throw new Error(`server did not start on :${PORT}\n${stderr.join('').slice(-2000)}`);
  });
  after(() => { if (server) server.kill(); });

  // Each reads the Menaion from the DB: Saturday-evening Vespers of 12-05 and
  // the Liturgy of 12-06 (St Nicholas), and weekday Matins of 12-10 (a stub
  // date: no variable-sources/menaion file, so its troparion comes from the
  // DB; Sunday 12-06 Matins reads a JSON file and never touches the DB).
  // Locked first, so nothing of them is cached; then, unlocked, the same
  // request answers 200 (the 5xx was the lock, not the date).
  // /api/days and /api/choir-prep list the day's commemorations from the DB
  // (getMenaionDayListOn); each wrapped it in `catch (_) {}`, so a locked DB
  // listed the day with no saints.
  for (const p of ['/api/service?date=2026-12-05', '/api/liturgy?date=2026-12-06', '/api/matins?date=2026-12-10',
                   '/api/days?from=2026-12-17&to=2026-12-17', '/api/choir-prep?date=2026-12-18']) {
    it(`INV-4: ${p} → 5xx while the DB is locked, 200 once it is not`, async () => {
      const held = await lockElsewhere(BUSY_MS * 6);
      try {
        // A hang (a route whose async body has no catch) fails here, not at 300 s.
        const r = await fetch(BASE + p, { signal: AbortSignal.timeout(30000) });
        await r.arrayBuffer();
        assert.ok(r.status >= 500, `${p} answered ${r.status} on a locked DB (a render with the DB's saints missing)`);
      } finally { await held.done; }
      const ok = await fetch(BASE + p, { signal: AbortSignal.timeout(30000) });
      await ok.arrayBuffer();
      assert.equal(ok.status, 200, `${p} unlocked → ${ok.status}`);
    });
  }
});

describe('GL-136: the DB-error helpers', () => {
  const sqliteErr = Object.assign(new Error('database is locked'), { code: 'ERR_SQLITE_ERROR', errcode: 5 });

  it('INV-5a: isDbError is true for a node:sqlite error and a DbReadError only', () => {
    assert.equal(isDbError(sqliteErr), true);
    assert.equal(isDbError(new DbReadError('r', sqliteErr)), true);
    assert.equal(isDbError(new TypeError('x is undefined')), false);
    assert.equal(isDbError(null), false);
    assert.equal(isDbError(undefined), false);
  });

  it('INV-5b: surfaceDbError leaves a non-DB error to the caller, wraps a SQLite one, passes a DbReadError through', () => {
    assert.equal(surfaceDbError(new TypeError('x is undefined'), 'reader'), undefined);
    assert.throws(() => surfaceDbError(sqliteErr, 'reader'),
      e => e instanceof DbReadError && e.message === 'reader: database is locked' && e.errcode === 5 && e.cause === sqliteErr);
    const inner = new DbReadError('inner', sqliteErr);
    assert.throws(() => surfaceDbError(inner, 'outer'), e => e === inner, 'a DbReadError is rethrown as is, not wrapped again');
  });

  it('INV-5c: the busy timeout defaults to 5 s; OCA_DB_BUSY_TIMEOUT_MS overrides it with a non-negative integer only', () => {
    const saved = process.env.OCA_DB_BUSY_TIMEOUT_MS;
    try {
      delete process.env.OCA_DB_BUSY_TIMEOUT_MS;
      assert.equal(busyTimeoutMs(), DEFAULT_BUSY_TIMEOUT_MS);
      assert.equal(DEFAULT_BUSY_TIMEOUT_MS, 5000);
      for (const [v, want] of [['', 5000], ['junk', 5000], ['-1', 5000], ['0', 0], ['250', 250]]) {
        process.env.OCA_DB_BUSY_TIMEOUT_MS = v;
        assert.equal(busyTimeoutMs(), want, `OCA_DB_BUSY_TIMEOUT_MS=${JSON.stringify(v)}`);
      }
    } finally { process.env.OCA_DB_BUSY_TIMEOUT_MS = saved; }
  });
});

describe('GL-136: route guards, handler called with a stubbed ctx', () => {
  let ctx;
  before(() => {
    const quiet = console.log; console.log = () => {};
    try { ctx = require('../../server-lib').boot(); } finally { console.log = quiet; }
  });

  /** Call a route handler; resolve { status, body }, { threw }, or { hung }. */
  function call(route, url, overrides) {
    const handle = require(`../../server-lib/routes/${route}`);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ hung: true }), 10000);
      const done = v => { clearTimeout(timer); resolve(v); };
      const res = {
        headersSent: false, statusCode: 200,
        setHeader() {}, getHeader() {}, on() {}, once() {}, write() {},
        writeHead(s) { this.statusCode = s; this.headersSent = true; return this; },
        end(b) { done({ status: this.statusCode, body: String(b || '') }); },
      };
      try { handle({ url, method: 'GET', headers: {} }, res, { ...ctx, ...overrides }); }
      catch (e) { done({ threw: e }); }
    });
  }
  const dbErr = () => new DbReadError('getMenaionDayList', Object.assign(new Error('database is locked'), { code: 'ERR_SQLITE_ERROR', errcode: 5 }));

  for (const [route, url] of [['api-days', '/api/days?from=2026-12-17&to=2026-12-17'],
                              ['api-choir-prep', '/api/choir-prep?date=2026-12-18']]) {
    it(`INV-6: ${route} rethrows a DB error from the day's list, and keeps "no list" for any other error`, async () => {
      const r = await call(route, url, { getMenaionDayListOn: () => { throw dbErr(); } });
      assert.ok(r.threw instanceof DbReadError, `${route}: a DB error from the day's list was ${r.threw ? 'thrown as ' + r.threw.name : 'swallowed (' + r.status + ')'}`);
      const ok = await call(route, url, { getMenaionDayListOn: () => { throw new TypeError('not a DB error'); } });
      assert.equal(ok.status, 200, `${route}: a non-DB error from the day's list → ${ok.threw ? 'threw ' + ok.threw.message : ok.hung ? 'hung' : ok.status}`);
    });
  }

  for (const [route, url, stub] of [
    ['api-matins', '/api/matins?date=2026-12-10', 'getDayOfWeek'],
    ['api-kneeling-vespers', '/api/kneeling-vespers?date=2027-06-20&translation=st-john-damascus-tyler', 'getOverlayFixed'],
  ]) {
    it(`INV-6: a throw in ${route}'s async body answers 500, not a hang`, async () => {
      const r = await call(route, url, { [stub]: () => { throw dbErr(); } });
      assert.ok(!r.hung, `${route}: no response in 10 s`);
      assert.equal(r.status, 500, `${route}: ${JSON.stringify(r).slice(0, 200)}`);
    });
  }
});
