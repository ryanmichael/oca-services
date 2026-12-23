/**
 * Feature contract: the Guide oracle with leave-one-out (GL-130,
 * scripts/antiochian/oracle.js). Design:
 * projects/antiochian-liturgy/design/any-date.md ("The oracle").
 *
 *   INV-1  Each of the four outcomes is reported where it is planted:
 *          match (the same text on other dates), differs (another edition of
 *          the same hymn), wrong-hymn (the slot's layer text is another hymn;
 *          a Guide hymn with no slot; a Guide section the engine does not
 *          render), missing (sung only on D; an array the other dates do not
 *          cover whole; an address no layer holds).
 *          Missing also covers addresses the base cannot hold (unresolved),
 *          exactly as fill-layers refuses to write them.
 *   INV-2  LEAVE-ONE-OUT: an entry whose only source date is D is `missing`
 *          when D is scored, an edition seen only on D is not served, and the
 *          hymn an address takes is re-voted without D (a tie: ambiguous).
 *          FALSIFIED BY (2026-12-22, by hand): scoring against every date (D
 *          included): the sole-source rows, the sole-source add and the
 *          D-only edition turn into `match`; 5 tests fail.
 *   INV-3  The scorecard is per service and season (a Vespers file counts in
 *          the season of the day it sings), worst addresses first (wrong
 *          hymns, then gaps), with unsung render slots counted apart and kept
 *          base blocks not scored. --since scores only later files.
 *   INV-4  Keys and counts only: no Guide text in the scorecard, the summary
 *          or the CLI's output.
 *   INV-5  The model is the real layered render: on two real Saturday
 *          Vespers eight weeks apart (OCA text is public; the Guide files are
 *          synthetic placeholders), D's slots are scored `match` exactly where
 *          a render of D with layers filled from the OTHER date alone sings
 *          the Guide's placeholder, and `missing` exactly where it still
 *          sings base text.
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). In process, no port.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..', '..');
const oracle = require(path.join(ROOT, 'scripts', 'antiochian', 'oracle.js'));
const fill = require(path.join(ROOT, 'scripts', 'antiochian', 'fill-layers.js'));

const LIC = 'Lord, I Have Cried';
const PROKS = 'Evening Prokeimenon';
const TROP = 'Troparia';

// ── A synthetic base ────────────────────────────────────────────────────────

const OCTO = {
  tone1: { saturday: { vespers: {
    lordICall: { resurrectional: { hymns: [{ order: 1, text: 'BASE O1 A' }, { order: 2, text: 'BASE O1 B' }] } },
    prokeimenon: 'BASE PROK',
    troparion: { tone: 1, text: 'BASE O1 TROPARION' },
    aposticha: ['BASE AP 1', 'BASE AP 2'],      // the archive never sings the second
  } } },
  tone2: { saturday: { vespers: {
    lordICall: { resurrectional: { hymns: ['BASE O2 A', 'BASE O2 B', 'BASE O2 C'] } },
  } } },
};
const COMMS = { 501: { month: 1, day: 7, title: 'Synthetic Saint' } };
const STICHERA = {
  '501 lordICall 1': { text: 'BASE SAINT 1', tone: 4 },
  '501 lordICall 2': { text: 'BASE SAINT 2', tone: 4 },
  '501 lordICall 0': { text: 'BASE SAINT GLORY', tone: 6 },
  '501 lordICall -1': { text: 'BASE SAINT NOW', tone: 6 },     // never rendered: an added Now hymn lands on it
  '501 lordICall 3': { text: null, tone: 4 },                  // a row with no text
  '501 lordICall 4': { text: 'BASE SAINT 4', tone: 4 },
  '999 lordICall 1': { text: 'BASE ORPHAN', tone: 4 },         // a row whose commemoration is gone
};
const TROPARIA = { '501 troparion tt': { text: 'BASE SAINT TROPARION', tone: 4 } };
const base = {
  node: (rel) => (rel === 'octoechos.json' ? OCTO : null),
  commemoration: (id) => COMMS[id] || null,
  stichera: (c, s, o) => STICHERA[`${c} ${s} ${o}`] || null,
  troparion: (c, t, p) => TROPARIA[`${c} ${t} ${p}`] || null,
};

const node = (...p) => ({ kind: 'node', file: 'octoechos.json', path: p });
const O1 = (i) => node('tone1', 'saturday', 'vespers', 'lordICall', 'resurrectional', 'hymns', i);
const O2 = (i) => node('tone2', 'saturday', 'vespers', 'lordICall', 'resurrectional', 'hymns', i);
const PROK = node('tone1', 'saturday', 'vespers', 'prokeimenon');
const AP = (i) => node('tone1', 'saturday', 'vespers', 'aposticha', i);
const NOBASE = node('tone9', 'nowhere');
const TR1 = node('tone1', 'saturday', 'vespers', 'troparion');
const st = (order, commemoration = 501) => ({ kind: 'row', table: 'stichera', commemoration, section: 'lordICall', order });
const trop = { kind: 'row', table: 'troparia', commemoration: 501, type: 'troparion', pronoun: 'tt' };
const gm = { kind: 'row', table: 'general_menaion', saintType: 'martyr', section: 'x', order: 1 };
const key = (src) => fill.addressOf(src).key;
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

const GLORY = 'Glory to the Father, and to the Son, and to the Holy Spirit,';
const NOW = 'now and ever, and unto ages of ages. Amen.';
const hymn = (section, id, tone, src, type = 'hymn') => ({ section, id, type, tone, src, text: `base ${id}` });
const dox = (section, id, text) => ({ section, id, type: 'doxology', text });

// Renders: three tone-1 Saturday eves and a tone-1 feast eve; the saint on two
// weekdays; tone 2 twice (one eve sings 3 of its hymns, the other 2).
const TONE1 = [
  hymn(LIC, 'lic-v2', 1, O1(0)), hymn(LIC, 'lic-v1', 1, O1(1)),
  hymn(PROKS, 'prok', 1, PROK, 'verse'),
  hymn('Aposticha', 'ap-1', 1, AP(0)),
  hymn(TROP, 'troparion-1', 1, TR1),
];
const SAINT = [
  hymn(LIC, 'lic-v3', 4, st(1)), hymn(LIC, 'lic-v2', 4, st(2)), hymn(LIC, 'lic-v1', 4, st(4)),
  dox(LIC, 'lic-glory', GLORY), hymn(LIC, 'lic-glory-hymn', 6, st(0)),
  hymn(TROP, 'troparion-1', 4, trop), hymn(TROP, 'troparion-gm', 4, gm), hymn(TROP, 'troparion-kept', 4, TR1),
];
const RENDERS = {
  'vespers|2025-01-04': TONE1, 'vespers|2025-02-01': TONE1, 'vespers|2025-03-01': TONE1, 'vespers|2026-01-03': TONE1,
  'vespers|2025-01-07': SAINT, 'vespers|2026-01-07': SAINT,
  'vespers|2025-01-11': [hymn(LIC, 'lic-v3', 2, O2(0)), hymn(LIC, 'lic-v2', 2, O2(1)), hymn(LIC, 'lic-v1', 2, O2(2))],
  'vespers|2025-03-08': [hymn(LIC, 'lic-v2', 2, O2(0)), hymn(LIC, 'lic-v1', 2, O2(1))],
  // Addresses no layer can take: a row whose commemoration is gone, a row
  // with no text, a row the base lacks, a node the base lacks.
  'vespers|2025-01-14': [
    hymn(LIC, 'lic-v3', 4, st(1, 999)), hymn(LIC, 'lic-v2', 4, st(3)), hymn(LIC, 'lic-v1', 4, st(7)),
    hymn(TROP, 'troparion-x', 9, NOBASE),
  ],
  'liturgy|2025-01-05': [hymn(TROP, 'troparion-1', 1, TR1)],
};
const render = async (service, date) => RENDERS[`${service}|${date}`] || null;

// Converted Guide files: SYN… placeholders, never real text.
const g = (id, tone, text, type = 'hymn') => ({ id, type, speaker: 'choir', tone, text });
const gd = (id, text) => ({ id, type: 'doxology', speaker: 'choir', text });
const file = (date, sections, service = 'vespers') => ({ rel: `antiochian/${service}/${date}.json`,
  data: { date, jurisdiction: 'antiochian', service, sections } });

const T = {
  o1a: 'SYN alphaword betaword gammaword deltaword epsilonword zetaword',
  o1aEdit: 'SYN alphaword betaword gammaword deltaword epsilonword thetaword',   // a re-edit, on the newest date only
  o1b: 'SYN kappaword lambdaword muword nuword',
  prok: 'SYN weeklyprok refrainword versicleword',
  feastProk: 'SYN festalone differentwords entirely',
  trop: 'SYN troparionword resurrectionword',
  extraTrop: 'SYN stranger hymnword nowhere',
  litia1: 'SYN litiaone wordsome', litia2: 'SYN litiatwo wordother',
  s1: 'SYN saintone holyword', s2: 'SYN sainttwo martyrword', sg: 'SYN saintglory doxaword',
  stTrop: 'SYN sainttroparion apolytikion', ap: 'SYN apostichon onlyfirst',
  orphan: 'SYN orphanrow', notext: 'SYN notextrow', norow: 'SYN norowhymn', nobase: 'SYN nobasenode',
  orphanAdd: 'SYN orphanadded', nowAdd: 'SYN nowadded theotokion', gm: 'SYN generalmenaion martyrfallback',
  add: 'SYN addedhymn antiochianonly', addOnce: 'SYN addedonce singleyear',
  o2a: 'SYN tonetwo firstword', o2b: 'SYN tonetwo secondword', o2c: 'SYN tonetwo thirdword',
};

const tone1File = (date, { o1a = T.o1a, prok = T.prok, extra = false } = {}) => file(date, {
  [LIC]: [g('a', 1, o1a), g('b', 1, T.o1b)],
  [PROKS]: [g('p', 1, prok, 'verse')],
  Aposticha: [g('ap', 1, T.ap)],
  [TROP]: [g('t', 1, T.trop), ...(extra ? [g('x', 8, T.extraTrop)] : [])],
  _note: 'not a section',
  ...(extra ? { Litia: [g('l1', 1, T.litia1), g('l2', 1, T.litia2)] } : {}),
});
const FILES = [
  tone1File('2025-01-04', { extra: true }),
  tone1File('2025-02-01', { prok: T.feastProk }),
  tone1File('2025-03-01'),
  tone1File('2026-01-03', { o1a: T.o1aEdit }),
  // The saint: 2025 sings both stichera, an added hymn and one sung only that
  // year; 2026 leaves the second sticheron out (unsung).
  file('2025-01-07', {
    [LIC]: [g('y', 8, T.addOnce), g('s1', 4, T.s1), g('add', 8, T.add), g('s2', 4, T.s2), gd('gl', GLORY), g('sg', 6, T.sg)],
    [TROP]: [g('t', 4, T.stTrop), g('gm', 4, T.gm), { keep: 'troparion-kept' }],
  }),
  file('2026-01-07', {
    [LIC]: [g('s1', 4, T.s1), g('add', 8, T.add), gd('gl', GLORY), g('sg', 6, T.sg)],
    [TROP]: [g('t', 4, T.stTrop), g('gm', 4, T.gm), { keep: 'troparion-kept' }],
  }),
  file('2025-01-11', { [LIC]: [g('a', 2, T.o2a), g('b', 2, T.o2b), g('c', 2, T.o2c)] }),
  file('2025-03-08', { [LIC]: [g('a', 2, T.o2a), g('b', 2, T.o2b)] }),
  file('2025-01-14', {
    [LIC]: [g('o', 4, T.orphan), g('oa', 8, T.orphanAdd), g('n', 4, T.notext), g('r', 4, T.norow), gd('now', NOW), g('na', 6, T.nowAdd)],
    [TROP]: [g('x', 9, T.nobase)],
  }),
  file('2025-01-05', { [TROP]: [g('t', 1, T.trop)] }, 'liturgy'),
];

/** date → key → [outcome, why] (a key judged twice on one date: the last). */
function outcomes(card) {
  const by = {};
  for (const it of card.items) {
    by[it.date] = by[it.date] || {};
    by[it.date][it.key] = it.why ? [it.outcome, it.why] : [it.outcome];
  }
  return by;
}

