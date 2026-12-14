'use strict';

/**
 * Feature contract: every stored hymn is well-formed English in BOTH registers.
 *
 * ── WHY THIS EXISTS ───────────────────────────────────────────────────────────
 *
 * On 2026-10-05 a session fixed, in one sitting:
 *
 *   - 61 truncated verb stems ("thou didst conceiv", "didst denounc" x9,
 *     "didst acquir" x8), 44 of them in `troparia`
 *   - 18 rows whose MODERN rendering read "You evered instruct yourself" and
 *     "for whom you alsoed pray"
 *   - 6 objective-case errors ("the Russian Church reveres thou as a priest")
 *   - 3 rows opening with a podoben melody name instead of a verse, one of them
 *     register-mangled into "Thou Have Given A Sign"
 *
 * Every one of those is a defect in a TRANSFORM, not in the data — and every one
 * would have come back, because the fix for the previous round had been applied
 * to the rows rather than to the code. `scripts/yy-to-tt.js` carries a
 * hand-maintained E_STEM_BASES list that had been grown one verb at a time since
 * at least 2026-06-19 ("'provide' -> 'didst provid'" is in its comments), and 61
 * sites accumulated behind it. The adverb bug had been serving ungrammatical text
 * to every modern-register parish for as long as it existed.
 *
 * None of it was caught by `drift:check`, `audit:quick`, 367 contract tests or
 * 232 unit tests, because nothing asserted that rendered text is well formed.
 * This file is that assertion. It is deliberately a corpus sweep rather than an
 * audit rule: these are properties of the stored text, independent of any date or
 * service, so a per-date rule would report the same row on dozens of dates.
 *
 * ── HOW TO ADD A CLASS ───────────────────────────────────────────────────────
 *
 * Assert ZERO wherever the class is clean, so the gate is a wall and not a
 * watermark. Use a baseline only for a class with a real backlog, and write the
 * ids down so the list can only shrink. Every pattern here must be whole-word:
 * an earlier version of the adverb check used \w* and flagged "strengthened" via
 * "thened".
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..', '..');
const { applyYouYour } = require(path.join(ROOT, 'server-lib', 'assemble', 'pronouns'));

// OCA_DB_PATH (honoured by server-lib/cache/sqlite.js too) lets a run point at
// a pre-fix copy, which is how each invariant here is falsified.
const db = new DatabaseSync(process.env.OCA_DB_PATH || path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });

/** Every sung text we hold, from both tables. */
function corpus() {
  const out = [];
  for (const tbl of ['stichera', 'troparia']) {
    for (const r of db.prepare(`SELECT id, text FROM ${tbl}`).all()) {
      if (r.text) out.push({ tbl, id: r.id, text: r.text });
    }
  }
  return out;
}

const ROWS = corpus();
const where = (r) => `${r.tbl} ${r.id}`;

// A stem yy-to-tt produced by removing "-ed" from a verb whose root keeps its
// final 'e' (or doubles a consonant). Each of these is a non-word.
const TRUNCATED_STEMS = ['persuad', 'denounc', 'acquir', 'increas', 'prov', 'caus',
  'cleans', 'rebuk', 'consum', 'escap', 'convers', 'conceiv', 'advanc', 'plac',
  'judg', 'sacrific', 'rever', 'repos', 'pledg', 'exchang', 'nurtur', 'announc',
  'mov', 'cal', 'fil', 'kil', 'sham', 'wip', 'dar', 'tam', 'chok'];

// An adverb that applyYouYour ran through verbToPast. Whole words only.
const CONJUGATED_ADVERBS = ['evered', 'alsoed', 'aloned', 'nevered', 'thused',
  'soed', 'indeeded', 'nowed', 'thened', 'likewised', 'alreadyed', 'firsted',
  'onlyed', 'agained', 'stillled', 'trulyed'];

