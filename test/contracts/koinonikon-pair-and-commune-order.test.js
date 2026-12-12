/**
 * Feature contract: two Communion Hymns sing ONE Alleluia; the righteous
 * koinonikon reads "he shall not fear evil tidings"; Tyler's "While the
 * Clergy Commune" sings "O Lord, born of the Virgin" before the dated stichera.
 *
 * All three heard in church at St John of Damascus, Tyler, 2026-12-06 (St
 * Nicholas on a Sunday):
 *
 *   1. "Praise the Lord from the heavens…" ran straight into "The righteous
 *      shall be…", and "Alleluia" (thrice) came once, after the second. OCA's
 *      own service texts print every pair that way (40 of 40 paired days in
 *      reference/scrape/). We printed the refrain after both.
 *   2. "…he shall not FEAR evil tidings" — OCA 49 of 49; we printed "not be
 *      afraid of" for hierarchs/saints, and "In everlasting remembrance shall
 *      the righteous be" for prophets (OCA, Elijah 2024-07-20: the usual form).
 *   3. "O Lord, born of the Virgin" (Liturgy #2, Glory / Both now sequence)
 *      first, then the Stikhera for the Preparation of Nativity. We printed
 *      the stichera first — the order had been "unconfirmed" since 11-25.
 *
 * POSITIONAL: anchored on the hymn texts, not on ids or labels. Each
 * invariant fails on the pre-fix render (verified against 3d05b1c).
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
const PORT = offsetPort(3161); // distinct: 3160 was the last taken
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

const liturgy = async (date, q = '') => {
  const r = await get(`/api/liturgy?date=${date}${q}`);
  assert.equal(r.status, 200, `liturgy ${date}${q}`);
  return r.json.blocks;
};

const PRAISE    = /^Praise the Lord from the heavens/;
const RIGHTEOUS = /^The righteous shall be in everlasting remembrance/;
const ALLELUIA  = /Alleluia/g;
const ENDS_ALLELUIA = /Alleluia, Alleluia, Alleluia!\s*$/;
const hymnsIn = (bl, section) => bl.filter(b => b.section === section && b.type === 'hymn');
const at = (bl, re) => bl.findIndex(b => re.test(b.text || ''));

describe('Feature contract: paired koinonika, righteous wording, commune order', () => {
  it('INV-1 — a pair sings the refrain once, after the second hymn (base and Tyler)', async () => {
    for (const q of ['', TYLER]) {
      const bl = await liturgy('2026-12-06', q);
      const praise = at(bl, PRAISE);
      const righteous = at(bl, RIGHTEOUS);
      assert.ok(praise >= 0 && righteous > praise, `12-06${q}: "Praise…" then "The righteous…"`);
      assert.doesNotMatch(bl[praise].text, ALLELUIA, `12-06${q}: no Alleluia after "Praise the Lord…"`);
      assert.match(bl[righteous].text, ENDS_ALLELUIA, `12-06${q}: the second ends with the refrain`);
      const refrains = hymnsIn(bl, 'Communion Hymn')
        .reduce((n, b) => n + ((b.text || '').match(ALLELUIA) || []).length, 0);
      assert.equal(refrains, 3, `12-06${q}: exactly one Alleluia ×3 in the Communion Hymn`);
    }
  });

  it('INV-2 — a single koinonikon keeps its own refrain', async () => {
    // 11-29, an ordinary Sunday: OCA order 2026-1129 prints the one verse.
    // (This was 12-13 until 2026-12-10, when the Forefathers' Sunday got its
    // prescribed second koinonikon — test/contracts/forefathers-sunday.test.js.)
    const bl = await liturgy('2026-11-29');
    const hymns = hymnsIn(bl, 'Communion Hymn');
    assert.equal(hymns.length, 1, '11-29: one communion hymn');
    assert.match(hymns[0].text, PRAISE);
    assert.match(hymns[0].text, ENDS_ALLELUIA, '11-29: "Praise the Lord…" alone still ends in Alleluia');
  });

  it('INV-3 — "he shall not fear evil tidings", as OCA prints it', async () => {
    // 12-06 St Nicholas (second hymn), 12-05 St Sabbas, a weekday saint (primary),
    // 07-20 Elijah (the prophet common, once "In everlasting remembrance shall
    // the righteous be").
    for (const date of ['2026-12-06', '2026-12-05', '2026-07-20']) {
      const bl = await liturgy(date);
      const r = bl[at(bl, RIGHTEOUS)];
      assert.ok(r, `${date}: "The righteous shall be in everlasting remembrance…" is sung`);
      assert.match(r.text, /he shall not fear evil tidings\./, `${date}: "not fear"`);
      assert.ok(!hymnsIn(bl, 'Communion Hymn').some(b => /afraid of evil|shall the righteous be/.test(b.text)),
        `${date}: no other wording left in the Communion Hymn`);
    }
  });

  it('INV-4 — Tyler: "O Lord, born of the Virgin" and its sequence, THEN the dated stichera', async () => {
    const cases = [
      ['2026-12-06', /^Rejoice, Isaiah, and receive the Word of God/],   // Nativity Fast
      ['2026-12-04', /^O most blessed God-bearer John/],                 // St John's feast
    ];
    for (const [date, firstDated] of cases) {
      const bl = await liturgy(date, TYLER);
      const born  = at(bl, /^O Lord, born of the Virgin/);
      const last  = at(bl, /^Great is the multitude of my transgressions, O Theotokos/);
      const dated = at(bl, firstDated);
      assert.ok(born >= 0 && last > born, `${date}: the Born-of-the-Virgin sequence renders`);
      assert.ok(dated > last, `${date}: the dated stichera follow the whole sequence (born ${born}, last ${last}, dated ${dated})`);
      // The dated stichera are not stranded after the silent prayer.
      const silent = bl.findIndex(b => b.id === 'ch-silent-rubric');
      if (silent >= 0) assert.ok(dated < silent, `${date}: stichera before the silent prayer`);
    }
  });

  it('INV-5 — the base renders neither set (both are Tyler opt-ins)', async () => {
    const bl = await liturgy('2026-12-06');
    assert.equal(at(bl, /^O Lord, born of the Virgin/), -1);
    assert.equal(at(bl, /^Rejoice, Isaiah/), -1);
  });
});
