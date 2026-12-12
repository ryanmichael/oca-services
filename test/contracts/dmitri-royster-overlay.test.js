/**
 * Feature contract: the Archbishop Dmitri (Royster) translation layer
 *
 * `fixed-texts/translations/dmitri-royster/` carries the English translation of
 * Archbishop Dmitri (Royster), late Archbishop of Dallas and the South, as used
 * in the Diocese of the South choir books. Transcribed 2026-08-07 from the
 * St. John of Damascus (Tyler) parish choir book (docs/Fixed Divine Liturgy -
 * St John/, 15pp scanned).
 *
 * Cascade:  base → sts-sluzhebnik → oca → dmitri-royster → st-john-damascus-tyler
 *
 * Two of the texts could NOT go in the layer: `cherubic-hymn` and
 * `pre-communion.prayer-chrysostom` have active rows in `parish_variant_picks`,
 * and the parish overlay is the cascade LEAF — a pick masks anything the layer
 * says. Those live in the variant library as `royster-bortniansky` / `royster`
 * and are pinned to Tyler. INV-5 pins that they actually win.
 *
 * THE IMPORTANT ONE IS INV-3. The source scan is incomplete for both typical
 * antiphons (First skips mm. 35-80; Second has a paste-up seam skipping
 * mm. 36-71), so the layer deliberately ships NO antiphon keys. Authoring them
 * from the visible text would replace the `oca` layer's 10- and 8-verse arrays
 * with ~4 verses each and silently delete canon — which is exactly what
 * happened in c95da45 (Tyler's First Antiphon lost Ps 102:3-21 to a
 * folder-transcribed short form, caught only when the user noticed at Liturgy).
 * INV-3 fails the moment anyone adds those keys without the missing pages.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3089); // distinct: royster 3089, faithful-litany 3090, hours-precede 3091,
                   // lic-no-leading-repeat 3092, afterfeast/beatitudes 3093, vespers 3094,
                   // polyeleos 3095, sunday-kontakia 3096, confess 3097, patron 3098,
                   // smoke 3099, dev 3000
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
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) {
      console.error('[server stderr]', msg);
    }
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

const TYLER = 'st-john-damascus-tyler';
// An ordinary Sunday — no Great Feast, so the typical (Typica) antiphons render.
const ORDINARY_SUNDAY = '2026-06-21';

async function liturgyText(date, translation) {
  const { json } = await get(`/api/liturgy?date=${date}&translation=${translation}`);
  assert.ok(json && json.blocks, `no blocks for ${date} / ${translation}`);
  return json.blocks.map(b => b.text || '').join('\n');
}

describe('Feature contract: Archbishop Dmitri (Royster) translation layer', () => {

  it('INV-1: the layer supplies its own Only-Begotten Son, Creed and Beatitudes', async () => {
    const text = await liturgyText(ORDINARY_SUNDAY, TYLER);
    // Distinctive Royster readings, each differing from the `oca` layer beneath.
    assert.match(text, /Only-begotten Son and Immortal Word of God/,   'Only-Begotten Son');
    assert.match(text, /of His Kingdom there shall be no end/,          'Creed');
    assert.match(text, /I confess one baptism for the forgiveness of sins/, 'Creed (baptism clause)');
    assert.match(text, /Blessed are the clean of heart/,                'Beatitudes (clean of heart)');
    assert.match(text, /shall be called the children of God/,           'Beatitudes (children of God)');
  });

  it('INV-2: the `oca` readings the layer replaces are gone (no double-render)', async () => {
    const text = await liturgyText(ORDINARY_SUNDAY, TYLER);
    assert.doesNotMatch(text, /Whose Kingdom shall have no end/,   'oca Creed still present');
    assert.doesNotMatch(text, /I acknowledge one Baptism/,          'oca Creed baptism clause still present');
    assert.doesNotMatch(text, /Blessed are the pure in heart/,      'oca Beatitudes still present');
    assert.doesNotMatch(text, /called the sons of God/,             'oca Beatitudes still present');
  });

  it('INV-3: the layer may RE-WORD an antiphon but may never SHORTEN it', async () => {
    // This invariant used to forbid `dmitri-royster` from declaring any antiphon
    // key at all, because the only thing we could have authored from an
    // incomplete scan was a short array — which is how c95da45 deleted
    // Ps 102:3-21. The layer now DOES carry both antiphons: Royster wording for
    // the stichoi the choir book prints, and an explicit marker in every slot it
    // does not, so nothing is silently filled from the layer beneath.
    //
    // The protection that actually mattered survives as structural parity: the
    // layer may change words, never the number of verses or stichoi. A short
    // array still fails here, at authoring time, before anything renders.
    const layer = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'fixed-texts', 'translations', 'dmitri-royster', 'liturgy-fixed.json'), 'utf8'));
    const oca = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'fixed-texts', 'translations', 'oca', 'liturgy-fixed.json'), 'utf8'));

    for (const key of ['typical-antiphon-1', 'typical-antiphon-2']) {
      if (!(key in layer)) continue;              // absent is still allowed
      const mine = layer[key].verses;
      const base = oca[key].verses;
      assert.ok(Array.isArray(mine), `${key}: verses must be an array`);
      assert.equal(mine.length, base.length,
        `${key}: dmitri-royster has ${mine.length} verses vs oca's ${base.length}. ` +
        `A translation layer may re-word an antiphon but must never shorten it — ` +
        `shortening is how c95da45 deleted Ps 102:3-21. Use a practice-layer ` +
        `selection for a parish that sings fewer verses.`);
      mine.forEach((v, i) => {
        assert.equal(String(v).split('\n').length, String(base[i]).split('\n').length,
          `${key} verse ${i + 1}: stichos count differs from oca. Practice-layer ` +
          `addresses are positional, so changing the split silently re-points every ` +
          `parish selection that targets this key.`);
      });
    }

    // The canonical text must still be reachable, unshortened, via `oca`.
    const ocaRendered = await liturgyText(ORDINARY_SUNDAY, 'oca');
    for (const [label, re] of [
      ['Ps 102:2 (forget not)',        /forget not all/],
      ['Ps 102 mid-psalm (Moses)',     /He hath made His ways known unto Moses/],
      ['Ps 145 mid-psalm (prisoners)', /prisoners|fettered|bowed down|looseth/],
    ]) {
      assert.match(ocaRendered, re,
        `canonical ${label} is gone — an abridgement deleted text instead of selecting it`);
    }
  });

  it('INV-3b: a gap marker must never reach a rendered service', async () => {
    // The markers are honest placeholders for stichoi the choir book lacks. They
    // are only ever safe because Tyler's practice selection removes them. If a
    // future edit shifts the selection, this fails long before a
    // "[Not in the Royster choir book...]" line turns up mid-Liturgy.
    const MARKER = /Not in the Royster choir book/;
    const tyler = await liturgyText(ORDINARY_SUNDAY, TYLER);
    assert.doesNotMatch(tyler, MARKER,
      'a gap marker rendered in Tyler\'s service — the practice selection no longer ' +
      'covers the stichoi the Royster layer leaves unfilled');
  });

  it('INV-4: Tyler renders traditional register, matching the choir books', async () => {
    // The Royster sources are archaic throughout ("blessed art Thou", "thine own
    // immaculate Body"). Tyler's defaultPronoun was flipped yy->tt on 2026-08-07
    // so the rendered text matches what the choir actually sings; under `yy` the
    // `-eth` verbs survive conversion and produce "who cleanseth all your...".
    const text = await liturgyText(ORDINARY_SUNDAY, TYLER);
    // Litany responses — present in every Liturgy regardless of the day's propers.
    assert.match(text, /by Thy grace/,          'expected Thee/Thou register');
    assert.match(text, /To Thee, O Lord/,       'expected Thee/Thou register');
    assert.doesNotMatch(text, /by Your grace/,  'modern register leaked through');
    assert.doesNotMatch(text, /To You, O Lord/, 'modern register leaked through');
  });

  it('INV-5: the pinned Royster variants beat the parish-leaf masking rule', async () => {
    // cherubic-hymn + pre-communion have parish_variant_picks rows. The parish
    // overlay is the cascade leaf, so a stale pick would mask the layer entirely.
    const text = await liturgyText(ORDINARY_SUNDAY, TYLER);
    assert.match(text, /We, the Cherubim mystically representing/,     'Royster Cherubic');
    assert.match(text, /That the King of all we may receive/,          'Royster Cherubic pt2');
    assert.match(text, /of whom I am first/,                           'Royster pre-communion');
    assert.match(text, /thine own immaculate Body/,                    'Royster pre-communion');
    // The superseded 2026-06-19 service-folder transcriptions must not render.
    assert.doesNotMatch(text, /Let us who mystically, mystically/, 'superseded russian-doubled-1 still rendering');
    assert.doesNotMatch(text, /of whom I am chief/,                'superseded htm pre-communion still rendering');
  });

  it('INV-6: the layer changes nothing for parishes that do not extend it', async () => {
    const oca = await liturgyText(ORDINARY_SUNDAY, 'oca');
    assert.doesNotMatch(oca, /Only-begotten Son and Immortal Word/, 'Royster text leaked into oca');
    assert.doesNotMatch(oca, /Blessed are the clean of heart/,      'Royster text leaked into oca');
    assert.match(oca, /Blessed are the pure in heart/,              'oca lost its own Beatitudes');
  });

  // ── Evening Prokeimena (variable-sources/translations/dmitri-royster/prokeimena.json)
  //
  // `sources.prokeimena` was a boot singleton, so before 2026-11-29 no stack
  // could change it. These pin the BLOCK AT EACH POSITION — refrain at
  // `prok-refrain`, verse N at `prok-vN` — not a substring anywhere in the
  // service, so a text that landed in the wrong slot (or on the wrong evening)
  // fails. Falsified 2026-11-29 by moving the overlay file aside: INV-7/9 fail,
  // INV-8 still passes.

  const ROYSTER_PROK = require(path.join(ROOT, 'variable-sources', 'translations',
    'dmitri-royster', 'prokeimena.json')).weekday;
  const BASE_PROK = require(path.join(ROOT, 'variable-sources', 'prokeimena.json')).weekday;
  // Civil evening (the API date) → the weekday key whose prokeimenon is sung.
  // Friday is covered by INV-9's Vigil date: ordinary Friday evenings currently
  // render the Saturday prokeimenon (a separate, open generator defect).
  const PROK_EVENINGS = {
    '2026-11-28': 'saturdayGreatVespers',
    '2026-11-29': 'sunday',
    '2026-11-30': 'monday',
    '2026-12-01': 'tuesday',
    '2026-12-02': 'wednesday',
    '2026-12-03': 'thursday',
  };

  function prokSlots(blocks) {
    const at = id => blocks.find(b => b.section === 'Evening Prokeimenon' && b.id === id)?.text;
    const verses = [];
    for (let i = 0; at(`prok-v${i}`) !== undefined; i++) verses.push(at(`prok-v${i}`));
    return { refrain: at('prok-refrain'), verses };
  }
  const expected = p => ({ refrain: p.refrain, verses: p.verses.map(v => v.text) });

  async function vespersProk(date, translation) {
    const q = translation ? `&translation=${translation}` : '';
    const { status, json } = await get(`/api/service?date=${date}${q}`);
    assert.equal(status, 200, `/api/service ${date} ${translation || '(none)'}`);
    return prokSlots(json.blocks);
  }

  it('INV-7: Royster and Tyler sing the Royster prokeimenon of each evening', async () => {
    for (const stack of ['dmitri-royster', TYLER]) {
      for (const [date, key] of Object.entries(PROK_EVENINGS)) {
        assert.deepEqual(await vespersProk(date, stack), expected(ROYSTER_PROK[key]),
          `${stack} ${date} (${key})`);
      }
    }
  });

  it('INV-8: the prokeimena are unchanged for stacks that do not extend the layer', async () => {
    for (const [date, key] of Object.entries(PROK_EVENINGS)) {
      // Precondition — otherwise "unchanged" cannot be told from "overlaid".
      // Whole prokeimenon, not the refrain: Tuesday's refrain is identical in
      // both translations and only its verse differs.
      assert.notDeepEqual(expected(ROYSTER_PROK[key]), expected(BASE_PROK[key]),
        `precondition: Royster ${key} must differ from base`);
      for (const stack of [null, 'oca']) {
        assert.deepEqual(await vespersProk(date, stack), expected(BASE_PROK[key]),
          `${stack || '(no translation)'} ${date} (${key})`);
      }
    }
  });

  it('INV-9: the service page and the Vigil route carry the layer too', async () => {
    // All three Vespers read sites build their own request sources; a route
    // that forgets resolveProkeimena silently serves the base text.
    const page = await get(`/service?date=2026-11-28&translation=${TYLER}`);
    assert.equal(page.status, 200);
    assert.ok(page.body.includes(ROYSTER_PROK.saturdayGreatVespers.refrain),
      '/service lost the Royster Saturday refrain');
    assert.ok(!page.body.includes(BASE_PROK.saturdayGreatVespers.refrain),
      '/service still renders the base Saturday refrain');

    // 2026-11-20 (Friday evening) is a Vigil for the Entry of the Theotokos.
    // Bare `dmitri-royster`, not Tyler: Tyler's greatVespersAloneOn rubric
    // serves that evening as Great Vespers alone, so /api/vigil rightly 404s.
    const { status, body } = await get('/api/vigil?date=2026-11-20&translation=dmitri-royster');
    assert.equal(status, 200, '/api/vigil 2026-11-20');
    assert.ok(body.includes(JSON.stringify(ROYSTER_PROK.friday.refrain)),
      '/api/vigil lost the Royster Friday refrain');
    assert.ok(!body.includes(JSON.stringify(BASE_PROK.friday.refrain)),
      '/api/vigil still renders the base Friday refrain');
  });
});
