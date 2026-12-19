/**
 * Contract: the Guide archive fetcher lists every page, takes the RTF of a
 * pair, skips what has not changed, resumes what was cut off, stays under 2
 * requests a second, and writes only where git cannot track (GL-125).
 *
 *   INV-1  Listing follows <NextMarker> to the last page: every synthetic blob
 *          on every page is listed, with one request per page.
 *   INV-2  RTF+PDF of one base name → only the RTF is fetched; a PDF-only name
 *          → the PDF. Filters by family / type / year select exactly.
 *   INV-3  Each file gets a `<name>.headers` sidecar the converter
 *          (scripts/antiochian-convert.js provenance()) reads: ETag and
 *          Last-Modified come through.
 *   INV-4  A second run against unchanged ETags sends NO blob request; a blob
 *          whose ETag changed is fetched again, alone. FALSIFIED BY: removing
 *          the `readSidecarEtag(headersFile) === blob.etag` skip in
 *          downloadBlob (INV-4 fails: every blob is fetched again).
 *   INV-5  A download cut off mid-body leaves no file (only `.part`) and fails
 *          the run; the next run sends `Range: bytes=<n>-` with If-Match and
 *          the result is byte-identical to the blob.
 *   INV-6  Default pacing: no two requests start under ~500 ms apart.
 *   INV-7  A target inside the git work tree that is not git-ignored is
 *          refused before anything is created; local-sources/ and a directory
 *          outside the checkout are accepted, also with GIT_DIR set (a git
 *          hook): FALSIFIED BY dropping `env: GIT_ENV` from git().
 *   INV-8  A blob name that would climb out of the target is refused.
 *   INV-9  --list-only prints counts per family / type / year and never a
 *          byte of a file; it sends no blob request.
 *
 * Synthetic names and bodies only: no Guide text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). The server is local (port 0); the
 * real container is never contacted.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'antiochian', 'guide-fetch.js');
const {
  classify, fetchGuide, checkTarget, parseListing, selectBlobs, safeFileName,
} = require(SCRIPT);
const { provenance } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));

const SENTINEL = 'GL125 SYNTHETIC BODY';
const LM_2026 = 'Sun, 10 May 2026 12:00:00 GMT';
const LM_2025 = 'Mon, 08 Dec 2025 09:30:00 GMT';

const body = (name, rev = 1) => Buffer.from(`{\\rtf1 ${SENTINEL} ${name} rev ${rev} ${'x'.repeat(4000)}}`);

// ── A fake Azure "servicetexts" container ─────────────────────────────────────

function fakeContainer(initial, { pageSize = 3 } = {}) {
  const blobs = new Map();   // name → { body, etag, lastModified, interruptOnce }
  let etagSeq = 100;
  const put = (name, opts = {}) => {
    blobs.set(name, {
      body: opts.body || body(name, opts.rev || 1),
      etag: `0x8DE${etagSeq++}`,
      lastModified: opts.lastModified || LM_2026,
      interruptOnce: !!opts.interruptOnce,
    });
  };
  for (const [name, opts] of initial) put(name, opts);
  const log = [];   // { kind: 'list'|'blob', name, range, ifMatch, t }

  const xmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const t = Date.now();
    if (url.pathname === '/servicetexts' && url.searchParams.get('comp') === 'list'
      && url.searchParams.get('restype') === 'container') {
      const names = [...blobs.keys()].sort();
      const marker = url.searchParams.get('marker');
      const start = marker ? names.indexOf(Buffer.from(marker, 'base64').toString()) : 0;
      const page = names.slice(start, start + pageSize);
      const next = names[start + pageSize];
      log.push({ kind: 'list', marker, t });
      const items = page.map(n => {
        const b = blobs.get(n);
        return `<Blob><Name>${xmlEsc(n)}</Name><Properties><Last-Modified>${b.lastModified}</Last-Modified>`
          + `<Etag>${b.etag}</Etag><Content-Length>${b.body.length}</Content-Length>`
          + '<Content-Type>application/octet-stream</Content-Type><BlobType>BlockBlob</BlobType></Properties></Blob>';
      }).join('');
      res.writeHead(200, { 'content-type': 'application/xml' });
      res.end('﻿<?xml version="1.0" encoding="utf-8"?><EnumerationResults ContainerName="servicetexts">'
        + `<Blobs>${items}</Blobs><NextMarker>${next ? Buffer.from(next).toString('base64') : ''}</NextMarker></EnumerationResults>`);
      return;
    }
    const m = /^\/servicetexts\/(.+)$/.exec(url.pathname);
    const name = m && decodeURIComponent(m[1]);
    const b = name && blobs.get(name);
    log.push({ kind: 'blob', name, range: req.headers.range || null, ifMatch: req.headers['if-match'] || null, t });
    if (!b) { res.writeHead(404); res.end(); return; }
    const head = { etag: `"${b.etag}"`, 'last-modified': b.lastModified, 'content-type': 'application/rtf', date: new Date(t).toUTCString() };
    if (req.headers.range) {
      if (req.headers['if-match'] && req.headers['if-match'] !== `"${b.etag}"`) { res.writeHead(412); res.end(); return; }
      const r = /^bytes=(\d+)-$/.exec(req.headers.range);
      const from = +r[1];
      res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${b.body.length - 1}/${b.body.length}`,
        'content-length': b.body.length - from });
      res.end(b.body.subarray(from));
      return;
    }
    res.writeHead(200, { ...head, 'content-length': b.body.length });
    if (b.interruptOnce) {
      b.interruptOnce = false;
      res.write(b.body.subarray(0, 1500), () => setTimeout(() => res.destroy(), 20));
      return;
    }
    res.end(b.body);
  });
  return {
    server, blobs, log, put,
    blobRequests: () => log.filter(e => e.kind === 'blob'),
    listRequests: () => log.filter(e => e.kind === 'list'),
    reset: () => { log.length = 0; },
    start: () => new Promise(r => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`))),
    stop: () => new Promise(r => { server.closeAllConnections(); server.close(r); }),
  };
}

const BLOBS = [
  ['Dec 13 2026 READ.rtf', {}],
  ['Dec 13 2026 READ.pdf', {}],                // pair: the RTF wins
  ['Dec 13 2026 Abbr.pdf', {}],                // PDF only
  ['Dec 12 2026 VESP.rtf', { interruptOnce: true }],
  ['Dec 12 2026 VESP.pdf', {}],
  ['June 07 2025 Bilingual ORTHROS.rtf', {}],
  ['Nov 21 READ.rtf', { lastModified: LM_2025 }],   // MMDD: edition year 2025
  ['9-Paschal-READ.rtf', {}],                       // NAMED
  ['02-25-2018 Tone 5 Eothinon 5 Variables FINAL.pdf', {}],   // LEGACY
  ['Parish Bulletin Summer.pdf', {}],               // stray: family other
];

function tmpdir(tag) { return fs.mkdtempSync(path.join(os.tmpdir(), `gl125-${tag}-`)); }
function filesUnder(dir) {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(path.relative(dir, p));
  } };
  if (fs.existsSync(dir)) walk(dir);
  return out.sort();
}

// ── Names ─────────────────────────────────────────────────────────────────────

describe('classify: the naming families and type tokens (inventory §A.2-A.3)', () => {
  const cases = [
    ['Dec 13 2026 READ.rtf', 'dated', 'READ', 2026],
    ['June 07 2025 Bilingual ORTHROS.rtf', 'dated', 'ORTHROS', 2025],
    ['July 16 2016 LITART.pdf', 'dated', 'LITART', 2016],
    ['April 11 2021 READ.pdf', 'dated', 'READ', 2021],
    ['Mar 04 2026 PRESAN.rtf', 'dated', 'PRESAN', 2026],
    ['Dec 24 2026 Vesp LIT.rtf', 'dated', 'VESPLIT', 2026],
    ['Apr 11 2020 Readers VESP.rtf', 'dated', 'VESP', 2020],
    ['Jun 28 2026 READ Tr.rtf', 'dated', 'READ', 2026],
    ['Sept 14 READ.rtf', 'mmdd', 'READ', 2025],
    ['Dec 24 Bilingual VIGIL.rtf', 'mmdd', 'VIGIL', 2025],
    ['Jan 05 Royal-Hours-BOTH.pdf', 'mmdd', 'HOURS', 2025],
    ['9-Paschal-READ.rtf', 'named', 'READ', 2025],
    ['4-Palm-Sunday-VESP.rtf', 'named', 'VESP', 2025],
    ['01 Holy Monday Bridegroom Bilingual.pdf', 'named', 'ORTHROS', 2025],
    ['Repentance-Canon-MONDAY.rtf', 'named', 'CANON', 2025],
    ['02-25-2018 Tone 5 Eothinon 5 Variables FINAL.pdf', 'legacy', 'READ', 2018],
    ['Parish Bulletin Summer.pdf', 'other', 'OTHER', 2025],
  ];
  for (const [name, family, type, year] of cases) {
    it(name, () => {
      const c = classify(name, LM_2025);
      assert.deepEqual([c.family, c.type, c.folderYear], [family, type, year]);
    });
  }
  it('an undated file takes the Last-Modified year; a dated one never does', () => {
    assert.equal(classify('Nov 21 READ.rtf', LM_2026).folderYear, 2026);
    assert.equal(classify('Dec 13 2026 READ.rtf', LM_2025).folderYear, 2026);
  });
  it('names that would climb out of the target are not safe', () => {
    for (const bad of ['../x.rtf', 'a/b.rtf', 'a\\b.rtf', '..', '.hidden.rtf', 'x.rtf.headers', 'x.rtf.part', 'a\nb.rtf']) {
      assert.equal(safeFileName(bad), false, bad);
    }
    assert.equal(safeFileName('Dec 13 2026 READ.rtf'), true);
  });
});

describe('selectBlobs: formats and filters', () => {
  const listed = BLOBS.map(([name, o]) => ({ name, etag: 'e', lastModified: o.lastModified || LM_2026, size: 1 }));
  const names = (sel) => sel.map(b => b.name).sort();
  it('RTF over PDF; a PDF-only name keeps its PDF; strays are left out by default', () => {
    const sel = names(selectBlobs(listed));
    assert.ok(sel.includes('Dec 13 2026 READ.rtf') && !sel.includes('Dec 13 2026 READ.pdf'));
    assert.ok(sel.includes('Dec 13 2026 Abbr.pdf'));
    assert.ok(!sel.includes('Parish Bulletin Summer.pdf'));
    assert.equal(sel.length, 7);
  });
  it('--all-formats keeps both; filters select exactly', () => {
    assert.equal(selectBlobs(listed, { allFormats: true }).length, 10 - 1);
    assert.deepEqual(names(selectBlobs(listed, { types: new Set(['READ']), years: new Set([2026]) })),
      ['9-Paschal-READ.rtf', 'Dec 13 2026 READ.rtf']);
    assert.deepEqual(names(selectBlobs(listed, { families: new Set(['mmdd']) })), ['Nov 21 READ.rtf']);
    assert.deepEqual(names(selectBlobs(listed, { families: new Set(['other']) })), ['Parish Bulletin Summer.pdf']);
  });
  it('parseListing decodes names and reads NextMarker', () => {
    const xml = '<EnumerationResults><Blobs><Blob><Name>A &amp; B READ.rtf</Name><Properties>'
      + `<Last-Modified>${LM_2026}</Last-Modified><Etag>0x1</Etag><Content-Length>7</Content-Length></Properties></Blob></Blobs>`
      + '<NextMarker>abc</NextMarker></EnumerationResults>';
    assert.deepEqual(parseListing(xml), { blobs: [{ name: 'A & B READ.rtf', etag: '0x1', lastModified: LM_2026, size: 7 }], nextMarker: 'abc' });
  });
});

// ── Against the fake server ───────────────────────────────────────────────────

describe('fetchGuide against a local fake container', () => {
  const fake = fakeContainer(BLOBS);
  let baseUrl, out;
  const run = (extra = {}) => fetchGuide({ baseUrl, out, minIntervalMs: 0, ...extra });
  before(async () => { baseUrl = await fake.start(); out = tmpdir('out'); });
  after(async () => { await fake.stop(); fs.rmSync(out, { recursive: true, force: true }); });

  it('INV-1/2/5 first run: lists every page; an interrupted download fails and leaves only .part', async () => {
    const r = await run();
    assert.equal(r.listed, BLOBS.length);
    assert.equal(r.pages, Math.ceil(BLOBS.length / 3));
    assert.equal(fake.listRequests().length, r.pages);
    const got = fake.blobRequests().map(e => e.name).sort();
    assert.ok(!got.includes('Dec 13 2026 READ.pdf'), 'the PDF of an RTF pair is not fetched');
    assert.ok(!got.includes('Dec 12 2026 VESP.pdf'));
    assert.ok(got.includes('Dec 13 2026 Abbr.pdf'), 'a PDF-only name is fetched');
    assert.ok(!got.includes('Parish Bulletin Summer.pdf'));
    const vesp = r.results.find(x => x.name === 'Dec 12 2026 VESP.rtf');
    assert.equal(vesp.status, 'failed');
    assert.ok(!fs.existsSync(path.join(out, '2026', 'Dec 12 2026 VESP.rtf')), 'no final file after a cut');
    assert.ok(!fs.existsSync(path.join(out, '2026', 'Dec 12 2026 VESP.rtf.headers')));
    assert.ok(fs.statSync(path.join(out, '2026', 'Dec 12 2026 VESP.rtf.part')).size > 0);
    assert.equal(r.results.filter(x => x.status === 'downloaded').length, 6);
  });

  it('INV-2 files land in <year>/: name year, else the edition (Last-Modified) year', () => {
    const files = filesUnder(out).filter(f => !/\.(headers|part)$/.test(f));
    assert.deepEqual(files, [
      '2018/02-25-2018 Tone 5 Eothinon 5 Variables FINAL.pdf',
      '2025/June 07 2025 Bilingual ORTHROS.rtf',
      '2025/Nov 21 READ.rtf',
      '2026/9-Paschal-READ.rtf',
      '2026/Dec 13 2026 Abbr.pdf',
      '2026/Dec 13 2026 READ.rtf',
    ]);
    assert.ok(fs.readFileSync(path.join(out, '2026', 'Dec 13 2026 READ.rtf')).equals(fake.blobs.get('Dec 13 2026 READ.rtf').body));
  });

  it('INV-3 the .headers sidecar carries ETag and Last-Modified, and the converter reads it', () => {
    const file = path.join(out, '2026', 'Dec 13 2026 READ.rtf');
    const rec = provenance(file, {});
    const b = fake.blobs.get('Dec 13 2026 READ.rtf');
    assert.equal(rec.etag, `"${b.etag}"`);
    assert.equal(rec.lastModified, b.lastModified);
  });

  it('INV-5 the next run resumes the cut download with a Range request and completes it', async () => {
    fake.reset();
    const partSize = fs.statSync(path.join(out, '2026', 'Dec 12 2026 VESP.rtf.part')).size;
    const r = await run();
    const vesp = r.results.find(x => x.name === 'Dec 12 2026 VESP.rtf');
    assert.equal(vesp.status, 'resumed');
    const req = fake.blobRequests().find(e => e.name === 'Dec 12 2026 VESP.rtf');
    assert.equal(req.range, `bytes=${partSize}-`);
    assert.equal(req.ifMatch, `"${fake.blobs.get('Dec 12 2026 VESP.rtf').etag}"`);
    const file = path.join(out, '2026', 'Dec 12 2026 VESP.rtf');
    assert.ok(fs.readFileSync(file).equals(fake.blobs.get('Dec 12 2026 VESP.rtf').body), 'byte-identical after resume');
    assert.ok(!fs.existsSync(`${file}.part`) && !fs.existsSync(`${file}.part.headers`));
    assert.equal(provenance(file, {}).etag, `"${fake.blobs.get('Dec 12 2026 VESP.rtf').etag}"`);
  });

  it('INV-4 unchanged ETags: a full re-run sends no blob request', async () => {
    fake.reset();
    const r = await run();
    assert.deepEqual(fake.blobRequests().map(e => e.name), []);
    assert.ok(r.results.every(x => x.status === 'skipped'), JSON.stringify(r.results));
  });

  it('INV-4 a changed ETag is fetched again, alone, and overwrites in place', async () => {
    fake.put('Dec 13 2026 READ.rtf', { rev: 2 });
    fake.reset();
    const r = await run();
    assert.deepEqual(fake.blobRequests().map(e => e.name), ['Dec 13 2026 READ.rtf']);
    assert.equal(r.results.find(x => x.name === 'Dec 13 2026 READ.rtf').status, 'downloaded');
    const file = path.join(out, '2026', 'Dec 13 2026 READ.rtf');
    assert.ok(fs.readFileSync(file).equals(fake.blobs.get('Dec 13 2026 READ.rtf').body));
    assert.equal(provenance(file, {}).etag, `"${fake.blobs.get('Dec 13 2026 READ.rtf').etag}"`);
  });

  it('a new year\'s edition of an undated file lands in a new folder; the old one stays', async () => {
    fake.put('Nov 21 READ.rtf', { rev: 2, lastModified: LM_2026 });
    fake.reset();
    await run({ families: new Set(['mmdd']) });
    assert.ok(fs.existsSync(path.join(out, '2025', 'Nov 21 READ.rtf')));
    assert.ok(fs.readFileSync(path.join(out, '2026', 'Nov 21 READ.rtf')).equals(fake.blobs.get('Nov 21 READ.rtf').body));
  });
});

describe('a resume whose blob changed underneath starts over', () => {
  const fake = fakeContainer([['Jan 03 2027 READ.rtf', { interruptOnce: true }]]);
  let baseUrl, out;
  before(async () => { baseUrl = await fake.start(); out = tmpdir('changed'); });
  after(async () => { await fake.stop(); fs.rmSync(out, { recursive: true, force: true }); });
  it('a .part from an older ETag is discarded and the file fetched whole', async () => {
    await fetchGuide({ baseUrl, out, minIntervalMs: 0 });
    assert.ok(fs.existsSync(path.join(out, '2027', 'Jan 03 2027 READ.rtf.part')));
    fake.put('Jan 03 2027 READ.rtf', { rev: 2 });
    fake.reset();
    const r = await fetchGuide({ baseUrl, out, minIntervalMs: 0 });
    assert.equal(r.results[0].status, 'downloaded');
    assert.equal(fake.blobRequests()[0].range, null, 'no Range against a different version');
    assert.ok(fs.readFileSync(path.join(out, '2027', 'Jan 03 2027 READ.rtf')).equals(fake.blobs.get('Jan 03 2027 READ.rtf').body));
  });
});

describe('INV-6 pacing: at most 2 requests a second by default', () => {
  const fake = fakeContainer([['Jan 03 2027 READ.rtf', {}], ['Jan 02 2027 VESP.rtf', {}]], { pageSize: 1 });
  let baseUrl, out;
  before(async () => { baseUrl = await fake.start(); out = tmpdir('pace'); });
  after(async () => { await fake.stop(); fs.rmSync(out, { recursive: true, force: true }); });
  it('4 requests (2 listing pages + 2 blobs) start ≥ ~500 ms apart', async () => {
    await fetchGuide({ baseUrl, out });
    const ts = fake.log.map(e => e.t);
    assert.equal(ts.length, 4);
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= 480, `gap ${i}: ${ts[i] - ts[i - 1]} ms`);
  });
});

describe('INV-7 the target must be outside git or git-ignored', () => {
  it('refuses a tracked path in the checkout, creating nothing', async () => {
    const bad = path.join(ROOT, 'test', 'fixtures', 'gl125-must-not-exist');
    assert.throws(() => checkTarget(bad), /refusing target/);
    await assert.rejects(fetchGuide({ baseUrl: 'http://127.0.0.1:9', out: bad, minIntervalMs: 0 }), /refusing target/);
    assert.ok(!fs.existsSync(bad));
    assert.throws(() => checkTarget(ROOT), /refusing target/);
  });
  it('accepts local-sources/ and a directory outside the checkout', () => {
    const local = path.join(ROOT, 'local-sources', 'antiochian', 'guide-raw');
    assert.equal(checkTarget(local), local);
    const outside = path.join(os.tmpdir(), 'gl125-outside', 'x');
    assert.equal(checkTarget(outside), outside);
  });
  it('decides the same inside a git hook (GIT_DIR set), as in the pre-push of a promote', () => {
    const { execFileSync } = require('node:child_process');
    const probe = `const {checkTarget}=require(${JSON.stringify(SCRIPT)});` +
      `for (const t of process.argv.slice(1)) { try { checkTarget(t); console.log('ok'); } catch { console.log('refused'); } }`;
    const local = path.join(ROOT, 'local-sources', 'antiochian', 'guide-raw');
    const bad = path.join(ROOT, 'test', 'fixtures', 'gl125-must-not-exist');
    const gitDir = execFileSync('git', ['-C', ROOT, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim();
    const out = execFileSync(process.execPath, ['-e', probe, local, bad], {
      encoding: 'utf8', env: { ...process.env, GIT_DIR: gitDir },
    }).trim().split('\n');
    assert.deepEqual(out, ['ok', 'refused']);
  });
});

describe('INV-8 an unsafe blob name is refused', () => {
  const fake = fakeContainer([['../Jan 03 2027 READ.rtf', {}], ['Jan 04 2027 READ.rtf', {}]]);
  let baseUrl, out;
  before(async () => { baseUrl = await fake.start(); out = tmpdir('unsafe'); });
  after(async () => { await fake.stop(); fs.rmSync(out, { recursive: true, force: true }); });
  it('writes nothing outside the target and does not request it', async () => {
    const r = await fetchGuide({ baseUrl, out, minIntervalMs: 0, families: new Set(['dated', 'mmdd', 'named', 'legacy', 'other']) });
    const bad = r.results.find(x => x.name.startsWith('..'));
    assert.equal(bad.status, 'refused');
    assert.deepEqual(fake.blobRequests().map(e => e.name), ['Jan 04 2027 READ.rtf']);
    assert.deepEqual(filesUnder(out), ['2027/Jan 04 2027 READ.rtf', '2027/Jan 04 2027 READ.rtf.headers']);
  });
});

describe('INV-9 --list-only prints counts, never contents', () => {
  const fake = fakeContainer(BLOBS);
  let baseUrl;
  before(async () => { baseUrl = await fake.start(); });
  after(async () => { await fake.stop(); });
  it('counts per family / type / year, no blob request, no file text', async () => {
    const { stdout, code } = await new Promise((resolve) => {
      execFile(process.execPath, [SCRIPT, '--list-only', '--base-url', baseUrl, '--rate', '2'],
        { cwd: ROOT }, (err, so) => resolve({ stdout: so, code: err ? err.code : 0 }));
    });
    assert.equal(code, 0);
    assert.match(stdout, /listed 10 blobs in 4 page\(s\); selected 7/);
    assert.match(stdout, /dated\tREAD\t2026\t1/);
    assert.match(stdout, /mmdd\tREAD\t2025\t1/);
    assert.match(stdout, /legacy\tREAD\t2018\t1/);
    assert.ok(!stdout.includes(SENTINEL), 'no file contents in the output');
    assert.ok(!stdout.includes('Dec 13 2026 READ'), 'no names without --names');
    assert.equal(fake.blobRequests().length, 0);
  });
  it('--rate above 2 is refused', async () => {
    const code = await new Promise((resolve) => {
      execFile(process.execPath, [SCRIPT, '--list-only', '--base-url', baseUrl, '--rate', '5'],
        { cwd: ROOT }, (err) => resolve(err ? err.code : 0));
    });
    assert.equal(code, 2);
  });
});
