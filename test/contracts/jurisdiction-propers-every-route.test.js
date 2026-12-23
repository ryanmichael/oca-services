'use strict';

/**
 * Contract (GL-072): every service route applies jurisdiction propers through
 * ONE shared hook (`applyServicePropers`), keyed by the propers name the
 * service catalog declares — not only /api/liturgy.
 *
 * For each date-kind service in server-lib/search/service-catalog.js, on the
 * first 2027 date it is served:
 *   1. render it (API + its HTML page) with no propers file;
 *   2. write a SYNTHETIC propers file for that service and date into a private
 *      store (JURISDICTION_PROPERS_DIR, a temp dir) and render again: the
 *      chosen section is replaced IN PLACE — new block first, the kept base
 *      block after it — and every other block is unchanged, in order;
 *   3. delete the file and render again: byte-identical to step 1.
 * A service sung in parts (the Vigil, the Pascha collection) takes each
 * part's file, the one that part's own route reads.
 *
 * An ORDER service (catalog `order: true`, GL-148) has no propers: the
 * jurisdiction's order file already is its text. It is exempt from ROUTES;
 * instead, on a 2027 date, a synthetic order file put in the store makes
 * /api/days offer it and /api/order/<key> serve it, and removing the file
 * takes both away.
 *
 * Synthetic text only. Nothing here reads local-sources/ (licensed texts).
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { getGreatComplineFeast } = require(path.join(ROOT, 'calendar', 'holy-week-services'));
const { offsetPort } = require('../_shared/port-offset.js');
const { SERVICE_CATALOG, PROPERS_NAMES } = require('../../server-lib/search/service-catalog');
const { applyServicePropers } = require('../../server-lib/overlays/jurisdiction-propers');

const PORT = offsetPort(3170);
const JUR   = 'antiochian';
const TR    = 'antiochian';            // a translation whose manifest names the jurisdiction
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl072-propers-'));
let serverProcess;

// How each catalog service is reached. `page` is the HTML surface the app
// opens; `parts` lists, for a service sung in parts, the id prefix the route
// namespaces that part with, its propers name and its date offset from the
// request (the Vigil's Matins is /api/matins of the next day).
const ROUTES = {
  greatVespers:         { api: '/api/service', page: '/service' },
  dailyVespers:         { api: '/api/service', page: '/service' },
  burialVespers:        { api: '/api/service', page: '/service' },
  // On a weekday Nativity/Theophany eve the first half is Great Compline, not
  // Vespers (getGreatComplineFeast): no Vespers part for a Vespers file to swap.
  allNightVigil:        { api: '/api/vigil', parts: [['gv', 'vespers', 0], ['mt', 'matins', 1]],
                          notOn: (date) => !!getGreatComplineFeast(new Date(date + 'T12:00:00Z')) },
  matins:               { api: '/api/matins' },
  liturgy:              { api: '/api/liturgy' },
  typika:               { api: '/api/typika', servedAs: 'liturgy' },
  presanctified:        { api: '/api/presanctified' },
  bridegroomMatins:     { api: '/api/bridegroom-matins' },
  passionGospels:       { api: '/api/passion-gospels' },
  royalHours:           { api: '/api/royal-hours' },
  lamentations:         { api: '/api/lamentations' },
  vesperalLiturgy:      { api: '/api/vesperal-liturgy' },
  paschaCollection:     { api: '/api/pascha-collection',
                          parts: [['mo', 'midnight-office', 0], ['pm', 'matins', 0],
                                  ['ph', 'paschal-hours', 0], ['pl', 'liturgy', 0]] },
  paschalHours:         { api: '/api/paschal-hours' },
  kneelingVespers:      { api: '/api/kneeling-vespers' },
  // No Antiochian day lists the Akathist (GL-091: the Archdiocese appoints
  // none; its Guide posts the Thanksgiving Liturgy). The route still renders
  // any date it is asked for, so the hook is checked on the OCA's own day.
  akathistThanksgiving: { api: '/api/akathist-thanksgiving', onDate: '2027-11-24' },
};

const DATE_SERVICES  = SERVICE_CATALOG.filter(s => s.kind === 'date' && !s.order);
const ORDER_SERVICES = SERVICE_CATALOG.filter(s => s.kind === 'date' && s.order);

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json, body });
      });
    }).on('error', reject);
  });
}

const addDays = (date, n) =>
  new Date(Date.parse(date + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

function writePropers(service, date, sections) {
  const dir = path.join(STORE, JUR, service);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${date}.json`);
  fs.writeFileSync(file, JSON.stringify({ _source: 'synthetic (GL-072 contract)', jurisdiction: JUR,
                                          service, date, sections }));
  return file;
}

/** The blocks of one part of a composite render: those after the part's
 *  title, whose id carries the part's prefix. */
