/**
 * Feature contract: Holy Transfiguration Monastery's texts on the OCA side
 * carry the grant's rights footnote (GL-123). Spec:
 * features/attribution-notice.md ("Texts the grant covers on the OCA side").
 *
 * GL-054 found five HTM translations committed and served on the OCA side
 * (projects/antiochian-liturgy/research/repo-licence-audit.md). The 12-19
 * grant (the Archdiocese AND HTM) covers them, with its footnote. Until
 * GL-123 those renders printed none.
 *
 *   PROV-1  Every HTM-labelled source in the repo (a source/label field of a
 *           variable-source or fixed-text JSON file, a translation overlay's
 *           directory, a `source:`/`_source:` literal in the server code, a
 *           source column of storage/oca.db) is either credited by the
 *           detector (GRANTED_SOURCES in server-lib/overlays/attribution.js)
 *           or listed below as PENDING with its ticket. The scan is this
 *           file's own; it does not read the detector's list to find sources.
 *           FALSIFIED BY: dropping any one entry from GRANTED_SOURCES.
 *   PROV-2  No stale entries: every GRANTED and PENDING entry still names a
 *           source the scan finds.
 *   HTM-1   A Sunday singing the Octoechos HTM Beatitudes, base and Tyler,
 *           carries ONE notice, the grant's wording; the blocks credited are
 *           exactly the Beatitude troparia from those nodes (position, not
 *           label). The copies in variable-sources/calendar/*.json too. A
 *           render with no HTM text carries none (the probe can fail).
 *   HTM-2   All Saints Sunday (2026 and 2027): the Synaxis troparion and
 *           kontakion (MENAION_HYMN_OVERRIDES, HTM-Boston) are credited, with
 *           the Sunday's Octoechos Beatitudes, and nothing else.
 *   HTM-3   A parish that picks the HTM variants (pre-Communion prayer,
 *           "Blessed is the Man") is credited for exactly those blocks; a
 *           parish that picks Jordanville's "Blessed is the Man" (the SAME
 *           words) is not: the detector reads the label, never the text.
 *           Tyler (which picks htm-boston) prints the footnote at Vespers.
 *   HTM-4   ?translation=htm-boston (the overlay) is credited.
 *   HTM-5   A render carrying both the Antiochian Guide's text and an HTM
 *           text prints ONE footnote (one notice; both sources listed).
 *   HTM-6   The format=html sheet prints the footnote once.
 *
 * Synthetic propers only (written to a temp dir); the HTM texts are the
 * repo's own.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gl123-'));
const STORE = path.join(TMP, 'store');
process.env.JURISDICTION_PROPERS_DIR = STORE;
process.env.JURISDICTION_PUBLIC = 'antiochian';

const { NOTICES, GRANTED_SOURCES } = require(path.join(ROOT, 'server-lib', 'overlays', 'attribution'));
const NOTICE = NOTICES.antiochian.notice;
const HTM = 'Holy Transfiguration Monastery';

// ── PROV: the scan ─────────────────────────────────────────────────────────
// "HTM" as a word, or the monastery's name. Not a `.htm` file extension (a
// URL in a citation), not the feast of the Transfiguration.
const HTM_RE = /(?<![.\w])htm(?!\w)|holy\s+transfiguration\s+monastery/i;
// Fields that NAME a source, as opposed to describing it in prose (`_note`).
const LABEL_KEYS = new Set(['source', '_source', 'sources', 'source_citation', 'label', 'name', 'id',
  'overlay', 'translation', 'translation_family', 'credit']);

/** Sources the scan finds that GL-123 does not credit, each with its ticket.
 *  Matched by file and dotted path prefix. */
