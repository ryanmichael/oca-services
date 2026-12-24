'use strict';

// Which TRANSLATION a sung text came from — as opposed to which BOOK.
//
// `block.source` says octoechos / menaion / triodion: the book. It says nothing
// about whose English it is, and the two are independent. On 2026-10-04 the
// seven Resurrection stichera were the OCA Obikhod's English while St
// Hierotheus's three were st-sergius.org's, and a parishioner heard the seam
// before any check did.
//
// The existing `provenance` field on a block is NOT a reliable answer. It reads
// only the first DB row of the slot and maps everything that is not stSergius to
// 'OCA', so all 1,052 lambertsen rows and 353 raphaela rows report as OCA, and
// the weekday Octoechos (whose nodes carry `_source: 'stSergius'`) does too.
// This module resolves the real translation from the stored text instead, which
// is why the rule that uses it does not trust `block.provenance`.
//
// Ground truth has two homes:
//   * `stichera.source` in the DB — menaion/saint texts
//   * `_source` on a day-node in variable-sources/octoechos.json — the weekday
//     cycle is st-sergius.org; the Saturday/Sunday nodes carry no tag and are
//     the OCA Obikhod.

const path = require('path');
const fs   = require('fs');

// A translation FAMILY. Rows differing only in which OCA artifact they were
// transcribed from are one family — the question is whether a service mixes
// translations a singer would hear, not where a file came from.
const FAMILY = {
  'oca-menaion':   'oca',
  'oca-feast':     'oca',
  'tyler-booklet': 'oca',   // the parish booklet IS the OCA text: measured
                            // 96.6%–100% against files.oca.org across 5 services
                            // (2026-10-04, and liturgies 09-13/09-20/09-27)
  'lambertsen':    'lambertsen',
  'stSergius':     'stsergius',
  // The General Menaion's category stand-ins (250 rows, every one of them
  // `stSergius-general`). Unmapped until 2026-10-29, so familyOf() returned
  // 'unknown' for all of them and the book was unattributable anywhere in the
  // corpus. It stayed invisible because the fallback only fires where a saint
  // has no service of his own; tagging the angelic commemorations routed four
  // blocks through it on 7-12, which is how it surfaced.
  //
  // Its OWN family, not folded into 'stsergius'. The assembler already names
  // it separately on the aposticha path (menaionProvenance = 'St. Sergius
  // (General)') and the sweep already counts the pair as distinct, so merging
  // them here would contradict both. A category stand-in addressed to "O holy
  // one" is also not the same artifact as that saint's own translated service.
  'stSergius-general': 'stsergius-general',
  'raphaela':      'raphaela',
  // The parish's weekday book. A distinct translation, NOT an OCA artifact:
  // giving it the 'oca' family would make a weekday service mixing it with an
  // OCA Menaion saint look single-translation when it is two books. That
  // pairing IS what the parish sings, but D23 should still say so plainly.
  'mtMaryDailyOctoechos': 'mtmary',
  // The Sunday Beatitudes of all eight tones, from saintjonah.org's Octoechos
  // Beatitude Verses. Its OWN family, not folded into 'lambertsen': a
  // different artifact, and the detector's job is to report the seam, not to
  // decide the two are close enough.
  //
  // Unmapped until 2026-11-02, and the miss was worse than 'unknown' would
  // have been — the tag lives on a bare `source` key, which the index walker
  // below did not read, so every one of these texts inherited the file's
  // no-tag default and reported as 'oca'. The whole resurrectional half of
  // every Sunday's Third Antiphon was laundered into the OCA family, which is
  // exactly why nothing flagged the 2026-11-01 mix a reader heard aloud.
  'htm-octoechos-sunday-beatitudes': 'htm',
  // The `troparia` table's tt rows: OCA Menaion troparia/kontakia whose yy
  // text scripts/yy-to-tt.js converted to thee/thy. The REGISTER is
  // algorithmic; the TRANSLATION is OCA's. The variant library already says
  // so row by row ("oca.db troparia.id=4213 (oca-menaion) and 40827
  // (algorithmic-yy2tt)", translation_family oca-menaion). Mapped 2026-12-18
  // (GL-009) when the troparia table was first indexed.
  'algorithmic-yy2tt': 'oca',
  // St John of Damascus's own troparion and kontakion (comm 2471), taken
  // from Menologion 2.0 at the Tyler parish's request (cc29e19; the parish
  // packets print "Translation: Menologion 2.0"). Its OWN family: it is not
  // an OCA text, and before GL-009 it reported as 'OCA' on every Tyler
  // Liturgy, where it is the troparion of the temple.
  'menologion-2.0': 'menologion',
};