const partBlocks = (blocks, prefix) => blocks.filter(b => String(b.id || '').startsWith(prefix + '-'));

/** A section to replace: the one holding the middle block of the part, every
 *  one of whose blocks has an id (only id'd blocks are namespaced). */
function pickSection(blocks) {
  const ok = (sec) => sec && blocks.filter(b => b.section === sec).every(b => b.id);
  for (let i = Math.floor(blocks.length / 2); i < blocks.length; i++) if (ok(blocks[i].section)) return blocks[i].section;
  for (let i = Math.floor(blocks.length / 2); i >= 0; i--) if (ok(blocks[i].section)) return blocks[i].section;
  return null;
}

/** What applyJurisdictionPropers must produce: within `scope`, every block of
 *  `section` removed and [newBlock, kept] placed where the first one sat. */
function expectedIds(all, scope, section, newId, keptId) {
  const inScope = new Set(scope);
  const first = all.findIndex(b => inScope.has(b) && b.section === section);
  const out = [];
  all.forEach((b, i) => {
    if (i === first) out.push(newId, keptId);
    if (!(inScope.has(b) && b.section === section)) out.push(b.id);
  });
  return out;
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe',
    env: { ...process.env, PORT: String(PORT),
           JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR },
  });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try { if ((await get('/api/days?from=2027-01-01&to=2027-01-01')).status === 200) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
});
after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE, { recursive: true, force: true });
});

