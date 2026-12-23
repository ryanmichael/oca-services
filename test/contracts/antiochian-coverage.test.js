/**
 * Feature contract: the Antiochian corpus coverage report (GL-129,
 * scripts/antiochian/coverage.js; `npm run antiochian:coverage`).
 *
 *   INV-1  On a synthetic base, oca.db and layer set, the report lists the
 *          PLANTED gaps exactly, per book and key family:
 *          - an Octoechos node the layer does not set is missing; one waiting
 *            in `_fill.pending` is missing AND counted pending;
 *          - a node set by the PARENT overlay of the chain (antiochian-aocana)
 *            is covered;
 *          - a Menaion row whose layer entry's sha256 no longer matches the
 *            base row is missing AND counted detached (menaion-overrides.js
 *            serves the base there); a troparion entry matching another
 *            pronoun's row covers it;
 *          - an `add` entry is counted apart (added), never as coverage;
 *          - layer keys with no base key are Antiochian-only;
 *          - metadata, `_` notes and pointer strings are not keys; excluded
 *            files are listed with why.
 *          - each family line and the summary say what its counts mean; an
 *            unreadable layer is named, an absent one is not a problem.
 *          FALSIFIED BY: dropping the sha256 check (detached row counted
 *          covered), reading only the layer's own id (parent overlay lost),
 *          counting pending leaves as covered, dropping the metadata filter.
 *   INV-2  Keys and counts only: no layer or base text reaches the report,
 *          the summary, the family lines or a parse-failure message.
 *   INV-3  End to end with GL-128: layers WRITTEN by fill-layers.js (build +
 *          writeLayers) are read back at the same addresses: a node, a
 *          Menaion row (sha256 of the base row), and an incomplete array's
 *          pending hymn.
 *   INV-4  The chain comes from the manifests' `extends`, parent first.
 *   INV-5  The CLI prints the table, families and missing keys, writes
 *          --json, runs on its defaults, and refuses a bad command line.
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). In process (INV-5 spawns the
 * script), no port. Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'antiochian', 'coverage.js');
const cov = require(SCRIPT);
const fill = require(path.join(ROOT, 'scripts', 'antiochian', 'fill-layers.js'));

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
// Every synthetic text carries this token, so a leak is one search away.
const TOKEN = 'PLACEHOLDER';
const T = (s) => `${TOKEN} ${s}`;

// ── Synthetic base ──────────────────────────────────────────────────────────

const OCTO = {
  _note: 'a synthetic note with spaces',
  tone3: {
    tuesday: {
      vespers: {
        label: 'a label with spaces',                         // META_KEYS: not a key
        lordICall: [{ text: T('oct lic one'), tone: 3 }, { text: T('oct lic two'), tone: 3 }],
        aposticha: [{ text: T('oct apos one'), verse: T('oct apos verse one'), groupRole: 'not sung beside text' }],
      },
      matins: { sessional: T('oct matins sessional'), pointer: 'tone3.tuesday', reference: 'Matthew 1:1-2 and more' },
    },
  },
};
const TRIODION = { vespers: { glory: T('tri glory'), date: 'a date with spaces' } };
const EDU = { modules: [{ text: T('education prose') }] };
const MYSTERY = { a: T('a book no rule names') };

const STICHERA = [
  // [commemoration, section, order, text]
  [1, 'lordICall', 1, T('saint lic one')],
  [1, 'lordICall', 2, T('saint lic two')],
  [1, 'lordICall', 3, T('saint lic three')],
  [1, 'aposticha', 1, T('saint apos one')],
  [2, 'lordICall', 1, T('movable lic one')],
];
const TROPARIA = [
  [1, 'troparion', 'tt', T('saint trop thou')],
  [1, 'troparion', 'yy', T('saint trop you')],
  [1, 'kontakion', 'tt', T('saint kont')],
  [2, 'troparion', 'tt', T('movable trop')],
  [2, 'troparion', 'yy', T('movable trop you')],
];
const COMM_A = { month: 3, day: 14, title: 'Synthetic Saint A' };
const COMM_B = { month: 4, day: 2, title: 'Synthetic Movable B' };

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gl129-cov-'));
  const vs = path.join(root, 'variable-sources');
  const put = (rel, json) => {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(json));
  };
  put('variable-sources/octoechos.json', OCTO);
  put('variable-sources/triodion/lent-saturday-1.json', TRIODION);
  put('variable-sources/education-modules.json', EDU);
  put('variable-sources/mystery-book.json', MYSTERY);
  put('variable-sources/calendar/2026-03-14.json', { note: T('calendar entry') });
  fs.mkdirSync(path.join(root, 'storage'), { recursive: true });
  const dbFile = path.join(root, 'storage', 'oca.db');
  const db = new DatabaseSync(dbFile);
  db.exec(`
    CREATE TABLE commemorations (id INTEGER PRIMARY KEY, month INTEGER, day INTEGER, title TEXT, pascha_offset INTEGER);
    CREATE TABLE stichera (id INTEGER PRIMARY KEY, commemoration_id INTEGER, section TEXT, "order" INTEGER, tone INTEGER, text TEXT);
    CREATE TABLE troparia (id INTEGER PRIMARY KEY, commemoration_id INTEGER, type TEXT, tone INTEGER, text TEXT, pronoun TEXT);
    CREATE TABLE general_menaion (id INTEGER PRIMARY KEY, text TEXT);`);
  db.prepare('INSERT INTO commemorations VALUES (1, 3, 14, ?, NULL)').run(COMM_A.title);
  db.prepare('INSERT INTO commemorations VALUES (2, 4, 2, ?, -7)').run(COMM_B.title);
  for (const [c, s, o, t] of STICHERA) db.prepare('INSERT INTO stichera (commemoration_id, section, "order", tone, text) VALUES (?, ?, ?, 1, ?)').run(c, s, o, t);
  for (const [c, ty, p, t] of TROPARIA) db.prepare('INSERT INTO troparia (commemoration_id, type, tone, text, pronoun) VALUES (?, ?, 1, ?, ?)').run(c, ty, t, p);
  db.prepare('INSERT INTO general_menaion (text) VALUES (?), (?)').run(T('gm one'), T('gm two'));
  db.close();
  return { root, vs, dbFile };
}

const entry = (comm, hymn, expect, extra = {}) => ({
  key: 'antiochian', variantId: 'x', ...extra,
  target: { kind: 'menaion', commemoration: comm, hymn, ...(expect ? { expect } : {}) },
  value: { text: T('layer row') },
});

function makeLayers(dir) {
  const put = (rel, json) => {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(json));
  };
  put('antiochian/octoechos.json', {
    _fill: { generatedBy: fill.GENERATED_BY, pending: { 'tone3/tuesday/vespers/aposticha/0/text': T('ant apos') } },
    tone3: { tuesday: { vespers: {
      lordICall: [{ text: T('ant lic one'), tone: 3 }, { text: T('ant lic two'), tone: 3 }],
      extraSlot: T('ant only hymn'),
    },
    // An object where the base has a string: not that key's text.
    matins: { sessional: { nested: T('object at a string leaf') } } } },
  });
  // A second file at one relPath (the child id): both are read.
  put('antiochian/triodion/lent-saturday-1.json', { vespers: { extraTri: T('ant only tri') } });
  // A layer on an excluded path, and a stray non-JSON file.
  put('antiochian/calendar/2026-01-01.json', { x: T('ant calendar') });
  fs.writeFileSync(path.join(dir, 'antiochian', 'notes.txt'), `${TOKEN} not json`);
  // Set by the PARENT overlay of the chain.
  put('antiochian-aocana/triodion/lent-saturday-1.json', { vespers: { glory: T('ant tri glory') } });
  // No base file at all.
  put('antiochian/prokeimena.json', { weekday: { monday: T('ant only file') } });
  put('menaion-layers/antiochian.json', { entries: [
    entry(COMM_A, { table: 'stichera', section: 'lordICall', order: 1 }, [sha(T('saint lic one'))]),
    entry(COMM_A, { table: 'stichera', section: 'lordICall', order: 1 }, [sha(T('a stale copy'))]),        // a second entry, same row
    entry(COMM_A, { table: 'stichera', section: 'lordICall', order: 2 }, [sha(T('an older base text'))]),   // detached
    entry(COMM_A, { table: 'troparia', type: 'troparion' }, [sha(T('saint trop you'))]),                    // the LAST pronoun's row
    entry(COMM_A, { table: 'troparia', type: 'kontakion' }, [sha(T('an older kontakion'))]),               // detached
    entry(COMM_A, { table: 'stichera', section: 'lordICall', order: 3.5 }, null, { kind: 'add' }),
    entry(COMM_A, { table: 'stichera', section: 'aposticha', order: 4.5 }, null, { kind: 'add' }),
    entry(COMM_A, { table: 'stichera', section: 'lordICall', order: 9 }, [sha(T('no such row'))]),         // no base row
    entry(COMM_A, { table: 'blocks', section: 'lordICall', order: 1 }, [sha(T('saint lic three'))]),       // no Menaion layer table
    { key: 'antiochian', target: { kind: 'menaion' }, value: { text: T('malformed') } },
    { key: 'antiochian', target: { kind: 'menaion', commemoration: COMM_A }, value: { text: T('no hymn') } },
    { key: 'antiochian', target: { kind: 'menaion', hymn: { table: 'stichera', section: 'lordICall', order: 1 } }, value: { text: T('no commemoration') } },
    entry(COMM_B, { table: 'troparia', type: 'troparion' }, [sha(T('movable trop'))]),                     // the FIRST pronoun's row
  ] });
}

function run(fx, layersDir, opts = {}) {
  const db = new DatabaseSync(fx.dbFile, { readOnly: true });
  try {
    return cov.coverage({ baseDir: fx.vs, layersDir, db, layer: 'antiochian', chain: ['antiochian-aocana', 'antiochian'], ...opts });
  } finally { db.close(); }
}

const famOf = (report, book, family) => report.families.find(f => f.book === book && f.family === family);
const allMissing = (report) => report.families.flatMap(f => f.missing.map(k => `${f.book} | ${k}`)).sort();

let fx;
let layersDir;
before(() => {
  fx = makeRoot();
  layersDir = path.join(fx.root, 'layers');
  makeLayers(layersDir);
});
after(() => { fs.rmSync(fx.root, { recursive: true, force: true }); });

describe('GL-129 Antiochian coverage', () => {
  it('INV-1 lists the planted gaps exactly', () => {
    const r = run(fx, layersDir);
    assert.deepEqual(allMissing(r), [
      'Menaion rows | 03-14 "Synthetic Saint A" aposticha 1',
      'Menaion rows | 03-14 "Synthetic Saint A" kontakion',
      'Menaion rows | 03-14 "Synthetic Saint A" lordICall 2',
      'Menaion rows | 03-14 "Synthetic Saint A" lordICall 3',
      'Movable rows | 04-02 "Synthetic Movable B" lordICall 1',
      'Octoechos | octoechos.json tone3/tuesday/matins/sessional',
      'Octoechos | octoechos.json tone3/tuesday/vespers/aposticha/0/text',
      'Octoechos | octoechos.json tone3/tuesday/vespers/aposticha/0/verse',
      'Other | mystery-book.json a',
    ]);
  });

  it('INV-1 counts per family: covered, pending, detached, added, Antiochian-only', () => {
    const r = run(fx, layersDir);
    const pick = (f) => f && { oca: f.oca, antiochian: f.antiochian, pending: f.pending, detached: f.detached, added: f.added, only: f.antiochianOnly };
    assert.deepEqual(pick(famOf(r, 'Octoechos', 'tone3/tuesday/vespers')),
      { oca: 4, antiochian: 2, pending: 1, detached: 0, added: 0, only: ['octoechos.json tone3/tuesday/vespers/extraSlot'] });
    assert.deepEqual(pick(famOf(r, 'Octoechos', 'tone3/tuesday/matins')),
      { oca: 1, antiochian: 0, pending: 0, detached: 0, added: 0, only: ['octoechos.json tone3/tuesday/matins/sessional/nested'] });
    assert.deepEqual(pick(famOf(r, 'Triodion', 'triodion/lent-saturday-1 vespers')),
      { oca: 1, antiochian: 1, pending: 0, detached: 0, added: 0, only: ['triodion/lent-saturday-1.json vespers/extraTri'] });
    assert.deepEqual(pick(famOf(r, 'Menaion rows', '03-14 lordICall')), { oca: 3, antiochian: 1, pending: 0, detached: 1, added: 0, only: [] });
    assert.deepEqual(pick(famOf(r, 'Menaion rows', '03-14 troparia')), { oca: 2, antiochian: 1, pending: 0, detached: 1, added: 0, only: [] });
    assert.deepEqual(pick(famOf(r, 'Menaion rows', '03-14 added')), { oca: 0, antiochian: 0, pending: 0, detached: 0, added: 2, only: [] });
    assert.deepEqual(pick(famOf(r, 'Other', 'mystery-book a')), { oca: 1, antiochian: 0, pending: 0, detached: 0, added: 0, only: [] });
    assert.deepEqual(famOf(r, 'Other', 'calendar/2026-01-01 x').antiochianOnly, ['calendar/2026-01-01.json x']);
    assert.deepEqual(famOf(r, 'Menaion rows', '(no base row)').antiochianOnly, ['stichera 03-14 "Synthetic Saint A" lordICall 9']);
    assert.deepEqual(pick(famOf(r, 'Movable rows', '04-02 troparia')), { oca: 1, antiochian: 1, pending: 0, detached: 0, added: 0, only: [] });
    assert.deepEqual(famOf(r, 'Prokeimena', 'weekday/monday').antiochianOnly, ['prokeimena.json weekday/monday']);

    const book = (b) => r.books.find(x => x.book === b);
    assert.deepEqual(book('Octoechos').families, { total: 2, full: 0, partial: 1, none: 1 });
    assert.deepEqual(book('Menaion rows').families, { total: 3, full: 0, partial: 2, none: 1 });
    assert.deepEqual(r.totals, { oca: 15, antiochian: 6, missing: 9, pending: 1, detached: 2, added: 2, antiochianOnly: 6 });
    assert.deepEqual(r.notLayerable, { general_menaion: 2 });
    assert.deepEqual(r.excluded, [{ file: 'education-modules.json', why: 'education mode prose' }]);
    assert.deepEqual(r.problems, []);
    // Sorted by book, then family (numeric-aware).
    assert.deepEqual(r.families.map(f => `${f.book} | ${f.family}`), [
      'Menaion rows | (no base row)', 'Menaion rows | 03-14 added', 'Menaion rows | 03-14 aposticha',
      'Menaion rows | 03-14 lordICall', 'Menaion rows | 03-14 troparia',
      'Movable rows | 04-02 lordICall', 'Movable rows | 04-02 troparia',
      'Octoechos | tone3/tuesday/matins', 'Octoechos | tone3/tuesday/vespers',
      'Other | calendar/2026-01-01 x', 'Other | mystery-book a',
      'Prokeimena | weekday/monday', 'Triodion | triodion/lent-saturday-1 vespers',
    ]);
    assert.deepEqual(r.books.map(b => b.book), ['Octoechos', 'Prokeimena', 'Triodion', 'Other', 'Menaion rows', 'Movable rows']);
  });

  it('INV-1 family lines and the summary say what each count means', () => {
    const r = run(fx, layersDir);
    const line = (book, family) => cov.familyLine(famOf(r, book, family));
    assert.equal(line('Octoechos', 'tone3/tuesday/vespers'), 'Octoechos | tone3/tuesday/vespers: 2/4 (1 pending, 1 Antiochian-only)');
    assert.equal(line('Octoechos', 'tone3/tuesday/matins'),
      'Octoechos | tone3/tuesday/matins: 0/1 (1 Antiochian-only)  the OCA build serves this; Antiochian has nothing');
    assert.equal(line('Menaion rows', '03-14 troparia'), 'Menaion rows | 03-14 troparia: 1/2 (1 detached)');
    assert.equal(line('Menaion rows', '03-14 added'), 'Menaion rows | 03-14 added: 0/0 (2 added)  Antiochian only');
    assert.equal(line('Prokeimena', 'weekday/monday'), 'Prokeimena | weekday/monday: 0/0 (1 Antiochian-only)  Antiochian only');
    const sum = cov.summary(r);
    assert.match(sum, /^not layerable yet .*: general_menaion 2 rows$/m);
    assert.match(sum, /^excluded base files: 1 \(see --json\)$/m);
    const bare = cov.summary({ ...r, notLayerable: { general_menaion: 0 }, excluded: [] });
    assert.ok(!/not layerable|excluded base files/.test(bare), 'no empty lines');
  });

  it('INV-1 an unreadable layer is named; an absent one is not a problem', () => {
    const odd = path.join(fx.root, 'layers-odd');
    fs.mkdirSync(path.join(odd, 'menaion-layers', 'antiochian.json'), { recursive: true });   // a directory: EISDIR
    assert.deepEqual(run(fx, odd).problems, ['<layers>/menaion-layers/antiochian.json: unreadable (EISDIR)']);
    const notDir = path.join(fx.root, 'layers-notdir');
    fs.mkdirSync(notDir, { recursive: true });
    fs.writeFileSync(path.join(notDir, 'menaion-layers'), '');                                  // a file: ENOTDIR
    assert.deepEqual(run(fx, notDir).problems, []);
    assert.deepEqual(run(fx, path.join(fx.root, 'no-such-dir')).problems, []);
  });

  it('INV-1 the parent overlay counts only through the chain', () => {
    const r = run(fx, layersDir, { chain: ['antiochian'] });
    assert.equal(famOf(r, 'Triodion', 'triodion/lent-saturday-1 vespers').antiochian, 0);
  });

  it('INV-1 metadata, notes and pointers are not keys', () => {
    assert.deepEqual(cov.sungLeaves(OCTO).map(p => p.join('/')), [
      'tone3/tuesday/vespers/lordICall/0/text', 'tone3/tuesday/vespers/lordICall/1/text',
      'tone3/tuesday/vespers/aposticha/0/text', 'tone3/tuesday/vespers/aposticha/0/verse',
      'tone3/tuesday/matins/sessional',
    ]);
    assert.equal(cov.isSung('tone3.saturday'), false);
    assert.equal(cov.isSung('Alleluia'), false);
    assert.equal(cov.isSung('two words'), true);
    assert.deepEqual(cov.sungLeaves({ closingRubric: 'our own rubric here', rubric: 'and here too', x: 'a hymn here' }).map(p => p.join('/')), ['x']);
  });

  it('INV-2 keys and counts only: no text anywhere in the output', () => {
    const broken = path.join(fx.root, 'layers-broken');
    makeLayers(broken);
    fs.writeFileSync(path.join(broken, 'antiochian', 'octoechos.json'), `{ "tone3": "${TOKEN} half-copied`);
    const r = run(fx, broken);
    assert.deepEqual(r.problems, ['<layers>/antiochian/octoechos.json: not valid JSON, skipped']);
    const out = [JSON.stringify(r), cov.summary(r), ...r.families.map(cov.familyLine), JSON.stringify(run(fx, layersDir))].join('\n');
    assert.ok(!out.includes(TOKEN), 'a text reached the report');
  });

  it('INV-3 reads back what fill-layers.js writes, at the same addresses', () => {
    const base = fill.makeBase({ root: fx.root });
    const pairs = new Map();
    const pair = (src, text) => {
      const addr = fill.addressOf(src);
      pairs.set(addr.key, { addr, obs: [{ date: '2026-03-10', text: T(text), tone: 3 }] });
    };
    pair({ kind: 'node', file: 'octoechos.json', path: ['tone3', 'tuesday', 'matins', 'sessional'] }, 'fill sessional');
    pair({ kind: 'node', file: 'octoechos.json', path: ['tone3', 'tuesday', 'vespers', 'lordICall', 0] }, 'fill lic one');
    pair({ kind: 'row', table: 'stichera', commemoration: 1, section: 'aposticha', order: 1 }, 'fill saint apos');
    pair({ kind: 'row', table: 'troparia', commemoration: 1, type: 'kontakion', pronoun: 'tt' }, 'fill saint kont');
    let result;
    try {
      result = fill.build({ pairs, adds: new Map(), gaps: new Map(), guideOnly: [],
        sections: { aligned: 0, notInRender: [], notInGuide: new Map() }, unrendered: [], keptSlots: 0 }, { base });
    } finally { base.close(); }
    const out = path.join(fx.root, 'layers-filled');
    fill.writeLayers(result, out);
    const r = run(fx, out);
    assert.deepEqual(allMissing(r), [
      'Menaion rows | 03-14 "Synthetic Saint A" lordICall 1',
      'Menaion rows | 03-14 "Synthetic Saint A" lordICall 2',
      'Menaion rows | 03-14 "Synthetic Saint A" lordICall 3',
      'Menaion rows | 03-14 "Synthetic Saint A" troparion',
      'Movable rows | 04-02 "Synthetic Movable B" lordICall 1',
      'Movable rows | 04-02 "Synthetic Movable B" troparion',
      'Octoechos | octoechos.json tone3/tuesday/vespers/aposticha/0/text',
      'Octoechos | octoechos.json tone3/tuesday/vespers/aposticha/0/verse',
      'Octoechos | octoechos.json tone3/tuesday/vespers/lordICall/0/text',
      'Octoechos | octoechos.json tone3/tuesday/vespers/lordICall/1/text',
      'Other | mystery-book.json a',
      'Triodion | triodion/lent-saturday-1.json vespers/glory',
    ]);
    // lordICall is half covered: its one hymn waits in _fill.pending.
    assert.equal(famOf(r, 'Octoechos', 'tone3/tuesday/vespers').pending, 1);
    assert.deepEqual(r.problems, []);
    assert.equal(famOf(r, 'Menaion rows', '(no base row)'), undefined);
    assert.equal(r.totals.detached, 0, 'a row with no entry is missing, not detached');
  });

  it('INV-4 the chain is the manifests\' extends, parent first', () => {
    assert.deepEqual(cov.chainOf('antiochian', path.join(ROOT, 'fixed-texts', 'translations')), ['antiochian-aocana', 'antiochian']);
    const fixed = path.join(fx.root, 'fixed');
    const man = (id, ext) => {
      fs.mkdirSync(path.join(fixed, id), { recursive: true });
      fs.writeFileSync(path.join(fixed, id, 'manifest.json'), JSON.stringify({ extends: ext }));
    };
    man('a', ['b', 'c']); man('b', ['c', 'a']); man('c', []); man('d', 'c');
    assert.deepEqual(cov.chainOf('a', fixed), ['c', 'b', 'a']);   // a diamond and a cycle: each id once
    assert.deepEqual(cov.chainOf('d', fixed), ['d']);             // `extends` must be an array
    assert.deepEqual(cov.chainOf('none', fixed), ['none']);
  });

  it('INV-5 the CLI prints keys and counts, writes --json, refuses a bad --layer', () => {
    const json = path.join(fx.root, 'out', 'report.json');
    const res = spawnSync(process.execPath, [SCRIPT, '--layers', layersDir, '--db', fx.dbFile,
      '--families', 'Menaion rows', '--missing', 'Menaion rows', '--json', json], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /^TOTAL\s/m);
    assert.match(res.stdout, /^Menaion rows \| 03-14 aposticha: 0\/1 {2}the OCA build serves this; Antiochian has nothing$/m);
    assert.match(res.stdout, /^Menaion rows \| 03-14 lordICall: 1\/3 \(1 detached\)$/m);
    assert.match(res.stdout, /^missing Menaion rows \| 03-14 "Synthetic Saint A" lordICall 3$/m);
    assert.ok(!/^Octoechos \|/m.test(res.stdout), '--families <book> lists that book only');
    assert.ok(!res.stdout.includes(TOKEN));
    const r = JSON.parse(fs.readFileSync(json, 'utf8'));
    assert.equal(r.layer, 'antiochian');
    assert.deepEqual(r.chain, ['antiochian-aocana', 'antiochian']);
    const cli = (...args) => spawnSync(process.execPath, [SCRIPT, '--layers', layersDir, '--db', fx.dbFile, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
    // No listing flags: the table only.
    const plain = cli();
    assert.equal(plain.status, 0, plain.stderr);
    assert.ok(!/^(Octoechos|Menaion rows) \||^missing |^report:/m.test(plain.stdout));
    // A flag with no book lists every book; a valued flag after it is not its book.
    const all = cli('--families', '--missing');
    assert.equal(all.status, 0, all.stderr);
    // (The CLI reads the REAL base: only the synthetic DB's counts are known.)
    assert.match(all.stdout, /^Octoechos \| tone3\/tuesday\/vespers: \d+\/\d+/m);
    assert.match(all.stdout, /^Menaion rows \| 03-14 aposticha: 0\/1/m);
    assert.match(all.stdout, /^missing Octoechos \| octoechos.json tone\d\//m);
    assert.match(all.stdout, /^missing Menaion rows \| /m);
    // The defaults: this checkout's oca.db and private layers (counts only).
    const dflt = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', maxBuffer: 64 << 20 });
    assert.equal(dflt.status, 0, dflt.stderr);
    assert.match(dflt.stdout, /^TOTAL\s/m);
    for (const args of [['--layer', '../x'], ['stray'], ['--json'], ['--db', '--families']]) {
      assert.equal(spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }).status, 2, args.join(' '));
    }
    assert.deepEqual(cov.parseArgs(['--families', '--missing', 'Octoechos']), { '--families': null, '--missing': 'Octoechos' });
  });
});
