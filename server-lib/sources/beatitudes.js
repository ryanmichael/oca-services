'use strict';

const path = require('path');
const fs   = require('fs');

const { loadVariableSourceJSON } = require('./variable-source-overlay');
const { paschaDistance } = require('./paschal-commemorations');
const { withSrc, srcIn, srcAt, srcOf, srcOfItem } = require('./src-address');

const ROOT = path.resolve(__dirname, '..', '..');

/** A blend/override path is stored relative to the repo root (it names
 *  `variable-sources/...` explicitly, which reads better in the tables above).
 *  The cascade addresses files relative to `variable-sources/`, so strip the
 *  prefix. A path outside `variable-sources/` is returned as null and read
 *  straight from disk by the caller — no stack can override it. */
function toVariableSourceRel(repoRelPath) {
  const m = String(repoRelPath || '').replace(/\\/g, '/')
    .match(/^variable-sources\/(.+)$/);
  return m ? m[1] : null;
}

/** Print cues — what each Beatitude troparion IS, named where it is chosen.
 *  A parish whose Reader reads these troparia can print the cue in place of
 *  the text (features/beatitudes-print-cues.md). The name is attached here,
 *  where the book and the position are known, never re-derived from `label`:
 *  labels are display text and are not consistent (the Myrrh-bearers Octoechos
 *  stack has none at all, "Theotokion" occurs for both books, and the
 *  Pentecostarion's "Troparion of Ode 6" is not a Resurrection troparion). */
const CUE = Object.freeze({
  resurrection: 'Troparion of the Resurrection',
  trinity:      'Hymn to the Trinity',
  theotokion:   'Theotokion',
  generic:      'Troparion',
});

/** The Octoechos Sunday Beatitudes are, in every tone and in every stack, six
 *  Resurrection troparia + the Glory (Trinity) + the Theotokion. Named by
 *  POSITION so a stack with no labels is named correctly. `full` is false when
 *  the caller kept only the leading Resurrection troparia. */
function octoechosCue(full) {
  return (i, n) => {
    if (full && i === n - 2) return CUE.trinity;
    if (full && i === n - 1) return CUE.theotokion;
    return CUE.resurrection;
  };
}

/** A genre a book records on a single troparion overrides its group's name. */
function genreCue(genre) {
  if (!genre) return null;
  if (/theotokion/i.test(genre)) return CUE.theotokion;
  if (/triadicon|trinity/i.test(genre)) return CUE.trinity;
  return null;
}

/** Date keys (M-D) for principal feasts whose canon troparia are appended
 *  to the Octoechos resurrection canon at the Liturgy Beatitudes. The
 *  Octoechos remains the spine (Irmos + 2 resurrection troparia + Theotokion
 *  per ode); the feast canon's *troparia only* are inserted between the
 *  resurrection troparia and the Theotokion. This matches the standard
 *  Typikon blend for a polyeleos/vigil saint or major feast on a Sunday.
 *
 *  Files live in variable-sources/feast-canons/ and use the standard
 *  feast-canon shape; only ode3.troparia + ode6.troparia are read in
 *  append mode. When a file's troparia are empty (scaffold-only), the
 *  blend collapses to pure Octoechos.
 *
 *  Future: a feast-canon JSON can opt into full replacement (e.g. for a
 *  Great Feast superseding the Sunday office) by setting top-level
 *  `beatitudesMode: 'replace'`. */
const FEAST_BEATITUDES_OVERRIDES = {
};

/** The same, for a movable feast, keyed by days from Pascha. The Synaxis of
 *  the Saints of North America is the 2nd Sunday after Pentecost (Pascha +
 *  63): keyed '6-14' (its 2026 date) until 2026-12-21, it lost its troparia
 *  on its real Sunday in every other year (2027-07-04, 2028-06-18). */
const FEAST_BEATITUDES_MOVABLE = {
  63: 'synaxis-na-saints',
};

