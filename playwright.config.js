'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { defineConfig, devices } = require('@playwright/test');
const { offsetPort, E2E_BASE_PORT } = require('./test/_shared/port-offset.js');

// The suite runs on a COPY of storage/oca.db. A spec that writes (15's
// parish-admin token; every authenticated visit stamps last_used_at) used to
// leave the git-tracked DB modified with no row changed, and a dirty tree makes
// scripts/promote.sh refuse. The copy is made once, in the runner: workers
// re-load this config but inherit OCA_DB_PATH, and server-lib/cache/sqlite.js
// honours it in the test server and in the specs alike.
if (!process.env.OCA_DB_PATH) {
  const { DatabaseSync } = require('node:sqlite');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oca-e2e-db-'));
  const copy = path.join(dir, 'oca.db');
  const src = new DatabaseSync(path.join(__dirname, 'storage', 'oca.db'), { readOnly: true });
  try { src.exec(`VACUUM INTO '${copy.replace(/'/g, "''")}'`); } finally { src.close(); }
  process.env.OCA_DB_PATH = copy;
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* best effort */ } });
}

// E2E_PORT pins the exact port. Otherwise the base (3080; it was 3098 until
// 2026-12-12, which was also patron-of-temple's contract port) plus this
// checkout's offset, so a worktree's e2e run never lands on the main
// checkout's server.
const PORT = Number(process.env.E2E_PORT || offsetPort(E2E_BASE_PORT));

module.exports = defineConfig({
  testDir: './test/e2e',
  fullyParallel: false,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `node server.js`,
    url: `http://localhost:${PORT}`,
    timeout: 30_000,
    // Never borrow a server already on the port: it may be another checkout's
    // (other code, other oca.db). If the port is busy, fail and say so.
    reuseExistingServer: false,
    env: { PORT: String(PORT), OCA_DB_PATH: process.env.OCA_DB_PATH },
  },
});
