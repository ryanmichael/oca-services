/**
 * Feature contract: the Lord-I-Call Glory is the right hymn in its OWN tone
 *
 * Audit D24 (2026-12-13) found six Saturday-evening Great Vespers whose Glory
 * was in a different tone from the OCA order. They were three defects, none
 * of them the cause the audit hint first guessed:
 *
 *   (c) the calendar generator stamped the WEEK's tone over the doxastikon's
 *       own. The rows were right — `blocks` stores the Myrrhbearers' Glory as
 *       Tone 6 — and the Glory spec in pentecostarion.js threw it away (the
 *       Lenten Sundays already had `ownTone`; Pentecostarion and the P&P /
 *       Prodigal / Forgiveness branch of pre-lent.js did not). 04-26, 05-03,
 *       05-10; and 02-01, 02-22, which D24 never reported because it exempted
 *       any Glory LABELLED "Triodion" — a label standing in for a position.
 *   (d) the Leavetaking of the Dormition holds no stichera rows, so Lord I
 *       Call fell to the General Menaion's generic theotokos set: "(name of
 *       the event/Icon)" hymns and a Tone-6 Glory, where order 2026-0823
 *       appoints the Feast's, Tone 1. The same fallback hit 9-12, and 12-31
 *       printed verses 3–1 with no hymns at all. A leavetaking now sings its
 *       feast's rows (getLeavetakingFeastStichera, sources/menaion.js).
 *   (e) 09-27: not a defect. The order's "Tone 6" is contradicted by the OCA
 *       text, the Tyler packet and the DB rows, all Tone 4 — ORDER_ERRATA in
 *       sources/order-of-services.js corrects the oracle.
 *   (06-07 is a source gap and is NOT asserted: comm 1135 holds only
 *    Trinity-Saturday funeral texts, and no All Saints stichera exist.)
 *
 * Every assertion reads the Glory by POSITION — the one hymn between the
 * "Glory to the Father…" doxology and the "Now and ever…" doxology in the
 * Lord-I-Call section — and checks its tone AND its incipit. Not the label:
 * the 08-22 generic hymn was labelled "Leavetaking of the Dormition…" and the
 * Triodion Glories were hidden from D24 by theirs.
 *
 * The 2027 dates matter more than the 2026 ones: all six 2026 dates are past,
 * and 2027's Triodion/Pentecostarion Sundays fall in different week tones, so
 * a week-tone stamp is wrong in different places each year.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3187); // distinct: 3186 was the last taken
const { orderLicGloryTone, ORDER_ERRATA } = require(path.join(ROOT, 'server-lib', 'sources', 'order-of-services'));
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

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe',
  });
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) console.error('[server stderr]', msg);
  });
  await waitForServer();
});
after(() => { if (serverProcess) serverProcess.kill(); });

const TYLER = 'st-john-damascus-tyler';

async function licBlocks(date, translation) {
  const q = translation ? `&translation=${translation}` : '';
  const res = await get(`/api/service?date=${date}${q}`);
  assert.equal(res.status, 200, `${date}: /api/service returned ${res.status}`);
  return (res.json?.blocks || []).filter(b => b.section === 'Lord, I Have Cried');
}

/**
 * The Glory slot by STRUCTURE: the "Glory to the Father…" doxology that is NOT
 * combined with "now and ever", then exactly one hymn, then the "Now and
 * ever…" doxology. Returns { hymn } or { error } naming what broke the shape.
 */
function glorySlot(lic, { joined = false } = {}) {
  if (joined) return joinedGlorySlot(lic);
  const i = lic.findIndex(b => b.type === 'doxology'
    && /^Glory to the Father/i.test(b.text || '') && !/now and ever/i.test(b.text || ''));
  if (i < 0) return { error: 'no distinct "Glory to the Father…" doxology at Lord I Call' };
  const between = [];
  let j = i + 1;
  for (; j < lic.length && lic[j].type !== 'doxology'; j++) between.push(lic[j]);
  const hymns = between.filter(b => b.type === 'hymn');
  if (hymns.length !== 1) return { error: `${hymns.length} hymns between Glory and Now-and-ever, want 1` };
  if (!lic[j] || !/^Now and ever/i.test(lic[j].text || '')) {
    return { error: 'the Glory hymn is not followed by the "Now and ever…" doxology' };
  }
  return { hymn: hymns[0] };
}