/** Composite blends — a date whose Beatitudes draw troparia from more than one
 *  book, and from an ode the single-file override mechanism above cannot reach
 *  (it reads ode3/ode6 only).
 *
 *  `octoechosTroparia` is how many of the tone's resurrectional Beatitudes to
 *  keep. The flat Octoechos shape is N resurrection troparia followed by the
 *  Glory and the Theotokion; taking the first N drops that Octoechos tail so
 *  the feast's own last two troparia land in the Glory / Now-and-ever slots
 *  (the renderer right-aligns the list into 12 slots). Same reasoning as
 *  `beatitudesReplaceGloryNow` above, which does this for a single file.
 *
 *  `parts` are appended in order, each naming a file and a dot-path to a canon
 *  ode. `take` caps how many of that ode's troparia are used.
 *
 *  A part with `missing: N` instead of a file reserves N slots for troparia the
 *  corpus does not have. This matters because the renderer RIGHT-ALIGNS the
 *  troparia into the twelve Beatitude slots: a list short by two doesn't leave
 *  its hole where the missing texts belong, it slides everything before the hole
 *  two stichoi later. On 2026-08-16 that put all four Resurrection troparia on
 *  the wrong verses while the Dormition and Image ones happened to land right —
 *  reported from the kliros the same morning. Reserving the slots keeps the list
 *  at its appointed length so every troparion falls where the order puts it, and
 *  the reserved entries render as nothing (the renderer skips a group with a
 *  count and no text, and files a warning so the gap stays visible). */
