/**
 * Contract: a jurisdiction's calendar layer (GL-090).
 *
 * data/jurisdiction-calendars/antiochian.json adds the Antiochian saints, moves
 * and ranks to the OCA calendar, for the `antiochian` translation only
 * (`rubrics.calendarLayer`). Names and ranks only, no hymn text.
 *
 *   INV-1  Rules: St Raphael's November day is the Saturday before 8 November
 *          (1-7 Nov); All Saints of Antioch is Pascha + 63, a Sunday; Ignatius
 *          is kept on 20 December, or on Saturday the 19th when the 20th is a
 *          Sunday (as in 2026).
 *   INV-2  Day list POSITION: the leading entries head /api/days (`feast` and
 *          commemorations[0]); a moved saint leaves his OCA day; an added
 *          saint goes last; a saint the OCA already keeps stays where the OCA
 *          puts it. The OCA, Old Style and Tyler lists do not move.
 *   INV-3  Vigil / Litya predicate: the eve of Raphael's Saturday is an
 *          All-Night Vigil with Litya for the Antiochian calendar alone, and
 *          /api/vigil heads it with him as principal; the eve of Ignatius's
 *          day is Great Vespers with Litya, no Matins joined.
 *   INV-4  Search: a layer saint is found with his next kept date, and the
 *          service it opens is that day's own; an OCA row the layer moves is
 *          dated where the layer keeps it.
 *   INV-5  Every entry cites a source, and of the fixed-date entries only the
 *          saints the OCA list lacks are ADDED: every other `matches` finds its
 *          OCA row (a typo would list the saint twice under two names).
 *   INV-6  A lifted eve whose Menaion has no Aposticha sings the weekday's
 *          Octoechos Aposticha and Theotokion, between the Litya and St
 *          Simeon's Song, slot for slot as the unlifted service; Lord, I Call
 *          ends Glory… (saint, Now…) Theotokion. A Menaion that has its own
 *          Aposticha keeps it (Ignatius, eve 2027-12-19).
 *   INV-7  The lift's two exceptions: a day that is a Vigil on its own rank
 *          (a test layer's 'litya' saint on Sts Peter and Paul) and the temple
 *          patron's day are left as they are, Matins joined.
 *   INV-8  Search: redate moves only the row on the entry's own month-day;
 *          `added` lists no layer title beside its own OCA row on that day.
 *   INV-9  the antiochian overlay (manifest.json + its rubrics/ fragments,
 *          GL-147) declares menaion.textSource (GL-133) and calendarLayer
 *          once each: a second "rubrics" key drops the first one's silently,
 *          so the loader refuses any key declared twice.
 *
 * FALSIFIED (2026-12-21), each restored after:
 *   - the Aposticha fallback in assemble/for-date.js off: INV-6 fails.
 *   - the weekday Theotokia at Lord, I Call off for a lifted Vigil: INV-6.
 *   - both (the code as reviewed on 2026-12-19): INV-6.
 *   - calendar.js lifting a day that is a Vigil already: INV-7.
 *   - calendar.js lifting the temple patron's day: INV-7.
 *   - searchLayer.redate without its month-day check: INV-8.
 *   - searchLayer.added without its de-dup: INV-8.
 *   - a second "rubrics" key in the manifest: INV-9.
 *
 * FALSIFIED (2026-12-19), each restored after:
 *   - applyToRows ignoring `lead` (lead → tail): INV-2 and INV-3 fail.
 *   - getCalendarEntry not passing the layer rank to elevateVigil: INV-3 and
 *     INV-4 (the November search hit no longer opens a Vigil) fail.
 *   - the 'litya' servedAlone step removed: INV-3 (Ignatius) fails.
 *   - searchLayer.redate returning its input: INV-4 (Ignatius) fails.
 *   - Elian of Homs `matches` misspelt: INV-5 fails.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { boot, dispatch } = require(path.join(ROOT, 'server-lib'));
const jc = require(path.join(ROOT, 'server-lib', 'sources', 'jurisdiction-calendar'));
const { calculatePascha } = require(path.join(ROOT, 'calendar-rules'));

const DAY_MS = 24 * 60 * 60 * 1000;
const iso = (d) => d.toISOString().slice(0, 10);
const RUBRICS = { calendarLayer: 'antiochian' };
const ANT = '&translation=antiochian';

let ctx;
function get(url) {
  return new Promise((resolve, reject) => {
    const res = { setHeader() {}, writeHead() {}, on() {}, once() {}, end: (b) => resolve(JSON.parse(String(b))) };
    try { dispatch({ url, method: 'GET', headers: { host: 'localhost' }, socket: {} }, res, ctx); }
    catch (e) { reject(e); }
  });
}
const day = async (date, params = '') => (await get(`/api/days?from=${date}&to=${date}${params}`))[0];
const entry = (id) => jc.loadLayer('antiochian').entries.find(e => e.id === id);

describe('jurisdiction calendar layer (GL-090)', () => {
  before(() => { ctx = boot(); });

  it('the antiochian translation selects the layer; the OCA and Tyler stacks do not', () => {
    assert.equal(ctx.getOverlayRubrics('antiochian').calendarLayer, 'antiochian');
    assert.equal(ctx.getOverlayRubrics('st-john-damascus-tyler').calendarLayer, undefined);
    assert.equal(ctx.getOverlayRubrics('oca').calendarLayer, undefined);
  });

  it('INV-1: the rules name the right days, 2026-2040', () => {
    for (let y = 2026; y <= 2040; y++) {
      const r = jc.occurrence(entry('raphael-of-brooklyn-november'), y, 'new');
      const d = new Date(`${r.kept}T12:00:00Z`);
      assert.equal(d.getUTCDay(), 6, `${y}: Raphael on a Saturday`);
      assert.ok(r.kept >= `${y}-11-01` && r.kept <= `${y}-11-07`, `${y}: Raphael ${r.kept} in 1-7 Nov`);

      const a = jc.occurrence(entry('all-saints-of-antioch'), y, 'new');
      assert.equal(a.kept, iso(new Date(calculatePascha(y).getTime() + 63 * DAY_MS)), `${y}: All Saints of Antioch`);
      assert.equal(new Date(`${a.kept}T12:00:00Z`).getUTCDay(), 0);

      const i = jc.occurrence(entry('ignatius-of-antioch'), y, 'new');
      const sunday = new Date(Date.UTC(y, 11, 20)).getUTCDay() === 0;
      assert.equal(i.kept, sunday ? `${y}-12-19` : `${y}-12-20`, `${y}: Ignatius`);
    }
    // The years in hand: the Guide's 2026.
    assert.equal(jc.occurrence(entry('raphael-of-brooklyn-november'), 2026, 'new').kept, '2026-11-07');
    assert.equal(jc.occurrence(entry('ignatius-of-antioch'), 2026, 'new').kept, '2026-12-19');
    assert.equal(jc.occurrence(entry('all-saints-of-antioch'), 2026, 'new').kept, '2026-06-14');
  });

  it('INV-2: leading saints head the day list, moved ones leave, added ones go last', async () => {
    // Raphael's Saturday (2027-11-06), Ignatius kept on Saturday (2026-12-19),
    // All Saints of Antioch (2027-07-04): each is the day's feast and first.
    for (const [date, title] of [
      ['2027-11-06', 'Saint Raphael, Bishop of Brooklyn'],
      ['2026-12-19', 'Hieromartyr Ignatius the God-Bearer, Bishop of Antioch'],
      ['2027-12-20', 'Hieromartyr Ignatius the God-Bearer, Bishop of Antioch'],
      ['2027-07-04', 'All Saints of Antioch'],
    ]) {
      const a = await day(date, ANT);
      assert.equal(a.feast, title, `${date} antiochian feast`);
      assert.equal(a.commemorations[0], title, `${date} antiochian first`);
      assert.equal(a.commemorations.filter(t => t === title).length, 1, `${date}: listed once`);
      const o = await day(date);
      assert.notEqual(o.feast, title, `${date}: the OCA list is not led by the layer`);
    }

    // Ignatius leaves Sunday 2026-12-20 (the OCA keeps him there).
    const ig = 'Hieromartyr Ignatius the God-Bearer, Bishop of Antioch';
    assert.ok((await day('2026-12-20')).commemorations.includes(ig));
    assert.ok(!(await day('2026-12-20', ANT)).commemorations.includes(ig));

    // Nicholas and Habib Khasha, whom the OCA list lacks: added last.
    const kh = await day('2027-07-16', ANT);
    assert.equal(kh.commemorations.at(-1), 'Nicholas and Habib Khasha');
    assert.deepEqual(kh.commemorations.slice(0, -1), (await day('2027-07-16')).commemorations);

    // Joseph of Damascus, whom the OCA already keeps: his OCA place, unchanged list.
    assert.deepEqual((await day('2027-07-10', ANT)).commemorations, (await day('2027-07-10')).commemorations);

    // The OCA, Old Style and Tyler lists for the same days are the layer-free ones.
    for (const params of ['', '&style=old', '&translation=st-john-damascus-tyler']) {
      const list = await get(`/api/days?from=2027-11-05&to=2027-11-06${params}`);
      assert.ok(!list.some(d => d.commemorations.includes('Saint Raphael, Bishop of Brooklyn')), params || 'OCA');
    }
  });

  it('INV-3: the eve of Raphael is a Vigil with Litya; of Ignatius, Great Vespers with Litya', async () => {
    const eve = await day('2027-11-05', ANT);
    assert.equal(eve.services.allNightVigil, true);
    assert.equal(eve.services.dailyVespers, false);
    assert.equal(eve.vespersLitya, true);
    for (const params of ['', '&translation=st-john-damascus-tyler']) {
      const o = await day('2027-11-05', params);
      assert.equal(o.services.allNightVigil, false, `OCA${params}: no vigil`);
      assert.equal(o.services.dailyVespers, true);
    }
    const vigil = await get(`/api/vigil?date=2027-11-05${ANT}`);
    assert.equal(vigil.serviceType, 'all-night-vigil');
    assert.equal(vigil.commemorations[0].title, 'Saint Raphael, Bishop of Brooklyn');
    assert.equal(vigil.commemorations[0].isPrincipal, true);
    assert.equal(vigil.commemorations.filter(c => c.isPrincipal).length, 1);
    assert.ok(vigil.blocks.some(b => /lit[iy]a/i.test(b.section || '')), 'the Vigil carries a Litya');

    // Ignatius: Friday 2026-12-18, the Guide's own evening; and a weekday year.
    for (const date of ['2026-12-18', '2027-12-19']) {
      const d = await day(date, ANT);
      assert.equal(d.services.greatVespers, true, `${date} Great Vespers`);
      assert.equal(d.services.allNightVigil, false, `${date} no Matins joined`);
      assert.equal(d.vespersLitya, true, `${date} with Litya`);
      const svc = await get(`/api/service?date=${date}${ANT}`);
      assert.equal(svc.serviceName, 'Great Vespers with Litya', date);
      assert.equal(svc.commemorations[0].title, 'Hieromartyr Ignatius the God-Bearer, Bishop of Antioch');
      assert.equal((await day(date)).vespersLitya, false, `${date}: the OCA eve has no Litya`);
    }
  });

  it('INV-4: search finds a layer saint on his kept day and opens that day', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await get(`/api/search?q=khasha&today=${today}${ANT}`);
    const hit = res.saints.find(s => s.title === 'Nicholas and Habib Khasha');
    assert.ok(hit, 'found');
    assert.equal(hit.feastDate, jc.nextKept(entry('nicholas-habib-khasha'), today));
    assert.equal((await get(`/api/search?q=khasha&today=${today}`)).saints.length, 0, 'not on the OCA calendar');

    const r = (await get(`/api/search?q=raphael&today=${today}${ANT}`)).saints
      .find(s => s.title === 'Saint Raphael, Bishop of Brooklyn');
    assert.ok(r, 'the November day is found');
    assert.equal(r.feastDate, jc.nextKept(entry('raphael-of-brooklyn-november'), today));
    if (r.dateStr < r.feastDate) assert.equal(r.svcType, 'vigil', 'the eve opens the Vigil');

    // The OCA row the layer moves, at fixed dates around a Sunday 20 December.
    const layer = jc.searchLayer(RUBRICS);
    const row = { title: 'Hieromartyr Ignatius the God-Bearer, Bishop of Antioch', month: 12, day: 20 };
    assert.equal(layer.redate(row, '2026-12-20', '2026-12-01'), '2026-12-19');
    assert.equal(layer.redate(row, '2027-12-20', '2026-12-20'), '2027-12-20', 'kept day past: next year');
    assert.equal(layer.redate({ ...row, title: 'Saint Philogonius, Bishop of Antioch' }, '2026-12-20', '2026-12-01'), '2026-12-20');
    assert.equal(jc.searchLayer(null), null, 'no layer, no change');
  });

  it('INV-5: every entry cites a source; only the saints the OCA lacks are added', () => {
    const layer = jc.loadLayer('antiochian');
    assert.ok(layer.entries.length >= 30);
    for (const e of layer.entries) assert.ok(e.cite && e.cite.length > 5, `${e.id} cites`);
    const added = [];
    for (const e of layer.entries) {
      if (e.rule.kind !== 'fixed') continue;
      const { on } = jc.entriesOn(layer, `2027-${String(e.rule.month).padStart(2, '0')}-${String(e.rule.day).padStart(2, '0')}`);
      if (!on.includes(e)) continue;   // moved off this date in 2027: not the case for any
      const m = ctx.getMenaionDayList(e.rule.month, e.rule.day, { date: `2027-${String(e.rule.month).padStart(2, '0')}-${String(e.rule.day).padStart(2, '0')}` });
      if (!m.commemorations.some(t => e.re.test(t))) added.push(e.id);
    }
    assert.deepEqual(added.sort(), ['nicholas-habib-khasha', 'peter-the-hesychast']);
  });

  it('INV-6: a lifted eve keeps the weekday Aposticha and Theotokia where the Menaion has none', async () => {
    // Review of 2026-12-19: raising these eves to a Vigil / Litya emptied the
    // Aposticha (the Vigil entry waits for the Menaion's, and these days'
    // Menaion has none) and, on 11-06 and 12-18, the Glory/Now at Lord, I Call.
    const sections = (blocks) => blocks.reduce((a, b) => (a.at(-1) === b.section ? a : [...a, b.section]), []);
    for (const date of ['2026-11-06', '2026-12-18', '2028-11-03']) {
      const ant  = (await get(`/api/service?date=${date}${ANT}`)).blocks;
      const base = (await get(`/api/service?date=${date}`)).blocks;
      const order = sections(ant);
      const at = order.indexOf('Aposticha');
      assert.ok(at > 0, `${date}: an Aposticha section`);
      // The Antiochian order sings the Litia and Artoklasia as one block here (GL-076).
      assert.equal(order[at - 1], 'Litia and Artoklasia', `${date}: Aposticha after the Litia`);
      assert.equal(order[at + 1], 'Nunc Dimittis', `${date}: Aposticha before St Simeon's Song`);

      // The weekday's own Aposticha, hymn for hymn, in the same slots.
      const apost = (bs) => bs.filter(b => b.section === 'Aposticha')
        .map(b => [b.id, b.type, b.source || null, b.tone ?? null, b.label || null]);
      assert.deepEqual(apost(ant), apost(base), `${date}: the Octoechos Aposticha and Theotokion`);
      const hymns = ant.filter(b => b.section === 'Aposticha' && b.type === 'hymn');
      assert.equal(hymns.length, 4, `${date}: 3 stichera and the Theotokion`);
      assert.ok(hymns.slice(0, 3).every(b => b.source === 'octoechos' && b.text), `${date}: Octoechos stichera`);
      assert.equal(hymns[3].label, 'Theotokion', `${date}: the Theotokion last`);

      // Lord, I Call ends Glory… (saint's Glory, Now…) Theotokion.
      const lic = ant.filter(b => b.section === 'Lord, I Have Cried');
      const tail = lic.slice(lic.findIndex(b => b.id === 'lic-hymn-v1') + 1);
      assert.equal(tail[0]?.type, 'doxology', `${date}: Glory after the last sticheron`);
      assert.equal(tail.at(-2)?.type, 'doxology', `${date}: a doxology over the Theotokion`);
      assert.equal(tail.at(-1)?.type, 'hymn', `${date}: Lord, I Call ends on a hymn`);
      assert.equal(tail.at(-1)?.label, 'Theotokion', `${date}: … the Theotokion`);
    }

    // A saint's own Glory at Lord, I Call is followed by its Theotokion, as on
    // the weekday, not collapsed into "Glory… Now and ever".
    const paul = (await get(`/api/service?date=2027-11-05${ANT}`)).blocks.filter(b => b.section === 'Lord, I Have Cried');
    assert.deepEqual(paul.slice(paul.findIndex(b => b.id === 'lic-hymn-v1') + 1).map(b => b.id),
      ['lic-glory-label', 'lic-glory-hymn', 'lic-now-label', 'lic-now-hymn']);

    // Where the Menaion HAS Aposticha stichera, the Vigil sings them: Ignatius
    // on a weekday (eve 2027-12-19), the Forefeast's.
    const ig = (await get(`/api/service?date=2027-12-19${ANT}`)).blocks
      .filter(b => b.section === 'Aposticha' && b.type === 'hymn');
    assert.ok(ig.slice(0, 3).every(b => b.source === 'menaion'), 'the Menaion Aposticha stands');
  });

  it('INV-7: the layer lifts only an eve that is not a Vigil already, and never the temple patron\'s', () => {
    const { getCalendarEntry } = require(path.join(ROOT, 'server-lib', 'sources', 'calendar'));
    jc.registerLayer('test-gl090-litya', { entries: [
      { id: 'own-vigil', title: 'Test on a Vigil day', rule: { kind: 'fixed', month: 6, day: 29 }, rank: 'litya', cite: 'test' },
      { id: 'weekday',   title: 'Test on a weekday',   rule: { kind: 'fixed', month: 7, day: 2 },  rank: 'litya', cite: 'test' },
    ] });
    const test = { calendarLayer: 'test-gl090-litya' };
    const v = (date, rubrics) => getCalendarEntry(date, 'new', { rubrics }).vespers;

    // A weekday: Great Vespers with Litya, served alone, weekday Octoechos kept.
    assert.equal(v('2027-07-02', {}).serviceType, 'dailyVespers');
    const lifted = v('2027-07-02', test);
    assert.equal(lifted.serviceType, 'all-night-vigil');
    assert.equal(lifted.servedAlone, true);
    assert.equal(lifted.weekdayOctoechos, true);
    assert.ok(lifted.weekdayAposticha.slots.every(s => s.source === 'octoechos'));

    // Own vigil: Sts Peter and Paul (Tue 2027-06-29) keeps its Vigil, Matins
    // joined, its own Aposticha.
    const own = v('2027-06-29', test);
    assert.equal(own.serviceType, 'all-night-vigil');
    assert.notEqual(own.servedAlone, true, 'own Vigil: Matins stays joined');
    assert.equal(own.weekdayOctoechos, undefined);
    assert.equal(own.weekdayAposticha, undefined);
    assert.deepEqual(own, v('2027-06-29', {}), 'the layer changes nothing on its own Vigil');

    // Temple patron: Ignatius as a parish's patron (2027-12-20) is the parish's
    // Vigil, not the layer's Great Vespers with Litya.
    const temple = { naturalKey: '12-20/ignatius-of-antioch' };
    assert.equal(v('2027-12-20', RUBRICS).servedAlone, true, 'control: the layer alone serves it alone');
    const patron = v('2027-12-20', { ...RUBRICS, temple });
    assert.equal(patron.serviceType, 'all-night-vigil');
    assert.notEqual(patron.servedAlone, true, 'temple patron: Matins stays joined');
    assert.equal(patron.weekdayOctoechos, undefined);
    assert.deepEqual(patron, v('2027-12-20', { temple }), 'as the patron alone');
  });

  it('INV-8: search moves only the layer row\'s own day, and lists a layer saint once', async () => {
    const layer = jc.searchLayer(RUBRICS);
    const ig = 'Hieromartyr Ignatius the God-Bearer, Bishop of Antioch';
    // redate: only the row on the entry's own month-day moves.
    assert.equal(layer.redate({ title: ig, month: 12, day: 20 }, '2026-12-20', '2026-12-01'), '2026-12-19');
    assert.equal(layer.redate({ title: ig, month: 1, day: 29 }, '2027-01-29', '2026-12-01'), '2027-01-29',
      'a row of the same name on another day stays');

    // added: the layer's title is not added beside its own OCA row on that day,
    // under the OCA's title or the entry's `matches`.
    const raphael = entry('raphael-of-brooklyn-november');
    const kept = jc.nextKept(raphael, '2026-10-01');
    const nov = (found) => layer.added('raphael', '2026-10-01', found).filter(r => r.title === raphael.title);
    assert.deepEqual(nov([]).map(r => r.feastDate), [kept], 'control: added when absent');
    assert.deepEqual(nov([{ title: raphael.title, feastDate: kept }]), [], 'same title, same day');
    assert.deepEqual(layer.added('ignatius', '2026-12-01',
      [{ title: 'Holy Ignatius the God-Bearer, Bishop of Antioch', feastDate: '2026-12-19' }]), [],
      'another title its `matches` finds, same day');
    assert.deepEqual(layer.added('ignatius', '2026-12-01', [{ title: ig, feastDate: '2026-12-20' }]).map(r => r.feastDate),
      ['2026-12-19'], 'another day is not the same row');

    // End to end: one Ignatius of Antioch, on his kept day (`today` is the
    // server's, give or take a day: visitor-today.js).
    const today = new Date().toISOString().slice(0, 10);
    const res = await get(`/api/search?q=${encodeURIComponent('Ignatius the God')}&today=${today}${ANT}`);
    const hits = res.saints.filter(s => /Ignatius the God-Bearer, Bishop of Antioch/.test(s.title));
    assert.deepEqual(hits.map(h => h.feastDate), [jc.nextKept(entry('ignatius-of-antioch'), today)]);
  });

  it('INV-9: the antiochian overlay declares the Menaion source and the layer once each, wherever they are declared', () => {
    // JSON.parse keeps the last of two "rubrics" keys and drops the other's
    // keys silently: a plain merge of GL-090 after GL-133 did exactly that.
    // Since GL-147 the loader refuses a key declared twice (in one file, or in
    // manifest.json and a rubrics/<namespace>.json fragment) and folds the rest.
    const { readOverlayManifest } = require('../../server-lib/overlays/manifest');
    const { manifest: m, errors } = readOverlayManifest('antiochian');
    assert.deepEqual(errors, [], 'no key declared twice, no broken fragment');
    assert.equal(m.rubrics.menaion?.textSource, 'antiochian', 'menaion.textSource (GL-133)');
    assert.equal(m.rubrics.calendarLayer, 'antiochian', 'calendarLayer (GL-090)');
    const r = ctx.getOverlayRubrics('antiochian');
    assert.equal(r.menaion?.textSource, 'antiochian');
    assert.equal(r.calendarLayer, 'antiochian');
  });

  it('no layer: the helpers hand back their input', () => {
    const rows = [{ title: 'A' }];
    assert.equal(jc.layerRows(rows, null, '2027-11-06'), rows);
    assert.equal(jc.layerCommemorations(rows, {}, '2027-11-06'), rows);
    assert.equal(jc.layerRankOn(null, '2027-11-06'), null);
    assert.equal(jc.loadLayer('../etc'), null);
  });
});
