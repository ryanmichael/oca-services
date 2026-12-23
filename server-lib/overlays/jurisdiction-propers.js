'use strict';

// Jurisdiction propers.
//
// A jurisdiction's own text for a date's VARIABLE sections (troparia, kontakia,
// prokeimenon, readings, dismissal), swapped in whole-section. The overlay
// cascade cannot do this: it is fixed-texts-scoped, and these texts live in
// variable-sources / oca.db.
//
// The first source (AOCANA's Online Liturgical Guide) carries Holy
// Transfiguration Monastery texts: we may use and store them, never put them
// in git (projects/antiochian-liturgy/CLAUDE.md). So the files live in one of
// two places, both laid out `<jurisdiction>/<service>/<YYYY-MM-DD>.json`:
//
//   local-sources/            git-ignored; a dev checkout only (it never
//                             ships). Served to every request, as before.
//   JURISDICTION_PROPERS_DIR  the private store on a deployed server: the
//                             Railway volume, /data/jurisdiction-propers
//                             (GL-056 ruling; provisioning is GL-121).
//                             Its fixed-texts/<overlay-id>/ holds licensed
//                             FIXED texts for the overlay cascade
//                             (private-root.js). The cascade caches each merged
//                             overlay, so a fixed-text file added to the store
//                             applies only after a server restart.
//   JURISDICTION_PUBLIC       comma-separated jurisdictions whose texts anyone
//                             may be shown, e.g. "antiochian". The store is
//                             read ONLY for a jurisdiction listed here.
//
// `<service>` is the propers name the service catalog declares
// (server-lib/search/service-catalog.js `propers`: vespers, matins, liturgy,
// typika, presanctified, …) and `<YYYY-MM-DD>` the date the request names —
// for Vespers the civil evening it is sung. Every service route applies them
// through `applyServicePropers` (GL-072), so one file reaches the API, the
// HTML page and every service that contains that part (the Vigil's Vespers
// half reads the same `vespers` file /api/service does). `vespers` also reads
// the evening's `litia` file, the Litia and Artoklasia insert (GL-076,
// applyLitiaPropers below); `litia` is not a service of its own.
//
// Fails closed: an unlisted jurisdiction, no store, no file for the date or an
// unreadable file all leave the OCA render unchanged, and findJurisdictionPropers
// says which (the Liturgy response carries it as jurisdictionPropers.status).
// There is no preview token and no env-var bundle any more (GL-057).
//
// File shape: { _source, date, jurisdiction, service, header, sections }
// where sections maps a block `section` name to its COMPLETE new content, an
// ordered list of entries:
//   { id, type, speaker, text, … }  a new block (tagged source/_source; an
//                                    entry's own _source wins over the file's)
//   { keep: "<base block id>" }      the base block, unchanged
//   { keepPrefix: "<id prefix>" }    every base block of that section whose id
//                                    starts with the prefix, in base order
//   either keep with `optional: true`: the base block exists only on some
//                                    dates (a second communion hymn), so
//                                    matching nothing is not a missing keep
// A block may carry the temple patron's SLOT (`slot: 'patron'` in Troparia,
// `slots: [{ name: 'patron', text }]` on a dismissal line; the file's
// `patron: { troparion, dismissal }` says what the Guide printed).
// applyServicePropers fills or removes them from the parish overlay's
// `rubrics.temple` (jurisdiction-patron.js, GL-065).
//
// The section is replaced in place: its new content sits where its first base
// block sat. A section the render prints in separate runs (the Vesperal
// Liturgy's two "Troparion with Verses") is keyed one run at a time as
// "<section> #<n>" (GL-154, RUN_KEY below). An EMPTY list deletes the section (Antiochian Sundays have no
// Beatitudes). A section the base does not have is skipped and reported,
// unless the file places it.
//
// `placement` (GL-149): where a section the render LACKS goes, for a
// jurisdiction that ADDS a part to a service we build (the Litia insert, the
// Paschal outdoor Gospel). One object or a list of them, file-level beside
// `sections` (each section's value stays a plain list of entries):
//   placement: { section: '<added section>', before: '<render section>' }
//   placement: [{ section: 'A', before: 'X' }, { section: 'B', after: 'Y' }]
// `before` puts it directly before the anchor's FIRST block, `after` directly
// after its LAST. The insert is a one-block placeholder at that spot, then the
// same in-place swap as any section, so source tags, `keep` (there is nothing
// to keep: a keep is a missing keep) and the report behave alike. The report
// lists it under `inserted` ({ section, before|after, blocks }), not
// `replaced`. When the render HAS the section, its placement is ignored and
// the section is replaced in place as usual. An anchor the render lacks
// skips the section: it is in `skipped`, and `notPlaced` says why
// ({ section, before|after, why }); never thrown, even strict. `inserted` and
// `notPlaced` appear only when the file places something. Other keys a
// placement carries (the converter's `placed: false`, `why`) are not read.
// A section is inserted in file order, so a later section may anchor on an
// earlier inserted one.
//
// A `keep` / `keepPrefix` that matches no base block means the OCA render
// changed under the file. With { strict: true } (tests, the propers check)
// that throws; otherwise (production) it is logged at warn, reported in
// `missingKeeps`, and the render goes on without the block.

