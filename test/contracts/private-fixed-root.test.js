/**
 * Feature contract: licensed fixed texts load from a git-ignored root, and
 * nothing under that root is ever tracked (GL-058).
 *
 * The overlay cascade read only fixed-texts/translations/, which is committed
 * to a public repo. An Antiochian pew book's refrains and hymns are licensed
 * "not for redistribution", so they live in local-sources/fixed-texts/<id>/
 * (dev) or $JURISDICTION_PROPERS_DIR/fixed-texts/<id>/ (the deployed volume),
 * applied on top of the committed overlay of the same id
 * (server-lib/overlays/private-root.js).
 *
 *   INV-1  Nothing under local-sources/ is tracked or staged, and a new file
 *          in the private root is git-ignored. FALSIFIED BY:
 *          `git add -f local-sources/fixed-texts/<id>/liturgy-fixed.json`.
 *   INV-2  A synthetic key in the local private root overrides the base for
 *          translation=antiochian: the sentinel lands in the block that
 *          carried the base text, at the same position, in no other block,
 *          and the block count is unchanged. Without the translation (and for
 *          translation=oca) the base text stays. FALSIFIED BY: dropping the
 *          loadPrivateOverlayData() call in cascade.js.
 *   INV-3  The private file of an id sits above that id's committed file and
 *          below its children: antiochian-aocana's private key reaches
 *          translation=antiochian, and antiochian's own private key beats it.
 *   INV-4  The deployed store fails closed: its file applies only when the
 *          overlay's jurisdiction is in JURISDICTION_PUBLIC, and a local file
 *          wins over it. FALSIFIED BY: removing the storeAllowed() check.
 *   INV-5  Drift: a private key the base lacks, and an id with no committed
 *          overlay, are reported at boot by validatePrivateFixedTexts(), by key
 *          path only (never the text). A file that is not JSON leaves the
 *          render on the base.
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). In process (boot + dispatch, as
 * fixed-overlay-reach.test.js), so no port is taken.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { DEFAULT_LOCAL_DIR } = require(path.join(ROOT, 'server-lib', 'overlays', 'private-root'));
const { validatePrivateFixedTexts } = require(path.join(ROOT, 'server-lib', 'overlays', 'drift'));
const { fixedTextRegistry } = require(path.join(ROOT, 'server-lib', 'overlays', 'registry'));

const PRIVATE_ROOT_REL = 'local-sources';
// A weekday with no jurisdiction-propers file, so only fixed texts differ. (A
// Sunday no longer qualifies: the antiochian manifest's Sunday antiphons,
// antiphons.sundayRefrainsOnly, change its blocks with or without a file, GL-062.)
const URL = '/api/liturgy?date=2027-01-14&format=json';
const LEAF = 'we-have-seen';        // rendered verbatim, once, as block 'we-have-seen'
const BLOCK = 'we-have-seen';
const SENTINEL = (tag) => `GL058 SYNTHETIC PLACEHOLDER ${tag}`;
const ENV_KEYS = ['PRIVATE_FIXED_TEXTS_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
}

function plant(dir, id, data, file = 'liturgy-fixed.json') {
  fs.mkdirSync(path.join(dir, id), { recursive: true });
  fs.writeFileSync(path.join(dir, id, file), typeof data === 'string' ? data : JSON.stringify(data));
}

describe('private fixed-text root (GL-058)', () => {
  let ctx, dispatch, tmp, local, store, savedEnv;

  function reset() {
    invalidateOverlayCascade('antiochian');
    invalidateOverlayCascade('antiochian-aocana');
    invalidateOverlayCascade('oca');
  }
  function setEnv(vars) {
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, vars);
    reset();
  }

  before(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl058-'));
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
    }
    reset();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  beforeEach(() => {
    // A fresh, empty local root and store for every case, so a developer's
    // real files under local-sources/fixed-texts/ never reach the probe.
    local = fs.mkdtempSync(path.join(tmp, 'local-'));
    store = fs.mkdtempSync(path.join(tmp, 'store-'));
    setEnv({ PRIVATE_FIXED_TEXTS_DIR: local });
  });

  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, removeHeader() {},
        writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); },
        on() {}, once() {},
        end(body) { if (body != null) chunks.push(String(body)); resolve({ status, body: chunks.join('') }); },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  async function blocks(url) {
    const r = await get(url);
    assert.equal(r.status, 200, `${url} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body).blocks;
  }
  /** The text at the probe block, after checking the block did not move. */
  async function probe(translation, baseline) {
    let b = await blocks(translation ? `${URL}&translation=${translation}` : URL);
    // antiochian adds one block the base does not have: the Metropolitan at
    // the Great Entrance (GL-066). It sits before 'ge-comm'; set it aside so
    // the probe still checks that nothing else moved.
    if (translation === 'antiochian') {
      const ge = b.findIndex(x => x.id === 'ge-hierarch');
      assert.ok(ge >= 0 && b[ge + 1] && b[ge + 1].id === 'ge-comm', 'antiochian: the Great Entrance hierarch line sits before ge-comm');
      b = b.filter((_, j) => j !== ge);
    }
    const i = baseline.findIndex(x => x.id === BLOCK);
    assert.equal(b.length, baseline.length, `${translation}: block count changed`);
    assert.equal(b[i].id, BLOCK, `${translation}: block '${BLOCK}' moved`);
    assert.equal(b[i].section, baseline[i].section, `${translation}: block '${BLOCK}' changed section`);
    const elsewhere = b.filter((x, j) => j !== i && /GL058 SYNTHETIC/.test(x.text || '')).map(x => x.id);
    assert.deepEqual(elsewhere, [], `${translation}: a sentinel landed in [${elsewhere.join(', ')}]`);
    return b[i].text;
  }

  it('INV-1: nothing under local-sources/ is tracked, and the private root is git-ignored', () => {
    assert.ok(DEFAULT_LOCAL_DIR.startsWith(path.join(ROOT, PRIVATE_ROOT_REL) + path.sep),
      `the private root ${path.relative(ROOT, DEFAULT_LOCAL_DIR)} must sit under ${PRIVATE_ROOT_REL}/, which this guard covers`);
    // ls-files reads the index: a staged (`git add -f`) file fails here too.
    const tracked = git('ls-files', '--', PRIVATE_ROOT_REL).split('\n').filter(Boolean);
    assert.deepEqual(tracked, [],
      `licensed-text root has tracked files: ${tracked.join(', ')} — \`git rm --cached\` them; the repo is public`);
    const probePath = path.join(path.relative(ROOT, DEFAULT_LOCAL_DIR), 'antiochian', 'liturgy-fixed.json');
    let ignored = true;
    try { git('check-ignore', '-q', '--no-index', probePath); } catch (_) { ignored = false; }
    assert.ok(ignored, `${probePath} is not git-ignored: a plain \`git add\` would publish it`);
  });

  it('INV-2: a synthetic key in the local private root overrides the base for translation=antiochian', async () => {
    const baseline = await blocks(URL);
    const i = baseline.findIndex(b => b.id === BLOCK);
    assert.ok(i >= 0, `no block '${BLOCK}' in the base render; re-point this probe`);
    assert.equal(baseline[i].text, fixedTextRegistry.liturgy[LEAF],
      `block '${BLOCK}' no longer renders liturgy.${LEAF} verbatim; re-point this probe`);
    // The probe can fail: with an empty private root, antiochian renders the base leaf.
    assert.equal(await probe('antiochian', baseline), fixedTextRegistry.liturgy[LEAF]);

    plant(local, 'antiochian', { [LEAF]: SENTINEL('local antiochian') });
    reset();
    assert.equal(await probe('antiochian', baseline), SENTINEL('local antiochian'));
    assert.equal(await probe(null, baseline), fixedTextRegistry.liturgy[LEAF], 'no translation: base text');
    assert.equal(await probe('oca', baseline), fixedTextRegistry.liturgy[LEAF], 'another overlay: base text');
  });

  it('INV-3: an id\'s private file sits above its committed file and below its children', async () => {
    const baseline = await blocks(URL);
    plant(local, 'antiochian-aocana', { [LEAF]: SENTINEL('parent') });
    reset();
    assert.equal(await probe('antiochian', baseline), SENTINEL('parent'), 'the parent\'s private key is inherited');
    plant(local, 'antiochian', { [LEAF]: SENTINEL('child') });
    reset();
    assert.equal(await probe('antiochian', baseline), SENTINEL('child'), 'the child\'s private key wins');
  });

  it('INV-4: the deployed store fails closed, and a local file wins over it', async () => {
    const baseline = await blocks(URL);
    plant(path.join(store, 'fixed-texts'), 'antiochian', { [LEAF]: SENTINEL('store') });

    setEnv({ PRIVATE_FIXED_TEXTS_DIR: local, JURISDICTION_PROPERS_DIR: store });
    assert.equal(await probe('antiochian', baseline), fixedTextRegistry.liturgy[LEAF],
      'not listed in JURISDICTION_PUBLIC: the store must not apply');

    setEnv({ PRIVATE_FIXED_TEXTS_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'rocor' });
    assert.equal(await probe('antiochian', baseline), fixedTextRegistry.liturgy[LEAF],
      'another jurisdiction listed: the store must not apply');

    setEnv({ PRIVATE_FIXED_TEXTS_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'oca, antiochian' });
    assert.equal(await probe('antiochian', baseline), SENTINEL('store'));

    plant(local, 'antiochian', { [LEAF]: SENTINEL('local') });
    reset();
    assert.equal(await probe('antiochian', baseline), SENTINEL('local'), 'a local file wins over the store');
  });

  it('INV-5: drift and orphans are reported by key path, never text; a bad file leaves the base', async (t) => {
    const secret = 'GL058 SYNTHETIC TEXT THAT MUST NOT BE LOGGED';
    plant(local, 'antiochian', { 'no-such-key-gl058': secret, [LEAF]: secret });
    plant(local, 'no-such-overlay-gl058', { [LEAF]: secret });
    plant(local, 'antiochian', { [LEAF]: secret }, 'not-a-fixed-name.json');

    const warn = t.mock.method(console, 'warn', () => {});
    t.mock.method(console, 'log', () => {});
    const n = validatePrivateFixedTexts();
    const lines = warn.mock.calls.map(c => c.arguments.join(' '));
    assert.equal(n, 3, `expected 3 warnings, got ${n}:\n${lines.join('\n')}`);
    assert.ok(lines.some(l => /antiochian \(private local\)\/liturgy.*'no-such-key-gl058'/.test(l)), 'drifted key reported');
    assert.ok(lines.some(l => /no-such-overlay-gl058.*no overlay/.test(l)), 'orphan id reported');
    assert.ok(lines.some(l => /not-a-fixed-name\.json.*<service>-fixed\.json/.test(l)), 'misnamed file reported');
    assert.ok(!lines.some(l => l.includes(secret)), 'a warning quoted the private text');

    // A half-copied file: the render goes on with the base, and says nothing of its content.
    const baseline = await blocks(URL);
    plant(local, 'antiochian', `{"${LEAF}": "${secret}`);
    reset();
    const err = t.mock.method(console, 'error', () => {});
    assert.equal(await probe('antiochian', baseline), fixedTextRegistry.liturgy[LEAF]);
    const errs = err.mock.calls.map(c => c.arguments.join(' '));
    assert.ok(errs.some(l => /antiochian\/liturgy-fixed\.json: not valid JSON/.test(l)), 'bad file reported');
    assert.ok(!errs.some(l => l.includes(secret)), 'an error quoted the private text');
  });
});
