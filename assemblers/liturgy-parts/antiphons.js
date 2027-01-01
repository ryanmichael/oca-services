'use strict';

const makeBlock = require('../_shared/make-block');
const mustGet   = require('../_shared/must-get');
const warnings  = require('../_shared/warnings');
const { provenanceOf } = require('../_shared/provenance');
const { srcIn, withSrcOf } = require('../../server-lib/sources/src-address');
const { srcOf, fieldSrc } = require('./src-field');

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function _litFeastAntiphon(antiphon, sectionName, prefix) {
  const blocks = [];
  if (!antiphon) return blocks;
  if (!antiphon.verses && !antiphon.glory) {
    warnings.push({ source: 'spec', key: `liturgy.${prefix}`, scope: sectionName,
      detail: 'antiphon present but has neither `verses` nor `glory` — nothing to render' });
    return blocks;
  }
  // The feast's (or Pascha's) own psalm verses and refrains. The "Glory…"
  // doxology between them is fixed text.
  const prov = provenanceOf(antiphon);
  if (antiphon.verses) {
    antiphon.verses.forEach((v, i) => {
      blocks.push(makeBlock(`${prefix}-v${i}`, sectionName, 'verse', 'choir', v,
        { ...prov, src: srcIn(v, antiphon.verses) }));
      blocks.push(makeBlock(`${prefix}-r${i}`, sectionName, 'response', 'choir', antiphon.refrain,
        { ...prov, src: fieldSrc(antiphon, 'refrain') }));
    });
  }
  if (antiphon.glory) {
    blocks.push(makeBlock(`${prefix}-glory`, sectionName, 'doxology', 'choir', antiphon.glory));
    // `gloryRefrain: false` — the Glory runs straight on (into "Only-begotten
    // Son", on the Tyler Theophany sheets), with no refrain after it.
    if (antiphon.gloryRefrain !== false) {
      blocks.push(makeBlock(`${prefix}-grefrain`, sectionName, 'response', 'choir',
        antiphon.gloryRefrain || antiphon.refrain,
        { ...prov, src: fieldSrc(antiphon, antiphon.gloryRefrain ? 'gloryRefrain' : 'refrain') }));
    }
  }
  return blocks;
}

function _litTypicalAntiphon1(f, opts = {}) {
  const section = 'First Antiphon';
  const a = mustGet(f, 'typical-antiphon-1', { scope: section });
  if (!a || !a.verses) return [];
  const blocks = [];
  a.verses.forEach((v, i) => {
    blocks.push(makeBlock(`a1-v${i}`, section, 'verse', 'choir', v));
  });

  // Parish rubric `antiphons.gloryAfterLittleLitany`: some parishes do not sing
  // the concluding "Glory… now and ever…" here. Instead a bare "Glory to the
  // Father…" comes at the end of the Little Litany that follows, immediately
  // before Psalm 145, and "Now and ever…" stays at the close of the Second
  // Antiphon. St. John of Damascus (Tyler) sings it this way — their choir book
  // carries a separate piece headed `"Glory . . ." before Psalm 145` and none at
  // the end of Psalm 102; confirmed with the choir director 2026-08-08.
  //
  // The antiphon's refrain still closes the section — only the doxology moves.
  const gloryMoves = opts.rubrics?.antiphons?.gloryAfterLittleLitany === true;

  if (a.glory && !gloryMoves) {
    blocks.push(makeBlock('a1-glory', section, 'doxology', 'choir', a.glory));
    // A set sung without the refrain (a seasonal layer blanks it) must not
    // leave an empty response block behind the doxology.
    if (a.gloryRefrain || a.refrain) {
      blocks.push(makeBlock('a1-grefrain', section, 'response', 'choir',
        a.gloryRefrain || a.refrain));
    }
  } else if (gloryMoves && (a.gloryRefrain || a.refrain)) {
    blocks.push(makeBlock('a1-refrain', section, 'response', 'choir',
      a.gloryRefrain || a.refrain));
  }
  return blocks;
}

function _litTypicalAntiphon2(f) {
  const section = 'Second Antiphon';
  const a  = mustGet(f, 'typical-antiphon-2', { scope: section });
  if (!a || !a.verses) return [];
  const blocks = [];
  a.verses.forEach((v, i) => {
    blocks.push(makeBlock(`a2-v${i}`, section, 'verse', 'choir', v));
  });
  if (a.glory) {
    // The Second Antiphon's concluding doxology is followed directly by the
    // "Only-begotten Son" hymn (pushed in liturgy.js), which takes the place
    // of the refrain at "Now and ever" — so, unlike Antiphon 1, no concluding
    // "Save us, O Son of God" refrain is sung here. Guarded by L35.
    blocks.push(makeBlock('a2-glory', section, 'doxology', 'choir', a.glory));
  }
  return blocks;
}

