#!/usr/bin/env node
'use strict';

// Paschal-commemorations scan — a Triodion / Pentecostarion day stored in
// `commemorations` on a FIXED month-day.
//
// The sibling of movable-projection-scan.js, for the other table. That scan
// finds movable STICHERA on a fixed saint; this one finds the movable
// COMMEMORATION itself keyed by month-day. OCA publishes by calendar date, so a
// scrape of the year a movable day fell on some date stored it on that date,
// and every later year served it there. In 2027 the Sunday of Orthodoxy
// (03-21) sang the 4th Saturday of Lent's troparion, St John Climacus (04-11)
// Holy Saturday's, and Monday 03-01 the Sunday of Orthodoxy's — 40 rows, every
// one correctly labelled, `audit:date` 0/0/0. The fix (2026-12-13) is the
// `pascha_offset` key: see server-lib/sources/paschal-commemorations.js and
// storage/migrations/2026-12-13-triodion-commemorations-pascha-offset-*.sql.
//
// Three rules. Each names a commemoration; a key is `<rule>:<id>`.
//
//   A  copy     (structural) An UNKEYED row ALL of whose troparia and
//               kontakia are, word for word, one pascha-keyed row's. A
//               re-scrape of a movable day onto a fixed date lands here
//               whatever it is titled; a feast that merely shares one hymn
//               with a movable day (the Cross troparion) does not.
//   B  title    An UNKEYED row whose title names a Triodion / Pentecostarion
//               day. Catches a movable day whose hymns are new to the table.
//               The day-of-the-week windows (Sunday of the Forefathers, the
//               Sunday before the Nativity) are registered in
//               movable-commemorations.js and are not flagged.
//   C  key      (consistency) A KEYED row whose month-day is not where its
//               offset falls in any year 1900-2099, or whose offset lies
//               outside the Triodion..All Saints span. The month-day of a keyed
//               row is the date it was scraped on, so a key that could never
//               have fallen there is a mis-key of the key.
//
//   node scripts/paschal-commemorations-scan.js
//   node scripts/paschal-commemorations-scan.js --check audit/paschal-commemorations-baseline.json
//   node scripts/paschal-commemorations-scan.js --capture-baseline audit/paschal-commemorations-baseline.json
//
// --check exits 2 on a key the baseline does not list. The baseline's `notes`
// say why each known key is not a defect, or what it is waiting on.

const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const { calculatePascha } = require(path.join(ROOT, 'calendar', 'computus'));
const { isMovableCommemoration } = require(path.join(ROOT, 'server-lib', 'sources', 'movable-commemorations'));

// Days from Pascha: the Sunday of the Publican and the Pharisee is -70, the
// Sunday of All Saints +56, the Synaxis of the Saints of North America (the
// 2nd Sunday after Pentecost) +63. The keyed rows live inside that span.
const SPAN = { from: -70, to: 63 };

// Titles that name a Triodion / Pentecostarion day (rule B). Lexical by
// necessity — a brand-new day has nothing structural to match — so rule A
// carries the structural weight and this one is the backstop.
const PASCHAL_TITLE = new RegExp([
  '^Great and Holy ',
  '^Holy and Great ',
  '^HOLY PASCHA',
  '^Bright (?:Mon|Tues|Wednes|Thurs|Fri|Satur)day',
  '^Antipascha',
  '^Thomas Sunday',
  '^Midfeast of Pentecost',
  '^Leavetaking of Pascha',
  '^Postfeast of Pentecost',
  '^The Ascension of our Lord',
  '^Holy Pentecost',
  '^Synaxis of All Saints$',
  // The 2nd Sunday after Pentecost in the OCA. Was on fixed 6-14 (its 2026
  // date) until 2026-12-21: 2027 sang it on Monday 06-14, not Sunday 07-04.
  '^Synaxis of (?:All )?(?:the )?Saints of North America',
  '^\\d+(?:st|nd|rd|th) (?:Sunday|Saturday) of Great Lent',
  '^Sunday of (?:the |Orthodoxy|Meatfare|Cheesefare|St )',
  '^Saturday of (?:Meatfare|Cheesefare)',
  '^Memorial Saturday',
  '^(?:The Raising of )?Lazarus Saturday',
  '^The Raising of Lazarus',
  '^Entry of Our Lord into Jerusalem',
  '^Commemoration of the Holy Fathers of the First Ecumenical Council',
  // The Fathers of the Six and of the Seventh Councils keep a Sunday window,
  // not a Pascha distance; flagged here until movable-commemorations.js
  // registers them.
  'Fathers of the .*Councils?$',
].join('|'), 'i');

