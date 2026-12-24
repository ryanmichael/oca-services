#!/usr/bin/env node
'use strict';

/**
 * corpus-run: run THIS checkout's Antiochian converter over the REAL Guide files.
 *
 *   node scripts/antiochian/corpus-run.js                    # every kind, every year
 *   node scripts/antiochian/corpus-run.js --kind VESP        # READ | VESP | ORTHROS | LITART | LITIA | HOURS | PRESAN | VESPLIT | COMPLINE | LCOMPLINE
 *   node scripts/antiochian/corpus-run.js --kind READ --year 2026 --show 5
 *   node scripts/antiochian/corpus-run.js --dir <guide-raw>  # default: see "Where" below
 *   node scripts/antiochian/corpus-run.js --converter <file>  # another converter module
 *        (default: this checkout's scripts/antiochian-convert.js), e.g. a copy
 *        of the pre-GL-152 one, to measure what it leaked
 *
 * WHY. The Vespers and Orthros converters (GL-074, GL-080) passed every
 * synthetic fixture and converted 0 of 97 and 0 of 100 real Saturday and Sunday
 * files at review; GL-060 converted 23 of 57. Each was a send-back and the
 * longest review loops of the week (about 47 h). An agent in a worktree could
 * not see the real files: they are licensed, git-ignored, and live only in the
 * main checkout. This script lets it measure the real corpus before handoff.
 *
 * Where: --dir, else $ANTIOCHIAN_GUIDE_RAW, else the MAIN checkout's
 * local-sources/antiochian/guide-raw (found through git's common dir, so it
 * works from any worktree). The corpus is only READ.
 *
 * NOTHING LICENSED LEAVES THE CORPUS. The converter runs in memory; no output
 * file is written, and this prints only file names, counts, sections covered,
 * and the converter's own error messages (which name a heading or a part,
 * never text). Do not paste converted text anywhere: not in tests, fixtures,
 * commits, handoffs or comments (projects/antiochian-liturgy/CLAUDE.md).
 *
 * SCRIPTURE (GL-152). The readings' words must be the King James Version's,
 * never the Guide's (its Gospel is the RSV). For every READ, ORTHROS, HOURS and PRESAN file
 * that converts, this finds the Guide's own reading paragraphs (those after
 * "The reading from …", up to the next heading) and counts their 8-word runs
 * that appear ANYWHERE in the converted file, leaving out runs the Guide also
 * prints outside its readings and runs the KJV itself has for the file's
 * references (rebuilt from the verse store; the RSV is a revision of the KJV).
 * Counts only, never text.
 * A leak fails the run like a file that does not convert.
 *
 * Exit: 0 every file converted, passed antiochian-check and leaked no Guide
 * reading text, 1 some did not, 2 usage error or no corpus.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const KINDS = ['READ', 'VESP', 'ORTHROS', 'LITART', 'LITIA', 'HOURS', 'PRESAN', 'VESPLIT', 'COMPLINE', 'LCOMPLINE'];
// The kinds whose readings are checked for the Guide's words (GL-152). PRESAN
// (GL-094): its Old Testament lessons and a saint's Epistle and Gospel.
// VESPLIT (GL-154): the Vesperal Liturgy's lessons, Epistle and Gospel.
// COMPLINE (GL-095): the night's Gospel, printed in the SERVICE file (the
// quarter, the run's input, prints none), so that file is the one checked.
// LCOMPLINE (GL-096): Little Compline's Gospel, printed once in the Akathist
// file of Fridays 1-4 (kept on the first Friday only).
const LEAK_KINDS = new Set(['READ', 'ORTHROS', 'HOURS', 'PRESAN', 'VESPLIT', 'COMPLINE', 'LCOMPLINE']);

function die(msg, code = 2) { console.error(`corpus-run: ${msg}`); process.exit(code); }

function corpusDir() {
  if (opt('--dir')) return path.resolve(opt('--dir'));
  if (process.env.ANTIOCHIAN_GUIDE_RAW) return path.resolve(process.env.ANTIOCHIAN_GUIDE_RAW);
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.join(path.dirname(common), 'local-sources', 'antiochian', 'guide-raw');
}

/** The kind a Guide file name declares, or null (PDFs, music, unknown). */
function kindOf(name) {
  if (!/\.rtf$/i.test(name)) return null;
  const base = name.replace(/\.rtf$/i, '');
  // Little Compline of the Lenten evenings (GL-096): the Akathist Fridays, the
  // 5th week's Great Canon, the eve of Lazarus Saturday.
  if (require(path.join(ROOT, 'scripts', 'lib', 'antiochian-little-compline.js')).isLittleComplineName(base)) return 'LCOMPLINE';
  // A night's quarter of the Great Canon (GL-095), run with the Great
  // Compline service file of its folder. The service file alone is no night.
  if (require(path.join(ROOT, 'scripts', 'lib', 'antiochian-compline.js')).isQuarterName(base)) return 'COMPLINE';
  // The Royal Hours of the Nativity and Theophany (GL-087). A named file
  // ("1 Nativity Royal Hours BOTH") is run for its folder's year.
  if (/(^|[\s_-])Royal[\s_-]+Hours([\s_-]|$)/i.test(base)) return 'HOURS';
  if (/\bPRESAN\b/i.test(base)) return 'PRESAN';
  // The Vesperal Liturgy (GL-154): "Vesp LIT", "Vesperal-LIT", before VESP.
  if (/(^|[\s_-])Vesp(?:eral)?[\s_-]+LIT(?:urgy)?([\s_-]|$)/i.test(base)) return 'VESPLIT';
  if (/\bORTHROS\b/i.test(base)) return 'ORTHROS';
  if (/\bLITART\b/i.test(base)) return 'LITART';
  if (/\bLITIA\b/i.test(base)) return 'LITIA';
  if (/\bVESP(ERS)?\b/i.test(base)) return 'VESP';
  if (/\bREAD\b/i.test(base)) return 'READ';
  return null;
}