const LABEL = {
  oca:        'OCA',
  lambertsen: 'Lambertsen',
  stsergius:  'St. Sergius',
  // Matches the string the assembler already uses on the aposticha path, so
  // the two routes name the same book the same way.
  'stsergius-general': 'St. Sergius (General)',
  raphaela:   'Myrrh-bearers (Raphaela)',
  mtmary:     'Daily Octoechos',
  htm:        'Holy Transfiguration Monastery',
  menologion: 'Menologion 2.0',
  unknown:    'unknown',
};

/** `oca-packet-2026-0919` and friends are OCA; anything unmapped is unknown. */
function familyOf(dbSource) {
  if (!dbSource) return 'unknown';
  if (FAMILY[dbSource]) return FAMILY[dbSource];
  if (/^oca[-_]/i.test(dbSource)) return 'oca';
  return 'unknown';
}

/** The DB's `source` column is a controlled vocabulary, so `familyOf` can match
 *  it exactly. A variable-source file's `_meta._source` is freeform prose
 *  written by whoever ingested it — "Matins: St-Sergius Emenaion 11-01.pdf",
 *  "OCA service texts 2025-0806-texts-tt.docx". Attribute those by pattern.
 *  Checked most-specific first; an unrecognised string stays 'unknown' rather
 *  than guessing, because a wrong attribution hides a mix. */
function familyOfProse(prose) {
  const t = String(prose || '');
  if (!t.trim()) return 'unknown';
  if (FAMILY[t]) return FAMILY[t];                 // some files use a DB-style tag
  if (/lambertsen/i.test(t))                 return 'lambertsen';
  if (/raphaela/i.test(t))                   return 'raphaela';
  if (/st[-_\s]*sergius/i.test(t))           return 'stsergius';
  if (/\b(htm|holy\s+transfiguration)\b/i.test(t)) return 'htm';
  if (/\boca\b/i.test(t))                    return 'oca';
  return 'unknown';
}

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

let _index = null;

/**
 * text -> family, built once from both ground-truth homes.
 *
 * Matching on text rather than on a key because a rendered Menaion block carries
 * `auto.<date>.lordICall`, not a row id — the text is the only thing that
 * travels intact from the row to the block.
 */
