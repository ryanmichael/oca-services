'use strict';

/**
 * Feature contract: the HTML service page honours ?translation=.
 *
 * Until 2026-11-07 `server-lib/routes/service-page.js` read only `date` and
 * `pronoun`. It passed the BASE fixed texts and BASE sources to
 * assembleForDate, and destructured `resolveTranslation` out of ctx without
 * ever calling it. Every parish URL therefore rendered base OCA while looking
 * like the parish's own service.
 *
 * That is worse than a missing feature. The page is what a person opens to
 * check our text against what they heard in church, so the one surface built
 * for catching our mistakes was quietly showing them someone else's text. Two
 * real defects reported from the kliros in November 2026 could not have been
 * seen on it.
 *
 * INV-2 is the invariant that matters: the page must AGREE WITH /api/service
 * for the same query. Asserting only that parish ≠ base would pass if the page
 * resolved the translation half-way — the exact failure mode here, where some
 * inputs were threaded and others were not.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3128); // distinct from every other contract test and dev 3000
const DATE = '2026-11-07';          // Sat eve: Great Vespers of the Bodiless Powers
const TYLER = 'st-john-damascus-tyler';

/**
 * The Vespers Old-Testament lessons (paremias) appointed on DATE's evening —
 * 2026-11-08, the Synaxis of the Archangels — in their appointed order.
 *
 * Until 2026-11-30 the page passed `entryOverride = null` to assembleForDate
 * while /api/service enriched these lessons with their text from orthocal
 * first, so the page printed the three citations and none of the readings.
 * That was pinned here as KNOWN_PAGE_GAPS = [/^ot-\d+-text$/]; the gap is now
 * closed and the list is gone, so INV-2 tolerates NO missing block at all.
 */