const FEAST_BEATITUDES_BLENDS = {
  // Sunday 8-16: Afterfeast of the Dormition + Translation of the Image
  // Not-Made-by-Hands. reference/orders/2026-0816-order-services.txt appoints
  // 4 Resurrection (T2) + 2 from Ode 1 of the Dormition's 1st canon (T1)
  // + 2 from Ode 1 of its 2nd canon (T4) + 4 from Ode 6 of the Image's canon (T4).
  //
  // GAP: the 1st canon's Ode 1 troparia are NOT in the corpus — the Dormition
  // canon in variable-sources/menaion/august-15.json carries irmos + irmos2 for
  // every ode and no troparia at all. So this blend sings 10 of the appointed
  // 12, with the two it lacks held open in their proper place. Do not paper over
  // the hole by padding from the 2nd canon: the two canons are different
  // compositions (Cosmas T1, John of Damascus T4) and the order names them
  // separately.
  '8-16': {
    octoechosTroparia: 4,
    parts: [
      { missing: 2, tone: 1, label: 'For the Dormition (1st canon)', cue: 'Troparion of the Dormition' },
      { file: 'variable-sources/feast-canons/dormition.json',
        at: 'ode1', tone: 4, label: 'For the Dormition', cue: 'Troparion of the Dormition' },
      // Ode 6 troparia 1-4 are Canon I (Tone 4), which is what the order names;
      // 5-8 are marked `canon: secondCanon` and are Tone 6. `take: 4` keeps the
      // Canon I set, whose last entry is its Theotokion.
      { file: 'variable-sources/menaion/august-16.json',
        at: 'matins.canon.ode6', take: 4, tone: 4, label: 'For the Image', cue: 'Troparion of the Image' },
    ],
  },

  // Sunday 9-20: Afterfeast of the Elevation + Greatmartyr Eustathius.
  // reference/orders/2026-0920-order-services.txt appoints 4 Resurrection (T7)
  // + 4 from Ode 8 of the Canon of the Feast (T8) + 4 from Ode 6 of the Canon
  // of St. Eustathius (T4) — twelve, filling every Beatitude slot.
  //
  // We rendered the plain Octoechos set: 6 Resurrection + Glory + Theotokion,
  // eight troparia. That is the right shape for an ORDINARY Sunday and the
  // wrong one here, and because the renderer RIGHT-ALIGNS into twelve slots
  // (antiphons.js: `startSlot = totalSlots - tropList.length`) a count of eight
  // put every troparion four stichoi late — not merely four of them missing.
  // Found 2026-09-19 reviewing the 9-20 choir packet.
  //
  // GAP: each feast group is one short. Both are held open rather than padded.
  //  - Ode 8 of the Cross canon holds 3 troparia. Canon I (Cosmas) is an
  //    ACROSTIC composition, so 3 is likely its true length and the order's
  //    fourth item is something we cannot identify from anything in the
  //    corpus — no OCA text for 9-20 prints the Beatitudes, and neither
  //    2024-09-15 nor 2025-09-21 prints them either.
  //  - Ode 6 of september-20 holds 2 troparia + its Theotokion (stored as the
  //    third entry, with the label inside the text).
  //
  // Each `missing` sits FIRST in its group, as 8-16's does. That is deliberate:
  // the last two of the twelve land on "Glory…" and "Now and ever…", so a
  // reservation placed at the end of the final group would silence the
  // Now-and-ever. Leading placement keeps both terminal slots on real text and
  // puts the two silent slots on ordinary Beatitude verses mid-list.
  //
  // Do NOT pad from another canon to reach four — see the 8-16 note; the count
  // is what fixes the alignment, and a wrong text is worse than a silent slot.
  '9-20': {
    octoechosTroparia: 4,
    parts: [
      { missing: 1, tone: 8, label: 'For the Feast', cue: 'Troparion of the Cross' },
      { file: 'variable-sources/feast-canons/cross.json',
        at: 'ode8', take: 3, tone: 8, label: 'For the Feast', cue: 'Troparion of the Cross' },
      { missing: 1, tone: 4, label: 'For St. Eustathius', cue: 'Troparion of St. Eustathius' },
      // take:3 is troparia 1-2 plus the Theotokion, which must stay last.
      { file: 'variable-sources/menaion/september-20.json',
        at: 'matins.canon.ode6', take: 3, tone: 4, label: 'For St. Eustathius', cue: 'Troparion of St. Eustathius' },
    ],
  },

  // 1-1: the Circumcision of the Lord + St. Basil the Great. A blend for ANY
  // day of the week (`weekday: true`), not only a Sunday.
  // reference/orders/2023-0101-order-services.txt (Sunday 2023-01-01) appoints
  //     4 troparia of the Resurrection (the week's tone)
  //     4 troparia from Ode 3 of the Canon of the Circumcision, Tone 2
  //     4 troparia from Ode 6 of the Canon of St. Basil, Tone 2
  // — twelve. On a weekday there is no Resurrection to sing, so the feast's
  // eight stand alone, "on 8": they fill the last eight of the twelve slots,
  // exactly as an Octoechos-only Sunday's eight do, and the first four
  // Beatitudes are sung without troparia. No order in reference/ prints a
  // weekday 01-01; the weekday shape is the Sunday order less the Octoechos.
  //
  // Source: variable-sources/menaion/january-01.json (St. Sergius Menaion),
  // whose canon interleaves the two canons in every ode; the St. Basil
  // entries carry `canon: secondCanon`. `canon` selects one canon's troparia
  // before `take` counts them.
  //  - Ode 6, St. Basil: four troparia + a Theotokion. The order asks for
  //    four troparia, so `take: 4` ends on the fourth troparion and the
  //    Theotokion is not sung (a feast of the Lord: Now-and-ever goes to the
  //    fourth troparion, as the twelve-slot Sunday puts it there too).
  //  - Ode 3, Circumcision: GAP. The canon (Stephen) has an irmos and TWO
  //    troparia in every ode, in this file and in the Raphaela corpus
  //    (reference/raphaela/corpus/txt/January 01.txt) alike, so "4 troparia"
  //    is filled some way neither source prints (each sung twice? with the
  //    irmos?). Two slots are held open, FIRST in the group as 8-16 and 9-20
  //    do, so Basil's four keep the Glory and Now-and-ever. Do not pad by
  //    repeating: which troparion repeats is the order's to say, as it is at
  //    Lord I Call (lic-repeat-patterns.json).
  '1-1': {
    octoechosTroparia: 4,
    weekday: true,
    parts: [
      { missing: 2, tone: 2, label: 'For the Circumcision', cue: 'Troparion of the Circumcision' },
      { file: 'variable-sources/menaion/january-01.json',
        at: 'matins.canon.ode3', canon: 'first', take: 2, tone: 2, label: 'For the Circumcision', cue: 'Troparion of the Circumcision' },
      { file: 'variable-sources/menaion/january-01.json',
        at: 'matins.canon.ode6', canon: 'secondCanon', take: 4, tone: 2, label: 'For St. Basil', cue: 'Troparion of St. Basil' },
    ],
  },

  // Sunday 11-22: the Sunday within the Entry of the Theotokos.
  // reference/orders/2026-1122-order-services.txt appoints 6 Resurrection (T8)
  // + 4 from Ode 1 of the FIRST Canon of the Feast (T4).
  //
  // The source is feast-canons/entry-theotokos.json, NOT menaion/november-21,
  // whose canon carries an irmos for every ode and zero troparia — the same
  // empty shape as the Dormition canon noted in the 8-16 blend. Looking only
  // at the Menaion file would have concluded the texts were missing and
  // reserved four silent slots; the feast-canons file holds all four, and its
  // `_meta` names it "Canon I … the composition of George (of Nicomedia), in
  // Tone IV", which is the canon the order asks for by number and tone.
  //
  // So NO reservation here. That matters: all four would have been missing,
  // and unlike 8-16 and 9-20 the hole could not have been placed early — the
  // last two of the ten land on "Glory…" and "Now and ever…", so reserving the
  // whole group would have silenced both terminal slots.
  //
  // A feast of the Theotokos has no separate Theotokion in its canon; every
  // troparion addresses her, so `take: 4` ends on real text at Now-and-ever.
  '11-22': {
    octoechosTroparia: 6,
    parts: [
      { file: 'variable-sources/feast-canons/entry-theotokos.json',
        at: 'ode1', take: 4, tone: 4, label: 'For the Entry', cue: 'Troparion of the Entry' },
    ],
  },

  // Sunday 11-1: the Unmercenaries Cosmas and Damian.
  // reference/orders/2026-1101-order-services.txt appoints 6 Resurrection (T5)
  // + 4 from Ode 3 of the Canon of the Unmercenaries (T1).
  //
  // Found 2026-10-29 by checking the LIVE site two days before the service:
  // the Vespers fix had shipped and was correct, and the Liturgy Beatitudes
  // were still the plain Octoechos eight — 6 Resurrection + Glory +
  // Theotokion. Eight into twelve right-aligned slots puts every troparion
  // FOUR stichoi late, which is the 9-20 failure again, not merely four
  // missing hymns.
  //
  // No gap: november-01.json carries Ode 3 complete — three troparia and its
  // Theotokion, which `take: 4` ends on so it lands at Now-and-ever. The
  // canon is Tone 1, not the day's Tone 5.
  '11-1': {
    octoechosTroparia: 6,
    parts: [
      { file: 'variable-sources/menaion/november-01.json',
        at: 'matins.canon.ode3', take: 4, tone: 1, label: 'For the Unmercenaries', cue: 'Troparion of the Unmercenaries' },
    ],
  },

  // Sunday 11-8: Synaxis of the Archangel Michael and the Other Bodiless
  // Powers. reference/orders/2026-1108-order-services.txt appoints 6
  // Resurrection (T6) + 4 from Ode 3 of the Canon of the Angels (T8) — ten, so
  // the list begins two stichoi in, which is the ordinary shape for a 6+4
  // Sunday and not a shortfall.
  //
  // We rendered the plain Octoechos set — 6 Resurrection + Glory + Theotokion —
  // which is eight, so every troparion sat two stichoi late and the Angels were
  // absent entirely. Same L39 failure as the Holy Fathers Sunday on 2026-10-11.
  //
  // NO GAP here, unlike 8-16 and 9-20: november-08.json carries two full canons
  // of the Bodiless Hosts, both by John of Damascus in Tone 8. `take: 4` keeps
  // Canon I's three troparia and its Theotokion, whose refrain is "Most holy
  // Theotokos, save us!" — so the Theotokion lands in the Now-and-ever slot
  // unaided, which is where the order puts it. Do not raise `take` to reach
  // into the second canon: its entries are marked `canon: secondCanon` and the
  // order names only one.
  '11-8': {
    octoechosTroparia: 6,
    parts: [
      { file: 'variable-sources/menaion/november-08.json',
        at: 'matins.canon.ode3', take: 4, tone: 8, label: 'For the Bodiless Powers', cue: 'Troparion of the Bodiless Powers' },
    ],
  },
};

