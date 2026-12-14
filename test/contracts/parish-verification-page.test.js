/**
 * Feature contract: the parish-admin Verification page shows the CLI report's
 * figures, for the same commit.
 *
 * The page (GET /parish-admin/<parish>/verification, server-lib/verification/
 * page.js) cannot recompute on production — a full-year render of four
 * service classes plus a choir-packet-diff run — so it reads the snapshot
 * `npm run report:verification:record` writes beside the ledger
 * (audit/verification/<parish>.snapshot.json). Two ways that goes wrong:
 *   - the snapshot is stale: the ledger, the evidence, the sheets or a checked
 *     text changed after it was recorded, and the page tells a choir director
 *     something the CLI no longer says;
 *   - the page draws a figure other than the model's.
 * INV-1 (a GATE) catches the second, BY VALUE: every figure the page prints —
 * the topline band (share of everything sung, this week, to look at, last
 * four weeks), each tile's share of what is sung and its distinct texts,
 * each tone cell, each fixed-part mark, each saint/feast meter, each upcoming
 * service and its fixed parts not yet checked, the changed/wording lists —
 * equals the snapshot
 * model's, read independently of the page's code.
 *
 * INV-5 (a WARNING, never a failure; Ryan, 2026-12-13) reports the first: it
 * runs the CLI now (at the snapshot's as-of date, against a server of this
 * tree) and lists every figure where the fresh model differs from the
 * snapshot. A text correction or a newly filed packet makes the snapshot stale
 * until the next choir-week record; that must not block a push. When it warns,
 * re-record and commit the snapshot:
 *     node server.js &  npm run report:verification:record
 *
 * FALSIFIED 2026-12-13: one ledger slot's hash changed (sun-liturgy 11-29,
 * While the Clergy Commune) → the fresh-vs-snapshot check reported
 * "changes.rows: snapshot 0 · CLI 1" (now INV-5's warning); restored → quiet.
 * A page whose tone grid dropped its figures fails INV-1 on every tone cell.
 * FALSIFIED 2026-12-13 (text-level figures): the texts line printed ok + 1 and
 * the upcoming fixed-parts count printed n − 1 → INV-1 failed on 18 figures
 * (11 texts.*.ok, 7 upcoming.*.fixed); restored → passes.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3183);
const BASE = `http://localhost:${PORT}`;
const SLUG = 'st-john-damascus-tyler';
const { loadVerification, renderVerificationPage } = require(path.join(ROOT, 'server-lib', 'verification', 'page.js'));

let server;
before(async () => {
  server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
  server.stderr.on('data', () => {});
  const t0 = Date.now();
  for (;;) {
    try { const r = await fetch(`${BASE}/healthz`); if (r.ok) break; } catch (_) { /* not up yet */ }
    if (Date.now() - t0 > 30_000) throw new Error(`server on :${PORT} did not start`);
    await new Promise(r => setTimeout(r, 300));
  }
});
after(() => { if (server) server.kill(); });

const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Every figure the page prints: data-fig → its text (a mark: its state); list rows counted. */
function pageFigures(html) {
  const figs = {};
  const dup = [];
  for (const m of html.matchAll(/<\w+[^>]*?\sdata-fig="([^"]+)"([^>]*)>([^<]*)</g)) {
    const key = unesc(m[1]);
    if (key in figs) dup.push(key);
    const st = /\sdata-state="(\w+)"/.exec(m[2]);
    figs[key] = st ? st[1] : m[3].trim();
  }
  assert.deepEqual(dup, [], 'a figure key appears twice on the page');
  figs['changes.rows'] = String((html.match(/data-fig-row="changes"/g) || []).length);
  figs['wording.rows'] = String((html.match(/data-fig-row="wording"/g) || []).length);
  return figs;
}