describe('jurisdiction propers: one hook, every catalog service', () => {
  it('the catalog names a propers file for every date-kind service, and this contract reaches each', () => {
    for (const s of DATE_SERVICES) {
      assert.ok([].concat(s.propers || []).length, `${s.key}: no propers name in the catalog`);
      assert.ok(ROUTES[s.key], `${s.key}: no route in this contract — add one, and wire the hook`);
      const parts = ROUTES[s.key].parts;
      assert.deepEqual(parts ? parts.map(p => p[1]) : [s.propers], [].concat(s.propers),
        `${s.key}: the contract's parts must be the catalog's propers, in order`);
    }
    for (const s of ORDER_SERVICES) {
      assert.ok(!ROUTES[s.key], `${s.key}: an order service takes no propers file; it has no ROUTES entry`);
      assert.ok(!s.propers, `${s.key}: an order service has no propers name`);
    }
  });

  for (const s of ORDER_SERVICES) {
    it(`${s.key} (order): served on a date while a synthetic order file sits in the store, not after`, async (t) => {
      assert.ok(!s.jurisdictions || s.jurisdictions.includes(JUR),
        `${s.key}: this contract's store lists only ${JUR}; extend it for another jurisdiction`);
      const { LOCAL_DIR } = require('../../server-lib/overlays/jurisdiction-propers');
      // A 2027 Tuesday no local (dev) order file is keyed to.
      let date = '2027-03-16';
      while (fs.existsSync(path.join(LOCAL_DIR, JUR, 'order', s.key, `${date}.json`))) date = addDays(date, 7);
      const dayOf = async () => (await get(`/api/days?from=${date}&to=${date}&translation=${TR}`)).json[0];
      const url = `/api/order/${s.key}?date=${date}&translation=${TR}`;

      assert.equal((await dayOf()).services[s.key], false, `${s.key}: offered on ${date} with no file`);
      assert.equal((await get(url)).status, 404);

      const marker = `GL148 ORDER ${s.key}`;
      const dir = path.join(STORE, JUR, 'order', s.key);
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${date}.json`);
      t.after(() => fs.rmSync(file, { force: true }));
      fs.writeFileSync(file, JSON.stringify({ _source: 'synthetic (GL-148 contract)', jurisdiction: JUR,
        service: s.key, date, title: s.name, sections: [
          { name: 'Synthetic', blocks: [{ id: 'gl148', type: 'hymn', speaker: 'choir', text: marker }] }] }));

      const day = await dayOf();
      assert.equal(day.services[s.key], true, `${s.key}: not offered on ${date} with a file in the store`);
      assert.deepEqual(day.orderServices, [{ key: s.key, name: s.name }]);
      const r = await get(url);
      assert.equal(r.status, 200, r.body.slice(0, 200));
      assert.deepEqual(r.json.blocks.map(b => [b.id, b.text, b.attribution]), [['gl148', marker, JUR]]);
      assert.deepEqual((r.json.attribution || []).map(a => a.jurisdiction), [JUR]);
      const page = await get(`${url}&format=html`);
      assert.ok(page.body.includes(marker) && page.body.includes('attribution-notice'), `${s.key}: the page`);

      fs.rmSync(file, { force: true });
      assert.equal((await dayOf()).services[s.key], false, `${s.key}: still offered after the file went`);
      const gone = await get(url);
      assert.deepEqual([gone.status, gone.json.status], [404, 'no-file']);
    });
  }

  it('the hook refuses a propers name the catalog does not list, and is a no-op with no file', () => {
    assert.throws(() => applyServicePropers([], { translation: TR, service: 'no-such-service', date: '2027-01-02' }),
      /not a propers name in the service catalog/);
    assert.ok(PROPERS_NAMES.has('vespers') && PROPERS_NAMES.has('liturgy'));
    const blocks = [{ id: 'a', section: 'S', text: 'x' }];
    blocks._warnings = [{ source: 'menaion', key: 'k' }];
    const r = applyServicePropers(blocks, { translation: TR, service: 'vespers', date: '1900-01-01', env: {} });
    assert.strictEqual(r.blocks, blocks, 'no file → the SAME array');
    assert.strictEqual(r.jurisdictionPropers, null);
    const { corpus, ...unapplied } = r.unapplied;
    assert.deepEqual(unapplied, { jurisdiction: JUR, status: 'not-public', applied: false },
      'a non-OCA jurisdiction with no file says why');
    assert.equal(corpus.gate.pass, false, 'and why the corpus does not serve (GL-131)');
    for (const t of [null, 'oca', 'st-john-damascus-tyler']) {
      assert.strictEqual(applyServicePropers(blocks, { translation: t, service: 'vespers', date: '2027-01-02' }).blocks,
        blocks, `${t}: not a non-OCA jurisdiction → untouched`);
    }
  });

  it('an applied file keeps the assembler\'s warnings and converts its own blocks when asked', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl072-unit-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, JUR, 'vespers'), { recursive: true });
    fs.writeFileSync(path.join(dir, JUR, 'vespers', '1999-01-02.json'), JSON.stringify({ jurisdiction: JUR,
      sections: { S: [{ id: 'n', type: 'hymn', text: 'We praise thee', label: 'For thee' }, { keep: 'a' }] } }));
    const blocks = [{ id: 'z', section: 'R', text: 'thee' }, { id: 'a', section: 'S', text: 'thee' }];
    blocks._warnings = ['w'];
    const env = { JURISDICTION_PROPERS_DIR: dir, JURISDICTION_PUBLIC: JUR };
    const r = applyServicePropers(blocks, { translation: TR, service: 'vespers', date: '1999-01-02', env, youYour: true });
    assert.deepEqual(r.blocks.map(b => [b.id, b.text]), [['z', 'thee'], ['n', 'We praise you'], ['a', 'thee']],
      'only the NEW block is converted; base blocks were converted by the assembler already');
    assert.equal(r.blocks[1].label, 'For you');
    assert.deepEqual(r.blocks._warnings, ['w']);
    assert.equal(r.jurisdictionPropers.service, 'vespers');
    assert.deepEqual(r.jurisdictionPropers.replaced, [{ section: 'S', before: 1, after: 2 }]);
  });

  let served = null;
  const dateFor = async (key) => {
    if (!served) {
      const r = await get(`/api/days?from=2027-01-01&to=2027-12-31&translation=${TR}`);
      assert.equal(r.status, 200);
      served = Array.isArray(r.json) ? r.json : r.json.days;
    }
    if (ROUTES[key].onDate) return ROUTES[key].onDate;
    const k = ROUTES[key].servedAs || key;
    const day = served.find(d => d.services && d.services[k] && !(ROUTES[key].notOn && ROUTES[key].notOn(d.date)));
    return day && day.date;
  };

  for (const s of DATE_SERVICES) {
    const route = ROUTES[s.key];
    if (!route) continue;   // the coverage test above fails instead
    it(`${s.key}: a synthetic file swaps its section on ${route.api} and its page; none → byte-identical`, async (t) => {
      const date = await dateFor(s.key);
      assert.ok(date, `${s.key}: not served on any 2027 date`);
      const qs = `date=${date}&translation=${TR}`;
      const apiUrl  = `${route.api}?${qs}`;
      const pageUrl = route.page ? `${route.page}?${qs}` : `${route.api}?${qs}&format=html`;

      const api0 = await get(apiUrl), page0 = await get(pageUrl);
      assert.equal(api0.status, 200, `${apiUrl}: ${api0.body.slice(0, 200)}`);
      assert.equal(page0.status, 200, pageUrl);
      if (s.key === 'liturgy') {
        // /api/liturgy alone says why nothing applied (GL-057), as it did.
        const { corpus, ...why } = api0.json.jurisdictionPropers;
        assert.deepEqual(why, { jurisdiction: JUR, status: 'no-file', applied: false });
        assert.equal(corpus?.gate?.pass, false, 'no scorecard: not served from the corpus (GL-131)');
      } else {
        assert.ok(!('jurisdictionPropers' in api0.json), 'no file → no report key');
      }
      assert.ok(!('attribution' in api0.json), 'no licensed text → no notice');
      assert.ok(!page0.body.includes('attribution-notice'), 'no licensed text → no notice on the page');
      const base = api0.json.blocks;

      // One file per part (one part for a simple service).
      const parts = route.parts || [['', [].concat(s.propers)[0], 0]];
      const files = [];
      const plan = [];
      t.after(() => files.forEach(f => fs.rmSync(f, { force: true })));
      for (const [prefix, service, offset] of parts) {
        const scope = prefix ? partBlocks(base, prefix) : base;
        assert.ok(scope.length, `${s.key}/${service}: part has no blocks`);
        const section = pickSection(scope);
        assert.ok(section, `${s.key}/${service}: no section to replace`);
        const keptFull = scope.find(b => b.section === section).id;
        const keptId   = prefix ? keptFull.slice(prefix.length + 1) : keptFull;
        const marker   = `GL072 SWAP ${s.key} ${service}`;
        files.push(writePropers(service, addDays(date, offset), {
          [section]: [{ id: `gl072-${service}`, type: 'hymn', speaker: 'choir', text: marker }, { keep: keptId }],
        }));
        plan.push({ prefix, service, scope, section, keptFull, marker,
                    newId: prefix ? `${prefix}-gl072-${service}` : `gl072-${service}` });
      }

      const api1 = await get(apiUrl), page1 = await get(pageUrl);
      assert.equal(api1.status, 200);
      const got = api1.json.blocks;

      // Position: each part's section is exactly [new, kept], where it began,
      // and nothing else moved or changed.
      let want = base;
      let wantIds = base.map(b => b.id);
      for (const p of plan) {
        wantIds = expectedIds(want, p.scope, p.section, p.newId, p.keptFull);
        const byId = new Map(want.map(b => [b.id, b]));
        want = wantIds.map(id => byId.get(id) || { id });
      }
      assert.deepEqual(got.map(b => b.id), wantIds, `${s.key}: blocks out of place after the swap`);
      const baseById = new Map(base.map(b => [b.id, b]));
      for (const b of got) {
        const p = plan.find(x => x.newId === b.id);
        if (p) {
          assert.equal(b.text, p.marker);
          assert.equal(b.section, p.section);
          assert.equal(b.source, `${JUR}-propers`);
          // Credited to its document by the hook (GL-067 stampPropers),
          // before the route's 'OCA' provenance fallback.
          assert.equal(b.attribution, JUR, `${s.key}: ${b.id} not credited`);
          assert.equal(b.provenance, 'synthetic (GL-072 contract)', `${s.key}: ${b.id} provenance`);
        } else {
          assert.deepEqual(b, baseById.get(b.id), `${s.key}: base block ${b.id} changed`);
        }
      }
      const report = [].concat(api1.json.jurisdictionPropers || []);
      assert.deepEqual(report.map(r => r.service), plan.map(p => p.service), `${s.key}: the report names each part`);
      for (const r of report) { assert.deepEqual(r.missingKeeps, []); assert.equal(r.applied, true); }
      assert.deepEqual((api1.json.attribution || []).map(a => a.jurisdiction), [JUR],
        `${s.key}: the response carries the jurisdiction's notice`);
      assert.ok(page1.body.includes('attribution-notice'), `${s.key}: ${pageUrl} does not print the notice`);

      for (const p of plan) {
        assert.ok(page1.body.includes(p.marker), `${s.key}: ${pageUrl} does not show the ${p.service} swap`);
        assert.ok(!page0.body.includes(p.marker));
      }

      // No file → the same bytes as before.
      files.forEach(f => fs.rmSync(f, { force: true }));
      const api2 = await get(apiUrl), page2 = await get(pageUrl);
      assert.equal(api2.body, api0.body, `${s.key}: API render changed with no file`);
      assert.equal(page2.body, page0.body, `${s.key}: page render changed with no file`);
    });
  }

  it('Vespers: the file\'s blocks take the parish register the assembler already applied', async (t) => {
    const date = await dateFor('greatVespers');
    const base = (await get(`/api/service?date=${date}&translation=${TR}&pronoun=yy`)).json.blocks;
    const section = pickSection(base);
    const f = writePropers('vespers', date, {
      [section]: [{ id: 'gl072-yy', type: 'hymn', text: 'GL072 we bless thee and thy name' }] });
    t.after(() => fs.rmSync(f, { force: true }));
    for (const url of [`/api/service?date=${date}&translation=${TR}&pronoun=yy`,
                       `/api/vigil?date=${date}&translation=${TR}&pronoun=yy`]) {
      const r = await get(url);
      if (r.status === 404) continue;   // not a vigil eve
      const b = r.json.blocks.find(x => /gl072-yy$/.test(x.id));
      assert.ok(b, `${url}: swap missing`);
      assert.equal(b.text, 'GL072 we bless you and your name', url);
    }
    const page = await get(`/service?date=${date}&translation=${TR}&pronoun=yy`);
    assert.ok(page.body.includes('GL072 we bless you and your name'), '/service');
  });
});