describe('The Guide oracle with leave-one-out (GL-130)', () => {
  let card, by;
  before(async () => {
    card = await oracle.runOracle({ files: FILES, render, base, detail: true });
    by = outcomes(card);
  });

  describe('INV-1: each outcome where it is planted', () => {
    it('match: the same text on other dates', () => {
      for (const d of ['2025-01-04', '2025-02-01', '2025-03-01', '2026-01-03']) {
        assert.deepEqual(by[d][key(O1(1))], ['match'], `${d} O1 B`);
        assert.deepEqual(by[d][key(TR1)], ['match'], `${d} troparion`);
      }
      for (const d of ['2025-01-07', '2026-01-07']) {
        assert.deepEqual(by[d][key(st(1))], ['match'], `${d} sticheron 1`);
        assert.deepEqual(by[d][key(st(0))], ['match'], `${d} Glory`);
        assert.deepEqual(by[d][key(trop)], ['match'], `${d} saint troparion`);
        assert.deepEqual(by[d]['add stichera 501 lordICall 1.1'], ['match'], `${d} the added hymn, from the other year`);
      }
      assert.deepEqual(by['2025-01-05'][key(TR1)], ['match'], 'a Liturgy file, served from the Vespers observations');
      assert.deepEqual(by['2025-03-08'][key(O2(0))], ['match'], 'tone 2, the array covered whole by the other eve');
      assert.deepEqual(by['2025-03-08'][key(O2(1))], ['match']);
    });

    it('differs: the layers serve the newest edition of the same hymn', () => {
      // The re-edit was sung on 2026-01-03 only: every other date is served it.
      for (const d of ['2025-01-04', '2025-02-01', '2025-03-01']) assert.deepEqual(by[d][key(O1(0))], ['differs'], d);
    });

    it('wrong-hymn: another hymn in the slot, a hymn with no slot, a section not rendered', () => {
      assert.deepEqual(by['2025-02-01'][key(PROK)], ['wrong-hymn', 'other-hymn'], 'the feast prokeimenon on the weekly slot');
      for (const d of ['2025-01-04', '2025-03-01', '2026-01-03']) assert.deepEqual(by[d][key(PROK)], ['match'], d);
      assert.deepEqual(by['2025-01-04'][`unslotted vespers | ${TROP}`], ['wrong-hymn', 'no-slot']);
      const litia = card.items.filter(i => i.key === 'section vespers | Litia');
      assert.equal(litia.length, 2);
      assert.ok(litia.every(i => i.outcome === 'wrong-hymn' && i.why === 'no-section'));
    });

    it('missing: sung only on D, an array not covered whole without D, no layer holds it', () => {
      assert.deepEqual(by['2025-01-07'][key(st(2))], ['missing', 'sole-source']);
      assert.deepEqual(by['2025-01-07']['add stichera 501 lordICall 0.9'], ['missing', 'sole-source']);
      assert.deepEqual(by['2025-01-11'][key(O2(2))], ['missing', 'sole-source']);
      assert.deepEqual(by['2025-01-11'][key(O2(0))], ['missing', 'array-incomplete'],
        'the other eve covers this hymn, not its whole array');
      assert.deepEqual(by['2025-01-07'][key(gm)], ['missing', 'unlayerable']);
      for (const d of ['2025-01-04', '2025-02-01', '2025-03-01', '2026-01-03']) {
        assert.deepEqual(by[d][key(AP(0))], ['missing', 'array-incomplete'], `${d}: the archive never sings the array's second hymn`);
      }
    });

    it('missing (unresolved): the base cannot hold the address', () => {
      const u = by['2025-01-14'];
      assert.deepEqual(u[key(st(1, 999))], ['missing', 'unresolved'], 'a row whose commemoration is gone');
      assert.deepEqual(u[key(st(3))], ['missing', 'unresolved'], 'a row with no text');
      assert.deepEqual(u[key(st(7))], ['missing', 'unresolved'], 'a row the base lacks');
      assert.deepEqual(u[key(NOBASE)], ['missing', 'unresolved'], 'a node the base lacks');
      assert.deepEqual(u['add stichera 999 lordICall 1.1'], ['missing', 'unresolved'], 'an add to a commemoration that is gone');
      assert.deepEqual(u['add stichera 501 lordICall -1'], ['missing', 'unresolved'], 'an add where the base holds a row');
    });

    it('the reasons are counted', () => {
      assert.deepEqual(card.why['wrong-hymn'], { 'other-hymn': 1, 'no-slot': 1, 'no-section': 2 });
      assert.deepEqual(card.why.missing, { 'sole-source': 3, 'array-incomplete': 6, unlayerable: 2, unresolved: 6 });
    });

    it('the totals add up, every outcome is present', () => {
      const t = card.totals;
      assert.equal(t.hymns, card.items.length);
      assert.equal(t.match + t.differs + t['wrong-hymn'] + t.missing, t.hymns);
      for (const o of oracle.OUTCOMES) assert.ok(t[o] > 0, o);
    });
  });

  describe('INV-2: leave-one-out', () => {
    it('an entry whose only source date is D is missing when D is scored', () => {
      // FALSIFIED BY: editionsWithout returning the editions unchanged.
      for (const [d, k] of [['2025-01-07', key(st(2))], ['2025-01-11', key(O2(2))], ['2025-01-07', 'add stichera 501 lordICall 0.9']]) {
        assert.equal(by[d][k][0], 'missing', `${d} ${k}`);
      }
    });

    it('an edition seen only on D is not served when D is scored', () => {
      // With D in, 2026-01-03's own re-edit is the newest edition: a match.
      assert.deepEqual(by['2026-01-03'][key(O1(0))], ['differs']);
    });

    it('the hymn is re-voted without D: a tie left by D\'s absence is ambiguous (missing)', () => {
      const k = key(TR1);
      const pairs = new Map([[k, { addr: fill.addressOf(TR1), obs: [
        { date: '2025-01-04', text: 'SYN first hymn alphaword betaword' },
        { date: '2025-02-01', text: 'SYN second hymn gammaword deltaword' },
        { date: '2025-03-01', text: 'SYN first hymn alphaword betaword' },
      ] }]]);
      const engine = oracle.makeEngine({ pairs, adds: new Map(), base });
      assert.deepEqual(engine.slot(k, '2025-03-01'), { why: 'ambiguous' }, 'one date each: nothing would be written');
      assert.match(engine.slot(k, '2025-02-01').text, /first hymn/, 'the memo is per date');
      assert.deepEqual(engine.slot(k, '2025-01-04'), { why: 'ambiguous' });
      assert.match(engine.slot(k, '2025-09-09').text, /first hymn/, 'a date the address never saw: every observation votes');
    });

    it('editionsWithout drops D, keeps the other dates and re-sorts newest first', () => {
      const eds = fill.editionsOf([
        { date: '2025-01-01', text: 'x one' }, { date: '2026-01-01', text: 'x two' }, { date: '2024-01-01', text: 'x two' },
      ]);
      assert.equal(eds[0].latest, '2026-01-01');
      const out = oracle.editionsWithout(eds, '2026-01-01');
      assert.deepEqual(out.map(e => [e.latest, e.dates]), [['2025-01-01', ['2025-01-01']], ['2024-01-01', ['2024-01-01']]]);
      assert.equal(oracle.editionsWithout(fill.editionsOf([{ date: '2025-01-01', text: 'y' }]), '2025-01-01').length, 0);
    });

    it('editionsWithout orders by the latest date left, then sha256 (editionsOf\'s order)', () => {
      // Texts whose sha256 order is the reverse of their date order.
      let older, newer;
      for (let k = 0; !older; k++) {
        const a = `z older ${k}`, b = `z newer ${k}`;
        if (sha(b) > sha(a)) { older = a; newer = b; }
      }
      const eds = fill.editionsOf([
        { date: '2025-01-01', text: older }, { date: '2025-06-01', text: newer }, { date: '2026-01-01', text: older },
      ]);
      assert.deepEqual(oracle.editionsWithout(eds, '2026-01-01').map(e => e.text), [newer, older], 'newest first');
      // A tie on the latest date left: sha256 ascending.
      let lo, hi;
      for (let k = 0; !lo; k++) {
        const a = `t one ${k}`, b = `t two ${k}`;
        if (sha(a) < sha(b)) { lo = a; hi = b; }
      }
      const tie = fill.editionsOf([{ date: '2025-01-01', text: lo }, { date: '2025-01-01', text: hi }, { date: '2025-02-01', text: hi }]);
      assert.equal(tie[0].text, hi);
      assert.deepEqual(oracle.editionsWithout(tie, '2025-02-01').map(e => e.text), [lo, hi]);
    });
  });

  describe('INV-3: the scorecard', () => {
    it('per service and season, a Vespers file in the season of the day it sings', () => {
      // Pascha 2025 is Apr 20: Mar 1 eve sings Forgiveness Sunday (pre-Lent),
      // Mar 8 eve the first Sunday of Lent.
      assert.equal(oracle.seasonOf('2025-03-01', 'vespers'), 'preLenten');
      assert.equal(oracle.seasonOf('2025-03-08', 'vespers'), 'greatLent');
      assert.equal(oracle.seasonOf('2025-04-19', 'vespers'), 'brightWeek');
      assert.equal(oracle.seasonOf('2025-04-19', 'litia'), 'brightWeek');
      assert.equal(oracle.seasonOf('2025-04-19', 'liturgy'), 'holyWeek');
      const rows = Object.fromEntries(card.byService.map(r => [`${r.service}|${r.season}`, r]));
      assert.deepEqual(card.byService.map(r => `${r.service}|${r.season}`),
        ['liturgy|ordinaryTime', 'vespers|greatLent', 'vespers|ordinaryTime', 'vespers|preLenten'], 'by service, then season');
      assert.equal(rows['liturgy|ordinaryTime'].files, 1);
      assert.equal(rows['vespers|preLenten'].files, 1);
      assert.equal(rows['vespers|greatLent'].files, 1);
      assert.equal(rows['vespers|ordinaryTime'].files, FILES.length - 3);
      const sum = (o) => card.byService.reduce((n, r) => n + r[o], 0);
      for (const o of [...oracle.OUTCOMES, 'hymns', 'unsung']) assert.equal(sum(o), card.totals[o], o);
      const pre = rows['vespers|preLenten'];
      assert.equal(pre.matchOrDiffers, Math.round(((pre.match + pre.differs) / pre.hymns) * 1000) / 10);
    });

    it('worst addresses first: wrong hymns, then gaps, other editions, unsung slots, then by key', () => {
      const a = card.addresses;
      assert.equal(a[0].key, 'section vespers | Litia');
      const rank = (x) => [-x['wrong-hymn'], -x.missing, -x.differs, -x.unsung];
      for (let i = 1; i < a.length; i++) {
        const p = rank(a[i - 1]), c = rank(a[i]);
        const k = p.findIndex((v, j) => v !== c[j]);
        assert.ok(k >= 0 ? p[k] < c[k] : a[i - 1].key < a[i].key, `${a[i - 1].key} before ${a[i].key}`);
      }
      // Each address once, its outcomes summed over the dates.
      assert.equal(new Set(a.map(x => x.key)).size, a.length);
      const prok = a.find(x => x.key === key(PROK));
      assert.deepEqual([prok['wrong-hymn'], prok.match, prok.dates], [1, 3, 4]);
      const firstMissingOnly = a.findIndex(x => x['wrong-hymn'] === 0 && x.missing > 0);
      const firstClean = a.findIndex(x => x['wrong-hymn'] === 0 && x.missing === 0);
      assert.ok(firstMissingOnly >= 0 && firstMissingOnly < firstClean);
    });

    it('unsung render slots are counted apart; kept blocks are not scored', () => {
      const s2 = card.addresses.find(x => x.key === key(st(2)));
      assert.deepEqual([s2.unsung, s2.missing], [1, 1], 'the 2026 saint leaves sticheron 2 out; 2025 sang it alone');
      const s4 = card.addresses.find(x => x.key === key(st(4)));
      assert.deepEqual([s4.unsung, s4.match + s4.missing], [2, 0], 'sticheron 4 is never sung');
      assert.equal(card.totals.unsung, 3);
      assert.ok(!card.items.some(i => i.key === key(TR1) && i.date.endsWith('-01-07')), 'the kept troparion is not scored');
    });

    it('--since scores only later files; the layers still come from every file', async () => {
      const c = await oracle.runOracle({ files: FILES, render, base, since: '2026-01-01', detail: true });
      assert.deepEqual([...new Set(c.items.map(i => i.date))].sort(), ['2026-01-03', '2026-01-07']);
      assert.equal(c.skippedBySince, FILES.length - 2);
      const b = outcomes(c);
      assert.deepEqual(b['2026-01-07'][key(st(1))], ['match'], 'served from 2025');
    });

    it('a file the engine cannot render is listed, not scored', async () => {
      const c = await oracle.runOracle({ files: [...FILES, file('2025-06-01', { [LIC]: [g('a', 1, T.o1b)] })], render, base });
      assert.deepEqual(c.unrendered.map(u => u.date), ['2025-06-01']);
      assert.equal(c.totals.files, FILES.length);
      assert.equal('items' in c, false, 'per-item detail only on request');
    });
  });

  describe('INV-4: keys and counts only', () => {
    it('no Guide text in the scorecard or the summary', () => {
      const out = JSON.stringify(card) + oracle.summary(card, { top: 1000 });
      assert.doesNotMatch(out, /SYN/);
      for (const t of Object.values(T)) assert.ok(!out.includes(t));
      assert.match(oracle.summary(card), /wrong-hymn/);
    });
  });

  describe('INV-5: the model is the real layered render', () => {
    const ENV = ['PRIVATE_VARIABLE_SOURCES_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
    const D = '2026-12-19', OTHER = '2026-10-24';     // two Saturdays, 56 days apart: the same tone
    const SECTIONS = [LIC, PROKS, 'Aposticha', TROP];
    let saved, renderReal, out, guide, pre;
    const placeholder = new Map();
    const invalidate = () => {
      require(path.join(ROOT, 'server-lib', 'sources', 'menaion-overrides')).invalidateMenaionLayers();
      require(path.join(ROOT, 'server-lib', 'sources', 'variable-source-overlay')).invalidateVariableSourceOverlay();
      require(path.join(ROOT, 'server-lib', 'sources', 'octoechos-overlay')).invalidateOctoechosOverlay();
    };
    const guideFile = (date, blocks) => {
      const sections = {};
      let n = 0;
      for (const b of blocks) {
        if (!SECTIONS.includes(b.section)) continue;
        sections[b.section] = sections[b.section] || [];
        if (b.type === 'doxology') { sections[b.section].push(gd(`d-${n++}`, b.text)); continue; }
        if (!b.src || !['hymn', 'verse'].includes(b.type)) continue;
        const k = key(b.src);
        if (!placeholder.has(k)) placeholder.set(k, `GL130 SYNTHETIC PLACEHOLDER ${placeholder.size}`);
        sections[b.section].push({ id: `j-${n++}`, type: b.type, tone: b.tone, text: placeholder.get(k) });
      }
      return { rel: `antiochian/vespers/${date}.json`, data: { date, jurisdiction: 'antiochian', service: 'vespers', sections } };
    };
    before(async () => {
      saved = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
      renderReal = fill.makeRenderer({ layer: 'antiochian' });
      pre = await renderReal('vespers', D);
      const other = await renderReal('vespers', OTHER);
      assert.ok(Array.isArray(pre) && Array.isArray(other), 'both eves render');
      guide = [guideFile(OTHER, other), guideFile(D, pre)];
      out = fs.mkdtempSync(path.join(os.tmpdir(), 'gl130-e2e-'));
    });
    after(() => {
      renderReal?.dispose();
      for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
      invalidate();
      if (out) fs.rmSync(out, { recursive: true, force: true });
    });

    it('match where the layers from the other date sing the Guide text at the block, missing where base text stays', async () => {
      const realBase = fill.makeBase();
      let c, filled;
      try {
        c = await oracle.runOracle({ files: guide, render: renderReal, base: realBase, detail: true });
        // The layers as fill-layers writes them from every date but D.
        filled = await fill.fillLayers({ files: guide.filter(f => f.data.date !== D), render: renderReal, base: realBase });
      } finally { realBase.close(); }
      fill.writeLayers(filled, out, { layer: 'antiochian' });

      process.env.PRIVATE_VARIABLE_SOURCES_DIR = out;
      invalidate();
      renderReal.clear();
      const post = await renderReal('vespers', D);
      const byId = new Map(post.map(b => [b.id, b]));
      const textAt = (k) => {        // the layered render's text at the first block of D that addressed k
        const b = pre.find(x => x.src && SECTIONS.includes(x.section) && key(x.src) === k);
        const a = b && byId.get(b.id);
        return a ? a.text.replace(/\s+/g, ' ').trim().toUpperCase() : null;
      };
      const judged = c.items.filter(i => i.date === D);
      const tally = { match: 0, missing: 0 };
      for (const it of judged) {
        assert.ok(it.outcome === 'match' || it.outcome === 'missing', `${it.key}: ${it.outcome} ${it.why || ''}`);
        tally[it.outcome]++;
        const sung = textAt(it.key);
        if (it.outcome === 'match') assert.equal(sung, placeholder.get(it.key).toUpperCase(), `${it.key} matches: the layered render sings it`);
        else assert.notEqual(sung, placeholder.get(it.key).toUpperCase(), `${it.key} missing (${it.why}): the layered render does not`);
      }
      assert.ok(tally.match >= 3, `shared Octoechos/prokeimenon slots match: ${JSON.stringify(tally)}`);
      assert.ok(tally.missing >= 3, `D's own Menaion rows are missing: ${JSON.stringify(tally)}`);
      assert.ok(judged.some(i => i.why === 'sole-source'));
    });

    it('the CLI: usage, the scorecard, no text printed', () => {
      const { spawnSync } = require('node:child_process');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl130-cli-'));
      try {
        const conv = path.join(tmp, 'converted');
        fs.mkdirSync(path.join(conv, 'antiochian', 'vespers'), { recursive: true });
        for (const f of guide) fs.writeFileSync(path.join(conv, f.rel), JSON.stringify(f.data));
        const env = { ...process.env };
        for (const k of ENV) delete env[k];
        const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'oracle.js'), ...a],
          { cwd: ROOT, env, encoding: 'utf8', timeout: 120000 });
        assert.equal(run().status, 2, 'no converted dir: usage');
        assert.equal(run(conv, '--since', 'soon').status, 2);
        assert.equal(run(conv, '--top', '-1').status, 2);
        assert.equal(run(conv, '--top', 'x').status, 2);
        assert.equal(run(conv, '--layer', 'a/b').status, 2);
        const plain = run(conv);
        assert.equal(plain.status, 0, plain.stderr);
        assert.doesNotMatch(plain.stdout + plain.stderr, /PLACEHOLDER/);
        const report = path.join(tmp, 'card.json');
        const r = run(conv, '--report', report, '--top', '5', '--since', '2026-10-01');
        assert.equal(r.status, 0, r.stderr);
        assert.match(r.stdout, /files scored 2, Guide hymns \d+: match \d+/);
        assert.match(r.stdout, /vespers\s+ordinaryTime/);
        assert.doesNotMatch(r.stdout + r.stderr, /PLACEHOLDER/);
        const card2 = JSON.parse(fs.readFileSync(report, 'utf8'));
        assert.doesNotMatch(JSON.stringify(card2), /PLACEHOLDER/);
        assert.ok(card2.totals.match > 0 && card2.totals.missing > 0);
        assert.deepEqual(card2.window, { since: '2026-10-01', through: '2026-12-19' }, 'no years: the gate refuses it (GL-131)');
        // --window-years: the last n archived years, recorded for the
        // server's corpus gate (GL-131).
        assert.equal(run(conv, '--window-years', '0').status, 2);
        assert.equal(run(conv, '--window-years', '2', '--since', '2026-10-01').status, 2, 'one or the other');
        const w = run(conv, '--report', report, '--window-years', '2');
        assert.equal(w.status, 0, w.stderr);
        assert.match(w.stdout, /window: the last 2 archived years, since 2024-12-19/);
        assert.deepEqual(JSON.parse(fs.readFileSync(report, 'utf8')).window,
          { since: '2024-12-19', through: '2026-12-19', years: 2 });
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    });
  });
});
