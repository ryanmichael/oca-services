'use strict';

const { labelSubject, preferRowLabel, isFeastWindowTitle, preferRowLabelInFeastWindow, printedLabel, namesSubjectExplicitly } = require('../_shared/hymn-label');
const makeBlock          = require('../_shared/make-block');
const { resolveSource }  = require('../_shared/resolve');
const { srcOf, srcIn }   = require('../../server-lib/sources/src-address');

/**
 * Assembles Lord I Call stichera from the calendar day's lordICall spec.
 * Interleaves psalm verses and hymns.
 */
function assembleLordICall(lordICallSpec, fixedTexts, sources) {
  const section = 'Lord, I Have Cried';
  const blocks = [
    makeBlock('lic-refrain', section, 'prayer', 'choir', fixedTexts.lordICall.refrain),
  ];

  // Read psalm bodies (Ps 140, 141). Read to the congregation, not with it —
  // one size step down, so the stichera that are interleaved with the numbered
  // verses below stay the visually dominant thing in the section.
  const psalmVerses = fixedTexts.lordICall.psalmVerses;
  const SAID = { density: 'compact' };
  blocks.push(makeBlock('ps140', section, 'prayer', 'reader', psalmVerses.psalm140.text, SAID));
  blocks.push(makeBlock('ps141', section, 'prayer', 'reader', psalmVerses.psalm141.text, SAID));

  // Assemble stichera slots in verse order (verse numbers descend: 10 → 1)
  // Build a flat map of verse → hymn across all slots
  const verseMap = {};
  for (const slot of lordICallSpec.slots) {
    const sourceTexts = resolveSource(slot.source, slot.key, sources);
    if (!sourceTexts) continue;
    slot.verses.forEach((verseNum, i) => {
      // When the slot specifies a category, filter the source's hymns to just
      // the matching ones (robust against data ordering / index drift).
      // `appendHymns` carries the resurrectional doxastichon displaced by a
      // Menaion Glory, which the typikon sings as the last numbered sticheron.
      // `appendNumberedGlory` (Triodion Sundays, lent.js) does the same from the
      // spec. When the slot wants more stichera than the tone publishes, the
      // tone's Glory text is appended if octoechos.json marks it
      // `_alsoNumberedSticheron`. The Triodion claims the Glory on those days,
      // so it cannot also sing there.
      let numberedGlory = [];
      if (slot.appendNumberedGlory && slot.source === 'octoechos'
          && (sourceTexts.hymns || []).length < slot.count) {
        const g = resolveSource('octoechos', slot.key.replace(/\.resurrectional$/, '.glory'), sources);
        if (g?.text && g._alsoNumberedSticheron) numberedGlory = [g];
      }
      const allHymns = [...(sourceTexts.hymns || []), ...(slot.appendHymns || []), ...numberedGlory];
      const hymns = slot.category
        ? allHymns.filter(h => h && h.category === slot.category)
        : allHymns;
      // When more slots than hymns (e.g. 7 resurrectional from 6 unique),
      // the first hymn is doubled (standard typikon practice: sing first sticheron twice).
      const extra = slot.count - hymns.length;
      const hymnIdx = extra > 0 && i < extra ? 0 : i - Math.max(0, extra);
      const hymn = hymns[hymnIdx] || null;
      if (hymn) {
        // Source address (GL-134): the hymn's own, or for a bare-string hymn
        // the source array's address plus its index.
        verseMap[verseNum] = { hymn, slot, src: srcIn(hymn, sourceTexts.hymns) || srcIn(hymn, slot.appendHymns) };
      }
    });
  }

  // Which slots hold stichera from MORE THAN ONE commemoration. Only those may
  // let a per-sticheron label override the slot's.
  //
  // Most labelled rows in the menaion DB carry a generic category incipit —
  // "the holy martyrs", "the venerable one", "the feast" — which is strictly
  // less informative on a choir sheet than the commemoration title the slot
  // already supplies. 2390 of 3246 lordICall rows are labelled that way, so a
  // blanket "row label wins" is a downgrade almost everywhere.
  //
  // It is an UPGRADE in exactly the mixed case, where one slot carries two
  // commemorations' stichera and a single title is wrong for some of them. On
  // 2026-08-16 the Afterfeast of the Dormition's six stichera are labelled
  // "(for the Dormition)" ×3 and "(for the Image)" ×3, because three belong to
  // the Translation of the Image Not-Made-by-Hands; all six printed as
  // "Afterfeast of the Dormition".
  //
  // The test is two distinct SUBJECTS in one slot, not two distinct label
  // strings. Comparing raw strings gets Nativity wrong: 12-25's stichera are
  // labelled "(for the Feast, by Germanus)" and "(for the Feast)", which differ
  // only in the composer attribution — all of them are the Feast's, and
  // "The Nativity of Christ" is the better thing to print. So the subject is
  // read out of the "(for X)" / "from X" form and everything after a comma —
  // the attribution — is dropped, along with any trailing melody incipit in a
  // second parenthetical ("(With what crowns)", "(Joseph of Arimathea)").
  // Label choice — which of the row's own label and the slot's to print — is
  // shared with aposticha.js. See assemblers/_shared/hymn-label.js for why a
  // bare descriptor only wins when it describes someone other than the slot's
  // own commemoration.
  //
  // Two distinct commemorations in one slot is decided on `commemorationId`
  // first, which the multi-saint merge in server-lib/assemble/for-date.js
  // carries on every row. The subject-parsing below is a fallback for slots
  // whose rows do not have it.
  //
  // Parsing alone was not enough: on 2026-10-04 the slot held four stichera of
  // Hieromartyr Hierotheus labelled "the holy hieromartyr" and two of Ven. Paul
  // the Simple labelled with his own title. Neither is in the "(for X)" form
  // labelSubject reads, so BOTH parsed to null, `subjects` was empty, and all
  // six printed under the principal's name — Paul's two hymns were attributed
  // to Hierotheus. The id is the structure; the label is a description of it.
  const mixedSlots = new Set();
  for (const slot of new Set(Object.values(verseMap).map(v => v.slot))) {
    const inSlot = Object.values(verseMap).filter(v => v.slot === slot);
    const commIds = new Set(inSlot.map(v => v.hymn.commemorationId).filter(Boolean));
    if (commIds.size > 1) { mixedSlots.add(slot); continue; }
    const subjects = new Set(
      inSlot.map(v => labelSubject(v.hymn.label)).filter(Boolean)
    );
    if (subjects.size > 1) mixedSlots.add(slot);
  }

  // Add psalm verses with stichera interleaved
  // "On 10": include Psalm 141 verses 10–9 before Psalm 129 (8–3) and Psalm 116 (2–1)
  const totalStichera = lordICallSpec.totalStichera || 8;
  const allVerses = [
    ...(totalStichera > 8 ? (psalmVerses.psalm141.verses || []) : []),
    ...psalmVerses.psalm129.verses,
    ...psalmVerses.psalm116.verses,
  ];
  for (const verse of allVerses) {
    if (verse.number > totalStichera) continue;
    blocks.push(makeBlock(
      `lic-verse-${verse.number}`, section, 'verse', 'reader',
      `V. (${verse.number}) ${verse.text}`
    ));
    if (verseMap[verse.number]) {
      const { hymn, slot, src } = verseMap[verse.number];
      blocks.push(makeBlock(
        `lic-hymn-v${verse.number}`, section, 'hymn', 'choir', hymn.text,
        // Mixed slot (see mixedSlots above) → the sticheron's own label; every
        // other slot renders exactly as before.
        // A feast-window slot (isFeastWindowTitle) gets a per-row rule too:
        // its title owns only the feast's hymns, never the co-celebrated
        // saint's that share its row.
        { tone: hymn.tone ?? slot.tone, source: slot.source,
          // printedLabel: when the row's own label wins it prints as its
          // subject only ("(for St. Gregory)(O venerable father)" → "For St.
          // Gregory"); a slot title is passed through untouched.
          label: mixedSlots.has(slot) ? printedLabel(preferRowLabel(hymn.label, slot.label), hymn.label, slot.label)
            : isFeastWindowTitle(slot.label) ? printedLabel(preferRowLabelInFeastWindow(hymn.label, slot.label), hymn.label, slot.label)
            : slot.label,
          provenance: slot.provenance || hymn.provenance, src }
      ));
    }
  }

  // Glory (and Now, when combinesGloryNow is set)
  const glorySpec = lordICallSpec.glory ?? null;
  const glorySource = glorySpec
    ? resolveSource(glorySpec.source, glorySpec.key, sources)
    : null;

  if (glorySpec && glorySource) {
    if (glorySpec.combinesGloryNow) {
      blocks.push(makeBlock('lic-glory-now-label', section, 'doxology', null,
        fixedTexts.doxology.gloryNow));
    } else {
      blocks.push(makeBlock('lic-glory-label', section, 'doxology', null,
        fixedTexts.doxology.gloryOnly));
    }
    blocks.push(makeBlock('lic-glory-hymn', section, 'hymn', 'choir', glorySource.text,
      // Same mixed-slot rule as the numbered stichera. On a day whose stichera
      // come from two commemorations the doxastikon belongs to one of them and
      // saying which is the whole point — 2026-08-16's Tone-8 Glory is labelled
      // "(for the Image)" in the DB and is exactly what the OCA order calls for
      // ("Glory… Image, Tone 8"), but printed as "Afterfeast of the Dormition".
      // A bare "Glory" label (129 rows carry it) names nothing, so it never wins.
      // `ownTone` (Triodion Sundays): the doxastichon's own tone, which differs
      // from the week's. Opt-in, so every other Glory keeps the spec tone.
      { tone: glorySpec.ownTone ? (glorySource.tone ?? glorySpec.tone) : glorySpec.tone, source: glorySpec.source,
        // Route through the shared rule rather than taking the row label raw:
        // a bare descriptor must not beat the slot's own title. On 2026-10-04
        // the Glory is labelled "the holy hieromartyr" against a slot titled
        // "Hieromartyr Hierotheus, Bishop of Athens" — same subject, and the
        // raw override printed the descriptor. preferRowLabel also handles the
        // 129 rows labelled bare "Glory", which name nothing.
        // Feast window: an explicit "(for X)" label may name the Glory's
        // saint (2026-01-12's is the Holy Fathers', which printed as
        // "Afterfeast of the Theophany"); a bare descriptor may not, because
        // on these days it is usually bleed on the feast's own doxastikon.
        label: mixedSlots.size > 0 ? printedLabel(preferRowLabel(glorySource.label, glorySpec.label), glorySource.label, glorySpec.label)
          : isFeastWindowTitle(glorySpec.label)
            ? printedLabel(preferRowLabelInFeastWindow(glorySource.label, glorySpec.label, { explicitOnly: true }), glorySource.label, glorySpec.label)
          : glorySpec.label,
        provenance: glorySpec.provenance || glorySource.provenance, src: srcOf(glorySource) }
    ));
  }

  // Now and ever — Dogmatikon or Theotokion
  // Skipped when glory already combined Glory+Now.
  // If a glory slot was configured but resolved to nothing, combine Glory+Now into one label.
  if (lordICallSpec.now && !glorySpec?.combinesGloryNow) {
    const nowSource = resolveSource(
      lordICallSpec.now.source, lordICallSpec.now.key, sources
    );
    const noGloryHymn = glorySpec && !glorySource;
    const nowLabel = noGloryHymn
      ? fixedTexts.doxology.gloryNow
      : fixedTexts.doxology.nowOnly;
    blocks.push(makeBlock('lic-now-label', section, 'doxology', null, nowLabel));
    if (nowSource) {
      // Same mixed-slot rule as the Glory above. The Menaion's own Now is
      // labelled "Theotokion" by the spec, which is right for a Theotokion and
      // wrong when the Now belongs to a co-celebrated feast: 01-01 sings
      // "Now and ever… (for the Circumcision)", which printed as "Theotokion"
      // (reference/scrape/2024-01-01.docx). Only an EXPLICIT "(for X)" label
      // may name it: a bare descriptor on a Now row is bleed from the saint's
      // header (07-21's Stavrotheotokion is labelled "the hieromartyr"), the
      // same reason the feast-window Glory above is `explicitOnly`. A row
      // labelled "Theotokion" names nothing and keeps the spec's label.
      const nowHymnLabel = (mixedSlots.size > 0 && lordICallSpec.now.source === 'menaion'
          && namesSubjectExplicitly(nowSource.label))
        ? printedLabel(preferRowLabel(nowSource.label, lordICallSpec.now.label), nowSource.label, lordICallSpec.now.label)
        : lordICallSpec.now.label;
      blocks.push(makeBlock('lic-now-hymn', section, 'hymn', 'choir', nowSource.text,
        { tone: lordICallSpec.now.tone, source: lordICallSpec.now.source, label: nowHymnLabel, provenance: lordICallSpec.now.provenance || nowSource.provenance,
          src: srcOf(nowSource) }
      ));
    }
  }

  return blocks;
}

module.exports = assembleLordICall;
