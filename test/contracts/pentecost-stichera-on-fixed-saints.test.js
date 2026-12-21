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
 * v8..v1 must sing the saint's own sticheron that the book appoints for that
 * stichos, repeats included (SCHEME below; by opening, OCA or Raphaela
 * wording). On all three no LIC or Aposticha hymn may be a Pentecost text,
 * and no Aposticha hymn the saint's troparion or kontakion. INV-3 checks the
 * data, because some deleted rows (the Pentecost troparion, the reading
 * references, a prokeimenon) never rendered.
 *
 * INV-4 (GL-140, 2026-12-21; ruling on GL-135: option A, OCA's own texts):
 * on the two Vigil feasts the Aposticha is, by POSITION, sticheron, verse,
 * sticheron, verse, sticheron, Glory, Now. Each sticheron is the feast's own
 * in the book's order (OCA or Raphaela wording) and in the feast's tone; each
 * verse is the feast's own (Luke 1:68, 1:76; Ps 18:4, 18:1), never the weekday
 * Ps 122; the Now is the feast's Theotokion. Source: files.oca.org
 * 2026-0624-texts-tt.docx / 2026-0629-texts-tt.docx (reference/scrape/
 * 2026-06-24.docx, -29); rows from storage/migrations/
 * 2026-12-21-gl140-forerunner-apostles-aposticha.sql, verses from
 * variable-sources/menaion-aposticha-verses.json 6-24 / 6-29.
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

// The saints' own Lord I Call stichera, by opening (OCA wording; Tyler's
// Raphaela layer wording).
const F = {
  born:     /^John is born/i,
  voice:    /^Today the voice of the Word is born/i,
  angel:    /^The (messenger|angel) of God.s Word comes forth/i,
  great:    /^Today the great Forerunner comes from the barren womb/i,
  appears:  /^Today the (P|p)rophet and Forerunner appears from the womb/i,
  wonder:   /^Most glorious wonder! Zachariah asked the (A|a)ngel/i,
  praised:  /^(O )?John most praised/i,
};
const A = {
  wreaths:  /^(With )?what (wreaths|garlands) of (praise|song)/i,
  worthily: /^How shall we worthily sing hymns to honor Peter and Paul/i,
  songs:    /^(With )?what spiritual songs shall we/i,
};

// Stichos v8..v1 as the book appoints them (GL-135 ruling 2, 2026-12-21:
// each feast's own repeat scheme, not the fallback's doubling of the leading
// hymns). Both are printed in OCA's own service texts, stichos by stichos:
//   06-24 files.oca.org/service-texts/2026-0624-texts-tt.docx: 7 stichera,
//     "John is born" sung at v8 and again at v7 "(Repeat)", the rest once.
//   06-29 2026-0629-texts-tt.docx: 3 automela x3, x3, x2 (the Raphaela
//     corpus prints the same "(3 times)", "(3 times)", "(twice)").
// The scheme is variable-sources/lic-repeat-patterns.json 06-24 / 06-29; the
// Forerunner's 4 missing stichera were stored by
// storage/migrations/2026-12-21-gl135-forerunner-lic-oca-stichera.sql.
const SCHEME = {
  forerunner: [F.born, F.born, F.voice, F.angel, F.great, F.appears, F.wonder, F.praised],
  apostles:   [A.wreaths, A.wreaths, A.wreaths, A.worthily, A.worthily, A.worthily, A.songs, A.songs],
};

// The Aposticha as the book prints it (GL-140): the hymns in order with their
// tone, the two own verses, the Glory's tone and the Now (Theotokion).
const APOSTICHA = {
  forerunner: {
    tone: 2,
    hymns: [
      /^Let us praise John with psalms and hymns and spiritual songs/i,
      /^The voice of the Word of grace has come/i,
      /^Today John blossoms from his mother.s barren womb/i,
    ],
    verses: [
      /^V\. Blessed be the Lord God of Israel, for He has visited and redeemed His people/,
      /^V\. And thou, child, shalt be called the prophet of the Most High/,
    ],
    gloryTone: 8,
    now: { tone: 8, re: /^Elizabeth greeted the Virgin Mary/i },
  },
  apostles: {
    tone: 1,
    hymns: [
      /^(O )?glorious apostle Paul, who can describe (thy|your) bondage and tribulations in the cities\? Who can speak of/i,
      /^(O )?glorious apostle Paul, who can describe (thy|your) bondage and tribulations in the cities\? (Thou didst keep watch|You kept vigil) in hunger/i,
      /^Let us praise Peter and Paul, the two great stars of the Church/i,
    ],
    verses: [
      /^V\. Their proclamation has gone out into all the earth/,
      /^V\. The heavens are telling the glory of God/,
    ],
    gloryTone: 6,
    now: { tone: 6, re: /^My Maker and Redeemer, Christ the Lord/i },
  },
};
const PS122 = /lift up mine eyes|Have mercy upon us, O Lord/i;

const EVES = [
  { md: '06-22', saint: 'Agrippina', scheme: null, services: ['vespers'] },
  { md: '06-23', saint: 'Forerunner', scheme: SCHEME.forerunner, apost: APOSTICHA.forerunner, services: ['vespers', 'vigil'] },
  { md: '06-28', saint: 'Peter and Paul', scheme: SCHEME.apostles, apost: APOSTICHA.apostles, services: ['vespers', 'vigil'] },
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
            // INV-1b: on the two Vigil feasts stichos v8..v1 sing the saint's own
            // stichera in the book's order and repeat scheme, by POSITION.
            if (eve.scheme) {
              assert.equal(lic.length, 8, `${q}: a Vigil-rank feast fills 8 stichoi`);
              for (let n = 8; n >= 1; n--) {
                const b = lic.find(x => new RegExp(`(^|-)lic-hymn-v${n}$`).test(x.id));
                assert.ok(b, `${q}: no hymn at stichos v${n}`);
                const want = eve.scheme[8 - n];
                assert.match(norm(b.text), want,
                  `${q}: stichos v${n} (${b.id}) should be ${want} per the ${eve.saint}'s repeat scheme, sings "${norm(b.text).slice(0, 60)}"`);
              }
            }
            // INV-4: on the two Vigil feasts the Aposticha is, by POSITION,
            // sticheron, verse, sticheron, verse, sticheron, Glory, Now: the
            // feast's own stichera, verses, tone and Theotokion (GL-140).
            if (eve.apost) {
              const want = eve.apost;
              const sec = blocks.filter(b => /(^|-)apost-/.test(b.id || '')
                && ['hymn', 'verse', 'doxology'].includes(b.type));
              const shape = sec.map(b => b.type).join(',');
              assert.equal(shape, 'hymn,verse,hymn,verse,hymn,doxology,hymn,doxology,hymn',
                `${q}: Aposticha shape is ${shape} (${sec.map(b => b.id).join(', ')})`);
              const [h1, v1, h2, v2, h3, gLabel, glory, nLabel, now] = sec;
              [h1, h2, h3].forEach((b, i) => {
                assert.match(norm(b.text), want.hymns[i],
                  `${q}: Aposticha sticheron ${i + 1} (${b.id}) should be ${want.hymns[i]}, sings "${norm(b.text).slice(0, 70)}"`);
                assert.equal(b.tone, want.tone, `${q}: Aposticha sticheron ${i + 1} (${b.id}) in Tone ${b.tone}, the feast's is ${want.tone}`);
              });
              [v1, v2].forEach((b, i) => {
                assert.doesNotMatch(norm(b.text), PS122, `${q}: Aposticha verse ${i + 1} (${b.id}) is the weekday Ps 122: "${norm(b.text)}"`);
                assert.match(norm(b.text), want.verses[i],
                  `${q}: Aposticha verse ${i + 1} (${b.id}) should be the feast's own ${want.verses[i]}, is "${norm(b.text)}"`);
              });
              assert.match(norm(gLabel.text), /^Glory to the Father/i, `${q}: ${gLabel.id} should open the Glory`);
              assert.equal(glory.tone, want.gloryTone, `${q}: Aposticha Glory (${glory.id}) in Tone ${glory.tone}`);
              assert.match(norm(nLabel.text), /^Now and ever/i, `${q}: ${nLabel.id} should open the Now`);
              assert.match(norm(now.text), want.now.re,
                `${q}: Aposticha Now (${now.id}) should be the feast's Theotokion ${want.now.re}, sings "${norm(now.text).slice(0, 60)}"`);
              assert.equal(now.tone, want.now.tone, `${q}: Aposticha Now (${now.id}) in Tone ${now.tone}`);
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