function _litLittleLitany(f, exclamationKey, prefix) {
  const section = 'Little Litany';
  const lit = mustGet(f, 'little-litany', { scope: section });
  if (!lit) return [];
  return [
    makeBlock(`${prefix}-ll-opening`,    section, 'prayer',   'deacon', lit.opening),
    makeBlock(`${prefix}-ll-response`,   section, 'response', 'choir',  lit.response),
    makeBlock(`${prefix}-ll-petition`,   section, 'prayer',   'deacon', lit.petition),
    makeBlock(`${prefix}-ll-comm`,       section, 'prayer',   'deacon', lit.commemoration),
    makeBlock(`${prefix}-ll-comm-resp`,  section, 'response', 'choir',  lit.commemorationResponse),
    makeBlock(`${prefix}-ll-excl`,       section, 'prayer',   'priest', lit[exclamationKey]),
    makeBlock(`${prefix}-ll-amen`,       section, 'response', 'choir',  lit.amen),
  ];
}

function _litBeatitudes(beatitudesSpec, f, opts = {}) {
  const section = 'Third Antiphon';
  const beat = mustGet(f, 'beatitudes', { scope: section });
  if (!beat || !beat.verses) return [];
  const verses  = beat.verses;
  const blocks  = [];

  // Parish rubric: in some Slavic/Sluzhebnik parishes the canon troparia
  // interpolated between Beatitude verses are recited by the Reader rather
  // than sung by the choir. Beatitude verses themselves are always choir.
  const tropSpeaker = opts.rubrics?.antiphons?.beatitudesTropariaReaderLed
    ? 'reader' : 'choir';

  // Parish rubric: print the Reader's troparia as cues. Presentation only —
  // the API keeps every text; a print renderer that is asked to swaps each
  // troparion for its `print.cue` and sets the Beatitude verses, which the pew
  // now follows, as sung text (features/beatitudes-print-cues.md). Only where
  // the Reader reads them: a troparion the choir sings is the pew's to follow.
  const printCues = !!opts.rubrics?.antiphons?.beatitudesTropariaPrintAsCues
    && tropSpeaker === 'reader';
  const verseExtra = printCues ? { print: { emphasis: 'sung' } } : undefined;
  const tropExtra  = (t) => {
    // An untagged troparion is a variable text we cannot trace: 'unknown',
    // never '' (which read as "no source" and dropped out of every count).
    const x = { tone: t.tone, label: t.label, ...provenanceOf(t), src: srcOf(t) };
    if (printCues) x.print = { cue: t.cue || 'Troparion' };
    return x;
  };

  // Opening verse sung three times (choir)
  blocks.push(makeBlock('beat-open', section, 'prayer', 'choir', verses[0]));

  if (!beatitudesSpec || !beatitudesSpec.troparia || beatitudesSpec.troparia.length === 0) {
    blocks.push(makeBlock('beat-rubric', section, 'rubric', null,
      'Beatitudes troparia for this day are not yet in the system. Verses continue without interspersed troparia.'));
    // The ten Beatitudes only, ending at "Rejoice, and be glad…". The
    // "Glory…" and "Now and ever…" stichoi (verses[11], verses[12]) exist to
    // carry the last two troparia — the hymn to the Trinity and the Theotokion
    // — so with no troparia inserted they are not sung: the Beatitudes are
    // sung straight through and end at "Rejoice" (Royster, The Third Antiphon;
    // heard at St John of Damascus, Tyler, 2026-12-04, where the Glory/Now came
    // among the kontakia instead). Same 1..10 slice as the troparia path below.
    verses.slice(1, 11).forEach((v, i) =>
      blocks.push(makeBlock(`beat-v${i + 1}`, section, 'verse', 'choir', v)));
    return blocks;
  }

  const tropList = [];
  for (const group of beatitudesSpec.troparia) {
    if (group.text) {
      tropList.push(withSrcOf({
        tone:   group.tone,
        label:  group.label || '',
        source: group.source || '',
        _source: group._source,
        text:   group.text,
        cue:    group.cue,
      }, group));
    } else {
      // Group declares a count but no text — flag once for surfacing in
      // `blocks._warnings`. In production the placeholder text is suppressed
      // (entry kept with text=null so the slot is skipped silently when
      // rendered); in dev the indexed placeholder is emitted to make the gap
      // obvious to the author.
      //
      // `reserved` opts out of that dev placeholder. An unsourced slot is one of
      // two different things: work in progress, where a loud [Text to be
      // sourced.] is exactly right; or a text known not to exist in any book we
      // hold, which must simply be silent while still OCCUPYING its slot, since
      // the right-alignment below would otherwise slide every earlier troparion
      // onto the wrong stichos. Only the first should depend on NODE_ENV — what
      // a parish sings must not.
      warnings.push({ source: 'spec', key: 'liturgy.beatitudes', scope: section,
        detail: `troparion group "${group.label || ''}" has count=${group.count} but no text` });
      for (let n = 0; n < (group.count || 1); n++) {
        tropList.push({
          tone:   group.tone,
          label:  group.label || '',
          source: group.source || '',
          _source: group._source,
          text:   (IS_PRODUCTION || group.reserved) ? null
                  : `[${group.label} — troparion ${n + 1} of ${group.count}. Text to be sourced.]`,
          cue:    group.cue,
        });
      }
    }
  }

  // 12 total slots: 10 paired beatitude verses + Glory + Now and ever.
  // "On N" means N troparia, right-aligned into these 12 slots.
  const totalSlots = 12;
  const startSlot = totalSlots - tropList.length;

  const pairedVerses = verses.slice(1, 11);
  pairedVerses.forEach((verse, i) => {
    blocks.push(makeBlock(`beat-v${i + 1}`, section, 'verse', 'choir', verse, verseExtra));
    const tropIdx = i - startSlot;
    if (tropIdx >= 0 && tropIdx < tropList.length) {
      const t = tropList[tropIdx];
      if (t.text) {
        blocks.push(makeBlock(`beat-t${i + 1}`, section, 'hymn', tropSpeaker, t.text, tropExtra(t)));
      }
    }
  });

  blocks.push(makeBlock('beat-glory', section, 'doxology', null, verses[11], verseExtra));
  const gloryIdx = 10 - startSlot;
  if (gloryIdx >= 0 && gloryIdx < tropList.length) {
    const g = tropList[gloryIdx];
    if (g.text) {
      blocks.push(makeBlock('beat-glory-t', section, 'hymn', tropSpeaker, g.text, tropExtra(g)));
    }
  }

  blocks.push(makeBlock('beat-now', section, 'doxology', null, verses[12], verseExtra));
  const nowIdx = 11 - startSlot;
  if (nowIdx >= 0 && nowIdx < tropList.length) {
    const t = tropList[nowIdx];
    if (t.text) {
      blocks.push(makeBlock('beat-theos', section, 'hymn', tropSpeaker, t.text, tropExtra(t)));
    }
  }

  return blocks;
}