/** The same figures, read straight from a model (independently of the page's code). */
function modelFigures(m, today) {
  const E = {};
  const sum = (c) => Object.values(c).reduce((a, b) => a + b, 0);
  const num = (v) => Number(v).toLocaleString('en-US');      // the page prints 2,004, not 2004
  E['sources.sheets'] = String(m.sources.sheets);
  E['sources.packets'] = String(m.sources.packets);
  E['sources.hand'] = String(m.sources.hand);
  for (const [id, c] of Object.entries(m.classes)) {
    E[`${id}.packets`] = String(c.packets);
    E[`${id}.services`] = String(c.services);
    const sung = c.sung ? sum(c.sung) : 0;
    if (sung) {
      // The tile: the share of what is sung there, then its distinct texts.
      E[`${id}.sung.pct`] = String(Math.round(100 * (c.sung.ok || 0) / sung));
      E[`${id}.sung.ok`] = num(c.sung.ok || 0);
      E[`${id}.sung.total`] = num(sung);
      for (const k of ['fixed', 'tones', 'dated']) {
        const tx = c.texts?.[k] ? sum(c.texts[k]) : 0;
        if (!tx) continue;
        E[`${id}.texts.${k}.ok`] = String(c.texts[k].ok || 0);
        E[`${id}.texts.${k}.total`] = String(tx);
      }
    } else {
      // A record from before the sung counts: the all-or-nothing tile rows.
      for (const k of ['fixed', 'tones', 'dated']) {
        const n = sum(c.tiles[k]);
        if (!n) continue;                                 // the tile says "none measured", no figure
        E[`${id}.${k}.ok`] = String(c.tiles[k].ok || 0);
        E[`${id}.${k}.total`] = String(n);
      }
    }
    for (const r of c.toneRows) r.cells.forEach((s, i) => { E[`${id}.tone.${r.section}.${i + 1}`] = s; });
    // A fixed part shown every week (not occasional), and measured or sourced.
    for (const r of c.fixedRows) if (!r.occasional && !(r.state === 'na' && !r.source)) E[`${id}.fixed.${r.section}`] = r.state;
    for (const r of c.datedRows) {
      E[`${id}.dated.${r.section}|${r.kind}.ok`] = String(r.counts.ok || 0);
      E[`${id}.dated.${r.section}|${r.kind}.total`] = String(r.total);
    }
  }
  for (const u of m.upcoming) {
    if (u.date < today) continue;
    E[`upcoming.${u.cls}.${u.date}.ok`] = String(u.parts.filter(p => p.state === 'ok').length);
    E[`upcoming.${u.cls}.${u.date}.total`] = String(u.parts.length);
    if ((u.fixedTodo || []).length) E[`upcoming.${u.cls}.${u.date}.fixed`] = String(u.fixedTodo.length);
  }
  E['changes.rows'] = String(m.changes.length);
  E['wording.rows'] = String(m.wording.length);

  // The topline band (absent for a record without sung counts).
  const all = {}, fam = {};
  for (const c of Object.values(m.classes)) {
    for (const [s, v] of Object.entries(c.sung || {})) {
      all[s] = (all[s] || 0) + v;
      fam[c.family] = fam[c.family] || {};
      fam[c.family][s] = (fam[c.family][s] || 0) + v;
    }
  }
  const n = sum(all);
  if (n) {
    E['topline.sung.pct'] = String(Math.round(100 * (all.ok || 0) / n));
    E['topline.sung.ok'] = num(all.ok || 0);
    E['topline.sung.total'] = num(n);
    E['topline.sung.diff'] = num(all.diff || 0);
    for (const [f, c] of Object.entries(fam)) if (sum(c)) E[`topline.${f}.pct`] = String(Math.round(100 * (c.ok || 0) / sum(c)));
    const end = new Date(Date.parse(`${today}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
    const week = m.upcoming.filter(u => u.date >= today && u.date <= end);
    if (week.length) {
      const parts = {};
      for (const u of week) for (const p of u.parts) parts[p.state] = (parts[p.state] || 0) + 1;
      E['topline.week.ok'] = String(parts.ok || 0);
      E['topline.week.total'] = String(sum(parts));
      E['topline.week.services'] = String(week.length);
      for (const s of ['diff', 'recheck', 'part', 'none']) if (parts[s]) E[`topline.week.${s}`] = String(parts[s]);
    }
    E['topline.look'] = String(m.changes.length + m.wording.length);
    E['topline.look.wording'] = String(m.wording.length);
    E['topline.look.changes'] = String(m.changes.length);
    const prog = m.progress || [];
    const last = prog.length ? prog[prog.length - 1][1] : 0;
    const cutoff = new Date(Date.parse(`${m.asOf}T12:00:00Z`) - 28 * 864e5).toISOString().slice(0, 10);
    const before = prog.filter(([d]) => d <= cutoff).pop();
    E['topline.recent'] = String(last - (before ? before[1] : 0));
    E['topline.all'] = String(last);
  }
  return E;
}

describe('Feature contract: parish-admin Verification page', () => {

  it('INV-1: the page prints exactly the figures its snapshot holds (by value)', () => {
    const loaded = loadVerification(SLUG);
    assert.equal(loaded.state, 'ok', `no readable snapshot for ${SLUG} (${loaded.error || loaded.state}) — run npm run report:verification:record`);
    const asOf = loaded.model.asOf;
    const html = renderVerificationPage({ parishId: SLUG, parishName: 'Test', loaded, today: asOf });
    const shown = pageFigures(html);
    const expected = modelFigures(loaded.model, asOf);

    // Not vacuous: the page has hundreds of figures, and the sheets confirm something.
    assert.ok(Object.keys(expected).length > 100, `only ${Object.keys(expected).length} figures`);
    assert.ok(Object.values(loaded.model.classes).some(c => (c.tiles.fixed.ok || 0) > 0), 'no fixed part checked at all');

    const keys = [...new Set([...Object.keys(shown), ...Object.keys(expected)])].sort();
    const off = keys.filter(k => shown[k] !== expected[k]).map(k => `  ${k}: page ${shown[k] ?? '(absent)'} · snapshot ${expected[k] ?? '(absent)'}`);
    assert.deepEqual(off, [],
      `the Verification page misprints its snapshot (as of ${asOf}) on ${off.length} figure(s):\n${off.slice(0, 25).join('\n')}`);
  });

  it('INV-2: the page is behind parish-admin access', async () => {
    const get = (p) => new Promise((resolve, reject) => http.get(`${BASE}${p}`, (r) => { r.resume(); r.on('end', () => resolve(r.statusCode)); }).on('error', reject));
    assert.equal(await get(`/parish-admin/${SLUG}/verification`), 401, 'no cookie or token must not see the page');
    assert.equal(await get(`/parish-admin/${SLUG}/verification?token=not-a-real-token`), 401);
    assert.equal(await get('/parish-admin/no-such-parish-here/verification'), 404);
  });

  it('INV-3: a parish with no evidence gets a plain empty state, not an error', () => {
    const loaded = loadVerification('no-such-parish-here');
    assert.deepEqual(loaded, { state: 'none' });
    const html = renderVerificationPage({ parishId: 'no-such-parish-here', parishName: 'St. Nowhere', loaded, today: '2026-12-13' });
    assert.match(html, /<main id="verification" data-state="none">/);
    assert.match(html, /Nothing has been checked yet/);
    assert.match(html, /St\. Nowhere/);
    assert.doesNotMatch(html, /data-fig=/, 'an empty state prints no figures');

    // Evidence but no snapshot yet; a damaged snapshot; a snapshot of another parish.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verification-empty-'));
    try {
      fs.writeFileSync(path.join(dir, 'st-elsewhere.json'), '{"parish":"st-elsewhere","entries":[]}');
      assert.deepEqual(loadVerification('st-elsewhere', dir), { state: 'unrecorded' });
      fs.writeFileSync(path.join(dir, 'st-elsewhere.snapshot.json'), '{not json');
      assert.equal(loadVerification('st-elsewhere', dir).state, 'unreadable');
      fs.writeFileSync(path.join(dir, 'st-elsewhere.snapshot.json'), JSON.stringify({ model: { ...loadVerification(SLUG).model } }));
      assert.equal(loadVerification('st-elsewhere', dir).state, 'unreadable', "another parish's snapshot must not be shown");
      for (const state of ['unrecorded', 'unreadable']) {
        const page = renderVerificationPage({ parishId: 'st-elsewhere', parishName: 'St. Elsewhere', loaded: { state }, today: '2026-12-13' });
        assert.match(page, new RegExp(`data-state="${state}"`));
        assert.doesNotMatch(page, /data-fig=/);
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('INV-4: the upcoming list starts today, and an old record says so', () => {
    const loaded = loadVerification(SLUG);
    const m = loaded.model;
    const later = m.upcoming[m.upcoming.length - 1].date;
    const html = renderVerificationPage({ parishId: SLUG, parishName: 'Test', loaded, today: later });
    const shown = Object.keys(pageFigures(html)).filter(k => k.startsWith('upcoming.')).map(k => k.split('.')[2]);
    assert.ok(shown.length > 0 && shown.every(d => d >= later), `services before ${later} still listed: ${shown}`);
    const old = renderVerificationPage({ parishId: SLUG, parishName: 'Test', loaded, today: '2099-01-01' });
    assert.match(old, /This record is \d+ days old/);
    assert.match(old, /have all passed/);
  });

  it('INV-5 (warning only): the snapshot agrees with a fresh CLI run for this commit', async (t) => {
    const loaded = loadVerification(SLUG);
    if (loaded.state !== 'ok') return;                    // INV-1 reports a missing snapshot
    const asOf = loaded.model.asOf;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verification-page-'));
    try {
      const json = path.join(dir, 'model.json');
      await promisify(execFile)(process.execPath, [path.join(ROOT, 'scripts', 'verification-report.js'),
        '--http', BASE, '--parish', SLUG, '--as-of', asOf, '--json', json, '--out', path.join(dir, 'r.html')],
        { cwd: ROOT, maxBuffer: 16 << 20 });
      const fresh = modelFigures(JSON.parse(fs.readFileSync(json, 'utf8')), asOf);
      const snap = modelFigures(loaded.model, asOf);
      const keys = [...new Set([...Object.keys(fresh), ...Object.keys(snap)])].sort();
      const off = keys.filter(k => fresh[k] !== snap[k]).map(k => `  ${k}: snapshot ${snap[k] ?? '(absent)'} · CLI ${fresh[k] ?? '(absent)'}`);
      if (off.length) {
        const msg = `WARNING: the ${SLUG} verification snapshot (as of ${asOf}) is stale on ${off.length} figure(s):\n` +
          `${off.slice(0, 25).join('\n')}\n` +
          'A checked text changed or sheets were filed since it was recorded. With a server up, run ' +
          '`npm run report:verification:record` and commit audit/verification/*.snapshot.json.';
        t.diagnostic(msg);
        process.stderr.write(msg + '\n');
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