/**
 * A weekday leavetaking's Glory: ONE "Glory… now and ever…" doxology, then
 * exactly one hymn, and nothing after it in the section — the feast's
 * doxastikon takes both halves (GL-007; leavetaking-glory-now-joined.test.js).
 */
function joinedGlorySlot(lic) {
  const i = lic.findIndex(b => b.type === 'doxology'
    && /^Glory to the Father/i.test(b.text || '') && /now and ever/i.test(b.text || ''));
  if (i < 0) return { error: 'no joined "Glory… now and ever…" doxology at Lord I Call' };
  const after = lic.slice(i + 1);
  if (after.length !== 1 || after[0].type !== 'hymn') {
    return { error: `want exactly one hymn after "Glory… now and ever…", got ${after.map(b => b.type).join(',') || 'nothing'}` };
  }
  return { hymn: after[0] };
}

// `tone`, and an incipit that holds in both editions (base thee/thy; Tyler's
// Raphaela layer, you/your and its own wording).
const CASES = [
  // (c) Pentecostarion Sundays — the row's own tone, not the week's.
  { date: '2026-04-25', tone: 6, text: /^The myrrhbearing women reached (Thy|Your) tomb/,  why: 'Myrrhbearers, order 2026-0426 "Glory… Pentecostarion, Tone 6"' },
  { date: '2026-05-02', tone: 5, text: /^Jesus went up to Jerusalem/,                       why: 'Paralytic, order 2026-0503 "Glory… Pentecostarion, Tone 5"' },
  { date: '2026-05-09', tone: 6, text: /^Jesus met the Samaritan woman/,                     why: 'Samaritan Woman, order 2026-0510 "Glory… Samaritan Woman, Tone 6"' },
  { date: '2027-05-15', tone: 6, text: /^The myrrhbearing women reached (Thy|Your) tomb/,  why: 'Myrrhbearers 2027 (week tone 2 → still 6)' },
  { date: '2027-05-22', tone: 5, text: /^Jesus went up to Jerusalem/,                       why: 'Paralytic 2027' },
  { date: '2027-05-29', tone: 6, text: /^Jesus met the Samaritan woman/,                     why: 'Samaritan Woman 2027' },
  // (c) pre-Lent Triodion Sundays — hidden from D24 by its label exemption.
  { date: '2026-01-31', tone: 8, text: /^I know the value of tears/,                         why: 'Publican & Pharisee, order 2026-0201 "Glory… Triodion, Tone 8"' },
  { date: '2026-02-21', tone: 6, text: /^Adam sat before the gates of Eden/,                 why: 'Forgiveness, order 2026-0222 "Glory… Triodion, Tone 6"' },
  { date: '2027-02-20', tone: 8, text: /^I know the value of tears/,                         why: 'Publican & Pharisee 2027 (week tone 5)' },
  { date: '2027-02-27', tone: 2, text: /^What great blessings have I forsaken/,              why: 'Prodigal 2027 (week tone 6); order 2026-0208 "Glory… Triodion, Tone 2"' },
  { date: '2027-03-13', tone: 6, text: /^Adam sat before the gates of Eden/,                 why: 'Forgiveness 2027 (week tone 8)' },
  // (d) leavetakings sing their feast's Glory, never the General Menaion's.
  //     `joined`: on a weekday it takes "Glory… now and ever…" alone (GL-007);
  //     Saturday evening keeps the Dogmatikon at Now (order 2026-0823).
  { date: '2026-08-22', tone: 1, text: /^By the divine command the God-bearing Apostles/,   why: 'Leavetaking of the Dormition, order 2026-0823 "Glory… Feast, Tone 1"' },
  { date: '2027-08-22', joined: true, tone: 1, text: /^By the divine command the God-bearing Apostles/,   why: 'Leavetaking of the Dormition 2027 (a Monday)' },
  { date: '2026-09-11', joined: true, tone: 6, text: /^Today God, Who rests upon the spiritual thrones/,  why: 'Leavetaking of the Nativity of the Theotokos (feast 9-8 rows)' },
  { date: '2027-09-11', tone: 6, text: /^Today God, Who rests upon the spiritual thrones/,  why: 'Leavetaking of the Nativity of the Theotokos 2027 (a Sunday)' },
  { date: '2026-12-30', joined: true, tone: 2, text: /^When Augustus (ruled|reigned) alone/,                why: 'Leavetaking of the Nativity of Christ (feast 12-25 rows)' },
  // (e) the order erratum — what we sing is what the texts print.
  { date: '2026-09-26', tone: 4, text: /^Before the time of (thy|your) precious Cross/i,     why: 'Callistratus: OCA text + Tyler packet 09.26.26 + DB rows, Tone 4' },
];