// ── Sunday antiphons sung as refrains only (rubric antiphons.sundayRefrainsOnly)
//
// The Antiochian Archdiocese's ordinary Sunday (GL-062; ruling GL-033,
// 2026-12-21): no psalm verses, only the refrains; the Third Antiphon is the
// resurrectional troparion of the tone, and there are no Beatitudes
// (projects/antiochian-liturgy/RESEARCH-parity.md; research/liturgy-practice.md
// A.2). The refrains are the typical antiphons' own fixed text, so a
// translation overlay that rewords `typical-antiphon-1.refrain` rewords them
// here too. A jurisdiction's propers file still replaces any of the three
// sections whole.

/** First Antiphon: its refrain, then "Glory… now and ever" and the refrain
 *  again (the doxology moves to the Little Litany under
 *  antiphons.gloryAfterLittleLitany, exactly as with the verses). */
function _litRefrainAntiphon1(f, opts = {}) {
  const section = 'First Antiphon';
  const a = mustGet(f, 'typical-antiphon-1', { scope: section });
  if (!a || !a.refrain) return [];
  const blocks = [makeBlock('a1-r0', section, 'response', 'choir', a.refrain)];
  if (a.glory && opts.rubrics?.antiphons?.gloryAfterLittleLitany !== true) {
    blocks.push(makeBlock('a1-glory', section, 'doxology', 'choir', a.glory));
    blocks.push(makeBlock('a1-grefrain', section, 'response', 'choir', a.gloryRefrain || a.refrain));
  }
  return blocks;
}

/** Second Antiphon: its Sunday refrain, then "Glory… now and ever"; the
 *  "Only-begotten Son" that follows is pushed in liturgy.js, as always. */
function _litRefrainAntiphon2(f) {
  const section = 'Second Antiphon';
  const a = mustGet(f, 'typical-antiphon-2', { scope: section });
  if (!a || !a.refrain) return [];
  const blocks = [makeBlock('a2-r0', section, 'response', 'choir', a.refrain)];
  if (a.glory) blocks.push(makeBlock('a2-glory', section, 'doxology', 'choir', a.glory));
  return blocks;
}

/** Third Antiphon: the resurrectional troparion of the tone, the same hymn
 *  (and the same source) the Troparia open with. */
function _litResurrectionalThirdAntiphon(trop) {
  const section = 'Third Antiphon';
  const blocks = [];
  if (trop.rubric) blocks.push(makeBlock('a3-rubric', section, 'rubric', null, trop.rubric));
  blocks.push(makeBlock('a3-trop', section, 'hymn', 'choir', trop.text,
    { tone: trop.tone, ...provenanceOf(trop), src: srcOf(trop) }));
  return blocks;
}

module.exports = {
  _litFeastAntiphon,
  _litTypicalAntiphon1,
  _litTypicalAntiphon2,
  _litLittleLitany,
  _litBeatitudes,
  _litRefrainAntiphon1,
  _litRefrainAntiphon2,
  _litResurrectionalThirdAntiphon,
};
