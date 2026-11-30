'use strict';

// N17 — the order=0 Glory slot of a multi-set Lord-I-Call block.
//
// A St Sergius Menaion day for a simple saint prints: the saint's stichera,
// "Glory… now and ever…: Theotokion", "Other Theotokia", "Stavrotheotokion".
// The parser kept that shape by tagging the extra rows `group_role =
// 'alternative-set'` / `'stavrotheotokion'`, which the assembler skips. But the
// tagging sweep never ran on order=0, the doxastikon slot, and the parser put
// there whatever it saw last before the alternatives, which was usually the
// day's Theotokion. The assembler reads order=0 as the saint's Glory, so the
// choir sang a Theotokion under "Glory to the Father…" credited to the saint,
// then a second Theotokion under "Now and ever…".
//
// 2026-11-28 eve (St Paramon) was found by reading the date, not by any check.
// D23 and the label rules passed it, because every row in the block carries the
// saint's label. 18 of the 65 commemorations in this population were mis-keyed
// that way (audit/multiset-lic-glory-triage.json).
//
// So the rule is about the SLOT, not the label. Every untagged order=0 row in a
// multi-set block must either
//   (a) be listed as a read-and-verified doxastikon in the triage ledger, and
//   (b) not address the Theotokos (the vocatives glory-theotokion-scan uses,
//       plus the forms that scan misses: a hyphenated "Sovereign-Lady",
//       "O Virgin and Lady", and a "Rejoice, O…! Rejoice, thou who…" chairetismos).
// (a) is what makes this a gate and not a heuristic. A truncated Theotokion
// ("…all my works are defiled. What,") carries no vocative at all, so the
// only way to catch the next one is to require that someone has read the row.
// (b) keeps a ledger entry from vouching for a row whose text was later
// replaced by a Theotokion.
//
// Fix for a finding: if it is the saint's own Glory, add it to the ledger with
// the evidence. If it is a Theotokion, move it to a free order and tag it
// `alternative-set`, and do not delete it. Removing order=0 is what N16
// follow-up 1 showed can make a date worse (the aposticha branch is gated on a
// Glory existing). For Lord-I-Call the weekday branch in for-date.js then sings
// one combined "Glory… now and ever…" (2231 fix, 2026-10-27).

const fs   = require('fs');
const path = require('path');

const ROOT   = path.resolve(__dirname, '..', '..', '..');
const LEDGER = path.join(ROOT, 'audit', 'multiset-lic-glory-triage.json');

const { ADDRESSES_THEOTOKOS } = require(path.join(ROOT, 'scripts', 'glory-theotokion-scan.js'));
const ALSO_THEOTOKOS = new RegExp([
  'O Sovereign-Lady\\b',
  'O Virgin and Lady\\b',
  'Rejoice, O [^!]{1,40}!\\s*\\*?\\s*Rejoice, thou who',
].join('|'));

function population(db) {
  return db.prepare(`
    WITH ms AS (
      SELECT DISTINCT commemoration_id AS cid FROM stichera
      WHERE section = 'lordICall' AND group_role IN ('alternative-set', 'stavrotheotokion'))
    SELECT s.id, s.text, c.id AS cid, c.title, c.month, c.day, c.saint_type
    FROM stichera s
    JOIN ms ON ms.cid = s.commemoration_id
    JOIN commemorations c ON c.id = s.commemoration_id
    WHERE s.section = 'lordICall' AND s."order" = 0 AND s.group_role IS NULL
  `).all();
}

module.exports = {
  id:             'D26-multiset-lic-glory-triaged',
  family:         'structure',
  severity:       'high',
  description:    'Every untagged order=0 (Glory) row in a multi-set Lord-I-Call block is a triaged saint doxastikon, never a Theotokion.',
  needsAssembled: false,
  // Reads the stichera table directly; anchored on one date so it runs once.
  appliesTo: (ctx) => ctx.date === '2026-01-01' && ctx.service === 'vespers',
  check: () => {
    const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
    const db = openDb();
    if (!db) return [];                                    // DB absent → skip
    let rows;
    try {
      const exists = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='stichera'").get();
      if (!exists) return [];
      rows = population(db);
    } finally {
      db.close();
    }

    const ledger = JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
    const verified = new Set(ledger.rows.filter(r => r.verdict === 'doxastikon').map(r => r.id));

    const findings = [];
    for (const r of rows) {
      if (r.saint_type === 'theotokos') continue;          // her Glory may address her
      const where = `${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`;
      const incipit = r.text.replace(/\s+/g, ' ').slice(0, 70);
      if (ADDRESSES_THEOTOKOS.test(r.text) || ALSO_THEOTOKOS.test(r.text)) {
        findings.push({
          message: `${where} comm #${r.cid} "${r.title.slice(0, 40)}": stichera #${r.id} at order=0 (the Glory) addresses the Theotokos — "${incipit}…". It is sung under "Glory to the Father…" as the saint's doxastikon.`,
          hint: 'Move it to a free order with group_role=\'alternative-set\' (do not delete it). See audit/multiset-lic-glory-triage.json.',
        });
      } else if (!verified.has(r.id)) {
        findings.push({
          message: `${where} comm #${r.cid} "${r.title.slice(0, 40)}": stichera #${r.id} sits untagged at order=0 of a multi-set Lord-I-Call block and has not been triaged — "${incipit}…".`,
          hint: 'Read it. If it is the saint\'s own Glory, add it to audit/multiset-lic-glory-triage.json as "doxastikon" with the evidence; otherwise re-key it as alternative-set.',
        });
      }
    }
    return findings;
  },
};
