'use strict';

/**
 * Feature contract: the General Menaion fallback sings its Theotokion once,
 * under "Glory… now and ever…", and gives a woman martyr the feminine set.
 * (GL-137)
 *
 * ── WHY THIS EXISTS ───────────────────────────────────────────────────────────
 *
 * When a saint has no stichera of her own, Vespers falls back to the St.
 * Sergius General Menaion by saint type (server-lib/sources/general-menaion.js).
 * Two defects in that path were audible on every fallback date:
 *
 *   1. A Theotokion sung as the Glory. Where the book prints ONE hymn under
 *      "Glory…, Both now…:", the scraper stored it twice, as order 90 (Glory)
 *      and 91 (Theotokion), and the fallback sang the 90 as a doxastikon. So
 *      the Lord I Call Glory was "Woe unto me the sinful one!… O all-immaculate
 *      one, entreat thy Son" (martyr), and a second Theotokion followed at the
 *      Now. 21 of 26 saint types store their Lord I Call that way.
 *   2. Masculine texts for a woman. The type came from the title alone, so
 *      "Martyr Agrippina of Rome" took the `martyr` set: "Agrippina, who bravely
 *      finished his course… he hath passed" (06-22 eve).
 *
 * ── WHAT IS ASSERTED, BY POSITION ─────────────────────────────────────────────
 *
 * One real fallback eve per shape the 2026–2028 year render showed, base and
 * Tyler. INV-0 proves each still IS a fallback date, so nothing passes vacuously.
 *
 *   2027-07-07  weekday, martyr (Procopius): Lord I Call ends on ONE combined
 *               "Glory… now and ever…" label and ONE hymn, the book's Theotokion.
 *   2027-06-22  weekday, woman martyr (Agrippina): the feminine set at v3–v1 and
 *               the Aposticha Glory; no masculine pronoun in any fallback hymn.
 *   2027-05-27  Great Vespers with a Dogmatikon (Niketas): the Dogmatikon alone
 *               under "Glory… now and ever…"; no fallback hymn at Glory.
 *   2027-07-12  Aposticha set printed as one Glory-and-Now hymn (Synaxis of
 *               Gabriel): that hymn once, under "Glory… now and ever…", and no
 *               Theotokion after it. It is the Archangels' hymn, so dropping it
 *               would be wrong too.
 *
 * INV-5 checks the woman detector on stored data: it must not fire on a man
 * whose texts say "she" of a city, nor on a couple led by a man.
 *
 * Falsified 2026-12-21 (see the GL-137 handoff): with the combined-hymn mapping
 * reverted INV-1, INV-3 and INV-4 fail; with the feminine type swap removed INV-2
 * fails.
 *
 * Run: node --test test/contracts/general-menaion-glory-and-gender.test.js
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3237);  // unique across the suite — enforced by test/contracts/port-ledger.test.js
const { isWomanByOwnTexts, getGeneralMenaionTexts, extractShortName } = require(path.join(ROOT, 'server-lib', 'sources', 'general-menaion'));
const { srcOf } = require(path.join(ROOT, 'server-lib', 'sources', 'src-address'));

let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, body: data, json });
      });
    }).on('error', reject);
  });
}

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/healthz'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

// The previous run's server can still be shutting down on this port. Answering
// /healthz is not enough: it would be serving the OLD code, which is exactly
// what a falsification run must not measure. Retry until OUR server listens.
before(async () => {
  for (let attempt = 0; attempt < 30; attempt++) {
    let inUse = false;
    serverProcess = spawn('node', ['server.js'], {
      cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe',
    });
    serverProcess.stderr.on('data', (d) => {
      const msg = d.toString();
      if (msg.includes('EADDRINUSE')) inUse = true;
      else if (msg.includes('Error')) console.error('[server stderr]', msg);
    });
    const exited = new Promise(r => serverProcess.once('exit', () => r('exited')));
    const listening = new Promise(r => serverProcess.stdout.on('data', (d) => {
      if (String(d).includes(`:${PORT}`)) r('listening');
    }));
    let timer;
    const timeout = new Promise(r => { timer = setTimeout(() => r('timeout'), 20000); });
    const outcome = await Promise.race([exited, listening, timeout]);
    clearTimeout(timer);
    if (outcome === 'listening') { await waitForServer(); return; }
    if (!inUse) throw new Error(`server did not start (${outcome})`);
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error(`port ${PORT} stayed in use`);
});
after(() => { if (serverProcess) serverProcess.kill(); });

const TRANSLATIONS = [null, 'st-john-damascus-tyler'];
const LIC = 'Lord, I Have Cried';
const APOST = 'Aposticha';
const MASCULINE = /\b(?:he|his|him|himself)\b/;
const isGm = (b) => b?.src?.table === 'general_menaion';
const isGloryNowLabel = (b) => b?.type === 'doxology' && /now and ever/i.test(b.text || '') && /^Glory/i.test(b.text || '');
const isBareGloryLabel = (b) => b?.type === 'doxology' && /^Glory/i.test(b.text || '') && !/now and ever/i.test(b.text || '');
const isNowLabel = (b) => b?.type === 'doxology' && /^Now and ever/i.test(b.text || '');

const cache = new Map();
async function vespers(date, tr) {
  const key = `${date}|${tr}`;
  if (!cache.has(key)) {
    const r = await get(`/api/service?service=vespers&date=${date}&format=json${tr ? `&translation=${tr}` : ''}`);
    assert.equal(r.status, 200, `${key}: HTTP ${r.status}`);
    cache.set(key, r.json.blocks);
  }
  return cache.get(key);
}
const section = (blocks, name) => blocks.filter(b => b.section === name);
/** The section's closing blocks from its first Glory/Now label on. */
function tail(blocks) {
  const i = blocks.findIndex(b => b.type === 'doxology' && /^(Glory|Now and ever)/i.test(b.text || ''));
  return i < 0 ? [] : blocks.slice(i).filter(b => b.type === 'doxology' || b.type === 'hymn');
}
const at = (tr) => tr || 'base';

