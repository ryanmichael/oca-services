'use strict';

/**
 * Contract (GL-096): the Antiochian Little Compline of the Lenten evenings,
 * one ORDER file per evening, converted from the Guide's file for it
 * (scripts/lib/antiochian-little-compline.js) and served by
 * /api/order/littleCompline (GL-148). Pinned BY POSITION, for 2027 (Pascha
 * 2027-05-02):
 *
 *   LC-1  The date, from Pascha: Fridays 03-19, 03-26, 04-02, 04-09, 04-16;
 *         the 5th Monday, Wednesday, Thursday 04-12, 04-14, 04-15; Lazarus
 *         eve 04-23. The 1-4 file needs --friday or --date; an evening the
 *         file does not serve is refused.
 *   LC-2  Fridays 1-4: the Akathist canon (Odes 1, 3-9), then THAT Friday's
 *         stasis and no other, its six stanzas, the kontakion after it; the
 *         stasis's cross-reference to the kontakion gone. The kontakion after
 *         the Trisagion: St Theodore's (Friday 1), the Martyrs' (2-4), the
 *         Forefeast's on March 23.
 *   LC-3  The Gospel: on Friday 1 only, in its section, after the
 *         "TO BE READ" rubric, in the KJV's words for the reference its
 *         announcement prints; no Guide word. The Guardian Angel prayer on
 *         Fridays 2-4 only, which drop the Gospel and its first-week rubrics.
 *   LC-4  The position check fails: the wrong Friday's stasis, a Gospel on
 *         the second Friday, two stases on one of the first four Fridays, the
 *         fifth Friday's parts out of order, a wrong date, a split canon, the
 *         Life out of place, a canon not Lazarus's.
 *   LC-5  Friday 5: stasis 1, Odes 1 and 3, stasis 2, Odes 4-6, stasis 3,
 *         Odes 7-9, stasis 4 (with the first oikos again), as printed; the
 *         Forefeast's kontakion on March 23, "otherwise" the apolytikion. The
 *         5th week: Odes One to Nine, the Life of St Mary in two parts (after
 *         Odes Three and Six), the evening's theotokion. Lazarus eve: its
 *         own canon, Odes One to Nine.
 *   LC-6  Refusals: a missing stasis, a stasis headed for another Friday, a
 *         missing anchor, an announcement with no reference, a Gospel that
 *         is not its reference, an unknown heading, a 5th Friday printed out
 *         of order. The CLI writes no file then; given the 1-4 file and only
 *         --year it writes the four Fridays.
 *   LC-7  Served: with the files in a temporary store, the route answers 200
 *         with stillOca [] on each evening, the day list offers it on those
 *         evenings and not on the Saturdays after, OCA and Tyler get 404
 *         other-jurisdiction.
 *   LC-8  corpus-run knows the kind (LCOMPLINE), and its leak check finds the
 *         printed Gospel past the "**TO BE READ**" line and fails a converter
 *         that keeps it. The catalog finds it by "akathist" and "salutations".
 *   LC-9  little-compline-check.js (the reviewer's check on the real files)
 *         on a synthetic folder: every evening, by position, served; its
 *         usage errors; two files for one evening fail.
 *
 * Synthetic text only (test/fixtures/antiochian/little-compline-files.js).
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));
const { checkPropers } = require(path.join(ROOT, 'scripts', 'antiochian-check'));
const LC = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-little-compline'));
const { kindOf, scriptureLeak } = require(path.join(ROOT, 'scripts', 'antiochian', 'corpus-run'));
const { readRtf } = require(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs'));
const { SERVICE_CATALOG } = require(path.join(ROOT, 'server-lib', 'search', 'service-catalog'));
const F = require('../fixtures/antiochian/little-compline-files');

const YEAR = 2027;
const FRIDAYS = { 1: '2027-03-19', 2: '2027-03-26', 3: '2027-04-02', 4: '2027-04-09', 5: '2027-04-16' };
const FIFTH = { monday: '2027-04-12', wednesday: '2027-04-14', thursday: '2027-04-15' };
const LAZARUS = '2027-04-23';

const fri = (n, { year = YEAR, date, file = {} } = {}) =>
  toPropers(F.akathist14(file), F.NAME.akathist14, { ...(year ? { year } : {}), ...(date ? { date } : { friday: n }) });
const fri5 = ({ year = YEAR, date, file = {} } = {}) => toPropers(F.akathist5(file), F.NAME.akathist5, { year, ...(date ? { date } : {}) });
const week5 = (day, opts = {}) => toPropers(F.greatCanon(day, opts), F.NAME[day], { year: YEAR });
const laz = (file = {}) => toPropers(F.lazarus(file), F.NAME.lazarus, { year: YEAR });
const names = (o) => o.sections.map(s => s.name);
const blocksOf = (o) => o.sections.flatMap(s => s.blocks.map(b => ({ ...b, section: s.name })));
const texts = (o) => blocksOf(o).map(b => b.text).join('\n');
const clone = (x) => JSON.parse(JSON.stringify(x));
const idx = (o, name) => names(o).indexOf(name);
/** A year whose Friday N of Great Lent falls on March 23. */
const yearWithFriday = (n) => { for (let y = 2020; y < 2200; y++) if (LC.lentFriday(n, y).endsWith('-03-23')) return y; return null; };

