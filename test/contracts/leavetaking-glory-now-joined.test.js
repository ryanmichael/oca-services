/**
 * Feature contract: on a leavetaking the feast's Glory takes "now and ever" too
 *
 * GL-007 (2026-12-15). A leavetaking repeats its feast's service, and the
 * feast's doxastikon runs straight on into "now and ever": one doxology, one
 * hymn, no Theotokion after it. We printed "Glory… / [feast] / Now and ever… /
 * [Theotokion]", which sings a Theotokion the books do not appoint. The OCA
 * sources in the repo, all consistent:
 *
 *   - Weekday, Lord I Call AND Aposticha: OCA text for 2024-11-25 (Leavetaking
 *     of the Entry; reference/scrape/2024-11-25.docx in the main checkout):
 *     "Glory… now and ever… Tone 8 (for the Feast)" at Lord I Call and
 *     "Glory… now and ever… Tone 6 (for the Feast, by Sergius of Jerusalem)"
 *     at the Aposticha.
 *   - Saturday evening, Aposticha: orders 2024-0114, 2025-0921 and 2026-0823
 *     (reference/orders/), "Glory… now and ever… Feast, Tone N".
 *   - Saturday evening, Lord I Call STAYS SPLIT: the same three orders print
 *     "Glory… Feast / Now and ever… Dogmatic Theotokion".
 *   - A SAINT at the Glory keeps it split, the feast stepping down to Now:
 *     order 2023-0813 and reference/scrape/2024-08-13.docx, "Glory… St.
 *     Tikhon / Now and ever… Feast".
 *
 * Every check reads POSITION: the doxology's own text and what follows it in
 * the section, not labels. "No Glory text lost" (a bare "Now and ever" with its
 * Glory dropped was caught in church twice): each joined slot must still hold
 * the FEAST's doxastikon, by incipit, in both editions.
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
const PORT = offsetPort(3196);
const { leavetakingFeastGlory } = require(path.join(ROOT, 'server-lib', 'sources', 'menaion'));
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
const LIC = 'Lord, I Have Cried';
const APOST = 'Aposticha';

async function section(date, name, translation) {
  const q = translation ? `&translation=${translation}` : '';
  const res = await get(`/api/service?date=${date}${q}`);
  assert.equal(res.status, 200, `${date}: /api/service returned ${res.status}`);
  return (res.json?.blocks || []).filter(b => b.section === name);
}

const isGloryNow = b => b.type === 'doxology'
  && /^Glory to the Father/i.test(b.text || '') && /now and ever/i.test(b.text || '');
const isGloryOnly = b => b.type === 'doxology'
  && /^Glory to the Father/i.test(b.text || '') && !/now and ever/i.test(b.text || '');
const isNowOnly = b => b.type === 'doxology' && /^Now and ever/i.test(b.text || '');

/**
 * The joined shape, by position: the section's ONLY Glory doxology is
 * "Glory… now and ever…", exactly one hymn follows it, and the section ends
 * there — no "Now and ever…" and no Theotokion after. Returns the hymn or an
 * error naming what broke.
 */
function joined(blocks) {
  const glories = blocks.filter(b => b.type === 'doxology' && /^Glory to the Father/i.test(b.text || ''));
  if (glories.length !== 1 || !isGloryNow(glories[0])) {
    return { error: `want one "Glory… now and ever…", got [${glories.map(b => (isGloryNow(b) ? 'G+N' : 'G')).join(', ')}]` };
  }
  if (blocks.some(isNowOnly)) return { error: 'a separate "Now and ever…" still follows' };
  const tail = blocks.slice(blocks.indexOf(glories[0]) + 1);
  if (tail.length !== 1 || tail[0].type !== 'hymn') {
    return { error: `want exactly one hymn after it, got [${tail.map(b => `${b.type}:${b.id}`).join(', ')}]` };
  }
  return { hymn: tail[0] };
}

/** The split shape: Glory, one hymn, Now and ever, one hymn — in that order. */
function split(blocks) {
  const g = blocks.findIndex(isGloryOnly);
  const n = blocks.findIndex(isNowOnly);
  if (g < 0 || n < 0 || n < g) return { error: 'want a distinct "Glory…" then "Now and ever…"' };
  const gh = blocks.slice(g + 1, n).filter(b => b.type === 'hymn');
  const nh = blocks.slice(n + 1).filter(b => b.type === 'hymn');
  if (gh.length !== 1 || nh.length !== 1) return { error: `Glory holds ${gh.length} hymns, Now ${nh.length}; want 1 + 1` };
  return { glory: gh[0], now: nh[0] };
}

