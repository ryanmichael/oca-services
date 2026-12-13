/**
 * Feature contract: a hymn row's descriptor label is clean enough to print.
 * Spec: features/hymn-label-choice.md § "Known consequence: bad label data is now visible"
 *
 * Once a row's bare descriptor can win over the slot's title, whatever sits in
 * `stichera.label` reaches the page. On 2026-10-31 the Aposticha Glory of
 * 11-01 printed "the holy unmercinaries" to the choir — a parse artifact that
 * every structural rule passed, because no rule looked at the label's *text*.
 *
 * Two artifact families were cleaned and are guarded here:
 *
 *   1. The N6 class — a footnote digit glued onto the descriptor by the
 *      importer ("the holy martyr: 4", "the great martyr; 3"). Both separators
 *      occur. A sticheron's position already lives in the `order` column, so a
 *      trailing digit in the label is always junk.
 *   2. Misspellings with no correctly-spelled sibling to be caught against
 *      ("unmecinaries", "unmercinaries" — 13 rows, zero correct ones).
 *   3. Scrape bleed at a feast-window Glory (2026-12-13) — the co-saint's bare
 *      descriptor stamped onto the feast's own doxastikon. Its label must say
 *      whose hymn it is: a feast label, or a saint's explicit "(for X)".
 *
 * This asserts the *shape* of the stored label, not any one date's wording, so
 * a re-import that re-introduces the class fails here rather than in church.
 *
 * Run: node --test test/contracts/hymn-label-hygiene.test.js
 *      npm run test:contracts
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { openDb } = require('../../server-lib/cache/sqlite');
const {
  labelSubject, isFeastWindowTitle, namesSubjectExplicitly,
} = require('../../assemblers/_shared/hymn-label');

// Labels that legitimately carry a digit. These are real editorial descriptors,
// not parse artifacts, and must survive any cleanup.
const LEGITIMATE_NUMERIC = [
  '(24 stichera by Simeon the Translator)',
  '(Holy 40 Martyrs)',
  '(for the 42 Martyrs) (Called from on high)',
  '(from the 2nd Canon of Pentecost, by John of',
];

describe('hymn label hygiene (stichera.label)', () => {
  const db = openDb();

  it('has a database to check', () => {
    assert.ok(db, 'storage/oca.db is missing — the rest of this suite cannot run');
  });

  it('no label ends in a glued footnote digit (the N6 class)', () => {
    if (!db) return;
    const rows = db.prepare(
      `SELECT id, label FROM stichera WHERE label GLOB '*[:;] [0-9]' ORDER BY id`
    ).all();
    assert.deepEqual(
      rows, [],
      `labels still carry a trailing footnote digit:\n` +
      rows.map(r => `  id ${r.id}: ${JSON.stringify(r.label)}`).join('\n')
    );
  });

  it('no label misspells "unmercenaries"', () => {
    if (!db) return;
    const rows = db.prepare(
      `SELECT id, label FROM stichera
        WHERE (label LIKE '%unmerc%' OR label LIKE '%unmec%')
          AND label NOT LIKE '%unmercenar%'
        ORDER BY id`
    ).all();
    assert.deepEqual(
      rows, [],
      `labels still misspell "unmercenaries":\n` +
      rows.map(r => `  id ${r.id}: ${JSON.stringify(r.label)}`).join('\n')
    );
  });

  it('no feast-window Glory row carries a bare saint\'s descriptor (scrape bleed)', () => {
    if (!db) return;
    // On an Afterfeast / Forefeast / Prefeast / Leavetaking day the Menaion row
    // is the feast's commemoration and hosts the co-saint's hymns too; the St
    // Sergius scrape stamped the saint's bare descriptor on the whole day, the
    // FEAST's doxastikon included (2026-01-08 eve: "the holy martyr" printed
    // over the Theophany troparion at the Aposticha Glory). A feast-window
    // Glory row must therefore say whose it is: the feast's carries a feast
    // label ("the feast", "the forefeast", "(for the Feast…)"); a saint's
    // carries the explicit "(for X)" form — the only form a feast-window Lord I
    // Call Glory honours (hymn-label.js preferRowLabelInFeastWindow), so a bare
    // descriptor there would print the feast's title over the saint's hymn.
    // Migration: storage/migrations/2026-12-13-feast-window-glory-labels.sql.
    const ALLOWED = new Map([
      // 1-13 Aposticha Glory "Thou didst reach the life of the angels…" IS the
      // Sinai/Raithu fathers' hymn, and the Aposticha Glory prints a bare
      // descriptor (aposticha.js preferOwn), so this label is right as stored.
      [10801, 'the venerable fathers'],
    ]);
    const rows = db.prepare(
      `SELECT s.id, s.section, c.month, c.day, c.title, s.label
         FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
        WHERE s."order" = 0 AND s.section IN ('lordICall', 'aposticha')`
    ).all();
    const window = rows.filter(r => isFeastWindowTitle(r.title));
    // Falsification guard: a title-format change would empty this set and
    // pass the rule vacuously. 2026-12-13: 92 rows.
    assert.ok(window.length >= 60, `precondition: feast-window Glory rows found (${window.length})`);
    const bad = window.filter(r => {
      const subject = labelSubject(r.label);
      if (!subject || /feast/.test(subject)) return false;
      if (namesSubjectExplicitly(r.label)) return false;
      return ALLOWED.get(r.id) !== r.label;
    });
    assert.deepEqual(
      bad.map(r => `${r.month}-${r.day} ${r.section} id ${r.id}: ${JSON.stringify(r.label)}`), [],
      'feast-window Glory rows carry a bare saint\'s descriptor. Read the TEXT: the ' +
      'feast\'s hymn takes "the feast"; a saint\'s takes "(for St. X)".'
    );
    // Every allow-listed row must still exist as listed, or the entry is stale.
    for (const [id, label] of ALLOWED) {
      assert.ok(window.some(r => r.id === id && r.label === label), `stale allow-list entry: id ${id}`);
    }
  });

  it('keeps the labels that legitimately contain a digit', () => {
    if (!db) return;
    // Falsification guard: if this list goes empty the two rules above would
    // pass vacuously on a table that had simply lost its numeric labels.
    const found = db.prepare(
      `SELECT DISTINCT label FROM stichera WHERE label GLOB '*[0-9]*' ORDER BY label`
    ).all().map(r => r.label);
    assert.deepEqual(
      found, LEGITIMATE_NUMERIC,
      'the set of digit-bearing labels changed; a real descriptor may have been ' +
      'stripped by a cleanup, or a new artifact family has appeared'
    );
  });
});
