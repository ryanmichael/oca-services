'use strict';
/**
 * Rubric fragments (GL-147).
 *
 * An overlay's `rubrics` may be split out of its manifest, one namespace per
 * file: `fixed-texts/translations/<id>/rubrics/<namespace>.json`. The loader
 * (server-lib/overlays/manifest.js loadOverlayManifest) folds them into
 * `manifest.rubrics` once, so getOverlayRubrics and every reader downstream
 * see one object. Sibling Antiochian rules tickets each edit their own file
 * instead of the one `rubrics` object they kept conflicting in
 * (GL-075 x GL-081 x GL-090 x GL-133).
 *
 *   INV-1  Every committed overlay loads with no fragment error: no key
 *          declared twice (in one file, or in manifest.json and a fragment),
 *          no broken fragment.
 *   INV-2  The antiochian knobs live in fragments and only reach
 *          getOverlayRubrics through the fold (manifest.json alone lacks
 *          them), and a parish on antiochian inherits them.
 *   INV-3  A fragment's knob reaches getOverlayRubrics, merged into the
 *          namespace the manifest and the parent chain already hold.
 *   INV-4  A key declared in manifest.json AND a fragment is refused loudly:
 *          loadOverlayManifest and getOverlayRubrics throw, naming the key
 *          and both files. Never last-wins (nor first-wins).
 *   INV-5  A fragment that is not valid JSON, not an object, or misnamed is
 *          refused loudly; so is a key repeated inside one file (JSON.parse
 *          keeps the last), in a fragment or in manifest.json itself.
 *   INV-6  No `rubrics/` directory: the manifest comes back untouched.
 *
 * Pure loader test: no server. Overlays planted under fixed-texts/translations
 * carry a `_` prefix (hidden from listings) and are removed after.
 *
 * FALSIFIED (2026-12-21), each restored after:
 *   - loadOverlayManifest without foldRubricFragments: INV-2, INV-3, INV-4,
 *     and the antiochian structure contracts (INV-0/0a/0b, INV-9).
 *   - unionRubrics last-wins instead of reporting: INV-4.
 *   - duplicateJsonKeys returning []: INV-5 (repeated keys).
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const {
  TRANSLATIONS_DIR, RubricFragmentError, foldRubricFragments, readOverlayManifest, loadOverlayManifest,
  inspectOverlayManifest, getTranslationManifests,
} = require('../../server-lib/overlays/manifest');
const { getOverlayRubrics } = require('../../server-lib/overlays/rubrics');
const { registerInMemoryOverlay, clearInMemoryOverlay } = require('../../server-lib/overlays/in-memory');

const TAG = `_test-gl147-${process.pid}`;
const planted = [];

/** Writes an overlay dir: manifest (object, raw string, or null) + fragments { name → object|raw string }. */
function writeOverlay(dir, manifest, fragments = {}) {
  fs.mkdirSync(dir, { recursive: true });
  if (manifest !== null) {
    fs.writeFileSync(path.join(dir, 'manifest.json'),
      typeof manifest === 'string' ? manifest : JSON.stringify(manifest, null, 2));
  }
  if (Object.keys(fragments).length) fs.mkdirSync(path.join(dir, 'rubrics'), { recursive: true });
  for (const [name, v] of Object.entries(fragments)) {
    fs.writeFileSync(path.join(dir, 'rubrics', name), typeof v === 'string' ? v : JSON.stringify(v, null, 2));
  }
  return dir;
}
function plant(suffix, manifest, fragments) {
  const id = `${TAG}-${suffix}`;
  planted.push(id);
  writeOverlay(path.join(TRANSLATIONS_DIR, id), manifest, fragments);
  return id;
}
let tmp;
const tmpOverlay = (suffix, manifest, fragments) => writeOverlay(path.join(tmp, suffix), manifest, fragments);

before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl147-')); });
after(() => {
  for (const id of planted) fs.rmSync(path.join(TRANSLATIONS_DIR, id), { recursive: true, force: true });
  fs.rmSync(tmp, { recursive: true, force: true });
});

const BASE = { name: 'Test', kind: 'tradition', extends: [] };

