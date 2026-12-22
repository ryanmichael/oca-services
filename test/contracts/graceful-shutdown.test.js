'use strict';

/**
 * Feature contract: a stopped server exits cleanly.
 *
 * Railway stops the old container with SIGTERM on every deploy. Until
 * 2026-12-22 server.js had no handler, so `npm start` ended with "npm error
 * signal SIGTERM" and Railway emailed "Deploy Crashed!" after healthy deploys.
 *
 *   INV-1 `npm start`, sent SIGTERM, exits 0 with no "npm error".
 *   INV-2 A request already in progress at SIGTERM still gets its response.
 *
 * Run: npm run test:contracts
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const net    = require('node:net');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3252); // distinct: enforced by test/contracts/port-ledger.test.js

/** Start a server; resolves once it listens. `exited` resolves with { code, signal, output }. */
function start(cmd, args) {
  const child = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
  let output = '';
  const exited = new Promise((resolve) =>
    child.on('close', (code, signal) => resolve({ code, signal, output })));
  const ready = new Promise((resolve, reject) => {
    const onData = (d) => { output += d; if (output.includes('Press Ctrl+C')) resolve(); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    exited.then(() => reject(new Error(`server exited before listening:\n${output}`)));
    setTimeout(() => reject(new Error(`server did not start:\n${output}`)), 20000).unref();
  });
  return ready.then(() => ({ child, exited }), (e) => { child.kill('SIGKILL'); throw e; });
}

describe('graceful shutdown on SIGTERM', () => {
  it('INV-1 npm start exits 0 with no npm error', { timeout: 40000 }, async () => {
    const { child, exited } = await start('npm', ['start']);
    child.kill('SIGTERM');
    const { code, signal, output } = await exited;
    assert.equal(signal, null, output);
    assert.equal(code, 0, output);
    assert.doesNotMatch(output, /npm error/);
  });

  it('INV-2 an in-progress request is answered', { timeout: 40000 }, async () => {
    const { child, exited } = await start(process.execPath, ['server.js']);
    const sock = net.connect(PORT, 'localhost');
    let reply = '';
    sock.on('data', (d) => { reply += d; });
    const closed = new Promise((resolve) => { sock.on('close', resolve); sock.on('error', resolve); });
    // Half a request, then SIGTERM, then the rest: in progress by construction.
    sock.write('GET /healthz HTTP/1.1\r\nHost: localhost\r\n');
    await new Promise((r) => setTimeout(r, 300));
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    sock.write('Connection: close\r\n\r\n');
    await closed;
    assert.match(reply, /^HTTP\/1\.1 200 /);
    const { code, signal } = await exited;
    assert.deepEqual({ code, signal }, { code: 0, signal: null });
  });
});