// ── Scripture leak check (GL-152) ────────────────────────────────────────────

const SHINGLE = 8;          // words in a run
const MIN_WORDS = 20;       // a reading paragraph; the answers ("Glory to Thee, O Lord …") are shorter
const words = t => String(t).toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9']+/g) || [];
const shingles = (t) => {
  const w = words(t), out = new Set();
  for (let i = 0; i + SHINGLE <= w.length; i++) out.add(w.slice(i, i + SHINGLE).join(' '));
  return out;
};

/**
 * The Guide's own reading paragraphs: English, after a "The reading from …"
 * line (bare or "Priest: …"), up to the next centred heading, the answer
 * after the text ("Choir: Glory to Thee …"; Orthros runs on, unheaded, into
 * "Having beheld" and Psalm 50) or a rubric after the text (italic: "If
 * pastors wish …", then a sermon; a list item). `others` is every other
 * paragraph. Read straight from the RTF, not through the converter, so a converter that kept
 * a reading paragraph anywhere is still caught.
 */
function guideReadingParagraphs(buf, readRtf, { emphasisedRubrics = false } = {}) {
  const out = [], others = [];
  let inReading = false, got = 0;
  // Every paragraph, the Arabic column too: Arabic letters make no runs, and
  // the converter never writes that column, so it neither counts nor excuses.
  for (const p of readRtf(buf)) {
    const t = p.text.replace(/^(?:Priest|Deacon|Reader)\s*:\s*/, '');
    const letters = (p.text.match(/\p{L}/gu) || []).length;
    const heading = p.center && (p.underline || (letters >= 3 && !/\p{Ll}/u.test(p.text)));
    // A rubric by the converter's own rule (lineOf): a list item, italic, or wholly in parentheses.
    const rubric = p.list || p.italic || /^\(.*\)$/.test(p.text);
    if (/^The reading (?:is )?from /i.test(t)) { inReading = true; got = 0; }
    // Little Compline (GL-096) sets a centred "**TO BE READ FROM THE HOLY
    // DOORS**" between the announcement and the text: a rubric, not a heading.
    else if (emphasisedRubrics && /^\*\*[^*]+\*\*$/.test(p.text.trim())) { /* the reading goes on */ }
    // Great Compline (GL-095) prints each night's Gospel under its own
    // heading, "MONDAY NIGHT – LUKE …", after the announcement.
    else if (heading && /^(?:MON|TUES|WEDNES|THURS|FRI)DAY NIGHT\s*[-–—]\s*(?:MATTHEW|MARK|LUKE|JOHN)\b/i.test(p.text)) { inReading = true; got = 0; }
    // The Royal Hours (GL-087) print the Gospel's answer as the reader's
    // ("Reader: Glory to Thee, O Lord …"); the verses read after it are the
    // Hour's own (Horologion), not the reading.
    else if (heading || (got && (rubric || /^(?:Choir|People)\s*:/.test(p.text)
      || /^Reader\s*:\s*Glory to Thee\b/i.test(p.text)))) inReading = false;
    // A Presanctified file (GL-094) heads its second lesson with a centred
    // "The Second Reading" (no heading) after the first lesson's text.
    else if (got && p.center) inReading = false;
    else if (inReading && !rubric && words(t).length >= MIN_WORDS) { out.push(t); got++; continue; }
    others.push(t);
  }
  return { readings: out, others };
}

