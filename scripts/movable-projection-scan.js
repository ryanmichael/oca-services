#!/usr/bin/env node
'use strict';

// Movable-service projection scan — a movable day's propers sitting on a
// FIXED-date commemoration.
//
// OCA publishes service texts by CALENDAR DATE. When a movable commemoration
// occupies a date (the Sunday of the Holy Fathers, a Lenten Sunday, a memorial
// Saturday), a scrape of that date captures the movable propers — and if it is
// then keyed by month-day, those texts land on whichever fixed saint our
// calendar holds there. The saint's own hymns are replaced wholesale and the
// render credits him with them, so the defect is audible but invisible to the
// structural audit: the rows are correctly LABELLED for the commemoration they
// sit on. `audit:date` was 0/0/0 on every instance found so far.
//
// The signal this scan uses is structural rather than textual. The same
// scrapes also populated the `blocks` table, and there they are keyed
// MOVABLY — `liturgical_key = pentecostarion.week.7.sunday`, `triodion.…`.
// So a `stichera` row whose text is already held in `blocks` under a movable
// key is a second, fixed-date projection of a movable service. The movable
// copy is the one the assembler serves for the real date; the fixed-date copy
// only corrupts whatever saint it landed on.
//
// Worked example (2026-10-29): comms 1090 (6-1, Day of the Holy Spirit) and
// 1216 (6-16, St Tikhon of Amathus) each held the complete 7th-Sunday-of-
// Pascha set — 3 Ascension idiomela, 4 of the Fathers and the Fathers' Glory,
// exactly as reference/orders/2026-0524 appoints — scraped from 2025-06-01 and
// 2024-06-16, the day that Sunday fell in each year. 2026-06-15 eve sang "The
// Lord has ascended into heaven" under St Tikhon's name in mid-June. Deleting
// both left 2026-05-23 eve byte-identical, because `blocks` serves it.
//
// Two buckets, reported separately:
//
//   projection — movable propers on a commemoration that is a FIXED saint.
//                A defect. Remediate by deleting the fixed-date rows once the
//                movable copy is confirmed to serve the real date.
//   movable-keyed — movable propers on a commemoration that is ITSELF a
//                movable day stored under a fixed month-day. Not this bug;
//                it is the known "Vespers is not movable" modelling gap, where
//                the record is only correct in the year it was keyed from.
//
// And a third, the same scrape read in the OTHER direction:
//
//   menaion-in-movable — a FIXED saint's own hymns stored in `blocks` under a
//                movable key. The scrape of a date that a movable day shared
//                with a saint carries the saint's Menaion service too, and
//                keyed movably it follows the movable day into every later
//                year. Worked example (GL-002, 2026-12-15): St George (04-23)
//                fell on Thursday of Thomas week in 2026, his service went into
//                `pentecostarion.week.2.thursday`, and 2027-05-12 eve sang his
//                doxastikon "As a tiller of the earth" at the Lord-I-Call
//                Glory, three weeks after his day. Keyed by liturgical_key.
//
//                The text match alone is symmetric — 04-23's fixed row (818)
//                also holds the Pentecostarion stichera of that same scrape —
//                so direction comes from the fixed saint's OWN copy: a hit is a
//                movable-key hymn whose text a fixed commemoration holds in a
//                row that does NOT attribute itself to a movable book
//                (Pentecostarion / Triodion). Those rows are the saint's.
//                Some keys are dormant (the generator never reads the slot);
//                the baseline lists them all and the render says which sing.
//
//   named-saint-in-movable — the same defect, found by the LABEL instead of
//                the text. menaion-in-movable needs the saint's own copy in
//                `stichera` and a scrape ON his month-day; a TRANSFERRED saint
//                has neither. Worked example (GL-042, 2026-12-17): St Tikhon
//                (04-07) fell in Holy Week 2026, the OCA moved him to Bright
//                Tuesday 04-14, his service went into `brightWeek.tuesday`, and
//                2027-05-03 eve sang 3 of his stichera and his Glory. His
//                commemoration has no `stichera` rows, and 04-14 is not 04-07.
//                But the OCA labels a saint's hymns in a combined service:
//                "from the Menaion, for St. Tikhon", "St. Tikhon", and the
//                readings "(St. Tikhon)". A movable day's own hymns never come
//                "from the Menaion". A label that names a saint by title (St.,
//                Ven., Martyr…) is the movable day's own only when that name is
//                in the day's own name ("St. Gregory Palamas" on "Sunday of St.
//                Gregory Palamas", variable-sources/liturgical-day-labels.json).
//                Author credits ("by St. Joseph") are not commemorations.
//                Keyed by liturgical_key.
//
//   node scripts/movable-projection-scan.js
//   node scripts/movable-projection-scan.js --check audit/movable-projection-baseline.json
//   node scripts/movable-projection-scan.js --capture-baseline audit/movable-projection-baseline.json
//
// --check exits 2 on a commemoration the baseline does not list, and does not
// fail on the known ones — a drift guard over a burn-down, the same shape as
// glory-theotokion, plural-address and rescrape-baseline. Remediation needs
// the OCA order read first (confirm the movable copy serves the real date
// before deleting anything), so the list shrinks a commemoration at a time.

