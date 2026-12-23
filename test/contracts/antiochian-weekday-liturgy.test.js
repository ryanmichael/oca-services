'use strict';

/**
 * Contract (GL-086): the Antiochian weekday Divine Liturgy. Daily antiphons
 * with psalm verses, no Beatitudes, the weekday eisodikon, asserted by
 * POSITION on the `antiochian` render, with the OCA base of the same date as
 * the control that shows each probe can fail.
 *
 * What the Guide prints (counted over the archive, 2018-2026, headings and
 * shapes only; projects/antiochian-liturgy/notes/GL-086.md):
 *   - a feast on a weekday prints its three antiphons, each psalm verse a
 *     PLAIN paragraph (no "Verse N."), the refrain once and "(Refrain)" after
 *     the later verses, the doxology as a cue ("Glory… Both now…" + "(Refrain)"
 *     or the opening words of "O only-begotten Son");
 *   - a weekday saint prints the Second Antiphon refrain alone, centred, and
 *     no First or Third Antiphon; the daily antiphons (Psalms 91, 92, 94) are
 *     printed in full only in a few files, which the weekday template
 *     (scripts/antiochian/weekday-liturgy.js) collects;
 *   - the weekday eisodikon: under its own heading, or (newer files) named in
 *     the Little Entrance rubric only.
 *
 * Rules:
 *   W-1  The converter reads the plain-paragraph antiphons: each verse a
 *        verse, the refrain after each, the cue a doxology and a refrain, the
 *        "O only-begotten Son" cue the base's hymn in its place; "Glory and
 *        riches …" is a psalm verse, not the cue.
 *   W-2  The weekday template holds the daily antiphons only from a file whose
 *        three antiphons open with Psalms 91, 92 and 94, and the eisodikon of
 *        ordinary weekdays; the newest file wins.
 *   W-3  A weekday file with no First and no Third Antiphon (and no Second
 *        Antiphon verses) takes the daily antiphons from the template, with
 *        the day's own Second Antiphon refrain; the Little Entrance rubric
 *        closes the Third Antiphon. A Sunday, a file that prints its own
 *        antiphons, or no template: untouched, and said so.
 *   W-4  The eisodikon: printed wins; named only, the template's; neither,
 *        none written (the base's stays).
 *   W-5  On the render (/api/liturgy, a 2027 weekday saint and a 2027
 *        weekday feast): no Beatitude verse anywhere; the antiphons in order,
 *        verse/refrain pairs, the Glory, the base's "Only-begotten Son"
 *        closing the Second, the Third's verses then its rubric, then the
 *        Little Entrance; the Entrance Hymn is the template's words.
 *
 * The files are made the way the real ones are: synthetic Guide RTFs (every
 * word made up but the psalms' opening words; test/fixtures/antiochian/
 * read-files.js) through the harvester and the converter, written to a
 * private store in a temp dir. Nothing here reads local-sources/.
 *
 * FALSIFIED (2026-12-22), each restored after: see the GL-086 notes file.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { execFileSync, spawnSync } = require('node:child_process');
const { toPropers, loadWeekdayTemplate, weekdayTemplatePath, WEEKDAY_TEMPLATE } = require('../../scripts/antiochian-convert');
const { partsOf, choose, templateOf, report, isReadFile } = require('../../scripts/antiochian/weekday-liturgy');
const {
  ordinarySunday, greatFeast, dailyAntiphonsDay, ordinaryWeekday, doc, TITLE, H, P, READINGS, DISMISSAL, COPYRIGHT,
} = require('../fixtures/antiochian/read-files');
const FIXED = require(path.join(ROOT, 'fixed-texts', 'liturgy-fixed.json'));

const PORT  = offsetPort(3058); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';

const kinds = (bs) => bs.map(b => (b.keep ? `keep:${b.keep}` : b.type));
const texts = (bs) => bs.map(b => b.text || `keep ${b.keep || b.keepPrefix}`);

/** The template the harvester writes from `files` ([rel, rtf]); newer = later in the list. */
function template(files) {
  return templateOf(choose(files.map(([rel, rtf], i) => ({ rel, time: i, parts: partsOf(Buffer.from(rtf)) }))));
}
const TEMPLATE = template([
  ['1999/Jan 22 1999 READ.rtf', ordinaryWeekday()],
  ['1999/Nov 25 1999 READ.rtf', dailyAntiphonsDay()],
]);
const TEMPLATE_SRC = (what) => `Antiochian Online Liturgical Guide, Nov 25 1999 READ.rtf (${what})`;
const EISODIKON_SRC = 'Antiochian Online Liturgical Guide, Jan 22 1999 READ.rtf (the weekday eisodikon)';

// ── W-1: the plain-paragraph antiphons ────────────────────────────────────────

