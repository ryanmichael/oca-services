/**
 * Feature contract: a Triodion / Pentecostarion commemoration is sung on its
 * own day of the year, and on no fixed month-day
 *
 * `commemorations` is keyed by month-day. Forty movable days were scraped in
 * the year they fell on some date and stored there (the 4th Saturday of Lent
 * on 3-21, Holy Saturday on 4-11, the Sunday of Orthodoxy on 3-1), so every
 * later year sang them there. In 2027 (Pascha May 2):
 *
 *   03-01  a Monday      sang the Sunday of Orthodoxy's troparion
 *   03-21  Orthodoxy     sang the 4th Saturday of Lent's ("Only Creator…")
 *   04-11  Climacus      sang Holy Saturday's ("The Angel came…")
 *   04-24  Lazarus Sat.  sang Martyr Savva Stratelates' — the 12-03 delete of
 *                        comm 668 had taken Lazarus out of the table entirely
 *
 * `audit:date` was 0/0/0: every row is correctly labelled. Fixed 2026-12-13 by
 * `commemorations.pascha_offset` (storage/migrations/2026-12-13-triodion-
 * commemorations-pascha-offset-*.sql, 2026-12-13-triodion-lazarus-saturday-movable.sql) and
 * server-lib/sources/paschal-commemorations.js.
 *
 * Asserts the HYMN at the POSITION (the troparion that follows the
 * Resurrection troparion, what the Troparia/Kontakia sections hold on a
 * date), never a header or label: the labels were truthful throughout.
 * INV-4 is year-invariance — what 2026 sang on a movable day, 2027 sings on
 * that day — measured for every keyed row, not a hand-picked few.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3186);
const DB_PATH = path.join(ROOT, 'storage', 'oca.db');
const { calculatePascha } = require(path.join(ROOT, 'calendar', 'computus'));
const { scan } = require(path.join(ROOT, 'scripts', 'paschal-commemorations-scan.js'));
const BASELINE = require(path.join(ROOT, 'audit', 'paschal-commemorations-baseline.json'));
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

// The server migrates oca.db at boot, so these reads see pascha_offset.
function keyedRows() {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  try {
    return db.prepare(`
      SELECT c.id, c.month, c.day, c.title, c.pascha_offset AS off,
        (SELECT text FROM troparia t WHERE t.commemoration_id = c.id AND t.pronoun = 'tt' AND t.type = 'troparion') AS trop,
        (SELECT text FROM troparia t WHERE t.commemoration_id = c.id AND t.pronoun = 'tt' AND t.type = 'kontakion') AS kont
      FROM commemorations c WHERE c.pascha_offset IS NOT NULL ORDER BY c.id
    `).all();
  } finally { db.close(); }
}

const norm = s => String(s || '').replace(/^\s*\([^)]*\)\s*/, '').toLowerCase()
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const sig = s => norm(s).slice(0, 60);
const pad = n => String(n).padStart(2, '0');
const isoOf = (y, off) => new Date(calculatePascha(y).getTime() + off * 86400000).toISOString().slice(0, 10);

/** Sung hymn texts of the Liturgy's Troparia + Kontakia sections, in order. */
async function liturgyHymns(date) {
  const r = await get(`/api/liturgy?date=${date}&format=json`);
  if (r.status !== 200 || !r.json?.blocks) return null;
  return r.json.blocks
    .filter(b => (b.section === 'Troparia' || b.section === 'Kontakia') && b.type === 'hymn')
    .map(b => sig(b.text));
}

/** The troparion sung straight after the Resurrection troparion (Sunday), or first (weekday). */
async function dayTroparion(date) {
  const r = await get(`/api/liturgy?date=${date}&format=json`);
  const hymns = r.json.blocks.filter(b => b.section === 'Troparia' && b.type === 'hymn');
  const sunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
  return sig(hymns[sunday ? 1 : 0]?.text);
}

function textOf(rows, title) {
  const r = rows.find(x => x.title === title);
  assert.ok(r, `keyed row "${title}" is missing`);
  return r;
}

