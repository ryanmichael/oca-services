'use strict';

const { defineConfig, devices } = require('@playwright/test');
const { offsetPort, E2E_BASE_PORT } = require('./test/_shared/port-offset.js');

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
    env: { PORT: String(PORT) },
  },
});