describe('Rubric fragments (GL-147)', () => {
  it('INV-1: every committed overlay loads with no fragment error', () => {
    const ids = fs.readdirSync(TRANSLATIONS_DIR, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith(TAG)).map(e => e.name);
    assert.ok(ids.includes('antiochian') && ids.includes('oca'), 'the walk sees the real overlays');
    for (const id of ids) {
      assert.deepEqual(readOverlayManifest(id).errors, [], `${id}: no key declared twice, no broken fragment`);
      assert.doesNotThrow(() => loadOverlayManifest(id), `${id} loads`);
    }
  });

  it('INV-2: the antiochian knobs come from its fragments, through the fold, and a parish on antiochian inherits them', () => {
    const dir = path.join(TRANSLATIONS_DIR, 'antiochian');
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const fragments = fs.readdirSync(path.join(dir, 'rubrics')).sort();
    assert.deepEqual(fragments, ['antiphons.json', 'liturgy.json', 'lordICall.json', 'matins.json', 'menaion.json', 'presanctified.json', 'vespers.json']);
    for (const f of fragments) {
      const ns = f.replace(/\.json$/, '');
      assert.equal(raw.rubrics?.[ns], undefined, `${ns} is declared in its fragment, not in manifest.json`);
    }
    const r = getOverlayRubrics('antiochian');
    // Every knob the GL-062/075/076/081/082/090/091/097/133/150 contracts read, resolved.
    assert.deepEqual(r, {
      calendarLayer: 'antiochian',
      menaion: { textSource: 'antiochian' },
      vespers: { omitSaturdayKathisma: true, omitReadKathisma: true, litiaArtoklasia: true,
                 allNightVigilOnlyOn: ['12-25'] },
      lordICall: { dailyMenaionUpToSix: true },
      antiphons: { sundayRefrainsOnly: true },
      liturgy: { omitDismissalTroparia: true },
      matins: {
        omitPsalterKathismata: true, canonKatavasiaeOnly: true, laudsFourPlusFour: true,
        greatDoxologyInDoxastikonTone: true, troparionAfterDoxologyByToneBlock: true,
        endsIntoLiturgy: true, soulSaturdayKathisma17: true,
      },
      // GL-094 and GL-157 (test/contracts/antiochian-presanctified.test.js).
      presanctified: { omitEphremAfterLetMyPrayer: true, gladsomeLightRead: true, fifthWeekKathismata: true,
                       omitApostichaToTroparia: true, ferventSupplication: true, illuminationLitany: true,
                       psalm50AfterNowThePowers: true, lentenPostCommunionHymn: true, psalmsAfterDismissal: true },
    });
    // A DB-backed parish (in-memory overlay) on antiochian: its own vespers
    // knob merges beside the jurisdiction's fragment knobs.
    const pid = `${TAG}-parish`;
    registerInMemoryOverlay(pid, { manifest: { name: 'P', kind: 'parish', extends: ['antiochian'],
      rubrics: { vespers: { servesLitya: 'never' } } }, data: {} });
    try {
      const p = getOverlayRubrics(pid);
      assert.deepEqual(p.vespers, { omitSaturdayKathisma: true, omitReadKathisma: true, litiaArtoklasia: true,
                                      allNightVigilOnlyOn: ['12-25'], servesLitya: 'never' });
      assert.equal(p.matins.laudsFourPlusFour, true);
      assert.equal(p.calendarLayer, 'antiochian');
    } finally { clearInMemoryOverlay(pid); }
  });

  it('INV-3: a fragment\'s knob reaches getOverlayRubrics, merged into the manifest\'s namespace and the parent\'s', () => {
    const parent = plant('parent', { ...BASE, rubrics: { vespers: { fromParent: 1 }, lordICall: { p: 1 } } });
    const child = plant('child', { ...BASE, extends: [parent], rubrics: { scalar: 'kept', vespers: { inManifest: true } } },
      { 'vespers.json': { inFragment: true }, 'matins.json': { onlyFragment: 2 } });
    const m = loadOverlayManifest(child);
    assert.deepEqual(m.rubrics, { scalar: 'kept', vespers: { inManifest: true, inFragment: true }, matins: { onlyFragment: 2 } });
    assert.deepEqual(getOverlayRubrics(child), {
      vespers: { fromParent: 1, inManifest: true, inFragment: true },
      lordICall: { p: 1 },
      scalar: 'kept',
      matins: { onlyFragment: 2 },
    });
    // The fold does not write through to the parsed manifest object's namespaces.
    assert.deepEqual(readOverlayManifest(child).manifest.rubrics.vespers, { inManifest: true, inFragment: true });
  });

  it('INV-4: a key declared in manifest.json and in a fragment is refused, loudly, never last-wins', () => {
    const id = plant('dup', { ...BASE, rubrics: { vespers: { omitReadKathisma: false, other: 1 } } },
      { 'vespers.json': { omitReadKathisma: true } });
    const { errors } = readOverlayManifest(id);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /rubrics\.vespers\.omitReadKathisma is defined twice: in manifest\.json and in rubrics\/vespers\.json/);
    assert.throws(() => loadOverlayManifest(id), (e) => e instanceof RubricFragmentError && /omitReadKathisma/.test(e.message));
    // Cached as a failure: the second call throws too, it does not fall back.
    assert.throws(() => loadOverlayManifest(id), RubricFragmentError);
    assert.throws(() => getOverlayRubrics(id), RubricFragmentError, 'no rubrics resolved from a conflicting overlay');

    // Same value in both places is still a duplicate; a whole namespace too.
    const same = foldRubricFragments({ ...BASE, rubrics: { menaion: { textSource: 'x' } } },
      tmpOverlay('same', null, { 'menaion.json': { textSource: 'x' } }));
    assert.equal(same.errors.length, 1);
    const ns = foldRubricFragments({ ...BASE, rubrics: { menaion: 'scalar' } },
      tmpOverlay('ns', null, { 'menaion.json': { textSource: 'x' } }));
    assert.match(ns.errors.join(), /rubrics\.menaion is defined twice/);
    // A namespace object in the manifest, a scalar at the same key in the fragment.
    const deep = foldRubricFragments({ ...BASE, rubrics: { vespers: { litya: { on: true } } } },
      tmpOverlay('deep', null, { 'vespers.json': { litya: true } }));
    assert.deepEqual(deep.errors, ['rubrics.vespers.litya is defined twice: in manifest.json and in rubrics/vespers.json']);
    // A manifest whose `rubrics` is not an object cannot take fragments.
    const scalar = foldRubricFragments({ ...BASE, rubrics: 'x' }, tmpOverlay('scalar', null, { 'vespers.json': { a: 1 } }));
    assert.match(scalar.errors.join(), /'rubrics' in manifest\.json must be a plain object/);
  });

  it('INV-5: a broken, non-object or misnamed fragment, or a key repeated in one file, is refused loudly', () => {
    const bad = plant('badjson', BASE, { 'vespers.json': '{ "omitReadKathisma": true, }' });
    assert.throws(() => loadOverlayManifest(bad),
      (e) => e instanceof RubricFragmentError && /rubrics\/vespers\.json: not valid JSON/.test(e.message));
    assert.throws(() => getOverlayRubrics(bad), RubricFragmentError);

    const fold = (fragments, manifest = BASE) => foldRubricFragments(manifest, tmpOverlay(`t${Math.random()}`, null, fragments)).errors;
    assert.match(fold({ 'calendarLayer.json': '"antiochian"' }).join(), /must hold a JSON object/);
    assert.match(fold({ 'vespers.json': '[1]' }).join(), /must hold a JSON object/);
    assert.match(fold({ 'vespers.json': 'null' }).join(), /must hold a JSON object/);
    assert.match(fold({ 'vespers.litya.json': { a: 1 } }).join(), /is not a rubric namespace/);
    assert.match(fold({ 'vespers.json': '{ "a": true, "b": { "x": 1, "x": 2 }, "a": false }' }).join(' | '),
      /rubrics\/vespers\.json: key 'b\.x' appears twice.*\| .*key 'a' appears twice/);
    // A key repeated in manifest.json itself: the two-"rubrics"-blocks trap.
    const twice = plant('twice', '{ "name": "T", "kind": "tradition", "extends": [],\n'
      + '  "rubrics": { "menaion": { "textSource": "antiochian" } },\n'
      + '  "rubrics": { "calendarLayer": "antiochian" } }');
    assert.match(readOverlayManifest(twice).errors.join(), /manifest\.json: key 'rubrics' appears twice/);
    assert.throws(() => getOverlayRubrics(twice), RubricFragmentError);
    // A string holding a quoted key is text, not a key; an escaped quote
    // inside a key is part of the key; strings in an array are not keys.
    assert.deepEqual(fold({ 'vespers.json': '{ "note": "\\"a\\": 1, \\"a\\": 2" }' }), []);
    assert.match(fold({ 'vespers.json': String.raw`{ "x\"": 1, "x\"": 2 }` }).join(), /key 'x\\"' appears twice/);
    assert.deepEqual(fold({ 'vespers.json': '{ "list": ["a", "b", "b"], "o": [{ "k": 1 }, { "k": 2 }] }' }), []);
    // `rubrics` that is a file, not a directory.
    const notDir = tmpOverlay('notdir', null);
    fs.writeFileSync(path.join(notDir, 'rubrics'), '{}');
    assert.match(foldRubricFragments(BASE, notDir).errors.join(), /^rubrics\/: unreadable/);
    // Not .json (editor backups) is ignored.
    assert.deepEqual(fold({ 'vespers.json~': 'garbage', '.DS_Store': 'x', 'vespers.json': { a: 1 } }), []);
  });

  it('INV-6: no rubrics/ directory, or an empty one: the manifest comes back as it was', () => {
    const m = { ...BASE, rubrics: { vespers: { a: 1 } } };
    const none = foldRubricFragments(m, tmpOverlay('none', null));
    assert.equal(none.manifest, m, 'same object');
    assert.deepEqual(none.errors, []);
    const emptyDir = tmpOverlay('empty', null);
    fs.mkdirSync(path.join(emptyDir, 'rubrics'));
    assert.equal(foldRubricFragments(m, emptyDir).manifest, m);
    // A flat overlay (no manifest, no fragments) still loads as null.
    assert.equal(foldRubricFragments(null, tmpOverlay('flat', null)).manifest, null);
    // Fragments without a manifest.json are not dropped (validateManifest then
    // reports the missing name).
    assert.deepEqual(foldRubricFragments(null, tmpOverlay('nomanifest', null, { 'vespers.json': { a: 1 } })),
      { manifest: { rubrics: { vespers: { a: 1 } } }, errors: [] });
    // oca keeps its rubrics in its manifest.
    assert.ok(!fs.existsSync(path.join(ROOT, 'fixed-texts', 'translations', 'oca', 'rubrics')));
  });

  it('INV-7: the listing and boot check report a fragment error for that overlay and do not throw', () => {
    const broken = plant('listed', { ...BASE, name: 'Broken', rubrics: { vespers: { a: 1 } } }, { 'vespers.json': { a: 2 } });
    const r = inspectOverlayManifest(broken, new Set());
    assert.deepEqual(r.fragmentErrors, ['rubrics.vespers.a is defined twice: in manifest.json and in rubrics/vespers.json']);
    assert.equal(r.manifest.name, 'Broken', 'the listing still has the name');
    assert.deepEqual(r.manifestWarnings, []);
    const ok = inspectOverlayManifest('antiochian', new Set(['antiochian-aocana']));
    assert.deepEqual(ok.fragmentErrors, []);
    assert.deepEqual(ok.manifestWarnings, []);
    assert.equal(ok.manifest.rubrics.vespers.omitReadKathisma, true);
    // The /api/translations listing reads through the same path.
    const listed = getTranslationManifests().find(t => t.id === 'antiochian');
    assert.equal(listed.name, 'Antiochian (default)');
    assert.equal(listed.kind, 'jurisdiction');
    assert.equal(listed.warnings, undefined);
  });
});
