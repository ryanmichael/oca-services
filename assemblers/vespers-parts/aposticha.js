'use strict';

const { labelSubject, preferRowLabel, printedLabel, forSubject } = require('../_shared/hymn-label');
const makeBlock                    = require('../_shared/make-block');
const { resolveSource, deepGet }   = require('../_shared/resolve');
const { srcOf, srcOfItem }         = require('../../server-lib/sources/src-address');
const { VERSE_SRC }                = require('../_shared/verse-src');

function assembleAposticha(apostichaSpec, calendarDay, fixedTexts, sources) {
  // A sticheron whose own label names a DIFFERENT commemoration than the slot's
  // beats the slot's label, which carries the principal's title. Inside a feast
  // window that title is wrong for whichever hymns belong to the co-celebrated
  // saint: on 2026-08-16 the aposticha Glory is the Image's and the
  // Now-and-ever is the Dormition's, and both printed under a single wrong
  // heading.
  //
  // Until 2026-08-29 this only recognised the "(for X)" / "from X" form, so the
  // bare-descriptor family never won and 2026-08-30's aposticha Glory — row
  // 9041, "the holy forerunner" — printed as "Saint Alexander, Patriarch of
  // Constantinople". Same rule as lord-i-call.js, now literally the same code.
  // Both rules hand their choice to printedLabel, which prints a winning row
  // label as its subject only and leaves the slot's title untouched
  // (features/hymn-label-choice.md, "Printed form").
  const preferOwn = (own, slot) =>
    printedLabel(labelSubject(own) ? preferRowLabel(own, slot) : (slot || own), own, slot);

  // The "Now and ever" slot keeps the NARROW rule: only an explicit "(for X)" /
  // "from X" label may override it. Its heading is structural — what is sung
  // there is defined by the position — so a bare descriptor must never win.
  // 2026-11-27 row 9466 is plainly a Theotokion ("Thou art mine aid and
  // protection, O all-immaculate one") but carries the mis-keyed label "the
  // venerable martyr", which would have printed over the Theotokion. The
  // explicit form still wins, because 2026-08-16 legitimately sings the
  // Dormition's sticheron there: "(for the Dormition, by the Emperor Leo the
  // Wise)".
  const namesCommemoration = (label) => !!label && /(?:^|\()\s*(?:for|from)\s+/i.test(label);
  const preferOwnAtNow = (own, slot) => printedLabel(namesCommemoration(own) ? own : (slot || own), own, slot);

  // The NUMBERED stichera print the slot's title (the principal's) unless the
  // section is MIXED: its Menaion rows (numbered, Glory, Now) name two or more
  // commemorations in the explicit "(for X)" form. Then a numbered sticheron
  // whose own row says "(for X)" prints that subject, the same per-row choice
  // as Lord I Call's mixed slots (lord-i-call.js).
  //
  // 12-31 evening (01-01): the Circumcision's row holds St. Basil's three
  // "(for St. Basil, by Byzas)"…, his Glory "(for St. Basil)" and the feast's
  // Now "(for the Circumcision)" (reference/scrape/2024-01-01.docx). The Glory
  // and Now already printed their own subjects, but the three numbered hymns
  // printed under "The Circumcision of our Lord…".
  //
  // Why this narrow (GL-004, measured over every 2026-2027 Vespers and Vigil,
  // base and Tyler): letting every numbered row label compete moved headings
  // on 28 dates across the Triodion and Pentecostarion; Menaion slots only
  // still moved 10, among them 6-23 and 6-28, whose fixed-date rows hold
  // Pentecostarion stichera labelled "(from the Pentecostarion)", and 11-21,
  // where a bare "the holy apostle" bleed would have printed over the Entry's
  // hymns. The mixed-section test moves 12-31 alone.
  const menaionLabel = (spec) => (spec && spec.source === 'menaion' && spec.key)
    ? deepGet(sources.menaion, spec.key)?.label : null;
  const sectionSubjects = new Set([
    ...(apostichaSpec.slots || []).map(menaionLabel),
    menaionLabel(apostichaSpec.glory), menaionLabel(apostichaSpec.now),
  ].map(forSubject).filter(Boolean));
  const mixedSection = sectionSubjects.size > 1;
  const numberedLabel = (slot, row) =>
    (mixedSection && slot.source === 'menaion' && forSubject(row?.label))
      ? printedLabel(preferRowLabel(row.label, slot.label), row.label, slot.label)
      : slot.label;

  const section = 'Aposticha';
  const blocks = [];

  // Determine which aposticha psalm verses to use.
  // Sunday Great Vespers — whether the calendar entry has dayOfWeek='saturday'
  // (Saturday-evening date) or 'sunday' (date-shifted next-day entry) — uses
  // Ps. 92 verses ("The Lord is King…"). Lenten Saturdays use Ps. 122
  // (defaultVerses) instead.
  const isGreatVespers = calendarDay.vespers.serviceType === 'greatVespers';
  const isSundayVespers = isGreatVespers &&
    ['saturday', 'sunday'].includes(calendarDay.dayOfWeek);
  const isLentenSaturday = isSundayVespers &&
    calendarDay.dayOfWeek === 'saturday' &&
    calendarDay.liturgicalContext?.season === 'greatLent';
  const isPaschalVespers = calendarDay.vespers?.paschalAposticha ||
    (calendarDay.liturgicalContext?.season === 'brightWeek' && calendarDay.dayOfWeek === 'sunday');
  // A feast with its own Aposticha verses names them (`verseSet`). Thomas,
  // Ascension and Pentecost each have their own psalm (147, 46, 50 in the OCA
  // texts). Without this they fell through to the Paschal Ps. 67 or the weekday
  // Ps. 122 verses.
  const feastVerses = apostichaSpec.verseSet
    && fixedTexts.aposticha.feastVerses?.[apostichaSpec.verseSet];
  const verseTexts = feastVerses ? feastVerses : isPaschalVespers
    ? fixedTexts.aposticha.paschalVerses
    : (isSundayVespers && !isLentenSaturday)
      ? fixedTexts.aposticha.saturdayVerses
      : fixedTexts.aposticha.defaultVerses;

  let idiomelon = null;

  for (let i = 0; i < apostichaSpec.slots.length; i++) {
    const slot = apostichaSpec.slots[i];

    if (slot.repeatPrevious) {
      // Insert psalm verse then repeat previous idiomelon
      if (verseTexts[i - 1]) {
        blocks.push(makeBlock(`apost-verse-${i}`, section, 'verse', 'reader',
          `V. ${verseTexts[i - 1]}`));
      }
      if (idiomelon) {
        blocks.push(makeBlock(`apost-repeat-${i}`, section, 'hymn', 'choir',
          idiomelon.text, { tone: idiomelon.tone, source: idiomelon.source, provenance: idiomelon.provenance, src: idiomelon.src }));
      }
      continue;
    }

    // Resolve text: 'fixed' source reads from fixedTexts, others from variable sources
    let sourceObj, slotSource;
    if (slot.source === 'fixed') {
      const text = deepGet(fixedTexts, slot.key);
      sourceObj = text ? { text } : null;
      slotSource = 'pentecostarion';
    } else {
      sourceObj = resolveSource(slot.source, slot.key, sources);
      slotSource = slot.source;
    }
    if (!sourceObj) continue;

    const prov = slot.provenance || sourceObj.provenance;
    // A rubric the book prints between stichera, e.g. Bright Week's "(Then the
    // Paschal Stichera with their verses from Psalm 67)".
    if (slot.rubricBefore) {
      const rubric = deepGet(fixedTexts, slot.rubricBefore);
      if (rubric) blocks.push(makeBlock(`apost-rubric-${i}`, section, 'rubric', null, rubric));
    }
    // Prefer the hymn's own tone (from the source) over the slot's outer tone,
    // which is often the weekly tone (0 for fixed-tone feasts).
    const effTone = sourceObj.tone || slot.tone;
    if (slot.position === 1) {
      // First sticheron — no preceding verse, just the hymn
      blocks.push(makeBlock(`apost-idiomelon`, section, 'hymn', 'choir',
        sourceObj.text, { tone: effTone, source: slotSource, label: numberedLabel(slot, sourceObj), provenance: prov, src: srcOf(sourceObj) }));
      idiomelon = { text: sourceObj.text, tone: effTone, source: slotSource, provenance: prov, src: srcOf(sourceObj) };
    } else {
      // Subsequent stichera — verse then hymn
      // Prefer explicit verse from slot spec (e.g. Holy Friday), fall back to fixed verse table
      // `noVerse`: the book runs this sticheron straight on from the last
      // (Bright Friday's first Spring sticheron). `verseIndex` re-bases the
      // verse table when a verseless sticheron precedes it.
      const verseIndex = slot.verseIndex ?? slot.position - 2;
      const verseText = slot.noVerse ? null : (slot.verse || verseTexts[verseIndex]);
      if (verseText) {
        // Source address of a proper verse (GL-134); the fixed verse tables
        // are fixed text and carry none.
        const verseSrc = slot.verse ? (slot[VERSE_SRC] || null)
          : (feastVerses ? srcOfItem(verseTexts, verseIndex) : null);
        blocks.push(makeBlock(`apost-verse-${i}`, section, 'verse', 'reader',
          `V. ${verseText}`, { src: verseSrc }));
      }
      blocks.push(makeBlock(`apost-hymn-${i}`, section, 'hymn', 'choir',
        sourceObj.text, { tone: effTone, source: slotSource, label: numberedLabel(slot, sourceObj), provenance: prov, src: srcOf(sourceObj) }));
    }
  }

  // Glory + Now
  if (apostichaSpec.glory) {
    let glorySource, glorySrc;
    if (apostichaSpec.glory.source === 'fixed') {
      const text = deepGet(fixedTexts, apostichaSpec.glory.key);
      glorySource = text ? { text } : null;
      glorySrc = 'pentecostarion';
    } else {
      glorySource = resolveSource(apostichaSpec.glory.source, apostichaSpec.glory.key, sources);
      glorySrc = apostichaSpec.glory.source;
    }
    if (apostichaSpec.glory.combinesGloryNow) {
      blocks.push(makeBlock('apost-glory-now-label', section, 'doxology', null,
        fixedTexts.doxology.gloryNow));
    } else {
      blocks.push(makeBlock('apost-glory-label', section, 'doxology', null,
        fixedTexts.doxology.gloryOnly));
    }
    if (glorySource) {
      blocks.push(makeBlock('apost-glory-hymn', section, 'hymn', 'choir',
        withAppended(glorySource.text, apostichaSpec.glory.appendKey, fixedTexts), { tone: glorySource.tone || apostichaSpec.glory.tone, source: glorySrc, label: preferOwn(glorySource.label, apostichaSpec.glory.label), provenance: apostichaSpec.glory.provenance || glorySource.provenance, src: srcOf(glorySource) }));
    }
  }

  // A combined "Glory… now and ever" label folds the Now into the doxastichon,
  // so a separate Now would print a second label and a second hymn. Great Feasts
  // hit this: Transfiguration rendered its Tone 6 doxastichon and then an
  // Octoechos Theotokion underneath. Mirrors the guard in lord-i-call.js.
  if (apostichaSpec.now && !apostichaSpec.glory?.combinesGloryNow) {
    let nowSource, nowSrc;
    if (apostichaSpec.now.source === 'fixed') {
      const text = deepGet(fixedTexts, apostichaSpec.now.key);
      nowSource = text ? { text } : null;
      nowSrc = 'pentecostarion';
    } else {
      nowSource = resolveSource(apostichaSpec.now.source, apostichaSpec.now.key, sources);
      nowSrc = apostichaSpec.now.source;
    }
    // With no Glory slot at all, the reader still says "Glory…" — it runs
    // straight on into "now and ever" and the Theotokion follows. Printing
    // "Now and ever" alone dropped the Glory on every weekday evening without
    // a Menaion doxastichon (82 a year): the weekday generator ships
    // `glory: null` for the server to fill, and nothing fills it on those days.
    // Caught in church at Tyler on 2026-12-02. Connie's sheets spell out the
    // rule: "Glory… ‹insert Glory verse, if it exists, or else continue with
    // 'now and ever'›". Mirrors lord-i-call.js.
    //
    // A Glory slot that RESOLVED to nothing is deliberately not folded in
    // here: it means a doxastichon is missing from the data, and the bare
    // "Glory" label keeps that visible rather than looking finished.
    const nowLabel = apostichaSpec.glory
      ? fixedTexts.doxology.nowOnly
      : fixedTexts.doxology.gloryNow;
    blocks.push(makeBlock('apost-now-label', section, 'doxology', null, nowLabel));
    if (nowSource) {
      blocks.push(makeBlock('apost-now-hymn', section, 'hymn', 'choir',
        withAppended(nowSource.text, apostichaSpec.now.appendKey, fixedTexts), { tone: nowSource.tone || apostichaSpec.now.tone, source: nowSrc, label: preferOwnAtNow(nowSource.label, apostichaSpec.now.label), provenance: apostichaSpec.now.provenance || nowSource.provenance, src: srcOf(nowSource) }));
    }
  }

  return blocks;
}

// "This is the day of resurrection… and so let us cry:" is stored without the
// "Christ is risen… (thrice)" it introduces (the scraper took those lines for
// the troparion). `appendKey` names the fixed text that completes the hymn; a
// row that already carries it is left alone.
function withAppended(text, appendKey, fixedTexts) {
  if (!appendKey || !text) return text;
  const tail = deepGet(fixedTexts, appendKey);
  if (!tail || /Christ is risen from the dead/i.test(text)) return text;
  return `${text.replace(/\s+$/, '')}\n${tail}`;
}

module.exports = assembleAposticha;