describe('Antiochian Little Compline: the date (GL-096)', () => {
  it('LC-1: every evening from Pascha; the 1-4 file needs its Friday; other evenings refused', () => {
    for (const n of [1, 2, 3, 4]) assert.equal(fri(n).date, FRIDAYS[n]);
    assert.equal(fri5().date, FRIDAYS[5]);
    for (const d of Object.keys(FIFTH)) assert.equal(week5(d).date, FIFTH[d]);
    assert.equal(laz().date, LAZARUS);
    // 2026 (Pascha 04-12), as the ticket lists it.
    assert.deepEqual([1, 2, 3, 4, 5].map(n => LC.lentFriday(n, 2026)), ['2026-02-27', '2026-03-06', '2026-03-13', '2026-03-20', '2026-03-27']);
    assert.deepEqual(['monday', 'wednesday', 'thursday'].map(d => LC.fifthWeekDay(d, 2026)), ['2026-03-23', '2026-03-25', '2026-03-26']);
    assert.equal(LC.lazarusEve(2026), '2026-04-03');
    // Every Friday is a Friday, the 5th week days are theirs, Lazarus eve is the day before Lazarus Saturday (Pascha − 8).
    for (let y = 2020; y <= 2040; y++) {
      for (const n of [1, 2, 3, 4, 5]) assert.equal(new Date(`${LC.lentFriday(n, y)}T12:00:00Z`).getUTCDay(), 5, `${y} Friday ${n}`);
      assert.deepEqual(['monday', 'wednesday', 'thursday'].map(d => new Date(`${LC.fifthWeekDay(d, y)}T12:00:00Z`).getUTCDay()), [1, 3, 4]);
      assert.equal(new Date(`${LC.lazarusEve(y)}T12:00:00Z`).getUTCDay(), 5);
      assert.equal(LC.lentFriday(5, y) < LC.fifthWeekDay('thursday', y), false, 'the 5th Friday follows the 5th Thursday');
    }
    // --date picks the Friday; an evening the file does not serve is refused.
    assert.equal(fri(null, { year: null, date: FRIDAYS[3] }).evening.friday, 3);
    assert.throws(() => fri(null, { year: null, date: FRIDAYS[5] }), /is not Friday 1 of Great Lent or Friday 2/);
    assert.throws(() => toPropers(F.akathist14(), F.NAME.akathist14, { year: YEAR }), /serves 4 evenings.*--friday N/);
    assert.throws(() => toPropers(F.akathist14(), F.NAME.akathist14, { year: YEAR, friday: 5 }), /--friday 5: this file serves Friday 1, 2, 3, 4/);
    assert.throws(() => fri5({ year: null, date: FRIDAYS[4] }), /is not Friday 5 of Great Lent/);
    assert.throws(() => toPropers(F.greatCanon('monday'), F.NAME.monday, { date: FIFTH.wednesday }), /is not the Monday of the fifth week/);
    assert.throws(() => toPropers(F.lazarus(), F.NAME.lazarus, { date: '2027-04-24' }), /is not the Friday evening before Lazarus Saturday/);
    assert.throws(() => toPropers(F.lazarus(), F.NAME.lazarus, {}), /carries no year/);
    // runsFor: the 1-4 file once per Friday, unless one is named.
    assert.deepEqual(LC.runsFor(F.NAME.akathist14), [1, 2, 3, 4].map(friday => ({ friday })));
    assert.deepEqual(LC.runsFor(F.NAME.akathist14, { friday: 2 }), [{}]);
    assert.deepEqual(LC.runsFor(F.NAME.akathist14, { date: FRIDAYS[2] }), [{}]);
    assert.deepEqual(LC.runsFor(F.NAME.akathist5), [{}]);
    assert.deepEqual(LC.runsFor('Bilingual Great Compline.rtf'), []);
    // The names.
    assert.deepEqual(LC.variantOf('Bilingual Little Compline Fifth MON'), { kind: 'greatCanon', day: 'monday' });
    assert.deepEqual(LC.variantOf('Bilingual Laz Sat COMPLINE'), { kind: 'lazarus' });
    assert.equal(LC.variantOf('Little Compline Akathist Bilingual 5'), null, 'the PDF-only bilingual edition is not read');
    assert.equal(LC.variantOf('Bilingual Great Compline'), null);
  });
});

describe('Antiochian Little Compline: Fridays 1-4 (GL-096)', () => {
  it('LC-2: the canon, then THAT Friday\'s stasis and no other, then the kontakion', () => {
    for (const n of [1, 2, 3, 4]) {
      const o = fri(n);
      assert.equal(LC.shapeOf(o), `O1 O3 O4 O5 O6 O7 O8 O9 S${n}`, `Friday ${n}`);
      const ns = names(o);
      const canon = idx(o, 'The Canon of the Akathist');
      const stasis = ns.findIndex(x => /Stasis$/.test(x));
      assert.deepEqual(ns.slice(canon, canon + 9), ['The Canon of the Akathist', 'Ode One', 'Ode Three', 'Ode Four', 'Ode Five', 'Ode Six', 'Ode Seven', 'Ode Eight', 'Ode Nine']);
      assert.equal(ns[canon + 9], 'Kontakion for the Annunciation', 'the kontakion after the canon');
      assert.equal(stasis, canon + 10, 'the stasis directly after it');
      assert.equal(o.sections[stasis].stasis, n);
      // Its six stanzas, numbered 6n-5 … 6n, then the kontakion.
      const first = 6 * (n - 1) + 1;
      assert.deepEqual(ns.slice(stasis + 1, stasis + 7), [0, 1, 2, 3, 4, 5].map(k => `${(first + k) % 2 ? 'Oikos' : 'Kontakion'} ${first + k}`));
      assert.ok(o.sections.slice(stasis, stasis + 7).every(s => s.stasis === n));
      assert.equal(ns[stasis + 7], 'Kontakion for the Annunciation (2)');
      assert.ok(!o.sections[stasis + 7].stasis, 'the closing kontakion is no part of the stasis');
      // No other stasis's word, no cross-reference.
      const all = texts(o);
      for (const k of [1, 2, 3, 4].filter(x => x !== n)) assert.ok(!all.includes(`stasis ${k} `), `Friday ${n}: stasis ${k}'s text`);
      assert.ok(!/This concludes/.test(all), 'the cross-reference is dropped');
      // Who speaks: the priest's stanza, its "Hail" line his too, the choir's refrain.
      const oikos = o.sections[stasis + 1].blocks;
      assert.deepEqual(oikos.map(b => [b.type, b.speaker]), [['prayer', 'priest'], ['prayer', 'priest'], ['response', 'choir']]);
      // The canon's troparia, in Tone 4, with the refrain as a verse.
      const odeOne = o.sections[canon + 1].blocks;
      assert.deepEqual(odeOne.map(b => b.type), ['hymn', 'verse', 'hymn', 'doxology', 'hymn', 'doxology', 'hymn']);
      assert.ok(odeOne.filter(b => b.type === 'hymn').every(b => b.tone === 4 && b.speaker === 'choir'));
      // The canon's list rubric is a rubric, not a refrain.
      assert.equal(o.sections[canon + 8].blocks.at(-1).type, 'rubric');
      // The file's title lines (one naming the canon) are dropped; the psalm is the reader's.
      assert.deepEqual(o.dropped[0], { why: 'the file\'s title lines (the order has its own title)', paragraphs: 2 });
      assert.ok(!/Synthetic Office|Instructions/.test(all), 'no title line is a block');
      assert.deepEqual(o.sections[idx(o, 'Psalm 50')].blocks.map(b => [b.type, b.speaker]), [['prayer', 'reader']]);
      assert.equal(o.dropped.filter(d => /cross-reference/.test(d.why)).length, n < 4 ? 1 : 0, `Friday ${n}: the cross-reference`);
      assert.deepEqual(LC.checkLittleCompline(o), []);
      assert.deepEqual(checkPropers(o).errors, []);
    }
  });

  it('LC-2: the kontakion after the Trisagion: St Theodore\'s, the Martyrs\', the Forefeast\'s on March 23', () => {
    const after = (o) => names(o)[idx(o, 'The Trisagion Prayers') + 1];
    assert.equal(after(fri(1)), 'Kontakion of St. Synthetic the Soldier');
    for (const n of [2, 3, 4]) assert.equal(after(fri(n)), 'Kontakion of the Martyrs');
    for (const n of [1, 2, 3, 4]) {
      const o = fri(n);
      assert.equal(names(o)[idx(o, 'The Trisagion Prayers') + 2], LC.AFTER_KONTAKION, 'what follows the kontakion is its own section');
      assert.equal(o.sections[idx(o, LC.AFTER_KONTAKION)].blocks[0].text, F.S('lord have mercy forty'));
      assert.equal(names(o).filter(x => /^Kontakion of (St\.|the Martyrs|the Forefeast)/.test(x)).length, 1, 'one kontakion kept');
      assert.ok(!texts(o).includes(F.S('choice')), 'the choice rubrics are dropped');
    }
    // A year whose Friday 2 is March 23: the Forefeast's, in place of the Martyrs'.
    const y = yearWithFriday(2);
    assert.ok(y, 'some year has its second Friday on March 23');
    const o = fri(2, { year: y });
    assert.equal(o.date, `${y}-03-23`);
    assert.equal(after(o), 'Kontakion of the Forefeast of the Annunciation');
    assert.deepEqual(o.choices.map(c => c.kept), ['march23']);
    // A file that does not print the March 23 option is refused (every option is the Guide's).
    assert.throws(() => fri(1, { file: { omit: ['march23'] } }), /the rubric "march23" is printed 0 times/);
  });
});

