'use strict';
/**
 * One dg round at a time. A round is many commands with long quiet gaps
 * between them (a drain waits, a judge reads), so a lock held by one command is
 * not enough: `begin` claims the board and prints a code, and every command
 * that changes something must carry that code (`--run <code>`) while the claim
 * is live. Without this a second round could end and release the parked
 * tickets in the middle of the first one's measurement (2026-12-22).
 *
 * A claim is live while one of its commands runs, or for STALE_MIN minutes
 * after its last command: a round that died is out of the way before the next
 * scheduled one (every 3 h).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const STALE_MIN = 60;
const MAX_COMMAND_MIN = 360; // a pid older than this may be someone else's by now

function read(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  try { return JSON.parse(text); } catch {
    // Half-written or damaged: count it from the file's own time, never as absent.
    return { code: '(unreadable)', touchedAt: fs.statSync(file).mtime.toISOString() };
  }
}

function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function isLive(c, now = Date.now()) {
  if (!c) return false;
  const min = (now - Date.parse(c.touchedAt)) / 60000;
  return min < STALE_MIN || (min < MAX_COMMAND_MIN && alive(c.pid));
}

function write(file, c) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(c) + '\n');
  fs.renameSync(tmp, file);
}

/** Take the claim. { code } on success, { other } when a live round holds it. */
function take(file, extra = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const now = new Date().toISOString();
  const mine = { code: crypto.randomBytes(3).toString('hex'), startedAt: now, touchedAt: now, ...extra };
  try {
    fs.writeFileSync(file, JSON.stringify(mine) + '\n', { flag: 'wx' });
    return { code: mine.code };
  } catch (e) { if (e.code !== 'EEXIST') throw e; }
  const old = read(file);
  if (!old) return take(file, extra); // ended this instant
  if (isLive(old)) return { other: old };
  // Two rounds may find the same dead claim: only one can create this file,
  // and it looks again before it overwrites.
  const turn = `${file}.takeover`;
  try { fs.writeFileSync(turn, '', { flag: 'wx' }); } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    if (Date.now() - fs.statSync(turn).mtimeMs > 60000) fs.rmSync(turn, { force: true }); // its owner died; next try wins
    return { other: old };
  }
  try {
    const again = read(file);
    if (again && isLive(again)) return { other: again };
    write(file, mine);
    return { code: mine.code, tookOver: old.code };
  } finally { fs.rmSync(turn, { force: true }); }
}

/** Renew a claim. false when it is no longer this round's. */
function touch(file, code, pid = null) {
  const c = read(file);
  if (!c || c.code !== code) return false;
  // A short command beside a long one (status during a drain) leaves the long
  // one's pid in place, or the round would look dead an hour into the wait.
  const keep = c.pid !== process.pid && alive(c.pid);
  write(file, { ...c, touchedAt: new Date().toISOString(), pid: keep ? c.pid : pid });
  return true;
}

function drop(file, code) {
  const c = read(file);
  if (c && c.code === code) fs.rmSync(file, { force: true });
}

module.exports = { read, isLive, take, touch, drop, STALE_MIN };
