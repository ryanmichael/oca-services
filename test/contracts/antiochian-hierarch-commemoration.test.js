/**
 * Feature contract: Antiochian hierarch commemorations (GL-066)
 *
 * The Archdiocese's practice (projects/antiochian-liturgy/research/
 * liturgy-practice.md, finding 8 and table A.1):
 *   - Metropolitan SABA is named everywhere;
 *   - a diocese with a bishop names him AFTER the Metropolitan at the litanies
 *     (every diocesan bishop is an auxiliary: "His Grace");
 *   - the Metropolitan's own diocese and the vicar-led dioceses (Toledo,
 *     Wichita) name the Metropolitan only;
 *   - the Great Entrance names the Metropolitan ONLY, never the bishop;
 *   - a parish priest does not name the Patriarch.
 * Ruling 2026-12-21 (GL-066): the antiochian overlay itself names SABA only;
 * a parish overlay extending antiochian may name its diocese's bishop. No real
 * parish overlay exists yet, so (b) and (c) are SYNTHETIC parishes built by the
 * same buildParishOverlay the DB path uses.
 *
 * Assert the position, not the label: each check reads the block at the
 * position the hierarchs occupy (the Great Litany's hierarch petition, the
 * Augmented Litany's hierarch petition, the Great Entrance before "All of you
 * Orthodox Christians", the Anaphora after the megalynarion) and checks the
 * ORDER of the names inside it.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const { buildParishOverlay } = require(path.join(ROOT, 'server-lib', 'parishes'));
const { deriveOverlayForService, hierarchInputs, renderString } = require(path.join(ROOT, 'server-lib', 'derivations'));
const { hierarchStyle } = require(path.join(ROOT, 'server-lib', 'derivations', 'hierarch-style'));

const SUNDAY = '2027-01-17';   // an ordinary Sunday, Chrysostom Liturgy

// Synthetic parishes (not real ones: ruling 2026-12-21). The diocesan bishop
// is a stand-in name in a real diocese's title shape.
const WITH_BISHOP = 'test-gl066-diocese-with-bishop';
const NO_BISHOP   = 'test-gl066-vicar-diocese';
const BISHOP_NAME  = 'TESTNAME, Bishop of Worcester and New England';
const BISHOP_SHORT = 'Bishop TESTNAME';

function parishRow(id, bishop) {
  return {
    parish_id: id, name: `GL-066 fixture ${id}`, city: null,
    jurisdiction: 'antiochian', extends_chain: JSON.stringify(['antiochian']),
    primate_name: null, primate_short: null,   // blank: the template's default (SABA)
    ruling_hierarch_name:  bishop ? BISHOP_NAME  : null,
    ruling_hierarch_short: bishop ? BISHOP_SHORT : null,
  };
}

function register(id, bishop) {
  registerInMemoryOverlay(id, buildParishOverlay(parishRow(id, bishop), [], {}));
  invalidateOverlayCascade(id);
  invalidateOverlayRubrics(id);
}
function unregister(id) {
  clearInMemoryOverlay(id);
  invalidateOverlayCascade(id);
  invalidateOverlayRubrics(id);
}

const BISHOP = /TESTNAME/;

// The Archdiocesan forms (ruling 2026-12-22: liturgy-practice.md,
// "Commemoration formula"). Litany of Peace: "For our father and metropolitan
// N., (our bishop N.,) the honorable presbytery…" (no second "for");
// augmented: "Again we pray for our Father and Metropolitan N., (and for our
// Bishop N.)…"; Great Entrance: "our Father and Metropolitan N., and all our
// brotherhood…" (the ending is the base commonCommemoration's).
const GL_TAIL = 'the honorable presbytery, the diaconate in Christ, all the clergy and the people, let us pray to the Lord.';
const GL_NO_BISHOP    = `For our Father and Metropolitan SABA, ${GL_TAIL}`;
const GL_WITH_BISHOP  = `For our Father and Metropolitan SABA, our Bishop TESTNAME, ${GL_TAIL}`;
const AL_NO_BISHOP    = 'Again we pray for our Father and Metropolitan SABA.';
const AL_WITH_BISHOP  = 'Again we pray for our Father and Metropolitan SABA, and for our Bishop TESTNAME.';
const GE_METROPOLITAN = 'Our Father and Metropolitan SABA, and all our brotherhood, may the Lord God remember in His Kingdom, always, now and ever, and unto ages of ages.';
const SABA   = /Metropolitan SABA|SABA, Archbishop of New York/;

describe('Antiochian hierarch commemorations (GL-066)', () => {
  let ctx, dispatch;
  before(() => {
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    register(WITH_BISHOP, true);   // boot() may reset in-memory overlays: register after it
    register(NO_BISHOP, false);
  });
  after(() => { unregister(WITH_BISHOP); unregister(NO_BISHOP); });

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
  async function blocks(translation) {
    const url = `/api/liturgy?date=${SUNDAY}${translation ? `&translation=${translation}` : ''}`;
    const r = await get(url);
    assert.equal(r.status, 200, `${url} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body).blocks;
  }

  /** The hierarch slots, found by POSITION in their section, not by id or text. */
  function slots(b) {
    const inSection = (s) => b.filter(x => x.section === s);
    const greatLitany = inSection('Great Litany').filter(x => x.speaker === 'deacon');
    const ge = inSection('Great Entrance');
    const geCommon = ge.findIndex(x => /^All of you Orthodox Christians/.test(x.text || ''));
    const anaphora = inSection('Anaphora');
    const meg = anaphora.findIndex(x => /^Especially for our most holy/.test(x.text || ''));
    return {
      // Great Litany: the 4th petition after "In peace" (peace from above,
      // peace of the world, this holy house, then the hierarchs).
      greatLitany: (greatLitany[4] || {}).text || '',
      augmented:   (inSection('Litany of Fervent Supplication').find(x => /^Again we pray for our/.test(x.text || '')) || {}).text || '',
      // Every priest's prayer in the Great Entrance BEFORE the common commemoration.
      geBefore: ge.slice(0, geCommon).filter(x => x.type === 'prayer').map(x => x.text),
      geAll:    ge.map(x => x.text || '').join('\n'),
      geCommon,
      anaphora: anaphora.slice(meg + 1).find(x => x.speaker === 'priest' && /^Among the first/.test(x.text || ''))?.text || '',
      all: b.map(x => x.text || '').join('\n'),
    };
  }

  function assertMetropolitanOnly(s, label) {
    assert.equal(s.greatLitany, GL_NO_BISHOP, `${label}: Great Litany hierarch petition`);
    assert.equal(s.augmented, AL_NO_BISHOP, `${label}: Augmented Litany hierarch petition`);
    assert.match(s.anaphora, /^Among the first remember, O Lord, His Eminence, the Most Reverend SABA, Archbishop of New York and Metropolitan of all North America, whom/, `${label}: Anaphora`);
    assert.doesNotMatch(s.all, /\bN\.|\[N\.\]|\{[a-z_]+\}/, `${label}: no placeholder survives`);
  }

  function assertGreatEntranceMetropolitanOnly(s, label) {
    assert.ok(s.geCommon > 0, `${label}: Great Entrance has its common commemoration`);
    assert.equal(s.geBefore.length, 1, `${label}: exactly one hierarch commemoration before "All of you Orthodox Christians"`);
    assert.equal(s.geBefore[0], GE_METROPOLITAN, `${label}: the Metropolitan is commemorated at the Great Entrance`);
    assert.doesNotMatch(s.geAll, BISHOP, `${label}: the diocesan bishop is never named at the Great Entrance`);
    assert.doesNotMatch(s.geAll, /Patriarch/, `${label}: a parish priest does not name the Patriarch`);
  }

  it('INV-1 (a) plain antiochian: the Metropolitan only, at the litanies, the Anaphora and the Great Entrance', async () => {
    const s = slots(await blocks('antiochian'));
    assertMetropolitanOnly(s, 'antiochian');
    assertGreatEntranceMetropolitanOnly(s, 'antiochian');
  });

  it('INV-2 (b) a diocese with a bishop: Metropolitan, THEN the bishop at the litanies; Metropolitan only at the Great Entrance', async () => {
    const s = slots(await blocks(WITH_BISHOP));
    for (const [where, text] of [['Great Litany', s.greatLitany], ['Augmented Litany', s.augmented], ['Anaphora', s.anaphora]]) {
      const m = text.search(SABA), bp = text.search(BISHOP);
      assert.ok(m >= 0, `${where}: names the Metropolitan: ${text}`);
      assert.ok(bp >= 0, `${where}: names the diocesan bishop: ${text}`);
      assert.ok(m < bp, `${where}: the Metropolitan comes BEFORE the bishop: ${text}`);
    }
    assert.equal(s.greatLitany, GL_WITH_BISHOP);
    assert.equal(s.augmented, AL_WITH_BISHOP);
    // Honorific by rank: an auxiliary bishop is His Grace; the Metropolitan
    // of an Antiochian archdiocese is His Eminence, never His Beatitude.
    assert.match(s.anaphora, /His Eminence, the Most Reverend SABA, Archbishop of New York and Metropolitan of all North America, and His Grace, the Right Reverend TESTNAME, Bishop of Worcester and New England, whom/);
    assert.doesNotMatch(s.all, /His Beatitude/, 'the Antiochian Metropolitan is not styled His Beatitude');
    assertGreatEntranceMetropolitanOnly(s, WITH_BISHOP);
  });

  it('INV-3 (c) a diocese with no bishop (vicar-led): identical to plain antiochian', async () => {
    const plain = slots(await blocks('antiochian'));
    const vicar = slots(await blocks(NO_BISHOP));
    assertMetropolitanOnly(vicar, NO_BISHOP);
    assertGreatEntranceMetropolitanOnly(vicar, NO_BISHOP);
    for (const k of ['greatLitany', 'augmented', 'anaphora', 'geAll']) {
      assert.equal(vicar[k], plain[k], `${k}: a parish with no bishop renders what antiochian renders`);
    }
  });

  it('INV-4 the OCA base and an OCA parish are unchanged: no hierarch line at the Great Entrance', async () => {
    for (const t of [null, 'st-john-damascus-tyler']) {
      const s = slots(await blocks(t));
      assert.equal(s.geBefore.length, 0, `${t || 'base'}: nothing before "All of you Orthodox Christians"`);
    }
  });

  it('INV-4b the derived hierarch lines are not credited to the licensed pew book', async () => {
    // They are the repo's own frames with the names put in (template _note),
    // so attribution.js must not stamp them "Antiochian pew book".
    for (const t of ['antiochian', WITH_BISHOP]) {
      const r = await get(`/api/liturgy?date=${SUNDAY}&translation=${t}`);
      const body = JSON.parse(r.body);
      const hier = body.blocks.filter(x => ['gl-p3', 'ge-hierarch', 'comm-hierarchs'].includes(x.id) || /^Again we pray for our Father and Metropolitan/.test(x.text || ''));
      assert.equal(hier.length, 4, `${t}: the four hierarch slots render`);
      for (const x of hier) assert.ok(!x.attribution && x.provenance !== 'Antiochian pew book', `${t}: ${x.id} is credited to the pew book`);
    }
  });

  it('INV-5 the antiochian overlay file is the template rendered with its defaults and no bishop', () => {
    const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixed-texts', 'translations', 'antiochian', 'liturgy-fixed.json'), 'utf8'));
    delete file._note;
    const derived = deriveOverlayForService({ jurisdiction: 'antiochian', service: 'liturgy', inputs: hierarchInputs('antiochian', {}) });
    assert.deepEqual(file, derived, 'edit the template, then re-render fixed-texts/translations/antiochian/liturgy-fixed.json');
  });

  it('INV-6 honorific by rank, read the Antiochian way', () => {
    assert.equal(hierarchStyle('SABA, Archbishop of New York and Metropolitan of all North America', { jurisdiction: 'antiochian' }).full,
      'His Eminence, the Most Reverend');
    assert.equal(hierarchStyle(BISHOP_NAME, { jurisdiction: 'antiochian' }).full, 'His Grace, the Right Reverend');
    // Control: the OCA primate keeps His Beatitude.
    assert.equal(hierarchStyle('Tikhon, Archbishop of Washington, Metropolitan of All America and Canada', { jurisdiction: 'oca' }).full,
      'His Beatitude, the Most Blessed');
    assert.equal(hierarchStyle('Tikhon, Archbishop of Washington, Metropolitan of All America and Canada').full,
      'His Beatitude, the Most Blessed');
  });

  it('INV-7 an optional [[segment]] drops whole when any input inside is blank, and stays when all are filled', () => {
    const t = 'A {x}[[, B {y} {z}]].';
    assert.equal(renderString(t, { x: '1', y: '2', z: '3' }), 'A 1, B 2 3.');
    assert.equal(renderString(t, { x: '1', y: '2', z: '' }), 'A 1.');
    assert.equal(renderString(t, { x: '1', y: '  ', z: '3' }), 'A 1.');
    assert.equal(renderString(t, { x: '1' }), 'A 1.');
    assert.equal(renderString('A [[fixed]] {x}', { x: '' }), 'A fixed ', 'a segment with no placeholder always renders');
    // Outside a segment, a MISSING input stays visible as its placeholder
    // (the gap shows at render time); a blank one renders blank.
    assert.equal(renderString('A {x}.', {}), 'A {x}.');
    assert.equal(renderString('A {x}.', { x: null }), 'A {x}.');
    assert.equal(renderString('A {x}.', { x: '' }), 'A .');
  });

  it('INV-8 hierarchInputs: a blank field with no default is blank, never undefined', () => {
    const oca = hierarchInputs('oca', { primate_name: 'Tikhon, Archbishop of Washington, Metropolitan of All America and Canada' });
    for (const k of ['ruling_hierarch_name', 'ruling_hierarch_short', 'primate_short']) {
      assert.equal(oca[k], '', `oca ${k}: no default, so blank (not a raw {${k}} at render)`);
    }
    assert.equal(oca.primate_style, 'His Beatitude, the Most Blessed');
    const ant = hierarchInputs('antiochian', { primate_name: '   ' });
    assert.equal(ant.primate_name, 'SABA, Archbishop of New York and Metropolitan of all North America', 'a blank-but-spaces field takes the default');
    assert.equal(ant.ruling_hierarch_name, '');
  });
});