const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Commemorations that are themselves movable days stored under a fixed
// month-day. Their movable-book content is expected; the fixed key is the
// modelling gap, not a mis-key.
const MOVABLE_TITLE = new RegExp([
  '^Great and Holy ',
  '^HOLY PASCHA',
  '^Bright ',
  '^Antipascha',
  '^Postfeast of Pentecost',
  '^The Ascension of our Lord',
  '^Holy Pentecost',
  '^\\d+(?:st|nd|rd|th) (?:Sunday|Saturday) of Great Lent',
  '^Sunday of ',
  '^Saturday of ',
  '^Memorial Saturday',
  '^The Raising of Lazarus',
  '^Sunday after ',
  '^Sunday before ',
  // The Ecumenical-Council Fathers are movable too — the Sunday before
  // Pentecost, the Sunday nearest July 16 and the Sunday on or after Oct 11 —
  // so their own propers are expected on them. Same three commemorations
  // exempted in drift.js's rank-saint_type rule, for the same reason.
  'Fathers of the .*Council',
].join('|'), 'i');

// Normalise for comparison: `blocks` stores a hymn split across rows and
// carries the "//" musical break marker, so neither equality nor a shared
// prefix is reliable. Shingles over normalised text survive both.
function norm(s) {
  return String(s || '')
    .replace(/\/\//g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A 120-character window, not a shorter one. Liturgical formulae are shared
// across books legitimately — "What shall we call thee, O…", "We bless thee, O
// Virgin Theotokos" — and at 40 chars they match three commemorations that
// hold no movable content at all (comms 5, 49, 145). Swept against the ten
// commemorations already known to carry this defect: 40 and 80 keep all ten
// but admit formulae, 120 keeps all ten with none, and 160 starts dropping
// true positives. A copied hymn shares its body; a formula shares an incipit.
const SHINGLE = 120;
const STRIDE  = 10;

function shingles(text) {
  const out = [];
  for (let i = 0; i + SHINGLE <= text.length; i += STRIDE) out.push(text.slice(i, i + SHINGLE));
  return out;
}

function scan() {
  const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
  const db = openDb();
  if (!db) return null;                                 // DB absent → skip
  try {
    for (const t of ['stichera', 'blocks']) {
      const exists = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
      ).get(t);
      if (!exists) return null;
    }

    // Index every movable-keyed hymn in `blocks` by shingle.
    const movable = db.prepare(`
      SELECT DISTINCT liturgical_key AS lk, text
      FROM blocks
      WHERE type = 'hymn' AND text IS NOT NULL
        AND (liturgical_key LIKE 'triodion.%' OR liturgical_key LIKE 'pentecostarion.%')
    `).all();

    const index = new Map();
    for (const m of movable) {
      const n = norm(m.text);
      if (n.length < SHINGLE) continue;
      for (const sh of shingles(n)) if (!index.has(sh)) index.set(sh, m.lk);
    }

    const rows = db.prepare(`
      SELECT s.id, s.section, s."order" AS ord, s.text, s.label, s.source_date,
             c.id AS cid, c.title, c.month, c.day
      FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
    `).all();

    const byComm = new Map();
    for (const r of rows) {
      const n = norm(r.text);
      if (n.length < SHINGLE) continue;
      let lk = null;
      for (const sh of shingles(n)) { lk = index.get(sh); if (lk) break; }
      if (!lk) continue;

      const bucket = MOVABLE_TITLE.test(r.title) ? 'movable-keyed' : 'projection';
      const key    = `${r.cid}:${bucket}`;
      if (!byComm.has(key)) {
        byComm.set(key, {
          key, bucket, cid: r.cid, title: r.title,
          where: `${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`,
          movableKey: lk, sourceDates: new Set(), rows: 0,
        });
      }
      const hit = byComm.get(key);
      hit.rows += 1;
      if (r.source_date) hit.sourceDates.add(r.source_date);
    }
    return [...byComm.values(), ...scanMenaionInMovable(db, rows), ...scanNamedSaintInMovable(db)];
  } finally {
    db.close();
  }
}

// Movable-key prefixes in `blocks`. Wider than the projection index above:
// Bright Week and Lent weekdays are movable days too, and their scrapes carry
// the Menaion saint of the scrape year (St Tikhon on Bright Tuesday 2026).
const MOVABLE_KEY = /^(?:triodion|pentecostarion|brightWeek|lent|holyWeek)\./;

// A fixed commemoration's row that names a movable book as its source is the
// movable day's hymn projected onto the saint (the `projection` bucket), not
// the saint's own. Only the saint's own rows give the direction.
const MOVABLE_BOOK_LABEL = /Pentecostarion|Triodion/i;

function scanMenaionInMovable(db, sticheraRows) {
  const comms = new Map(db.prepare(
    'SELECT id, title, pascha_offset FROM commemorations'
  ).all().map(c => [c.id, c]));

  // Index the saints' own hymns: fixed commemorations only (not a movable day
  // stored under a month-day, not a pascha_offset-keyed row), and only rows
  // that do not attribute themselves to a movable book.
  // A shingle can sit on several saints (shared General-Menaion or Triodion
  // texts), so each maps to every row that holds it.
  const ownIndex = new Map();
  for (const r of sticheraRows) {
    const c = comms.get(r.cid);
    if (!c || c.pascha_offset != null || MOVABLE_TITLE.test(c.title)) continue;
    if (r.label != null && MOVABLE_BOOK_LABEL.test(r.label)) continue;
    const n = norm(r.text);
    if (n.length < SHINGLE) continue;
    for (const sh of shingles(n)) {
      const list = ownIndex.get(sh) || [];
      if (!list.includes(r)) list.push(r);
      ownIndex.set(sh, list);
    }
  }

  const blocks = db.prepare(`
    SELECT liturgical_key AS lk, date, text
    FROM blocks
    WHERE type = 'hymn' AND text IS NOT NULL AND liturgical_key IS NOT NULL
  `).all().filter(b => MOVABLE_KEY.test(b.lk));

  const byKey = new Map();
  for (const b of blocks) {
    const n = norm(b.text);
    if (n.length < SHINGLE) continue;
    // The mechanism, not just a shared text: the movable day was scraped ON
    // the saint's own month-day (2026-04-23 → St George, 04-23). A text that
    // a saint shares with a movable day scraped on some other date is the
    // shared-hymn or `projection` case, not this one.
    const md = /^\d{4}-(\d{2})-(\d{2})$/.exec(b.date || '');
    if (!md) continue;
    let own = null;
    for (const sh of shingles(n)) {
      own = (ownIndex.get(sh) || []).find(r => r.month === +md[1] && r.day === +md[2]);
      if (own) break;
    }
    if (!own) continue;

    const key = `${b.lk}:menaion-in-movable`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key, bucket: 'menaion-in-movable', lk: b.lk,
        saints: new Map(), sourceDates: new Set(), rows: 0,
      });
    }
    const hit = byKey.get(key);
    hit.rows += 1;
    hit.saints.set(own.cid, `${String(own.month).padStart(2, '0')}-${String(own.day).padStart(2, '0')} #${own.cid} ${own.title.slice(0, 40)}`);
    if (b.date) hit.sourceDates.add(b.date);
  }
  return [...byKey.values()];
}

