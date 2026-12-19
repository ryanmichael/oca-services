'use strict';

// /healthz/propers — the jurisdiction-propers check for the next 4 Sundays
// (GL-069), run by the deployed server against its own store.
//
// For each jurisdiction with propers (listed in JURISDICTION_PUBLIC, or a
// directory in the store or in local-sources/) and each of the next 4 Sundays:
// is there a file, does every section in it apply to that Sunday's Liturgy,
// and which variable sections still show OCA text. The Liturgy is rendered
// through the same /api/liturgy route a browser calls (in-process). A file
// for a jurisdiction not yet public is applied here only to measure it; the
// site does not serve it.
//
// NAMES ONLY: dates, section names, block ids and counts. The texts are
// licensed (projects/antiochian-liturgy/CLAUDE.md): nothing here may carry
// one, and neither may a path. scripts/antiochian-check.js does the checking
// and prints this (`--upcoming`); the verification report prints it too.
//
// Not /healthz itself: that answers uptime monitors and must stay a few stat
// calls. This renders up to 4 Liturgies per jurisdiction, so the result is
// kept until a date, a file or a variable changes (or the process restarts).

const fs   = require('fs');
const path = require('path');
const {
  jurisdictionOf, nextSundays, peekJurisdictionPropers, applyJurisdictionPropers, LOCAL_DIR,
} = require('../overlays/jurisdiction-propers');
const { checkDate } = require('../../scripts/antiochian-check');

const NAME = /^[a-z-]+$/;
const listDir = d => { try { return fs.readdirSync(d); } catch (_) { return []; } };

/** Jurisdictions that have, or are meant to have, propers files. */
function jurisdictionsToCheck(env = process.env) {
  const names = new Set(String(env.JURISDICTION_PUBLIC || '').split(',').map(s => s.trim()).filter(Boolean));
  for (const dir of [env.JURISDICTION_PROPERS_DIR, LOCAL_DIR].filter(Boolean)) {
    for (const n of listDir(dir)) names.add(n);
  }
  // Only a real jurisdiction: an overlay of that id whose jurisdiction is
  // itself (the store also holds fixed-texts/, GL-058).
  return [...names].filter(n => NAME.test(n) && n !== 'oca' && jurisdictionOf(n) === n).sort();
}

const isPublic = (jur, env) => String(env.JURISDICTION_PUBLIC || '').split(',').map(s => s.trim()).includes(jur);

/** Changes when a date, a file or a variable does. */
function fingerprint(jurs, dates, env) {
  const parts = [env.JURISDICTION_PUBLIC || '', env.JURISDICTION_PROPERS_DIR || '', dates.join(',')];
  for (const j of jurs) for (const d of dates) {
    for (const dir of [LOCAL_DIR, env.JURISDICTION_PROPERS_DIR].filter(Boolean)) {
      try { const s = fs.statSync(path.join(dir, j, 'liturgy', `${d}.json`)); parts.push(`${j}/${d}:${s.mtimeMs}:${s.size}`); }
      catch (_) { /* no file */ }
    }
  }
  return parts.join('|');
}

/** The check itself. `render(url)` → { status, json } (callApi in production). */
async function runPropersCheck({ env = process.env, now = new Date(), render }) {
  const dates = nextSundays(4, now);
  const result = { sundays: dates, jurisdictions: {} };
  for (const jur of jurisdictionsToCheck(env)) {
    const rows = [];
    for (const date of dates) {
      const peeked = peekJurisdictionPropers(jur, 'liturgy', date, { env });
      let rendered = {};
      if (peeked.propers) {
        const r = await render(`/api/liturgy?date=${date}&translation=${jur}`);
        const json = r && r.json;
        if (!r || r.status !== 200 || !json || !Array.isArray(json.blocks)) {
          rendered = { error: `status ${r ? r.status : '?'}` };
        } else if (json.jurisdictionPropers && json.jurisdictionPropers.applied) {
          // Public: the route applied the file itself, so read its own report.
          rendered = { blocks: json.blocks, report: json.jurisdictionPropers };
        } else {
          // Not public yet: apply it here, to measure it only.
          rendered = applyJurisdictionPropers(json.blocks, peeked.propers);
        }
      }
      rows.push(checkDate(jur, date, peeked, rendered));
    }
    result.jurisdictions[jur] = {
      public: isPublic(jur, env),
      withFile: rows.filter(r => !['no-file', 'no-store', 'invalid'].includes(r.file)).length,
      dates: rows,
    };
  }
  return result;
}

let cached = null;   // { key, result }

async function healthzPropers(req, res, ctx) {
  try {
    const env = process.env;
    const jurs = jurisdictionsToCheck(env);
    const key = fingerprint(jurs, nextSundays(4), env);
    if (!cached || cached.key !== key) {
      const { callApi } = require('../parish-book/service-source');
      const result = await runPropersCheck({ env, render: url => callApi(ctx, url) });
      cached = { key, result };
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(cached.result));
  } catch (err) {
    // The message may come from a render; keep it out of the response.
    console.error('healthz/propers failed:', err && err.name);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'propers check failed' }));
  }
}

module.exports = { healthzPropers, runPropersCheck, jurisdictionsToCheck };
