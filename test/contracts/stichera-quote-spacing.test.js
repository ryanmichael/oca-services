/**
 * Feature contract: a closing quote is never run into the next word.
 *
 * GL-145 (2026-12-21): the Glory at Lord I Call for Sts Peter and Paul (row
 * 7488, comm 1306, John the Monk) printed "Dost thou love Me?”In this way" on
 * the 06-28 eve, Vespers and Vigil. The OCA docx (reference/scrape/
 * 2024-06-29.docx and 2026-06-29.docx, main checkout) breaks the line there;
 * the scrape joined the lines without a space at all four breaks that sit
 * next to a curly quote. storage/migrations/2026-12-22-gl145-peter-paul-glory-
 * line-joins.sql puts the spaces back.
 *
 *   1. No stichera row has letter, sentence punctuation, closing quote,
 *      letter ("Me?”In") — the scan the ticket was found by.
 *   2. The Peter and Paul Glory, found by what it is (comm, section, order,
 *      incipit), carries all four joins with their spaces, and none without.
 *   3. The scan CAN fail: the row as it was stored trips it.
 *
 * Run: node --test test/contracts/stichera-quote-spacing.test.js
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { openDb } = require('../../server-lib/cache/sqlite');

// letter, sentence punctuation, closing double quote, letter
const RUN_TOGETHER = /[A-Za-z][.!?,;:]”[A-Za-z]/;

const JOINS = [
  ['love Me?”In this',    'love Me?” In this'],
  ['hidden things:“Lord', 'hidden things: “Lord'],
  ['I love Thee!”Then',   'I love Thee!” Then'],
  ['said to him:“Feed',   'said to him: “Feed'],
];

describe('stichera: a closing quote is followed by a space', () => {
  const db = openDb();

  it('has a database to check', () => {
    assert.ok(db, 'storage/oca.db is missing — the rest of this suite cannot run');
  });

  it('no stichera row runs a closing quote into the next word', () => {
    const hits = db.prepare('SELECT id, commemoration_id, section, "order", text FROM stichera').all()
      .filter((r) => RUN_TOGETHER.test(r.text))
      .map((r) => `${r.id} (comm ${r.commemoration_id} ${r.section}[${r.order}]): ` +
                  `"…${r.text.slice(Math.max(0, r.text.search(RUN_TOGETHER) - 20), r.text.search(RUN_TOGETHER) + 20)}…"`);
    assert.deepEqual(hits, [], `rows with a closing quote run into the next word:\n  ${hits.join('\n  ')}`);
  });

  it('the Peter and Paul Lord I Call Glory has its four line joins spaced', () => {
    const row = db.prepare(`
      SELECT s.text FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
       WHERE c.month = 6 AND c.day = 29 AND s.section = 'lordICall' AND s."order" = 0
         AND s.text LIKE 'Three times Christ asked Peter:%'`).get();
    assert.ok(row, '06-29 Lord I Call Glory "Three times Christ asked Peter" not found');
    for (const [bad, good] of JOINS) {
      assert.ok(row.text.includes(good), `missing "${good}"`);
      assert.ok(!row.text.includes(bad), `still run together: "${bad}"`);
    }
  });

  it('the scan CAN fail: the row as it was stored trips it', () => {
    const row = db.prepare(`
      SELECT s.text FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
       WHERE c.month = 6 AND c.day = 29 AND s.section = 'lordICall' AND s."order" = 0
         AND s.text LIKE 'Three times Christ asked Peter:%'`).get();
    let old = row.text;
    for (const [bad, good] of JOINS) old = old.replace(good, bad);
    assert.notEqual(old, row.text);
    assert.ok(RUN_TOGETHER.test(old), 'the scan does not catch the stored defect');
  });
});