const OT_TEXT_IDS = ['ot-1-text', 'ot-2-text', 'ot-3-text'];

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}
const json = async (u) => JSON.parse(await get(u));
async function waitForServer(maxMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

let serverProcess;
before(async () => {
  serverProcess = spawn('node', ['server.js'],
    { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
  await waitForServer();
});
after(() => { if (serverProcess) serverProcess.kill(); });

/** HTML -> comparable letters. */
const letters = (s) => String(s).toLowerCase().replace(/[^a-z]+/g, '');
const strip = (html) => letters(html.replace(/<[^>]+>/g, ' '));

describe('Feature contract: the service page honours ?translation=', () => {

  it('INV-1: base and parish render DIFFERENT text on the same date', async () => {
    // Anchored on known texts, not on mere inequality — two pages could differ
    // for an unrelated reason and still both be wrong.
    // FALSIFIED BY: passing `fixedTexts, sources` back to assembleForDate —
    // the parish page reverts to the base wording and these flip.
    const base  = strip(await get(`/service?date=${DATE}`));
    const tyler = strip(await get(`/service?date=${DATE}&translation=${TYLER}`));

    assert.ok(base.includes(letters('Possessing victory over hell')),
      'base must render the OCA service-texts Octoechos wording');
    assert.ok(tyler.includes(letters('Possessing victory over Hades')),
      'the parish must render its own engraved-music Octoechos wording');

    assert.ok(base.includes(letters('brightest attendant of the triply-radiant')),
      'base must render the OCA service-texts Menaion wording');
    assert.ok(tyler.includes(letters('bright messenger of the tri-luminary')),
      'the parish must render its own Menaion variant');
  });

  it('INV-2: the page AGREES with /api/service for the same query', async () => {
    // The real contract. Half-resolving the translation — some inputs threaded,
    // others not — is precisely what shipped before, and INV-1 alone would not
    // have caught it.
    // FALSIFIED BY: passing `null` instead of the enriched entry to
    // assembleForDate in service-page.js — ot-1/2/3-text go missing (that was
    // the state of the page until 2026-11-30).
    for (const t of ['', `&translation=${TYLER}`]) {
      const api  = await json(`/api/service?date=${DATE}${t}`);
      const page = strip(await get(`/service?date=${DATE}${t}`));
      const blocks = (api.blocks || api).filter(b => b.text && b.type !== 'rubric');
      assert.ok(blocks.length > 150, `too few blocks to be a real service (${blocks.length})`);

      const absent = blocks.filter(b => !page.includes(letters(b.text).slice(0, 70)));
      assert.deepEqual(absent.map(b => b.id), [],
        `${t || 'base'}: the page is missing text the API renders`);
    }
  });

  it('INV-2b: the page prints each Vespers OT lesson WHOLE, in order, as the API pairs it', async () => {
    // The paremias are where the page diverged, so assert them more tightly
    // than the 70-letter head INV-2 uses for every block: the lesson's head
    // AND tail must both be on the page (a truncated or bracketed lesson
    // fails), and they must appear in the appointed order (a cross-paired
    // lesson — the 2026-11-08 positional bug — fails).
    // FALSIFIED BY: the pre-2026-11-30 page (no lesson text at all).
    for (const t of ['', `&translation=${TYLER}`]) {
      const api  = await json(`/api/service?date=${DATE}${t}`);
      const page = strip(await get(`/service?date=${DATE}${t}`));
      const ot = OT_TEXT_IDS.map(id => (api.blocks || []).find(b => b.id === id));
      assert.deepEqual(ot.map(b => !!(b && b.text)), OT_TEXT_IDS.map(() => true),
        `${t || 'base'}: the API must carry all three lessons' text — else this test proves nothing`);

      let cursor = -1;
      for (const b of ot) {
        const l = letters(b.text);
        assert.ok(l.length > 400, `${b.id}: a lesson, not a placeholder (${l.length} letters)`);
        const head = page.indexOf(l.slice(0, 120));
        const tail = page.indexOf(l.slice(-120));
        assert.ok(head > cursor, `${t || 'base'}: ${b.id} head missing or out of order on the page`);
        assert.ok(tail > head, `${t || 'base'}: ${b.id} tail missing — the lesson is not whole`);
        cursor = tail;
      }
    }
  });

  it('INV-3: an unknown translation falls back to base instead of failing', async () => {
    const html = await get(`/service?date=${DATE}&translation=no-such-overlay`);
    assert.ok(strip(html).includes(letters('Possessing victory over hell')),
      'an unresolvable translation must render the base service, not an error');
  });

  it('INV-4: orthocal unreachable → the page still renders, citations without text, and logs', async () => {
    // The page now awaits orthocal before assembling. orthocal is vendored for
    // the canonical window, but a date outside it goes to the network — and a
    // network failure must cost the reader the lesson TEXT, never the page.
    // Run in-process against the real handler with fetchOrthocalDay failing.
    // FALSIFIED BY: letting the enrichment's rejection escape (drop the
    // try/catch in vespers-entry-override.js) — the page answers 500.
    const { boot } = require('../../server-lib/boot/load-fixed');
    const servicePage = require('../../server-lib/routes/service-page');
    const ctx = { ...boot(), fetchOrthocalDay: async () => { throw new Error('ECONNREFUSED (test)'); } };

    const warned = [];
    const realWarn = console.warn;
    console.warn = (...a) => warned.push(a.join(' '));
    let status, body = '';
    try {
      await new Promise((resolve) => {
        const res = {
          headersSent: false,
          setHeader() {},
          writeHead(code) { status = code; this.headersSent = true; },
          end(b) { body = String(b || ''); resolve(); },
        };
        servicePage({ url: `/service?date=${DATE}`, headers: { host: 'localhost' } }, res, ctx);
      });
    } finally { console.warn = realWarn; }

    assert.equal(status, 200, 'an orthocal failure must not fail the page');
    const page = strip(body);
    for (const cite of ['Joshua 5:13-15', 'Judges 6:2, 7, 11-24', 'Isaiah 14:7-20']) {
      assert.ok(page.includes(letters(cite)), `citation ${cite} must still print`);
    }
    assert.ok(!page.includes(letters('when Joshua was by Jericho, that he lifted up his eyes')),
      'with orthocal down there is no lesson text to print — else this test is not exercising the failure');
    assert.ok(warned.some(w => /orthocal/i.test(w) && /ECONNREFUSED/.test(w)),
      'the failure must be logged');
  });
});