describe('Feature contract: paschal commemorations sing on their own day', () => {

  it('INV-1: audit:paschal-commemorations has no finding outside its baseline', () => {
    // FALSIFIED BY: INV-2's two mutations, which this same scan reports.
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    let res;
    try { res = scan(db); } finally { db.close(); }
    assert.ok(res.hasKey, 'commemorations.pascha_offset is missing — the migration did not apply');
    const known = new Set(BASELINE.keys);
    const added = res.hits.filter(h => !known.has(h.key)).map(h => `${h.key} ${h.where} ${h.title}: ${h.why}`);
    assert.deepEqual(added, []);
    assert.ok(res.keyed >= 41, `only ${res.keyed} commemorations keyed by pascha_offset`);
  });

  it('INV-2: the scan fails when a movable day is keyed by month-day again', () => {
    // Self-falsifying: on a scratch copy of the DB, (a) strip the 4th
    // Saturday of Lent's key and (b) re-insert a copy of the Sunday of
    // Orthodoxy, retitled, on fixed 3-21 with its own hymns — the shape a
    // re-scrape of 2027-03-21 would take. Both must be reported.
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'paschal-')), 'oca.db');
    fs.copyFileSync(DB_PATH, tmp);
    const db = new DatabaseSync(tmp);
    try {
      const sat4 = db.prepare("SELECT id FROM commemorations WHERE title = '4th Saturday of Great Lent: Memorial Saturday'").get();
      const orth = db.prepare("SELECT id FROM commemorations WHERE title = '1st Sunday of Great Lent: Sunday of Orthodoxy'").get();
      db.prepare('UPDATE commemorations SET pascha_offset = NULL WHERE id = ?').run(sat4.id);
      const { lastInsertRowid: copy } = db.prepare(
        "INSERT INTO commemorations (month, day, title) VALUES (3, 21, 'Triumph of Orthodoxy (re-scrape)')").run();
      db.prepare(`INSERT INTO troparia (commemoration_id, type, tone, text, pronoun, source)
                  SELECT ?, type, tone, text, pronoun, source FROM troparia WHERE commemoration_id = ?`).run(copy, orth.id);
      const keys = scan(db).hits.map(h => h.key);
      assert.ok(keys.includes(`B:${sat4.id}`), `unkeyed 4th Saturday not reported: ${keys}`);
      assert.ok(keys.includes(`A:${copy}`), `re-scraped Orthodoxy copy not reported: ${keys}`);
    } finally { db.close(); fs.rmSync(path.dirname(tmp), { recursive: true, force: true }); }
  });

  it('INV-3: the three 2027 days named in the defect sing their own troparion', async () => {
    // FALSIFIED BY: the pre-fix DB (commit c6b3062) — 03-21 sang "Only
    // Creator…" (4th Saturday), 04-11 "The Angel came…" (Holy Saturday),
    // 04-24 Martyr Savva's "Thou didst abandon earthly rank…".
    const rows = keyedRows();
    const cases = [
      ['2027-03-21', '1st Sunday of Great Lent: Sunday of Orthodoxy', '4th Saturday of Great Lent: Memorial Saturday'],
      ['2027-04-11', '4th Sunday of Great Lent: St John Climacus (of the Ladder)', 'Great and Holy Saturday'],
      ['2027-04-24', 'The Raising of Lazarus (Lazarus Saturday)', null],
    ];
    for (const [date, own, intruder] of cases) {
      assert.equal(await dayTroparion(date), sig(textOf(rows, own).trop), `${date}: the day's troparion is not "${own}"'s`);
      if (intruder) {
        const sung = await liturgyHymns(date);
        assert.ok(!sung.includes(sig(textOf(rows, intruder).trop)), `${date} still sings ${intruder}'s troparion`);
      }
    }
  });

  it('INV-4: what 2026 sang on each movable day, 2027 sings on that day — and not on the 2026 date', async () => {
    // Year invariance, for every keyed row. A row's troparion/kontakion that
    // the 2026 Liturgy sang on its 2026 date must be sung by the 2027 Liturgy
    // on its 2027 date, and must NOT be sung on the 2027 month-day it was
    // stored on (unless that is its own day). FALSIFIED BY: the pre-fix DB,
    // where 2027-03-21 sang the 4th Saturday's troparion (leak) and
    // 2027-04-18 lacked St Mary of Egypt's (missing) — and by NULL-ing any one
    // key in a scratch DB.
    const rows = keyedRows();
    const missing = [], leaked = [];
    for (const r of rows) {
      const own2026 = isoOf(2026, r.off), own2027 = isoOf(2027, r.off);
      const stored2027 = `2027-${pad(r.month)}-${pad(r.day)}`;
      const sung2026 = await liturgyHymns(own2026);
      const hymns = [r.trop, r.kont].filter(Boolean).map(sig);
      if (sung2026) {
        const sung2027 = (await liturgyHymns(own2027)) || [];
        for (const h of hymns) if (sung2026.includes(h) && !sung2027.includes(h)) missing.push(`${r.title} on ${own2027}`);
      }
      if (stored2027 !== own2027) {
        const there = (await liturgyHymns(stored2027)) || [];
        // A hymn the 2027 day sings for its own reasons is no leak (the
        // Memorial Saturdays share one troparion): count it only when the
        // keyed row whose day it is does not fall there.
        const ownThere = rows.filter(x => isoOf(2027, x.off) === stored2027)
          .flatMap(x => [x.trop, x.kont]).filter(Boolean).map(sig);
        for (const h of hymns) if (there.includes(h) && !ownThere.includes(h)) leaked.push(`${r.title} on ${stored2027}`);
      }
    }
    assert.deepEqual({ missing, leaked }, { missing: [], leaked: [] });
  });

  it('INV-6: the scan reports the Synaxis of the Saints of North America if it loses its key', () => {
    // Self-falsifying. The pre-fix DB (staging cd903a0) stored it on fixed
    // 6-14 with no pascha_offset and BOTH scans passed — audit:movable-
    // projection cannot see it (it has no `blocks` copy), and this scan's
    // title list stopped at All Saints. Strip the key on a scratch copy.
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'paschal-na-')), 'oca.db');
    fs.copyFileSync(DB_PATH, tmp);
    const db = new DatabaseSync(tmp);
    try {
      const na = db.prepare("SELECT id FROM commemorations WHERE title = 'Synaxis of the Saints of North America'").get();
      assert.ok(na, 'the Synaxis of the Saints of North America row is missing');
      db.prepare('UPDATE commemorations SET pascha_offset = NULL WHERE id = ?').run(na.id);
      const keys = scan(db).hits.map(h => h.key);
      assert.ok(keys.includes(`B:${na.id}`), `unkeyed NA Synaxis not reported: ${keys}`);
    } finally { db.close(); fs.rmSync(path.dirname(tmp), { recursive: true, force: true }); }
  });

  it('INV-7: the NA Synaxis keeps all its propers on the 2nd Sunday after Pentecost, and none on 6-14', async () => {
    // Pascha + 63. Three keys moved together on 2026-12-21: the DB row (its
    // troparion, kontakion, Vespers stichera), its Liturgy prokeimenon in
    // cocelebrated-overlays.json, its Beatitudes canon in beatitudes.js. Each
    // was keyed 6-14, so 2027 sang them on MONDAY 06-14 (eve: the Synaxis as
    // principal of a weekday Vespers) and not on Sunday 07-04.
    // FALSIFIED BY: the pre-fix DB + code (staging cd903a0) — 2027-07-04 and
    // 2028-06-18 carry none of them; 2027-06-14 and 2028-06-14 carry the
    // troparion and prokeimenon, 2027-06-13 eve the stichera.
    const rows = keyedRows();
    const na = textOf(rows, 'Synaxis of the Saints of North America');
    assert.equal(na.off, 63, 'NA Synaxis is not keyed Pascha + 63');
    const overlays = JSON.parse(fs.readFileSync(path.join(ROOT, 'variable-sources', 'cocelebrated-overlays.json'), 'utf8'));
    const prok = Object.values(overlays).find(v => /North America/.test(v?.prokeimenon?.label || ''))?.prokeimenon;
    assert.ok(prok, 'no NA Synaxis prokeimenon in cocelebrated-overlays.json');
    const canon = JSON.parse(fs.readFileSync(path.join(ROOT, 'variable-sources', 'feast-canons', 'synaxis-na-saints.json'), 'utf8'));
    const beat = sig(canon.ode3.troparia[0].text);
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    let lic;
    try {
      lic = db.prepare("SELECT text FROM stichera WHERE commemoration_id = ? AND section = 'lordICall' ORDER BY \"order\" DESC LIMIT 1").get(na.id).text;
    } finally { db.close(); }

    const propers = async (date) => {
      const r = await get(`/api/liturgy?date=${date}&format=json`);
      assert.equal(r.status, 200, `${date} liturgy`);
      const hymns = sec => r.json.blocks.filter(b => b.section === sec && b.type === 'hymn').map(b => sig(b.text));
      return {
        troparion: hymns('Troparia').includes(sig(na.trop)),
        kontakion: hymns('Kontakia').includes(sig(na.kont)),
        beatitudes: hymns('Third Antiphon').includes(beat),
        prokeimenon: hymns('Prokeimenon').includes(sig(prok.refrain)),
      };
    };
    const eveSings = async (eve) => {
      const r = await get(`/api/service?date=${eve}&format=json`);
      assert.equal(r.status, 200, `${eve} eve`);
      return r.json.blocks.filter(b => b.type === 'hymn').map(b => sig(b.text)).includes(sig(lic));
    };
    const all = { troparion: true, kontakion: true, beatitudes: true, prokeimenon: true };
    const none = { troparion: false, kontakion: false, beatitudes: false, prokeimenon: false };
    for (const y of [2026, 2027, 2028]) {
      const own = isoOf(y, 63);
      assert.deepEqual(await propers(own), all, `${own} (Pascha + 63)`);
      assert.ok(await eveSings(isoOf(y, 62)), `${isoOf(y, 62)} eve lacks the NA Synaxis stichera`);
    }
    for (const [day, eve] of [['2027-06-14', '2027-06-13'], ['2028-06-14', '2028-06-13']]) {
      assert.deepEqual(await propers(day), none, `${day} (not Pascha + 63)`);
      assert.ok(!(await eveSings(eve)), `${eve} eve sings the NA Synaxis stichera`);
    }
  });

  it('INV-5: a fixed Great Feast keeps its own service when a movable day meets it', async () => {
    // The Annunciation falls on the 4th Saturday of Lent in 2028 and on the
    // Sunday of St Mary of Egypt in 2029. Without the guard in
    // relocatePaschal the Lenten day became the principal of the feast's
    // Vespers. FALSIFIED BY: removing the FIXED_GREAT_FEASTS check — 2028-03-24
    // eve then sings the 4th Saturday's Lord-I-Call.
    const rows = keyedRows();
    for (const [eve, title] of [['2028-03-24', '4th Saturday of Great Lent: Memorial Saturday'],
                                ['2029-03-24', '5th Sunday of Great Lent: St Mary of Egypt']]) {
      const r = await get(`/api/service?date=${eve}&format=json`);
      assert.equal(r.status, 200);
      const principal = (r.json.commemorations || []).find(c => c.isPrincipal)?.title || '';
      assert.match(principal, /Annunciation/, `${eve} eve: principal is "${principal}"`);
      const sung = r.json.blocks.filter(b => b.type === 'hymn').map(b => sig(b.text));
      assert.ok(!sung.includes(sig(textOf(rows, title).trop)), `${eve} eve sings ${title}'s troparion`);
    }
  });
});