const fs     = require('fs');
const path   = require('path');
const { loadOverlayManifest } = require('./manifest');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR  = path.join(ROOT, 'local-sources');

/** The jurisdiction a translation id belongs to: its own manifest's
 *  `jurisdiction`, else the first one found walking `extends` parent-first. */
function jurisdictionOf(translationId, seen = new Set()) {
  if (!translationId || seen.has(translationId)) return null;
  seen.add(translationId);
  const m = loadOverlayManifest(translationId);
  if (!m) return null;
  if (m.jurisdiction) return m.jurisdiction;
  for (const parent of Array.isArray(m.extends) ? m.extends : []) {
    const j = jurisdictionOf(parent, seen);
    if (j) return j;
  }
  return null;
}

/** Listed in JURISDICTION_PUBLIC: licensed for anyone to see. */
function isPublic(jurisdiction, env = process.env) {
  return String(env.JURISDICTION_PUBLIC || '').split(',')
    .map(s => s.trim()).includes(jurisdiction);
}

// The Liturgy a day serves picks the Guide's file for it (GL-088). The Guide
// posts a feast's Liturgy variables twice when either Liturgy may fall on it
// ("4 Nativity Read BASIL" / "… Read JOHN"), and the converter files them as
// `<date>.basil.json` / `<date>.john.json`. A Liturgy route names the day's
// Liturgy (`liturgy: 'basil' | 'chrysostom'`, calendar/liturgy-day.js
// getLiturgyVariant with the request's jurisdiction): its file is read first,
// then `<date>.json`, and the other Liturgy's file never. A file that says
// which Liturgy it is for (the converter's `liturgy`) and says the other one
// is not applied: status 'other-liturgy', the base render stands.
const GUIDE_LITURGY_TOKEN = { basil: 'basil', chrysostom: 'john' };

/** { file, name } | { error: 'no-file' | 'unreadable' | 'other-liturgy' } */
function readPropers(dir, jurisdiction, service, date, liturgy = null) {
  const token = liturgy ? GUIDE_LITURGY_TOKEN[liturgy] : null;
  const names = [...(token ? [`${date}.${token}.json`] : []), `${date}.json`];
  const name = names.find(n => fs.existsSync(path.join(dir, jurisdiction, service, n)));
  if (!name) return { error: 'no-file' };
  let file;
  try {
    file = JSON.parse(fs.readFileSync(path.join(dir, jurisdiction, service, name), 'utf8'));
  } catch (err) {
    // A half-copied file must not take the service down: render without it.
    // The message is not logged, because V8 quotes the file's text in it.
    console.error(`Unreadable propers file: ${jurisdiction}/${service}/${name}`);
    return { error: 'unreadable' };
  }
  if (liturgy && typeof file.liturgy === 'string' && file.liturgy !== liturgy) {
    console.warn(`Propers file ${jurisdiction}/${service}/${name} is for the Liturgy of ${file.liturgy}; ${date} serves ${liturgy}`);
    return { error: 'other-liturgy' };
  }
  return { file, name };
}