// The generic General-Menaion theotokos set that 8-22 and 9-11 used to sing.
const GENERIC_THEOTOKOS = /\(name of the event|In a divine manner thou dost preserve|Having assembled today in godly manner|As thou art One who is feared by our enemies/;

describe('Feature contract: the Lord-I-Call Glory is the right hymn in its own tone', () => {
  for (const edition of [null, TYLER]) {
    const tag = edition ? 'Tyler' : 'base';
    it(`INV-1 (${tag}): the Glory slot holds the appointed hymn in its own tone, by position`, async () => {
      const failures = [];
      for (const c of CASES) {
        const slot = glorySlot(await licBlocks(c.date, edition), { joined: !!c.joined });
        if (slot.error) { failures.push(`${c.date} ${c.why}: ${slot.error}`); continue; }
        const { hymn } = slot;
        if (hymn.tone !== c.tone) failures.push(`${c.date} ${c.why}: Glory is Tone ${hymn.tone}, want ${c.tone}`);
        if (!c.text.test(String(hymn.text || '').trim())) {
          failures.push(`${c.date} ${c.why}: Glory is "${String(hymn.text || '').slice(0, 60)}"`);
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });
  }

  it('INV-2: a leavetaking sings no General-Menaion generic hymn, and every Lord-I-Call verse carries a hymn', async () => {
    const failures = [];
    for (const date of ['2026-08-22', '2027-08-22', '2026-09-11', '2027-09-11', '2026-12-30', '2027-12-30']) {
      const lic = await licBlocks(date);
      for (const b of lic.filter(x => x.type === 'hymn')) {
        if (GENERIC_THEOTOKOS.test(b.text || '')) failures.push(`${date}: ${b.id} sings the generic theotokos set`);
      }
      // A verse must be FOLLOWED by a hymn before the next verse/doxology —
      // 12-30 printed V. 3, 2, 1 bare.
      lic.forEach((b, k) => {
        if (b.type !== 'verse') return;
        const next = lic.slice(k + 1).find(x => x.type === 'hymn' || x.type === 'verse' || x.type === 'doxology');
        if (!next || next.type !== 'hymn') failures.push(`${date}: ${b.id} has no hymn after it`);
      });
    }
    assert.deepEqual(failures, [], failures.join('\n'));
  });

  it('INV-3: the Dormition leavetaking sings the Feast\'s Tone-1 stichera after the Resurrection', async () => {
    const lic = await licBlocks('2026-08-22');
    const numbered = lic.filter(b => b.type === 'hymn' && /^lic-hymn-v\d+$/.test(b.id));
    const feast = numbered.filter(b => b.tone === 1);
    assert.ok(feast.length >= 3, `want ≥3 Tone-1 feast stichera, got ${feast.length}`);
    // The feast's stichera come LAST (the lowest verses), after the Resurrection.
    const firstFeast = numbered.findIndex(b => b.tone === 1);
    assert.ok(numbered.slice(firstFeast).every(b => b.tone === 1),
      'every sticheron after the first feast sticheron should be the feast\'s');
    assert.ok(feast.some(b => /marvelous wonder/i.test(b.text || '')),
      'the feast stichera should include "Oh, the marvelous wonder!" (comm 1642, 8-15)');
  });

  // GL-006. Order 2026-0823: "4 stichera of the Resurrection, Tone 3 / 6
  // stichera of the Feast, Tone 1". The Dormition holds 3, so the split sang
  // 7 + 3 (Tyler 6 + 3). The book doubles each feast sticheron in place — OCA
  // texts 2024-01-14 and 2025-09-21 print 3 feast stichera on verses 6–1 as
  // A A B B C C. Asserted by VERSE: which hymn sits under which stichos.
  for (const edition of [null, TYLER]) {
    const tag = edition ? 'Tyler' : 'base';
    it(`INV-5 (${tag}): 2026-08-22 sings 4 Resurrection + 6 Feast, each feast sticheron doubled in place`, async () => {
      const lic = await licBlocks('2026-08-22', edition);
      const byVerse = {};
      for (const b of lic) {
        const m = /^lic-hymn-v(\d+)$/.exec(b.id || '');
        if (m) byVerse[Number(m[1])] = b;
      }
      const verses = Object.keys(byVerse).map(Number).sort((a, b) => b - a);
      assert.deepEqual(verses, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1], `verses sung: ${verses.join(',')}`);
      const res = verses.filter(v => byVerse[v].tone === 3);
      const feast = verses.filter(v => byVerse[v].tone === 1);
      assert.deepEqual(res, [10, 9, 8, 7], `Resurrection (Tone 3) on verses ${res.join(',')}, want 10–7`);
      assert.deepEqual(feast, [6, 5, 4, 3, 2, 1], `Feast (Tone 1) on verses ${feast.join(',')}, want 6–1`);
      // No Resurrection sticheron is sung twice (it was: "By Thy Cross" on 10 and 9).
      const resTexts = res.map(v => byVerse[v].text);
      assert.equal(new Set(resTexts).size, 4, 'a Resurrection sticheron is repeated');
      // A A B B C C — three distinct hymns, each on two adjacent verses.
      const t = v => String(byVerse[v].text || '').trim();
      assert.equal(t(6), t(5), 'verse 5 should repeat verse 6');
      assert.equal(t(4), t(3), 'verse 3 should repeat verse 4');
      assert.equal(t(2), t(1), 'verse 1 should repeat verse 2');
      assert.equal(new Set([t(6), t(4), t(2)]).size, 3, 'three distinct feast stichera');
      assert.match(t(2), /^The (Dominions|dominions) and (Thrones|thrones)/, 'the third feast sticheron is "The Dominions and Thrones"');
    });
  }

  // GL-006 narrowness guard. The in-place doubling is for a LEAVETAKING's
  // feast set only (`repeatsFeast`). These four Saturday evenings have a saint
  // with fewer Lord-I-Call rows than the 2026 order appoints; which hymn fills
  // that gap is a source question (2026-08-01: the 4th of St Stephen's is an
  // alternative-set sticheron and the Tyler booklet sings 7 + 3), so no saint
  // sticheron may be doubled in place. Asserted by VERSE: no two adjacent
  // verses from 6 down to 1 carry the same hymn.
  // FALSIFIED BY: dropping `&& sticheraData?.[0]?.repeatsFeast` from the fill
  // in server-lib/assemble/for-date.js — all four dates double (review
  // 2026-12-17: 06-27, 07-04, 08-01 and 09-05 moved with every other test green).
  const SAINT_SHORT_OF_ORDER = ['2026-06-27', '2026-07-04', '2026-08-01', '2026-09-05'];
  for (const edition of [null, TYLER]) {
    const tag = edition ? 'Tyler' : 'base';
    it(`INV-6 (${tag}): a saint short of the order's count is not doubled in place`, async () => {
      const failures = [];
      for (const date of SAINT_SHORT_OF_ORDER) {
        const byVerse = {};
        for (const b of await licBlocks(date, edition)) {
          const m = /^lic-hymn-v(\d+)$/.exec(b.id || '');
          if (m) byVerse[Number(m[1])] = String(b.text || '').trim();
        }
        for (let v = 6; v > 1; v--) {
          if (!byVerse[v] || !byVerse[v - 1]) { failures.push(`${date}: no hymn on verse ${byVerse[v] ? v - 1 : v}`); break; }
          if (byVerse[v] === byVerse[v - 1]) {
            failures.push(`${date}: verse ${v - 1} repeats verse ${v} — "${byVerse[v].slice(0, 40)}"`);
          }
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });
  }

  it('INV-4: the 2026-09-27 erratum is cited and corrects the order oracle to Tone 4', () => {
    const e = ORDER_ERRATA['2026-09-27'];
    assert.ok(e && /Tone 4/.test(e.evidence || ''), 'the erratum must cite its evidence');
    assert.equal(orderLicGloryTone('2026-09-27'), 4);
    // An erratum is a correction, not a blanket: other Sundays still read the file.
    assert.equal(orderLicGloryTone('2026-04-26'), 6);
  });
});