// API date = the civil evening (the leavetaking is the next day). Incipits
// cover the base (thee/thy) and Tyler (Raphaela layer) wording.
const BY_THE_DIVINE   = /^By the divine command the God-bearing Apostles/;
const TODAY_GOD       = /^Today God, Who rests upon the spiritual thrones/;
const COME_NATIONS    = /^Come, all you nations, let us fall down/;
const AUGUSTUS        = /^When Augustus (ruled|reigned) alone/;
const BOW_THY_HEAD    = /^Thou didst bow Thy head before the Forerunner/;
const AT_DEPARTING    = /^At (thy|your) departing,? (O )?Virgin Theotokos/;
const COME_FAITHFUL   = /^Come, (all you )?faithful, let us run to the Virgin/;

// Lord I Call on a WEEKDAY evening: joined, the feast's own Glory.
const LIC_JOINED = [
  { date: '2026-01-13', tone: 2, text: BOW_THY_HEAD,  why: 'Leavetaking of the Theophany (Wed)' },
  { date: '2026-09-11', tone: 6, text: TODAY_GOD,     why: 'Leavetaking of the Nativity of the Theotokos (Sat; Friday evening)' },
  { date: '2026-09-20', tone: 2, text: COME_NATIONS,  why: 'Leavetaking of the Elevation of the Cross (Mon)' },
  { date: '2026-12-30', tone: 2, text: AUGUSTUS,      why: 'Leavetaking of the Nativity of Christ (Thu)' },
  { date: '2027-01-13', tone: 2, text: BOW_THY_HEAD,  why: 'Leavetaking of the Theophany 2027 (Thu)' },
  { date: '2027-08-22', tone: 1, text: BY_THE_DIVINE, why: 'Leavetaking of the Dormition 2027 (Mon)' },
  { date: '2027-09-20', tone: 2, text: COME_NATIONS,  why: 'Leavetaking of the Elevation 2027 (Tue)' },
  { date: '2027-12-30', tone: 2, text: AUGUSTUS,      why: 'Leavetaking of the Nativity of Christ 2027 (Fri)' },
];

// The Aposticha, any evening — Saturday included — whenever the feast's own
// doxastikon is at the Glory.
const APOST_JOINED = [
  { date: '2026-08-22', tone: 4, text: AT_DEPARTING,  why: 'Dormition leavetaking, Saturday evening: order 2026-0823 "Glory… now and ever… Feast, Tone 4"' },
  { date: '2026-09-11', tone: 8, text: COME_FAITHFUL, why: 'Nativity of the Theotokos leavetaking (Friday evening)' },
  { date: '2027-08-22', tone: 4, text: AT_DEPARTING,  why: 'Dormition leavetaking 2027 (Sunday evening)' },
  { date: '2027-09-11', tone: 8, text: COME_FAITHFUL, why: 'Nativity of the Theotokos leavetaking 2027, Saturday evening' },
];

