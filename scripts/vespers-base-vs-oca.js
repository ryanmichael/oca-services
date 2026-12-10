#!/usr/bin/env node
/**
 * Compare every invariable text in fixed-texts/vespers-fixed.json with the
 * OCA's own *The Office of Vespers* (OCA Horologion rubrics, dated 2021-11-19).
 *
 * Usage:
 *   pdftotext -layout office-vespers.pdf /path/ov.txt
 *   node scripts/vespers-base-vs-oca.js /path/ov.txt [--write]
 *
 * Without --write it prints the per-key word diff. With --write it regenerates
 *   test/contracts/fixtures/oca-office-of-vespers.json   (the pinned reference)
 *   docs/vespers-base-vs-oca-office.md                    (the report)
 *
 * The PDF is not in the repo; the fixture is the durable copy of the text the
 * contract test (test/contracts/vespers-base-oca-pin.test.js) pins against.
 * Classification is computed, not hand-typed:
 *   matches            — identical after whitespace / curly-quote folding
 *   punctuation only   — identical word-for-word (case and punctuation ignored)
 *   different translation / wrong text — words differ; which of the two is a
 *                        judgement recorded in JUDGEMENT below (default:
 *                        different translation when ≥25% of words are shared).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BASE_PATH = path.join(ROOT, 'fixed-texts', 'vespers-fixed.json');
const FIXTURE_PATH = path.join(ROOT, 'test', 'contracts', 'fixtures', 'oca-office-of-vespers.json');
const REPORT_PATH = path.join(ROOT, 'docs', 'vespers-base-vs-oca-office.md');

const { foldText, wordsOf, wordDiff } = require('./lib/oca-text-compare');

// ── 1. Clean the pdftotext output into one running text ─────────────────────
function cleanPdfText(raw) {
  let t = raw
    .split('\n')
    .filter(l => !/^\s*2021-11-19\s+\d+\s*$/.test(l))     // page footers
    .join('\n');
  // Footnote bodies (their markers are handled per-anchor below).
  t = t.replace(/\n1\n If the Ninth Hour[\s\S]*?Come, let us worship…\n/, '\n');
  t = t.replace(/\n2\n\s*Or village, or holy monastery\.\n/, '\n');
  t = t.replace(/\n3\n\s*Except when Christmas Day[\s\S]*?Vesperal Liturgy\.\n/, '\n');
  // Line-end hyphenation: "fill-\nest" → "fillest". Every hyphen that falls at a
  // line end in this PDF is a typesetting break (checked by hand).
  t = t.replace(/([A-Za-z])-\n\s*([a-z])/g, '$1$2');
  return t.replace(/\s+/g, ' ').trim();
}

function between(text, start, end) {
  const i = text.indexOf(start);
  if (i < 0) throw new Error(`anchor not found: ${start}`);
  const j = text.indexOf(end, i);
  if (j < 0) throw new Error(`end anchor not found after "${start}": ${end}`);
  return text.slice(i, j + end.length);
}

const thrice = s => [s, s, s].join(' ');

// ── 2. Key → OCA text. `page` is the PDF page; `note` records any editorial
//      reconstruction (expanded "(thrice)", inlined footnote, joined speakers).
function ocaMap(T) {
  const m = {};
  const add = (key, text, page, note) => { m[key] = { text, page, ...(note ? { note } : {}) }; };
  const B = (a, b) => between(T, a, b);

  add('opening.exclamation', 'Blessed is our God always, now and ever and unto ages of ages.', 1);
  add('opening.amen', 'Amen.', 1);
  add('prayers.heavenlyKing', B('O Heavenly King', 'O Good One.'), 1);
  add('prayers.trisagion', thrice('Holy God, Holy Mighty, Holy Immortal, have mercy on us.'), 1, '"(thrice)" written out');
  add('prayers.mostHolyTrinity', B('O Most Holy Trinity', 'for Thy Name’s sake.'), 1);
  add('prayers.ourFather', B('Our Father, Who art', 'deliver us from evil.'), 1);
  add('prayers.ourFather.doxology', B('For Thine is the Kingdom, and the power', 'unto ages of ages.'), 1);
  add('responses.lordHaveMercyTwelve', 'Lord, have mercy. (12x)', 1);
  add('doxology.gloryNow', 'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.', 1);
  add('psalm103.intro', B('Come, let us worship God our King.', 'our King and our God. Come, let us worship and fall down before Christ Himself, our King and our God.'), 2);
  add('psalm103.body', B('Bless the Lord, O my soul. O Lord my God', 'Let sinners be consumed from the earth, and let the wicked be no more. Bless the Lord, O my soul.'), '2–3');
  add('psalm103.refrain', B('And again: The sun knows', 'made them all.').replace(/^And again: /, ''), 3);
  add('psalm103.close', 'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.', 3);
  add('responses.alleluiaThrice', thrice('Alleluia, alleluia, alleluia, glory to Thee, O God.'), 3, '"(thrice)" written out');

  // Great Litany (pp. 3–4)
  add('litanies.great.opening', 'In peace, let us pray to the Lord.', 3);
  add('litanies.great.response', 'Lord, have mercy.', 3);
  const gl = [
    ['For the peace from above', 'let us pray to the Lord.'],
    ['For the peace of the whole world', 'let us pray to the Lord.'],
    ['For this holy house', 'let us pray to the Lord.'],
    null,
    ['For this country, its President [or the title', 'let us pray to the Lord.'],
    ['For this city,', 'let us pray to the Lord.'],
    ['For seasonable weather', 'let us pray to the Lord.'],
    ['For travelers by land', 'let us pray to the Lord.'],
    ['That we may be delivered', 'let us pray to the Lord.'],
  ];
  gl.forEach((p, i) => {
    if (!p) return;
    let txt = B(p[0], p[1]);
    let note;
    if (i === 5) {
      txt = txt.replace('For this city, 2 for', 'For this city [or village, or holy monastery], for');
      note = 'footnote 2 ("Or village, or holy monastery.") inlined in brackets';
    }
    add(`litanies.great.petitions[${i}]`, txt, 3, note);
  });
  add('hierarch-commemoration.greatLitany', B('For our Metropolitan N., for our Bishop', 'let us pray to the Lord.'), 3);
  add('litanies.great.petitions[9]', 'Help us, save us, have mercy on us, and keep us, O God, by Thy grace.', 4);
  const COMMEM = B('Commemorating our most holy', 'unto Christ our God.');
  add('litanies.great.commemoration', COMMEM, 4);
  add('litanies.great.commemorationResponse', 'To Thee, O Lord.', 4);
  add('litanies.great.exclamation', B('For unto Thee are due all glory', 'unto ages of ages.'), 4);

  // Little Litany (p. 4)
  add('litanies.little.opening', 'Again and again in peace, let us pray to the Lord.', 4);
  add('litanies.little.response', 'Lord, have mercy.', 4);
  add('litanies.little.petition', 'Help us, save us, have mercy on us, and keep us, O God, by Thy grace.', 4);
  add('litanies.little.commemoration', COMMEM, 4);
  add('litanies.little.commemorationResponse', 'To Thee, O Lord.', 4);
  add('litanies.little.exclamation1', B('For Thine is the might', 'unto ages of ages.'), 4);

  // Lord, I Call (pp. 5–6)
  add('lordICall.refrain', B('Lord, I call upon Thee, hear me! Hear me, O Lord! Lord, I call', 'an evening sacrifice! Hear me, O Lord!'), 5);
  add('lordICall.psalmVerses.psalm140.text', B('Set a guard over my mouth', 'while I escape.'), 5);
  add('lordICall.psalmVerses.psalm141.text', B('I cry with my voice to the Lord', 'too strong for me.'), 5);
  add('lordICall.psalmVerses.psalm141.verses[0].text', 'Bring my soul out of prison, that I may give thanks to Thy Name.', 5);
  add('lordICall.psalmVerses.psalm141.verses[1].text', 'The righteous will surround me, for Thou wilt deal bountifully with me.', 5);
  const p129 = [
    ['Out of the depths', 'hear my voice!'],
    ['Let Thine ears be attentive', 'my supplication.'],
    ['If Thou, O Lord, shouldst mark', 'forgiveness with Thee.'],
    ['For Thy Name’s sake I wait', 'hoped on the Lord.'],
    ['From the morning watch until night', 'hope on the Lord.'],
    ['For with the Lord there is mercy', 'all his iniquities.'],
  ];
  p129.forEach((p, i) => add(`lordICall.psalmVerses.psalm129.verses[${i}].text`, B(p[0], p[1]), i < 2 ? 5 : 6));
  add('lordICall.psalmVerses.psalm116.verses[0].text', 'Praise the Lord, all nations! Praise Him, all peoples!', 6);
  add('lordICall.psalmVerses.psalm116.verses[1].text', B('For His mercy is confirmed', 'endures forever.'), 6);
  add('doxology.gloryOnly', 'Glory to the Father, and to the Son, and to the Holy Spirit.', 6);
  add('doxology.nowOnly', 'Now and ever and unto ages of ages. Amen.', 6);

  // Entrance, Gladsome Light, prokeimenon (p. 6)
  add('entrance.wisdom', 'Wisdom. Stand upright.', 6);
  add('gladsome-light', B('Gladsome Light of the Holy Glory', 'doth glorify Thee.'), 6);
  add('prokeimenon.intro', 'Let us attend. Peace be unto all.', 6, 'deacon "Let us attend." + priest "Peace be unto all." joined');
  add('prokeimenon.announcement', 'Wisdom. The prokimenon in the ___ tone.', 6);

  // Augmented Litany (p. 9)
  add('litanies.augmented.opening', 'Let us say with all our soul and with all our mind, let us say:', 9);
  add('litanies.augmented.response', 'Lord, have mercy.', 9);
  add('litanies.augmented.petitions[0]', B('O Lord almighty, the God of our fathers', 'hearken and have mercy.'), 9);
  add('litanies.augmented.petitions[1]', B('Have mercy on us, O God, according to Thy great goodness, we pray', 'hearken and have mercy.'), 9);
  add('litanies.augmented.tripleResponse', thrice('Lord, have mercy.'), 9, '"(thrice)" written out');
  add('hierarch-commemoration.augmentedLitany', B('Again we pray for our Metropolitan N.', 'brethren in Christ.'), 9);
  add('litanies.augmented.triplePetitions[1]', B('Again we pray for this country', 'armed forces.'), 9);
  add('litanies.augmented.triplePetitions[2]', B('Again we pray for the blessed and ever-memorable', 'asleep in the Lord.'), 9);
  add('litanies.augmented.triplePetitions[3]', B('Again we pray for mercy, life, peace', 'remission of their sins.'), 9);
  add('litanies.augmented.triplePetitions[4]', B('Again we pray for those who bring offerings', 'great and rich mercy.'), 9);
  add('litanies.augmented.exclamation', B('For Thou art a merciful God', 'unto ages of ages.'), 9);

  // Vouchsafe + Evening Litany (pp. 10–11)
  add('prayers.vouchsafe', B('Vouchsafe, O Lord, to keep us this night', 'ages of ages. Amen.'), 10);
  add('litanies.evening.opening', 'Let us complete our evening prayer unto the Lord.', 10);
  add('litanies.evening.response', 'Lord, have mercy.', 10);
  add('litanies.evening.petition1', 'Help us, save us, have mercy on us, and keep us, O God, by Thy grace.', 10);
  const ev = [
    ['That the whole evening', 'of the Lord.'],
    ['An angel of peace', 'of the Lord.'],
    ['Pardon and remission', 'of the Lord.'],
    ['All things that are good', 'of the Lord.'],
    ['That we may complete the remaining', 'of the Lord.'],
    ['A Christian ending', 'let us ask.'],
  ];
  ev.forEach((p, i) => add(`litanies.evening.petitions[${i}]`, B(p[0], p[1]), 10));
  add('litanies.evening.petitionResponse', 'Grant this, O Lord.', 10);
  add('litanies.evening.commemoration', COMMEM, 10);
  add('litanies.evening.commemorationResponse', 'To Thee, O Lord.', 10);
  add('litanies.evening.exclamation', B('For Thou art a good God', 'unto ages of ages.'), 11);
  add('responses.peaceToAll', 'Peace be unto all.', 11);
  add('responses.andToThySpirit', 'And to thy spirit.', 11);
  add('responses.bowHeads', 'To Thee, O Lord.', 11);
  add('prayers.bowHeads', B('O Lord our God, Who didst bow the heavens', 'now and ever and unto ages of ages.'), 11);

  // Aposticha (pp. 11–12)
  add('aposticha.saturdayVerses[0]', 'The Lord is King: He is robed in majesty.', 11);
  add('aposticha.saturdayVerses[1]', 'For He hath made the world so sure that it shall not be moved.', 11);
  add('aposticha.saturdayVerses[2]', 'Holiness becometh Thine house, O Lord, unto length of days.', 11);
  add('aposticha.defaultVerses[0]', B('V. To Thee I lift up mine eyes', 'have mercy upon us.').replace(/^V\. /, ''), 11);
  add('aposticha.defaultVerses[1]', B('V. Have mercy upon us, O Lord', 'contempt of the proud.').replace(/^V\. /, ''), 12);

  // St Symeon, dismissal (pp. 12–13)
  add('prayers.nuncDimittis', B('Lord, now lettest Thou', 'Thy people, Israel.'), 12);
  add('dismissal.wisdom', 'Wisdom.', 13);
  add('dismissal.fatherBless', 'Father, bless.', 13);
  add('dismissal.blessedHeWhoIs', B('Blessed be He Who Is', 'ages of ages.'), 13);
  add('dismissal.confirm', B('Amen. Confirm, O God', 'unto ages of ages.'), 13);
  add('dismissal.mostHolyTheotokos', 'Most holy Theotokos, save us.', 13);
  add('dismissal.magnification', B('More honorable than the Cherubim', 'we magnify thee.'), 13);
  add('dismissal.gloryChrist', B('Glory to Thee, O Christ our God and our hope', 'glory to Thee.'), 13);
  add('dismissal.finalResponse',
    'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen. ' +
    thrice('Lord, have mercy.') + ' Father, bless.', 13, '"Lord, have mercy (thrice)." written out');
  add('responses.amen', 'Amen.', 13);
  add('responses.lordHaveMercy', 'Lord, have mercy.', 1);
  add('responses.lordHaveMercyThrice', thrice('Lord, have mercy.'), 1, '"(thrice)" written out');
  add('responses.toTheeOLord', 'To Thee, O Lord.', 4);
  add('responses.grantThisOLord', 'Grant this, O Lord.', 10);
  return m;
}

// Words-differ rows where the default (overlap ≥ 25% → different translation)
// is wrong or needs a note. Keyed by base key.
const JUDGEMENT = {
};

// Divergences the first audit found and the base has since been corrected for.
const RESOLVED = [
  ['dismissal.confirm', '"Amen. Preserve, O God, … faith and Orthodox Christians" (f8844b7, the Liturgy wording) → the Office\'s "Confirm, O God, … faith of Orthodox Christians" in fed5746. Tyler keeps "Establish" through the variant library.'],
  ['prokeimenon.announcement', '"prokeimenon" (since the initial commit, 89a2142) → the Office\'s spelling "prokimenon". This key is not rendered: the Vespers announcement is generated in assemblers/vespers-parts/prokeimenon.js ("The prokeimenon in Tone N.").'],
];

// Keys the Office does not print but that a reader may expect it to.
const NOT_IN_SOURCE_NOTES = {
  'aposticha.defaultVerses[2]': 'the Office prints only TWO default Aposticha verses (Ps. 122:1-2, 3-4). This third (Ps. 63:11) was appended by b42ddc9 for Lenten Saturdays; it renders only when an Aposticha has a fourth slot.',
  'litanies.little.exclamation2': 'the Office prints only "For Thine is the might…"; "dominion" is the alternative exclamation from the Hieratikon.',
};

// ── 3. Walk the base file into (key, value) pairs, keeping literal-dot keys.
function walk(o, segs, out) {
  if (typeof o === 'string') { out.push([segs, o]); return out; }
  if (Array.isArray(o)) { o.forEach((x, i) => walk(x, segs.concat(i), out)); return out; }
  if (o && typeof o === 'object') for (const k of Object.keys(o)) walk(o[k], segs.concat(k), out);
  return out;
}
const keyOf = segs => segs.reduce((s, k) => typeof k === 'number' ? `${s}[${k}]` : (s ? `${s}.${k}` : k), '');

function introducingCommit(value) {
  // The oldest commit whose diff changed the number of occurrences of this
  // exact JSON-encoded value: i.e. the commit that introduced today's wording.
  const needle = JSON.stringify(value).slice(1, -1);
  try {
    const out = execFileSync('git', ['log', '--reverse', '--format=%h %ad %s', '--date=short',
      '-S', needle, '--', 'fixed-texts/vespers-fixed.json'], { cwd: ROOT, encoding: 'utf8' }).trim();
    return out.split('\n')[0] || '';
  } catch { return ''; }
}

function classify(ours, oca) {
  if (foldText(ours) === foldText(oca)) return 'matches';
  const a = wordsOf(ours), b = wordsOf(oca);
  if (a.join(' ') === b.join(' ')) return 'punctuation only';
  const d = wordDiff(a, b);
  const shared = d.filter(x => x.op === '=').length;
  return shared / Math.max(a.length, b.length) >= 0.25 ? 'different translation' : 'wrong text';
}

function main() {
  const [pdfTxt] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--base');
  const write = process.argv.includes('--write');
  if (!pdfTxt) { console.error('usage: vespers-base-vs-oca.js <pdftotext -layout output> [--write]'); process.exit(2); }
  const T = cleanPdfText(fs.readFileSync(pdfTxt, 'utf8'));
  const oca = ocaMap(T);
  const bi = process.argv.indexOf('--base');
  const base = JSON.parse(fs.readFileSync(bi > 0 ? process.argv[bi + 1] : BASE_PATH, 'utf8'));
  if (bi > 0 && write) { console.error('--base is for checking an old revision; it cannot be combined with --write'); process.exit(2); }
  const pairs = walk(base, [], []);

  const rows = [], notInSource = [];
  const seen = new Set();
  for (const [segs, value] of pairs) {
    const key = keyOf(segs);
    if (key.startsWith('_') || segs.some(s => typeof s === 'string' && s.startsWith('_'))) continue;
    if (/\.label$/.test(key)) continue;
    if (value.startsWith('@@')) continue;               // reference to another key
    const ref = oca[key];
    if (!ref) { notInSource.push({ key, ours: value }); continue; }
    seen.add(key);
    let status = classify(value, ref.text);
    let note = ref.note || '';
    if (status !== 'matches' && status !== 'punctuation only' && JUDGEMENT[key]) {
      status = JUDGEMENT[key].status;
      note = [note, JUDGEMENT[key].note].filter(Boolean).join('; ');
    }
    const diff = status === 'matches' ? null : wordDiff(wordsOf(value), wordsOf(ref.text));
    rows.push({ key, segs, ours: value, oca: ref.text, page: ref.page, status, note, diff,
      commit: status === 'matches' ? '' : introducingCommit(value) });
  }
  const missing = Object.keys(oca).filter(k => !seen.has(k));
  if (missing.length) { console.error('OCA keys with no base value:', missing); process.exit(1); }

  for (const r of rows) {
    if (r.status === 'matches') continue;
    console.log(`\n== ${r.key}  [${r.status}]  ${r.commit}`);
    console.log(renderDiff(r.diff));
  }
  const tally = rows.reduce((t, r) => (t[r.status] = (t[r.status] || 0) + 1, t), {});
  console.log('\n', tally, 'not in source:', notInSource.length);

  if (write) {
    writeFixture(rows);
    writeReport(rows, notInSource, tally, overlayOverrides(oca));
    console.log('wrote', path.relative(ROOT, FIXTURE_PATH), 'and', path.relative(ROOT, REPORT_PATH));
  }
}

function renderDiff(d) {
  // ours → OCA:  [-ours-] {+OCA+}
  const out = [];
  for (const x of d) {
    if (x.op === '=') out.push(x.w);
    else if (x.op === '-') out.push(`[-${x.w}-]`);
    else out.push(`{+${x.w}+}`);
  }
  return out.join(' ').replace(/-\] \[-/g, ' ').replace(/\+\} \{\+/g, ' ');
}

function writeFixture(rows) {
  const fixture = {
    _source: 'The Office of Vespers, OCA (Horologion rubrics), pages dated 2021-11-19. ' +
      '© 2021 The Orthodox Church in America; duplicated for liturgical use. Extracted with ' +
      '`pdftotext -layout` by scripts/vespers-base-vs-oca.js.',
    _howTo: 'status "matches" is pinned exactly, "punctuation only" word-for-word. To change a pinned ' +
      'key\'s wording for a parish, add a variant to fixed-texts/variant-library/, not the base. ' +
      'Report: docs/vespers-base-vs-oca-office.md',
    keys: {},
  };
  for (const r of rows) {
    fixture.keys[r.key] = { path: r.segs, status: r.status, page: String(r.page), oca: r.oca,
      ...(r.note ? { note: r.note } : {}) };
  }
  fs.mkdirSync(path.dirname(FIXTURE_PATH), { recursive: true });
  fs.writeFileSync(FIXTURE_PATH, JSON.stringify(fixture, null, 2) + '\n');
}

// Translation overlays that replace an Office-printed Vespers key.
function overlayOverrides(oca) {
  const dir = path.join(ROOT, 'fixed-texts', 'translations');
  const ocaChain = new Set(['oca']);
  for (let grew = true; grew;) {                     // overlays the default "oca" stack pulls in
    grew = false;
    for (const id of fs.readdirSync(dir)) {
      const mf = path.join(dir, id, 'manifest.json');
      if (!fs.existsSync(mf)) continue;
      for (const p of JSON.parse(fs.readFileSync(mf, 'utf8')).extends || []) {
        if (ocaChain.has(id) && !ocaChain.has(p)) { ocaChain.add(p); grew = true; }
      }
    }
  }
  const out = [];
  for (const id of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, id, 'vespers-fixed.json');
    if (!fs.existsSync(f)) continue;
    for (const [segs, value] of walk(JSON.parse(fs.readFileSync(f, 'utf8')), [], [])) {
      const key = keyOf(segs);
      if (!oca[key]) continue;
      out.push({ id, key, value, oca: oca[key].text, status: classify(value, oca[key].text), inOcaStack: ocaChain.has(id) });
    }
  }
  return out;
}

const md = s => String(s).replace(/\|/g, '\\|').replace(/\n+/g, ' / ');

function writeReport(rows, notInSource, tally, overrides) {
  const order = ['wrong text', 'different translation', 'punctuation only', 'matches'];
  const sorted = rows.slice().sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const L = [];
  L.push('# Vespers base texts vs the OCA *Office of Vespers*', '');
  L.push('Generated by `node scripts/vespers-base-vs-oca.js <pdftotext output> --write` on 2026-12-10.');
  L.push('Source: *The Office of Vespers*, OCA, pages dated 2021-11-19 (`office-vespers.pdf`), ' +
    'extracted with `pdftotext -layout`, line-end hyphens rejoined.', '');
  L.push('**Method.** Each key in `fixed-texts/vespers-fixed.json` that the Office prints is compared as a ' +
    'normalised word diff (case and punctuation folded, curly quotes straightened). Status:');
  L.push('- **matches** — identical after whitespace and quote folding. Pinned exactly by ' +
    '`test/contracts/vespers-base-oca-pin.test.js`.');
  L.push('- **punctuation only** — the same words in the same order. Pinned word-for-word.');
  L.push('- **different translation** — the same passage in other words. Not pinned; listed for a decision.');
  L.push('- **wrong text** — under a quarter of the words shared (a different passage). Not pinned; listed for a decision.');
  L.push('', 'Editorial reconstructions of the OCA side (e.g. "(thrice)" written out) are in the Notes column. ' +
    'The commit column is the oldest commit whose diff added today\'s exact value (`git log -S`).', '');
  L.push(`**Tally:** ${order.map(s => `${tally[s] || 0} ${s}`).join(', ')}; ` +
    `${notInSource.length} keys the Office does not print (listed at the end).`, '');

  L.push('**Validation.** Run against `183e79f` (`--base <file>`), the same check reports ' +
    '`lordICall.psalmVerses.psalm140.text` and `psalm141.text` as *different translation* (the Septuagint ' +
    'psalter that commit put in the base). `0948621` restored the OCA wording, so today they match and are pinned. ' +
    'No other base key has been swapped away from the Office.', '');
  L.push('## Divergences', '');
  const divergent = sorted.filter(r => r.status !== 'matches');
  if (!divergent.length) {
    L.push('None: every base key the Office prints matches it.', '');
  } else {
    L.push('Diff notation, ours → OCA: `[-our words-]` `{+OCA words+}`.', '');
    L.push('| Key | Status | OCA text | Our text | Word diff | Introduced by | Notes |');
    L.push('|---|---|---|---|---|---|---|');
    for (const r of divergent) {
      L.push(`| \`${r.key}\` | ${r.status} | ${md(r.oca)} | ${md(r.ours)} | ${md(renderDiff(r.diff))} | ${md(r.commit || '—')} | ${md(r.note)} |`);
    }
  }
  L.push('Resolved since the first audit (2026-12-09), both moved into the pin set:', '');
  for (const [key, how] of RESOLVED) L.push(`- \`${key}\` — ${how}`);
  L.push('', '## Translation overlays that replace an Office-printed key', '');
  L.push('Not base text, so not pinned. A request with no `?translation=` renders the base alone; the ' +
    '`oca` stack (and stacks that extend it, e.g. Tyler via `dmitri-royster`) also applies the overlays marked "yes".', '');
  L.push('| Overlay | In `oca` stack | Key | OCA text | Overlay text | Status |');
  L.push('|---|---|---|---|---|---|');
  for (const o of overrides) {
    L.push(`| \`${o.id}\` | ${o.inOcaStack ? '**yes**' : 'no'} | \`${o.key}\` | ${md(o.oca.length > 80 ? o.oca.slice(0, 77) + '…' : o.oca)} | ${md(o.value.length > 80 ? o.value.slice(0, 77) + '…' : o.value)} | ${o.status} |`);
  }
  L.push('', '## All compared keys', '');
  L.push('| Key | OCA text | Our text | Introduced by | Status | p. |');
  L.push('|---|---|---|---|---|---|');
  for (const r of rows) {
    const short = s => md(s.length > 140 ? s.slice(0, 137) + '…' : s);
    L.push(`| \`${r.key}\` | ${short(r.oca)} | ${r.status === 'matches' ? '(same)' : short(r.ours)} | ${md(r.commit || '—')} | ${r.status} | ${r.page} |`);
  }
  L.push('', '## Keys the Office of Vespers does not print', '');
  L.push('Not compared — these belong to the Vigil (Litya, Blessing of Loaves, Psalm 33), to seasonal ' +
    'propers, or are variants the Office does not give. They need another OCA source to check.', '');
  for (const n of notInSource) {
    const note = NOT_IN_SOURCE_NOTES[n.key] ? ` — **note:** ${md(NOT_IN_SOURCE_NOTES[n.key])}` : '';
    L.push(`- \`${n.key}\` — ${md(n.ours.length > 90 ? n.ours.slice(0, 87) + '…' : n.ours)}${note}`);
  }
  L.push('');
  fs.writeFileSync(REPORT_PATH, L.join('\n'));
}

if (require.main === module) main();
module.exports = { cleanPdfText, ocaMap };