const KEY_OK = (jurisdiction, service, date, liturgy = null) => !!jurisdiction
  && /^[a-z-]+$/.test(jurisdiction) && /^[a-z-]+$/.test(service || '')
  && /^\d{4}-\d{2}-\d{2}$/.test(date || '')
  && (liturgy === null || Object.hasOwn(GUIDE_LITURGY_TOKEN, liturgy));

/** Where this date's propers come from, or why there are none. Returns
 *  { propers, status }; propers is null unless status is 'local' or 'store'.
 *    local       git-ignored local-sources/ (a dev checkout)
 *    store       JURISDICTION_PROPERS_DIR
 *    not-public  the jurisdiction is not listed in JURISDICTION_PUBLIC
 *    no-store    listed, but JURISDICTION_PROPERS_DIR is unset
 *    no-file     listed, but the store has no file for the date
 *    unreadable  the date's file is not JSON
 *    other-liturgy the file is for the other Liturgy than `liturgy` (GL-088)
 *    invalid     a malformed jurisdiction, service, date or liturgy
 *  `liturgy` ('basil' | 'chrysostom', Liturgy routes only) reads the Guide's
 *  file for that Liturgy first (GUIDE_LITURGY_TOKEN above). */
function findJurisdictionPropers(jurisdiction, service, date, { env = process.env, liturgy = null } = {}) {
  if (!KEY_OK(jurisdiction, service, date, liturgy)) return { propers: null, status: 'invalid' };
  const local = readPropers(DIR, jurisdiction, service, date, liturgy);
  if (local.file) return { propers: local.file, status: 'local' };
  if (!isPublic(jurisdiction, env)) return { propers: null, status: 'not-public' };
  if (!env.JURISDICTION_PROPERS_DIR) return { propers: null, status: 'no-store' };
  const stored = readPropers(env.JURISDICTION_PROPERS_DIR, jurisdiction, service, date, liturgy);
  return stored.file ? { propers: stored.file, status: 'store' } : { propers: null, status: stored.error };
}

/** The file a date WOULD use once the jurisdiction is public: the same lookup
 *  as findJurisdictionPropers without the JURISDICTION_PUBLIC gate. For the
 *  propers check (GL-069), which reports a file's section names before the
 *  church is turned on. Never serve what this returns.
 *  { propers, status }: status local | store | no-store | no-file | unreadable | other-liturgy | invalid */
function peekJurisdictionPropers(jurisdiction, service, date, { env = process.env, liturgy = null } = {}) {
  if (!KEY_OK(jurisdiction, service, date, liturgy)) return { propers: null, status: 'invalid' };
  const local = readPropers(DIR, jurisdiction, service, date, liturgy);
  if (local.file) return { propers: local.file, status: 'local' };
  if (!env.JURISDICTION_PROPERS_DIR) return { propers: null, status: 'no-store' };
  const stored = readPropers(env.JURISDICTION_PROPERS_DIR, jurisdiction, service, date, liturgy);
  return stored.file ? { propers: stored.file, status: 'store' } : { propers: null, status: stored.error };
}

/** The file for the date, or null (see findJurisdictionPropers for why). */
function loadJurisdictionPropers(jurisdiction, service, date, opts) {
  return findJurisdictionPropers(jurisdiction, service, date, opts).propers;
}

/** The next n Sundays as YYYY-MM-DD, today first if today is a Sunday
 *  (server-local date). */
function nextSundays(n = 4, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    d.setDate(d.getDate() + 7);
  }
  return out;
}

