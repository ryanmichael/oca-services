/**
 * Feature contract: Bright Week Vespers, from the Aposticha to the end
 *
 * Spec: features/bright-week-vespers-ending.md
 *
 * Found 2026-12-10 checking Bright Week against the OCA service texts
 * (storage/raw/2026-0413…0418-texts-tt.xml, each file's Vespers "sung on" the
 * evening before — our date shift). The books print, every evening:
 *
 *   the day's Resurrection sticheron (the day's tone, no verse)
 *   → four Paschal stichera, each after its Ps 67 / 117 verse
 *     (Bright Friday: three Life-giving Spring stichera on Ps 45, the first
 *      with no verse, and the Spring's doxastichon at "Glory")
 *   → "Glory… now and ever" (Friday: "now and ever") → "This is the day of
 *      resurrection… Christ is risen… (thrice)"
 *   → the dismissal. No "Lord, now lettest Thou", no Trisagion, no Troparia.
 *
 * We printed the Resurrection sticheron three times on the weekday Ps 122
 * verses, then the Nunc Dimittis, then the Liturgy's kontakion and hypakoe as
 * "Troparia", then the ordinary dismissal. Bright Tuesday also printed St
 * Tikhon's troparia and a Dismissal Theotokion: St Tikhon was transferred to
 * Bright Tuesday in 2026 only, and those rows sit under the movable key.
 *
 * Assertions are POSITIONAL: walk the Aposticha's hymn/verse/doxology blocks
 * and the section that follows it. INV-7 proves the walk rejects the pre-fix
 * render.
 *
 * Run: npm run test:contracts
 */

'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3171); // distinct: see sibling contract tests for the port ledger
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

const GLORY_NOW  = /^Glory to the Father.*now and ever/is;
const GLORY_ONLY = /^Glory to the Father, and to the Son, and to the Holy Spirit\.?$/i;
const NOW_ONLY   = /^Now and ever/i;

// The Paschal stichera and their verses, in the book's order.
const PASCHAL = [
  { verse: /^V\. Let God arise/,            hymn: /^Today, a sacred Pascha/ },
  { verse: /^V\. As smoke vanishes/,        hymn: /^Come from that scene, O women/ },
  { verse: /^V\. So the sinners will perish/, hymn: /^The myrrh-bearing women/ },
  { verse: /^V\. This is the day which the Lord has made/, hymn: /^Pascha of beauty/ },
];
// Bright Friday: the Life-giving Spring (2026-0417-texts-tt.xml).
const SPRING = [
  { verse: null,                                   hymn: /^Rejoice, O life-giving Spring,\s*\/?\s*\n?who didst fill/ },
  { verse: /^V\. The Most High has sanctified/,    hymn: /^With hymns of wonder/ },
  { verse: /^V\. The rushings of the river/,       hymn: /^Rejoice, O life-giving Spring,\s*\n?which eternally/ },
];
const SPRING_GLORY = /^Let us sound the trumpet in hymns/;
const THIS_IS_THE_DAY = /^This is the day of resurrection!/i;

/**
 * The book's Resurrection sticheron for each Bright Week Vespers, keyed by the
 * civil evening it is served (API date). Same tones every year: Pascha evening
 * Tone 2, then 3, 4, 5, 6, 8.
 */
const BOOK = {
  // 2027 (Pascha 2027-05-02)
  '2027-05-02': { tone: 2, res: /^Thy Resurrection, O Christ our Savior,\s*\n?has enlightened/ },
  '2027-05-03': { tone: 3, res: /^The sun was darkened by Thy Passion/ },
  '2027-05-04': { tone: 4, res: /^By ascending the Cross, O Lord/ },
  '2027-05-05': { tone: 5, res: /^We magnify Thee in songs of praise/ },
  '2027-05-06': { tone: 6, res: /^Thy Resurrection, O Christ our Savior,\s*\n?the Angels in heaven sing/, spring: true },
  '2027-05-07': { tone: 8, res: /^Descending from heaven to ascend the Cross/ },
  // 2028 (Pascha 2028-04-16)
  '2028-04-16': { tone: 2, res: /^Thy Resurrection, O Christ our Savior,\s*\n?has enlightened/ },
  '2028-04-17': { tone: 3, res: /^The sun was darkened by Thy Passion/ },
  '2028-04-18': { tone: 4, res: /^By ascending the Cross, O Lord/ },
  '2028-04-19': { tone: 5, res: /^We magnify Thee in songs of praise/ },
  '2028-04-20': { tone: 6, res: /^Thy Resurrection, O Christ our Savior,\s*\n?the Angels in heaven sing/, spring: true },
  '2028-04-21': { tone: 8, res: /^Descending from heaven to ascend the Cross/ },
};