const CASES = {
  weekdayMartyr: '2027-07-07',
  womanMartyr:   '2027-06-22',
  dogmatikon:    '2027-05-27',
  apostCombined: '2027-07-12',
};

describe('Feature contract: General Menaion fallback Glory/Now and gender (GL-137)', () => {
  it('INV-0: every case date still renders the General Menaion fallback', async () => {
    for (const [name, date] of Object.entries(CASES)) {
      for (const tr of TRANSLATIONS) {
        const blocks = await vespers(date, tr);
        assert.ok(blocks.some(isGm), `${name} ${date} ${at(tr)}: no General Menaion block, so this case proves nothing`);
      }
    }
  });

  it('INV-1: weekday — Lord I Call ends on ONE "Glory… now and ever…" and ONE hymn, the book\'s Theotokion', async () => {
    for (const tr of TRANSLATIONS) {
      const t = tail(section(await vespers(CASES.weekdayMartyr, tr), LIC));
      const where = `${CASES.weekdayMartyr} ${at(tr)}`;
      assert.equal(t.length, 2, `${where}: Lord I Call tail is ${t.map(b => b.id).join(', ')}`);
      assert.ok(isGloryNowLabel(t[0]), `${where}: expected a combined Glory… now and ever… label, got "${t[0]?.text}"`);
      assert.match(t[1].text, /^Woe unto me the sinful one/, `${where}: the combined slot should sing the set's own Theotokion`);
    }
  });

  it('INV-2: a woman martyr gets the feminine set, with no masculine pronoun for her', async () => {
    for (const year of [2026, 2027, 2028]) {
      for (const tr of TRANSLATIONS) {
        const date = `${year}-06-22`;
        const blocks = await vespers(date, tr);
        const gm = blocks.filter(isGm);
        assert.ok(gm.length >= 4, `${date} ${at(tr)}: only ${gm.length} fallback hymns`);
        for (const b of gm) {
          assert.equal(b.src.saintType, 'maidenMartyr', `${date} ${at(tr)} ${b.id}: drawn from "${b.src.saintType}"`);
          assert.doesNotMatch(b.text, MASCULINE, `${date} ${at(tr)} ${b.id}: masculine pronoun for Agrippina`);
        }
        // By position: v3–v1 are hers, and the Aposticha Glory is hers.
        const lic = section(blocks, LIC);
        for (const v of ['lic-hymn-v3', 'lic-hymn-v2', 'lic-hymn-v1']) {
          assert.ok(isGm(lic.find(b => b.id === v)), `${date} ${at(tr)}: ${v} is not the fallback set`);
        }
        const at_ = tail(section(blocks, APOST));
        assert.ok(isBareGloryLabel(at_[0]), `${date} ${at(tr)}: Aposticha tail opens "${at_[0]?.text}"`);
        assert.match(at_[1]?.text || '', /^From thy youth thou hast loved Christ/, `${date} ${at(tr)}: Aposticha Glory`);
      }
    }
  });

  it('INV-3: Great Vespers — the Dogmatikon alone under "Glory… now and ever…", no fallback hymn at Glory', async () => {
    for (const tr of TRANSLATIONS) {
      const t = tail(section(await vespers(CASES.dogmatikon, tr), LIC));
      const where = `${CASES.dogmatikon} ${at(tr)}`;
      assert.equal(t.length, 2, `${where}: Lord I Call tail is ${t.map(b => `${b.id}[${b.src?.table || b.src?.file || ''}]`).join(', ')}`);
      assert.ok(isGloryNowLabel(t[0]), `${where}: expected a combined label, got "${t[0]?.text}"`);
      assert.ok(!isGm(t[1]), `${where}: a General Menaion hymn sits in the Glory/Now slot`);
      assert.match(t[1].label || '', /Dogmatikon/, `${where}: the combined slot should be the Dogmatikon`);
    }
  });

  it('INV-4: an Aposticha set printed as one Glory-and-Now hymn sings it once, with no Theotokion after', async () => {
    for (const tr of TRANSLATIONS) {
      const t = tail(section(await vespers(CASES.apostCombined, tr), APOST));
      const where = `${CASES.apostCombined} ${at(tr)}`;
      assert.equal(t.length, 2, `${where}: Aposticha tail is ${t.map(b => b.id).join(', ')}`);
      assert.ok(isGloryNowLabel(t[0]), `${where}: expected a combined label, got "${t[0]?.text}"`);
      assert.ok(isGm(t[1]), `${where}: the Archangels' hymn is gone from the slot`);
      assert.match(t[1].text, /^As the defenders and commanders of the Angels/, `${where}: wrong hymn`);
      assert.ok(!t.some(isNowLabel), `${where}: a separate Now follows`);
    }
  });

  it('INV-5: the woman detector reads the saint\'s own texts, not stray pronouns', () => {
    const db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
    const textsOf = (id) => db.prepare(
      "SELECT text FROM troparia WHERE commemoration_id = ? AND pronoun = 'tt' AND type IN ('troparion','kontakion')")
      .all(id).map(r => r.text);
    const titleOf = (id) => db.prepare('SELECT title FROM commemorations WHERE id = ?').get(id)?.title;
    const cases = [
      [1262, /Agrippina/, true],                 // "Thy lamb Agrippina…", "virgin-martyr Agrippina"
      [1504, /Melitina/, true],                  // "through her sufferings"
      [1372, /Procopius/, false],                // a man: masculine common troparion
      [2141, /Andrew of Crete/, false],          // "the Queen of cities… she rejoices": a city, not the saint
      [885, /Timothy the Reader and his wife/, false],  // a couple led by a man; "bride of Christ" is Maura
    ];
    for (const [id, title, want] of cases) {
      assert.match(titleOf(id) || '', title, `commemoration ${id} is no longer ${title}`);
      assert.equal(isWomanByOwnTexts(textsOf(id)), want, `${titleOf(id)}: isWomanByOwnTexts should be ${want}`);
    }
    assert.equal(isWomanByOwnTexts([]), false, 'no texts is no evidence');
    db.close();
  });

  // ── The fallback's output over EVERY stored saint type ─────────────────────
  // The dates above reach 9 of the 26 types. These hold for all of them, from
  // the stored rows, so a type no date reaches yet cannot regress silently.

  it('INV-6: a combined Glory-and-Now hymn is sung once; a real Glory stays the Glory', () => {
    const db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
    const types = db.prepare('SELECT DISTINCT saint_type FROM general_menaion').all().map(r => r.saint_type);
    const stored = (t, sec, ord) => db.prepare(
      'SELECT text FROM general_menaion WHERE saint_type = ? AND section = ? AND "order" = ?').get(t, sec, ord)?.text;
    // Stored "(name)" against the function's substitution of the same title.
    const plain = (s) => String(s || '')
      .replace(/\(name(?:\s+of\s+the\s+event\/Icon)?\)/gi, extractShortName('Saint Test'));
    let combinedSeen = 0, separateSeen = 0;
    for (const t of types) {
      const rows = getGeneralMenaionTexts(t, 'Saint Test');
      assert.ok(rows?.length, `${t}: no rows`);
      // Only an Aposticha Glory may claim the Now: a numbered sticheron or the
      // Lord I Call Now carrying the flag would be a latent mis-key.
      for (const r of rows.filter(x => x.claimsNow)) {
        assert.ok(r.section === 'aposticha' && r.order === 0, `${t}: claimsNow on ${r.section} order ${r.order}`);
      }
      for (const sec of ['lordICall', 'aposticha']) {
        const g = stored(t, sec, 90), n = stored(t, sec, 91);
        if (g == null) continue;
        const glory = rows.find(r => r.section === sec && r.order === 0);
        const now = rows.filter(r => r.section === sec && r.order === -1);
        const where = `${t} ${sec}`;
        if (n != null && g === n) {
          combinedSeen++;
          if (sec === 'lordICall') {
            assert.equal(glory, undefined, `${where}: the combined hymn is sung as a Glory`);
            assert.equal(now.length, 1, `${where}: expected the combined hymn as the Now`);
            assert.equal(plain(now[0].text), plain(n), `${where}: wrong Now`);
          } else {
            assert.equal(plain(glory?.text), plain(g), `${where}: the combined hymn is missing`);
            assert.equal(glory.claimsNow, true, `${where}: the combined hymn does not claim the Now`);
            assert.equal(now.length, 0, `${where}: a Now row as well`);
          }
        } else {
          separateSeen++;
          assert.equal(plain(glory?.text), plain(g), `${where}: its own Glory is not the Glory`);
          assert.notEqual(glory.claimsNow, true, `${where}: a real Glory claims the Now`);
          // A distinct 91 is never sung: the Now comes from the Octoechos.
          // (holyFathers' stored 91 is a rubric fragment, "After the Entrance…".)
          assert.equal(now.length, 0, `${where}: its stored Theotokion leaked in as a Now`);
        }
      }
    }
    assert.ok(combinedSeen >= 20 && separateSeen >= 20,
      `vacuous: ${combinedSeen} combined / ${separateSeen} separate sections`);
    db.close();
  });

  it('INV-7: only a type with a feminine set changes, and only for a woman', () => {
    const typesOf = (rows) => [...new Set((rows || []).map(r => srcOf(r)?.saintType))];
    // A woman martyr, by id: the feminine set.
    assert.deepEqual(typesOf(getGeneralMenaionTexts('martyr', 'Martyr Agrippina of Rome', 1262)), ['maidenMartyr']);
    // No id, no evidence: the classified type.
    assert.deepEqual(typesOf(getGeneralMenaionTexts('martyr', 'Martyr Agrippina of Rome')), ['martyr']);
    // A woman whose type has no feminine set keeps it rather than losing the
    // fallback (Saint Crispina, classified `hierarch`, texts "Thy lamb…").
    assert.deepEqual(typesOf(getGeneralMenaionTexts('hierarch', 'Saint Crispina', 2482)), ['hierarch']);
  });
});