describe('Feature contract: stored text is well-formed in both registers', () => {
  it('the sweep sees the whole corpus', () => {
    // Guards every assertion below: a vacuous sweep passes everything.
    assert.ok(ROWS.length > 10000, `only ${ROWS.length} rows loaded`);
  });

  it('INV-1: no truncated verb stem after an auxiliary', () => {
    // "In the midst of the unbearable fire thou didst cal upon God" shipped to
    // production, and was on a list of 10 rows a 2026-09-20 commit recorded as
    // already corrected — id 40718 had been missed.
    const re = new RegExp(
      `\\b(?:didst|dost|doth|to|shalt|wilt|canst|mayest|couldst|wouldst|shouldst)\\s+(?:${TRUNCATED_STEMS.join('|')})\\b`,
      'i');
    const bad = ROWS.filter((r) => re.test(r.text))
      .map((r) => `${where(r)}: ${r.text.match(re)[0]}`);
    assert.deepEqual(bad, [], `truncated verb stems:\n  ${bad.join('\n  ')}`);
  });

  it('INV-2: no conjugated adverb in the modern rendering', () => {
    // The bug fired only in the yy direction, so the stored tt looked fine and
    // nothing that read the stored text could see it.
    const re = new RegExp(`\\b(?:${CONJUGATED_ADVERBS.join('|')})\\b`);
    const bad = [];
    for (const r of ROWS) {
      const y = applyYouYour(r.text);
      if (re.test(y)) bad.push(`${where(r)}: ${y.match(re)[0]}`);
    }
    assert.deepEqual(bad, [], `adverbs conjugated by applyYouYour:\n  ${bad.join('\n  ')}`);
  });

  it('INV-3: no reflexive pronoun carrying a past-tense suffix', () => {
    // "Thou didst ally thyself" rendered "You ally thyselfed": the verb ends in
    // -ly, so it was mis-read as an adverb and the suffix landed on the pronoun.
    //
    // Matches any suffix glued after "self", not just "-ed": the first version
    // of this pattern was /\w*selfed\b/ and missed "thyselfeded", which is what
    // the transform actually produced on already-mangled input. "yourselves" is
    // excluded as the legitimate plural.
    const re = /\b(?:my|thy|your|him|her|it|our|them)self(?!\b|ves\b|'s\b|’s\b)[a-z]+\b/;
    const bad = [];
    for (const r of ROWS) {
      const y = applyYouYour(r.text);
      if (re.test(y)) bad.push(`${where(r)}: ${y.match(re)[0]}`);
    }
    assert.deepEqual(bad, [], `reflexive artifacts:\n  ${bad.join('\n  ')}`);
  });

  it('INV-4: no objective-case "thou" where "thee" is required', () => {
    // "the Russian Church reveres thou as a priest". The discriminator is what
    // FOLLOWS: a subject "thou" is followed by a verb ("thou didst", "thou
    // prayest"), an object by punctuation or a preposition.
    //
    // "for thou" is excluded on purpose — it is overwhelmingly the conjunction
    // "because" ("for thou art good"), and including it produced 59 false
    // positives against 6 real ones.
    const PREP = 'to|unto|with|in|on|of|before|by|through|from|against|upon|at|among|' +
                 'amongst|beside|above|beneath|within|without|beyond|about|around|' +
                 'behind|between|over|under|toward|towards|concerning';
    const AFTER = '[,;:.!?]|as\\b|in\\b|with\\b|to\\b|for\\b|from\\b|by\\b|of\\b|on\\b|' +
                  'at\\b|the\\b|a\\b|an\\b|and\\b|O\\b|who\\b|that\\b|which\\b';
    const re = new RegExp(`\\b(?:(?:${PREP})|\\w+(?:ns|ds|ts|es|eth))\\s+[Tt]hou\\s*(?=${AFTER})`);
    const bad = ROWS.filter((r) => re.test(r.text))
      .map((r) => `${where(r)}: …${r.text.match(re)[0]}…`);
    assert.deepEqual(bad, [], `objective-case "thou":\n  ${bad.join('\n  ')}`);
  });

  it('INV-9: no oca.org footnote digit glued to a word', () => {
    // "and to know You, the Dayspring2 from on High": the Nativity troparion
    // printed a stray "2" on every service of the feast's 7 days, in both
    // registers, until 2026-12-13 (86 of 108 renders Dec 24 - Jan 1). 94
    // troparia rows carried one ("exploit2", "Trinity1", "Liubov1"), all
    // footnotes. drift:check's FOOTNOTE_RE saw only a digit AFTER punctuation
    // ("waters,1"), and drift:check is not a gate. No hymn puts a digit
    // against a letter, so this is a wall.
    const re = /[A-Za-zÀ-ɏͰ-ϿḀ-ỿ][1-9]\d?(?![\dA-Za-z])/;
    const bad = ROWS.filter((r) => re.test(r.text))
      .map((r) => `${where(r)}: …${r.text.match(re)[0]}…`);
    assert.deepEqual(bad, [], `footnote digits glued to a word:\n  ${bad.join('\n  ')}`);
  });

  // ── Baselined: a real backlog, so the gate ratchets rather than walls ───────
  //
  // A hymn whose text starts lower-case is either a page-break fragment (the
  // 2026-10-05 Daily Octoechos write shipped three of those) or, more often
  // here, a rubric glued to the front of the verse: "of the feast, in the same
  // tone, He Who is borne upon the cherubim". drift:check reports "Rubric bleed
  // in sung text: clean" on every one of these, so its detector is narrower than
  // this one-line signal.
  //
  // Repairing them needs the source each row came from, not a regex, so they are
  // listed instead of asserted away. The list may SHRINK, never grow.
  // 7 of the original 10 were a rubric glued to the FRONT of an otherwise whole
  // hymn and were stripped on 2026-10-05 (8388, 8416, 8454, 8543, 8893, 9122,
  // 9486). The 3 that remain are genuine fragments: the head of the hymn is gone,
  // and it is gone because the scraper merged several hymns into the ADJACENT row
  // (see RUBRIC_IN_TEXT_BASELINE below — 8630's head is inside the 1,770-character
  // blob at 8629). Repairing them means re-deriving those commemorations from
  // source, not patching text, so they stay listed.
  // 8630 was repaired 2026-10-05: 05-27's Theotokion had been split across order 0
  // and order 2, and the source (st-sergius.org Emenaion) reunited it — the lost
  // words were "O Virgin Sovereign Lady, * entreat". The blob at order 1 was split
  // into the three stichera the source appoints, and the Stavrotheotokion moved to
  // order -1 where for-date.js looks for it.
  //
  // 8393 and 9030 remain: both are tails whose head sits in a NEIGHBOUR row, and
  // repairing them means the same restructuring applied to a commemoration whose
  // row-to-source mapping I could not establish — 9030's sibling at order 3 holds a
  // hymn that is not among the three the source appoints.
  const MID_SENTENCE_BASELINE = new Set([
    'stichera 8393', 'stichera 9030',
  ]);

  // Rubric language INSIDE a sung text — the instruction a choir is handed as if
  // it were a verse. drift:check reports "Rubric bleed in sung text: clean" on
  // every one of these 30, so its detector is keyed on something narrower.
  //
  // This is live: on 2026-06-04 a Lord-I-Call sticheron reads "...ask God to grant
  // great mercy unto all. But if Alleluia is to be chanted at Matins instead of
  // 'God is the Lord ...,' we sing first the following Stichera of the Theotokos,
  // in the same melody: O Mistress, wrest me from the hands of the serpent..." —
  // a rubric plus three further hymns, printed as one piece.
  //
  // These are the ROOT of the fragment class: a row that swallowed its neighbours
  // is why the neighbour has no head. Ratcheted, not asserted away, because the
  // repair is a re-scrape of the affected commemorations.
  // PAID OFF 2026-10-05, 23 -> 0. The 23 rows were repaired from the source
  // (st-sergius.org Emenaion): 15 had the rubric stripped and their conditional
  // hymn kept, 7 were truncated at the rubric with the tail preserved to
  // audit/rubric-bleed-tails.json, and 1 (row 9509, 67 characters of rubric with
  // no hymn in it) was deleted — safe because for-date.js:178 renumbers numbered
  // stichera through its own counter, so a gap in `order` is inert.
  //
  // 62 rows were also tagged by the source's own role (49 alternative-set, 104
  // stavrotheotokion in total). That is what actually stops them being sung:
  // for-date.js:353 filters both roles out of numbered stichera. Tagging only the
  // rubric-BEARING row was not enough — on 12-19 the conditional set is three
  // rows plus a Stavrotheotokion, and the other three kept rendering as stichera
  // 4-6 of the Boniface Vespers.
  //
  // Asserting ZERO now, so this is a wall and not a watermark. If an entry ever
  // has to come back, it belongs in this list with its date and its reason.
  const RUBRIC_IN_TEXT_BASELINE = new Set([]);

  // Objective-case "thou" after an INFINITIVE or a PARTICIPLE, which INV-4's
  // preceding-word test never looked at: "and to know Thou, the Dayspring from on
  // High" (the Nativity troparion, 7 tt rows, repaired 2026-12-13 to OCA's own
  // text) and "Knowing Thou, we sing Thy praises" (9 rows). All are yy-to-tt
  // conversions of a "you" that was an object. 41 rows remain, and every one read
  // is a real error ("to see Thou, the King", "making thou a vessel"). Repairing
  // them is a re-derivation from source (or a better transform), not a regex, so
  // they are listed. The list may SHRINK, never grow.
  const OBJECT_THOU_BASELINE = new Set([
    'stichera 8250', 'stichera 8343', 'stichera 8428', 'stichera 8546', 'stichera 8593',
    'stichera 8669', 'stichera 8701', 'stichera 8979', 'stichera 9156', 'stichera 9165',
    'stichera 9361', 'stichera 9543', 'stichera 9554', 'troparia 36847', 'troparia 36890',
    'troparia 36893', 'troparia 36903', 'troparia 36927', 'troparia 36938', 'troparia 36953',
    'troparia 36961', 'troparia 36974', 'troparia 36994', 'troparia 37277', 'troparia 37315',
    'troparia 37391', 'troparia 37711', 'troparia 38506', 'troparia 38717', 'troparia 38738',
    'troparia 39022', 'troparia 39030', 'troparia 39062', 'troparia 39131', 'troparia 39552',
    'troparia 39721', 'troparia 40429', 'troparia 40687', 'troparia 40747', 'troparia 40808',
    'troparia 40818',
  ]);
  // Same AFTER discriminator as INV-4: an object "thou" is followed by
  // punctuation or a preposition/article, a subject one by its verb.
  const OBJECT_THOU_RE = new RegExp(
    '\\b(?:to\\s+[a-z]+|[A-Za-z]+ing)\\s+[Tt]hou\\s*(?=' +
    '[,;:.!?]|as\\b|in\\b|with\\b|to\\b|for\\b|from\\b|by\\b|of\\b|on\\b|' +
    'at\\b|the\\b|a\\b|an\\b|and\\b|O\\b|who\\b|that\\b|which\\b)');

  it('INV-10: no NEW objective-case "thou" after an infinitive or participle', () => {
    const added = ROWS.filter((r) => OBJECT_THOU_RE.test(r.text))
      .filter((r) => !OBJECT_THOU_BASELINE.has(where(r)))
      .map((r) => `${where(r)}: …${r.text.match(OBJECT_THOU_RE)[0]}…`);
    assert.deepEqual(added, [], `objective-case "thou" (should be "thee"):\n  ${added.join('\n  ')}`);
  });

  it('INV-11: the objective-thou baseline carries no stale entry', () => {
    const found = new Set(ROWS.filter((r) => OBJECT_THOU_RE.test(r.text)).map(where));
    const stale = [...OBJECT_THOU_BASELINE].filter((k) => !found.has(k));
    assert.deepEqual(stale, [],
      `repaired — delete these from OBJECT_THOU_BASELINE:\n  ${stale.join('\n  ')}`);
  });

  // Keyed on the CONDITIONAL constructions that actually mark a rubric, not on
  // bare phrases. Three false positives taught the difference: row 9141 reads
  // "we chant psalms today, Master" and rows 6306/8233 read "Therefore we sing:
  // 'O Christ our God…'" — all three are verse, and a loose /we chant|we sing:/
  // flagged every one of them as a defect.
  const RUBRIC_RE = new RegExp([
    'But if\\b', 'If\\s+[“"]?(?:Alleluia|God is the Lord)',
    'is to be (?:chanted|sung) at Matins', 'we (?:chant|sing) the following',
    'we sing first', '\\(Instead of [^)]{0,60}we (?:sing|chant)',
    'in the same (?:melody|tone)[:,]', 'from the (?:Triodion|Pentecostarion|Oktoechos)',
    'Or this Theotokion', 'another Troparion',
    '\\(After the (?:first|second|third) reading',
  ].join('|'), 'i');

  it('INV-5: no NEW hymn begins mid-sentence', () => {
    const found = ROWS.filter((r) => /^[a-z]/.test(r.text.trim())).map(where);
    const added = found.filter((k) => !MID_SENTENCE_BASELINE.has(k));
    assert.deepEqual(added, [],
      `new mid-sentence hymns — a rubric bleed or a page-break fragment:\n  ${added.join('\n  ')}`);
  });

  it('INV-7: no NEW rubric language inside a sung text', () => {
    const found = ROWS.filter((r) => RUBRIC_RE.test(r.text)).map(where);
    const added = found.filter((k) => !RUBRIC_IN_TEXT_BASELINE.has(k));
    assert.deepEqual(added, [],
      `a rubric is being printed as part of a verse:\n  ${added.join('\n  ')}`);
  });

  it('INV-8: the rubric baseline carries no stale entry', () => {
    const found = new Set(ROWS.filter((r) => RUBRIC_RE.test(r.text)).map(where));
    const stale = [...RUBRIC_IN_TEXT_BASELINE].filter((k) => !found.has(k));
    assert.deepEqual(stale, [],
      `repaired — delete these from RUBRIC_IN_TEXT_BASELINE:\n  ${stale.join('\n  ')}`);
  });

  it('INV-6: the mid-sentence baseline carries no stale entry', () => {
    // The other half of a ratchet, and the half that is usually left out: once a
    // row is repaired its id must leave the list, or the list quietly becomes a
    // licence for the bug to come back on that row.
    const found = new Set(ROWS.filter((r) => /^[a-z]/.test(r.text.trim())).map(where));
    const stale = [...MID_SENTENCE_BASELINE].filter((k) => !found.has(k));
    assert.deepEqual(stale, [],
      `repaired — delete these from MID_SENTENCE_BASELINE:\n  ${stale.join('\n  ')}`);
  });
});
