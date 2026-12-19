'use strict';

/**
 * Contract: the Psalter goes through the translation overlay cascade (GL-073).
 *
 * `oca-psalter.js` used to read `fixed-texts/psalter.json` directly, so no
 * translation could change a psalm. A translation overlay now replaces psalms
 * BY NUMBER (`<overlay>/psalter-fixed.json`, or the in-memory equivalent) and
 * every service that reads the Psalter follows `?translation=`.
 *
 *   P1  every Psalter-reading service renders the overlay's psalm, in the SAME
 *       block, at the SAME position, with no block added or lost; the blocks
 *       that change are exactly the blocks that carry the overlay's text.
 *   P2  named positions: Psalm 50 at Matins / Panikhida / Bridegroom / Passion
 *       Gospels / Lamentations, Psalm 90 at Panikhida, the read kathisma at
 *       Daily Vespers and Presanctified, Psalm 118 verse-by-verse at
 *       Lamentations, the Royal Hours' psalms.
 *   P3  with no translation (and with a translation whose chain has no
 *       psalter data) the text is the base Psalter, byte for byte.
 *   P4  a child overlay inherits its parent's psalms (extends chain), and the
 *       request scope does not leak between interleaved requests.
 *   P5  a malformed overlay psalm is not applied (base psalm renders).
 *
 * Synthetic text only: no licensed Psalter text may enter the repo
 * (projects/antiochian-liturgy/CLAUDE.md). Markers are `SYNTH-PS<n>-V<i>`.
 *
 * In-process through the router (no server spawned), as route-pronoun does.
 * Run: npm run test:contracts
 */

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const lib = require(path.join(ROOT, 'server-lib'));
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib/overlays/in-memory'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib/overlays/cascade'));
const { getPsalter, psalmBody } = require(path.join(ROOT, 'oca-psalter'));

const SYNTH  = 'gl073-psalter-synth';
const CHILD  = 'gl073-psalter-child';
const BADPS  = 'gl073-psalter-malformed';
const BASE   = getPsalter(null);

// Every psalm replaced: title lines kept as they are (a superscription is not
// psalm text, and psalmBody() strips by the title's length), body verses
// replaced one for one so verse numbering is unchanged.
function synthPsalter() {
  const out = {};
  for (const [n, p] of Object.entries(BASE)) {
    const titleLines = p.verses.length - psalmBody(p).length;
    out[n] = { number: p.number, title: p.title,
      verses: p.verses.map((v, i) => (i < titleLines ? v : `SYNTH-PS${n}-V${i - titleLines}`)) };
  }
  return out;
}
const synthBody = n => psalmBody(synthPsalter()[n]);

function register() {
  registerInMemoryOverlay(SYNTH, { manifest: { name: 'GL-073 synthetic Psalter', kind: 'tradition', extends: [] },
    data: { psalter: synthPsalter() } });
  registerInMemoryOverlay(CHILD, { manifest: { name: 'GL-073 child', kind: 'parish', extends: [SYNTH] }, data: {} });
  registerInMemoryOverlay(BADPS, { manifest: { name: 'GL-073 malformed', kind: 'tradition', extends: [] },
    data: { psalter: { 50: { number: 50, title: null, verses: [1, 2, 3] } } } });
  for (const id of [SYNTH, CHILD, BADPS]) invalidateOverlayCascade(id);
}

// One date per Psalter-reading service (2027: movable dates in the next year).
const SERVICES = [
  { url: '/api/matins?date=2027-01-10',            psalms: [3, 37, 62, 87, 102, 142, 50] },  // Six Psalms, Ps 50
  { url: '/api/service?date=2027-01-12',           psalms: [119, 133] },                    // Daily Vespers, read Kathisma 18
  { url: '/api/presanctified?date=2027-03-17',     psalms: [119, 133] },                    // Kathisma 18
  { url: '/api/panikhida',                         psalms: [90, 50] },
  { url: '/api/royal-hours?date=2026-12-24',       psalms: [5, 44, 45, 50, 90] },
  { url: '/api/bridegroom-matins?date=2027-04-26', psalms: [3, 50, 148] },
  { url: '/api/passion-gospels?date=2027-04-29',   psalms: [3, 50] },
  { url: '/api/lamentations?date=2027-04-30',      psalms: [118, 50] },
];

