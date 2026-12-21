/**
 * Feature contract: licensed variable-source text (Octoechos, Triodion, and any
 * file the path cascade reads) loads from a git-ignored root, applied on top of
 * the committed overlay of the same id, and nothing under that root is ever
 * tracked (GL-119; GL-058's layout and guards).
 *
 *   local  local-sources/variable-sources/<overlay-id>/<relPath>
 *   store  $JURISDICTION_PROPERS_DIR/variable-sources/<overlay-id>/<relPath>
 *   (server-lib/overlays/private-root.js loadPrivateVariableSource; read by
 *   resolveOctoechos, resolveTriodion and loadVariableSourceJSON.)
 *
 *   INV-1  Nothing under local-sources/ is tracked or staged, and a new file in
 *          the private variable-source root is git-ignored. FALSIFIED BY:
 *          `git add -f local-sources/variable-sources/<id>/octoechos.json`.
 *   INV-2  Octoechos: a synthetic node in the local root (one sparse key, the
 *          dogmatikon's text) changes exactly the block that sang it, at the
 *          same position, for a synthetic jurisdiction stack; no other block,
 *          same block count; the base render and translation=oca keep the
 *          base text. FALSIFIED BY: dropping applyPrivateVariableSource() from
 *          resolveOctoechos.
 *   INV-3  Triodion: the same for one Triodion node (a stichera array restated
 *          with one element changed): only that element's block changes.
 *          FALSIFIED BY: dropping `triodion:` from api-service's reqSources.
 *   INV-4  The store fails closed: its copy applies only when the stack's
 *          jurisdiction is in JURISDICTION_PUBLIC; a local copy applies
 *          without it and wins over the store. FALSIFIED BY: removing the
 *          storeAllowed() check in loadPrivateVariableSource.
 *   INV-5  An id that is not a committed overlay never applies, even when a
 *          request names it. FALSIFIED BY: removing the isCommittedOverlay()
 *          check.
 *   INV-6  Attribution: under translation=antiochian a block whose text came
 *          from the private root is credited to the jurisdiction with its book,
 *          the response carries the one notice; the base render carries none.
 *          A parent's private node reaches the child stack.
 *   INV-7  Drift: a private key matching no base node, an id with no committed
 *          overlay, a file with no base, are reported at boot by
 *          validatePrivateVariableSources() by key path only (never the text).
 *          A file that is not JSON leaves the render on the base.
 *   INV-8  Marks: a private string leaf credits that leaf, not its sibling
 *          hymns in the same object; a committed child key over it clears the
 *          credit without touching the cached parent merge; JSON never sees a
 *          mark. FALSIFIED BY: srcAt ignoring KEY_LAYERS.
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). In process (boot + dispatch, as
 * private-fixed-root.test.js), so no port is taken.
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
const req = (...p) => require(path.join(ROOT, ...p));
const { DEFAULT_LOCAL_VS_DIR, loadPrivateVariableSource } = req('server-lib', 'overlays', 'private-root');
const { validatePrivateVariableSources } = req('server-lib', 'overlays', 'drift');
const { registerInMemoryOverlay, clearInMemoryOverlay } = req('server-lib', 'overlays', 'in-memory');
const { invalidateOctoechosOverlay, resolveOctoechos } = req('server-lib', 'sources', 'octoechos-overlay');
const { invalidateTriodionOverlay } = req('server-lib', 'sources', 'triodion-overlay');
const { invalidateVariableSourceOverlay, loadVariableSourceJSON } = req('server-lib', 'sources', 'variable-source-overlay');
const { NOTICES } = req('server-lib', 'overlays', 'attribution');

const PRIVATE_ROOT_REL = 'local-sources';
const STACK = 'gl119-synthetic';               // a synthetic jurisdiction stack (in-memory)
const JUR = 'gl119synthetic';
const ENV_KEYS = ['PRIVATE_VARIABLE_SOURCES_DIR', 'PRIVATE_FIXED_TEXTS_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
const SENTINEL = (tag) => `GL119 SYNTHETIC PLACEHOLDER ${tag}`;
const SENT_RE = /GL119 SYNTHETIC/;

// Octoechos probe: Saturday-evening Vespers 2027-03-13 sings the tone-8
// dogmatikon at Lord I Call "Now and ever".
const OCTO = {
  url: '/api/service?service=vespers&date=2027-03-13&format=json',
  file: 'octoechos.json',
  path: ['tone8', 'saturday', 'vespers', 'dogmatikon'],
};
// Triodion probe: Vespers on the eve of Palm Sunday 2027 sings the Triodion's
// Lord I Call stichera; the first is block lic-hymn-v10.
const TRIO = {
  url: '/api/service?service=vespers&date=2027-04-24&format=json',
  file: 'triodion/holy-palmSunday.json',
  arrayPath: ['vespers', 'lordICall', 'stichera', 'hymns'],
  index: 0,
};

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
}

/** Writes `data` at <dir>/<id>/<rel>. */
function plant(dir, id, rel, data) {
  const abs = path.join(dir, id, ...rel.split('/'));
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, typeof data === 'string' ? data : JSON.stringify(data));
}