/** Reads `parts` into a flat troparia list. A part that cannot be resolved is
 *  skipped with a warning rather than throwing — a missing book should cost the
 *  day its feast troparia, not its Liturgy. */
function loadBlendParts(parts, stack) {
  const out = [];
  for (const part of parts || []) {
    if (part.missing) {
      // No text, only a reservation. `count` with no `text` is the renderer's
      // existing shape for "this slot is appointed but unsourced".
      out.push({ tone: part.tone, label: part.label, source: 'feast',
        count: part.missing, reserved: true, cue: part.cue || CUE.generic });
      continue;
    }
    // Read through the per-stack cascade so a parish can supply its own
    // translation of these troparia — see variable-source-overlay.js. Half the
    // reader-led Third Antiphon comes from a Menaion day-file, and before this
    // seam existed no translation selection could reach it.
    let ode;
    const rel = toVariableSourceRel(part.file);
    try {
      const data = rel
        ? loadVariableSourceJSON(rel, stack)
        : JSON.parse(fs.readFileSync(path.join(ROOT, part.file), 'utf8'));
      if (data == null) throw new Error('file missing or unparseable');
      ode = part.at.split('.').reduce((o, k) => (o == null ? o : o[k]), data);
    } catch (err) {
      console.warn(`loadBlendParts: failed to read ${part.file}:`, err.message);
      continue;
    }
    if (!ode || !Array.isArray(ode.troparia)) {
      console.warn(`loadBlendParts: ${part.file} has no troparia at ${part.at}`);
      continue;
    }
    // `canon` picks one canon out of an ode that interleaves two (the Menaion
    // day files mark the second canon's entries `canon: "secondCanon"`):
    // 'first' keeps the unmarked entries, any other value the entries so marked.
    const ofCanon = !part.canon ? ode.troparia
      : ode.troparia.filter(t => (part.canon === 'first')
          ? !(t && typeof t === 'object' && t.canon)
          : (t && typeof t === 'object' && t.canon === part.canon));
    const chosen = part.take ? ofCanon.slice(0, part.take) : ofCanon;
    for (const t of chosen) {
      let text = typeof t === 'string' ? t : t?.text;
      if (!text || !text.trim()) continue;
      // Some books print the genre heading INSIDE the troparion's text instead
      // of in a `label` field: november-08's Ode 3 Theotokion reads
      // "Theotokion: O Bride of God…", and september-20's Ode 6 stores its own
      // the same way (noted in the 9-20 blend above). At Matins that heading is
      // harmless furniture, but pulled into the Beatitudes it is sung — 11-08
      // printed "Theotokion: O Bride of God" at Now-and-ever. Lift it into the
      // label, which the branch below already renders correctly.
      let gluedGenre = null;
      const glued = text.match(/^(Theotokion|Stavrotheotokion|Triadicon|Martyricon)\s*[:—-]\s*/i);
      if (glued) {
        gluedGenre = glued[1];
        text = text.slice(glued[0].length);
      }
      // Keep a per-troparion tone when the book records one (the Image's odes
      // mix Tone 4 and Tone 6 in a single array), and surface a Theotokion in
      // the label so the Now-and-ever slot reads correctly.
      const itemTone  = (typeof t === 'object' && t.tone) ? t.tone : part.tone;
      const genre     = (typeof t === 'object' && t.label) ? t.label : gluedGenre;
      const itemLabel = genre ? `${part.label} (${genre})` : part.label;
      // Source address (GL-134): the troparion's place in the ode as stored
      // (`ofCanon` and `chosen` are filtered copies, so index the original).
      out.push(withSrc({ tone: itemTone, label: itemLabel, source: 'feast', text,
        cue: genreCue(genre) || part.cue || CUE.generic }, srcIn(t, ode.troparia)));
    }
  }
  return out;
}

