/**
 * Feature contract: St George's commemoration holds his own service, not
 * 2026's Thursday of Thomas week (GL-040)
 *
 * In 2026 Pascha fell on April 12, so St George (04-23) fell on Thursday of
 * Thomas week, and the OCA texts for that day (reference/scrape/2026-04-23.docx)
 * print the Pentecostarion and his Menaion service together. GL-002 took his
 * hymns off the movable key. The reverse residue sat on his FIXED
 * commemoration (stichera table): Lord I Call 1-3 and 9, Aposticha 2-5 were
 * the Pentecostarion's (plus his troparion misread as an Aposticha hymn).
 *
 * A weekday takes its three Menaion Lord-I-Call stichera from the lowest
 * orders, so every Paschaltide 04-22 eve sang the 2026 Thomas-THURSDAY
 * stichera, credited to St George, in place of his own: 2029-04-22 eve
 * (Monday of the Myrrhbearers' week), 2031-04-22 eve (Thomas Wednesday). His
 * own five stichera (orders 4-8) were never sung in any year.
 *
 * Fixed by storage/migrations/2026-12-18-gl040-st-george-818-own-service.sql
 * (ledger audit/st-george-818-pentecostarion-removed.json). Data-side drift
 * guard: `npm run audit:movable-projection` (818:projection left its baseline).
 *
 * INV-1 reads Lord I Call by POSITION: the three hymns immediately before
 * "Glory to the Father…", then the Glory slot. Not the label: the wrong hymns
 * carried St George's label.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3188);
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

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/healthz'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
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

const TYLER = 'st-john-damascus-tyler';
const EDITIONS = [null, TYLER];

async function vespers(date, translation) {
  const q = translation ? `&translation=${translation}` : '';
  const res = await get(`/api/service?date=${date}${q}`);
  assert.equal(res.status, 200, `${date}: /api/service returned ${res.status}`);
  return res.json?.blocks || [];
}

/** The three hymns before "Glory to the Father…" at Lord I Call, and the Glory hymn. */
function licTail(blocks) {
  const lic = blocks.filter(b => b.section === 'Lord, I Have Cried');
  const g = lic.findIndex(b => b.type === 'doxology'
    && /^Glory to the Father/i.test(b.text || '') && !/now and ever/i.test(b.text || ''));
  if (g < 0) return { error: 'no distinct "Glory to the Father…" doxology at Lord I Call' };
  const before = lic.slice(0, g).filter(b => b.type === 'hymn');
  const glory = lic.slice(g + 1).find(b => b.type === 'hymn');
  return { last3: before.slice(-3), glory };
}

// 04-22 eve in years where 04-23 is a Paschaltide weekday (Daily Vespers,
// three Menaion stichera): 2026 Thomas Thursday, 2029 Monday of the
// Myrrhbearers' week, 2031 Thomas Wednesday, 2037 Thomas Thursday.
const GEORGE_EVES = ['2026-04-22', '2029-04-22', '2031-04-22', '2037-04-22'];

// His Lord-I-Call stichera 1-3 (orders 4-6), OCA or the Tyler (Raphaela) wording.
const OWN_FIRST_THREE = [
  /valiant among the martyrs|brave warrior among the martyrs/i,
  /trust(ed)? with a steady mind/i,
  /suffered with the Savio(u)?r/i,
];
const TILLER = /As a tiller of the earth/i;

// The Pentecostarion hymns that used to sit on his commemoration.
const PENTECOSTARION = [
  /Without leaving the Father.s bosom/i,
  /Nailed upon the Cross, Thy side was pierced/i,
  /Pascha is the present feast/i,
  /Doubt bore certain faith/i,
  /Thomas placed his hand/i,
  /From the sealed tomb/i,
  /Thomas touched Thy life-giving side/i,
];

describe('Feature contract: St George holds his own service (GL-040)', () => {
  for (const edition of EDITIONS) {
    const tag = edition ? 'Tyler' : 'base';

    it(`INV-1 (${tag}): 04-22 eve sings his own first three stichera before the Glory, then "As a tiller" (Tone 6)`, async () => {
      const failures = [];
      for (const date of GEORGE_EVES) {
        const t = licTail(await vespers(date, edition));
        if (t.error) { failures.push(`${date}: ${t.error}`); continue; }
        if (t.last3.length !== 3) { failures.push(`${date}: ${t.last3.length} hymns before the Glory`); continue; }
        t.last3.forEach((h, i) => {
          if (!OWN_FIRST_THREE[i].test(h.text || '')) {
            failures.push(`${date}: Menaion slot ${i + 1} is "${String(h.text).slice(0, 60)}", want ${OWN_FIRST_THREE[i]}`);
          }
          if (h.tone !== 4) failures.push(`${date}: Menaion slot ${i + 1} is Tone ${h.tone}, want 4`);
        });
        if (!t.glory || !TILLER.test(t.glory.text || '') || t.glory.tone !== 6) {
          failures.push(`${date}: Glory is "${String(t.glory?.text).slice(0, 60)}" (Tone ${t.glory?.tone})`);
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-2 (${tag}): no 2026 Thomas-Thursday hymn is credited to St George in those Vespers`, async () => {
      const failures = [];
      for (const date of GEORGE_EVES) {
        for (const b of await vespers(date, edition)) {
          if (b.type !== 'hymn' || !/George/.test(b.label || '')) continue;
          const hit = PENTECOSTARION.find(re => re.test(b.text || ''));
          if (hit) failures.push(`${date}: ${b.id} (${b.section}) "${String(b.text).slice(0, 60)}"`);
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });
  }

  it('INV-3: his commemoration holds his own Litya and Aposticha, in order, and no Pentecostarion row', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(ROOT, 'storage/oca.db'), { readOnly: true });
    try {
      const rows = db.prepare(`
        SELECT s.section, s."order" AS ord, s.tone, s.label, s.text
        FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
        WHERE c.month = 4 AND c.day = 23
          AND c.title = 'Greatmartyr, Victory-bearer, and Wonderworker George'
        ORDER BY s.section, s."order"`).all();
      const shape = (sec) => rows.filter(r => r.section === sec)
        .map(r => [r.ord, r.tone, String(r.text).split(/\s+/).slice(0, 4).join(' ')]);

      assert.deepEqual(shape('litya'), [
        [0, 5, 'Let us rejoice, for'],
        [1, 1, 'The illustrious and most'],
        [2, 1, 'Cultivating the better things'],
        [3, 4, 'Come, O assemblies of'],
      ]);
      assert.deepEqual(shape('aposticha'), [
        [0, 4, 'Come, brethren, let us'],
        [1, 4, 'All peoples praise thy'],
        [2, 4, 'Thou hast borne the'],
        [3, 4, 'Thou wearest a crown'],
      ]);
      assert.deepEqual(shape('lordICall').map(r => r[0]), [0, 4, 5, 6, 7, 8]);

      const stray = rows.filter(r => /Pentecostarion/i.test(r.label || '')
        || PENTECOSTARION.some(re => re.test(r.text || '')));
      assert.deepEqual(stray.map(r => `${r.section} ${r.ord}`), []);
    } finally {
      db.close();
    }
  });
});
