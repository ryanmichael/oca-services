/**
 * Feature contract: the Meeting of the Lord's fore/afterfeast does not sing
 * the Triodion in a year the two do not overlap
 *
 * The Meeting of the Lord (Feb 2) and its fore- and afterfeast (Feb 1–9) fall
 * inside the Triodion in some years and before it in others. OCA's service
 * sheets for 2025-02-09, 2025-02-16, 2026-02-01 and 2026-02-08 were scraped on
 * days when they overlapped — Publican & Pharisee or Prodigal Son Sunday — and
 * keyed by month-day, so the Triodion idiomela and BOTH doxastika landed on
 * the fixed commemorations under the label "(from the Lenten Triodion)":
 *
 *   245  2-1   Forefeast of the Meeting      Publican & Pharisee  (2026-02-01)
 *   297  2-8   Afterfeast of the Meeting     Prodigal Son         (2026-02-08)
 *   302  2-9   Leavetaking of the Meeting    Publican & Pharisee  (2025-02-09)
 *   355  2-16  Martyrs Pamphilius and Valens Prodigal Son         (2025-02-16)
 *
 * In 2027 Pascha is May 2 and the Triodion opens Feb 21, so these are ordinary
 * weekday evenings. The whole-year render of 2026-11-30 showed 2027-01-31 eve
 * singing "Brothers, let us not pray like the Pharisee" at Lord I Call and
 * "I know the value of tears" at the Glory — three weeks before the Triodion
 * begins — and the same on 02-07, 02-08 and 02-15 eves. `audit:date` 0/0/0,
 * because the rows are labelled for the Triodion, truthfully.
 *
 * The movable copy is what serves the real Triodion Sundays: the same scrapes
 * populated `blocks` under `triodion.publicanPharisee` / `triodion.prodigalSon`.
 * INV-3 guards that copy, so a cleanup that goes too far fails here.
 *
 * Asserts SUBJECT at POSITION (the Lord-I-Call and Aposticha hymns and their
 * Glorys), never labels — the labels were truthful throughout.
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
const PORT = offsetPort(3154); // distinct: 3153 was the last taken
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

const TYLER = 'translation=st-john-damascus-tyler&parish=st-john-damascus-tyler';
const vespers = async (date, q = '') =>
  (await get(`/api/service?service=vespers&date=${date}${q ? '&' + q : ''}`)).json;

// Every sung text of the two stichera sections, Glorys included.
const PROPER_SECTIONS = new Set(['Lord, I Have Cried', 'Aposticha']);
const hymns = (blocks) => blocks.filter(b => PROPER_SECTIONS.has(b.section) && b.type !== 'verse'
  && !/^(Glory to the Father|Now and ever)/.test(b.text || ''));

// The incipits of the ten projected Triodion idiomela and doxastika. Not the
// bare words "publican" or "prodigal": the weekday Octoechos uses both ("I cry
// to Thee with the voice of the publican"), and that is correct on any evening.
const TRIODION = new RegExp([
  'not pray like the Pharisee', 'Pharisee went up to the temple', 'flee from the pride of the Pharisee',
  'value of tears', 'weight of my transgressions',
  'Rich and fertile was the earth', 'power of God’s goodness', 'great blessings have I forsaken',
  'hide my face in shame', 'recklessly forgotten Thy glory',
].join('|'));

describe('Feature contract: the Meeting fore/afterfeast does not sing the Triodion out of season', () => {
  for (const [date, what] of [
    ['2027-01-31', 'Forefeast of the Meeting (comm 245)'],
    ['2027-02-07', 'Afterfeast of the Meeting (comm 297)'],
    ['2027-02-08', 'Leavetaking of the Meeting (comm 302)'],
    ['2027-02-15', 'Martyrs Pamphilius and Valens (comm 355)'],
  ]) {
    it(`INV-1: ${date} eve — ${what} sings no Triodion hymn, base and Tyler`, async () => {
      for (const q of ['', TYLER]) {
        const sung = hymns((await vespers(date, q)).blocks);
        assert.ok(sung.length >= 6, `${date} eve should still sing its stichera, got ${sung.length}`);
        for (const b of sung) {
          assert.doesNotMatch(b.text || '', TRIODION,
            `${date} eve${q ? ' (Tyler)' : ''} ${b.id} sings a Triodion hymn three weeks before the Triodion opens: ` +
            `"${(b.text || '').slice(0, 70)}…"`);
        }
      }
    });
  }

  it('INV-2: the fore/afterfeast keeps its OWN stichera (2027-01-31, 2027-02-07 eves)', async () => {
    // Deleting the projection must not take the Meeting's own hymns with it.
    const fore = hymns((await vespers('2027-01-31')).blocks);
    assert.ok(fore.some(b => /praise of the Forefeast|holy Church prepares to receive/.test(b.text || '')),
      '2027-01-31 eve must still sing the Forefeast stichera');
    const after = hymns((await vespers('2027-02-07')).blocks);
    assert.ok(after.some(b => /Simeon, tell us/.test(b.text || '')),
      '2027-02-07 eve must still sing the Feast idiomela at Lord I Call');
  });

  it('INV-3: the MOVABLE copy still serves the real Triodion Sundays', async () => {
    // 2026-01-31 eve is Publican & Pharisee Sunday (2026-02-01) and
    // 2027-02-20 eve is the same Sunday in 2027 — both must keep the Pharisee
    // idiomela, which live in `blocks`, not in the fixed-date stichera.
    for (const date of ['2026-01-31', '2027-02-20']) {
      const sung = hymns((await vespers(date)).blocks);
      assert.ok(sung.some(b => /not pray like the Pharisee|Pharisee went up to the temple/.test(b.text || '')),
        `${date} eve (Publican & Pharisee Sunday) must still sing the Pharisee idiomela`);
    }
    const prodigal = hymns((await vespers('2027-02-27')).blocks);
    assert.ok(prodigal.some(b => TRIODION.test(b.text || '')),
      '2027-02-27 eve (Prodigal Son Sunday) must still sing the Prodigal Son idiomela');
  });
});