/** Every string in a value, joined. */
const allStrings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (v instanceof Object) Object.values(v).forEach(x => allStrings(x, out));   // arrays too
  return out;
};

/** The KJV words for the readings a file says it holds, rebuilt from the verse store (never read from the file). */
function kjvWordsOf(propers) {
  let kjv;
  try { kjv = require(path.join(ROOT, 'scripts', 'lib', 'kjv.js')); } catch { return []; }   // a converter before GL-152
  const readings = (propers.scripture && propers.scripture.readings) || [];
  return readings.map(r => kjv.versesOf(kjv.parseRef(r.ref, r.book)).map(v => v.text).join(' '));
}

/** { paragraphs, leaked }: the Guide's reading paragraphs, and how many of their runs the file holds. */
function scriptureLeak(buf, propers, readRtf, { alsoPrinted = [], emphasisedRubrics = false } = {}) {
  const { readings: paras, others } = guideReadingParagraphs(buf, readRtf, { emphasisedRubrics });
  // Another Guide file the output also prints (Great Compline's quarter of
  // the canon, GL-095): its paragraphs are the Guide's own liturgical text.
  for (const b of alsoPrinted) others.push(...readRtf(b).map(p => p.text));
  // Excused: a run the Guide also prints outside its readings (a doxology:
  // "of the Father and of the Son and of the Holy Spirit") is its own
  // liturgical text, and a run the KJV itself has for the file's references
  // (the RSV is a revision of the KJV) is the KJV's. A block's own label is
  // not trusted: Guide words labelled "King James Version" are still counted.
  const excused = new Set();
  [...others, ...kjvWordsOf(propers)].forEach(t => shingles(t).forEach(x => excused.add(x)));
  const held = shingles(allStrings({ ...propers, _input: null }).join(' \n '));
  let leaked = 0;
  for (const p of paras) for (const x of shingles(p)) if (!excused.has(x) && held.has(x)) leaked++;
  return { paragraphs: paras.length, leaked };
}

/** A converter error with dates, numbers and file names folded, so like failures group. */
const reasonKey = msg => msg
  .replace(/"[^"]*"/g, '"…"')
  .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '<date>')
  .replace(/\/[^\s;:]+\.(json|rtf)/g, '<file>')
  .replace(/\b\d+\b/g, 'N')
  .slice(0, 160);

