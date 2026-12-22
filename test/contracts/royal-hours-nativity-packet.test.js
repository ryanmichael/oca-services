'use strict';

/**
 * Contract: the Royal Hours structure the Tyler choir packet caught
 * (docs/choir-packets/2026-12-17/review.md, "Nativity sheets — reviewed
 * 2026-12-22"; sheet royal-hours-2026-12-24.pdf), asserted by POSITION on
 * /api/royal-hours?date=2026-12-24, base and Tyler.
 *
 *   INV-1 Hours 3, 6 and 9 "begin as usual": "Come, let us worship" opens the
 *         Hour, before its first psalm (p7).
 *   INV-2 After the psalms the reader says "Alleluia … glory to Thee, O God"
 *         and "Glory to the Father…"; the troparion; then "now and ever…" and
 *         the Theotokion, READ (p1-2, p7-8). Not one "Glory… now and ever…"
 *         block after the troparion with the Theotokion sung.
 *   INV-3 Each Gospel has its dialogue: "That we may be accounted worthy" →
 *         "Lord, have mercy" → "Wisdom! Attend!" → "And to thy spirit" → the
 *         announcement naming the evangelist → "Glory to Thee, O Lord" → "Let
 *         us attend!" → the Gospel → "Glory to Thee, O Lord" (p5).
 *   INV-4 Ending. Base keeps the OCA Typika. Tyler (rubrics.royalHours.
 *         omitTypika) ends the Ninth Hour with the Hours' dismissal: "Meet it
 *         is", "More honorable", the priest's "Glory to Thee, O God", "Glory…
 *         now… Father, bless", the dismissal; no Typika (p27).
 *   INV-5 Great Friday's Royal Hours are not touched by any of it.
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
const PORT = offsetPort(3248); // distinct: enforced by test/contracts/port-ledger.test.js
const TYLER = '&translation=st-john-damascus-tyler';
const TRANSLATIONS = ['', TYLER];
const F = require(path.join(ROOT, 'fixed-texts/royal-hours-nativity-fixed.json'));
const HOURS = [['fi', 'First Hour', 'Matthew'], ['th', 'Third Hour', 'Luke'],
               ['si', 'Sixth Hour', 'Matthew'], ['ni', 'Ninth Hour', 'Matthew']];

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
async function blocks(date, q) {
  const r = await get(`/api/royal-hours?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/royal-hours ${date}${q}: ${r.status}`);
  return r.json.blocks;
}
const at = (bs, id) => bs.findIndex(b => b.id === id);
const who = (q) => q ? 'Tyler' : 'base';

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

describe('Royal Hours of the Nativity (Tyler packet 2026-12-17)', () => {
  it('INV-1: Hours 3, 6 and 9 open with "Come, let us worship" before the first psalm', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await blocks('2026-12-24', q);
      for (const [pfx, name] of HOURS.slice(1)) {
        const first = bs.findIndex(b => b.section === `${name} — Psalms`);
        assert.equal(bs[first]?.id, `${pfx}-comelet`, `${who(q)} ${name}: first block`);
        assert.match(bs[first].text, /^Come, let us worship/);
        assert.equal(bs[first + 1].type, 'rubric', `${who(q)} ${name}: a psalm heading follows`);
      }
      assert.equal(bs.filter(b => /-comelet$/.test(b.id)).length, 4, `${who(q)}: op-comelet + 3 Hours`);
    }
  });

  it('INV-2: reader Alleluia and Glory → troparion → reader "now and ever" → Theotokion read', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await blocks('2026-12-24', q);
      for (const [pfx, name] of HOURS) {
        const lastPsalm = bs.map(b => b.section).lastIndexOf(`${name} — Psalms`);
        const seq = bs.slice(lastPsalm + 1, lastPsalm + 6);
        assert.deepEqual(seq.map(b => b.id),
          [`${pfx}-alleluia`, `${pfx}-glory-label`, `${pfx}-trop`, `${pfx}-now-label`, `${pfx}-theot`],
          `${who(q)} ${name}`);
        assert.equal(seq[0].text, F.hourStructure.afterPsalms);
        assert.match(seq[1].text, /^Glory to the Father/);
        assert.doesNotMatch(seq[1].text, /now and ever/i, `${who(q)} ${name}: Glory alone before the troparion`);
        assert.match(seq[3].text, /^now and ever/i);
        assert.equal(seq[4].speaker, 'reader', `${who(q)} ${name}: the Theotokion is read`);
        assert.equal(seq[0].speaker, 'reader');
      }
    }
  });

  it('INV-3: the Gospel dialogue frames every Hour\'s Gospel', async () => {
    const D = F.gospelDialogue;
    for (const q of TRANSLATIONS) {
      const bs = await blocks('2026-12-24', q);
      for (const [pfx, name, book] of HOURS) {
        const g = at(bs, `${pfx}-gospel`);
        assert.ok(g > 0, `${who(q)} ${name}: Gospel present`);
        assert.deepEqual(bs.slice(g - 7, g + 2).map(b => b.text), [
          D.worthy, D.lordHaveMercy, D.wisdom, D.andToThySpirit,
          `The reading from the Holy Gospel according to St. ${book}.`,
          D.gloryToThee, D.letUsAttend, bs[g].text, D.gloryToThee,
        ], `${who(q)} ${name}`);
        assert.ok(at(bs, `${pfx}-epistle`) < g - 7, `${who(q)} ${name}: dialogue after the Epistle`);
      }
    }
  });

  it('INV-4: base keeps the Typika; Tyler ends with the Hours\' dismissal and no Typika', async () => {
    const base = await blocks('2026-12-24', '');
    const lhm = at(base, 'ni-lhm40');
    assert.deepEqual(base.slice(lhm + 1).map(b => b.id),
      ['typika-rubric', 'typika-kontakion', 'dismissal', 'dismissal-amen'], 'base');

    const ty = await blocks('2026-12-24', TYLER);
    const tl = at(ty, 'ni-lhm40');
    assert.deepEqual(ty.slice(tl + 1).map(b => b.id),
      ['hd-meet', 'hd-more-honorable', 'hd-priest-glory', 'hd-glory-now', 'dismissal', 'dismissal-amen'], 'Tyler');
    assert.match(ty[tl + 1].text, /^Meet it is in truth to bless thee, O Theotokos/);
    assert.match(ty[tl + 4].text, /Father, bless\.$/);
    assert.equal(ty.filter(b => /^typika/.test(b.id)).length, 0, 'Tyler: no Typika');
  });

  it('INV-5: Great Friday keeps its own shape (no dialogue, no Alleluia, Typika path untouched)', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await blocks('2026-04-10', q);
      assert.equal(bs.filter(b => /-(comelet|alleluia|gos-worthy|gos-glory-after)$/.test(b.id) && b.id !== 'op-comelet').length, 0,
        `${who(q)}: Great Friday unchanged`);
      assert.equal(bs.filter(b => /^hd-/.test(b.id)).length, 0, `${who(q)}: no Hours' dismissal on Great Friday`);
    }
  });
});