/** Walk the Aposticha by position and assert the book's order. */
function assertAposticha(blocks, want, tag, { checkText = true } = {}) {
  const seq = blocks.filter(b => b.section === 'Aposticha'
    && (b.type === 'hymn' || b.type === 'verse' || b.type === 'doxology'));
  let i = 0;
  const next = () => seq[i++];
  const match = (b, re, what) => { if (checkText) assert.match(b?.text || '', re, `${tag}: ${what}`); };

  const res = next();
  assert.equal(res?.type, 'hymn', `${tag}: opens on a hymn, no verse before it`);
  assert.equal(res.tone, want.tone, `${tag}: Resurrection sticheron in Tone ${want.tone}`);
  match(res, want.res, 'the day\'s Resurrection sticheron');

  for (const [n, st] of (want.spring ? SPRING : PASCHAL).entries()) {
    if (st.verse) {
      const v = next();
      assert.equal(v?.type, 'verse', `${tag}: sticheron ${n + 2} follows a verse`);
      match(v, st.verse, `verse before sticheron ${n + 2}`);
    }
    const h = next();
    assert.equal(h?.type, 'hymn', `${tag}: sticheron ${n + 2} is a hymn (got ${h?.type}: ${(h?.text || '').slice(0, 40)})`);
    match(h, st.hymn, `sticheron ${n + 2}`);
  }

  if (want.spring) {
    const g = next();
    assert.match(g?.text || '', GLORY_ONLY, `${tag}: "Glory" alone after the Spring stichera`);
    match(next(), SPRING_GLORY, 'the Spring\'s doxastichon at Glory');
    assert.match(next()?.text || '', NOW_ONLY, `${tag}: then "Now and ever"`);
  } else {
    assert.match(next()?.text || '', GLORY_NOW, `${tag}: "Glory… now and ever" after the Paschal stichera`);
  }
  const day = next();
  assert.equal(day?.type, 'hymn', `${tag}: a hymn under the Now`);
  match(day, THIS_IS_THE_DAY, '"This is the day of resurrection"');
  assert.match(day.text, /Christ is risen from the dead[\s\S]*\(thrice\)\s*$/,
    `${tag}: "This is the day" ends on "Christ is risen… (thrice)"`);
  assert.equal(i, seq.length, `${tag}: nothing after "This is the day" (${seq.slice(i).map(b => b.text.slice(0, 30)).join(' | ')})`);
}

/** The sections after the Aposticha, and the Paschal dismissal. */
function assertEnding(blocks, tag) {
  const sections = [...new Set(blocks.map(b => b.section))];
  const ap = sections.indexOf('Aposticha');
  assert.ok(ap >= 0, `${tag}: an Aposticha`);
  assert.deepEqual(sections.slice(ap + 1), ['Dismissal'], `${tag}: the Dismissal follows the Aposticha directly`);

  const dis = blocks.filter(b => b.section === 'Dismissal');
  const texts = dis.map(b => b.text);
  const ix = (re) => texts.findIndex(t => re.test(t));
  const priest = ix(/^Christ is risen from the dead, trampling down death by death,$/);
  assert.ok(priest > 0, `${tag}: the priest sings "Christ is risen… death by death,"`);
  assert.equal(dis[priest].speaker, 'priest', `${tag}: …as the priest`);
  assert.match(texts[priest + 1] || '', /^and upon those in the tombs bestowing life/i, `${tag}: the choir concludes it`);
  assert.equal(dis[priest + 1].speaker, 'choir', `${tag}: …as the choir`);
  assert.match(texts[priest + 2] || '', /^May Christ our true God, Who rose from the dead/, `${tag}: then the Paschal dismissal`);
  assert.equal(ix(/^Glory to Thee, O Christ our God/), -1, `${tag}: no "Glory to Thee, O Christ our God"`);
  assert.equal(ix(/^Most holy Theotokos, save us/), -1, `${tag}: no "Most holy Theotokos, save us"`);
  assert.equal(texts.filter(t => /^Indeed He is risen!$/.test(t)).length, 3, `${tag}: "Indeed He is risen!" thrice`);
  assert.match(texts[texts.length - 1], /^And unto us He has given eternal life/, `${tag}: ends on "And unto us…"`);
}

