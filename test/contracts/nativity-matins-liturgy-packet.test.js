'use strict';

/**
 * Contract: the Nativity Matins and Festal Liturgy defects the Tyler choir
 * packet caught (docs/choir-packets/2026-12-17/review.md, "Nativity sheets —
 * reviewed 2026-12-22"), asserted by POSITION and against our own source
 * files, base and Tyler, /api/matins and the Matins half of /api/vigil.
 *
 *   INV-1 Liturgy 12-25: every "Thy Nativity, O Christ our God" block is ONE
 *         translation, the OCA "light of wisdom … the Orient" the Third
 *         Antiphon already sang; the kontakion is OCA's "eternal God … little
 *         Child" (variable-sources/great-feast-variants.json `nativity`).
 *   INV-2 Post-Gospel on a feast of the Lord with a doxasticon (Nativity,
 *         Theophany): Glory → feast sticheron, Now → feast sticheron, "Have
 *         mercy on me" → the doxasticon. Not the Sunday "Through the prayers
 *         of the Apostles". An ordinary Sunday keeps the Sunday form.
 *   INV-3 After Ode 3 the canon's OWN hymn (the Nativity Ypakoe) is sung; the
 *         hymn its source labels "after the Polyeleos" is sung there, before
 *         the Gospel — never in the Ode 3 slot.
 *   INV-4 "We praise, bless, and worship the Lord" follows the last troparion
 *         of Ode 8 and precedes its katavasia, at every Matins with a canon.
 *   INV-5 A great feast's Ode 9 opens with the megalynarion, then the irmos.
 *   INV-6 Liturgy 12-25: the priest says the Nativity entrance verse (Ps.
 *         109:3-4, OCA 2025-1225 divlit "Entrance Verse") right before the
 *         entrance hymn; the afterfeast (12-26) does not.
 *   INV-7 Liturgy 12-25: prokeimenon and Alleluia verses in OCA's wording
 *         (2025-1225 divlit), not "All the earth shall worship Thee".
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3247); // distinct: enforced by test/contracts/port-ledger.test.js
const TYLER = '&translation=st-john-damascus-tyler';
const TRANSLATIONS = ['', TYLER];

const DEC25 = require(path.join(ROOT, 'variable-sources/menaion/december-25.json')).matins;
const JAN06 = require(path.join(ROOT, 'variable-sources/menaion/january-06.json')).matins;
const JUN29 = require(path.join(ROOT, 'variable-sources/menaion/june-29.json')).matins;

// Tyler sings its own sheet's words at some of these places (12-23, 12-31): the shape is
// the same for both, the words come from each one's own resolved file.
const { loadVariableSourceJSON } = require(path.join(ROOT, 'server-lib/sources/variable-source-overlay.js'));
const OWN_FILE = new Map([[DEC25, 'menaion/december-25.json'], [JAN06, 'menaion/january-06.json']]);
const own = (src, q) => q && OWN_FILE.has(src)
  ? loadVariableSourceJSON(OWN_FILE.get(src), 'st-john-damascus-tyler').matins : src;

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const bare = (id) => id.replace(/^mt-/, '');

let serverProcess;
function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}

/** Matins blocks of a render, ids without the vigil's `mt-` prefix. */
async function matinsBlocks(service, date, q) {
  const r = await get(`/api/${service}?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/${service} ${date}${q}: ${r.status}`);
  const bs = r.json.blocks;
  const out = service === 'vigil' ? bs.filter(b => /^mt-/.test(b.id)) : bs;
  return out.map(b => ({ ...b, id: bare(b.id) }));
}
const at = (bs, id) => bs.findIndex(b => b.id === id);

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe', env: { ...process.env, PORT: String(PORT) },
  });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
});
after(() => { if (serverProcess) serverProcess.kill(); });