const PENDING = [
  { file: 'fixed-texts/liturgy-fixed.json', path: 'beatitudes', ticket: 'GL-138',
    why: 'base Beatitudes verses (Matthew 5:3-12), labelled HTM-Boston since 67d7a08; not in GL-054\'s five; '
       + 'credited, every base Liturgy would print the footnote' },
  { file: 'fixed-texts/typika-fixed.json', path: 'beatitudeRefrains', ticket: 'GL-138',
    why: '"HTM / Jordanville Reader\'s Service booklet pattern": short refrains; the label may name the structure' },
  { file: 'fixed-texts/variant-library/lic-psalm-140.json', variant: 'septuagint', ticket: 'GL-138',
    why: '"Septuagint psalter in the HTM/Jordanville tradition; exact edition not verified"' },
  { file: 'fixed-texts/variant-library/lic-psalm-141.json', variant: 'septuagint', ticket: 'GL-138',
    why: 'as lic-psalm-140' },
];

function scanRepo() {
  const found = [];   // { file, path: [..], key, value } | { dir } | { db }
  const walkJson = (o, p, file) => {
    if (Array.isArray(o)) { o.forEach((x, i) => walkJson(x, [...p, i], file)); return; }
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') {
        if (LABEL_KEYS.has(k) && HTM_RE.test(v)) found.push({ file, path: p, key: k, value: v });
      } else walkJson(v, [...p, k], file);
    }
  };
  const walkDir = (rel) => {
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) {
        if (HTM_RE.test(e.name)) found.push({ dir: r });
        walkDir(r);
      } else if (e.name.endsWith('.json')) {
        walkJson(JSON.parse(fs.readFileSync(path.join(ROOT, r), 'utf8')), [], r);
      }
    }
  };
  walkDir('variable-sources');
  walkDir('fixed-texts');

  // A source label written into the server code: `source: '…'` / `_source: '…'`.
  const LIT = /\b_?source\s*:\s*(['"`])([^'"`\n]*)\1/g;
  const walkJs = (rel) => {
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (rel) walkJs(r); continue; }
      if (!e.name.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(ROOT, r), 'utf8');
      for (const m of src.matchAll(LIT)) {
        if (HTM_RE.test(m[2])) found.push({ file: r, path: [], key: 'source', value: m[2] });
      }
    }
  };
  walkJs('server-lib');
  walkJs('assemblers');
  walkJs('');   // root *.js only

  // The DB's source vocabulary.
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
  try {
    for (const [table, col] of [['stichera', 'source'], ['troparia', 'source'],
      ['general_menaion', 'source'], ['corrections_log', 'source_citation'], ['corrections_log', 'source_artifact']]) {
      let rows = [];
      try { rows = db.prepare(`SELECT DISTINCT ${col} AS v FROM ${table}`).all(); } catch (_) { continue; }
      for (const { v } of rows) if (typeof v === 'string' && HTM_RE.test(v)) found.push({ db: `${table}.${col}`, value: v });
    }
  } finally { db.close(); }
  return found;
}

const variantIdAt = (f) => {
  if (!f.file || !/^fixed-texts\/variant-library\//.test(f.file) || f.path[0] !== 'variants') return null;
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, f.file), 'utf8'));
  return lib.variants[f.path[1]]?.id ?? null;
};

/** Does registry entry `g` (GRANTED_SOURCES) cover finding `f`? */
function grantedCovers(g, f) {
  if (g.kind === 'label') return !!f.file && (f.key === 'source' || f.key === '_source') && f.value === g.label;
  if (g.kind === 'variant') return f.file === `fixed-texts/variant-library/${g.key}.json` && variantIdAt(f) === g.id;
  if (g.kind === 'overlay') {
    const dirs = [`fixed-texts/translations/${g.id}`, `variable-sources/translations/${g.id}`];
    return dirs.some(d => f.dir === d || (f.file && f.file.startsWith(`${d}/`)));
  }
  return false;
}
function pendingCovers(p, f) {
  if (f.file !== p.file) return false;
  if (p.variant) return variantIdAt(f) === p.variant;
  return f.path.join('.') === p.path || f.path.join('.').startsWith(`${p.path}.`);
}
const show = (f) => f.dir ? `dir ${f.dir}` : f.db ? `db ${f.db} = ${f.value}`
  : `${f.file} ${[...f.path, f.key].join('.')} = ${JSON.stringify(f.value).slice(0, 80)}`;

