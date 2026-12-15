/**
 * Feature contract: a Triodion rubric is never sung as a Lenten sticheron
 *
 * GL-003. On 2027-03-25 evening (Friday of the 2nd week of Lent, the evening
 * of the Annunciation) Lord I Call printed, as the last two stichera:
 *
 *   V. (2) "the Tone of the week, and 4 Stichera from the Menaion (Repeating
 *           the first)"
 *   V. (1) "Both now ..., Dogmatic Theotokion, in the Tone of the week."
 *
 * Both are the Triodion's typikon directions. The St Sergius Lenten Triodion
 * scrape stored them in `blocks` with type='hymn', and db-source.js sings
 * every `hymn` row of a section. The same scrape glued rubric headers onto the
 * front of real stichera ("These 3 Stichera from the Triodion, two by Joseph,
 * in Tone I: O Christ, having stretched…"). Eleven Vespers evenings and eight
 * Presanctified Liturgies of Lent 2027 printed one or the other. The
 * drift guard's rubric-bleed check never saw them: it reads `stichera` and
 * `troparia`, not `blocks`.
 *
 * Fix: storage/migrations/2026-12-15-lenten-triodion-rubric-as-sticheron.sql
 * re-types the whole-row rubrics to `rubric` (transformSectionBlocks skips
 * them) and strips the glued headers, moving the tone each header named into
 * the row's `tone` column.
 *
 * Asserts POSITION: which hymn sits in which Lord I Call slot, and that the
 * header's tone reached the slot. INV-1's label check alone would pass on a
 * fix that deleted the St Theodore stichera along with the rubric.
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
const PORT = offsetPort(3195);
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

const TYLER = 'st-john-damascus-tyler';
const q = (translation) => (translation ? `&translation=${translation}` : '');
const vespers = async (date, translation) =>
  (await get(`/api/service?service=vespers&date=${date}${q(translation)}`)).json;
const presanctified = async (date, translation) =>
  (await get(`/api/presanctified?date=${date}${q(translation)}`)).json;

const LIC = 'Lord, I Have Cried';
const sung = (blocks, section) => blocks.filter(b => b.section === section && b.type === 'hymn');
const slot = (blocks, v) => blocks.find(b => b.id === `lic-hymn-v${v}`);

// The rubric shapes this scrape produced, as they appear in a sung slot.
// Measured over 2027 before the fix: these hit exactly the 11 Vespers evenings
// and 8 Presanctified days named in the migration, and nothing else in the year.
const RUBRIC_AS_HYMN = [
  [/\bTone of the week\b/,                        'tone-of-the-week direction'],
  [/^(?:Both now|Glory)\s*\.\.+/,                  'leading "Both now …" / "Glory …" rubric'],
  [/\bStichera (?:from|to) the\b/,                'stichera-count direction'],
  [/^(?:(?:These \d+ Stichera[^:\n]*?|Two more by [A-Z]\w+|By [A-Z][\w ]*?|To the (?:Martyrs|Cross)|Of the holy martyrs),?\s+)?(?:[Ii]n\s+)?Tone [IVX]+:/,
                                                  'tone header glued to the front of the hymn'],
  [/^\(beginning at\b/,                           'psalm-verse start direction'],
  [/^[^*]{0,60}:\s*$/,                            'a bare heading ending in a colon'],
];

function rubricIn(text) {
  for (const [re, what] of RUBRIC_AS_HYMN) if (re.test(text || '')) return what;
  return null;
}

// Every civil evening from Forgiveness Sunday to the eve of Lazarus Saturday.
function lentEvenings2027() {
  const out = [];
  for (let d = new Date('2027-03-14T00:00:00Z'); d <= new Date('2027-04-22T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

describe('Feature contract: a Triodion rubric is never sung as a Lenten sticheron', () => {
  it('INV-1: no Lent 2027 Vespers prints a rubric in a Lord I Call or Aposticha slot (base + Tyler)', async () => {
    const bad = [];
    for (const date of lentEvenings2027()) {
      for (const tr of [null, TYLER]) {
        const svc = await vespers(date, tr);
        for (const b of [...sung(svc.blocks, LIC), ...sung(svc.blocks, 'Aposticha')]) {
          const what = rubricIn(b.text);
          if (what) bad.push(`${date}${tr ? ' tyler' : ''} ${b.id} (${what}): "${String(b.text).slice(0, 60)}…"`);
        }
      }
    }
    assert.deepEqual(bad, [], `rubric printed as a sticheron:\n  ${bad.join('\n  ')}`);
  });

  it('INV-2: no Lent 2027 Presanctified Liturgy prints a rubric in Lord I Call (base + Tyler)', async () => {
    const bad = [];
    for (const date of lentEvenings2027()) {
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      if (dow !== 3 && dow !== 5) continue; // Wednesday and Friday
      for (const tr of [null, TYLER]) {
        const svc = await presanctified(date, tr);
        for (const b of sung(svc.blocks, LIC)) {
          const what = rubricIn(b.text);
          if (what) bad.push(`${date}${tr ? ' tyler' : ''} ${b.id} (${what}): "${String(b.text).slice(0, 60)}…"`);
        }
      }
    }
    assert.deepEqual(bad, [], `rubric printed as a Presanctified sticheron:\n  ${bad.join('\n  ')}`);
  });

  it('INV-3: no Lenten Triodion `hymn` row in the corpus is a rubric, rendered or not', () => {
    // INV-1/2 only see the six slots a weekday sings; the Great Canon week
    // stores 35 rows for one section. This reads every row.
    const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
    const db = openDb();
    let rows;
    try {
      rows = db.prepare(
        "SELECT id, pronoun, liturgical_key AS k, section, block_order AS o, text FROM blocks " +
        "WHERE type = 'hymn' AND liturgical_key LIKE 'lent.week.%' AND service = 'vespers'"
      ).all();
    } finally { db.close(); }
    assert.ok(rows.length > 100, `expected the Lenten Triodion rows, read ${rows.length}`);
    const bad = rows.map(r => [r, rubricIn(r.text)]).filter(([, w]) => w)
      .map(([r, w]) => `blocks ${r.id} ${r.pronoun} ${r.k} ${r.section}#${r.o} (${w}): "${r.text.slice(0, 60)}…"`);
    assert.deepEqual(bad, [], `rubric stored as a sung hymn:\n  ${bad.join('\n  ')}`);
  });

  it('INV-4: Friday of Lent week 1 sings all four St Theodore stichera in the last four slots', async () => {
    // The rubric "the Tone of the week. Then four Stichera to St. Theodore the
    // Recruit:" sat in V.4 and pushed the fourth Theodore sticheron out.
    const svc = await vespers('2027-03-18');
    const want = [
      [4, 'Come, all ye lovers of the martyrs'],
      [3, 'Thou dost extend the divinely-granted grace'],
      [2, 'Thou wast revealed to be the highest gift of God'],
      [1, 'I honor thee as the true gift of God'],
    ];
    for (const [v, start] of want) {
      const b = slot(svc.blocks, v);
      assert.ok(b && b.type === 'hymn', `2027-03-18 has no Lord I Call slot V.${v}`);
      assert.ok(b.text.startsWith(start),
        `2027-03-18 V.${v} should be the Theodore sticheron "${start}…", got "${b.text.slice(0, 60)}…"`);
    }
  });

  it('INV-5: Friday of Lent week 2 (2027-03-25 evening) sings only real stichera in all six slots', async () => {
    for (const tr of [null, TYLER]) {
      const svc = await vespers('2027-03-25', tr);
      for (const v of [6, 5, 4, 3, 2, 1]) {
        const b = slot(svc.blocks, v);
        assert.ok(b && b.type === 'hymn', `2027-03-25${tr ? ' tyler' : ''} has no Lord I Call slot V.${v}`);
        assert.ok(b.text.includes(' * '),
          `2027-03-25${tr ? ' tyler' : ''} V.${v} is not a pointed sticheron: "${b.text.slice(0, 60)}…"`);
      }
    }
  });

  it('INV-6: a stripped header keeps its tone in the slot it introduced', async () => {
    // "Two more by Joseph, in Tone III:" was stored Tone 8; "To the Cross in
    // Tone I:" was stored Tone 4. The header's tone is the book's.
    const wed2 = await vespers('2027-03-23');
    const v3 = slot(wed2.blocks, 3);
    assert.ok(v3.text.startsWith('By the prayers of Thy divine apostles'), `2027-03-23 V.3 moved: "${v3.text.slice(0, 50)}…"`);
    assert.equal(v3.tone, 3, '2027-03-23 V.3 ("Two more by Joseph, in Tone III") must sing in Tone 3');

    const wed4 = await vespers('2027-04-06');
    const v2 = slot(wed4.blocks, 2);
    assert.ok(v2.text.startsWith('Let us all wash our souls clean'), `2027-04-06 V.2 moved: "${v2.text.slice(0, 50)}…"`);
    assert.equal(v2.tone, 1, '2027-04-06 V.2 ("To the Cross in Tone I") must sing in Tone 1');
  });
});