/** Builds the composite Beatitudes list for a blend date, or null when the date
 *  has no blend configured. */
function buildBlendedBeatitudes(dateStr, tone, beatData, stack) {
  if (!dateStr) return null;
  const [, mm, dd] = dateStr.split('-').map(Number);
  if (!mm || !dd) return null;
  const blend = FEAST_BEATITUDES_BLENDS[`${mm}-${dd}`];
  if (!blend) return null;
  if (!beatData || !Array.isArray(beatData.troparia)) return null;

  const feast = loadBlendParts(blend.parts, stack);
  if (!feast.length) return null;   // nothing gained; fall through to plain Octoechos

  const out = [];
  pushTroparia(out, beatData.troparia.slice(0, blend.octoechosTroparia),
    tone, 'octoechos', 'Beatitude', octoechosCue(false), beatData.troparia);
  out.push(...feast);
  return out;
}

/** A weekday feast's Beatitudes: the parts of a blend marked `weekday`, with no
 *  Octoechos troparia in front. [] when the date has no such blend, or when
 *  none of its parts could be read — the renderer then shows the plain
 *  Beatitudes rather than a list made only of reserved slots. */
function buildWeekdayFeastBeatitudes(dateStr, stack) {
  if (!dateStr) return [];
  const [, mm, dd] = dateStr.split('-').map(Number);
  const blend = FEAST_BEATITUDES_BLENDS[`${mm}-${dd}`];
  if (!blend?.weekday) return [];
  const feast = loadBlendParts(blend.parts, stack);
  return feast.some(t => t.text) ? feast : [];
}