/** For /healthz: is the store there, and how many of the next 4 Sundays' Liturgy
 *  files does each listed jurisdiction have? null when neither variable is set.
 *  `sources` counts them by where the Liturgy comes from (GL-131): guide (a
 *  file), corpus (the last render of that Sunday served from the corpus, and
 *  the oracle gate still passes) or none; `unchecked` lists the Sundays with
 *  no file that no one has rendered since the process started, counted none.
 *  Names and counts only, never a path or a text. */
function jurisdictionStoreStatus({ env = process.env, now = new Date() } = {}) {
  const dir = env.JURISDICTION_PROPERS_DIR;
  const listed = String(env.JURISDICTION_PUBLIC || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!dir && !listed.length) return null;
  const mounted = !!dir && fs.existsSync(dir);
  const sundays = nextSundays(4, now);
  const jurisdictions = {};
  for (const jur of listed) {
    if (!/^[a-z-]+$/.test(jur)) continue;
    const missing = mounted
      ? sundays.filter(d => !fs.existsSync(path.join(dir, jur, 'liturgy', `${d}.json`)))
      : sundays.slice();
    jurisdictions[jur] = { nextSundays: sundays.length, withFile: sundays.length - missing.length, missing,
                           ...sundaySources(jur, sundays, missing, env) };
  }
  return { store: !dir ? 'unset' : mounted ? 'mounted' : 'missing', jurisdictions };
}

/** The next Sundays by source of their Liturgy: { sources: { guide, corpus,
 *  none }, unchecked }. Stats and cached reads only (see jurisdictionStoreStatus). */
function sundaySources(jurisdiction, sundays, missing, env) {
  const { decisionOf, corpusGate } = require('./jurisdiction-corpus');
  const sources = { guide: sundays.length - missing.length, corpus: 0, none: 0 };
  const unchecked = [];
  for (const d of missing) {
    const last = decisionOf(jurisdiction, 'liturgy', d);
    if (last === 'corpus' && corpusGate(jurisdiction, 'liturgy', d, { env }).pass) sources.corpus++;
    else {
      sources.none++;
      if (!last) unchecked.push(d);
    }
  }
  return { sources, unchecked };
}

/** The file's placements (GL-149): Map section → { where: 'before'|'after',
 *  anchor }. `propers.placement` is one { section, before|after } or a list;
 *  an entry naming no section, or neither side, is ignored. */
function placementsOf(propers) {
  const map = new Map();
  // No placement is [undefined], skipped below like any entry with no section.
  const list = [].concat(propers?.placement);
  for (const p of list) {
    if (!p || typeof p.section !== 'string') continue;
    if (typeof p.before === 'string') map.set(p.section, { where: 'before', anchor: p.before });
    else if (typeof p.after === 'string') map.set(p.section, { where: 'after', anchor: p.after });
  }
  return map;
}

/** Where a placed section goes in `blocks`: before the anchor's first block or
 *  after its last; -1 when the render has no such section. */
function placementIndex(blocks, { where, anchor }) {
  if (where === 'before') return blocks.findIndex(b => b.section === anchor);
  const last = blocks.findLastIndex(b => b.section === anchor);
  return last < 0 ? -1 : last + 1;
}

// A section the render prints in SEPARATE runs (GL-154: the Vesperal
// Liturgy's "Troparion with Verses" after the third and after the sixth
// reading) is one name for two places. The plain key keeps its meaning (every
// block of that name, swapped in where the first run sat); a key
// "<section> #<n>" addresses the n-th run alone, counted on the render as
// assembled (before any swap), when the render has no section literally so
// named. Its entries are written under the plain section name.
const RUN_KEY = /^(.+) #([1-9]\d*)$/;