describe('every HTM-labelled source is registered (GL-123)', () => {
  const found = scanRepo();

  it('PROV-1: the scan finds each source, and each is credited or pending with a ticket', () => {
    assert.ok(found.length >= 10, `the scan finds the known HTM sources (probe can fail): ${found.length}`);
    const unregistered = found.filter(f =>
      !GRANTED_SOURCES.some(g => grantedCovers(g, f)) && !PENDING.some(p => pendingCovers(p, f)));
    assert.deepEqual(unregistered.map(show), [],
      'an HTM-labelled source neither credited (GRANTED_SOURCES, server-lib/overlays/attribution.js) '
      + 'nor PENDING here with a ticket');
  });

  it('PROV-2: no stale entries', () => {
    for (const g of GRANTED_SOURCES) {
      assert.ok(found.some(f => grantedCovers(g, f)), `GRANTED ${JSON.stringify(g)} names no source the scan finds`);
      assert.equal(g.grant, 'antiochian', 'credited under the grant\'s notice');
      assert.ok(NOTICES[g.grant], 'the grant has a notice');
    }
    for (const p of PENDING) {
      assert.ok(found.some(f => pendingCovers(p, f)), `PENDING ${p.file} names no source the scan finds`);
      assert.match(p.ticket, /^GL-\d+$/);
    }
  });
});

// ── HTM-1..6: renders ──────────────────────────────────────────────────────
const SUNDAY_OCT = '2026-11-01';   // Octoechos Tone 5 Sunday Beatitudes (HTM)
const SUNDAY_CAL = '2026-03-15';   // the same set, copied into calendar/2026-03-15.json
const WEEKDAY = '2026-11-04';      // a Wednesday Liturgy: no HTM text
const SATURDAY = '2026-11-07';     // Saturday Great Vespers: Kathisma I
const ALL_SAINTS = ['2026-06-07', '2027-06-27'];
const TYLER = 'st-john-damascus-tyler';

const P_HTM = 'test-gl123-htm-parish';
const P_JORDANVILLE = 'test-gl123-jordanville-parish';
const TRAD = 'test-gl123-antiochian';
const GUIDE = 'SYNTHETIC Guide date file GL-123';

after(() => fs.rmSync(TMP, { recursive: true, force: true }));