describe('Antiochian Little Compline: the Gospel (GL-096)', () => {
  it('LC-3: on Friday 1 only, after "TO BE READ", in the KJV\'s words; the Guardian Angel prayer on the others', () => {
    const o = fri(1);
    const g = o.sections.find(s => s.name === LC.GOSPEL_SECTION);
    assert.ok(g, 'the Compline Gospel section');
    const at = g.blocks.findIndex(b => b.text === 'TO BE READ FROM THE HOLY DOORS');
    assert.ok(at > 0, 'the emphasised line is a rubric, its asterisks gone');
    assert.equal(g.blocks[at].type, 'rubric');
    const text = g.blocks[at + 1];
    assert.equal(text.text, F.kjv(F.GOSPEL.book, F.GOSPEL.ref), 'the KJV\'s words, directly after the rubric');
    assert.deepEqual([text.label, text.speaker], ['King James Version', 'priest']);
    assert.equal(g.blocks[at + 2].text, F.S('glory after the gospel'), 'then the answer');
    assert.deepEqual(o.scripture.readings.map(r => [r.book, r.ref, r.section]), [[F.GOSPEL.book, F.GOSPEL.ref, LC.GOSPEL_SECTION]]);
    assert.ok(!texts(o).includes(F.GUIDE_MARK), 'no Guide word survives');
    assert.equal(blocksOf(o).filter(b => b.label === 'King James Version').length, 1);
    assert.ok(!names(o).includes('Prayer to Our Guardian Angel'), 'Friday 1: no Guardian Angel prayer (a Gospel is read)');
    assert.equal(names(o)[idx(o, LC.GOSPEL_SECTION) + 1], 'The Dismissal');
    assert.equal(o.sections[idx(o, 'The Dismissal')].blocks.length, 2);
    assert.equal(blocksOf(o).filter(b => /^In the first week/.test(b.text)).length, 2, 'the first-week rubrics kept');
    assert.equal(blocksOf(o).find(b => b.text === F.S('standing on the solea')).section, LC.GOSPEL_SECTION,
      'the rubric after the Guardian Angel prayer stays');
    const bare = fri(1, { file: { v: ['noSolea'] } });
    assert.deepEqual(names(bare).slice(-3), [LC.GOSPEL_SECTION, 'The Dismissal', 'Theotokion, Tone 3'], 'the drop stops at the next heading');
    for (const n of [2, 3, 4]) {
      const x = fri(n);
      assert.ok(!names(x).includes(LC.GOSPEL_SECTION), `Friday ${n}: no Gospel section`);
      assert.deepEqual(x.scripture.readings, []);
      assert.equal(blocksOf(x).filter(b => b.label === 'King James Version').length, 0);
      assert.ok(!/GUIDE GOSPEL|the Holy Gospel according/.test(texts(x)), `Friday ${n}: no Gospel words`);
      assert.ok(!blocksOf(x).some(b => /^In the first week/.test(b.text)), 'no first-week rubric');
      const gi = idx(x, 'Prayer to Our Guardian Angel');
      assert.ok(gi > 0 && names(x)[gi + 1] === 'The Dismissal', `Friday ${n}: the Guardian Angel prayer before the Dismissal`);
    }
  });
});

