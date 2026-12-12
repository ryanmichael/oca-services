/**
 * Feature contract: the Paschal-season Sunday-eve Troparia follow the OCA texts
 *
 * Spec: features/pentecostarion-sunday-troparia.md
 *
 * Found 2026-12-10 checking the Bright Week / Soul Saturday Troparia: three
 * Saturday-evening Great Vespers of the Pentecostarion closed with the
 * Octoechos dismissal Theotokion, which the OCA service texts do not sing.
 * The DB already held the right hymns; calendar/generators/pentecostarion.js
 * did not ask for them.
 *
 *   Thomas (OCA 2026-0419): "From the sealed tomb" alone ("sung once at Great
 *     Vespers"). We added "Glory… now and ever" + a Theotokion.
 *   Myrrhbearers (OCA 2026-0426): Resurrection T2; Glory: "The noble Joseph";
 *     Now: "The Angel came". We sang the Theotokion instead of both.
 *   Samaritan Woman (OCA 2025-0518): Resurrection T4; "Glory… now and ever":
 *     Midfeast T8 "In the middle of the feast". We sang the Theotokion.
 *
 * POSITIONAL: the hymns in order, with the doxology between them.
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
const PORT = offsetPort(3166); // distinct: see sibling contract tests for the port ledger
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

const GLORY = /^Glory to the Father, and to the Son, and to the Holy Spirit\.$/;
const NOW = /^Now and ever/;
const GLORY_NOW = /^Glory to the Father.*now and ever/s;

/**
 * Each Sunday eve, as a sequence: hymns by [tone, incipit], doxologies by regex.
 * Two years each, so a fix that only holds for one Paschalion is caught.
 */
const BOOK = {
  Thomas: {
    eves: ['2027-05-08', '2028-04-22'],
    seq: [[7, /^From the sealed tomb/]],
  },
  Myrrhbearers: {
    eves: ['2027-05-15', '2028-04-29'],
    seq: [[2, /^When Thou didst descend to death/], GLORY, [2, /^The noble Joseph/], NOW, [2, /^The Angel came to the myrrhbearing women/]],
  },
  Samaritan: {
    eves: ['2027-05-29', '2028-05-13'],
    seq: [[4, /^When the women disciples of the Lord/], GLORY_NOW, [8, /^In the middle of the feast/]],
  },
};

/** Returns a reason string if `tr` does not follow `seq`, else null. */
function followsBook(tr, seq, { checkText = true } = {}) {
  const got = tr.filter(b => b.type === 'hymn' || b.type === 'doxology');
  if (got.length !== seq.length) {
    return `expected ${seq.length} blocks, got ${got.length}: ${got.map(b => b.type === 'hymn' ? `T${b.tone}` : `[${b.text.slice(0, 20)}]`).join(' ')}`;
  }
  for (let i = 0; i < seq.length; i++) {
    const want = seq[i], b = got[i];
    if (want instanceof RegExp) {
      if (b.type !== 'doxology' || !want.test(b.text)) return `#${i}: want doxology ${want}, got ${b.type} "${b.text.slice(0, 40)}"`;
    } else {
      const [tone, incipit] = want;
      if (b.type !== 'hymn') return `#${i}: want a hymn, got ${b.type} "${b.text.slice(0, 40)}"`;
      if (b.tone !== tone) return `#${i}: want Tone ${tone}, got Tone ${b.tone}`;
      if (checkText && !incipit.test(b.text)) return `#${i}: want ${incipit}, got "${b.text.slice(0, 40)}"`;
    }
  }
  return null;
}

const troparia = async (date, q = '') =>
  (await get(`/api/service?date=${date}${q}`)).json.blocks.filter(b => b.section === 'Troparia');

describe('Feature contract: Pentecostarion Sunday-eve Troparia follow the OCA texts', () => {
  it('INV-1: Thomas, Myrrhbearers and Samaritan eves sing the book\'s Troparia (base, two Paschalia)', async () => {
    for (const [name, want] of Object.entries(BOOK)) {
      for (const eve of want.eves) {
        assert.equal(followsBook(await troparia(eve), want.seq), null, `${name} ${eve}`);
      }
    }
  });

  it('INV-2: Tyler keeps the same shape and tones', async () => {
    for (const [name, want] of Object.entries(BOOK)) {
      for (const eve of want.eves) {
        assert.equal(followsBook(await troparia(eve, TYLER), want.seq, { checkText: false }), null, `${name} ${eve} Tyler`);
      }
    }
  });

  it('INV-3: no Paschal-season Sunday eve above closes with a dismissal Theotokion', async () => {
    for (const [name, want] of Object.entries(BOOK)) {
      for (const eve of want.eves) {
        const tr = await troparia(eve);
        assert.ok(!tr.some(b => /Theotokion/i.test(b.label || '')), `${name} ${eve}`);
      }
    }
  });

  it('INV-4: the check can fail — the pre-fix Thomas shape is rejected', () => {
    const preFix = [
      { type: 'hymn', tone: 7, text: 'From the sealed tomb, Thou didst shine forth' },
      { type: 'doxology', text: 'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.' },
      { type: 'hymn', tone: 1, text: 'When Gabriel announced to thee' },
    ];
    assert.notEqual(followsBook(preFix, BOOK.Thomas.seq), null);
  });
});