/** Returns the feast-canon override for a given date (M-D), or an explicitly
 *  named canon file, or null when none is configured / the file's odes are
 *  scaffold-empty. An explicit `fnameOverride` (used for movable feasts such
 *  as the Holy Fathers Sunday, which has no fixed M-D key) takes precedence. */
function loadFeastBeatitudesOverride(dateStr, fnameOverride, stack) {
  let fname = fnameOverride || null;
  if (!fname) {
    if (!dateStr) return null;
    const [, mm, dd] = dateStr.split('-').map(Number);
    if (!mm || !dd) return null;
    fname = FEAST_BEATITUDES_MOVABLE[paschaDistance(dateStr)]
         || FEAST_BEATITUDES_OVERRIDES[`${mm}-${dd}`];
  }
  if (!fname) return null;
  const rel = `feast-canons/${fname}.json`;
  if (!fs.existsSync(path.join(ROOT, 'variable-sources', rel))) return null;
  // Cascaded like the blend parts above, so a stack can retranslate a feast
  // canon's Beatitude troparia without forking the file for every parish.
  const data = loadVariableSourceJSON(rel, stack);
  if (!data) return null;
  if (!hasPopulatedOde(data.ode3) && !hasPopulatedOde(data.ode6)) return null;
  return data;
}