// The movable day's own name, for telling its own saint (the Sunday of St.
// Gregory Palamas) from a fixed one that shared the scrape date.
const DAY_LABELS = require(path.join(ROOT, 'variable-sources', 'liturgical-day-labels.json'));

function ownDayName(lk) {
  let m;
  if ((m = /^lent\.sunday\.(\d+)$/.exec(lk))) return DAY_LABELS.lentenSundays[m[1]] || '';
  if ((m = /^(holyWeek|brightWeek)\.(\w+)$/.exec(lk))) return (DAY_LABELS[m[1]] || {})[m[2]] || '';
  return DAY_LABELS.preLentenSundays[lk] || DAY_LABELS.pentecostarionFeasts[lk] || '';
}

const SAINT_TITLE = String.raw`(?:Sts?\.|Saints?|Ven\.|Venerable|Hieromartyrs?|Great-?martyrs?|Martyrs?|Apostles?|Prophets?|Righteous|Blessed)`;
// "St. Tikhon", "for St. Polycarp", "from the Menaion, for Ven. Titus"; the
// capture is the saint's first name. Not "for the Martyrs" (the Octoechos
// martyrikon): the title must be followed by a capitalised name.
const LABEL_SAINT  = new RegExp(String.raw`^(?:from the Menaion,\s*)?(?:for |to )?(?:the )?${SAINT_TITLE}\s+([A-Z][\w'’-]*)`);
const FROM_MENAION = /\bfrom the Menaion\b/i;
// A reading rubric credited to a saint: "(318) Hebrews 7:26-8:2 (St. Tikhon)".
const RUBRIC_SAINT = new RegExp(String.raw`\(${SAINT_TITLE}\s+([A-Z][\w'’-]*)[^)]*\)\s*$`);

