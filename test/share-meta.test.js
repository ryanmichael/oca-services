'use strict';

// Link-preview tags (server-lib/_shared/share-meta.js). Crawlers read <head>
// once without running JS, so these strings ARE the preview people see.

const test   = require('node:test');
const assert = require('node:assert');
const { homeShareInfo, injectShareMeta, serviceName, longDate } = require('../server-lib/_shared/share-meta');

const req = (url, headers = {}) => ({ url, headers: { host: 'gladsomelight.org', ...headers } });
const q   = s => new URLSearchParams(s);

test('a dated service link previews with the service and the weekday date', () => {
  const info = homeShareInfo(q('date=2026-11-28&svc=vigil'));
  assert.strictEqual(info.title, 'All-Night Vigil · Saturday, November 28, 2026');
  assert.strictEqual(info.pathAndQuery, '/?date=2026-11-28&svc=vigil');
});

test('invalid dates and hostile svc values fall back to the generic preview', () => {
  assert.strictEqual(longDate('2026-02-30'), null);
  assert.strictEqual(serviceName('"><script>'), null);
  assert.strictEqual(homeShareInfo(q('date=2026-02-30&svc=x')).title, 'Gladsome Light');
  const dateOnly = homeShareInfo(q('date=2026-11-29&svc="><b>'));
  assert.strictEqual(dateOnly.title, 'Services for Sunday, November 29, 2026');
});

test('unknown camelCase service keys get a readable name', () => {
  assert.strictEqual(serviceName('someNewService'), 'Some New Service');
});

test('tags land inside <head>, title is replaced, attribute values are quote-escaped', () => {
  const html = '<html><head><title>Old</title></head><body></body></html>';
  const out  = injectShareMeta(html, req('/booklet?x=1'), { title: 'A "quoted" title', pathAndQuery: '/booklet?a="b"&c=1' });
  const head = out.slice(0, out.indexOf('</head>'));
  assert.match(head, /<title>A &quot;quoted&quot; title<\/title>/);
  assert.match(head, /property="og:title" content="A &quot;quoted&quot; title"/);
  assert.match(head, /property="og:url" content="https:\/\/gladsomelight\.org\/booklet\?a=&quot;b&quot;&amp;c=1"/);
  assert.match(head, /property="og:image" content="https:\/\/gladsomelight\.org\/og-image\.png"/);
  assert.ok(!/<title>Old/.test(out));
});

test('origin follows the request: http on localhost, forwarded proto/host behind the proxy', () => {
  const local = injectShareMeta('<head></head>', { url: '/', headers: { host: 'localhost:3000' } });
  assert.match(local, /content="http:\/\/localhost:3000\/og-image\.png"/);
  const proxied = injectShareMeta('<head></head>', req('/', { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'staging.example.org' }));
  assert.match(proxied, /content="https:\/\/staging\.example\.org\/og-image\.png"/);
  const bad = injectShareMeta('<head></head>', { url: '/', headers: { host: 'evil"host' } });
  assert.match(bad, /content="https:\/\/gladsomelight\.org\/og-image\.png"/);
});
