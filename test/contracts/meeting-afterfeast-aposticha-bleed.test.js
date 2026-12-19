/**
 * Feature contract: the 02-03 evening's Aposticha Glory is not Ven. Isidore's
 * troparion, and the Meeting afterfeast Aposticha hold no prokeimenon,
 * troparion or kontakion
 *
 * GL-052 (2026-12-18), found in the GL-046 review. Scraper bleed stored three
 * non-Aposticha texts as Aposticha stichera of the Afterfeast of the Meeting:
 *   comm 02-03, order 4, Tone 3: "My soul doth magnify the Lord", the Liturgy
 *     Prokeimenon (Song of the Theotokos), reference/scrape/2024-02-03.docx
 *   comm 02-04, order 0 (Glory), Tone 8: "The image of God was truly preserved
 *     in thee", Troparion of Ven. Isidore, reference/scrape/2024-02-04.docx
 *   comm 02-04, order 3, Tone 2: "Finding thee to be another morning star",
 *     Kontakion of Ven. Isidore (Tone 4 in the scrape), same scrape
 * The order-0 row was LIVE: every weekday 02-03 evening (Vespers of 02-04) sang
 * Isidore's troparion after the Aposticha "Glory", labelled "Afterfeast of the
 * Meeting of our Lord in the Temple", Tone 8. Migration
 * storage/migrations/2026-12-18-gl052-meeting-afterfeast-aposticha-bleed.sql.
 *
 * What the slot SHOULD sing on a weekday afterfeast evening is unruled (GL-053),
 * so this contract does not pin a replacement: it asserts, by POSITION, that the
 * hymn after the Aposticha "Glory" (joined or not) is not any of the three, and
 * that none of them is stored in the comms' Aposticha at all (two never
 * rendered, so only the data can show them).
 *
 * Run: node --test test/contracts/meeting-afterfeast-aposticha-bleed.test.js
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3083); // distinct: 3190 is propers-check (port-ledger)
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

const TRANSLATIONS = [null, 'st-john-damascus-tyler'];
const norm = (t) => String(t || '').replace(/\/\//g, '').replace(/\s+/g, ' ').trim();

// The three bled texts, by their openings as the scrapes print them.
const BLED = [
  ['Isidore troparion', /^The image of God was truly preserved in thee,? O Father/i],
  ['Isidore kontakion', /^Finding thee to be another morning star/i],
  ['Song of the Theotokos prokeimenon', /^My soul doth magnify the Lord/i],
];

// 02-03 evenings (Vespers of 02-04) on a weekday: Tue, Wed, Thu, Mon, Sun.
// 2029-02-03 is a Saturday (Sunday Great Vespers) and never read the row.
const EVES = ['2025-02-03', '2026-02-03', '2027-02-03', '2028-02-03', '2030-02-03'];

describe('GL-052: Meeting afterfeast Aposticha hold no troparion, kontakion or prokeimenon', () => {
  for (const tr of TRANSLATIONS) {
    for (const date of EVES) {
      it(`INV-1 ${date} ${tr || 'base'}: the hymn after the Aposticha "Glory" is not Isidore's troparion`, async () => {
        const q = `/api/service?date=${date}${tr ? `&translation=${tr}` : ''}`;
        const res = await get(q);
        assert.equal(res.status, 200, `${q} -> ${res.status}`);
        const blocks = res.json.blocks.filter(b => b.section === 'Aposticha' && b.type !== 'rubric');
        // Position: the first doxology that opens "Glory to the Father", joined
        // with "now and ever" or not; the hymn right after it is the Glory slot.
        const gi = blocks.findIndex(b => b.type === 'doxology' && /^Glory to the Father/.test(norm(b.text)));
        assert.ok(gi > 0, `${q}: no Aposticha "Glory" doxology (precondition)`);
        const glory = blocks[gi + 1];
        assert.equal(glory?.type, 'hymn', `${q}: a hymn must follow the Aposticha "Glory"`);
        for (const [what, re] of BLED) {
          assert.doesNotMatch(norm(glory.text), re,
            `${q}: the Aposticha Glory slot sings the ${what} (${glory.label || 'no label'}, Tone ${glory.tone})`);
        }
        for (const b of blocks.filter(x => x.type === 'hymn')) {
          for (const [what, re] of BLED) {
            assert.doesNotMatch(norm(b.text), re, `${q}: ${b.id} in the Aposticha is the ${what}`);
          }
        }
      });
    }
  }

  it('INV-2 the 02-03 and 02-04 afterfeast comms store none of the three as an Aposticha row', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
    try {
      const rows = db.prepare(`
        SELECT s.id, c.day, s."order", s.tone, s.text
          FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
         WHERE c.month = 2 AND c.day IN (3, 4)
           AND c.title = 'Afterfeast of the Meeting of our Lord in the Temple'
           AND s.section = 'aposticha'`).all();
      assert.ok(rows.length > 0, 'the afterfeast comms keep their other Aposticha rows (precondition)');
      for (const r of rows) {
        for (const [what, re] of BLED) {
          assert.doesNotMatch(norm(r.text), re,
            `stichera ${r.id} (02-0${r.day} aposticha order ${r.order}, Tone ${r.tone}) is the ${what}`);
        }
      }
    } finally {
      db.close();
    }
  });
});