function index(opts = {}) {
  if (_index && !opts.force) return _index;
  const ROOT = path.resolve(__dirname, '..', '..');
  const map = new Map();

  // A node's provenance tag governs the hymns beneath it. BOTH spellings are
  // read: `_source` is the convention, but the Sunday Beatitudes nodes tag
  // themselves with a bare `source`, and reading only `_source` meant those
  // eight nodes silently inherited the file default and reported as OCA.
  // `resolve` maps a tag to a family; non-clobbering so an earlier, more
  // specific attribution wins.
  const walkTagged = (node, inherited, resolve) => {
    if (!node || typeof node !== 'object') return;
    const tag = (typeof node._source === 'string' && node._source)
      || (typeof node.source === 'string' && node.source)
      || inherited;
    if (typeof node.text === 'string' && node.text.trim()) {
      const fam = resolve(tag);
      if (!map.has(norm(node.text))) map.set(norm(node.text), fam);
      // Some books print the genre heading INSIDE the text ("Theotokion: O
      // Bride of God…"). The Beatitudes blend lifts that prefix into the
      // block's label before rendering, so the rendered text no longer matches
      // the stored text and the hymn came back 'unknown' — 3 of the 4
      // Unmercenaries troparia attributed on 2026-11-01, not 4. Index the
      // stripped form too, mirroring the same strip in
      // sources/beatitudes.js loadBlendParts().
      const stripped = node.text.replace(
        /^(Theotokion|Stavrotheotokion|Triadicon|Martyricon)\s*[:\u2014-]\s*/i, '');
      if (stripped !== node.text && stripped.trim() && !map.has(norm(stripped))) {
        map.set(norm(stripped), fam);
      }
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === '_source' || k === 'source' || k === 'text') continue;
      if (Array.isArray(v)) v.forEach(x => walkTagged(x, tag, resolve));
      else if (v && typeof v === 'object') walkTagged(v, tag, resolve);
    }
  };

  // 1. Octoechos. No tag on a node means the OCA Obikhod — the file's own
  //    convention.
  try {
    const octo = require(path.join(ROOT, 'variable-sources', 'octoechos.json'));
    walkTagged(octo, 'oca-menaion', familyOf);
  } catch (_) { /* a missing source file is not a finding */ }

  // 1a. Octoechos OVERLAYS (variable-sources/octoechos-<stack>.json). These
  //     cascade onto the base for a parish that selects the stack
  //     (server-lib/sources/octoechos-overlay.js), so the text that reaches the
  //     page is NOT the base text this index just walked — and an overlay hymn
  //     was therefore 'unknown', then DEFAULTED to 'OCA' by api-service.js.
  //     Same shape of hole as the variant library below. Indexed AFTER the base
  //     and non-clobbering, so the base attribution wins on a text collision.
  //
  //     `_meta._translationFamily` is read first and is the preferred form;
  //     the prose `_meta._source` is only a fallback. octoechos-myrrhbearers
  //     tags itself with a bare URL, which no prose rule can attribute, so it
  //     reads 'unknown' — honest, and it surfaces the gap instead of guessing.
  try {
    const fs = require('fs');
    const dir = path.join(ROOT, 'variable-sources');
    for (const f of fs.readdirSync(dir)) {
      const m = /^octoechos-(.+)\.json$/.exec(f);
      if (!m) continue;
      let data;
      try { data = require(path.join(dir, f)); } catch (_) { continue; }
      const declared = data?._meta?._translationFamily;
      const tag = declared || data?._meta?._source || '';
      const resolve = declared ? familyOf : familyOfProse;
      walkTagged(data, tag, resolve);
    }
  } catch (_) { /* no overlays is not a finding */ }

  // 1b. Menaion day-files and feast-canons. Never indexed before 2026-11-02, so
  //     every canon-ode troparion in the corpus was 'unknown' — including the
  //     four the Beatitudes blend pulls into the Third Antiphon on a saint's
  //     Sunday. Indexed BEFORE the DB below, which uses a plain `set` and so
  //     still wins on a text collision: the DB's controlled vocabulary is the
  //     better attribution than a file's freeform prose.
  //     An untagged file stays 'unknown' here — unlike the Octoechos there is
  //     no file-wide default that would be honest to assume.
  for (const sub of ['menaion', 'feast-canons']) {
    const dir = path.join(ROOT, 'variable-sources', sub);
    let files = [];
    try { files = require('fs').readdirSync(dir).filter(f => f.endsWith('.json')); }
    catch (_) { continue; }
    for (const f of files) {
      try {
        const data = require(path.join(dir, f));
        walkTagged(data, data?._meta?._source || '', familyOfProse);
      } catch (_) { /* one unreadable day-file is not a finding */ }
    }
  }

  // 1b'. Parish service sets (variable-sources/menaion-service-sets.json). A
  //     set's INLINE hymns replace the day's Menaion wholesale for the parish
  //     that picks it, so — like the variant library below — the rendered text
  //     is one this index never saw. Each inline entry carries its own
  //     controlled-vocabulary `source`; an entry without one stays 'unknown'.
  //     Found 2026-11-30 authoring Tyler's 12-04 patronal set.
  try {
    const sets = require(path.join(ROOT, 'variable-sources', 'menaion-service-sets.json'));
    for (const [k, v] of Object.entries(sets)) {
      if (!k.startsWith('_')) walkTagged(v, '', familyOf);
    }
  } catch (_) { /* no service-set file is not a finding */ }
  // 1c. The variant library. A parish pick REPLACES a DB row's text at render
  //     time (server-lib/sources/menaion-overrides.js), so the text that
  //     reaches the page is one this index had never seen: every parish
  //     variant came back 'unknown' and was then DEFAULTED to 'OCA' by
  //     api-service.js. Tyler's 2026-10-08 `expelled-heretics` pick had been
  //     invisible here since the day it shipped; authoring the 11-08 Archangel
  //     variants made it seven more and surfaced it.
  //
  //     Attribution is EXPLICIT — `_provenance.translation_family` — falling
  //     back to the citation prose only when the field is absent. Inferring a
  //     family from freeform prose is what laundered the HTM Beatitudes into
  //     the OCA family (see 'htm-octoechos-sunday-beatitudes' above), so a
  //     variant that does not declare one stays 'unknown' rather than guessing.
  //     Non-clobbering, and placed before the DB so a controlled-vocabulary
  //     `stichera.source` still wins on any text collision.
  try {
    const fs = require('fs');
    const dir = path.join(ROOT, 'fixed-texts', 'variant-library');
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
      let doc;
      try { doc = require(path.join(dir, f)); } catch (_) { continue; }
      for (const v of (doc.variants || [])) {
        const text = typeof v.value === 'string' ? v.value
                   : (v.value && typeof v.value.text === 'string' ? v.value.text : null);
        if (!text || !text.trim()) continue;
        const declared = v._provenance && v._provenance.translation_family;
        const fam = declared ? familyOf(declared)
                             : familyOfProse(v._provenance && v._provenance.source_citation);
        if (!map.has(norm(text))) map.set(norm(text), fam);
      }
    }
  } catch (_) { /* no variant library is not a finding */ }

  // 2. The stichera table. The project opens SQLite through node:sqlite, not
  // better-sqlite3 — an earlier draft of this file required the latter, the
  // catch swallowed "Cannot find module", and the index silently covered only
  // the Octoechos: 1,587 texts instead of 5,000+, with zero lambertsen or
  // raphaela rows. A detector missing two of the four translations would have
  // reported the corpus far cleaner than it is, so the failure is recorded on
  // the index now rather than hidden.
  let dbRows = 0, dbError = null;
  const patterns = [];
  try {
    const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
    const db = openDb();
    if (!db) throw new Error('openDb() returned null — storage/oca.db missing');
    // 2a. The General Menaion, indexed FIRST so a saint's own stichera win on
    // a text collision — the specific service is the better attribution than
    // the category stand-in. Added 2026-10-29: this table was never indexed,
    // so every one of its 250 rows was unattributable and the fallback showed
    // up as "unresolved" wherever it fired. Same shape as the better-sqlite3
    // failure recorded above — the index was missing a whole book, and a
    // missing book reads as a cleaner corpus than we have.
    // A row holding "(name)" never reaches the page as stored: the fallback
    // puts the saint's name in (general-menaion.js). Those rows are also kept
    // as patterns, the placeholder matching any name, so a sung fallback hymn
    // resolves to its book. Without them a set with the name in every
    // sticheron (maidenMartyr: "O glorious martyr (name)") read "unresolved",
    // and the provenance check counted GL-137's switch of a woman martyr to
    // that set as a regression.
    const { NAME_PLACEHOLDER } = require(path.join(ROOT, 'server-lib', 'sources', 'general-menaion'));
    const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const r of db.prepare('SELECT text, source FROM general_menaion').all()) {
      if (!r?.text) continue;
      map.set(norm(r.text), familyOf(r.source)); dbRows++;
      const parts = norm(r.text).split(new RegExp(NAME_PLACEHOLDER.source, 'gi'));
      if (parts.length > 1) {
        patterns.push({ re: new RegExp(`^${parts.map(escape).join('.+?')}$`), fam: familyOf(r.source) });
      }
    }
    for (const r of db.prepare('SELECT text, source FROM stichera').all()) {
      if (r && r.text) { map.set(norm(r.text), familyOf(r.source)); dbRows++; }
    }
    db.close();
  } catch (err) { dbError = err.message; }

  // 3. The parish Raphaela layer (variable-sources/parish-texts/), the corpus
  // text a parish with menaion.textSource = raphaela hears in place of a base
  // row. Not in the DB, so without this the provenance sweep read ~800 sung
  // Raphaela hymns as unresolved on 2026-11-20. Indexed only where no DB text
  // already claims the string.
  try {
    const f = path.join(ROOT, 'variable-sources', 'parish-texts', 'raphaela-menaion.json');
    for (const e of JSON.parse(fs.readFileSync(f, 'utf8')).entries || []) {
      const t = e?.value?.text;
      if (t && !map.has(norm(t))) map.set(norm(t), 'raphaela');
    }
  } catch (_) { /* no layer is not a finding */ }

  // 4. The troparia table — every Menaion troparion and kontakion the Liturgy
  //    sings (and Vespers' dismissal troparia). Never indexed before
  //    2026-12-18 (GL-009), so 1,264 sung Liturgy blocks a year resolved
  //    'unknown' and api-liturgy.js DEFAULTED each one to 'OCA' — including
  //    the patron's Menologion 2.0 troparion at every Tyler Liturgy.
  //
  //    Indexed LAST and non-clobbering, so no text attributed by any source
  //    above changes family; only texts nothing held before gain one.
  //    Each row is indexed as stored AND as rendered: getMenaionDay() splits a
  //    leading melody cue — `(Podoben: "…")`, `(Original Melody)`, `(For when
  //    …)` — off the text before it reaches a block (sources/menaion.js
  //    splitPodoben), so the stored form alone would miss ~10% of them.
  try {
    const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
    const { splitPodoben } = require(path.join(ROOT, 'server-lib', 'sources', 'menaion'));
    const db = openDb();
    if (db) {
      for (const r of db.prepare('SELECT text, source FROM troparia').all()) {
        if (!r || !r.text) continue;
        const fam = familyOf(r.source);
        for (const t of new Set([r.text, splitPodoben({ text: r.text }).text])) {
          if (t && t.trim() && !map.has(norm(t))) map.set(norm(t), fam);
        }
        dbRows++;
      }
      db.close();
    }
  } catch (err) { dbError = dbError || err.message; }

  // 5. The Liturgy's propers files — the Great Feasts' own troparia/kontakia,
  //    the Pentecostarion Sundays', co-celebrated saints', the Liturgy
  //    defaults. Never indexed before 2026-12-18 (GL-009). Each file states its
  //    translation once, in `_meta` ("OCA Department of Liturgical Music and
  //    Translations service texts…"); a node's own `_source` still wins (the
  //    Pentecostarion Beatitudes are tagged stSergius-pentecostarion and read
  //    as St. Sergius, not as the file's OCA).
  //
  //    Strictly non-clobbering, even over an 'unknown' placeholder: a text an
  //    earlier file holds WITHOUT attribution is undetermined, and a file-wide
  //    citation is not enough to overrule it. That keeps the 08-16 Image
  //    troparion — in cocelebrated-overlays (OCA) and in menaion/august-16
  //    (untagged, "the Sergius source") — at 'unknown' rather than OCA.
  //    `ikos` values are bare strings, not `text` nodes, so the Lash ikoi the
  //    Pentecostarion file mentions are never attributed by its OCA citation.
  const PROPERS_FILES = ['great-feast-variants.json', 'great-feasts-liturgy.json',
                         'pentecostarion-sunday-overrides.json', 'cocelebrated-overlays.json',
                         'liturgy-defaults.json'];
  for (const f of PROPERS_FILES) {
    let data;
    try { data = require(path.join(ROOT, 'variable-sources', f)); } catch (_) { continue; }
    const meta = data?._meta || {};
    const tag  = meta._source || meta.source || meta.translation || '';
    for (const [k, v] of Object.entries(data)) {
      if (k === '_meta' || !v || typeof v !== 'object') continue;
      walkTagged(v, tag, familyOfProse);
    }
  }

  // 6. The committed parish overlays of those same files. A parish's own
  //    wording of a feast hymn is in no base table, so without this it reads
  //    'unknown' and is labelled OCA by default. Attributed by the NODE's
  //    `_source` alone: an overlay mixes the sheets' translations, so it has no
  //    file-wide one, and a node that names none stays 'unknown'.
  const overlayRoot = path.join(ROOT, 'variable-sources', 'translations');
  for (const id of fs.existsSync(overlayRoot) ? fs.readdirSync(overlayRoot) : []) {
    for (const f of PROPERS_FILES) {
      let data;
      try { data = JSON.parse(fs.readFileSync(path.join(overlayRoot, id, f), 'utf8')); } catch (_) { continue; }
      for (const [k, v] of Object.entries(data)) {
        if (k !== '_meta' && v && typeof v === 'object') walkTagged(v, '', familyOfProse);
      }
    }
  }

  map._dbRows  = dbRows;
  map._dbError = dbError;
  map._patterns = patterns;
  _index = map;
  return map;
}

/** The translation family of a rendered hymn, or 'unknown'. */
function familyOfText(text) {
  const idx = index();
  const t = norm(text);
  const exact = idx.get(t);
  if (exact) return exact;
  // A General Menaion row with the saint's name put in (see index()).
  const hit = idx._patterns.find(p => p.re.test(t));
  return hit ? hit.fam : 'unknown';
}

module.exports = { FAMILY, LABEL, familyOf, familyOfProse, familyOfText, index, norm };