let ctx;
function get(url) {
  return new Promise((resolve, reject) => {
    let status = 0;
    const headers = {};
    const res = {
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      getHeader(k) { return headers[k.toLowerCase()]; },
      writeHead(s, h) { status = s; Object.assign(headers, h || {}); },
      write() {}, on() {}, once() {},
      end(body) { resolve({ status, body: String(body ?? '') }); },
    };
    try { lib.dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
  });
}
async function blocksOf(url) {
  const r = await get(url);
  assert.equal(r.status, 200, `${url}: ${r.body.slice(0, 200)}`);
  const j = JSON.parse(r.body);
  assert.ok(Array.isArray(j.blocks) && j.blocks.length, `${url}: no blocks`);
  return j.blocks;
}
const withT = (url, t) => `${url}${url.includes('?') ? '&' : '?'}translation=${t}`;
const SYNTH_RE = /SYNTH-PS(\d+)-V\d+/g;   // match() only; .test() uses HAS_SYNTH
const HAS_SYNTH = /SYNTH-PS\d+-V\d+/;

describe('Psalter through the overlay cascade (GL-073)', () => {
  before(() => {
    ctx = lib.boot();
    register();   // boot() may reset in-memory overlays: register after it
  });

  for (const svc of SERVICES) {
    it(`P1 ${svc.url}: overlay psalms replace base psalms in place, nothing else moves`, async () => {
      const base = await blocksOf(svc.url);
      const over = await blocksOf(withT(svc.url, SYNTH));
      assert.deepEqual(over.map(b => b.id), base.map(b => b.id), 'block ids and order unchanged');
      const seen = new Set();
      for (let i = 0; i < base.length; i++) {
        const changed = base[i].text !== over[i].text;
        const synth = (over[i].text || '').match(SYNTH_RE) || [];
        synth.forEach(m => seen.add(Number(m.replace(/^SYNTH-PS(\d+).*/, '$1'))));
        assert.equal(changed, synth.length > 0,
          `${over[i].id}: ${changed ? 'changed without overlay text' : 'carries overlay text but did not change'}`);
        if (synth.length) assert.equal(base[i].section, over[i].section, `${over[i].id}: same section`);
      }
      for (const n of svc.psalms) assert.ok(seen.has(n), `Psalm ${n} from the overlay reaches ${svc.url}`);
    });
  }

  it('P2 named positions carry the whole overlay psalm', async () => {
    const pk = await blocksOf(withT('/api/panikhida', SYNTH));
    assert.equal(pk.find(b => b.id === 'pk-ps50').text, synthBody(50).join('\n'));
    assert.equal(pk.find(b => b.id === 'pk-ps90').text, synthBody(90).join('\n'));

    const mat = await blocksOf(withT('/api/matins?date=2027-01-10', SYNTH));
    assert.equal(mat.find(b => b.id === 'ps50').text, synthBody(50).join('\n'));

    const vesp = await blocksOf(withT('/api/service?date=2027-01-12', SYNTH));
    const k = vesp.findIndex(b => b.id === 'k18-ps119');
    assert.ok(k >= 0, 'Kathisma 18 begins with Psalm 119');
    assert.equal(vesp[k].text, synthBody(119).join('\n\n'));
    assert.equal(vesp[k - 1].id, 'k18-rubric', 'the psalm sits right under the kathisma heading');

    // Lamentations: Ps 118 verse by verse, the overlay's verse N against base verse N.
    const lamBase = await blocksOf('/api/lamentations?date=2027-04-30');
    const lam     = await blocksOf(withT('/api/lamentations?date=2027-04-30', SYNTH));
    const s1      = lam.find(b => b.id === 's1-ps-0');
    assert.equal(s1.text, 'SYNTH-PS118-V0');
    assert.equal(s1.provenance, 'Psalter overlay', 'an overlay verse is not labelled OCA Psalter');
    assert.equal(lamBase.find(b => b.id === 's1-ps-0').provenance, 'OCA Psalter');
    assert.equal(lam.find(b => b.id === 's1-ps-49').text, 'SYNTH-PS118-V48', 'index 49 maps to verse 48');
  });

  it('P3 no translation, and a chain without psalter data, render the base Psalter', async () => {
    for (const url of ['/api/panikhida', withT('/api/panikhida', 'antiochian'), withT('/api/panikhida', 'oca')]) {
      const pk = await blocksOf(url);
      assert.equal(pk.find(b => b.id === 'pk-ps50').text, psalmBody(BASE[50]).join('\n'), url);
      assert.ok(!pk.some(b => HAS_SYNTH.test(b.text || '')), `${url}: no overlay text`);
    }
    assert.equal(getPsalter(), BASE, 'outside a request the base object itself');
    assert.equal(getPsalter('antiochian'), BASE, 'no psalter layer in the chain: the base object itself');
  });

  it('P4 a child overlay inherits; interleaved requests do not leak', async () => {
    const child = await blocksOf(withT('/api/panikhida', CHILD));
    assert.equal(child.find(b => b.id === 'pk-ps50').text, synthBody(50).join('\n'));

    const urls = [];
    for (let i = 0; i < 6; i++) urls.push(i % 2 ? withT('/api/panikhida', SYNTH) : '/api/panikhida');
    const all = await Promise.all(urls.map(blocksOf));
    all.forEach((blocks, i) => {
      const t = blocks.find(b => b.id === 'pk-ps50').text;
      assert.equal(t, i % 2 ? synthBody(50).join('\n') : psalmBody(BASE[50]).join('\n'), `request ${i}`);
    });
  });

  it('P4 the request scope survives awaits and does not cross between requests', async () => {
    const { runWithTranslation, currentTranslation } = require(path.join(ROOT, 'server-lib/overlays/request-translation'));
    const tick = () => new Promise(r => setTimeout(r, 1));
    const probe = t => runWithTranslation(t, async () => {
      const seen = [currentTranslation()];
      await tick(); seen.push(currentTranslation());
      await tick(); seen.push(getPsalter()[50].verses.at(-1));
      return seen;
    });
    const [a, b, c] = await Promise.all([probe(SYNTH), probe(null), probe(CHILD)]);
    const synthLast = synthPsalter()[50].verses.at(-1), baseLast = BASE[50].verses.at(-1);
    assert.deepEqual(a, [SYNTH, SYNTH, synthLast]);
    assert.deepEqual(b, [null, null, baseLast]);
    assert.deepEqual(c, [CHILD, CHILD, synthLast]);
    assert.equal(currentTranslation(), null, 'nothing set outside a scope');
  });

  it('P5 a malformed overlay psalm is skipped, not rendered', async () => {
    const pk = await blocksOf(withT('/api/panikhida', BADPS));
    assert.equal(pk.find(b => b.id === 'pk-ps50').text, psalmBody(BASE[50]).join('\n'));
  });

  // Leave no synthetic overlay behind for later files in the same process.
  it('cleanup', () => { for (const id of [SYNTH, CHILD, BADPS]) { clearInMemoryOverlay(id); invalidateOverlayCascade(id); } });
});