const vespers = async (date, q = '') => {
  const r = await get(`/api/service?date=${date}&service=vespers${q}`);
  assert.equal(r.status, 200, `${date}${q}: HTTP ${r.status}`);
  return r.json.blocks;
};

describe('Feature contract: Bright Week Vespers ends as the OCA texts print it', () => {
  it('INV-1: each Bright Week eve\'s Aposticha is the book\'s, by position (base)', async () => {
    for (const [date, want] of Object.entries(BOOK)) {
      assertAposticha(await vespers(date), want, date);
    }
  });

  it('INV-2: no Nunc Dimittis, no Troparia; the Paschal dismissal follows (base)', async () => {
    for (const date of Object.keys(BOOK)) assertEnding(await vespers(date), date);
  });

  it('INV-3: Tyler keeps the same shape and ending', async () => {
    for (const [date, want] of Object.entries(BOOK)) {
      const blocks = await vespers(date, TYLER);
      assertAposticha(blocks, want, `${date} Tyler`, { checkText: false });
      assertEnding(blocks, `${date} Tyler`);
    }
  });

  // Scope: the Aposticha onward. The 2026 split ALSO leaks into Bright
  // Tuesday's Lord I Call (3 Tikhon stichera + his Glory) — an open item
  // recorded in the spec, not asserted here.
  it('INV-4: Bright Tuesday prints nothing of St Tikhon from the Aposticha on (2026-only transfer)', async () => {
    for (const date of ['2027-05-03', '2028-04-17']) {
      for (const q of ['', TYLER]) {
        const blocks = await vespers(date, q);
        const from = blocks.findIndex(b => b.section === 'Aposticha');
        const hits = blocks.slice(from).filter(b => /Tikhon|mediatrix of our salvation/i.test(`${b.text} ${b.label || ''}`));
        assert.deepEqual(hits.map(b => b.id), [], `${date}${q}: no Tikhon / 2026 Dismissal Theotokion`);
      }
    }
  });

  it('INV-5: the modern register keeps the shape', async () => {
    for (const [date, want] of Object.entries(BOOK)) {
      const blocks = await vespers(date, '&pronoun=yy');
      assertAposticha(blocks, want, `${date} yy`, { checkText: false });
      assertEnding(blocks, `${date} yy`);
    }
  });

  it('INV-6: Holy Saturday evening offers no Great Vespers; Pascha evening does', async () => {
    const days = (await get('/api/days?from=2027-05-01&to=2027-05-02')).json;
    const by = Object.fromEntries(days.map(d => [d.date, d.services]));
    assert.equal(by['2027-05-01'].greatVespers, false, 'Holy Saturday evening: no Great Vespers');
    assert.equal(by['2027-05-02'].greatVespers, true, 'Pascha evening: the Vespers of Pascha');
  });

  it('INV-7: the walk can fail — the pre-fix Bright Tuesday render is rejected', () => {
    const A = 'Aposticha';
    const preFix = [
      { section: A, type: 'hymn', tone: 3, text: 'The sun was darkened by Thy Passion, O Christ' },
      { section: A, type: 'verse', text: 'V. To Thee I lift up mine eyes' },
      { section: A, type: 'hymn', tone: 3, text: 'The sun was darkened by Thy Passion, O Christ' },
      { section: A, type: 'verse', text: 'V. Have mercy upon us, O Lord' },
      { section: A, type: 'hymn', tone: 3, text: 'The sun was darkened by Thy Passion, O Christ' },
      { section: A, type: 'doxology', text: 'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.' },
      { section: A, type: 'hymn', tone: 3, text: 'We praise thee as the mediatrix of our salvation' },
      { section: 'Nunc Dimittis', type: 'prayer', text: 'Lord, now lettest Thou' },
      { section: 'Troparia', type: 'hymn', text: 'A gentle manner adorned thee' },
      { section: 'Dismissal', type: 'prayer', speaker: 'priest', text: 'Glory to Thee, O Christ our God and our hope, glory to Thee.' },
    ];
    assert.throws(() => assertAposticha(preFix, BOOK['2027-05-03'], 'pre-fix'));
    assert.throws(() => assertEnding(preFix, 'pre-fix'));
  });
});
