/**
 * Feature contract: Tyler sings Connie's 12-10 packet for the Sunday of the
 * Forefathers + St Herman of Alaska (Great Vespers 2026-12-12, Liturgy 12-13).
 *
 * Read VISUALLY from docs/choir-packets/2026-12-10/pdf/great-vespers-2026-12-12.pdf
 * and liturgy-2026-12-13.pdf on 2026-12-11. User decision: "Follow the sheet"
 * (text AND register). Routes, all Tyler-only:
 *   - troparia/kontakia: variant library forefathers-sunday-troparion,
 *     forefathers-sunday-kontakion, herman-alaska-troparion, herman-alaska-kontakion
 *     (oca-music, picked for Tyler);
 *   - Lord I Call stichera: inline pairs in reference/raphaela/parish-pairs.json
 *     ("12-13", rows 8130-8132 and 10847-10849);
 *   - Communion Hymn: variable-sources/translations/st-john-damascus-tyler/daily-propers.json.
 * And for every parish: the oca.org footnote digit after a closing quote
 * ("…if Thou wilt."1) swept from 18 troparia rows; drift FOOTNOTE_RE widened.
 *
 * KNOWN GAP (not asserted): in a year when the Forefathers fall on 12-11/12/14..17
 * the Tyler overrides keyed to 12-13 do not apply and Tyler hears the OCA text.
 *
 * Assertions read TEXT and POSITION, never the label.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3176);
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
    try { await get('/'); return; } catch (_) {
      await new Promise(r => setTimeout(r, 300));
    }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

const TYLER = '&translation=st-john-damascus-tyler';

async function blocks(kind, date, extra = '') {
  const r = await get(`/api/${kind}?date=${date}${extra}`);
  assert.equal(r.status, 200, `${kind} ${date} status`);
  return r.json.blocks;
}
const find = (bs, re) => bs.find(b => re.test(b.text || ''));
const lic = (bs) => bs.filter(b => b.section === 'Lord, I Have Cried' && b.type === 'hymn');

describe('Forefathers Sunday + St Herman 2026 — Tyler sings the 12-10 packet', () => {
  it('INV-1 Lord I Call: Forefathers 2-4 in the sheet\'s modern register, sticheron 1 untouched', async () => {
    const bs = lic(await blocks('service', '2026-12-12', TYLER));
    const ff = bs.filter(b => b.tone === 8);
    assert.equal(ff.length, 4, 'four Forefathers stichera, Tone 8');
    assert.match(ff[0].text, /^Today, as we celebrate the Forefathers’ memory/);
    assert.match(ff[1].text, /^Master, You delivered the holy Youths[\s\S]*Isaac your servant[\s\S]*raise with yourself[\s\S]*who worship You, Christ, King of the ages!$/);
    assert.match(ff[2].text, /we beseech you,\nO Savior, the Lover of mankind:[\s\S]*Your heavenly Kingdom!$/);
    assert.match(ff[3].text, /prefigured Your coming[\s\S]*Your divine second coming[\s\S]*save us from this fire, Christ our Master!$/);
    assert.ok(!ff.some(b => /\bThou didst (deliver|bless|crush)\b|Lover of man:/.test(b.text)));
  });

  it('INV-2 Lord I Call: St Herman x3 read "leader" and "an untamed people", as the sheet', async () => {
    const he = lic(await blocks('service', '2026-12-12', TYLER)).filter(b => /^With what wreaths shall we crown the venerable Herman/.test(b.text));
    assert.equal(he.length, 3);
    for (const b of he) assert.match(b.text, /^With what wreaths shall we crown the venerable Herman,\nleader of the Aleuts/);
    assert.ok(he.some(b => /went to an untamed people/.test(b.text)));
    assert.ok(he.some(b => /saved the native peoples/.test(b.text)));
    // The Glory keeps "send": the sheet's "Thou didst sent forth" is a typo, not a reading.
    assert.ok(find(await blocks('service', '2026-12-12', TYLER), /^Thou didst send forth Thine Apostles/));
  });

  for (const [kind, date] of [['service', '2026-12-12'], ['liturgy', '2026-12-13']]) {
    it(`INV-3 ${kind} ${date}: both troparia are the OCA engraved sheets`, async () => {
      const bs = await blocks(kind, date, TYLER);
      assert.match(find(bs, /justify the Forefathers/).text,
        /^Through faith Thou didst justify the Forefathers,\nbetrothing through them[\s\S]*So by their prayers, O Christ God, have mercy on us!$/);
      const he = find(bs, /^O blessed Father Herman of Alaska/).text;
      assert.match(he, /the light of your holy life[\s\S]*the Holy Cross\nyou planted firmly in America/);
    });
  }

  it('INV-4 Liturgy: both kontakia are the sheets; no melody cue, no footnote digit', async () => {
    const bs = await blocks('liturgy', '2026-12-13', TYLER);
    const ff = find(bs, /thrice-blessed/).text;
    assert.match(ff, /^You did not worship the graven image, O thrice-blessed ones,\nbut armed with the immaterial Essence of God/);
    assert.match(ff, /for Thou art merciful and able to do as Thou dost will\.$/);
    assert.doesNotMatch(ff, /Original Melody/);
    assert.match(find(bs, /^The eternal light of Christ our Savior/).text,
      /guided thee,\nblessed Father Herman,\non thy evangelical journey to America\nto proclaim the Gospel of peace/);
  });

  it('INV-5 Liturgy: the Forefathers Communion Hymn reads "O you righteous"', async () => {
    const bs = await blocks('liturgy', '2026-12-13', TYLER);
    const ch = bs.filter(b => b.section === 'Communion Hymn' && b.type === 'hymn');
    assert.equal(ch.length, 2);
    assert.match(ch[1].text, /^Rejoice in the Lord, O you righteous; praise befits the just\./);
  });
});

describe('Forefathers Sunday + St Herman 2026 — every other parish keeps the OCA service texts', () => {
  it('INV-6 base: traditional register, OCA wording, footnote digit gone', async () => {
    const gv = await blocks('service', '2026-12-12');
    assert.ok(find(gv, /^O Master, Thou didst deliver the holy Youths/));
    assert.ok(find(gv, /teacher of the Aleuts/));
    assert.ok(!find(gv, /leader of the Aleuts|untamed people/));
    const dl = await blocks('liturgy', '2026-12-13');
    assert.match(find(dl, /justify the Forefathers/).text, /^By faith Thou didst justify the Forefathers/);
    assert.match(find(dl, /Holy Cross/).text, /thou didst plant firmly/);
    const ff = find(dl, /thrice-blessed/).text;
    assert.match(ff, /if Thou wilt\."$/, 'ends at the quote: the oca.org footnote "1" is swept');
    const ch = dl.filter(b => b.section === 'Communion Hymn' && b.type === 'hymn');
    assert.match(ch[1].text, /O ye righteous/);
  });
});
