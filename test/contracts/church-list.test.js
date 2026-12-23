'use strict';

/**
 * Feature contract: the church list (who a visitor can pray with).
 * Spec: features/church-list.md
 *
 * Until 2026-12-13 the app listed 11 translation choices, and 8 of them did not
 * change the words. These assert what each choice RENDERS, not what it is
 * called: a church is offered only if its Liturgy reads differently from the
 * base and from every other church we offer.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3167); // distinct: see sibling contract tests for the port ledger
const BASE = `http://localhost:${PORT}`;
const TYLER = 'st-john-damascus-tyler';

// A Sunday: Holy Myrrh-bearers differs from OCA only through the Sunday
// Octoechos, which a weekday would never show.
const SUNDAY = '2026-12-20';

// The Antiochian private store (projects/antiochian-liturgy, GL-057): a
// synthetic file in a temp JURISDICTION_PROPERS_DIR, with JURISDICTION_PUBLIC
// unset, so it must NOT be served, the old ?preview=demo link included.
// A git-ignored local-sources/ file outranks the store (the main checkout
// holds 2026-12-13's), so the probe takes a Sunday that has none.
const DEMO_DATE = ['2026-12-27', '2027-01-03', '2027-01-10', '2027-01-17'].find(d =>
  !fs.existsSync(path.join(ROOT, 'local-sources', 'antiochian', 'liturgy', `${d}.json`)));
const DEMO_SENTINEL = 'church-list contract: Antiochian store troparion';
const STORE_DIR = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'church-list-propers-'));
fs.mkdirSync(path.join(STORE_DIR, 'antiochian', 'liturgy'), { recursive: true });
fs.writeFileSync(path.join(STORE_DIR, 'antiochian', 'liturgy', `${DEMO_DATE}.json`), JSON.stringify({
  _source: 'synthetic', jurisdiction: 'antiochian',
  sections: { Troparia: [{ id: 'cl-demo-trop', type: 'hymn', speaker: 'choir', text: DEMO_SENTINEL }] },
}));

/** Each key ROCOR's Jordanville texts change → the words its `gap` must use.
 *  A key missing here fails INV-19c: write the new text into the gap first. */
const ROCOR_GAP_PHRASES = {
  'liturgy:typical-antiphon-1.verses':          'antiphons',
  'liturgy:typical-antiphon-2.verses':          'antiphons',
  'liturgy:beatitudes.verses':                  'Beatitudes',
  'liturgy:creed':                              'Creed',
  'liturgy:lords-prayer.text':                  "Lord's Prayer",
  'liturgy:pre-communion.prayer-chrysostom':    'prayer before Communion',
  'vespers:kathisma.blessedIsTheMan.verses':    '"Blessed is the man"',
  'vespers:kathisma.blessedIsTheMan.gloryOnly': '"Blessed is the man"',
  'vespers:kathisma.blessedIsTheMan.nowOnly':   '"Blessed is the man"',
};

let serverProcess;
let api;  // GET /api/translations, fetched once

async function getJson(p) {
  const r = await fetch(BASE + p);
  assert.equal(r.status, 200, `${p} → ${r.status}`);
  return r.json();
}

/** The words of a rendered Liturgy, in order. */
async function liturgyText(translation, date = SUNDAY, extra = '') {
  const q = translation ? `&translation=${encodeURIComponent(translation)}` : '';
  const d = await getJson(`/api/liturgy?date=${date}${q}${extra}`);
  assert.ok(Array.isArray(d.blocks) && d.blocks.length > 50, `liturgy ${translation || 'base'} rendered no blocks`);
  return d.blocks.map(b => b.text || '').join('\n');
}

async function waitForServer(maxMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { if ((await fetch(`${BASE}/api/translations`)).ok) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`server did not start on :${PORT}`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(PORT), LOG_LEVEL: 'silent',
      JURISDICTION_PROPERS_DIR: STORE_DIR, JURISDICTION_PUBLIC: '',
    },
    stdio: 'pipe',
  });
  serverProcess.stdout.resume();
  serverProcess.stderr.resume();
  await waitForServer();
  api = await getJson('/api/translations');
});

after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE_DIR, { recursive: true, force: true });
});

const offered = () => api.churches.filter(c => c.readiness === 'ready' || c.readiness === 'partial');

/** Every choice a visitor can make without a parish: a church, or, for a
 *  church with variants, each of its variants (the church itself is its
 *  first variant, so it is not counted twice). */
const choices = () => offered().flatMap(c => Array.isArray(c.variants) && c.variants.length
  ? c.variants.map(v => ({ id: `${c.id}/${v.id}`, translationId: v.translationId }))
  : [{ id: c.id, translationId: c.translationId }]);