function namedSaint(row) {
  const label = row.label || '';
  if (row.type === 'rubric') {
    const m = RUBRIC_SAINT.exec(row.text || '');
    return m ? { name: m[1], what: m[0].replace(/\s+$/, '') } : null;
  }
  if (!label || /^by\b/i.test(label)) return null;
  const m = LABEL_SAINT.exec(label);
  if (m) return { name: m[1], what: label };
  if (FROM_MENAION.test(label)) return { name: null, what: label };
  return null;
}

function scanNamedSaintInMovable(db) {
  const rows = db.prepare(`
    SELECT liturgical_key AS lk, date, type, label, text
    FROM blocks
    WHERE liturgical_key IS NOT NULL AND type IN ('hymn', 'rubric')
  `).all().filter(b => MOVABLE_KEY.test(b.lk));

  const byKey = new Map();
  for (const b of rows) {
    const hit = namedSaint(b);
    if (!hit) continue;
    // The movable day's own saint: his name is in the day's own name.
    if (hit.name && new RegExp(String.raw`\b${hit.name}\b`).test(ownDayName(b.lk))) continue;

    const key = `${b.lk}:named-saint-in-movable`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key, bucket: 'named-saint-in-movable', lk: b.lk,
        saints: new Map(), sourceDates: new Set(), rows: 0,
      });
    }
    const h = byKey.get(key);
    h.rows += 1;
    h.saints.set(hit.what, hit.what);
    if (b.date) h.sourceDates.add(b.date);
  }
  return [...byKey.values()];
}

function describe(h) {
  const src = h.sourceDates.size ? ` scraped ${[...h.sourceDates].sort().join(',')}` : '';
  if (h.bucket === 'menaion-in-movable' || h.bucket === 'named-saint-in-movable') {
    return `[${h.lk}]  ${h.rows} row(s)  holds ${[...h.saints.values()].join('; ')}${src}`;
  }
  return `${h.where}  #${h.cid}  ${h.rows} row(s)  ${h.title.slice(0, 44)}`
    + `  [${h.movableKey}]${src}`;
}