/** Map block → its 1-based run number within its section, over `blocks`. */
function sectionRuns(blocks) {
  const runOf = new Map(), count = new Map();
  blocks.forEach((b, i) => {
    if (i === 0 || blocks[i - 1].section !== b.section) count.set(b.section, (count.get(b.section) || 0) + 1);
    runOf.set(b, count.get(b.section));
  });
  return runOf;
}

/** Returns { blocks, report }. Never mutates the input array.
 *  `strict`: a keep naming a missing base block throws instead of warning. */
function applyJurisdictionPropers(blocks, propers, { strict = false } = {}) {
  const report = { source: propers._source || null, replaced: [], skipped: [], missingKeeps: [] };
  const placements = placementsOf(propers);
  const runOf = sectionRuns(blocks);
  let out = blocks.slice();
  for (const [key, entries] of Object.entries(propers.sections || {})) {
    // "<section> #<n>": the n-th run of <section> (see RUN_KEY above).
    const run = !blocks.some(b => b.section === key) && RUN_KEY.exec(key);
    const section = run ? run[1] : key;
    const base = run
      ? out.filter(b => b.section === section && runOf.get(b) === +run[2])
      : out.filter(b => b.section === section);
    const placed = !base.length && !run && placements.get(section);
    if (!base.length && !placed) { report.skipped.push(key); continue; }
    if (placed) {
      // The render lacks the section and the file says where it goes: a
      // one-block placeholder there, which the swap below replaces.
      const at = placementIndex(out, placed);
      if (at < 0) {
        report.skipped.push(section);
        (report.notPlaced ||= []).push({ section, [placed.where]: placed.anchor,
          why: `the render has no '${placed.anchor}'` });
        continue;
      }
      out.splice(at, 0, { id: `__placed:${section}`, section });
    }
    const byId = new Map(base.map(b => [b.id, b]));
    const next = [];
    for (const e of entries) {
      if (e.keep) {
        const b = byId.get(e.keep);
        if (b) next.push(b); else if (!e.optional) report.missingKeeps.push(e.keep);
      } else if (e.keepPrefix) {
        const kept = base.filter(b => String(b.id).startsWith(e.keepPrefix));
        if (kept.length) next.push(...kept); else if (!e.optional) report.missingKeeps.push(e.keepPrefix + '*');
      } else {
        // An entry may name its own _source (a text drawn from a second
        // document); otherwise it carries the file's.
        next.push({ ...e, section, source: e.source || `${propers.jurisdiction}-propers`,
                    _source: e._source || propers._source || null });
      }
    }
    // The blocks swapped out: the section's, or that one run's.
    const baseSet = new Set(base);
    const gone = run ? (b => baseSet.has(b)) : (b => b.section === section);
    const at = out.findIndex(gone);
    out = out.filter(b => !gone(b));
    out.splice(at, 0, ...next);
    if (placed) (report.inserted ||= []).push({ section, [placed.where]: placed.anchor, blocks: next.length });
    else report.replaced.push({ section: key, before: base.length, after: next.length });
  }
  if (report.missingKeeps.length) {
    const where = `${propers.jurisdiction || '?'} propers ${propers.date || ''}`.trim();
    const msg = `${where}: keep names no base block: ${report.missingKeeps.join(', ')}`;
    if (strict) throw new Error(msg);
    console.warn(msg);
  }
  return { blocks: out, report };
}

// The Antiochian Litia and Artoklasia (GL-076). The Guide prints it as its own
// LITART insert; the converter writes it to `<jurisdiction>/litia/<civil
// evening>.json` with the whole insert under this ONE section, in printed
// order, and `placement: { section: <this>, before: 'Aposticha' }`. It is
// read alongside the Vespers file by applyServicePropers, so every route that
// applies `vespers` propers (the API, the service page, the Vigil's Vespers
// half) places it the same way. The insert is the shared `placement`
// mechanism (GL-149) behind the Litia's own rubric gates; a file with no
// placement for the section stands before the Aposticha, as before.
const LITIA_SECTION = 'Litia and Artoklasia';
const LITIA_DEFAULT_PLACEMENT = { where: 'before', anchor: 'Aposticha' };

