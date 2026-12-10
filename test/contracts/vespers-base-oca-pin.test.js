/**
 * Contract: the Vespers base texts stay the OCA's own *Office of Vespers*.
 * Report: docs/vespers-base-vs-oca-office.md
 * Reference: test/contracts/fixtures/oca-office-of-vespers.json
 *   (regenerate with scripts/vespers-base-vs-oca.js from office-vespers.pdf)
 *
 * Why: on 2026-12-09 a Tyler reader read the OCA Psalm 140 ("…let me not eat
 * of their dainties") while we printed a Septuagint psalter. 183e79f had
 * swapped the base because "the parish uses" it. Parish wording belongs in
 * fixed-texts/variant-library/ (picked per parish), never in the base.
 *
 * If this test fails because you changed a pinned key:
 *   - parish wording → add a variant in fixed-texts/variant-library/, revert the base;
 *   - the base really was wrong → cite the OCA source, and update the fixture's
 *     `oca` text and the report in the same commit.
 * Do not re-label a pinned key's status to get green: INV-4 holds the list of
 * accepted divergences, and INV-5 holds the size of the pin set.
 *
 * Run: npm run test:contracts
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const BASE_PATH = path.join(ROOT, 'fixed-texts', 'vespers-fixed.json');
const { foldText, wordsOf, wordDiff } = require(path.join(ROOT, 'scripts', 'lib', 'oca-text-compare'));
const fixture = require('./fixtures/oca-office-of-vespers.json');

// Base keys that differ from the Office today, each awaiting a decision
// (see the report's Divergences table). Nothing may join this list silently.
const KNOWN_DIVERGENCES = [
  'prokeimenon.announcement', // "prokeimenon" vs OCA "prokimenon" (spelling)
  'dismissal.confirm',        // "Preserve … and" (Liturgy wording, f8844b7) vs OCA "Confirm … of"
];
// Pinned keys as of 2026-12-09. The pin set may grow, never shrink.
const MIN_PINNED = 100;

const PINNED = new Set(['matches', 'punctuation only']);

function readBase() {
  return JSON.parse(fs.readFileSync(BASE_PATH, 'utf8'));
}
function at(obj, segs) {
  return segs.reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function showDiff(ours, oca) {
  return wordDiff(wordsOf(ours), wordsOf(oca))
    .map(x => (x.op === '=' ? x.w : x.op === '-' ? `[-${x.w}-]` : `{+${x.w}+}`))
    .join(' ');
}

// Returns one failure per pinned key whose base text no longer matches the OCA.
function pinFailures(base) {
  const failures = [];
  for (const [key, ref] of Object.entries(fixture.keys)) {
    if (!PINNED.has(ref.status)) continue;
    const ours = at(base, ref.path);
    if (typeof ours !== 'string') {
      failures.push(`${key}: missing from vespers-fixed.json (renamed or moved? move the pin with it)`);
      continue;
    }
    const ok = ref.status === 'matches'
      ? foldText(ours) === foldText(ref.oca)
      : wordsOf(ours).join(' ') === wordsOf(ref.oca).join(' ');
    if (!ok) {
      failures.push(`${key} (OCA Office of Vespers p. ${ref.page}, pinned "${ref.status}")\n` +
        `    ours → OCA: ${showDiff(ours, ref.oca)}`);
    }
  }
  return failures;
}

const HOW_TO_FIX = '\nParish wording goes in fixed-texts/variant-library/, not the base. ' +
  'See the header of test/contracts/vespers-base-oca-pin.test.js.';

describe('Contract: Vespers base pinned to the OCA Office of Vespers', () => {

  it('INV-0: the check fails when a pinned key is swapped (probe can fail)', () => {
    // Start from a base that is the OCA text at every pinned key, so this probe
    // does not depend on the state of vespers-fixed.json on disk.
    const base = readBase();
    for (const ref of Object.values(fixture.keys)) {
      if (!PINNED.has(ref.status)) continue;
      const parent = at(base, ref.path.slice(0, -1));
      parent[ref.path[ref.path.length - 1]] = ref.oca;
    }
    assert.deepEqual(pinFailures(base), []);
    // The 183e79f Septuagint opening of Psalm 140, the swap this test exists to stop.
    base.lordICall.psalmVerses.psalm140.text =
      'Set, O Lord, a watch before my mouth, and a door of enclosure round about my lips.';
    // And a one-word change to a prayer.
    base.prayers.nuncDimittis = base.prayers.nuncDimittis.replace('lettest', 'letteth');
    // A known, unpinned divergence is not reported.
    base.dismissal.confirm = 'Amen. Establish, O God, the holy Orthodox faith and Orthodox Christians, unto ages of ages.';
    const failures = pinFailures(base);
    assert.equal(failures.length, 2, failures.join('\n'));
    assert.match(failures[0] + failures[1], /psalm140\.text/);
    assert.match(failures[0] + failures[1], /nuncDimittis/);
  });

  it('INV-1: every key that matched the OCA on 2026-12-09 still matches it', () => {
    const failures = pinFailures(readBase());
    assert.deepEqual(failures, [], `\n${failures.join('\n')}\n${HOW_TO_FIX}`);
  });

  it('INV-2: Psalm 103 and the Lord-I-Call psalms are pinned exactly', () => {
    for (const key of [
      'psalm103.body',
      'lordICall.psalmVerses.psalm140.text',
      'lordICall.psalmVerses.psalm141.text',
      'lordICall.refrain',
      'gladsome-light',
    ]) {
      assert.equal(fixture.keys[key]?.status, 'matches', `${key} must stay pinned`);
    }
  });

  it('INV-3: every pinned key exists in the base at the path the fixture names', () => {
    const base = readBase();
    const missing = Object.entries(fixture.keys)
      .filter(([, r]) => PINNED.has(r.status) && typeof at(base, r.path) !== 'string')
      .map(([k]) => k);
    assert.deepEqual(missing, []);
  });

  it('INV-4: the only unpinned keys are the listed, known divergences', () => {
    const unpinned = Object.entries(fixture.keys)
      .filter(([, r]) => !PINNED.has(r.status)).map(([k]) => k).sort();
    assert.deepEqual(unpinned, KNOWN_DIVERGENCES.slice().sort(),
      'A key left the pin set. Fix the base or use the variant library; do not re-label it.');
  });

  it('INV-5: the pin set never shrinks', () => {
    const pinned = Object.values(fixture.keys).filter(r => PINNED.has(r.status)).length;
    assert.ok(pinned >= MIN_PINNED, `only ${pinned} pinned keys, expected at least ${MIN_PINNED}`);
  });

  it('INV-6: a known divergence that now matches the OCA must be promoted to a pin', () => {
    const base = readBase();
    const converged = KNOWN_DIVERGENCES.filter(key => {
      const ref = fixture.keys[key];
      const ours = at(base, ref.path);
      return typeof ours === 'string' && wordsOf(ours).join(' ') === wordsOf(ref.oca).join(' ');
    });
    assert.deepEqual(converged, [],
      'These now match the Office: set their fixture status to "matches" (or rerun ' +
      'scripts/vespers-base-vs-oca.js --write), drop them from KNOWN_DIVERGENCES and raise MIN_PINNED.');
  });
});
