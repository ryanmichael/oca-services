/**
 * Feature contract: a Great Feast's Litya keeps its Glory and Now
 *
 * Spec: features/litya-glory-now.md
 *
 * Found 2026-12-10 while sweeping for the Troparia "Glory" defect: the
 * Dormition eve printed "Now and ever" with no "Glory" before it. The scraper's
 * Litya parser cleared the Glory/Now marker whenever the next line was a tone
 * label with an author ("Tone 5 (by Theophanes)"), so the hymn under the Glory
 * was stored as an ordinary sticheron. Four feasts were hit:
 *
 *   Meeting       8 stichera · Glory T5 · Now T5   (we printed 10, no Glory, no Now)
 *   Dormition     4 stichera · Glory T5 · Now T5   (we printed 5, then Now alone)
 *   Nativity BVM  4 stichera · Glory… now and ever T8  (we printed 5, no doxology)
 *   Exaltation    8 stichera · Glory… now and ever T4  (we printed 9, no doxology)
 *
 * Source: OCA service texts, reference/scrape/<date>.docx (files.oca.org
 * <date>-texts-tt.docx). Assertions are POSITIONAL: count the numbered
 * stichera, then the doxology blocks and the hymn straight after each.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3165); // distinct: see sibling contract tests for the port ledger
const TYLER = '&translation=st-john-damascus-tyler';
let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, body: data, json });
      });
    }).on('error', reject);
  });
}

async function waitForServer(maxMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe',
  });
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) console.error('[server stderr]', msg);
  });
  await waitForServer();
});
after(() => { if (serverProcess) serverProcess.kill(); });

const GLORY_ONLY = /^Glory to the Father, and to the Son, and to the Holy Spirit\.?$/i;
const GLORY_NOW  = /^Glory to the Father.*now and ever/is;
const NOW_ONLY   = /^Now and ever/i;

/**
 * The book's Litya, by feast. `eve` is the civil evening served; `doc` the OCA
 * text. `glory`/`now` are the hymn under each doxology (tone + incipit); a
 * `glory.withNow` is one hymn under "Glory… now and ever".
 */
const BOOK = {
  meeting:      { eve: '2027-02-01', doc: '2026-02-02', stichera: 8,
                  glory: { tone: 5, incipit: /^Search the Scriptures/ },
                  now:   { tone: 5, incipit: /^The Ancient of Days, as a Child/ } },
  dormition:    { eve: '2027-08-14', doc: '2025-08-15', stichera: 4,
                  glory: { tone: 5, incipit: /^Come, all who love to keep the feasts/ },
                  now:   { tone: 5, incipit: /^Sing, O people/ } },
  nativityBVM:  { eve: '2027-09-07', doc: '2025-09-08', stichera: 4,
                  glory: { tone: 8, incipit: /^Let us strike our spiritual harp/, withNow: true } },
  elevation:    { eve: '2027-09-13', doc: '2025-09-14', stichera: 8,
                  glory: { tone: 4, incipit: /^Moses prefigured the power of Thy precious Cross/, withNow: true } },
  // Controls: right before the fix, must stay right.
  transfiguration: { eve: '2027-08-05', doc: '2025-08-06', stichera: 3,
                  glory: { tone: 5, incipit: /^Come, let us go up/ },
                  now:   { tone: 5, incipit: /^Moses, who saw/ } },
  entryBVM:     { eve: '2027-11-20', doc: '2025-11-21', stichera: 3,
                  glory: { tone: 5, incipit: /^The day of joy/, withNow: true } },
};

/** Reduce a rendered Litya to { stichera, glory, now } by position. */
function shapeOf(litya) {
  const seq = litya.filter(b => b.type === 'hymn' || b.type === 'doxology');
  const firstDox = seq.findIndex(b => b.type === 'doxology');
  const numbered = (firstDox < 0 ? seq : seq.slice(0, firstDox)).filter(b => b.type === 'hymn');
  const shape = { stichera: numbered.length, glory: null, now: null, extra: [] };
  for (let i = Math.max(firstDox, 0); firstDox >= 0 && i < seq.length; i++) {
    const b = seq[i];
    if (b.type !== 'doxology') { shape.extra.push(b.text.slice(0, 30)); continue; }
    const hymn = seq[i + 1] && seq[i + 1].type === 'hymn' ? seq[i + 1] : null;
    if (GLORY_NOW.test(b.text))        shape.glory = { withNow: true, hymn };
    else if (GLORY_ONLY.test(b.text))  shape.glory = { withNow: false, hymn };
    else if (NOW_ONLY.test(b.text))    shape.now = { hymn };
    i++; // skip the hymn under it
  }
  return shape;
}