describe('Nativity Matins + Festal Liturgy (Tyler packet 2026-12-17)', () => {
  it('INV-1: one translation of the feast troparion and the OCA kontakion at the 12-25 Liturgy', async () => {
    for (const q of TRANSLATIONS) {
      const r = await get(`/api/liturgy?date=2026-12-25${q}`);
      assert.equal(r.status, 200);
      const trop = r.json.blocks.filter(b => /^Thy Nativity, O Christ our God/.test(norm(b.text)));
      assert.ok(trop.length >= 3, `${q || 'base'}: expected the antiphon refrains, the troparion and the dismissal troparion`);
      for (const b of trop) {
        assert.match(norm(b.text), /light of wisdom/, `${q || 'base'} ${b.id}: "light of wisdom"`);
        assert.match(norm(b.text), /the Orient from on high/, `${q || 'base'} ${b.id}: "the Orient from on high"`);
      }
      for (const id of ['trop-0', 'dt-trop']) assert.ok(trop.some(b => b.id === id), `${q || 'base'}: ${id} is the feast troparion`);
      const kont = r.json.blocks.filter(b => ['kont-0', 'dt-kont'].includes(b.id));
      // Tyler's sheet (p9, p21) has "is born", and ends on the troparion alone.
      assert.equal(kont.length, q ? 1 : 2, `${q || 'base'}: kontakion at the Little Entrance, and (base) at the dismissal`);
      for (const b of kont) {
        assert.match(norm(b.text), q ? /the Eternal God is born as a little Child!$/ : /the eternal God was born as a little Child!$/, `${q || 'base'} ${b.id}`);
      }
    }
  });

  for (const [date, service, base] of [
    ['2026-12-25', 'matins', DEC25], ['2026-12-24', 'vigil', DEC25],
    ['2027-01-06', 'matins', JAN06], ['2027-01-05', 'vigil', JAN06],
  ]) {
    it(`INV-2: ${service} ${date} post-Gospel is Glory+sticheron, Now+sticheron, Ps 50+doxasticon`, async () => {
      for (const q of TRANSLATIONS) {
        const bs = await matinsBlocks(service, date, q);
        const src = own(base, q);
        const label = `${service} ${date}${q}`;
        const g = at(bs, 'pg-glory');
        assert.ok(g >= 0, `${label}: pg-glory`);
        const seq = bs.slice(g, g + 6).map(b => b.id);
        assert.deepEqual(seq, ['pg-glory', 'pg-sticheron-glory', 'pg-now', 'pg-sticheron', 'pg-ps50-verse', 'pg-doxasticon'], label);
        assert.equal(norm(bs[g + 1].text), norm(src.postGospelSticheron.text), `${label}: Glory sticheron`);
        assert.equal(norm(bs[g + 3].text), norm(src.postGospelSticheron.text), `${label}: Now sticheron`);
        assert.equal(norm(bs[g + 5].text), norm(src.postGospelDoxasticon.text), `${label}: doxasticon`);
        assert.equal(bs[g + 5].tone, src.postGospelDoxasticon.tone, `${label}: doxasticon tone`);
        assert.equal(at(bs, 'pg-glory-verse'), -1, `${label}: no Sunday "Through the prayers of the Apostles"`);
      }
    });
  }

  it('INV-2 (narrow): an ordinary Sunday keeps the Sunday post-Gospel form', async () => {
    const bs = await matinsBlocks('matins', '2027-01-24', '');
    const seq = bs.slice(at(bs, 'pg-glory'), at(bs, 'pg-glory') + 4).map(b => b.id);
    assert.deepEqual(seq, ['pg-glory', 'pg-glory-verse', 'pg-now', 'pg-theotokion']);
    assert.equal(at(bs, 'pg-doxasticon'), -1);
  });

  for (const [date, base] of [['2026-12-25', DEC25], ['2026-06-29', JUN29]]) {
    it(`INV-3: ${date} sings the canon's own hymn after Ode 3; the after-Polyeleos hymn before the Gospel`, async () => {
      for (const q of TRANSLATIONS) {
        const bs = await matinsBlocks('matins', date, q);
        const src = own(base, q);
        const label = `${date}${q}`;
        const ll3 = at(bs, 'canon-ll3-amen');
        assert.ok(ll3 >= 0, `${label}: litany after Ode 3`);
        const hymns = Array.isArray(src.canon.sedalenAfterOde3) ? src.canon.sedalenAfterOde3 : [src.canon.sedalenAfterOde3];
        assert.equal(bs[ll3 + 1].id, 'canon-sed3-0', `${label}: the Ode 3 hymn follows the litany`);
        assert.equal(norm(bs[ll3 + 1].text), norm(hymns[0].text), `${label}: the canon's own Ode 3 hymn`);
        const polyText = norm(src.sessionalHymns.text);
        const polyAt = bs.findIndex(b => b.type === 'hymn' && norm(b.text) === polyText);
        assert.ok(polyAt >= 0, `${label}: the after-Polyeleos hymn is still sung`);
        assert.equal(bs[polyAt].section, 'Sessional Hymn (after Polyeleios)', `${label}: in its own section`);
        const gospel = bs.findIndex(b => /^pg-glory$/.test(b.id));
        assert.ok(polyAt < gospel, `${label}: after-Polyeleos hymn precedes the Gospel`);
        assert.ok(!bs.slice(ll3).some(b => /^canon-sed3/.test(b.id) && norm(b.text) === polyText),
          `${label}: the after-Polyeleos hymn is not in the Ode 3 slot`);
      }
    });
  }

  for (const date of ['2026-12-25', '2027-01-24', '2027-01-12']) {
    it(`INV-4: ${date} "We praise, bless" between Ode 8's last troparion and its katavasia`, async () => {
      const bs = await matinsBlocks('matins', date, '');
      const wp = at(bs, 'canon-ode8-we-praise');
      assert.ok(wp >= 0, `${date}: "We praise" present`);
      assert.match(norm(bs[wp].text), /^We praise, bless, and worship the Lord/);
      const lastOde8 = bs.reduce((m, b, i) => (/^canon-ode8-(irmos|trop|ref)/.test(b.id) ? i : m), -1);
      assert.ok(lastOde8 >= 0 && wp === lastOde8 + 1, `${date}: right after Ode 8's last irmos/troparion`);
      const kat = at(bs, 'canon-ode8-katav');
      if (kat >= 0) assert.equal(kat, wp + 1, `${date}: the katavasia follows`);
      assert.equal(bs.filter(b => b.id === 'canon-ode8-we-praise').length, 1, `${date}: once`);
    });
  }

  for (const date of ['2026-12-25', '2027-01-06', '2027-02-02']) {
    it(`INV-5: ${date} Ode 9 opens with the megalynarion, then the irmos`, async () => {
      for (const q of TRANSLATIONS) {
        const bs = await matinsBlocks('matins', date, q);
        const first = bs.findIndex(b => /^canon-ode9-/.test(b.id));
        assert.equal(bs[first].id, 'canon-ode9-mega', `${date}${q}: first Ode 9 block`);
        assert.match(bs[first + 1].id, /^canon-ode9-(irmos|c1-hdr)$/, `${date}${q}: the irmos (or the first canon's heading) follows`);
        assert.equal(bs.filter(b => b.id === 'canon-ode9-mega').length, 1, `${date}${q}: once`);
      }
    });
  }

  it('INV-6: the Nativity entrance verse leads straight into the troparion, on 12-25 only', async () => {
    const VERSE = require(path.join(ROOT, 'variable-sources/great-feast-variants.json')).nativity.entranceVerse;
    assert.match(VERSE || '', /^Out of the womb before the morning star have I begotten Thee\./);
    for (const q of TRANSLATIONS) {
      const bs = (await get(`/api/liturgy?date=2026-12-25${q}`)).json.blocks;
      const v = at(bs, 'entrance-verse');
      assert.ok(v > 0, `${q || 'base'}: entrance verse present`);
      assert.equal(norm(bs[v].text), norm(VERSE));
      assert.equal(bs[v].speaker, 'priest');
      // OCA 2025-1225 divlit and the packet's p7 ("Introit → Troparion"): no "Come, let us worship".
      assert.equal(at(bs, 'entrance-hymn'), -1, `${q || 'base'}: no entrance hymn after the verse`);
      const next = bs.slice(v + 1).find(b => b.type === 'hymn');
      assert.equal(next.id, 'trop-0', `${q || 'base'}: the troparion follows`);
      const after = (await get(`/api/liturgy?date=2026-12-26${q}`)).json.blocks;
      assert.equal(after.filter(b => /morning star/.test(b.text || '') && /entrance/.test(b.id)).length, 0,
        `${q || 'base'}: no Nativity entrance verse on the afterfeast`);
    }
  });

  it('INV-7: the 12-25 prokeimenon and Alleluia verses are OCA\'s wording', async () => {
    for (const q of TRANSLATIONS) {
      const bs = (await get(`/api/liturgy?date=2026-12-25${q}`)).json.blocks;
      const t = (id) => norm(bs.find(b => b.id === id)?.text);
      assert.equal(t('prok-refrain'), 'Let all the earth worship Thee and praise Thee; let it praise Thy Name, O Most High!', q || 'base');
      assert.match(t('prok-verse'), /Make a joyful noise to God, all the earth! Sing of His Name, give glory to His praise!$/);
      assert.match(t('all-v0'), /The heavens are telling the glory of God, and the firmament proclaims His handiwork\.$/);
      assert.match(t('all-v1'), /Day to day pours forth speech, and night to night declares knowledge\.$/);
      assert.equal(bs.filter(b => /All the earth shall worship Thee/.test(b.text || '')).length, 0);
    }
  });
});