describe('Feature contract: a leavetaking\'s feast Glory takes "now and ever" too', () => {
  for (const edition of [null, TYLER]) {
    const tag = edition ? 'Tyler' : 'base';

    it(`INV-1 (${tag}): weekday Lord I Call — one "Glory… now and ever…", the feast's own hymn, nothing after`, async () => {
      // FALSIFIED BY: removing the `lic.now = null` block in for-date.js
      // (the weekday Theotokion returns under a separate "Now and ever…").
      const failures = [];
      for (const c of LIC_JOINED) {
        const r = joined(await section(c.date, LIC, edition));
        if (r.error) { failures.push(`${c.date} ${c.why}: ${r.error}`); continue; }
        if (r.hymn.tone !== c.tone) failures.push(`${c.date} ${c.why}: Tone ${r.hymn.tone}, want ${c.tone}`);
        if (!c.text.test(String(r.hymn.text || '').trim())) {
          failures.push(`${c.date} ${c.why}: the joined hymn is "${String(r.hymn.text || '').slice(0, 60)}", not the feast's`);
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-2 (${tag}): Aposticha — the feast's doxastikon under one "Glory… now and ever…", Saturday evening too`, async () => {
      // FALSIFIED BY: dropping `leavetakingFeastGlory(...)` from gloryClaimsNow
      // in for-date.js (an Octoechos Theotokion returns at Now).
      const failures = [];
      for (const c of APOST_JOINED) {
        const r = joined(await section(c.date, APOST, edition));
        if (r.error) { failures.push(`${c.date} ${c.why}: ${r.error}`); continue; }
        if (r.hymn.tone !== c.tone) failures.push(`${c.date} ${c.why}: Tone ${r.hymn.tone}, want ${c.tone}`);
        if (!c.text.test(String(r.hymn.text || '').trim())) {
          failures.push(`${c.date} ${c.why}: the joined hymn is "${String(r.hymn.text || '').slice(0, 60)}", not the feast's`);
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-3 (${tag}): Saturday-evening Lord I Call stays split — Feast at Glory, Dogmatikon at Now`, async () => {
      // Orders 2024-0114, 2025-0921, 2026-0823: "Glory… Feast / Now and ever…
      // Dogmatic Theotokion". FALSIFIED BY: dropping the
      // `dayOfWeek !== 'sunday'` guard in for-date.js (the Dogmatikon vanishes).
      const failures = [];
      for (const [date, glory] of [['2026-08-22', BY_THE_DIVINE], ['2027-09-11', TODAY_GOD]]) {
        const r = split(await section(date, LIC, edition));
        if (r.error) { failures.push(`${date}: ${r.error}`); continue; }
        if (!glory.test(String(r.glory.text || '').trim())) failures.push(`${date}: Glory is "${String(r.glory.text || '').slice(0, 50)}"`);
        // The Saturday Dogmatikon, Tone 3 in both years ("How can we not wonder…").
        if (!/^How can we not wonder/i.test(String(r.now.text || '').trim())) {
          failures.push(`${date}: Now is "${String(r.now.text || '').slice(0, 50)}", want the Dogmatikon`);
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-4 (${tag}): a saint at the Glory keeps it split (Transfiguration leavetaking + St Tikhon)`, async () => {
      // Order 2023-0813 / OCA text 2024-08-13: "Glory… St. Tikhon / Now and
      // ever… Feast". The saint's hymn is stored ON the leavetaking, labelled
      // "(for St. Tikhon)"; joining it would make Tikhon's hymn the last word.
      // FALSIFIED BY: making leavetakingFeastGlory ignore the "(for X)" label.
      const failures = [];
      for (const name of [LIC, APOST]) {
        const r = split(await section('2026-08-12', name, edition));
        if (r.error) { failures.push(`2026-08-12 ${name}: ${r.error}`); continue; }
        if (!/Tikhon/.test(r.glory.text || '')) failures.push(`2026-08-12 ${name}: the Glory is not St Tikhon's`);
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });
  }

  it('INV-5: leavetakingFeastGlory — only a mapped leavetaking, only the feast\'s own row', () => {
    const lt = { id: 95, title: 'Leavetaking of the Theophany of our Lord' };
    assert.equal(leavetakingFeastGlory(1, 14, lt, { label: '(for the Feast, by Byzas)' }), true);
    assert.equal(leavetakingFeastGlory(1, 14, lt, { label: '(by Cassia the nun)' }), true, 'an attribution names no subject');
    assert.equal(leavetakingFeastGlory(1, 14, lt, { label: null }), true);
    assert.equal(leavetakingFeastGlory(8, 13, { id: 1626, title: 'Leavetaking of the Transfiguration' },
      { label: '(for St. Tikhon)' }), false, 'a saint\'s Glory stored on the leavetaking');
    assert.equal(leavetakingFeastGlory(1, 14, lt, { label: '(for the Feast)', commemorationId: 96 }), false,
      'another commemoration\'s row');
    assert.equal(leavetakingFeastGlory(1, 14, { id: 1, title: 'St. Sava' }, { label: '' }), false, 'not a leavetaking');
    assert.equal(leavetakingFeastGlory(1, 15, lt, { label: '' }), false, 'not a leavetaking date');
    assert.equal(leavetakingFeastGlory(1, 14, lt, null), false, 'no Glory row');
  });
});