describe('Church list', () => {

  it('INV-19a: every choice (church or variant) renders a Liturgy unlike the base and unlike every other choice', async () => {
    // FALSIFIED BY: adding `hapgood` as a ready church (renders the base), or
    // pointing the Myrrh-bearers variant at `oca` (same text as OCA).
    assert.ok(offered().length >= 1, 'no church is offered');
    const seen = new Map([['the base (no translation)', await liturgyText(null)]]);
    for (const c of choices()) {
      const text = await liturgyText(c.translationId);
      for (const [other, otherText] of seen) {
        assert.notEqual(text, otherText,
          `${c.id} (translation ${c.translationId}) renders the same ${SUNDAY} Liturgy as ${other}: ` +
          `it changes no words, so it must not be offered`);
      }
      seen.set(`${c.id} (translation ${c.translationId})`, text);
    }
  });

  it('INV-19b: every listed non-parish translation is a church, and every church translation is listed', () => {
    // FALSIFIED BY: re-listing `hapgood` (removing its `"listed": false`).
    const churchTranslations = new Set(choices().map(c => c.translationId));
    const listedNonParish = api.translations.filter(t => t.listed !== false && t.kind !== 'parish');
    for (const t of listedNonParish) {
      assert.ok(churchTranslations.has(t.id),
        `translation '${t.id}' is listed but no church offers it: add it to server-lib/overlays/churches.js ` +
        `if its texts differ, otherwise set "listed": false in its manifest`);
    }
    const listed = new Set(listedNonParish.map(t => t.id));
    for (const id of churchTranslations) {
      assert.ok(listed.has(id), `a church offers translation '${id}', which is not a listed translation`);
    }
  });

  it('INV-19c: ROCOR\'s gap names every text Jordanville changes', async () => {
    // FALSIFIED BY: deleting "the Creed" from ROCOR's gap in churches.js.
    const rocor = api.churches.find(c => c.id === 'rocor');
    assert.ok(rocor, 'no rocor church');
    if (rocor.readiness !== 'partial') return; // a ready ROCOR has no gap to keep honest
    const keys = [];
    for (const service of ['liturgy', 'vespers', 'matins']) {
      const d = await getJson(`/api/translations/${rocor.translationId}/diff?service=${service}`);
      for (const x of d.diffs) keys.push(`${service}:${x.path}`);
    }
    assert.ok(keys.length > 0, 'ROCOR changes no text: it is not even partly ready');
    for (const k of keys) {
      const phrase = ROCOR_GAP_PHRASES[k];
      assert.ok(phrase, `Jordanville now changes ${k}: say so in ROCOR's gap, then map it in ROCOR_GAP_PHRASES`);
      assert.ok(rocor.gap.includes(phrase), `ROCOR's gap does not mention ${phrase} (${k})`);
    }
  });

  it('INV-19d: the list has the contract\'s shape and reader-facing copy', () => {
    const { resolveStyle } = require('../../server-lib/overlays/style');
    const ids = api.churches.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length, 'church ids repeat');
    for (const c of api.churches) {
      assert.ok(['ready', 'partial', 'coming'].includes(c.readiness), `${c.id}: readiness ${c.readiness}`);
      assert.equal(typeof c.name, 'string');
      assert.ok(c.name.length > 0, `${c.id}: no name`);
      assert.equal(typeof c.blurb, 'string', `${c.id}: no blurb`);
      for (const field of ['name', 'blurb', 'gap']) {
        assert.doesNotMatch(c[field] || '', /\b(overlay|stack|layer)s?\b/i, `${c.id}.${field} uses build words`);
      }
      if (c.readiness === 'coming') {
        assert.equal(c.translationId, null, `${c.id}: a Coming church has no translation`);
        assert.equal(c.style, null, `${c.id}: a Coming church has no calendar`);
        assert.equal(c.gap, undefined, `${c.id}: a Coming church has no gap`);
        continue;
      }
      assert.ok(api.translations.some(t => t.id === c.translationId), `${c.id}: unknown translation ${c.translationId}`);
      assert.equal(c.style, resolveStyle({}, c.translationId), `${c.id}: style is not its translation's calendar`);
      // The sheet's tag names the calendar from `style`; a blurb that names it
      // too says it twice. FALSIFIED BY: appending "New Calendar." to the OCA's text.
      assert.doesNotMatch(c.blurb, /\b(New|Old) Calendar\b/i, `${c.id}: blurb repeats the calendar the tag shows`);
      if (c.readiness === 'partial') assert.ok(c.gap && c.gap.length > 0, `${c.id}: partly ready without a gap`);
      else assert.equal(c.gap, undefined, `${c.id}: a ready church carries a gap`);
      if (c.variants !== undefined) {
        // FALSIFIED BY: listing Myrrh-bearers first (the church's own
        // translationId would no longer be its first variant's).
        assert.ok(Array.isArray(c.variants) && c.variants.length >= 2, `${c.id}: variants needs at least two`);
        assert.equal(typeof c.variantsLabel, 'string', `${c.id}: variants without a label`);
        assert.equal(c.variants[0].translationId, c.translationId, `${c.id}: its first variant is not its own texts`);
        const vids = c.variants.map(v => v.id);
        assert.equal(new Set(vids).size, vids.length, `${c.id}: variant ids repeat`);
        for (const v of c.variants) {
          for (const field of ['name', 'blurb']) {
            assert.ok(typeof v[field] === 'string' && v[field].length > 0, `${c.id}/${v.id}: no ${field}`);
            assert.doesNotMatch(v[field], /\b(overlay|stack|layer)s?\b/i, `${c.id}/${v.id}.${field} uses build words`);
          }
          assert.ok(api.translations.some(t => t.id === v.translationId), `${c.id}/${v.id}: unknown translation ${v.translationId}`);
          assert.equal(v.style, resolveStyle({}, v.translationId), `${c.id}/${v.id}: style is not its translation's calendar`);
        }
      }
    }
  });

  it('INV-19e: antiochian is hidden, and its store is closed while JURISDICTION_PUBLIC does not list it', async () => {
    // FALSIFIED BY: moving fixed-texts/translations/antiochian/ away (the id
    // stops resolving); letting any ?preview= through the store's gate
    // (GL-057: the old demo link must open nothing).
    const t = api.translations.find(x => x.id === 'antiochian');
    assert.ok(t, 'the antiochian translation id no longer resolves');
    assert.equal(t.listed, false, 'antiochian is still offered as a translation');
    for (const extra of ['', '&preview=demo']) {
      const d = await getJson(`/api/liturgy?date=${DEMO_DATE}&translation=antiochian${extra}`);
      assert.ok(!d.blocks.some(b => (b.text || '').includes(DEMO_SENTINEL)),
        `the store's propers show to an unlisted jurisdiction (${extra || 'no preview'})`);
      // `corpus` (GL-131) says why the corpus does not serve either.
      const { corpus, ...why } = d.jurisdictionPropers;
      assert.deepEqual(why, { jurisdiction: 'antiochian', status: 'not-public', applied: false },
        'the response does not say why the Antiochian propers were not applied');
      assert.equal(corpus?.gate?.pass, false, 'an unlisted jurisdiction is never served from the corpus');
    }
  });

  it('INV-24: a parish entry carries its effective register and calendar (Tyler: tt, new)', () => {
    // FALSIFIED BY: reading `style` off the parish's own manifest (Tyler has
    // none: its calendar comes from `oca`).
    const tyler = api.translations.find(t => t.id === TYLER);
    assert.ok(tyler, 'Tyler is not served');
    assert.equal(tyler.kind, 'parish');
    assert.equal(tyler.defaultPronoun, 'tt');
    assert.equal(tyler.style, 'new');
    for (const t of api.translations.filter(x => x.kind !== 'parish')) {
      assert.equal(t.defaultPronoun, undefined, `${t.id}: defaultPronoun on a non-parish entry`);
    }
  });

  it('INV-24: a fixture parish at yy over rocor reads yy and old: nothing is hard-coded', () => {
    // FALSIFIED BY: hard-coding defaultPronoun 'tt' in api-translations.js.
    const { registerInMemoryOverlay, clearInMemoryOverlay } = require('../../server-lib/overlays/in-memory');
    const { getOverlayRubrics } = require('../../server-lib/overlays/rubrics');
    const { getTranslationManifests } = require('../../server-lib/overlays/manifest');
    const handle = require('../../server-lib/routes/api-translations');
    const id = 'test-fixture-parish-yy';
    registerInMemoryOverlay(id, {
      manifest: { name: 'Fixture Parish', kind: 'parish', jurisdiction: 'rocor', extends: ['rocor'],
        rubrics: { defaultPronoun: 'yy' } },
      data: {},
    });
    try {
      let body = '';
      const res = { setHeader() {}, writeHead() {}, end(s) { body = s; } };
      handle({ url: '/api/translations' }, res, { getOverlayRubrics, getTranslationManifests });
      const fixture = JSON.parse(body).translations.find(t => t.id === id);
      assert.ok(fixture, 'the fixture parish is not listed');
      assert.equal(fixture.defaultPronoun, 'yy', 'the parish register is not read from its rubrics');
      assert.equal(fixture.style, 'old', 'the parish calendar is not read from its extends chain');
    } finally {
      clearInMemoryOverlay(id);
    }
  });
});