function main() {
  const argv        = process.argv.slice(2);
  const checkPath   = argv.includes('--check') ? argv[argv.indexOf('--check') + 1] : null;
  const capturePath = argv.includes('--capture-baseline')
    ? argv[argv.indexOf('--capture-baseline') + 1] : null;

  const hits = scan();
  if (hits === null) {
    console.log('[movable-projection] no stichera/blocks table — skipped.');
    return;
  }
  const projections = hits.filter(h => h.bucket === 'projection');
  const intrusions  = hits.filter(h => h.bucket === 'menaion-in-movable');
  const named       = hits.filter(h => h.bucket === 'named-saint-in-movable');
  // The defect buckets share one baseline; the suffix says which a key is.
  const reported    = [...projections, ...intrusions, ...named];
  const keys        = reported.map(h => h.key).sort();

  if (capturePath) {
    fs.writeFileSync(path.join(ROOT, capturePath),
      JSON.stringify({ captured: new Date().toISOString(), keys }, null, 2) + '\n');
    console.log(`[movable-projection] baseline captured — ${keys.length} key(s) -> ${capturePath}`);
    return;
  }

  if (checkPath) {
    const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, checkPath), 'utf8'));
    const known    = new Set(baseline.keys || []);
    const added    = keys.filter(k => !known.has(k));
    const fixed    = [...known].filter(k => !keys.includes(k));

    if (added.length) {
      const newProj = added.filter(k => k.endsWith(':projection'));
      const newIntr = added.filter(k => k.endsWith(':menaion-in-movable'));
      if (newProj.length) {
        console.error(`[movable-projection] ${newProj.length} NEW movable-service projection(s):`);
        for (const k of newProj) console.error(`  ${describe(reported.find(h => h.key === k))}`);
        console.error('\nA movable day\'s propers are sitting on a fixed saint, who will be');
        console.error('credited with them in the render. Confirm the movable copy in `blocks`');
        console.error('serves the real date, then delete the fixed-date rows.');
      }
      if (newIntr.length) {
        console.error(`[movable-projection] ${newIntr.length} NEW fixed saint's hymns under a movable key:`);
        for (const k of newIntr) console.error(`  ${describe(reported.find(h => h.key === k))}`);
        console.error('\nA fixed saint\'s Menaion hymns are stored in `blocks` under a movable');
        console.error('key, so they follow the movable day into years the saint is elsewhere.');
        console.error('Confirm the saint\'s own commemoration holds them, then delete the');
        console.error('movable-key rows (worked example: GL-002, St George on Thomas Thursday).');
      }
      const newNamed = added.filter(k => k.endsWith(':named-saint-in-movable'));
      if (newNamed.length) {
        console.error(`[movable-projection] ${newNamed.length} NEW movable key(s) labelled with a fixed saint:`);
        for (const k of newNamed) console.error(`  ${describe(reported.find(h => h.key === k))}`);
        console.error('\nRows under a movable key are labelled for a saint who is not that day\'s');
        console.error('own: a saint who shared (or was transferred onto) the scrape date. They');
        console.error('follow the movable day into every later year. Render the next year to see');
        console.error('which sing, then delete them and refill the slots from the movable book');
        console.error('(worked example: GL-042, St Tikhon on Bright Tuesday).');
      }
      process.exit(2);
    }
    console.log(`[movable-projection] OK — ${keys.length} known, 0 new.`
      + (fixed.length ? ` (${fixed.length} fixed since baseline: ${fixed.join(', ')})` : ''));
    return;
  }

  const movableKeyed = hits.filter(h => h.bucket === 'movable-keyed');
  console.log(`[movable-projection] ${projections.length} fixed saint(s) holding movable propers:\n`);
  for (const h of projections.sort((a, b) => a.where.localeCompare(b.where))) console.log(`  ${describe(h)}`);
  console.log(`\n  — and ${movableKeyed.length} movable commemoration(s) stored under a fixed`);
  console.log('    month-day, which is the "Vespers is not movable" gap, not this bug.');
  console.log(`\n[movable-projection] ${intrusions.length} movable key(s) holding a fixed saint's own hymns:\n`);
  for (const h of intrusions.sort((a, b) => a.lk.localeCompare(b.lk))) console.log(`  ${describe(h)}`);
  console.log(`\n[movable-projection] ${named.length} movable key(s) labelled with a fixed saint:\n`);
  for (const h of named.sort((a, b) => a.lk.localeCompare(b.lk))) console.log(`  ${describe(h)}`);
}

main();
