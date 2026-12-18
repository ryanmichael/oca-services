'use strict';

/**
 * Feature contract: Divine Liturgy blocks name the book they came from.
 *
 * Until 2026-12-13 no Liturgy ServiceBlock carried `source` except the
 * Beatitude troparia, and none carried `provenance`. The provenance ratchet
 * (scripts/provenance-sweep.js, "vespers+liturgy") therefore scored every
 * Liturgy date "no-content" — 0 named / 330 no-content — and "provenance OK"
 * in CI and pre-push meant Vespers only.
 *
 * The tags are set where the text is CHOSEN (server-lib/sources/
 * liturgy-from-orthocal.js, routes/api-liturgy.js) and copied onto blocks by
 * the Liturgy parts (assemblers/_shared/provenance.js). These invariants check
 * them against evidence the tags were not derived from — octoechos.json, the
 * Menaion DB row and its `pascha_offset`, the hand-authored calendar file — and
 * at fixed POSITIONS (the first troparion of a Sunday, the Epistle text), not
 * by matching rubric wording.
 *
 * A variable slot whose spec names no book is tagged 'unknown', never a guess
 * and never left blank, so it is counted by the ratchet instead of hiding.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3193);  // unique across the suite — enforced by test/contracts/port-ledger.test.js
let serverProcess;

const OCTOECHOS  = require(path.join(ROOT, 'variable-sources', 'octoechos.json'));
const LIT_FIXED  = require(path.join(ROOT, 'fixed-texts', 'liturgy-fixed.json'));
const CAL_0315   = require(path.join(ROOT, 'variable-sources', 'calendar', '2026-03-15.json'));
const { getMenaionRanked } = require(path.join(ROOT, 'server-lib', 'sources', 'menaion'));

const BOOKS = new Set(['octoechos', 'menaion', 'triodion', 'pentecostarion', 'feast', 'general-menaion']);
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const textOf = (x) => (x && typeof x === 'object' ? x.text : x);

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}

async function liturgy(date, translation) {
  const r = await get(`/api/liturgy?date=${date}${translation ? `&translation=${translation}` : ''}`);
  assert.equal(r.status, 200, `liturgy ${date} returned ${r.status}`);
  return r.json;
}
const hymnsIn = (j, section) => j.blocks.filter(b => b.section === section && b.type === 'hymn');
const byId = (j, id) => j.blocks.find(b => b.id === id);

/** Every troparion/kontakion text the Menaion DB holds for a day, with its row. */
function menaionRows(date) {
  const [, mm, dd] = date.split('-').map(Number);
  const wd = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
    new Date(`${date}T12:00:00Z`).getUTCDay()];
  const ranked = getMenaionRanked(mm, dd, { date, weekday: wd });
  const out = new Map();
  for (const c of ranked?.all || []) {
    for (const t of c.troparia || []) out.set(norm(t.text), { comm: c, type: t.type });
  }
  return out;
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe',
  });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try { await get('/healthz'); return; } catch (_) { await new Promise((r) => setTimeout(r, 300)); }
  }
  throw new Error('server did not start');
});
after(() => { if (serverProcess) serverProcess.kill(); });