describe('HTM texts on the OCA side carry the footnote (GL-123)', () => {
  let ctx, dispatch;
  const registered = [];
  before(() => {
    const dir = path.join(STORE, 'antiochian', 'liturgy');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${SUNDAY_OCT}.json`), JSON.stringify({
      _source: GUIDE, date: SUNDAY_OCT, jurisdiction: 'antiochian', service: 'liturgy',
      sections: { Troparia: [{ id: 'j-trop-0', type: 'hymn', speaker: 'choir', text: 'GL123 SYNTHETIC troparion' }] },
    }));
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    // boot() may reset in-memory overlays: register after it.
    const { registerInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
    const { buildParishOverlay } = require(path.join(ROOT, 'server-lib', 'parishes'));
    const { loadVariantLibrary } = require(path.join(ROOT, 'server-lib', 'variants'));
    const row = (name) => ({ name, jurisdiction: 'oca', extends_chain: '["oca"]' });
    // `htm` is blessed-is-the-man's alias for htm-boston: the pick is credited
    // by its canonical id.
    registerInMemoryOverlay(P_HTM, buildParishOverlay(row('GL-123 HTM parish'), [
      { variant_key: 'pre-communion-prayer', variant_id: 'htm' },
      { variant_key: 'blessed-is-the-man', variant_id: 'htm' },
    ], loadVariantLibrary()));
    registerInMemoryOverlay(P_JORDANVILLE, buildParishOverlay(row('GL-123 Jordanville parish'), [
      { variant_key: 'pre-communion-prayer', variant_id: 'jordanville' },
      { variant_key: 'blessed-is-the-man', variant_id: 'jordanville' },
    ], loadVariantLibrary()));
    registerInMemoryOverlay(TRAD, {
      manifest: { name: 'GL-123 fixture', kind: 'tradition', jurisdiction: 'antiochian', extends: [] }, data: {},
    });
    registered.push(P_HTM, P_JORDANVILLE, TRAD);
  });
  after(() => {
    const { clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
    const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
    for (const id of registered) { clearInMemoryOverlay(id); invalidateOverlayCascade(id); }
  });

  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        headersSent: false,
        setHeader() {}, getHeader() {}, removeHeader() {},
        writeHead(s) { status = s; this.headersSent = true; },
        write(c) { chunks.push(String(c)); },
        on() {}, once() {},
        end(body) { if (body != null) chunks.push(String(body)); resolve({ status, body: chunks.join('') }); },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  async function json(url) {
    const r = await get(url);
    assert.equal(r.status, 200, `${url} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body);
  }
  const credited = (j) => j.blocks.filter(b => b.attribution);
  function oneHtmNotice(j, url) {
    assert.ok(Array.isArray(j.attribution), `${url}: carries the notice`);
    assert.equal(j.attribution.length, 1, `${url}: ONE notice`);
    assert.equal(j.attribution[0].notice, NOTICE, `${url}: the grant's wording`);
    assert.equal(j.attribution[0].jurisdiction, 'antiochian');
    assert.ok(j.attribution[0].sources.includes(HTM), `${url}: sources ${j.attribution[0].sources}`);
    assert.ok(!j.attribution[0].sources.includes('OCA'));
  }

  it('HTM-1: the Octoechos HTM Beatitudes, base and Tyler: one notice, on exactly those troparia', async () => {
    for (const tr of ['', `&translation=${TYLER}`]) {
      const url = `/api/liturgy?date=${SUNDAY_OCT}${tr}`;
      const j = await json(url);
      oneHtmNotice(j, url);
      // Position: the troparia drawn from a labelled octoechos.json node,
      // in the Third Antiphon, are the credited blocks: no more, no fewer.
      const fromSet = j.blocks.filter(b => b.src && b.src.file === 'octoechos.json'
        && b.src.path.includes('beatitudes'));
      assert.ok(fromSet.length >= 6, `${url}: the Sunday set renders (${fromSet.length})`);
      assert.ok(fromSet.every(b => b.section === 'Third Antiphon' && b.type === 'hymn'));
      assert.deepEqual(credited(j).map(b => b.id), fromSet.map(b => b.id), `${url}: credited blocks`);
    }
    const url = `/api/liturgy?date=${SUNDAY_CAL}`;
    const cal = await json(url);
    oneHtmNotice(cal, url);
    const copies = cal.blocks.filter(b => b._source === 'htm-octoechos-sunday-beatitudes');
    assert.ok(copies.length >= 6, 'the calendar copy renders');
    assert.deepEqual(credited(cal).map(b => b.id), copies.map(b => b.id));
    assert.ok(cal.blocks.some(b => b.section === 'Third Antiphon' && b.type === 'hymn' && !b.attribution),
      'the Triodion troparia beside them are not credited');

    for (const u of [`/api/liturgy?date=${WEEKDAY}`, `/api/service?date=${SATURDAY}`]) {
      const none = await json(u);
      assert.ok(!('attribution' in none), `${u}: no HTM text, no notice (probe can fail)`);
      assert.deepEqual(credited(none), []);
    }
  });

  it('HTM-2: All Saints Sunday credits the Synaxis troparion and kontakion', async () => {
    for (const date of ALL_SAINTS) for (const tr of ['', `&translation=${TYLER}`]) {
      const url = `/api/liturgy?date=${date}${tr}`;
      const j = await json(url);
      oneHtmNotice(j, url);
      const synaxis = j.blocks.filter(b => b.src && b.src.kind === 'code'
        && /MENAION_HYMN_OVERRIDES\["Synaxis of All Saints"\]/.test(b.src.name));
      assert.deepEqual(synaxis.map(b => b.section), ['Troparia', 'Kontakia'], `${url}: the two hymns render`);
      // The Sunday also sings the Octoechos HTM Beatitudes (HTM-1): those and
      // the Synaxis hymns, nothing else.
      const expected = j.blocks.filter(b => synaxis.includes(b)
        || (b.src && b.src.file === 'octoechos.json' && b.src.path.includes('beatitudes')));
      assert.deepEqual(credited(j).map(b => b.id), expected.map(b => b.id), `${url}: credited blocks`);
    }
  });

  it('HTM-3: the HTM variants are credited when picked; Jordanville\'s identical words are not', async () => {
    const lit = await json(`/api/liturgy?date=${WEEKDAY}&translation=${P_HTM}`);
    oneHtmNotice(lit, 'HTM parish Liturgy');
    const pc = credited(lit);
    assert.ok(pc.length >= 1 && pc.every(b => b.section === 'Communion Prayer' && /^pc-prayer/.test(b.id)),
      `credited: ${pc.map(b => `${b.section}/${b.id}`)}`);

    const vesp = await json(`/api/service?date=${SATURDAY}&translation=${P_HTM}`);
    oneHtmNotice(vesp, 'HTM parish Vespers');
    const k = credited(vesp);
    assert.ok(k.some(b => b.id === 'kathisma-v0'), 'the first verse of Blessed is the Man');
    assert.ok(k.every(b => b.section === 'Kathisma'), `credited: ${k.map(b => `${b.section}/${b.id}`)}`);
    assert.ok(!k.some(b => /refrain|^kathisma-r/.test(b.id)), 'the common Alleluia refrain is nobody\'s text');

    // The same words under another label: not credited.
    const jv = await json(`/api/service?date=${SATURDAY}&translation=${P_JORDANVILLE}`);
    assert.equal(jv.blocks.find(b => b.id === 'kathisma-v0').text, vesp.blocks.find(b => b.id === 'kathisma-v0').text,
      'precondition: Jordanville\'s verses are the same words');
    assert.ok(!('attribution' in jv), 'Jordanville\'s pick is not HTM\'s');
    assert.ok(!('attribution' in await json(`/api/liturgy?date=${WEEKDAY}&translation=${P_JORDANVILLE}`)));

    oneHtmNotice(await json(`/api/service?date=${SATURDAY}&translation=${TYLER}`), 'Tyler Vespers (picks htm-boston)');
  });

  it('HTM-4: the htm-boston overlay is credited', async () => {
    const j = await json(`/api/service?date=${SATURDAY}&translation=htm-boston`);
    oneHtmNotice(j, 'htm-boston Vespers');
    assert.ok(credited(j).length && credited(j).every(b => b.section === 'Kathisma'));
    assert.ok(!('attribution' in await json(`/api/service?date=${SATURDAY}&translation=jordanville`)),
      'the Jordanville overlay, same Psalm 1 words, is not');
  });

  it('HTM-5: Antiochian and HTM text in one render: one footnote', async () => {
    const j = await json(`/api/liturgy?date=${SUNDAY_OCT}&translation=${TRAD}`);
    assert.ok(j.jurisdictionPropers, 'the synthetic propers applied');
    assert.equal(j.attribution.length, 1, 'one notice');
    assert.equal(j.attribution[0].notice, NOTICE);
    assert.deepEqual([...j.attribution[0].sources].sort(), [GUIDE, HTM].sort());
    const r = await get(`/api/liturgy?date=${SUNDAY_OCT}&translation=${TRAD}&format=html`);
    assert.equal(r.body.split(NOTICE).length - 1, 1, 'the sheet prints the wording once');
    assert.equal(r.body.split('<footer class="attribution-footnote">').length - 1, 1, 'one footnote');
  });

  it('HTM-6: the format=html sheet prints the footnote once, after the service', async () => {
    for (const url of [`/api/liturgy?date=${SUNDAY_OCT}&format=html`,
      `/api/service?date=${SATURDAY}&translation=${TYLER}&format=html`]) {
      const r = await get(url);
      assert.equal(r.status, 200);
      assert.equal(r.body.split(NOTICE).length - 1, 1, `${url}: once`);
      assert.ok(r.body.lastIndexOf(`>${NOTICE}</p>`) > r.body.lastIndexOf('<script'), `${url}: after the service`);
    }
  });
});
