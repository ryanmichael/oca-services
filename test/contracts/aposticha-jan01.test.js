/**
 * Feature contract: 12-31 evening (Vespers of 01-01) sings the Aposticha of the
 * book — St. Basil's three under a hierarch's verses, then a SEPARATE Glory and
 * Now and ever
 *
 * reference/scrape/2024-01-01.docx (OCA service texts), Aposticha:
 *   St. Basil T1 (Byzas)          "O most blessed Basil, thou didst serve…"
 *   V. My mouth shall speak wisdom… (Ps. 48:3)
 *   St. Basil T1 (Basil the Monk) "O Holy Father Basil, thou didst acquire…"
 *   V. The mouth of the righteous utters wisdom… (Ps. 36:31)
 *   St. Basil T2 (John the Monk)  "O Basil, thou dost reveal noble truths…"
 *   Glory… St. Basil T6            "O most blessed Basil, thou wast filled…"
 *   now and ever… Circumcision T8  "The God of all goodness did not disdain…"
 *
 * Until 2026-12-14 this rendered the weekday Ps. 122 verses ("To Thee I lift up
 * mine eyes…"), then St. Basil's Glory under one collapsed "Glory… now and
 * ever", and the Circumcision's hymn was never sung: a Great Feast's Glory
 * always claimed the Now, and the Now itself was stored as numbered sticheron 4.
 * Fixed by migration 2026-12-14-jan01-aposticha-now-and-strays.sql, the
 * circumcision `apostichaVerses` in great-feast-variants.json, and for-date.js
 * keeping a Great Feast's Glory and Now apart when the day has its own Now row.
 *
 * Asserts the POSITION: the whole Aposticha as a sequence of (type, text) pairs,
 * in Vespers and in the Vigil, base and Tyler. Incipits come from the docx (base)
 * and the Raphaela text (Tyler), not from the DB.
 *
 * FALSIFIED BY (2026-12-14), each run and watched fail, then restored:
 *  - the pre-migration DB (the Now at order 4): INV-1 and INV-2 fail, Glory
 *    and Now collapse and the Circumcision's hymn is gone;
 *  - deleting circumcision.apostichaVerses: INV-1 fails at both verses (Ps. 122);
 *  - `gloryClaimsNow = isGreatFeast || …` restored in for-date.js: INV-1, INV-2.
 *
 * INV-3 / INV-4 (GL-004, 2026-12-15): the HEADINGS by position. St. Basil's
 * three numbered stichera printed under "The Circumcision of our Lord…"; the
 * Glory and Now already named their own. Rule 5a in
 * features/hymn-label-choice.md: a numbered Menaion sticheron prints its own
 * "(for X)" subject only when the section's Menaion rows name two
 * commemorations that way. INV-4 guards the narrowness: the wider forms of the
 * rule printed "From the Pentecostarion" over 6-23 / 6-28 (the Menaion-slots-
 * only form, never the shipped one), and "For the Martyrs" over the Boiled
 * Wheat eve's second sticheron (2026-02-27, 2027-03-19).
 * FALSIFIED BY (2026-12-15), each run and watched fail, then restored:
 *  - numberedLabel returning slot.label (the pre-GL-004 code): INV-3 fails at
 *    block 1 in all four cases;
 *  - `mixedSection && ` removed from numberedLabel: INV-4 fails at 2026-02-27
 *    base, numbered hymn 2 prints under "For the Martyrs" (the 6-23 / 6-28
 *    rows alone did NOT catch this; their labels say "from", not "for").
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
const PORT = offsetPort(3199);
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

const V1 = 'V. My mouth shall speak wisdom, and the meditation of my heart shall be understanding.';
const V2 = 'V. The mouth of the righteous utters wisdom, and his tongue speaks justice.';
const GLORY_ONLY = /^Glory to the Father, and to the Son, and to the Holy Spirit[.;,]?$/;
const NOW_ONLY = /^Now and ever,? and unto ages of ages\. Amen\.?$/;

// The whole section, in order: [type, matcher].
const expected = (t) => [
  ['hymn', t.a1], ['verse', V1], ['hymn', t.a2], ['verse', V2], ['hymn', t.a3],
  ['doxology', GLORY_ONLY], ['hymn', t.glory],
  ['doxology', NOW_ONLY], ['hymn', t.now],
];
const BASE = {
  a1: /^O most blessed Basil, thou didst serve Christ’s Church like a busy honeybee/,
  a2: /^O Holy Father Basil, thou didst acquire the virtues of all the saints/,
  a3: /^O Basil, thou dost reveal noble truths/,
  glory: /^O most blessed Basil, thou wast filled with heavenly grace/,
  now: /^The God of all goodness did not disdain to be circumcised\./,
};
const TYLER = {
  a1: /^Most blessed Basil, you served Christ's Church like a busy honeybee/,
  a2: /^Holy Father Basil, you acquired the virtues of all the saints/,
  a3: /^Basil, you revealed noble truths/,
  glory: /^Most blessed Basil, you were filled with heavenly grace/,
  now: /^The God of all goodness did not disdain to be circumcised!/,
};
const TYLER_Q = '&translation=st-john-damascus-tyler';
const CASES = [
  ['Vespers base',  `/api/service?date=2026-12-31`, BASE],
  ['Vespers Tyler', `/api/service?date=2026-12-31${TYLER_Q}`, TYLER],
  ['Vigil base',    `/api/vigil?date=2026-12-31`, BASE],
  ['Vigil Tyler',   `/api/vigil?date=2026-12-31${TYLER_Q}`, TYLER],
];

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function aposticha(url) {
  const { json } = await get(url);
  assert.ok(json?.blocks, `no blocks for ${url}`);
  return json.blocks.filter(b => b.section === 'Aposticha');
}

describe('12-31 evening: Aposticha for the Circumcision + St. Basil', () => {
  it('INV-1: the section is, in order, A1 V A2 V A3 Glory hymn Now hymn — by text', async () => {
    for (const [name, url, T] of CASES) {
      const sec = await aposticha(url);
      const want = expected(T);
      assert.equal(sec.length, want.length,
        `${name}: ${sec.length} Aposticha blocks, want ${want.length} ` +
        `(${sec.map(b => b.type).join(',')})`);
      want.forEach(([type, m], i) => {
        assert.equal(sec[i].type, type, `${name}: block ${i + 1} is a ${sec[i].type}, want ${type}`);
        const text = norm(sec[i].text);
        if (m instanceof RegExp) assert.match(text, m, `${name}: block ${i + 1} has the wrong text`);
        else assert.equal(text, m, `${name}: block ${i + 1} has the wrong text`);
      });
    }
  });

  it('INV-2: Glory = St. Basil Tone 6, Now = the Circumcision Tone 8, never collapsed', async () => {
    for (const [name, url] of CASES) {
      const sec = await aposticha(url);
      assert.ok(!sec.some(b => b.type === 'doxology' && /now and ever/i.test(b.text || '') && /^Glory/i.test(b.text || '')),
        `${name}: Glory and Now collapsed into one "Glory… now and ever"`);
      const hymns = sec.filter(b => b.type === 'hymn');
      const [glory, now] = hymns.slice(-2);
      assert.equal(glory.tone, 6, `${name}: the Glory is Tone 6`);
      assert.equal(now.tone, 8, `${name}: the Now is Tone 8`);
      assert.doesNotMatch(now.label || '', /theotokion/i, `${name}: the Now is the Circumcision's, not a Theotokion`);
    }
  });

  // Headings in the order the hymns are sung: A1 A2 A3, Glory, Now.
  const HEADINGS = ['For St. Basil', 'For St. Basil', 'For St. Basil', 'For St. Basil', 'For the Circumcision'];

  it('INV-3: each Aposticha hymn sits under its own commemoration — by position', async () => {
    for (const [name, url, T] of CASES) {
      const hymns = (await aposticha(url)).filter(b => b.type === 'hymn');
      const texts = [T.a1, T.a2, T.a3, T.glory, T.now];
      assert.equal(hymns.length, HEADINGS.length, `${name}: ${hymns.length} Aposticha hymns`);
      hymns.forEach((b, i) => {
        // Anchor on the text first, so a relabelled wrong hymn cannot pass.
        assert.match(norm(b.text), texts[i], `${name}: hymn ${i + 1} has the wrong text`);
        assert.equal(b.label, HEADINGS[i], `${name}: hymn ${i + 1} prints under "${b.label}"`);
      });
    }
  });

  // The eve of the 1st Saturday of Great Lent: the Triodion's idiomelon (the
  // Cross) and one martyrs' sticheron whose row says "(for the Martyrs)". The
  // section names only ONE "(for X)" subject, so it is not mixed and both keep
  // the slot title. Base and Tyler render the same text here.
  const BOILED_WHEAT = [
    /^The Cross of the Lord is ever adored as the binding of pleasures/,
    /^Not desiring earthly pleasures, the victorious martyrs were granted/,
  ];
  const NARROW = [
    // [date, slot title, text anchors per numbered hymn in order (null = count only)]
    // 2026-06-23 and 2026-06-28 were here until GL-135 (2026-12-19): their
    // numbered Aposticha hymns were the Pentecostarion stichera and the
    // saints' troparia mis-keyed onto the Forerunner and Peter and Paul. With
    // those rows deleted the two eves have no numbered Aposticha hymn (what
    // fills them awaits a ruling on GL-135). They never caught the wide rule
    // anyway (see FALSIFIED BY above); the Boiled Wheat eves do.
    ['2026-02-27', '1st Saturday of Great Lent: The Miracle of the Boiled Wheat', BOILED_WHEAT],
    ['2027-03-19', '1st Saturday of Great Lent: The Miracle of the Boiled Wheat', BOILED_WHEAT],
  ];

  it('INV-4: the rule stays narrow — unmixed sections keep the slot title on every numbered hymn', async () => {
    for (const [date, title, anchors] of NARROW) {
      for (const q of ['', TYLER_Q]) {
        const where = `${date}${q ? ' Tyler' : ' base'}`;
        const numbered = (await aposticha(`/api/service?date=${date}${q}`))
          .filter(b => b.type === 'hymn' && /^apost-(idiomelon|hymn-\d+)$/.test(b.id));
        if (anchors) {
          assert.equal(numbered.length, anchors.length,
            `${where}: ${numbered.length} numbered Aposticha hymns, want ${anchors.length}`);
        } else {
          assert.ok(numbered.length >= 3, `${where}: ${numbered.length} numbered Aposticha hymns`);
        }
        numbered.forEach((b, i) => {
          // Anchor on the text first, so a relabelled wrong hymn cannot pass.
          if (anchors) assert.match(norm(b.text), anchors[i], `${where}: numbered hymn ${i + 1} has the wrong text`);
          assert.equal(b.label, title, `${where}: numbered hymn ${i + 1} prints under "${b.label}"`);
        });
      }
    }
  });
});