describe('Feature contract: Liturgy block provenance', () => {
  it('INV-1: a Sunday\'s first troparion and kontakion are the Octoechos\'; the saints\' are the Menaion\'s', async () => {
    // St Nicholas on a Sunday: an ordinary Sunday shape. (Was 2026-12-13, the
    // Forefathers + St Herman, until 2026-12-17: the Forefathers sing no
    // Resurrection kontakion — orders 2022-1211 … 2026-1213.)
    const date = '2026-12-06';
    const j = await liturgy(date);
    const node = OCTOECHOS[`tone${j.tone}`]?.saturday?.vespers;
    assert.ok(node, `octoechos.json has no tone${j.tone} Saturday Vespers node`);

    const trop = hymnsIn(j, 'Troparia');
    const kont = hymnsIn(j, 'Kontakia');
    assert.ok(trop.length >= 2 && kont.length >= 2, `expected a full Sunday set, got ${trop.length}/${kont.length}`);

    // Position 0 holds the Resurrection hymn — proven from the file, not the rubric.
    assert.equal(norm(trop[0].text), norm(textOf(node.troparion)), 'troparion 0 is not the Octoechos Resurrection troparion');
    assert.equal(trop[0].source, 'octoechos', 'the Resurrection troparion must be tagged octoechos');
    assert.equal(norm(kont[0].text), norm(textOf(node.kontakion)), 'kontakion 0 is not the Octoechos Resurrection kontakion');
    assert.equal(kont[0].source, 'octoechos', 'the Resurrection kontakion must be tagged octoechos');

    // Every other troparion/kontakion here is a DB row of this day (fixed
    // calendar: no pascha_offset), so its book is the Menaion.
    const rows = menaionRows(date);
    for (const b of [...trop.slice(1), ...kont.slice(1)]) {
      if (norm(b.text) === norm(LIT_FIXED['kontakion-theotokion']?.text)) continue;   // fixed, below
      const row = rows.get(norm(b.text));
      assert.ok(row, `${b.id} is not a Menaion row of ${date}: ${b.text.slice(0, 60)}`);
      assert.equal(row.comm.paschaOffset, null, `${b.id}'s row unexpectedly has a pascha_offset`);
      assert.equal(b.source, 'menaion', `${b.id} must be tagged menaion, got ${b.source}`);
    }
  });

  it('INV-2: the Epistle and Gospel are orthocal\'s; the deacon\'s and priest\'s lines around them are fixed', async () => {
    const j = await liturgy('2026-12-13');
    for (const id of ['ep-reader', 'ep-ref', 'ep-text', 'gos-rubric', 'gos-ref', 'gos-text']) {
      const b = byId(j, id);
      assert.ok(b, `no ${id} block`);
      assert.equal(b.source, 'orthocal', `${id} must be tagged orthocal, got ${b.source}`);
    }
    for (const id of ['ep-wisdom', 'ep-attend', 'gos-deacon', 'gos-end']) {
      assert.equal(byId(j, id).source, undefined, `${id} is fixed text and must carry no book`);
    }
  });

  it('INV-3: a moveable-cycle row stored in the Menaion table is tagged by its pascha_offset', async () => {
    // 2026-03-01, the Sunday of Orthodoxy: its row sits on 03-01 with
    // pascha_offset -42. The Triodion's, not the Menaion's.
    const date = '2026-03-01';
    const j = await liturgy(date);
    const rows = menaionRows(date);
    const moveable = [...hymnsIn(j, 'Troparia'), ...hymnsIn(j, 'Kontakia')]
      .map(b => ({ b, row: rows.get(norm(b.text)) }))
      .filter(x => x.row && x.row.comm.paschaOffset != null);
    assert.ok(moveable.length >= 2, `expected the Sunday's own troparion and kontakion, got ${moveable.length}`);
    for (const { b, row } of moveable) {
      const want = row.comm.paschaOffset < 0 ? 'triodion' : 'pentecostarion';
      assert.equal(b.source, want, `${b.id} (pascha_offset ${row.comm.paschaOffset}) must be ${want}, got ${b.source}`);
    }
  });

  it('INV-4: a Pentecostarion Sunday\'s Beatitudes name their book (they read "" before)', async () => {
    const j = await liturgy('2026-04-26');
    const beat = hymnsIn(j, 'Third Antiphon');
    assert.ok(beat.length >= 6, `expected Beatitude troparia, got ${beat.length}`);
    for (const b of beat) {
      assert.equal(b.source, 'pentecostarion', `${b.id} must be tagged pentecostarion, got ${JSON.stringify(b.source)}`);
      assert.ok(b._source, `${b.id} lost its translation tag`);
    }
    for (const b of hymnsIn(j, 'Troparia')) assert.equal(b.source, 'pentecostarion', `${b.id}`);
  });

  it('INV-5: a Great Feast\'s own hymns and antiphons are the feast\'s', async () => {
    const j = await liturgy('2026-08-06');   // Transfiguration
    for (const b of [...hymnsIn(j, 'Troparia'), ...hymnsIn(j, 'Kontakia')]) {
      assert.equal(b.source, 'feast', `${b.id} must be tagged feast, got ${b.source}`);
    }
    const verses = j.blocks.filter(b => b.section === 'First Antiphon' && b.type === 'verse');
    assert.ok(verses.length && verses.every(b => b.source === 'feast'), 'festal antiphon verses must be tagged feast');
  });

  it('INV-6: every troparion, kontakion and Beatitude troparion names a book, or is fixed text', async () => {
    const theotokion = norm(LIT_FIXED['kontakion-theotokion']?.text);
    for (const date of ['2026-12-13', '2026-12-04', '2026-03-01', '2026-04-26', '2026-08-06', '2026-08-16', '2027-03-21']) {
      const j = await liturgy(date);
      for (const s of ['Troparia', 'Kontakia', 'Third Antiphon']) {
        for (const b of hymnsIn(j, s)) {
          if (b.source === undefined && norm(b.text) === theotokion) continue;
          assert.ok(BOOKS.has(b.source), `${date} ${b.id} (${s}) has no book: ${JSON.stringify(b.source)}`);
        }
      }
      assert.ok(j.blocks.every(b => b.provenance), `${date}: a block has no provenance`);
    }
  });

  it('INV-7: a parish\'s own texts say so — dated seasonal layer, patron of the temple', async () => {
    const j = await liturgy('2026-12-13', 'st-john-damascus-tyler');
    const eh = byId(j, 'entrance-hymn');
    assert.ok(eh.seasonalLayer, 'precondition: the Tyler seasonal layer supplies the Sunday entrance hymn');
    assert.equal(eh.source, 'parish');
    const patron = j.blocks.filter(b => b.section === 'Troparia' && b.sourceRef === 'temple-patron');
    assert.equal(patron.length, 1, 'exactly one troparion is the patron of the temple\'s');
    assert.equal(patron[0].source, 'menaion');
  });

  it('INV-9: attribution detail rides in sourceRef, never in _source (audit --print lists every _source as a translation gap)', async () => {
    // `_source` is the translation-gap channel: audit/index.js --print lists
    // every block whose _source is not `oca-*` as a provenance gap. A file
    // name, parish variant or patron marker there would bury the real gaps
    // (HTM-Boston, stSergius-pentecostarion…) under thousands of false ones.
    const ATTRIBUTION = /\.json|^temple-patron$|^seasonal-layer:|^parish-variant:/;
    let refs = 0;
    for (const [date, tr] of [['2026-12-13', 'st-john-damascus-tyler'], ['2026-03-01', ''], ['2026-04-12', ''],
                              ['2026-08-06', ''], ['2026-12-04', 'st-john-damascus-tyler'], ['2026-02-22', '']]) {
      const j = await liturgy(date, tr);
      for (const b of j.blocks) {
        if (b._source) assert.ok(!ATTRIBUTION.test(b._source), `${date}${tr ? ' ' + tr : ''} ${b.id}: attribution "${b._source}" is in _source`);
        if (b.sourceRef) refs++;
      }
    }
    assert.ok(refs > 0, 'precondition: some block carries a sourceRef, or the check above proves nothing');
  });

  it('INV-8: a variable slot whose spec names no book is tagged unknown — not guessed, not blank', async () => {
    // 2026-03-15's Liturgy is hand-authored in its calendar file, whose
    // troparia and readings carry no `source`.
    const spec = CAL_0315.liturgy;
    assert.ok(spec.troparia.every(t => !t.source), 'precondition: the hand-authored troparia are untagged');
    const j = await liturgy('2026-03-15');
    const trop = hymnsIn(j, 'Troparia');
    assert.equal(trop.length, spec.troparia.length);
    for (const b of trop) assert.equal(b.source, 'unknown', `${b.id} must be 'unknown', got ${JSON.stringify(b.source)}`);
    assert.equal(byId(j, 'ep-text').source, 'unknown', 'a hand-entered Epistle is not orthocal\'s');
  });

  // ── Translation, not book (GL-009, 2026-12-18) ─────────────────────────────
  // Until the troparia table was indexed, every Menaion troparion and kontakion
  // resolved 'unknown' and api-liturgy.js DEFAULTED its label to 'OCA' — 1,264
  // sung blocks a year, the patron's Menologion 2.0 troparion at every Tyler
  // Liturgy among them. These check the label against the DB row's own
  // `source` column and the block's own `_source`, neither of which the label
  // was derived from.
  const tp = require(path.join(ROOT, 'server-lib', 'sources', 'translation-provenance'));
  const { splitPodoben } = require(path.join(ROOT, 'server-lib', 'sources', 'menaion'));
  let tropariaSource = null;
  function tropariaRowSource(text) {
    if (!tropariaSource) {
      const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
      const db = openDb();
      tropariaSource = new Map();
      for (const r of db.prepare('SELECT text, source FROM troparia').all()) {
        // As rendered: getMenaionDay() strips a leading melody cue.
        const shown = norm(splitPodoben({ text: r.text }).text);
        tropariaSource.set(shown, { source: r.source, cueStripped: shown !== norm(r.text) });
        if (!tropariaSource.has(norm(r.text))) tropariaSource.set(norm(r.text), { source: r.source, cueStripped: false });
      }
      db.close();
    }
    return tropariaSource.get(norm(text));
  }

  it('INV-10: a Menaion troparion or kontakion reports the translation its DB row records, not a default', async () => {
    // 2026-12-06 St Nicholas (Sunday); 2026-01-17 St Anthony, whose kontakion
    // row opens `(Podoben: "Thou didst seek the heights...")`, a cue the
    // renderer strips — the stored text alone does not match the page.
    let checked = 0, podoben = 0;
    for (const [date, tr] of [['2026-12-06', ''], ['2026-01-17', 'st-john-damascus-tyler'], ['2026-07-22', '']]) {
      const j = await liturgy(date, tr);
      for (const b of [...hymnsIn(j, 'Troparia'), ...hymnsIn(j, 'Kontakia')]) {
        if (b.source !== 'menaion') continue;
        const row = tropariaRowSource(b.text);
        if (!row) continue;
        const src = row.source;                       // not a troparia row (a feast file, a variant)
        const fam = tp.familyOf(src);
        assert.notEqual(fam, 'unknown', `${date} ${b.id}: DB source "${src}" maps to no family`);
        assert.equal(tp.familyOfText(b.text), fam,
          `${date} ${b.id}: the index does not resolve this ${src} row — "${b.text.slice(0, 50)}"`);
        assert.equal(b.provenance, tp.LABEL[fam], `${date} ${b.id}: provenance "${b.provenance}", DB row says ${src}`);
        checked++;
        if (row.cueStripped) podoben++;
      }
    }
    assert.ok(checked >= 6, `only ${checked} Menaion rows examined — the sample went vacuous`);
    assert.ok(podoben >= 1, 'precondition: no rendered row had a stripped melody cue, so the strip is untested');
  });

  it('INV-11: the patron of the temple at Tyler reports Menologion 2.0; tagged Beatitudes report their own tag', async () => {
    // Position, not label: the one Troparia block whose sourceRef is the
    // temple patron (INV-7), on an ordinary Tyler Sunday.
    const j = await liturgy('2026-12-13', 'st-john-damascus-tyler');
    const patron = j.blocks.filter(b => b.section === 'Troparia' && b.sourceRef === 'temple-patron');
    assert.equal(patron.length, 1, 'precondition: exactly one temple-patron troparion');
    assert.equal(tropariaRowSource(patron[0].text)?.source, 'menologion-2.0', 'precondition: the DB row is the Menologion 2.0 one (cc29e19)');
    assert.equal(patron[0].provenance, 'Menologion 2.0');

    // Thomas Sunday's Beatitudes carry `_source: stSergius-pentecostarion` in
    // pentecostarion-sunday-overrides.json, whose FILE says OCA. The node's tag
    // wins; they read 'OCA' before GL-009.
    const k = await liturgy('2026-04-19');
    const beat = hymnsIn(k, 'Third Antiphon').filter(b => b.source === 'pentecostarion' && b._source);
    assert.ok(beat.length >= 6, `expected tagged Pentecostarion Beatitudes, got ${beat.length}`);
    for (const b of beat) {
      const fam = tp.familyOfProse(b._source);
      assert.notEqual(fam, 'unknown', `precondition: ${b.id}'s tag "${b._source}" maps to a family`);
      assert.equal(b.provenance, tp.LABEL[fam], `${b.id}: provenance "${b.provenance}", own tag "${b._source}"`);
    }
  });
});