describe('W-1: the converter reads the antiphons as the feast and weekday files print them', () => {
  const f = toPropers(dailyAntiphonsDay(), 'Nov 25 1999 READ.rtf');

  it('First Antiphon: verse, refrain, verse, refrain, the cue, the refrain', () => {
    const a1 = f.sections['First Antiphon'];
    assert.deepEqual(kinds(a1), ['verse', 'response', 'verse', 'response', 'doxology', 'response']);
    assert.deepEqual(texts(a1), ['It is good to give praise placeholder, daily verse one.', 'daily first refrain words.',
      'Daily verse two words.', 'daily first refrain words.', 'Glory… Both now…', 'daily first refrain words.']);
    assert.ok(a1.every(b => b.speaker === 'choir'));
  });

  it('Second Antiphon: "Glory and riches …" is a verse; the "O only-begotten Son" cue is the base\'s hymn, in its place', () => {
    const a2 = f.sections['Second Antiphon'];
    assert.deepEqual(kinds(a2), ['verse', 'response', 'verse', 'response', 'verse', 'response', 'doxology',
      'keep:only-begotten-son']);
    assert.equal(a2[4].text, 'Glory and riches placeholder, daily verse five.');
    assert.ok(!JSON.stringify(a2).includes('only begotten placeholder'), 'the cue\'s own words are not sung');
  });

  it('Third Antiphon: its verses, then the Little Entrance rubric (not an instruction kept out)', () => {
    const a3 = f.sections['Third Antiphon'];
    assert.deepEqual(kinds(a3), ['verse', 'rubric']);
    assert.match(a3[1].text, /^During the little entrance, after the verses of the third antiphon/);
    assert.ok(!f.instructions.some(i => /little entrance/i.test(i.text)));
    assert.deepEqual(f.thirdAntiphon, { from: 'printed' });
    assert.equal(f.dailyAntiphons, null, 'it prints its own antiphons: no daily antiphons due');
  });

  it('the labelled shape is read as before (Verse N., an italic Glory, a printed "Only-begotten")', () => {
    const g = toPropers(greatFeast(), 'Aug 06 READ.rtf', { year: 1999 });
    assert.deepEqual(kinds(g.sections['Second Antiphon']), ['verse', 'response', 'verse', 'response', 'doxology', 'hymn']);
    assert.equal(g.sections['Second Antiphon'][5].text, 'O Only-begotten placeholder hymn');
  });

  it('a cue with no ellipsis at its end is a printed hymn, not the base\'s', () => {
    const rtf = dailyAntiphonsDay({ onlyBegotten: 'Glory… Both now… O, only begotten placeholder printed whole.' });
    const a2 = toPropers(rtf, 'Nov 25 1999 READ.rtf').sections['Second Antiphon'];
    assert.deepEqual(kinds(a2).slice(-2), ['doxology', 'hymn']);
  });

  it('the cue in italic (11 files) is read the same; a bare cue is the doxology alone', () => {
    const it1 = toPropers(dailyAntiphonsDay({ italicCue: true }), 'Nov 25 1999 READ.rtf').sections['First Antiphon'];
    assert.deepEqual(kinds(it1).slice(-2), ['doxology', 'response']);
    assert.deepEqual(texts(it1).slice(-2), ['Glory… Both now…', 'daily first refrain words.']);
    const bare = toPropers(dailyAntiphonsDay({ firstCue: 'Glory… Both now…' }), 'Nov 25 1999 READ.rtf').sections['First Antiphon'];
    assert.deepEqual(kinds(bare).slice(-1), ['doxology'], 'no empty hymn after a bare cue');
  });

  it('only the "Only-begotten" cue stands for the base\'s hymn: another hymn after the cue is sung as printed', () => {
    const other = toPropers(dailyAntiphonsDay({ onlyBegotten: 'Glory… Both now… Another placeholder hymn…' }),
      'Nov 25 1999 READ.rtf').sections['Second Antiphon'];
    assert.deepEqual(kinds(other).slice(-3), ['doxology', 'hymn', 'keep:only-begotten-son']);
    assert.equal(other[other.length - 2].text, 'Another placeholder hymn…');
  });

  it('a verse mentioning the Only-begotten that trails off stays a verse', () => {
    const rtf = dailyAntiphonsDay().replace('Daily verse four words. (Refrain)', 'Daily verse of the only-begotten placeholder... (Refrain)');
    const a2 = toPropers(rtf, 'Nov 25 1999 READ.rtf').sections['Second Antiphon'];
    assert.deepEqual(kinds(a2), ['verse', 'response', 'verse', 'response', 'verse', 'response', 'doxology',
      'keep:only-begotten-son']);
  });

  it('only "During the little entrance …" under an antiphon closes the Third; other rubrics stay instructions', () => {
    const f2 = toPropers(dailyAntiphonsDay({ thirdRubrics: ['After the verses of the third antiphon, chant the following.',
      'During the little entrance, a second synthetic rubric.'] }), 'Nov 25 1999 READ.rtf');
    assert.deepEqual(kinds(f2.sections['Third Antiphon']), ['verse', 'rubric']);
    assert.match(f2.sections['Third Antiphon'][1].text, /^During the little entrance, after the verses/);
    assert.deepEqual(f2.instructions.map(i => i.text), ['After the verses of the third antiphon, chant the following.',
      'During the little entrance, a second synthetic rubric.']);
    // The first rubric under an antiphon that is NOT the entrance's stays an instruction.
    const f3 = toPropers(dailyAntiphonsDay({ rubric: false, thirdRubrics: ['After the verses of the third antiphon, chant the following.'] }),
      'Nov 25 1999 READ.rtf');
    assert.deepEqual(kinds(f3.sections['Third Antiphon']), ['verse']);
    assert.deepEqual(f3.instructions.map(i => i.text), ['After the verses of the third antiphon, chant the following.']);
    // Under an apolytikion, not an antiphon: an instruction, never the Third Antiphon's.
    const g = toPropers(ordinaryWeekday({ rubric: 'Sing the apolytikion of St. Nobody.',
      troparionRubric: 'During the little entrance, a troparia rubric.' }), 'Jan 22 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.ok(g.instructions.some(i => i.text === 'During the little entrance, a troparia rubric.'));
    assert.ok(!g.sections['Third Antiphon'].some(b => b.text === 'During the little entrance, a troparia rubric.'));
  });

  it('an antiphon heading with nothing under it, or a kontakion with only a verse, still stops the converter', () => {
    const empty = doc(TITLE('Divine Liturgy Variables on Friday, January 22, 1999'), H('THE FIRST ANTIPHON'),
      H('APOLYTIKION OF ST. NOBODY IN TONE FOUR'), P('apolytikion words'),
      H('KONTAKION OF ST. NOBODY IN TONE TWO'), P('kontakion words'), ...READINGS(), ...DISMISSAL, ...COPYRIGHT);
    assert.throws(() => toPropers(empty, 'Jan 22 1999 READ.rtf'), /missing: the text under "THE FIRST ANTIPHON"/);
    const gloryOnly = empty.replace(/(THE FIRST ANTIPHON[^\n]*\n)/, `$1${P('Glory... Both now...')}`);
    assert.throws(() => toPropers(gloryOnly, 'Jan 22 1999 READ.rtf'), /missing: the text under "THE FIRST ANTIPHON"/,
      'a doxology alone is no antiphon');
    const verseOnly = empty.replace(/\\pard[^\n]*THE FIRST ANTIPHON[^\n]*\n/, '').replace(/kontakion words/, 'Verse 1. kontakion words');
    assert.throws(() => toPropers(verseOnly, 'Jan 22 1999 READ.rtf'), /missing: the text under "KONTAKION OF ST\. NOBODY/);
  });
});

// ── W-2: the weekday template ─────────────────────────────────────────────────

describe('W-2: the weekday template', () => {
  it('holds the daily antiphons and the weekday eisodikon, citing their files', () => {
    assert.equal(TEMPLATE.antiphons.from, '1999/Nov 25 1999 READ.rtf');
    assert.deepEqual(TEMPLATE.antiphons[1].map(i => i.type), ['verse', 'refrain', 'verse', 'refrain', 'doxology', 'refrain']);
    assert.deepEqual(TEMPLATE.antiphons[3].map(i => i.type), ['verse']);
    assert.equal(TEMPLATE.eisodikon.from, '1999/Jan 22 1999 READ.rtf');
    assert.match(TEMPLATE.eisodikon.heading, /ORDINARY WEEKDAYS/);
    assert.deepEqual(TEMPLATE.eisodikon.items.map(i => i.type), ['hymn']);
    assert.deepEqual(Object.keys(TEMPLATE._guide).sort(), ['antiphons', 'eisodikon']);
  });

  it('only a file whose three antiphons open with Psalms 91, 92 and 94', () => {
    for (const n of [0, 1, 2]) {
      const incipits = ['It is good to give praise', 'The Lord is King', 'Come, let us rejoice'];
      incipits[n] = 'Synthetic feast psalm';
      assert.equal(partsOf(Buffer.from(dailyAntiphonsDay({ incipits }))).antiphons, undefined, `antiphon ${n + 1} not daily`);
    }
    assert.ok(partsOf(Buffer.from(dailyAntiphonsDay())).antiphons);
    assert.equal(partsOf(Buffer.from(greatFeast())).antiphons, undefined);
    assert.equal(partsOf(Buffer.from(greatFeast())).eisodikon, undefined, 'a feast\'s eisodikon is not the weekday\'s');
    assert.equal(partsOf(Buffer.from(ordinaryWeekday({ eisodikon: 'heading-only' }))).eisodikon, undefined,
      'a heading with no hymn under it');
    const koin = doc(TITLE('Divine Liturgy Variables on Friday, January 22, 1999'),
      H('KOINONIKON (COMMUNION HYMN) OF ORDINARY WEEKDAYS'), P('koinonikon words'));
    assert.equal(partsOf(Buffer.from(koin)).eisodikon, undefined, 'only an entrance heading');
    assert.equal(partsOf(Buffer.from(ordinaryWeekday({ eisodikon: 'named' }))).eisodikon, undefined,
      'a rubric that names the eisodikon is not the eisodikon');
  });

  it('keeps each item\'s own fields only: the refrain\'s variable part, no parse state, no empty number', () => {
    const r = TEMPLATE.antiphons[2][1];
    assert.deepEqual(r, { type: 'refrain', text: 'daily second refrain variable words: Alleluia.', variable: 'variable words' });
    for (const n of [1, 2, 3]) {
      for (const it of TEMPLATE.antiphons[n]) assert.ok(!('closed' in it) && !('n' in it), JSON.stringify(Object.keys(it)));
    }
  });

  it('counts the editions and says which part no file prints, naming files only', () => {
    const other = ordinaryWeekday().replace('weekday eisodikon words', 'other eisodikon words');
    const r = choose([
      { rel: 'a/1', time: 0, parts: partsOf(Buffer.from(ordinaryWeekday())) },
      { rel: 'a/2', time: 1, parts: partsOf(Buffer.from(ordinaryWeekday())) },
      { rel: 'a/3', time: 2, parts: partsOf(Buffer.from(other)) },
    ]);
    assert.equal(r.eisodikon.files, 3);
    assert.deepEqual(r.eisodikon.variants.map(v => [v.count, v.oldest, v.newest, v.vsChosen]),
      [[2, 'a/1', 'a/2', 'words differ'], [1, 'a/3', 'a/3', 'identical']]);
    assert.equal(r.antiphons.chosen, null);
    const text = report(r);
    assert.match(text, /^- Daily antiphons \(Psalms 91, 92, 94\): printed in NO file$/m);
    assert.match(text, /^- Weekday eisodikon .*: 3 files, 2 wording\(s\); newest a\/3$/m);
    assert.ok(!/eisodikon words/.test(text), 'no words in the report');
  });

  it('reads READ files only', () => {
    assert.equal(isReadFile('Nov 25 1999 READ.rtf'), true);
    assert.equal(isReadFile('Nov 25 1999 READ.pdf'), false);
    assert.equal(isReadFile('Nov 25 1999 VESP.rtf'), false);
    assert.equal(isReadFile('Nov 25 Read TGIVE.rtf'), true);
    assert.equal(isReadFile('Nov 25 READ copy.pdf'), false, 'a PDF whose name has READ in it');
  });

  it('the daily psalm must open the antiphon as a VERSE, not as its refrain', () => {
    const rtf = dailyAntiphonsDay().replace('It is good to give praise placeholder, daily verse one.', 'Refrain: It is good to give praise placeholder.');
    assert.equal(partsOf(Buffer.from(rtf)).antiphons, undefined);
  });

  it('two editions of the daily antiphons are counted apart', () => {
    const other = dailyAntiphonsDay().replace('Daily verse two words.', 'Other verse two words.');
    const r = choose([{ rel: 'a/1', time: 0, parts: partsOf(Buffer.from(dailyAntiphonsDay())) },
      { rel: 'a/2', time: 1, parts: partsOf(Buffer.from(other)) }]);
    assert.deepEqual(r.antiphons.variants.map(v => [v.count, v.vsChosen]), [[1, 'words differ'], [1, 'identical']]);
  });

  it('the newest file wins', () => {
    const older = dailyAntiphonsDay().replace('daily verse one', 'older verse one');
    const t = template([['1999/Nov 26 1998 READ.rtf', older], ['1999/Nov 25 1999 READ.rtf', dailyAntiphonsDay()]]);
    assert.equal(t.antiphons.from, '1999/Nov 25 1999 READ.rtf');
    assert.match(t.antiphons[1][0].text, /daily verse one/);
    const t2 = template([['1999/Nov 25 1999 READ.rtf', dailyAntiphonsDay()], ['1999/Nov 26 1998 READ.rtf', older]]);
    assert.match(t2.antiphons[1][0].text, /older verse one/);
  });
});

// ── W-3, W-4: the day's file ──────────────────────────────────────────────────

describe('W-3: a weekday saint\'s file takes the daily antiphons from the template', () => {
  const f = toPropers(ordinaryWeekday({ eisodikon: 'named' }), 'Jan 22 1999 READ.rtf', { weekdayTemplate: TEMPLATE });

  it('First Antiphon: the template\'s, tagged with its file', () => {
    const a1 = f.sections['First Antiphon'];
    assert.deepEqual(texts(a1), ['It is good to give praise placeholder, daily verse one.', 'daily first refrain words.',
      'Daily verse two words.', 'daily first refrain words.', 'Glory… Both now…', 'daily first refrain words.']);
    assert.ok(a1.every(b => b._source === TEMPLATE_SRC('the daily antiphons')), 'every block cites the template file');
  });

  it('Second Antiphon: the template\'s verses, the DAY\'S refrain after each, then the Glory and the base\'s Only-begotten', () => {
    const a2 = f.sections['Second Antiphon'];
    assert.deepEqual(kinds(a2), ['verse', 'response', 'verse', 'response', 'verse', 'response', 'doxology',
      'keep:only-begotten-son']);
    const own = 'Save us placeholder, the day\'s own weekday refrain: Alleluia.';
    assert.deepEqual(a2.filter(b => b.type === 'response').map(b => b.text), [own, own, own]);
    assert.ok(a2.filter(b => b.type === 'response').every(b => !b._source), 'the day\'s refrain is the day\'s file\'s');
    assert.ok(a2.filter(b => b.type === 'verse').every(b => b._source === TEMPLATE_SRC('the daily antiphons')));
    assert.deepEqual(f.dailyAntiphons, { from: '1999/Nov 25 1999 READ.rtf', secondRefrain: 'printed' });
  });

  it('Third Antiphon: the template\'s verses, then the day\'s Little Entrance rubric', () => {
    const a3 = f.sections['Third Antiphon'];
    assert.deepEqual(kinds(a3), ['verse', 'rubric']);
    assert.match(a3[0].text, /^Come, let us rejoice/);
    assert.match(a3[1].text, /^During the little entrance, chant the apolytikion of St\. Nobody/);
    assert.ok(!a3[1]._source, 'the rubric is the day\'s');
    assert.deepEqual(f.thirdAntiphon, { from: 'the daily antiphons' });
  });

  it('a Saturday too; with no Second Antiphon printed, the template\'s refrain', () => {
    const rtf = ordinaryWeekday({ title: 'Divine Liturgy Variables on Saturday, January 23, 1999' })
      .replace(/\\pard[^\n]*THE SECOND ANTIPHON[^\n]*\n[^\n]*\n/, '');
    const g = toPropers(rtf, 'Jan 23 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    const a2 = g.sections['Second Antiphon'];
    assert.deepEqual(a2.filter(b => b.type === 'response').map(b => b.text),
      Array(3).fill('daily second refrain variable words: Alleluia.'));
    assert.equal(g.dailyAntiphons.secondRefrain, 'the template\'s');
  });

  it('untouched: a weekday that prints its First, or its Third, or its Second Antiphon verses', () => {
    for (const only of [[1, 2], [2, 3], [1], [3], [2]]) {
      const f = toPropers(dailyAntiphonsDay({ only }), 'Nov 25 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
      assert.equal(f.dailyAntiphons, null, `prints ${only}: no daily antiphons`);
      for (const n of [1, 2, 3]) {
        const name = ['First', 'Second', 'Third'][n - 1] + ' Antiphon';
        assert.equal(name in f.sections, only.includes(n), `prints ${only}: ${name}`);
        if (only.includes(n)) assert.ok(f.sections[name].every(b => !b._source), `prints ${only}: ${name} is the file's`);
      }
    }
  });

  it('untouched: a Sunday, a weekday that prints its own antiphons; no template is said so', () => {
    const sun = toPropers(ordinarySunday(), 'Jan 03 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.ok(!('First Antiphon' in sun.sections) && !('Second Antiphon' in sun.sections));
    assert.equal(sun.dailyAntiphons, null);
    const feast = toPropers(dailyAntiphonsDay({ incipits: ['Feast psalm one', 'Feast psalm two', 'Feast psalm three'] }),
      'Nov 25 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.equal(feast.dailyAntiphons, null);
    assert.match(feast.sections['First Antiphon'][0].text, /^Feast psalm one/);
    const none = toPropers(ordinaryWeekday(), 'Jan 22 1999 READ.rtf');
    assert.equal(none.dailyAntiphons.from, null);
    assert.match(none.dailyAntiphons.why, /weekday-liturgy\.js/);
    assert.deepEqual(none.thirdAntiphon, { from: null }, 'no template: no Third Antiphon written');
    assert.ok(!('First Antiphon' in none.sections) && !('Third Antiphon' in none.sections));
    assert.deepEqual(kinds(none.sections['Second Antiphon']), ['response', 'keep:only-begotten-son']);
    assert.ok(none.instructions.some(i => /^During the Little Entrance/.test(i.text)),
      'with no Third Antiphon the rubric stays an instruction');
  });
});

describe('W-4: the weekday eisodikon', () => {
  it('named only: the template\'s', () => {
    const f = toPropers(ordinaryWeekday({ eisodikon: 'named' }), 'Jan 22 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.deepEqual(texts(f.sections['Entrance Hymn']),
      ['The Eisodikon (Entrance Hymn) of Ordinary Weekdays:', 'weekday eisodikon words, wondrous placeholder.']);
    assert.ok(f.sections['Entrance Hymn'].every(b => b._source === EISODIKON_SRC));
    assert.deepEqual(f.entrance, { from: 'the weekday template' });
  });

  it('a feast on a weekday that names it (its antiphons printed): the template\'s', () => {
    const f = toPropers(dailyAntiphonsDay(), 'Nov 25 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.deepEqual(f.entrance, { from: 'the weekday template' });
  });

  it('printed: the day\'s own, never the template\'s', () => {
    const t = { ...TEMPLATE, eisodikon: { ...TEMPLATE.eisodikon, items: [{ type: 'hymn', text: 'template eisodikon' }] } };
    const f = toPropers(ordinaryWeekday(), 'Jan 22 1999 READ.rtf', { weekdayTemplate: t });
    assert.deepEqual(texts(f.sections['Entrance Hymn']).slice(1), ['weekday eisodikon words, wondrous placeholder.']);
    assert.deepEqual(f.entrance, { from: 'printed' });
  });

  it('named means the rubric names the eisodikon AND the weekday form', () => {
    for (const rubric of ['During the little entrance, chant the apolytikion. The service continues as on ordinary weekdays.',
      'During the little entrance, chant the apolytikion. The eisodikon (entrance hymn) is that of the feast.',
      'During the little entrance, chant the apolytikion. Wondrous in the saints placeholder.']) {
      const f = toPropers(ordinaryWeekday({ eisodikon: 'none', rubric }), 'Jan 22 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
      assert.ok(!('Entrance Hymn' in f.sections), rubric);
    }
    for (const rubric of ['During the little entrance. The eisodikon is as on ordinary weekdays.',
      'During the little entrance. The entrance hymn is “… wondrous in Thy saints …”.']) {
      const f = toPropers(ordinaryWeekday({ eisodikon: 'none', rubric }), 'Jan 22 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
      assert.ok('Entrance Hymn' in f.sections, rubric);
    }
  });

  it('neither printed nor named, or a Sunday, or no template: none written', () => {
    const plain = toPropers(ordinaryWeekday({ eisodikon: 'none' }), 'Jan 22 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.ok(!('Entrance Hymn' in plain.sections));
    assert.deepEqual(plain.entrance, { from: null });
    const sunday = toPropers(ordinaryWeekday({ eisodikon: 'named', title: 'Divine Liturgy Variables on Sunday, January 24, 1999' }),
      'Jan 24 1999 READ.rtf', { weekdayTemplate: TEMPLATE });
    assert.ok(!('Entrance Hymn' in sunday.sections));
    const noTemplate = toPropers(ordinaryWeekday({ eisodikon: 'named' }), 'Jan 22 1999 READ.rtf');
    assert.ok(!('Entrance Hymn' in noTemplate.sections));
  });
});

// ── The command lines ─────────────────────────────────────────────────────────

describe('the command lines: the converter reads the template, the harvester writes it', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl086-cli-'));
  after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const node = (args) => spawnSync('node', args, { cwd: ROOT, encoding: 'utf8' });

  it('loadWeekdayTemplate: a given file is read, a missing one refuses; the default is this checkout\'s or the main one\'s', () => {
    const file = path.join(tmp, 'template.json');
    fs.writeFileSync(file, JSON.stringify(TEMPLATE));
    assert.deepEqual(loadWeekdayTemplate(file), TEMPLATE);
    assert.throws(() => loadWeekdayTemplate(path.join(tmp, 'none.json')), /cannot be read/);
    const empty = fs.mkdtempSync(path.join(tmp, 'root-'));
    assert.equal(loadWeekdayTemplate(undefined, [empty]), null, 'no template anywhere: none, not an error');
    assert.equal(weekdayTemplatePath(undefined, [empty]), null);
    const full = fs.mkdtempSync(path.join(tmp, 'root-'));
    fs.mkdirSync(path.dirname(path.join(full, WEEKDAY_TEMPLATE)), { recursive: true });
    fs.writeFileSync(path.join(full, WEEKDAY_TEMPLATE), JSON.stringify(TEMPLATE));
    assert.equal(weekdayTemplatePath(undefined, [empty, full]), path.join(full, WEEKDAY_TEMPLATE), 'the first root that has one');
    assert.deepEqual(loadWeekdayTemplate(undefined, [empty, full]), TEMPLATE);
    const def = weekdayTemplatePath();
    assert.ok(def === null || (typeof def === 'string' && def.endsWith(WEEKDAY_TEMPLATE)), String(def));
  });

  it('the converter: --template fills and says so; --no-template says the antiphons are due', () => {
    const rtf = path.join(tmp, 'Jan 22 1999 READ.rtf');
    fs.writeFileSync(rtf, ordinaryWeekday({ eisodikon: 'named' }), 'latin1');
    const tpl = path.join(tmp, 'template.json');
    fs.writeFileSync(tpl, JSON.stringify(TEMPLATE));
    const out = path.join(tmp, 'out');
    const a = node(['scripts/antiochian-convert.js', rtf, '--out', out, '--no-provenance', '--template', tpl]);
    assert.equal(a.status, 0, a.stderr);
    assert.match(a.stdout, /daily antiphons: from 1999\/Nov 25 1999 READ\.rtf; Second Antiphon refrain printed/);
    assert.match(a.stdout, /Entrance Hymn: the weekday template/);
    const written = JSON.parse(fs.readFileSync(path.join(out, 'antiochian', 'liturgy', '1999-01-22.json'), 'utf8'));
    assert.equal(written.dailyAntiphons.from, '1999/Nov 25 1999 READ.rtf');
    const b = node(['scripts/antiochian-convert.js', rtf, '--out', out, '--no-provenance', '--force', '--no-template']);
    assert.equal(b.status, 0, b.stderr);
    assert.match(b.stdout, /daily antiphons DUE but not written: no weekday template/);
    assert.ok(!/Entrance Hymn: the weekday template/.test(b.stdout));
    const sun = path.join(tmp, 'Jan 03 1999 READ.rtf');
    fs.writeFileSync(sun, ordinarySunday(), 'latin1');
    const c = node(['scripts/antiochian-convert.js', sun, '--out', out, '--no-provenance', '--template', tpl]);
    assert.equal(c.status, 0, c.stderr);
    assert.ok(!/daily antiphons/.test(c.stdout), 'a Sunday: nothing said about daily antiphons');
    // A Vespers file has no Entrance Hymn report: the CLI must not trip on it.
    const vesp = path.join(tmp, 'Jan 09 1999 VESP.rtf');
    fs.writeFileSync(vesp, require('../fixtures/antiochian/vesp-files').saturdayGreat(), 'latin1');
    const v = node(['scripts/antiochian-convert.js', vesp, '--out', out, '--no-provenance', '--template', tpl]);
    assert.equal(v.status, 0, v.stderr);
  });

  it('the harvester: reads a corpus of READ files, writes the template, --dry-run writes nothing, an empty corpus exits 1', () => {
    const dir = path.join(tmp, 'guide-raw', '1999');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'Nov 25 1999 READ.rtf'), dailyAntiphonsDay(), 'latin1');
    fs.writeFileSync(path.join(dir, 'Jan 22 1999 READ.rtf'), ordinaryWeekday(), 'latin1');
    fs.writeFileSync(path.join(dir, 'Nov 25 1999 VESP.rtf'), dailyAntiphonsDay({ incipits: ['x', 'y', 'z'] }), 'latin1');
    fs.writeFileSync(path.join(dir, 'Nov 25 1999 READ.pdf'), '%PDF-1.4 not an rtf');
    const out = path.join(tmp, 'local');
    const dry = node(['scripts/antiochian/weekday-liturgy.js', '--dir', path.join(tmp, 'guide-raw'), '--out', out, '--dry-run']);
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /2 READ files read/);
    const file = path.join(out, 'antiochian', 'templates', 'weekday-liturgy.json');
    assert.ok(!fs.existsSync(file), '--dry-run wrote');
    const run = node(['scripts/antiochian/weekday-liturgy.js', '--dir', path.join(tmp, 'guide-raw'), '--out', out]);
    assert.equal(run.status, 0, run.stderr);
    const t = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(t.antiphons.from, '1999/Nov 25 1999 READ.rtf');
    assert.equal(t.eisodikon.from, '1999/Jan 22 1999 READ.rtf');
    assert.ok(!/placeholder/.test(run.stdout), 'no words printed');
    fs.mkdirSync(path.join(tmp, 'empty', '1999'), { recursive: true });
    const none = node(['scripts/antiochian/weekday-liturgy.js', '--dir', path.join(tmp, 'empty'), '--out', out, '--dry-run']);
    assert.equal(none.status, 1);
    assert.match(none.stdout, /nothing to write/);
    fs.writeFileSync(path.join(tmp, 'empty', '1999', 'Jan 22 1999 READ.rtf'), ordinaryWeekday(), 'latin1');
    const half = node(['scripts/antiochian/weekday-liturgy.js', '--dir', path.join(tmp, 'empty'), '--out', out, '--dry-run']);
    assert.equal(half.status, 1, 'a part printed in no file');
    assert.match(half.stdout, /would write/);
  });
});

// ── W-5: the render ───────────────────────────────────────────────────────────

const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl086-propers-'));
const SAINT = '2027-01-22';   // Friday: Apostle Timothy (a weekday saint's file)
const FEAST = '2027-09-08';   // Wednesday: Nativity of the Theotokos (a weekday feast's file)
const FILES = {
  [SAINT]: toPropers(ordinaryWeekday({ eisodikon: 'named' }), 'Jan 22 2027 READ.rtf', { weekdayTemplate: TEMPLATE }),
  [FEAST]: toPropers(dailyAntiphonsDay({ incipits: ['Feast psalm one', 'Feast psalm two', 'Feast psalm three'] }),
    'Sept 08 READ.rtf', { year: 2027, weekdayTemplate: TEMPLATE }),
};

let serverProcess;
function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}
const cache = new Map();
async function liturgy(date, translation = null) {
  const key = `${date}|${translation}`;
  if (!cache.has(key)) {
    const r = await get(`/api/liturgy?date=${date}${translation ? `&translation=${translation}` : ''}`);
    assert.equal(r.status, 200, `/api/liturgy ${key}: ${r.status}`);
    cache.set(key, r.json);
  }
  return cache.get(key);
}
const inSection = (bs, name) => bs.filter(b => b.section === name);
const firstAt = (bs, name) => bs.findIndex(b => b.section === name);
const lastAt = (bs, name) => bs.map(b => b.section).lastIndexOf(name);
function antiphonRun(bs) {
  const from = lastAt(bs, 'Great Litany') + 1, to = firstAt(bs, 'Little Entrance');
  assert.ok(from > 0 && to > from, 'no Great Litany .. Little Entrance span');
  const out = [];
  for (const b of bs.slice(from, to)) {
    if (!out.length || out[out.length - 1][0] !== b.section) out.push([b.section, []]);
    out[out.length - 1][1].push(b.type);
  }
  return out;
}
const BEATITUDE_VERSES = FIXED.beatitudes.verses.slice(0, 11);

describe('W-5: the weekday render (/api/liturgy?translation=antiochian)', () => {
  before(async () => {
    const dir = path.join(STORE, JUR, 'liturgy');
    fs.mkdirSync(dir, { recursive: true });
    for (const [date, file] of Object.entries(FILES)) {
      assert.equal(file.date, date, 'the converter takes the date from the file name');
      fs.writeFileSync(path.join(dir, `${date}.json`), JSON.stringify(file));
    }
    serverProcess = spawn('node', ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR },
    });
    const start = Date.now();
    while (Date.now() - start < 30000) {
      try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
      await new Promise(r => setTimeout(r, 300));
    }
    throw new Error(`server on :${PORT} did not start`);
  });
  after(() => {
    if (serverProcess) serverProcess.kill();
    fs.rmSync(STORE, { recursive: true, force: true });
  });

  it('the files applied whole', async () => {
    for (const date of Object.keys(FILES)) {
      const r = await liturgy(date, JUR);
      assert.equal(r.jurisdictionPropers?.applied, true, `${date}: file not applied`);
      assert.deepEqual(r.jurisdictionPropers.skipped, [], `${date}: a section had no base`);
      assert.deepEqual(r.jurisdictionPropers.missingKeeps, [], `${date}: a keep named no block`);
    }
  });

  it('no Beatitudes; the antiphons verse by verse, the Third\'s rubric last, straight into the Little Entrance', async () => {
    const litany = ['prayer', 'response', 'prayer', 'prayer', 'response', 'prayer', 'response'];
    for (const date of [SAINT, FEAST]) {
      // Control: the OCA's own render of the day.
      const base = (await liturgy(date)).blocks;
      const bs = (await liturgy(date, JUR)).blocks;
      if (date === SAINT) {
        assert.ok(base.filter(b => BEATITUDE_VERSES.includes(b.text)).length >= 10, `${date}: OCA control has no Beatitudes`);
      }
      assert.deepEqual(bs.filter(b => BEATITUDE_VERSES.includes(b.text)).map(b => b.id), [], `${date}: Beatitude verses sung`);
      assert.deepEqual(antiphonRun(bs), [
        ['First Antiphon', ['verse', 'response', 'verse', 'response', 'doxology', 'response']],
        ['Little Litany', litany],
        ['Second Antiphon', ['verse', 'response', 'verse', 'response', 'verse', 'response', 'doxology', 'hymn']],
        ['Little Litany', litany],
        ['Third Antiphon', ['verse', 'rubric']],
      ], `${date}: antiphon shape`);
      assert.notDeepEqual(antiphonRun(base), antiphonRun(bs), `${date}: the OCA control has the same shape`);
      const second = inSection(bs, 'Second Antiphon');
      assert.equal(second[second.length - 1].text, FIXED['only-begotten-son'], `${date}: Only-begotten Son closes the Second`);
      const third = inSection(bs, 'Third Antiphon');
      assert.match(third[1].text, /^During the little entrance/, `${date}: the Third Antiphon does not end with its rubric`);
      assert.equal(bs[bs.indexOf(third[1]) + 1].section, 'Little Entrance', `${date}: the Little Entrance does not follow`);
    }
    const saint = (await liturgy(SAINT, JUR)).blocks;
    assert.match(inSection(saint, 'First Antiphon')[0].text, /^It is good to give praise/, 'the daily First Antiphon');
    assert.match(inSection(saint, 'Third Antiphon')[0].text, /^Come, let us rejoice/, 'the daily Third Antiphon');
    assert.equal(inSection(saint, 'Second Antiphon')[1].text, 'Save us placeholder, the day\'s own weekday refrain: Alleluia.');
    const feast = (await liturgy(FEAST, JUR)).blocks;
    assert.match(inSection(feast, 'First Antiphon')[0].text, /^Feast psalm one/, 'the feast\'s own antiphons');
  });

  it('the Entrance Hymn is the template\'s weekday eisodikon, straight after the Little Entrance', async () => {
    for (const date of [SAINT, FEAST]) {
      const bs = (await liturgy(date, JUR)).blocks;
      const eh = inSection(bs, 'Entrance Hymn');
      assert.deepEqual(eh.map(b => b.text),
        ['The Eisodikon (Entrance Hymn) of Ordinary Weekdays:', 'weekday eisodikon words, wondrous placeholder.'], date);
      assert.equal(bs[bs.indexOf(eh[0]) - 1].section, 'Little Entrance', `${date}: not after the Little Entrance`);
      const baseEh = inSection((await liturgy(date)).blocks, 'Entrance Hymn').map(b => b.text);
      assert.ok(!baseEh.includes('weekday eisodikon words, wondrous placeholder.'), `${date}: OCA control`);
    }
  });
});