function norm(s) {
  return String(s || '')
    .replace(/^\s*\((?:[^)]*)\)\s*/, '')        // (Podoben: …), (Original Melody)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Hymns shorter than this are formulae, not a copied hymn ("Alleluia").
const MIN_LEN = 60;

/** Pascha + offset as 'M-D' for every year 1900-2099. */
function datesOf(offset) {
  const out = new Set();
  for (let y = 1900; y <= 2099; y++) {
    const d = new Date(calculatePascha(y).getTime() + offset * 86400000);
    out.add(`${d.getUTCMonth() + 1}-${d.getUTCDate()}`);
  }
  return out;
}

function scan(db) {
  const cols = db.prepare('PRAGMA table_info(commemorations)').all().map(c => c.name);
  const hasKey = cols.includes('pascha_offset');
  const comms = db.prepare(`
    SELECT id, month, day, title${hasKey ? ', pascha_offset' : ', NULL AS pascha_offset'}
    FROM commemorations ORDER BY id
  `).all();
  const hymns = db.prepare(`
    SELECT commemoration_id AS cid, type, text FROM troparia
    WHERE pronoun = 'tt' AND type IN ('troparion', 'kontakion')
  `).all();

  const byId = new Map(comms.map(c => [c.id, c]));
  const keyedText = new Map();                            // norm(text) -> keyed comm
  for (const h of hymns) {
    const c = byId.get(h.cid);
    if (c?.pascha_offset == null) continue;
    const n = norm(h.text);
    if (n.length >= MIN_LEN && !keyedText.has(n)) keyedText.set(n, c);
  }

  const hits = [];
  const add = (rule, c, why) => hits.push({
    key: `${rule}:${c.id}`, rule, id: c.id, title: c.title,
    where: `${c.month}-${c.day}`, offset: c.pascha_offset, why,
  });

  // Rule A: every troparion / kontakion the unkeyed row has is ONE keyed
  // row's. A feast may share a hymn with a movable day — the Exaltation sings
  // the Cross troparion, the Image Not-Made-by-Hands the Sunday of Orthodoxy's,
  // Ven. Mary of Egypt (4-1) the 5th Sunday's kontakion — but each keeps a hymn
  // of its own. A copied day brings all of its hymns and nothing else.
  const own = new Map();                                  // cid -> [norm text]
  for (const h of hymns) {
    const c = byId.get(h.cid);
    if (!c || c.pascha_offset != null) continue;
    (own.get(c.id) || own.set(c.id, []).get(c.id)).push({ type: h.type, n: norm(h.text) });
  }
  for (const [cid, list] of own) {
    const twins = list.map(x => (x.n.length >= MIN_LEN ? keyedText.get(x.n) : null));
    if (!twins.length || twins.some(t => !t) || new Set(twins.map(t => t.id)).size !== 1) continue;
    const twin = twins[0];
    add('A', byId.get(cid), `${list.map(x => x.type).join(' + ')} = #${twin.id}'s `
      + `(${twin.title.slice(0, 40)}, Pascha${twin.pascha_offset >= 0 ? '+' : ''}${twin.pascha_offset})`);
  }

  for (const c of comms) {
    if (c.pascha_offset != null) continue;
    if (!PASCHAL_TITLE.test(c.title)) continue;
    if (isMovableCommemoration(c.title)) continue;
    add('B', c, 'title names a Triodion / Pentecostarion day; no pascha_offset');
  }

  for (const c of comms) {
    if (c.pascha_offset == null) continue;
    if (c.pascha_offset < SPAN.from || c.pascha_offset > SPAN.to) {
      add('C', c, `offset ${c.pascha_offset} outside ${SPAN.from}..${SPAN.to}`);
    } else if (!datesOf(c.pascha_offset).has(`${c.month}-${c.day}`)) {
      add('C', c, `Pascha${c.pascha_offset >= 0 ? '+' : ''}${c.pascha_offset} never falls on ${c.month}-${c.day}`);
    }
  }
  return { hits, keyed: comms.filter(c => c.pascha_offset != null).length, hasKey };
}