function main() {
  const dir = corpusDir();
  if (!fs.existsSync(dir)) die(`no Guide corpus at ${dir} (set --dir or ANTIOCHIAN_GUIDE_RAW). The main checkout holds it in local-sources/antiochian/guide-raw/<year>/.`);
  const want = (opt('--kind', 'all') || 'all').toUpperCase();
  if (want !== 'ALL' && !KINDS.includes(want)) die(`--kind must be one of ${KINDS.join(', ')} or all`);
  const years = opt('--year') ? [opt('--year')] : fs.readdirSync(dir).filter(y => /^\d{4}$/.test(y)).sort();
  const show = Number(opt('--show', 3));

  // THIS checkout's converter (the branch under test), not the main checkout's.
  const converter = require(path.resolve(opt('--converter', path.join(ROOT, 'scripts', 'antiochian-convert.js'))));
  const { toPropers, provenance } = converter;
  // The weekday template (GL-086), as the converter's CLI reads it; a
  // converter from before GL-086 has none and ignores the option.
  const weekdayTemplate = converter.loadWeekdayTemplate ? converter.loadWeekdayTemplate() : null;
  const { checkPropers } = require(path.join(ROOT, 'scripts', 'antiochian-check.js'));
  const { readRtf } = require(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs.js'));
  const leak = { files: 0, withReadings: 0, paragraphs: 0, leakingFiles: [], runs: 0, kinds: new Set() };

  const tally = new Map(); // `${kind} ${lang}` -> { ok, fail }
  const reasons = new Map(); // `${kind}: ${reasonKey}` -> { first, files }
  const undated = []; // named feast files (no date in the name): need --date, not a converter defect
  const eveRuns = []; // GL-153: a Lord's-feast Eve's Vespers, run for its next weekend Eve
  let total = 0;
  for (const year of years) {
    const ydir = path.join(dir, year);
    if (!fs.existsSync(ydir)) continue;
    // Little Compline (GL-096): the Akathist file of Fridays 1-4 is run once
    // per Friday (one order file each), so it counts four times.
    const LC = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-little-compline.js'));
    const entries = fs.readdirSync(ydir).sort().flatMap(n => (kindOf(n) === 'LCOMPLINE' ? LC.runsFor(n) : [{}]).map(run => [n, run]));
    for (const [name, run] of entries) {
      const label = `${name}${run.friday ? ` (Friday ${run.friday})` : ''}`;
      const kind = kindOf(name);
      if (!kind || (want !== 'ALL' && kind !== want)) continue;
      total++;
      // (A quarter of the Great Canon, GL-095, is named "Bilingual_Canon_…".)
      const lang = (kind === 'COMPLINE' ? /(^|[\s_-])Bilingual([\s_-]|$)/i : /\bBilingual\b/i).test(name) ? 'bilingual' : 'english';
      const key = `${kind} ${lang}`;
      if (!tally.has(key)) tally.set(key, { ok: 0, fail: 0 });
      const file = path.join(ydir, name);
      try {
        const record = provenance(file, { noProvenance: !fs.existsSync(`${file}.headers`) && !fs.existsSync(`${file}.meta.json`) });
        // A Vespers file named for the Eve of the Nativity or Theophany with no
        // year (GL-153) serves only a Saturday or Sunday Eve: run it for the
        // first one from its folder's year (a converter before GL-153 has no
        // weekendEveDate, and gets the year as before).
        const eveDate = converter.weekendEveDate ? converter.weekendEveDate(name, Number(year)) : null;
        if (eveDate) eveRuns.push(`${year}/${name} → ${eveDate}`);
        // Great Compline (GL-095): the quarter reads the folder's service file.
        const compline = kind === 'COMPLINE' ? require(path.join(ROOT, 'scripts', 'lib', 'antiochian-compline.js')) : null;
        const serviceFile = compline ? compline.serviceFileBeside(file) : null;
        if (compline && !serviceFile) throw new Error('no Great Compline service file in the folder');
        const service = serviceFile ? { rtf: fs.readFileSync(serviceFile), name: path.basename(serviceFile) } : null;
        const propers = toPropers(fs.readFileSync(file), name, eveDate
          ? { date: eveDate, input: record, weekdayTemplate }
          : { year: Number(year), input: record, weekdayTemplate, ...(service ? { service } : {}), ...run });
        const check = checkPropers(propers);
        if (check.errors.length) throw new Error(`antiochian-check: ${check.errors.join('; ')}`);
        // A weekend Eve's Vespers prints the Epistle and Gospel (GL-153): checked
        // too (only that file carries `eve`).
        if (LEAK_KINDS.has(kind) || propers.eve) {
          const l = service
            ? scriptureLeak(service.rtf, propers, readRtf, { alsoPrinted: [fs.readFileSync(file)] })
            : scriptureLeak(fs.readFileSync(file), propers, readRtf, { emphasisedRubrics: kind === 'LCOMPLINE' });
          leak.files++;
          leak.kinds.add(kind);
          if (l.paragraphs) leak.withReadings++;
          leak.paragraphs += l.paragraphs;
          if (l.leaked) { leak.leakingFiles.push(`${year}/${name}`); leak.runs += l.leaked; }
        }
        tally.get(key).ok++;
      } catch (err) {
        const msg = String(err.message || err);
        if (/carries no date: pass --date/.test(msg)) { undated.push(`${year}/${name}`); total--; continue; }
        tally.get(key).fail++;
        const r = `${kind}: ${reasonKey(msg)}`;
        if (!reasons.has(r)) reasons.set(r, { first: msg, files: [] });
        reasons.get(r).files.push(`${year}/${label}`);
      }
    }
  }
  if (!total) die(`no ${want === 'ALL' ? '' : `${want} `}RTF files under ${dir} for ${years.join(', ') || 'any year'}.`);

  console.log(`corpus: ${dir} (${years.join(', ')})`);
  if (converter.loadWeekdayTemplate) console.log(`weekday template (GL-086): ${weekdayTemplate ? converter.weekdayTemplatePath() : 'none (node scripts/antiochian/weekday-liturgy.js writes it)'}`);
  const byKind = new Map();
  for (const [key, t] of [...tally].sort()) {
    const [kind, lang] = key.split(' ');
    if (!byKind.has(kind)) byKind.set(kind, { ok: 0, n: 0, parts: [] });
    const k = byKind.get(kind);
    k.ok += t.ok; k.n += t.ok + t.fail; k.parts.push(`${lang} ${t.ok}/${t.ok + t.fail}`);
  }
  console.log('\n## corpus-run (paste into the handoff)\n');
  for (const [kind, k] of byKind) console.log(`- ${kind}: ${k.ok}/${k.n} converted and checked (${k.parts.join(', ')})`);
  if (undated.length) console.log(`- not run: ${undated.length} named feast file(s) with no date in the name (the converter needs --date for those)`);
  if (eveRuns.length) console.log(`- run for the next weekend Eve of the Nativity or Theophany (GL-153): ${eveRuns.length} file(s): ${eveRuns.join('; ')}`);
  if (leak.files) {
    console.log(`- scripture (GL-152): ${leak.leakingFiles.length}/${leak.files} converted ${['READ', 'ORTHROS', ...['HOURS', 'PRESAN', 'VESP', 'VESPLIT', 'COMPLINE', 'LCOMPLINE'].filter(k => leak.kinds.has(k))].join('/')} files hold the Guide's reading text `
      + `(${leak.runs} ${SHINGLE}-word runs; ${leak.paragraphs} Guide reading paragraphs found in ${leak.withReadings} files)`);
    for (const f of leak.leakingFiles.slice(0, show)) console.log(`    ${f}`);
  }
  const failed = [...reasons].sort((a, b) => b[1].files.length - a[1].files.length);
  if (failed.length) {
    console.log('\nFailures, grouped by the converter\'s message (headings and parts only):');
    for (const [r, { first, files }] of failed) {
      console.log(`- ${files.length} x ${r}`);
      console.log(`    e.g. ${first.slice(0, 200)}`);
      for (const f of files.slice(0, show)) console.log(`    ${f}`);
    }
  }
  return failed.length || leak.leakingFiles.length ? 1 : 0;
}

// The leak check is exported for its contract (test/contracts/antiochian-scripture-kjv.test.js).
module.exports = { scriptureLeak, guideReadingParagraphs, kindOf };

if (require.main === module) {
  try { process.exitCode = main(); } catch (err) { console.error(`corpus-run: ${err.stack || err}`); process.exitCode = 2; }
}
