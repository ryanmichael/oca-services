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

function openDb() {
  const { DatabaseSync } = require('node:sqlite');
  if (!fs.existsSync(DB_PATH)) return null;
  return new DatabaseSync(DB_PATH, { readonly: true });
}

function openDbWrite() {
  const { DatabaseSync } = require('node:sqlite');
  if (!fs.existsSync(DB_PATH)) return null;
  return new DatabaseSync(DB_PATH);
}

module.exports = { openDb, openDbWrite };