function describe(h) {
  return `${h.key.padEnd(7)} ${h.where.padEnd(5)} ${h.title.slice(0, 50).padEnd(50)}  ${h.why}`;
}

function main() {
  const argv        = process.argv.slice(2);
  const checkPath   = argv.includes('--check') ? argv[argv.indexOf('--check') + 1] : null;
  const capturePath = argv.includes('--capture-baseline')
    ? argv[argv.indexOf('--capture-baseline') + 1] : null;
  const dbPath      = argv.includes('--db') ? argv[argv.indexOf('--db') + 1] : null;

  let db;
  if (dbPath) {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(path.resolve(dbPath), { readOnly: true });
  } else {
    db = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite')).openDb();
  }
  if (!db) { console.log('[paschal-commemorations] no oca.db — skipped.'); return; }

  let res;
  try { res = scan(db); } finally { db.close(); }
  const { hits, keyed, hasKey } = res;
  const keys = hits.map(h => h.key).sort();

  if (capturePath) {
    const file = path.join(ROOT, capturePath);
    const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    const notes = {};
    for (const k of keys) notes[k] = prev.notes?.[k] || 'TODO: why this is known';
    fs.writeFileSync(file, JSON.stringify({ captured: new Date().toISOString(), keys, notes }, null, 2) + '\n');
    console.log(`[paschal-commemorations] baseline captured — ${keys.length} key(s) -> ${capturePath}`);
    return;
  }

  if (checkPath) {
    const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, checkPath), 'utf8'));
    const known    = new Set(baseline.keys || []);
    const added    = hits.filter(h => !known.has(h.key));
    const fixed    = [...known].filter(k => !keys.includes(k));
    if (!hasKey) {
      console.error('[paschal-commemorations] commemorations.pascha_offset is missing — run `npm run migrate`.');
      process.exit(2);
    }
    if (added.length) {
      console.error(`[paschal-commemorations] ${added.length} NEW movable commemoration(s) on a fixed date:`);
      for (const h of added) console.error(`  ${describe(h)}`);
      console.error('\nA Triodion / Pentecostarion day keyed by month-day is served on that date in');
      console.error('every year, and on its own day in none but the scrape year. Key it with');
      console.error('pascha_offset in a guarded migration (2026-12-13-triodion-commemorations-pascha-offset-keys.sql');
      console.error('is the model), or, if it is a fixed commemoration, record why in the baseline notes.');
      process.exit(2);
    }
    console.log(`[paschal-commemorations] OK — ${keyed} keyed, ${keys.length} known, 0 new.`
      + (fixed.length ? ` (${fixed.length} gone since baseline: ${fixed.join(', ')})` : ''));
    return;
  }

  console.log(`[paschal-commemorations] ${keyed} keyed by pascha_offset; ${hits.length} finding(s):\n`);
  for (const h of hits) console.log(`  ${describe(h)}`);
}

if (require.main === module) main();

module.exports = { scan, PASCHAL_TITLE };