describe('Antiochian Little Compline: the position check (GL-096)', () => {
  const sec = (o, name) => o.sections.find(s => s.name === name);
  it('LC-4: the wrong Friday\'s stasis fails', () => {
    const o = clone(fri(2));
    for (const s of o.sections) if (s.stasis === 2) s.stasis = 3;
    assert.ok(LC.checkLittleCompline(o).some(e => /"O1 O3 O4 O5 O6 O7 O8 O9 S3" \("O1 O3 O4 O5 O6 O7 O8 O9 S2" expected\)/.test(e)));
    assert.ok(LC.checkLittleCompline(o).some(e => /stasis headings 3 \(2 expected\)/.test(e)));
  });

  it('LC-4: a Gospel on the second Friday fails', () => {
    const o = clone(fri(2));
    const gospel = clone(sec(fri(1), LC.GOSPEL_SECTION));
    o.sections.splice(idx(o, 'The Dismissal'), 0, gospel);
    const errs = LC.checkLittleCompline(o);
    assert.ok(errs.includes('1 Gospel texts (none expected)'), errs.join('; '));
    assert.ok(errs.includes('a Compline Gospel section on an evening with no Gospel'));
    // Only the reading recorded, no block: still caught.
    const r = clone(fri(2));
    r.scripture.readings = clone(fri(1).scripture.readings);
    assert.deepEqual(LC.checkLittleCompline(r), ['1 readings recorded (none expected)']);
    // And Friday 1 without one.
    const g = clone(fri(1));
    g.sections = g.sections.filter(s => s.name !== LC.GOSPEL_SECTION);
    assert.ok(LC.checkLittleCompline(g).includes('0 Gospel texts (one expected)'));
    const moved = clone(fri(1));
    const kjv = sec(moved, LC.GOSPEL_SECTION).blocks.find(b => b.label === 'King James Version');
    sec(moved, 'The Dismissal').blocks.push(kjv);
    sec(moved, LC.GOSPEL_SECTION).blocks = sec(moved, LC.GOSPEL_SECTION).blocks.filter(b => b !== kjv && b.label !== 'King James Version');
    assert.deepEqual(LC.checkLittleCompline(moved), ['the Gospel text is not in the Compline Gospel section']);
  });

  it('LC-4: two stases on one of the first four Fridays fail', () => {
    const o = clone(fri(1));
    const other = clone(fri(2));
    const at = (x) => x.sections.findIndex(s => s.stasis);
    const s2 = other.sections.filter(s => s.stasis === 2);
    o.sections.splice(at(o) + 7, 0, ...s2);
    const errs = LC.checkLittleCompline(o);
    assert.ok(errs.some(e => /"O1 O3 O4 O5 O6 O7 O8 O9 S1 S2"/.test(e)), errs.join('; '));
    assert.ok(errs.includes('stasis headings 1, 2 (1 expected)'));
    // The stasis BEFORE the canon fails too (the canon first).
    const early = clone(fri(3));
    const st = early.sections.filter(s => s.stasis === 3);
    early.sections = early.sections.filter(s => s.stasis !== 3);
    early.sections.splice(idx(early, 'The Canon of the Akathist'), 0, ...st);
    assert.ok(LC.checkLittleCompline(early).some(e => /"S3 O1 O3/.test(e)));
    // A stasis short of its six stanzas.
    const short = clone(fri(4));
    short.sections = short.sections.filter(s => s.name !== 'Oikos 21');
    assert.deepEqual(LC.checkLittleCompline(short), ['stasis 4: 5 stanzas (six expected)']);
    // On the fifth Friday each stasis is counted on its own.
    const short5 = clone(fri5());
    short5.sections = short5.sections.filter(s => s.name !== 'Oikos 9');
    assert.deepEqual(LC.checkLittleCompline(short5), ['stasis 2: 5 stanzas (six expected)']);
  });

  it('LC-4: the fifth Friday\'s parts out of order fail', () => {
    const o = clone(fri5());
    assert.deepEqual(LC.checkLittleCompline(o), []);
    // Swap the second stasis and the odes after it.
    const s2 = o.sections.filter(s => s.stasis === 2);
    o.sections = o.sections.filter(s => s.stasis !== 2);
    o.sections.splice(idx(o, 'Kontakion for the Akathist Hymn (2)'), 0, ...s2);
    const errs = LC.checkLittleCompline(o);
    assert.ok(errs.some(e => /"S1 O1 O3 O4 O5 O6 S2 S3/.test(e)), errs.join('; '));
    // One canon heading dropped: two canons where three are printed.
    const two = clone(fri5());
    two.sections.filter(s => s.canon?.segment === 3).forEach(s => { s.canon.segment = 2; });
    two.sections.splice(idx(two, 'The Canon of the Akathist (3)'), 1);
    assert.ok(LC.checkLittleCompline(two).some(e => /canon 2 is split/.test(e)));
    assert.ok(LC.checkLittleCompline(two).includes('2 canon headings (3 expected)'));
  });

  it('LC-4: a wrong date, a split canon, the Life out of place, another canon on Lazarus eve fail', () => {
    const d = clone(fri(1));
    d.date = FRIDAYS[2];
    assert.deepEqual(LC.checkLittleCompline(d), [`${FRIDAYS[2]} is not Friday 1 of Great Lent`]);
    const bad = clone(fri(1));
    bad.date = 'soon';
    assert.ok(LC.checkLittleCompline(bad)[0].startsWith('soon is not'));
    assert.deepEqual(LC.checkLittleCompline({ ...clone(fri(1)), evening: { kind: 'akathist', friday: 6 } }).length, 1);
    assert.match(LC.checkLittleCompline({ ...clone(fri(1)), evening: { kind: 'vigil' } })[0], /^no evening/);
    assert.match(LC.checkLittleCompline({ ...clone(week5('monday')), evening: { kind: 'greatCanon', day: 'friday' } })[0], /^no evening/);
    // A split canon: a non-canon section inside it.
    const split = clone(laz());
    split.sections.splice(idx(split, 'Ode Five'), 0, { name: 'Interlude', kind: 'part', blocks: [{ id: 'x', type: 'rubric', text: 'x' }] });
    assert.deepEqual(LC.checkLittleCompline(split), ['canon 1 is split']);
    // A canon that does not begin with its title.
    const untitled = clone(laz());
    untitled.sections.splice(idx(untitled, 'The Canon of the Raising of Lazarus the Righteous'), 1);
    assert.deepEqual(LC.checkLittleCompline(untitled), ['canon 1 does not begin with its title', 'the canon is not the canon of Lazarus']);
    // An ode outside the canon.
    const stray = clone(laz());
    stray.sections.push({ name: 'Ode Ten', kind: 'ode', blocks: [{ id: 'y', type: 'hymn', text: 'y' }] });
    assert.deepEqual(LC.checkLittleCompline(stray), ['1 ode sections outside the canon']);
    // Another saint's canon on Lazarus eve.
    assert.deepEqual(LC.checkLittleCompline(laz({ v: ['notLazarus'] })), ['the canon is not the canon of Lazarus']);
    // The Life out of place, or missing a part, or outside the 5th week.
    const w = week5('wednesday');
    const late = clone(w);
    const l1 = late.sections.findIndex(s => s.life === 1);
    const [life] = late.sections.splice(l1, 1);
    late.sections.splice(idx(late, 'Ode Five'), 0, life);
    assert.deepEqual(LC.checkLittleCompline(late), ['the Life, Part I, is not between Odes Three and Four']);
    const late2 = clone(w);
    const [life2] = late2.sections.splice(late2.sections.findIndex(s => s.life === 2), 1);
    late2.sections.splice(idx(late2, 'Ode Eight'), 0, life2);
    assert.deepEqual(LC.checkLittleCompline(late2), ['the Life, Part II, is not between Odes Six and Seven']);
    const one = clone(w);
    one.sections.find(s => s.life === 2).life = 1;
    assert.deepEqual(LC.checkLittleCompline(one), ['the Life of St Mary: parts 1, 1 (1, 2 expected)']);
    // Part I before Ode Three, Part II before Ode Six: each caught on its own side.
    const early1 = clone(w);
    const [e1] = early1.sections.splice(early1.sections.findIndex(s => s.life === 1), 1);
    early1.sections.splice(idx(early1, 'Ode Two'), 0, e1);
    assert.deepEqual(LC.checkLittleCompline(early1), ['the Life, Part I, is not between Odes Three and Four']);
    const early2 = clone(w);
    const [e2] = early2.sections.splice(early2.sections.findIndex(s => s.life === 2), 1);
    early2.sections.splice(idx(early2, 'Ode Five'), 0, e2);
    assert.deepEqual(LC.checkLittleCompline(early2), ['the Life, Part II, is not between Odes Six and Seven']);
    const lazLife = clone(laz());
    lazLife.sections[idx(lazLife, 'Ode Two')].life = 1;
    assert.deepEqual(LC.checkLittleCompline(lazLife), ['the Life of St Mary outside the fifth week']);
    // A shared part (every block is inline).
    const part = clone(laz());
    part.sections[0].blocks.push({ part: 'trisagionPrayers' });
    assert.deepEqual(LC.checkLittleCompline(part), ['a shared part or psalm (every block is inline: the Guide prints them)']);
    const psalm = clone(laz());
    psalm.sections[0].blocks.push({ psalm: 4 });
    assert.deepEqual(LC.checkLittleCompline(psalm), ['a shared part or psalm (every block is inline: the Guide prints them)']);
    // The 5th week without an ode.
    assert.ok(LC.checkLittleCompline(clone({ ...w, sections: w.sections.filter(s => s.name !== 'Ode Five') }))
      .some(e => /"O1 O2 O3 O4 O6/.test(e)));
  });
});

describe('Antiochian Little Compline: Friday 5, the 5th week, Lazarus eve (GL-096)', () => {
  it('LC-5: Friday 5: the stases and the odes alternating, as printed', () => {
    const o = fri5();
    assert.equal(LC.shapeOf(o), 'S1 O1 O3 S2 O4 O5 O6 S3 O7 O8 O9 S4');
    assert.deepEqual(o.stases, [1, 2, 3, 4]);
    const ns = names(o);
    // Each canon section run opens with its own title; a kontakion after each run of odes and after the last stasis.
    for (const [title, first, kont] of [['The Canon of the Akathist', 'Ode One', 'Kontakion for the Akathist Hymn'],
      ['The Canon of the Akathist (2)', 'Ode Four', 'Kontakion for the Akathist Hymn (2)'],
      ['The Canon of the Akathist (3)', 'Ode Seven', 'Kontakion for the Akathist Hymn (3)']]) {
      assert.equal(ns[ns.indexOf(title) + 1], first);
      assert.ok(ns.indexOf(kont) > ns.indexOf(title));
    }
    assert.deepEqual(o.sections.filter(s => s.canon).map(s => s.canon.segment).filter((x, i, a) => a.indexOf(x) === i), [1, 2, 3]);
    // The fourth stasis repeats the first oikos, then the kontakion.
    const s4 = o.sections.filter(s => s.stasis === 4).map(s => s.name);
    assert.equal(s4.at(-1), 'Oikos 1 (2)');
    assert.equal(ns[ns.indexOf('Oikos 1 (2)') + 1], 'Kontakion for the Akathist Hymn (4)');
    // The flush-left underlined apolytikion is a heading, its hymn sung in Tone 8.
    const ap = o.sections.find(s => s.name === 'Apolytikion (Original Kontakion) of Akathist Saturday');
    assert.ok(ap && ns.indexOf(ap.name) < ns.indexOf('First Stasis'));
    assert.deepEqual([ap.blocks[0].type, ap.blocks[0].tone], ['hymn', 8]);
    // After the Trisagion: "otherwise" the apolytikion, read; on March 23 the Forefeast's.
    const after = (x) => names(x)[idx(x, 'The Trisagion Prayers') + 1];
    assert.equal(after(o), 'Apolytikion (Original Kontakion) of Akathist Saturday (2)');
    assert.deepEqual(o.sections[idx(o, 'The Trisagion Prayers') + 1].blocks.map(b => [b.type, b.speaker]), [['prayer', null]], 'a Plain Reading is read');
    const y = yearWithFriday(5);
    assert.ok(y, 'some year has its fifth Friday on March 23');
    assert.equal(after(fri5({ year: y })), 'Kontakion of the Forefeast of the Annunciation');
    assert.ok(!names(fri5({ year: y })).includes('Apolytikion (Original Kontakion) of Akathist Saturday (2)'));
    assert.ok(!texts(o).includes(F.S('choice')), 'the choice rubrics are dropped');
    assert.equal(blocksOf(o).find(b => b.text.startsWith('Otherwise GL096')).type, 'hymn', 'a troparion beginning with an anchor\'s word is kept, a hymn');
    assert.equal(blocksOf(o).filter(b => b.label === 'King James Version').length, 0, 'no Gospel');
    assert.ok(names(o).includes('Prayer to Our Guardian Angel'));
    assert.deepEqual(LC.checkLittleCompline(o), []);
  });

  it('LC-5: the 5th week: Odes One to Nine, the Life in two parts, the evening\'s theotokion', () => {
    for (const day of Object.keys(FIFTH)) {
      const o = week5(day);
      assert.equal(LC.shapeOf(o), 'O1 O2 O3 O4 O5 O6 O7 O8 O9', day);
      const ns = names(o);
      const l1 = o.sections.findIndex(s => s.life === 1), l2 = o.sections.findIndex(s => s.life === 2);
      assert.deepEqual([ns[l1 - 1], ns[l1], ns[l1 + 1]], ['For Ss. Mary and Andrew (3)', 'The Life of Our Holy Mother Mary of Egypt', 'Ode Four']);
      assert.deepEqual([ns[l2 - 1], ns[l2], ns[l2 + 1]], ['For Ss. Mary and Andrew (6)', 'The Life of Our Holy Mother Mary of Egypt, Part II', 'Kontakion of the Great Canon']);
      // The Life is the reader's, its italic quoted speech too; its NOTE a rubric; the byline a rubric.
      assert.deepEqual(o.sections[l1].blocks.map(b => [b.type, b.speaker]),
        [['rubric', null], ['rubric', null], ['rubric', null], ['prayer', 'reader'], ['prayer', 'reader']]);
      assert.deepEqual(o.sections[l2].blocks.map(b => [b.type, b.speaker]), [['rubric', null], ['prayer', 'reader'], ['prayer', 'reader']]);
      // The canon in Tone Six (from the rubric under its title), its kontakion inside it.
      const canon = o.sections.filter(s => s.canon);
      assert.equal(canon[0].name, 'The Great Canon of Repentance');
      assert.ok(o.sections.find(s => s.name === 'Kontakion of the Great Canon').canon, 'the kontakion between Odes Six and Seven is the canon\'s');
      assert.ok(blocksOf(o).filter(b => b.section.startsWith('Ode ') && b.type === 'hymn').every(b => b.tone === 6));
      assert.ok(!o.sections.find(s => s.name === 'Kontakion of the Great Canon (2)').canon, 'the one read after the Trisagion is not');
      assert.equal(ns[ns.indexOf('Heirmos of the Ninth Ode') + 1], 'The Trisagion Prayers', 'the canon ends at the heirmos');
      // The theotokion: Monday's and Wednesday's in Tone 2, Thursday's in Tone 1.
      const th = o.sections.filter(s => /^Theotokion, Tone/.test(s.name));
      assert.deepEqual(th.map(s => s.name), [day === 'thursday' ? 'Theotokion, Tone 1' : 'Theotokion, Tone 2'], day);
      assert.equal(th[0].blocks[0].text, F.S(`${day} theotokion`));
      if (day === 'wednesday') assert.equal(th[0].blocks[0].melody, 'Synthetic melody', 'the heading\'s melody on its hymn');
      assert.ok(!texts(o).includes(F.S('choice')), 'the choice rubrics are dropped');
      assert.ok(!texts(o).includes('footnote'), 'the Guide\'s footnote on its year is dropped');
      assert.deepEqual(ns.filter(x => /^Ode (Two|Three)/.test(x)), ['Ode Two', 'Ode Two, Part II', 'Ode Three', 'Ode Three, Part II'],
        '"PART II" and "PART TWO" are one name');
      assert.deepEqual(o.sections.filter(s => s.kind === 'ode').map(s => s.canon.part ?? null).filter(Boolean), [2, 2]);
      assert.equal(ns[ns.indexOf(th[0].name) + 1], 'The Synaxarion', 'the option stops at the next heading');
      assert.deepEqual(o.sections[ns.indexOf('The Synaxarion')].blocks.map(b => b.type), ['prayer', 'rubric', 'prayer', 'response']);
      if (day === 'thursday') assert.ok(!('melody' in th[0].blocks[0]), 'no melody where the heading prints none');
      assert.deepEqual(o.sections[ns.indexOf('The Great Canon of Repentance')].blocks.map(b => b.type),
        ['rubric', 'rubric', 'rubric', 'rubric'], 'the title, the byline, the dates and the underlined NOTE are rubrics');
      assert.deepEqual(LC.checkLittleCompline(o), []);
    }
  });

  it('LC-5: Lazarus eve: its own canon, Odes One to Nine in Tone 1', () => {
    const o = laz();
    assert.equal(LC.shapeOf(o), 'O1 O2 O3 O4 O5 O6 O7 O8 O9');
    const ns = names(o);
    assert.equal(ns[idx(o, 'The Canon of the Raising of Lazarus the Righteous') + 1], 'Ode One');
    assert.deepEqual(ns.slice(0, 2), ['Opening', 'Psalm 50'], 'a bold (not underlined) first heading is a heading, not the title');
    assert.equal(ns[idx(o, 'Ode Nine') + 1], 'Theotokion', 'what follows the canon is outside it');
    assert.ok(!o.sections[idx(o, 'Theotokion')].canon);
    assert.ok(blocksOf(o).filter(b => b.section.startsWith('Ode ') && b.type === 'hymn').every(b => b.tone === 1));
    assert.ok(!texts(o).includes('akathist') && !texts(o).includes('great canon'), 'no other evening\'s canon');
    const byText = (t) => blocksOf(o).find(b => b.text === t);
    assert.deepEqual([byText(F.S('centred line in the canon')).type, byText('(thrice)').type], ['rubric', 'rubric'],
      'in a canon a centred or parenthesised line is a rubric');
    assert.deepEqual([byText(F.S('the first reader')).type, byText(F.S('the first reader')).section],
      ['rubric', 'Prayer of Paul the Synthetic to the Most Holy Theotokos'], 'a centred bold italic line is a rubric');
    assert.deepEqual(LC.checkLittleCompline(o), []);
    // The weekday choice of theotokia is the 5th week's: printed in another evening's file, both stay as printed.
    const t = laz({ v: ['weekdayTheotokia'] });
    assert.deepEqual(names(t).slice(-2), ['Theotokion, Tone 2', 'Stavro-Theotokion, Tone 1']);
    assert.deepEqual(t.choices, []);
  });
});

describe('Antiochian Little Compline: refusals and the CLI (GL-096)', () => {
  it('LC-6: a missing stasis, a stasis for another Friday, a missing anchor, a bad Gospel, an unknown heading', () => {
    assert.throws(() => fri(1, { file: { omit: ['stasis3'] } }), /the stases are 1, 2, 4 \(1 to 4 expected\)/);
    assert.throws(() => fri(1, { file: { v: ['wrongFriday'] } }), /the second stasis is headed for Friday 3/);
    assert.throws(() => fri(1, { file: { omit: ['kontakion4'] } }), /the fourth stasis is not followed by the kontakion/);
    assert.throws(() => fri(2, { file: { omit: ['guardianRubric'] } }), /the rubric "guardian" is printed 0 times/);
    assert.throws(() => fri(1, { file: { omit: ['gospel'] } }), /no "THE COMPLINE GOSPEL" before the Guardian Angel rubric/);
    assert.throws(() => fri(1, { file: { v: ['noRef'] } }), /its announcement prints no evangelist and \(chapter:verse\)/);
    assert.throws(() => fri(1, { file: { gospelWords: F.kjv('MAT', '6:1-13') } }), /the printed text is not John 15:1-7/);
    assert.throws(() => fri(1, { file: { v: ['unknownHeading'] } }), /unknown heading "THE SYNTHETIC UNHEARD-OF PART"/);
    assert.throws(() => fri(1, { file: { v: ['unknownFirst'] } }), /unknown heading "THE SYNTHETIC UNHEARD-OF OPENING"/,
      'an underlined heading no one knows is refused even before the first heading (only a bold title line is dropped)');
    assert.throws(() => laz({ v: ['godIsWithUs'] }), /unknown heading "GOD IS WITH US"/, 'a Great Compline part Little Compline never prints');
    assert.throws(() => laz({ v: ['emptyKontakion'] }), /"Kontakion of Lazarus Saturday" is empty/);
    assert.throws(() => fri(1, { file: { omit: ['kontakionChoice'] } }), /the rubric "friday1" is printed 0 times/, 'the choice is required on Fridays 1-4');
    assert.throws(() => fri(2, { file: { v: ['rubricNoHeading'] } }), /the rubric "march23" has no heading under it/);
    assert.throws(() => fri(2, { file: { v: ['emptyOption'] } }), /"Kontakion of St\. Synthetic the Soldier" under the rubric "friday1" has no text/);
    assert.throws(() => fri(1, { file: { v: ['gospelLate'] } }), /no "THE COMPLINE GOSPEL" before the Guardian Angel rubric/);
    assert.throws(() => fri(3, { file: { omit: ['firstWeek'] } }), /the rubric "firstWeek" is not printed/);
    assert.throws(() => fri(2, { file: { v: ['guardianNoHeading'] } }), /has no "PRAYER TO OUR GUARDIAN ANGEL" under it/);
    assert.throws(() => fri(1, { file: { omit: ['announcement'] } }), /no announcement/);
    assert.throws(() => fri(1, { file: { gospelWords: '' } }), /no text after its announcement/);
    assert.throws(() => week5('monday', { v: ['noTone'] }), /"The Great Canon of Repentance": no tone in its title or rubric/);
    // Printed out of order, or without the second half of the Life: converted, and the check (run by the CLI and corpus-run) refuses it.
    assert.ok(LC.checkLittleCompline(fri5({ file: { v: ['swap'] } })).some(e => /"S1 O1 O3 O4 O5 O6 S2 S3/.test(e)));
    assert.ok(checkPropers(fri5({ file: { v: ['swap'] } })).errors.length > 0);
    assert.deepEqual(LC.checkLittleCompline(week5('wednesday', { omit: ['secondLife'] })), ['the Life of St Mary: parts 1 (1, 2 expected)']);
  });

  it('LC-6: the CLI writes the four Fridays from the 1-4 file, one evening from the others, none from a refused one', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl096-cli-'));
    try {
      const src = path.join(tmp, 'src');
      fs.mkdirSync(src);
      fs.writeFileSync(path.join(src, F.NAME.akathist14), F.akathist14(), 'latin1');
      fs.writeFileSync(path.join(src, F.NAME.lazarus), F.lazarus(), 'latin1');
      fs.writeFileSync(path.join(src, F.NAME.akathist5), F.akathist5({ v: ['swap'] }), 'latin1');
      const cli = (file, ...a) => spawnSync('node', [path.join(ROOT, 'scripts', 'antiochian-convert.js'), path.join(src, file),
        '--out', path.join(tmp, 'out'), '--no-provenance', ...a], { encoding: 'utf8' });
      const dir = path.join(tmp, 'out', 'antiochian', 'order', 'littleCompline');
      const r = cli(F.NAME.akathist14, '--year', String(YEAR));
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(fs.readdirSync(dir).sort(), [1, 2, 3, 4].map(n => `${FRIDAYS[n]}.json`));
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir, `${FRIDAYS[3]}.json`), 'utf8')).evening.friday, 3);
      assert.match(r.stdout, /akathist Friday 1: O1 O3 O4 O5 O6 O7 O8 O9 S1; 1 canon heading\(s\), tone 4; stases 1\n/);
      assert.match(r.stdout, /Gospel: JHN 15:1-7 \(7 KJV verses\)/);
      assert.match(r.stdout, /chose "fridays24" \("Kontakion of the Martyrs"\)/);
      // One Friday by name; again without --force refuses to overwrite.
      fs.rmSync(dir, { recursive: true });
      assert.equal(cli(F.NAME.akathist14, '--year', String(YEAR), '--friday', '2').status, 0);
      assert.deepEqual(fs.readdirSync(dir), [`${FRIDAYS[2]}.json`]);
      const lz = cli(F.NAME.lazarus, '--date', LAZARUS);
      assert.equal(lz.status, 0);
      assert.match(lz.stdout, /lazarus: O1 O2 O3 O4 O5 O6 O7 O8 O9; 1 canon heading\(s\), tone 1; stases none/);
      assert.match(lz.stdout, /Gospel: none/);
      assert.ok(fs.existsSync(path.join(dir, `${LAZARUS}.json`)));
      const refused = cli(F.NAME.akathist5, '--year', String(YEAR));
      assert.notEqual(refused.status, 0);
      assert.ok(!fs.existsSync(path.join(dir, `${FRIDAYS[5]}.json`)), 'no file for a refused conversion');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Antiochian Little Compline: served (GL-096)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl096-store-'));
  const ENV_KEYS = ['JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
  const saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
  const ALL = [...Object.values(FRIDAYS), ...Object.values(FIFTH), LAZARUS].sort();
  let dispatch, ctx;
  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); }, on() {}, once() {},
        end(body) {
          if (body !== undefined) chunks.push(String(body));
          let json = null; try { json = JSON.parse(chunks.join('')); } catch (_) {}
          resolve({ status, json });
        },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }

  before(() => {
    const orders = [...[1, 2, 3, 4].map(n => fri(n)), fri5(), ...Object.keys(FIFTH).map(week5), laz()];
    for (const o of orders) {
      const f = path.join(tmp, 'antiochian', 'order', 'littleCompline', `${o.date}.json`);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify(o));
    }
    Object.assign(process.env, { JURISDICTION_PROPERS_DIR: tmp, JURISDICTION_PUBLIC: 'antiochian' });
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('LC-7: 200 with stillOca [] on every evening; the stasis after the canon in the render', async () => {
    for (const d of ALL) {
      const r = await get(`/api/order/littleCompline?date=${d}&translation=antiochian`);
      assert.equal(r.status, 200, `${d}: ${JSON.stringify(r.json).slice(0, 200)}`);
      assert.deepEqual(r.json.jurisdictionOrder.stillOca, [], d);
      assert.equal(r.json.jurisdictionOrder.status, 'store');
      assert.ok(r.json.blocks.every(b => !b.stillOca));
      assert.equal(r.json.blocks.filter(b => b.label === 'King James Version').length, d === FRIDAYS[1] ? 1 : 0, d);
    }
    const r = await get(`/api/order/littleCompline?date=${FRIDAYS[3]}&translation=antiochian`);
    const runs = r.json.blocks.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);
    assert.equal(runs[runs.indexOf('Ode Nine') + 2], 'Third Stasis', 'the render keeps the order: the canon, the kontakion, the stasis');
  });

  it('LC-7: the day list offers it on those evenings and not on the Saturdays after; OCA and Tyler get other-jurisdiction', async () => {
    const days = await get('/api/days?from=2027-03-18&to=2027-04-24&translation=antiochian');
    const offered = days.json.filter(d => d.services.littleCompline).map(d => d.date);
    assert.deepEqual(offered, ALL);
    assert.ok(days.json.filter(d => d.services.littleCompline).every(d => d.orderServices.some(x => x.key === 'littleCompline' && x.name === 'Little Compline')));
    const saturdays = days.json.filter(d => new Date(`${d.date}T12:00:00Z`).getUTCDay() === 6);
    assert.equal(saturdays.length, 6);
    assert.ok(saturdays.every(d => d.services.littleCompline === false), 'never the Saturday after');
    for (const t of ['oca', 'st-john-damascus-tyler']) {
      for (const d of [FRIDAYS[1], FIFTH.monday, LAZARUS]) {
        const o = await get(`/api/order/littleCompline?date=${d}&translation=${t}`);
        assert.deepEqual([o.status, o.json.status], [404, 'other-jurisdiction'], `${t} ${d}`);
      }
      const day = await get(`/api/days?from=${FRIDAYS[1]}&to=${FRIDAYS[1]}&translation=${t}`);
      assert.ok(!('littleCompline' in day.json[0].services) && !('orderServices' in day.json[0]), t);
    }
  });

  it('LC-8: search finds it by "akathist" and "salutations" for antiochian, never for OCA', async () => {
    for (const q of ['akathist', 'salutations']) {
      const a = await get(`/api/search?q=${q}&translation=antiochian`);
      assert.equal(a.status, 200);
      assert.ok(a.json.services.some(s => s.key === 'littleCompline'), `antiochian "${q}"`);
      const o = await get(`/api/search?q=${q}`);
      assert.ok(!o.json.services.some(s => s.key === 'littleCompline'), `oca "${q}"`);
    }
  });
});

describe('Antiochian Little Compline: corpus-run, the leak check, the catalog (GL-096)', () => {
  it('LC-8: the kind is LCOMPLINE, and no other kind claims these files', () => {
    for (const n of Object.values(F.NAME)) assert.equal(kindOf(n), 'LCOMPLINE', n);
    assert.equal(kindOf('Bilingual Little Compline Fifth MON.rtf'), 'LCOMPLINE');
    assert.equal(kindOf('Bilingual Laz Sat COMPLINE.rtf'), 'LCOMPLINE');
    assert.equal(kindOf('Little Compline Akathist Bilingual 5.pdf'), null);
    assert.equal(kindOf('2-Laz-Sat-ORTHROS.rtf'), 'ORTHROS', 'the other Lazarus Saturday files keep their kinds');
    assert.equal(kindOf('3-Laz-Sat-READ.rtf'), 'READ');
    assert.equal(kindOf('1-Repentance-Canon-MONDAY.rtf'), 'COMPLINE');
  });

  it('LC-8: the leak check finds the Gospel past "**TO BE READ**", passes the converter, fails one that keeps it', () => {
    const buf = Buffer.from(F.akathist14(), 'latin1');
    const o = fri(1);
    assert.deepEqual(scriptureLeak(buf, o, readRtf, { emphasisedRubrics: true }), { paragraphs: 1, leaked: 0 });
    assert.equal(scriptureLeak(buf, o, readRtf).paragraphs, 0, 'without the option the emphasised line ends the reading');
    const leaky = clone(o);
    blocksOf(leaky);
    for (const s of leaky.sections) for (const b of s.blocks) if (b.label === 'King James Version') b.text = `${F.GUIDE_MARK} ${F.kjv('JHN', '15:1-7')}`;
    assert.ok(scriptureLeak(buf, leaky, readRtf, { emphasisedRubrics: true }).leaked > 0);
    // Fridays 2-4 hold no Gospel at all.
    assert.deepEqual(scriptureLeak(buf, fri(2), readRtf, { emphasisedRubrics: true }), { paragraphs: 1, leaked: 0 });
  });

  it('LC-8: the catalog entry: an order service for antiochian only, found by "akathist" and "salutations"', () => {
    const e = SERVICE_CATALOG.find(s => s.key === 'littleCompline');
    assert.ok(e);
    assert.deepEqual([e.kind, e.order, e.jurisdictions, e.propers], ['date', true, ['antiochian'], undefined]);
    for (const k of ['akathist', 'salutations', 'little compline']) assert.ok(e.keywords.includes(k), k);
  });
});

describe('Antiochian Little Compline: little-compline-check.js (GL-096)', () => {
  const SCRIPT = path.join(ROOT, 'scripts', 'antiochian', 'little-compline-check.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl096-check-'));
  const put = (dir, name, rtf) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), rtf, 'latin1'); };
  const run = (args, env = {}) => spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  before(() => {
    const y = path.join(tmp, 'ok', String(YEAR));
    put(y, F.NAME.akathist14, F.akathist14());
    put(y, F.NAME.akathist5, F.akathist5());
    for (const d of Object.keys(FIFTH)) put(y, F.NAME[d], F.greatCanon(d));
    put(y, F.NAME.lazarus, F.lazarus());
    // Not Little Compline (another kind), and a bilingual edition: neither is read in an English run.
    put(y, 'Jan 01 2027 READ.rtf', '{\\rtf1 not a Little Compline file}');
    put(y, 'Bilingual Laz Sat COMPLINE.rtf', F.lazarus());
    const dup = path.join(tmp, 'dup', String(YEAR));
    put(dup, F.NAME.wednesday, F.greatCanon('wednesday'));
    put(dup, `Copy ${F.NAME.wednesday}`, F.greatCanon('wednesday'));
    fs.mkdirSync(path.join(tmp, 'none', String(YEAR)), { recursive: true });
    put(path.join(tmp, 'other', String(YEAR)), 'Jan 01 2027 READ.rtf', '{\\rtf1 not a Little Compline file}');
  });
  after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('LC-9: every evening converted, by position, served; the bilingual run reads the bilingual file only', () => {
    const r = run(['--year', String(YEAR), '--dir', path.join(tmp, 'ok')]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Friday 2\) → 2027-03-26 \(akathist Friday 2\): shape "O1 O3 O4 O5 O6 O7 O8 O9 S2"; stanzas per stasis 2:6; .*Gospel x0; chose fridays24/);
    assert.match(r.stdout, /Friday 1\) → 2027-03-19 .*Gospel x1 in "The Compline Gospel" = JHN 15:1-7/);
    assert.match(r.stdout, /→ 2027-04-16 \(akathist Friday 5\): shape "S1 O1 O3 S2 O4 O5 O6 S3 O7 O8 O9 S4"; stanzas per stasis 1:6, 2:6, 3:6, 4:7/);
    assert.match(r.stdout, /→ 2027-04-14 \(greatCanon wednesday\): .*the Life part 1 = section \d+, part 2 = section \d+;/);
    assert.match(r.stdout, /→ 2027-04-23 \(lazarus\): shape "O1 O2 O3 O4 O5 O6 O7 O8 O9"; stanzas per stasis none; .*chose nothing/);
    assert.equal((r.stdout.match(/ antiochian: 200 \(\d+ blocks, stillOca 0, blocks flagged 0, store\)/g) || []).length, 9);
    assert.match(r.stdout, /offered on 2027-03-19, 2027-03-26, 2027-04-02, 2027-04-09, 2027-04-12, 2027-04-14, 2027-04-15, 2027-04-16, 2027-04-23\n/);
    assert.match(r.stdout, /Saturdays in the span \(never offered\): 6\/6/);
    assert.match(r.stdout, /all checks hold/);
    const b = run(['--year', String(YEAR), '--bilingual'], { ANTIOCHIAN_GUIDE_RAW: path.join(tmp, 'ok') });
    assert.equal(b.status, 0, b.stdout + b.stderr);
    assert.match(b.stdout, /Bilingual Laz Sat COMPLINE\.rtf → 2027-04-23/);
    assert.equal((b.stdout.match(/^- .* → /gm) || []).length, 1, 'the bilingual file only');
  });

  it('LC-9: two files for one evening fail; usage errors exit 2', () => {
    const d = run(['--year', String(YEAR), '--dir', path.join(tmp, 'dup')]);
    assert.equal(d.status, 1);
    assert.match(d.stdout, /FAIL 2027-04-14: two files for one evening/);
    const noYear = run(['--dir', path.join(tmp, 'ok')]);
    assert.equal(noYear.status, 2, 'no --year');
    assert.match(noYear.stderr, /pass --year YYYY/);
    const other = run(['--year', String(YEAR), '--dir', path.join(tmp, 'other')]);
    assert.equal(other.status, 2, 'only another kind\'s file');
    assert.match(other.stderr, /no Little Compline file/);
    assert.equal(run(['--year', '2031', '--dir', path.join(tmp, 'ok')]).status, 2, 'no such year folder');
    // No --dir and no ANTIOCHIAN_GUIDE_RAW: the main checkout's corpus (no 1999 folder there).
    const env = { ...process.env };
    delete env.ANTIOCHIAN_GUIDE_RAW;
    const main = spawnSync('node', [SCRIPT, '--year', '1999'], { encoding: 'utf8', env });
    assert.equal(main.status, 2);
    assert.match(main.stderr, /^little-compline-check: no .*local-sources[\\/]antiochian[\\/]guide-raw[\\/]1999\n$/);
    const none = run(['--year', String(YEAR), '--dir', path.join(tmp, 'none')]);
    assert.equal(none.status, 2);
    assert.match(none.stderr, /no Little Compline file/);
  });
});