/**
 * Places a litia file on a Vespers render. Returns { blocks, report }; the
 * report says what happened, never the text:
 *   replaced  the render already has the block (a Litya day, under the
 *             rubric vespers.litiaArtoklasia): the file replaces it in place
 *   inserted  no Litya of its own this evening (a Sunday the Archdiocese
 *             allows one on): the block goes where the file's placement says
 *             (`before`; `afterSection` for an `after` placement), by default
 *             directly before the Aposticha, i.e. after the head-bowing
 *             prayer that ends the Litany of Completion
 *   skipped   with `why`: the order has no such block (the rubric is off, so
 *             the render's Litya and Blessing of Bread are the OCA's two
 *             parts), the parish serves a Litya only when the day has one
 *             (servesLitya is not 'always'), the file has no such section, or
 *             the render has no anchor (Aposticha) to stand by.
 */
function applyLitiaPropers(blocks, propers, rubrics, { strict = false } = {}) {
  const report = { source: propers._source || null, section: LITIA_SECTION };
  const skip = (why) => ({ blocks, report: { ...report, skipped: true, why } });
  const entries = propers.sections && propers.sections[LITIA_SECTION];
  if (!Array.isArray(entries) || !entries.length) return skip(`the file has no '${LITIA_SECTION}'`);
  if (!rubrics?.vespers?.litiaArtoklasia) return skip('vespers.litiaArtoklasia is off');
  const { where, anchor } = placementsOf(propers).get(LITIA_SECTION) || LITIA_DEFAULT_PLACEMENT;
  const one = { ...propers, sections: { [LITIA_SECTION]: entries },
                placement: { section: LITIA_SECTION, [where]: anchor } };

  if (blocks.some(b => b.section === LITIA_SECTION)) {
    const applied = applyJurisdictionPropers(blocks, one, { strict });
    return { blocks: applied.blocks, report: { ...report, mode: 'replaced',
      after: applied.report.replaced[0]?.after ?? 0, missingKeeps: applied.report.missingKeeps } };
  }
  const policy = rubrics.vespers.servesLitya || 'always';
  if (policy !== 'always') return skip(`vespers.servesLitya is '${policy}'`);
  const applied = applyJurisdictionPropers(blocks, one, { strict });
  const ins = applied.report.inserted?.[0];
  // The entries are not empty and the render lacks the section, so the only
  // way it is not inserted is a missing anchor (notPlaced says the same).
  if (!ins) return skip(`the render has no '${anchor}'`);
  return { blocks: applied.blocks, report: { ...report, mode: 'inserted',
    [where === 'before' ? 'before' : 'afterSection']: anchor,
    after: ins.blocks, missingKeeps: applied.report.missingKeeps } };
}

/**
 * THE post-assembly step every service route runs (GL-072): a jurisdiction's
 * own variables for this service and date, swapped in whole-section.
 *
 *   service — the propers name the service catalog declares for it
 *             (server-lib/search/service-catalog.js `propers`); a name the
 *             catalog does not list throws, so a route cannot read files no
 *             one knows to write.
 *   liturgy — Liturgy routes: 'basil' | 'chrysostom', the Liturgy the day
 *             serves. Reads the Guide's file for that Liturgy first (GL-088,
 *             readPropers).
 *   date    — the date the request names (for Vespers, the civil evening it
 *             is sung). A part of a longer service passes the date its own
 *             route would: the Vigil's Matins is /api/matins of the next day.
 *
 * Run it on the blocks as assembled, BEFORE ids are namespaced (a file's
 * `keep` names the block id its own route emits), and before provenance and
 * the you/your pass, as /api/liturgy always has. The swapped-in blocks are
 * credited to their document here (attribution.js stampPropers, GL-067), so
 * every route's 'OCA' provenance fallback skips them and its
 * `attributionField(blocks)` prints the notice.
 *
 *   youYour — the assembler has ALREADY run the you/your pass on `blocks`
 *             (assembleForDate does, for Vespers): convert the file's new
 *             blocks too, so one service is never in two registers. A route
 *             that converts after this hook leaves it false.
 *
 * Returns { blocks, jurisdictionPropers, unapplied }.
 *   jurisdictionPropers — the report when a file applied, or when the render
 *               with no Guide file is served from the corpus (status
 *               'corpus', GL-131: jurisdiction-corpus.js); else null.
 *   unapplied — for a non-OCA jurisdiction with no usable file,
 *               { jurisdiction, status, applied: false, corpus? } (status from
 *               findJurisdictionPropers; `corpus`, when the Guide has no file,
 *               says why the corpus does not serve: the oracle gate and the
 *               missing sections); else null. /api/liturgy returns it
 *               so a missing date is never silent; the other routes leave it
 *               out, so their render is byte-identical without a file.
 * Without a file `blocks` is the SAME array, except on a preview host
 * (JURISDICTION_PREVIEW), where an incomplete corpus render's gap blocks are
 * flagged on a copy. An assembler's `_warnings` list rides over onto a new array.
 */
