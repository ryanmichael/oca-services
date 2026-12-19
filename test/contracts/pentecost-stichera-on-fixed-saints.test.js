/**
 * Feature contract: the Forerunner (06-24), Sts Peter and Paul (06-29) and
 * Martyr Agrippina (06-23) do not sing Pentecostarion hymns at Lord I Call or
 * the Aposticha, and their Aposticha hold no troparion or kontakion
 *
 * GL-135 (2026-12-19). The 2024 OCA Menaion pages for these days were scraped
 * in Pentecost week (Pentecost 2024 = 06-23, leavetaking 06-29), and every
 * hymn on the page was stored as the saint's own row, so the Pentecostarion's
 * stichera sang every year on the fixed date (the movable-on-fixed mis-key):
 *   06-23 eve (Forerunner): LIC v8-v5 "Today in the city of David" (twice),
 *     "The Holy Spirit was, and is", "The Holy Spirit is Light and Life";
 *     v1 "O heavenly King"; Aposticha "Now the fiery tongues", "Come, O
 *     people", and the Forerunner's own TROPARION as Aposticha sticheron 2.
 *   06-28 eve (Peter and Paul): LIC v8-v3 six Pentecostarion idiomela;
 *     Aposticha "The nations did not know", "The arrogance of building the
 *     tower", and the Apostles' TROPARION as Aposticha sticheron 2.
 *   06-22 eve (Agrippina): LIC v3-v1 three Pentecost idiomela.
 * Evidence: reference/scrape/2024-06-23.docx, -24, -29 (main checkout), which
 * print "(from the Pentecostarion)" beside each of those hymns. Migration
 * storage/migrations/2026-12-19-gl135-pentecost-stichera-on-0623-0624-0629.sql.
 *
 * Asserted by POSITION: every Lord I Call stichos hymn (v8..v1) and every
 * Aposticha hymn before "Now and ever" on those eves, in Vespers and the Vigil,
 * base and the Tyler parish config. On the two Vigil feasts each LIC stichos
 * must be one of the saint's own stichera (by opening, OCA or Raphaela
 * wording); on all three no LIC or Aposticha hymn may be a Pentecost text,
 * and no Aposticha hymn the saint's troparion or kontakion. INV-3 checks the
 * data, because some deleted rows (the Pentecost troparion, the reading
 * references, a prokeimenon) never rendered.
 *
 * What fills the emptied slots (the Aposticha stichera of both feasts, the
 * LIC repeat scheme) is awaiting a ruling on GL-135; this contract pins no
 * replacement.
 *
 * Run: node --test test/contracts/pentecost-stichera-on-fixed-saints.test.js
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3213);  // unique across the suite — enforced by test/contracts/port-ledger.test.js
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
const YEARS = [2026, 2027, 2028];
const norm = (t) => String(t || '').replace(/\/\//g, '').replace(/[*]/g, '').replace(/\s+/g, ' ').trim();

// Every Pentecostarion text the three pages stored, by its opening as the
// scrapes print it (and as the Raphaela corpus words it, where it differs).
const PENTECOST = [
  /^We celebrate the feast of Pentecost/i,
  /^Thou hast renewed Thy Disciples/i,
  /^The Holy Spirit provides all things/i,
  /^We have seen the True Light/i,
  /^In the Prophets, O our Savior/i,
  /^Thou hast proclaimed to us the way of salvation/i,
  /^In Thy courts/i,
  /^Let us praise in song the consubstantial Trinity/i,
  /^Come, O people, let us worship the Godhead/i,
  /^The nations did not know the power of the Holy Spirit/i,
  /^The coming of the Holy Spirit filled/i,
  /^The arrogance of building the tower/i,
  /^He destroys His enemies with His mighty hand/i,
  /^After he was covered by divine darkness/i,
  /^O All-holy Spirit, proceeding from the Father/i,
  /^The Father is Light, the Son is Light/i,
  /^Today in the city of David all the nations/i,
  /^The Holy Spirit was, and is, and ever shall be/i,
  /^The Holy Spirit is Light and Life/i,
  /^O heavenly King, the Comforter/i,
  /^Now the fiery tongues/i,
  /^Now the comforting Spirit/i,
  /^Now the Apostles of Christ are clothed/i,
  /^When Thou didst send Thy Spirit/i,
  /^Blessed art Thou, O Christ our God, Who hast revealed the fishermen/i,
  /^When the Most High came down and confused the tongues/i,
];

// Not Aposticha stichera: the saints' troparia and kontakia, the Liturgy
// prokeimenon, the Vespers reading references.
const NOT_APOSTICHA = [
  /^O Prophet and Forerunner of the coming of Christ/i,
  /^Today the formerly barren woman gives birth/i,
  /^O first-enthroned of the Apostles/i,
  /^O Lord, Thou hast taken up to eternal rest/i,
  /^Their proclamation has gone out/i,
  /^1 Peter 1:3/i,
];

// The saints' own Lord I Call stichera (OCA scrape wording; Tyler's Raphaela
// layer wording), by opening.
const OWN_LIC = {
  forerunner: [
    /^John is born/i,
    /^Today the voice of the Word is born/i,
    /^The (messenger|angel) of God.s Word comes forth/i,
    /^Today the great Forerunner comes from the barren womb/i,
  ],
  apostles: [
    /^(With )?what (wreaths|garlands) of (praise|song)/i,
    /^How shall we worthily sing hymns to honor Peter and Paul/i,
    /^(With )?what spiritual songs shall we/i,
  ],
};

const EVES = [
  { md: '06-22', saint: 'Agrippina', own: null, services: ['vespers'] },
  { md: '06-23', saint: 'Forerunner', own: OWN_LIC.forerunner, services: ['vespers', 'vigil'] },
  { md: '06-28', saint: 'Peter and Paul', own: OWN_LIC.apostles, services: ['vespers', 'vigil'] },
];
const ENDPOINT = { vespers: '/api/service', vigil: '/api/vigil' };

// Position, not label: the stichos hymns are the blocks whose id ends
// `lic-hymn-v<N>` (gv- prefixed in the Vigil); the Aposticha hymns are the
// hymn blocks of the Aposticha section before its "Now and ever" hymn.
function licStichos(blocks) {
  return blocks.filter(b => b.type === 'hymn' && /(^|-)lic-hymn-v\d+$/.test(b.id || ''));
}
function aposticha(blocks) {
  return blocks.filter(b => b.type === 'hymn' && /(^|-)apost-/.test(b.id || '') && !/(^|-)apost-now-hymn$/.test(b.id || ''));
}

describe('GL-135: no Pentecostarion hymn on the Forerunner, Peter and Paul or Agrippina eves', () => {
  for (const eve of EVES) {
    for (const year of YEARS) {
      for (const svc of eve.services) {
        for (const tr of TRANSLATIONS) {
          const date = `${year}-${eve.md}`;
          const q = `${ENDPOINT[svc]}?date=${date}${tr ? `&translation=${tr}` : ''}`;
          it(`${date} ${svc} ${tr || 'base'} (${eve.saint})`, async () => {
            const res = await get(q);
            assert.equal(res.status, 200, `${q} -> ${res.status}`);
            const blocks = res.json.blocks;
            const lic = licStichos(blocks);
            assert.ok(lic.length >= 6, `${q}: ${lic.length} Lord I Call stichos hymns (precondition)`);

            // INV-1: no Lord I Call stichos or Aposticha hymn is a Pentecost text.
            for (const b of [...lic, ...aposticha(blocks)]) {
              for (const re of PENTECOST) {
                assert.doesNotMatch(norm(b.text), re,
                  `${q}: ${b.id} sings a Pentecostarion hymn (${b.label || 'no label'}, Tone ${b.tone}): "${norm(b.text).slice(0, 60)}"`);
              }
            }
            // INV-2: no Aposticha hymn is a troparion, kontakion or prokeimenon.
            for (const b of aposticha(blocks)) {
              for (const re of NOT_APOSTICHA) {
                assert.doesNotMatch(norm(b.text), re,
                  `${q}: ${b.id} in the Aposticha is not an Aposticha sticheron: "${norm(b.text).slice(0, 60)}"`);
              }
            }
            // INV-1b: on the two Vigil feasts every stichos v8..v1 is the saint's own.
            if (eve.own) {
              assert.equal(lic.length, 8, `${q}: a Vigil-rank feast fills 8 stichoi`);
              for (const b of lic) {
                assert.ok(eve.own.some(re => re.test(norm(b.text))),
                  `${q}: ${b.id} is not one of the ${eve.saint}'s own Lord I Call stichera: "${norm(b.text).slice(0, 60)}"`);
              }
            }
          });
        }
      }
    }
  }

  it('INV-3 the 06-23, 06-24 and 06-29 comms store no Pentecost text, troparion or kontakion at Lord I Call or the Aposticha', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
    try {
      const rows = db.prepare(`
        SELECT s.id, c.day, c.title, s.section, s."order", s.tone, s.text
          FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
         WHERE c.month = 6 AND c.day IN (23, 24, 29)
           AND s.section IN ('lordICall', 'aposticha')
           AND (c.title LIKE '%Agrippina%' OR c.title LIKE 'Nativity of the Holy Glorious Prophet%'
                OR c.title LIKE '%Leaders of the Apostles, Peter and Paul%')`).all();
      assert.ok(rows.some(r => r.day === 24) && rows.some(r => r.day === 29),
        'the Forerunner and Peter and Paul keep their own stichera (precondition)');
      for (const r of rows) {
        for (const re of [...PENTECOST, ...NOT_APOSTICHA]) {
          assert.doesNotMatch(norm(r.text), re,
            `stichera ${r.id} (06-${r.day} ${r.section} order ${r.order}, Tone ${r.tone}) is not ${r.title}'s: "${norm(r.text).slice(0, 60)}"`);
        }
      }
    } finally {
      db.close();
    }
  });
});