function hasPopulatedOde(ode) {
  if (!ode) return false;
  if (ode.irmos && ode.irmos.trim()) return true;
  if (ode.theotokion && ode.theotokion.trim()) return true;
  if (Array.isArray(ode.troparia) && ode.troparia.some(t => t?.text?.trim())) return true;
  return false;
}

/**
 * Build Beatitudes troparia array for the Liturgy Third Antiphon.
 *
 * On an ordinary Sunday the Beatitudes ("Blesseds") are the *dedicated
 * resurrectional set* of the tone from the Octoechos — a flat list of ~8
 * troparia (resurrectional + Glory + Theotokion), NOT the Resurrection canon.
 * Tones carrying a flat `troparia` array use this correct shape; tones still
 * on the legacy `ode3`/`ode6` (canon) shape fall through to buildOdes until
 * they are converted (see server-lib/sources/beatitudes.js history / the
 * per-tone rollout). The dedicated set never includes an irmos.
 *
 * When a per-date feast-canon override exists (FEAST_BEATITUDES_OVERRIDES)
 * and its troparia are populated, the feast (saint) canon troparia are
 * inserted just before the Glory/Theotokion (flat shape) or appended per-ode
 * (legacy shape). A feast-canon JSON may opt into full replacement with
 * `beatitudesMode: 'replace'`. Each item has { tone, label, source, text }.
 *
 * `stack` is the active translation / parish id. Every file this function
 * reads off disk goes through the variable-source cascade, so a stack can
 * retranslate the blend's Menaion and feast-canon troparia. The Octoechos
 * half arrives already-cascaded inside `srcs` (resolveOctoechos), so it needs
 * no stack here.
 */
function buildBeatitudesTroparia(isSunday, tone, srcs, dateStr, feastCanonName, stack) {
  // A weekday has no Octoechos Beatitudes. Only a feast whose blend is marked
  // `weekday` sings troparia then — its own parts alone — and every other
  // weekday keeps the plain Beatitudes (the renderer's placeholder path).
  if (!isSunday) return buildWeekdayFeastBeatitudes(dateStr, stack);

  const tk = `tone${tone}`;
  const oct = srcs?.octoechos;
  const beatData = oct?.[tk]?.sunday?.liturgy?.beatitudes;

  // A composite blend is keyed by fixed date only; an explicitly named canon
  // (a movable feast such as the Holy Fathers Sunday) still wins.
  if (!feastCanonName) {
    const blended = buildBlendedBeatitudes(dateStr, tone, beatData, stack);
    if (blended) return blended;
  }

  const override = loadFeastBeatitudesOverride(dateStr, feastCanonName, stack);

  if (override && override.beatitudesMode === 'replace') {
    const ot = override.tone ?? tone;
    return buildOdes(override.ode3, override.ode6, ot, 'feast', null, null);
  }

  // Correct shape: dedicated resurrectional Beatitudes as a flat troparia list.
  // The last two entries are the Glory (Trinitarian) and the Both-now
  // Theotokion; the renderer maps them to the Glory / Now slots.
  if (beatData && Array.isArray(beatData.troparia)) {
    const out = [];
    if (override && override.beatitudesReplaceGloryNow) {
      // The feast canon supplies its own Glory/Theotokion tail (e.g. Holy
      // Fathers Sunday: 6 Resurrection troparia + 4 from the Fathers' Ode 3,
      // the last being the Theotokion → exactly "on 10"). Drop the Octoechos
      // Glory+Theotokion (always the trailing two of the flat shape) and append
      // the feast troparia so the render's Glory/Now slots land on the feast set.
      pushTroparia(out, beatData.troparia.slice(0, -2), tone, 'octoechos', 'Beatitude', octoechosCue(false), beatData.troparia);
      pushTroparia(out, override.ode3?.troparia, override.tone ?? tone, 'feast', 'For the Fathers', 'Troparion of the Fathers');
      pushTroparia(out, override.ode6?.troparia, override.tone ?? tone, 'feast', 'For the Fathers', 'Troparion of the Fathers');
      return out;
    }
    pushTroparia(out, beatData.troparia, tone, 'octoechos', 'Beatitude', octoechosCue(true));
    if (override) {
      const feast = [];
      pushTroparia(feast, override.ode3?.troparia, override.tone ?? tone, 'feast', 'Troparion (feast)', 'Troparion of the Feast');
      pushTroparia(feast, override.ode6?.troparia, override.tone ?? tone, 'feast', 'Troparion (feast)', 'Troparion of the Feast');
      if (feast.length) out.splice(Math.max(0, out.length - 2), 0, ...feast);
    }
    return out;
  }

  if (!beatData) {
    if (override) {
      const ot = override.tone ?? tone;
      return buildOdes(override.ode3, override.ode6, ot, 'feast', null, null);
    }
    return [];
  }

  const feastOde3 = override?.ode3 || null;
  const feastOde6 = override?.ode6 || null;
  return buildOdes(beatData.ode3, beatData.ode6, tone, 'octoechos', feastOde3, feastOde6);
}