/** A sparse overlay setting `leaf` at `p`. */
function nest(p, leaf) {
  return p.reduceRight((acc, k) => ({ [k]: acc }), leaf);
}

const baseFile = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'variable-sources', ...rel.split('/')), 'utf8'));
const at = (obj, p) => p.reduce((c, k) => c?.[k], obj);

/** Octoechos overlay: the dogmatikon's text only (a sparse string leaf). */
function octoOverlay(tag) {
  return nest(OCTO.path, { text: SENTINEL(tag) });
}
/** Triodion overlay: the stichera array restated (arrays replace whole) with
 *  one element's text changed. */
function trioOverlay(tag) {
  const arr = JSON.parse(JSON.stringify(at(baseFile(TRIO.file), TRIO.arrayPath)));
  assert.ok(Array.isArray(arr) && arr.length > TRIO.index, `${TRIO.file} ${TRIO.arrayPath.join('.')} moved; re-point TRIO`);
  if (typeof arr[TRIO.index] === 'string') arr[TRIO.index] = SENTINEL(tag);
  else arr[TRIO.index] = { ...arr[TRIO.index], text: SENTINEL(tag) };
  return nest(TRIO.arrayPath, arr);
}

describe('private variable-source root (GL-119)', () => {
  let ctx, dispatch, tmp, local, store, savedEnv;

  function reset() {
    invalidateOctoechosOverlay();
    invalidateTriodionOverlay();
    invalidateVariableSourceOverlay();
  }
  function setEnv(vars) {
    for (const k of ENV_KEYS) delete process.env[k];
    // Fresh empty fixed root too, so a developer's real files never reach the probe.
    Object.assign(process.env, { PRIVATE_FIXED_TEXTS_DIR: path.join(tmp, 'no-fixed') }, vars);
    reset();
  }

  before(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl119-'));
    registerInMemoryOverlay(STACK, {
      manifest: { name: 'GL-119 synthetic jurisdiction', kind: 'jurisdiction', jurisdiction: JUR, extends: [] },
      data: {},
    });
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
    }
    clearInMemoryOverlay(STACK);
    reset();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  beforeEach(() => {
    local = fs.mkdtempSync(path.join(tmp, 'local-'));
    store = fs.mkdtempSync(path.join(tmp, 'store-'));
    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local });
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
  async function render(url, translation) {
    const u = translation ? `${url}&translation=${translation}` : url;
    const r = await get(u);
    assert.equal(r.status, 200, `${u} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body);
  }
  /** Index of the block whose src addresses `file` at `p`. */
  function findBlock(blocks, file, p) {
    const i = blocks.findIndex(b => b.src && b.src.kind === 'node' && b.src.file === file
      && JSON.stringify(b.src.path) === JSON.stringify(p));
    assert.ok(i >= 0, `no block addressed ${file} ${p.join('.')} in the render; re-point this probe`);
    return i;
  }
  /** Asserts the render differs from `baseline` at block `i` only, and returns that block. */
  function onlyAt(got, baseline, i, label) {
    assert.equal(got.blocks.length, baseline.blocks.length, `${label}: block count changed`);
    assert.equal(got.blocks[i].id, baseline.blocks[i].id, `${label}: block '${baseline.blocks[i].id}' moved`);
    assert.equal(got.blocks[i].section, baseline.blocks[i].section, `${label}: block changed section`);
    const elsewhere = got.blocks.filter((b, j) => j !== i && SENT_RE.test(b.text || '')).map(b => b.id);
    assert.deepEqual(elsewhere, [], `${label}: a sentinel landed in [${elsewhere.join(', ')}]`);
    const changed = got.blocks.map((b, j) => (j !== i && b.text !== baseline.blocks[j].text ? b.id : null)).filter(Boolean);
    assert.deepEqual(changed, [], `${label}: other blocks changed text`);
    return got.blocks[i];
  }
  const octoPath = OCTO.path;
  const trioPath = [...TRIO.arrayPath, TRIO.index];

  it('INV-1: nothing under local-sources/ is tracked, and the private variable root is git-ignored', () => {
    assert.ok(DEFAULT_LOCAL_VS_DIR.startsWith(path.join(ROOT, PRIVATE_ROOT_REL) + path.sep),
      `the private root ${path.relative(ROOT, DEFAULT_LOCAL_VS_DIR)} must sit under ${PRIVATE_ROOT_REL}/, which this guard covers`);
    const tracked = git('ls-files', '--', PRIVATE_ROOT_REL).split('\n').filter(Boolean);
    assert.deepEqual(tracked, [],
      `licensed-text root has tracked files: ${tracked.join(', ')} — \`git rm --cached\` them; the repo is public`);
    for (const rel of ['octoechos.json', 'triodion/holy-palmSunday.json']) {
      const probePath = path.join(path.relative(ROOT, DEFAULT_LOCAL_VS_DIR), 'antiochian', rel);
      let ignored = true;
      try { git('check-ignore', '-q', '--no-index', probePath); } catch (_) { ignored = false; }
      assert.ok(ignored, `${probePath} is not git-ignored: a plain \`git add\` would publish it`);
    }
  });

  it('INV-2: a synthetic Octoechos node in the local root changes only its block, for the synthetic stack', async () => {
    const base = await render(OCTO.url);
    const baseline = await render(OCTO.url, STACK);
    const i = findBlock(baseline.blocks, OCTO.file, octoPath);
    assert.equal(baseline.blocks[i].text, base.blocks[findBlock(base.blocks, OCTO.file, octoPath)].text,
      'the synthetic stack renders the base text with an empty private root');

    plant(local, STACK, OCTO.file, octoOverlay('octoechos'));
    reset();
    const got = await render(OCTO.url, STACK);
    assert.equal(onlyAt(got, baseline, i, STACK).text, SENTINEL('octoechos'));
    assert.deepEqual(await render(OCTO.url), base, 'no translation: the base render is unchanged');
    const oca = await render(OCTO.url, 'oca');
    assert.ok(!SENT_RE.test(JSON.stringify(oca.blocks)), 'another stack: no private text');
  });

  it('INV-3: a synthetic Triodion node in the local root changes only its block', async () => {
    const base = await render(TRIO.url);
    const baseline = await render(TRIO.url, STACK);
    const i = findBlock(baseline.blocks, TRIO.file, trioPath);

    plant(local, STACK, TRIO.file, trioOverlay('triodion'));
    reset();
    const got = await render(TRIO.url, STACK);
    assert.ok(onlyAt(got, baseline, i, STACK).text.includes(SENTINEL('triodion')), 'the Triodion sentinel did not land at its slot');
    assert.deepEqual(await render(TRIO.url), base, 'no translation: the base render is unchanged');
  });

  it('INV-4: the store fails closed until JURISDICTION_PUBLIC lists the jurisdiction; a local copy wins', async () => {
    const baseline = await render(OCTO.url, STACK);
    const i = findBlock(baseline.blocks, OCTO.file, octoPath);
    plant(path.join(store, 'variable-sources'), STACK, OCTO.file, octoOverlay('store'));
    plant(path.join(store, 'variable-sources'), STACK, TRIO.file, trioOverlay('store'));
    const trioBaseline = await render(TRIO.url, STACK);
    const ti = findBlock(trioBaseline.blocks, TRIO.file, trioPath);

    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store });
    assert.equal((await render(OCTO.url, STACK)).blocks[i].text, baseline.blocks[i].text,
      'not listed in JURISDICTION_PUBLIC: the store must not apply (Octoechos)');
    assert.equal((await render(TRIO.url, STACK)).blocks[ti].text, trioBaseline.blocks[ti].text,
      'not listed in JURISDICTION_PUBLIC: the store must not apply (Triodion)');

    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'oca, antiochian' });
    assert.equal((await render(OCTO.url, STACK)).blocks[i].text, baseline.blocks[i].text,
      'other jurisdictions listed: the store must not apply');

    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: `oca, ${JUR}` });
    assert.equal(onlyAt(await render(OCTO.url, STACK), baseline, i, 'store listed').text, SENTINEL('store'));
    assert.ok((await render(TRIO.url, STACK)).blocks[ti].text.includes(SENTINEL('store')), 'store listed: Triodion applies');

    // Unlisted again, a local copy applies on its own, and wins over a listed store.
    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store });
    plant(local, STACK, OCTO.file, octoOverlay('local'));
    reset();
    assert.equal((await render(OCTO.url, STACK)).blocks[i].text, SENTINEL('local'), 'a local copy applies unlisted');
    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR });
    assert.equal((await render(OCTO.url, STACK)).blocks[i].text, SENTINEL('local'), 'a local copy wins over the store');
  });

  it('INV-5: an id that is not a committed overlay never applies', async () => {
    const ghost = 'no-such-overlay-gl119';
    plant(local, ghost, OCTO.file, octoOverlay('ghost'));
    plant(local, ghost, 'prokeimena.json', { _note: 'x' });
    reset();
    assert.equal(loadPrivateVariableSource(ghost, OCTO.file), null);
    const sources = ctx.sources;
    assert.equal(resolveOctoechos(sources, ghost), sources.octoechos, 'resolveOctoechos must hand back the base');
    const got = await render(OCTO.url, ghost);
    assert.ok(!SENT_RE.test(JSON.stringify(got.blocks)), 'a request naming the orphan id rendered its private text');
    // Path traversal in relPath is refused outright.
    assert.equal(loadPrivateVariableSource(STACK, '../octoechos.json'), null);
    // The path cascade refuses it too.
    assert.ok(!SENT_RE.test(JSON.stringify(loadVariableSourceJSON(OCTO.file, ghost))), 'the path cascade applied the orphan id');
  });

  it('INV-6: private text is credited to its jurisdiction and book, with one notice', async () => {
    const base = await render(OCTO.url);
    assert.equal(base.attribution, undefined, 'the base render carries no notice');
    const baseline = await render(OCTO.url, 'antiochian');
    const i = findBlock(baseline.blocks, OCTO.file, octoPath);
    assert.equal(baseline.blocks[i].attribution, undefined, 'probe can fail: no credit before the private file');

    // On the PARENT of the antiochian stack: inherited by the child.
    plant(local, 'antiochian-aocana', OCTO.file, octoOverlay('antiochian'));
    plant(local, 'antiochian', TRIO.file, trioOverlay('antiochian'));
    reset();
    const got = await render(OCTO.url, 'antiochian');
    const b = onlyAt(got, baseline, i, 'antiochian');
    assert.equal(b.text, SENTINEL('antiochian'));
    assert.equal(b.attribution, 'antiochian');
    assert.equal(b.provenance, 'Antiochian Octoechos');
    const credited = got.blocks.filter(x => x.attribution === 'antiochian').map(x => x.id);
    assert.deepEqual(credited, [b.id], `only the private block is credited, got [${credited.join(', ')}]`);
    assert.equal(got.attribution.length, 1);
    assert.equal(got.attribution[0].notice, NOTICES.antiochian.notice);

    const trioBaseline = await render(TRIO.url, 'antiochian');
    const trio = await render(TRIO.url, 'antiochian');
    const ti = findBlock(trio.blocks, TRIO.file, trioPath);
    assert.equal(trio.blocks[ti].attribution, 'antiochian');
    assert.equal(trio.blocks[ti].provenance, 'Antiochian Triodion');
    assert.equal(trio.attribution.filter(a => a.jurisdiction === 'antiochian').length, 1, 'one notice per document');
    assert.equal(trioBaseline.blocks.length, trio.blocks.length);
  });

  it('INV-7: drift and orphans are reported by key path, never text; a bad file leaves the base', async (t) => {
    const secret = 'GL119 SYNTHETIC TEXT THAT MUST NOT BE LOGGED';
    plant(local, 'antiochian', OCTO.file, { tone8: { saturday: { 'no-such-key-gl119': { text: secret } } } });
    plant(local, 'no-such-overlay-gl119', OCTO.file, { tone8: { text: secret } });
    plant(local, 'antiochian', 'triodion/no-such-book-gl119.json', { text: secret });

    const warn = t.mock.method(console, 'warn', () => {});
    t.mock.method(console, 'log', () => {});
    const n = validatePrivateVariableSources();
    const lines = warn.mock.calls.map(c => c.arguments.join(' '));
    assert.equal(n, 3, `expected 3 warnings, got ${n}:\n${lines.join('\n')}`);
    assert.ok(lines.some(l => /antiochian\/octoechos\.json: key 'tone8\.saturday\.no-such-key-gl119'/.test(l)), 'drifted key reported');
    assert.ok(lines.some(l => /no-such-overlay-gl119.*never applies/.test(l)), 'orphan id reported');
    assert.ok(lines.some(l => /no-such-book-gl119\.json: no base file/.test(l)), 'file with no base reported');
    assert.ok(!lines.some(l => l.includes(secret)), 'a warning quoted the private text');

    const baseline = await render(OCTO.url, STACK);
    const i = findBlock(baseline.blocks, OCTO.file, octoPath);
    plant(local, STACK, OCTO.file, `{"tone8": "${secret}`);
    reset();
    const err = t.mock.method(console, 'error', () => {});
    assert.equal((await render(OCTO.url, STACK)).blocks[i].text, baseline.blocks[i].text);
    const errs = err.mock.calls.map(c => c.arguments.join(' '));
    assert.ok(errs.some(l => /gl119-synthetic\/octoechos\.json: not valid JSON/.test(l)), 'bad file reported');
    assert.ok(!errs.some(l => l.includes(secret)), 'an error quoted the private text');
  });

  it('INV-8: a private string leaf credits that leaf, not its siblings; a committed child key clears it', () => {
    const { stampNodes, markLayerTree, markMerged, srcAt, layerOf } = req('server-lib', 'sources', 'src-address');
    const { deepMergeOverlay } = req('server-lib', 'overlays', 'cascade');
    const layer = { id: 'antiochian', jurisdiction: 'antiochian', root: 'local', book: 'triodion' };
    const base = stampNodes({ ode: { irmos: 'base a', theotokion: 'base b' }, hymn: { text: 'base c', tone: 2 } }, 'x.json');
    const priv = markLayerTree(stampNodes({ ode: { irmos: SENTINEL('a') }, hymn: { text: SENTINEL('c') } }, 'x.json'), layer);
    const m1 = markMerged(deepMergeOverlay(base, priv), priv, layer);
    assert.equal(layerOf(srcAt(m1, 'ode.irmos')), layer, 'the replaced leaf is credited');
    assert.equal(layerOf(srcAt(m1, 'ode.theotokion')), null, 'its untouched sibling is not');
    assert.equal(layerOf(srcAt(m1, 'hymn')), layer, 'a hymn object whose text was replaced is credited');
    assert.deepEqual(srcAt(m1, 'ode.theotokion').path, ['ode', 'theotokion'], 'the address is the base slot');
    assert.equal(layerOf(srcAt(base, 'hymn')), null, 'the base object is never marked');
    const child = stampNodes({ ode: { irmos: 'committed child' } }, 'translations/child/x.json');
    const m2 = markMerged(deepMergeOverlay(m1, child), child, null);
    assert.equal(layerOf(srcAt(m2, 'ode.irmos')), null, 'a committed child key over a private one is not credited');
    assert.equal(layerOf(srcAt(m1, 'ode.irmos')), layer, 'the parent merge (cached) keeps its mark');
    assert.equal(layerOf(srcAt(m2, 'hymn')), layer, 'the private hymn the child left alone stays credited');
    assert.equal(JSON.stringify(m1), JSON.stringify(deepMergeOverlay(base, priv)), 'marks are invisible to JSON');
  });
});
