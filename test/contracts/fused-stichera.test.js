/**
 * Feature contract: one stichera row holds ONE hymn.
 *
 * On 2026-12-17 the choir packet for 12-23 found the Eve of the Nativity's
 * three Lord-I-Call stichera stored as one 1480-character row (9549), printed
 * as one hymn on one stichos. Every audit passed it. A survey found twelve
 * more fused rows (storage/migrations/2026-12-17-fused-stichera-*.sql); seven
 * had printed live on a weekday eve as one giant hymn.
 *
 * The detector is drift.js fusedSticheronSignals (length well above the
 * corpus, more than one St Sergius "**" final-phrase mark, an attribution
 * glued after a sentence end, one refrain closing two hymns). drift:check reports it; this suite GATES it,
 * because test:contracts runs in CI and drift:check does not.
 *
 *   1. No row in the DB trips the detector, except the listed long hymns.
 *   2. The detector CAN fail: each fused row that was split, re-joined from its
 *      pieces as it was stored, trips it again — and no piece does.
 *   3. Each long-hymn exception still names a real row that really is long
 *      (an exception that no longer matches anything is dead weight).
 *
 * Run: node --test test/contracts/fused-stichera.test.js
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { openDb } = require('../../server-lib/cache/sqlite');
const {
  fusedSticheronSignals, KNOWN_LONG_SINGLE_HYMNS,
} = require('../../server-lib/overlays/drift');

// Each split, found by WHAT it is (commemoration, section, first piece's
// incipit), not by the new rows' ids, which differ between lane DBs.
const SPLITS = [
  { what: '12-24 Eve of the Nativity (9549)',      comm: 2588, section: 'lordICall', incipit: 'O Thou Who art completely perfect', pieces: 3 },
  { what: 'Simeon the Translator (7233)',          comm: 777,  section: 'lordICall', incipit: 'The devil has prepared his weapons', pieces: 10 },
  { what: '02-01 forefeast of the Meeting (8355)', comm: 244,  section: 'lordICall', incipit: 'The honored temple prepareth', pieces: 2 },
  { what: '04-20 Anastasius of Sinai (8516)',     comm: 795,  section: 'lordICall', incipit: 'Emulating the God-seer of old', pieces: 3 },
  { what: '04-28 Jason (8531)',                    comm: 848,  section: 'lordICall', incipit: 'The blessed Jason, the stream', pieces: 3 },
  { what: '05-02 Athanasius (8547)',               comm: 879,  section: 'lordICall', incipit: 'O venerable father, divinely revealed', pieces: 3 },
  { what: '05-09 Christopher (8561)',              comm: 923,  section: 'lordICall', incipit: 'O most glorious Christopher', pieces: 2 },
  { what: '06-19 John of Shanghai (8707)',         comm: 1230, section: 'lordICall', incipit: 'Shall not one who is beloved', pieces: 4 },
  { what: '06-25 Forerunner (8732)',               comm: 1276, section: 'lordICall', incipit: 'When John was born', pieces: 3 },
  { what: '07-22 Mary Magdalene (8855)',           comm: 1469, section: 'lordICall', incipit: 'Bearing myrrh with tears', pieces: 3 },
  { what: '08-07 Transfiguration (8916)',          comm: 1573, section: 'lordICall', incipit: 'Before Thine honored Cross', pieces: 3 },
  // 09-06 Michael, Theotokia (9090) was split here on 2026-12-17 and then
  // DELETED with its other half the same day (GL-011): both pieces were
  // Martyr Eudoxius' Compline Theotokia, scraped into the Archangel's
  // Aposticha, so there is no row left to re-join.
  { what: '10-16 Longinus (9277)',                 comm: 2134, section: 'lordICall', incipit: 'O all-praised martyr Longinus, * seeing', pieces: 2 },
];

describe('fused stichera: one row, one hymn', () => {
  const db = openDb();

  it('has a database to check', () => {
    assert.ok(db, 'storage/oca.db is missing — the rest of this suite cannot run');
  });

  it('no stichera row looks like several hymns (except the listed long hymns)', () => {
    if (!db) return;
    const hits = [];
    for (const r of db.prepare('SELECT id, commemoration_id, section, "order", text FROM stichera').all()) {
      const known = KNOWN_LONG_SINGLE_HYMNS.get(r.id);
      if (known && r.text.startsWith(known)) continue;
      const reasons = fusedSticheronSignals(r.text);
      if (reasons.length) hits.push(`${r.id} comm=${r.commemoration_id} ${r.section}[${r.order}]: ${reasons.join('; ')}`);
    }
    assert.deepEqual(hits, [],
      'rows that look like several stichera fused into one (render the service, ' +
      'check the source, split in a migration):\n' + hits.join('\n'));
  });

  for (const s of SPLITS) {
    it(`the detector fires on the re-joined ${s.what}, and on none of its pieces`, () => {
      if (!db) return;
      const first = db.prepare(
        'SELECT "order" FROM stichera WHERE commemoration_id = ? AND section = ? AND text LIKE ?'
      ).get(s.comm, s.section, s.incipit + '%');
      assert.ok(first, `${s.what}: no row starting "${s.incipit}" in comm ${s.comm} ${s.section}`);
      const pieces = db.prepare(
        'SELECT text FROM stichera WHERE commemoration_id = ? AND section = ? AND "order" >= ? ORDER BY "order" LIMIT ?'
      ).all(s.comm, s.section, first.order, s.pieces).map(r => r.text);
      assert.equal(pieces.length, s.pieces, `${s.what}: expected ${s.pieces} consecutive rows`);
      for (const p of pieces) {
        assert.deepEqual(fusedSticheronSignals(p), [], `${s.what}: a piece still trips the detector: "${p.slice(0, 60)}…"`);
      }
      assert.ok(fusedSticheronSignals(pieces.join(' ')).length > 0,
        `${s.what}: the re-joined row no longer trips the detector — it would not catch this class again`);
    });
  }

  it('each long-hymn exception names a real row that the detector would flag', () => {
    if (!db) return;
    for (const [id, incipit] of KNOWN_LONG_SINGLE_HYMNS) {
      const r = db.prepare('SELECT text FROM stichera WHERE id = ?').get(id);
      assert.ok(r && r.text.startsWith(incipit), `exception ${id} no longer matches "${incipit}" — drop or re-key it`);
      assert.ok(fusedSticheronSignals(r.text).length > 0, `exception ${id} no longer trips the detector — drop it`);
    }
  });
});