function applyServicePropers(blocks, { translation, service, date, youYour = false,
                                       env = process.env, strict = false, liturgy = null } = {}) {
  const { PROPERS_NAMES } = require('../search/service-catalog');
  if (!PROPERS_NAMES.has(service)) {
    throw new Error(`applyServicePropers: '${service}' is not a propers name in the service catalog`);
  }
  // Fixed text the grant covers on the OCA side, a parish's HTM variant pick
  // or the htm-boston overlay (attribution.js stampGrantedFixed, GL-123): here
  // because some routes (Vespers) tag no overlay text. Adds `attribution` to
  // those blocks only; the array and every text are unchanged.
  const { stampGrantedFixed } = require('./attribution');
  stampGrantedFixed(blocks, translation);
  const none = { blocks, jurisdictionPropers: null, unapplied: null };
  const jur = jurisdictionOf(translation);
  if (!jur || jur === 'oca') return none;
  const { propers, status } = findJurisdictionPropers(jur, service, date, { env, liturgy });
  // Vespers also takes the evening's Litia and Artoklasia insert (GL-076).
  const litia = service === 'vespers' ? findJurisdictionPropers(jur, 'litia', date, { env }).propers : null;
  // No Guide file: the render from the layers is offered as the
  // jurisdiction's only when complete and over the oracle threshold (GL-131).
  // (A found file's status is 'local' or 'store', never one of NO_GUIDE_FILE.)
  const corpus = NO_GUIDE_FILE.has(status)
    ? (out) => corpusDecision(out, { jurisdiction: jur, service, date, env }) : null;
  if (!propers && !litia) {
    const c = corpus && corpus(blocks);
    if (c && c.served) return { ...none, jurisdictionPropers: c.report };
    return { ...none, blocks: c ? c.blocks : blocks,
             unapplied: { jurisdiction: jur, status, applied: false, ...(c ? { corpus: c.info } : {}) } };
  }
  const applied = propers ? applyJurisdictionPropers(blocks, propers, { strict })
    : { blocks: blocks.slice(), report: { source: null, replaced: [], skipped: [], missingKeeps: [] } };
  {
    // The temple patron's slots (GL-065): filled from the parish overlay's
    // `temple`, or removed when it has none (jurisdiction-patron.js). A file
    // with no slot (or only a litia file) is left alone and reports nothing.
    const { fillPatronSlots } = require('./jurisdiction-patron');
    const { getOverlayRubrics } = require('./rubrics');
    const { getOverlayStyle } = require('./style');
    const patron = fillPatronSlots(applied.blocks, propers, {
      rubrics: getOverlayRubrics(translation), service, date, jurisdiction: jur, env, strict,
      style: getOverlayStyle(translation) });
    applied.blocks = patron.blocks;
    if (patron.report) applied.report.patron = patron.report;
  }
  if (litia) {
    const { getOverlayRubrics } = require('./rubrics');
    const placed = applyLitiaPropers(applied.blocks, litia, getOverlayRubrics(translation), { strict });
    applied.blocks = placed.blocks;
    applied.report.litia = placed.report;
    // A litia file that did not apply, and no Vespers file: the render is
    // the base's, unchanged, so say nothing more than a missing file would.
    if (!propers && placed.report.skipped) {
      const c = corpus && corpus(blocks);
      if (c && c.served) return { ...none, jurisdictionPropers: { ...c.report, litia: placed.report } };
      return { ...none, ...(c ? { blocks: c.blocks } : {}),
               unapplied: { jurisdiction: jur, status, applied: false, litia: placed.report, ...(c ? { corpus: c.info } : {}) } };
    }
  }
  const kept = new Set(blocks);
  if (youYour) {
    const { applyYouYour } = require('../assemble/pronouns');
    for (const b of applied.blocks) {
      if (kept.has(b)) continue;
      if (b.text)  b.text  = applyYouYour(b.text);
      if (b.label) b.label = applyYouYour(b.label);
    }
  }
  require('./attribution').stampPropers(applied.blocks, jur);
  if (blocks._warnings) applied.blocks._warnings = blocks._warnings;
  // Only a litia file: the rest of the evening is the layers' render, served
  // from the corpus under the same gate (the insert counts as the
  // jurisdiction's text).
  const c = corpus && corpus(applied.blocks);
  return {
    blocks: c ? c.blocks : applied.blocks,
    // With only a litia file, `status` is still the Vespers file's ('no-file')
    // and `litia` reports the insert, unless the corpus serves the rest.
    jurisdictionPropers: { jurisdiction: jur, status: c && c.served ? 'corpus' : status, applied: true,
                           header: propers?.header || null, service, date, ...applied.report,
                           ...(c ? { corpus: c.info } : {}) },
    unapplied: null,
  };
}