function assertBook(shape, want, tag, { checkText = true } = {}) {
  assert.equal(shape.stichera, want.stichera, `${tag}: numbered stichera`);
  assert.deepEqual(shape.extra, [], `${tag}: nothing loose after the doxologies`);
  assert.ok(shape.glory, `${tag}: a Glory`);
  assert.equal(shape.glory.withNow, !!want.glory.withNow, `${tag}: Glory ${want.glory.withNow ? 'combined with' : 'apart from'} Now`);
  assert.ok(shape.glory.hymn, `${tag}: a hymn under the Glory`);
  assert.equal(shape.glory.hymn.tone, want.glory.tone, `${tag}: Glory tone`);
  if (checkText) assert.match(shape.glory.hymn.text, want.glory.incipit, `${tag}: Glory hymn`);
  if (want.now) {
    assert.ok(shape.now && shape.now.hymn, `${tag}: a Now and its hymn`);
    assert.equal(shape.now.hymn.tone, want.now.tone, `${tag}: Now tone`);
    if (checkText) assert.match(shape.now.hymn.text, want.now.incipit, `${tag}: Now hymn`);
  } else {
    assert.equal(shape.now, null, `${tag}: no separate Now`);
  }
}

const litya = async (date, q = '') =>
  (await get(`/api/service?date=${date}${q}`)).json.blocks.filter(b => b.section === 'The Litya');

describe('Feature contract: Great-Feast Litya keeps its Glory and Now', () => {
  it('INV-1: each feast eve renders the book\'s Litya (base)', async () => {
    for (const [feast, want] of Object.entries(BOOK)) {
      assertBook(shapeOf(await litya(want.eve)), want, `${feast} ${want.eve}`);
    }
  });

  it('INV-2: Tyler keeps the same shape (its Raphaela text may differ in wording)', async () => {
    for (const [feast, want] of Object.entries(BOOK)) {
      assertBook(shapeOf(await litya(want.eve, TYLER)), want, `${feast} ${want.eve} Tyler`, { checkText: false });
    }
  });

  // Data, not render: the page labels Litya hymns with the feast's name, so a
  // stale credit on the row is invisible there and only a DB read can see it.
  it('INV-3: the Dormition Now row carries no author credit (the book names none)', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(ROOT, 'storage/oca.db'), { readOnly: true });
    const row = db.prepare(`SELECT "order" AS ord, label FROM stichera
                            WHERE section = 'litya' AND text LIKE 'Sing, O people! Sing the praises%'`).get();
    db.close();
    assert.ok(row, 'row present');
    assert.equal(row.ord, -1, 'at the Now');
    assert.equal(row.label, null, `label: ${row.label}`);
  });

  it('INV-4: the scraper parses every saved OCA text to the book\'s Litya', (t) => {
    const { lityaFromXml } = require('../../scrape-great-feasts.js');
    let parsed = 0;
    for (const [feast, want] of Object.entries(BOOK)) {
      const docx = path.join(ROOT, 'reference/scrape', `${want.doc}.docx`);
      if (!fs.existsSync(docx)) continue; // gitignored: absent in a worktree or fresh clone
      const xml = execFileSync('unzip', ['-p', docx, 'word/document.xml'], { maxBuffer: 64 * 1024 * 1024 }).toString();
      const l = lityaFromXml(xml);
      const tag = `${feast} ${want.doc}.docx`;
      assert.equal(l.stichera.length, want.stichera, `${tag}: numbered stichera`);
      assert.ok(l.glory, `${tag}: a Glory`);
      assert.equal(!!l.glory.combinesGloryNow, !!want.glory.withNow, `${tag}: combined Glory/Now`);
      assert.equal(l.glory.tone, want.glory.tone, `${tag}: Glory tone`);
      assert.match(l.glory.text, want.glory.incipit, `${tag}: Glory hymn`);
      if (want.now) assert.match(l.now?.text || '', want.now.incipit, `${tag}: Now hymn`);
      else assert.equal(l.now, null, `${tag}: no separate Now`);
      parsed++;
    }
    if (parsed === 0) t.skip('reference/scrape/*.docx not present');
  });

  it('INV-5: the shape check can fail — the pre-fix Dormition render is rejected', () => {
    const preFix = [
      ...[1, 2, 2, 3, 5].map(tone => ({ type: 'hymn', tone, text: 'x' })),
      { type: 'doxology', text: 'Now and ever and unto ages of ages. Amen.' },
      { type: 'hymn', tone: 5, text: 'Sing, O people!' },
    ];
    assert.throws(() => assertBook(shapeOf(preFix), BOOK.dormition, 'pre-fix'));
  });
});