/** Builds an interleaved troparia list for both odes.
 *  Each ode: spine Irmos + spine troparia + (feast troparia appended) + spine Theotokion. */
function buildOdes(spineOde3, spineOde6, tone, spineSrc, feastOde3, feastOde6) {
  const out = [];
  appendOde(out, spineOde3, tone, spineSrc, feastOde3, 'Ode 3');
  appendOde(out, spineOde6, tone, spineSrc, feastOde6, 'Ode 6');
  return out;
}

function appendOde(out, spine, tone, spineSrc, feast, odeLabel) {
  if (!spine) return;
  if (spine.irmos) {
    out.push(withSrc({ tone, label: `Irmos of ${odeLabel}`, source: spineSrc, text: spine.irmos, cue: CUE.generic },
      srcAt(spine, ['irmos'])));
  }
  pushTroparia(out, spine.troparia, tone, spineSrc, `Troparion of ${odeLabel}`, CUE.generic);
  if (feast) {
    pushTroparia(out, feast.troparia, tone, 'feast', `Troparion of ${odeLabel} (feast)`, CUE.generic);
  }
  if (spine.theotokion) {
    out.push(withSrc({ tone, label: `Theotokion of ${odeLabel}`, source: spineSrc, text: spine.theotokion, cue: CUE.theotokion },
      srcAt(spine, ['theotokion'])));
  }
}

/** `cue` names what the troparia are (see CUE above): a string for the whole
 *  group, or `(index, count) => string` when the name depends on position.
 *  A genre the book records on the item itself wins; absent both, generic. */
// `origin`: the stored array `troparia` was sliced from, when it was (every
// caller slices from 0, so `i` is the stored index), so a bare-string
// troparion is addressed by its own position even when the same text repeats.
function pushTroparia(out, troparia, tone, source, label, cue, origin) {
  if (!Array.isArray(troparia)) return;
  troparia.forEach((t, i) => {
    const text = typeof t === 'string' ? t : t?.text;
    // Honor a per-item label (e.g. "Glory"/"Theotokion" in the flat Beatitudes
    // shape); fall back to the caller's group label for legacy string troparia.
    const ownLabel  = (t && typeof t === 'object' && t.label) ? t.label : null;
    const itemLabel = ownLabel || label;
    const groupCue  = typeof cue === 'function' ? cue(i, troparia.length) : cue;
    if (text && text.trim()) {
      out.push(withSrc({ tone, label: itemLabel, source, text,
        cue: genreCue(ownLabel) || groupCue || CUE.generic }, srcOf(t) || srcOfItem(origin || troparia, i)));
    }
  });
}

module.exports = { buildBeatitudesTroparia };