// The lookup statuses that mean "the Guide has no file for this date and
// service" (GL-131). An unreadable file, a file for the other Liturgy or a
// malformed key is a problem with a file, not its absence: no corpus.
const NO_GUIDE_FILE = new Set(['no-file', 'not-public', 'no-store']);

/**
 * The corpus decision on a render with no Guide file (jurisdiction-corpus.js).
 * Records it for /healthz. Returns { served, blocks, info, report }:
 *   served  the render is the jurisdiction's, `report` its jurisdictionPropers
 *           (status 'corpus')
 *   blocks  the render to send: the same array, except on a preview host,
 *           where an incomplete render's gap blocks are flagged
 *   info    what the response says: season, the oracle gate, the missing
 *           sections (names and counts only)
 */
function corpusDecision(blocks, { jurisdiction, service, date, env }) {
  const corpus = require('./jurisdiction-corpus');
  const d = corpus.decideCorpus(blocks, { jurisdiction, service, date, env });
  corpus.recordDecision(jurisdiction, service, date, d.servable ? 'corpus' : 'none');
  const info = { season: d.season, gate: d.gate, slots: d.slots, missing: d.missing };
  if (d.servable) {
    return { served: true, blocks, info,
             report: { jurisdiction, status: 'corpus', applied: true, header: null, service, date, corpus: info } };
  }
  const preview = corpus.isPreviewHost(env) && d.gaps > 0;
  return { served: false, blocks: preview ? corpus.flagGaps(blocks, jurisdiction) : blocks,
           info: preview ? { ...info, preview: true } : info };
}

module.exports = { jurisdictionOf, findJurisdictionPropers, loadJurisdictionPropers, applyJurisdictionPropers,
                   applyServicePropers, jurisdictionStoreStatus, nextSundays, isPublic,
                   peekJurisdictionPropers, applyLitiaPropers, placementsOf, LITIA_SECTION, LOCAL_DIR: DIR };
