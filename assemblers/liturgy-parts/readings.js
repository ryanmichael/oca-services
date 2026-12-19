'use strict';

const makeBlock = require('../_shared/make-block');
const mustGet   = require('../_shared/must-get');
const { provenanceOf } = require('../_shared/provenance');
const { fieldSrc, itemSrc } = require('./src-field');

// Hard-coded English fallbacks for the readings flow. Used only if the
// `readings` slice is missing from liturgy-fixed.json (or stripped by an
// overlay). The normal path reads from `f.readings`, which is overlay-
// translatable.
const FALLBACK = {
  wisdom:                       'Wisdom!',
  letUsAttend:                  'Let us attend.',
  peaceBeUntoThee:              'Peace be unto thee.',
  peaceBeUntoAll:               'Peace be unto all.',
  andToThySpirit:               'And to thy spirit.',
  alleluiaThrice:               'Alleluia! Alleluia! Alleluia!',
  alleluia:                     'Alleluia!',
  wisdomAriseGospel:            'Wisdom! Arise! Let us hear the Holy Gospel.',
  gloryToTheeOLord:             'Glory to Thee, O Lord, glory to Thee.',
  epistleReadingFromTemplate:   'The reading from the (book).',
  gospelReadingFromTemplate:    'The reading of the Holy Gospel according to (book).',
};

function readingsStrings(f) {
  const r = mustGet(f, 'readings', { scope: 'Readings strings' }) || {};
  return new Proxy(FALLBACK, {
    get(fb, key) {
      return Object.prototype.hasOwnProperty.call(r, key) ? r[key] : fb[key];
    },
  });
}

function fmt(template, vars) {
  return Object.keys(vars).reduce(
    (acc, k) => acc.split(`(${k})`).join(vars[k]),
    template
  );
}

function _litProkeimenon(prok) {
  const section = 'Prokeimenon';
  if (!prok) return [];
  const prov = provenanceOf(prok);
  const blocks = [
    makeBlock('prok-rubric', section, 'prayer', 'deacon',
      (prok.label ? `The prokeimenon in Tone ${prok.tone}: ${prok.label}` : `The prokeimenon in Tone ${prok.tone}.`)),
    makeBlock('prok-refrain',  section, 'hymn',  'choir',  prok.refrain, { tone: prok.tone, ...prov, src: fieldSrc(prok, 'refrain') }),
    makeBlock('prok-verse',    section, 'verse',  'reader', `V. ${prok.verse}`, { ...prov, src: fieldSrc(prok, 'verse') }),
    makeBlock('prok-refrain2', section, 'hymn',  'choir',  prok.refrain, { tone: prok.tone, ...prov, src: fieldSrc(prok, 'refrain') }),
  ];
  // Co-celebrated saint's prokeimenon: rubric + refrain (no verse, per OCA layout).
  if (prok.secondary) {
    const sec = prok.secondary;
    blocks.push(makeBlock('prok-2-rubric', section, 'rubric', null,
      `Tone ${sec.tone} Prokeimenon (${sec.label || ''}):`));
    blocks.push(makeBlock('prok-2-refrain', section, 'hymn', 'choir', sec.refrain,
      { tone: sec.tone, ...provenanceOf(sec), src: fieldSrc(sec, 'refrain') }));
  }
  return blocks;
}

function _litEpistle(epistle, f) {
  const section = 'Epistle Reading';
  if (!epistle) return [];
  const r = readingsStrings(f);
  // The announcement names the book, so it is tagged with the reading; the
  // deacon's and priest's lines around it are fixed text.
  const prov = provenanceOf(epistle);
  const blocks = [
    makeBlock('ep-wisdom',  section, 'prayer',  'deacon', r.wisdom),
    makeBlock('ep-reader',  section, 'prayer',  'reader',
      fmt(r.epistleReadingFromTemplate, { book: epistle.book || 'Epistle' }), prov),
    makeBlock('ep-attend',  section, 'prayer',  'deacon', r.letUsAttend),
  ];
  if (epistle.text) {
    blocks.push(makeBlock('ep-ref', section, 'rubric', null, epistle.display || `${epistle.book} ${epistle.pericope}`, prov));
    blocks.push(makeBlock('ep-text', section, 'prayer', 'reader', epistle.text, { density: 'compact', ...prov }));
  } else {
    blocks.push(makeBlock('ep-text', section, 'prayer', 'reader',
      `[${epistle.display || `${epistle.book} ${epistle.pericope}`}]`, prov));
  }
  // Sunday-cycle pericope read as one with the primary — no second
  // announcement, the reader continues (Sunday Before the Exaltation).
  if (epistle.continuation) {
    const c = epistle.continuation;
    blocks.push(makeBlock('ep-cont-ref', section, 'rubric', null, c.display, prov));
    blocks.push(makeBlock('ep-cont-text', section, 'prayer', 'reader',
      c.text || `[${c.display}]`, c.text ? { density: 'compact', ...prov } : prov));
  }
  // Co-celebrated saint's epistle, read immediately after the first.
  if (epistle.secondary) {
    const sec = epistle.secondary;
    blocks.push(makeBlock('ep-2-reader', section, 'prayer', 'reader',
      fmt(r.epistleReadingFromTemplate, { book: sec.book || 'Epistle' }), prov));
    if (sec.text) {
      blocks.push(makeBlock('ep-2-ref', section, 'rubric', null, sec.display, prov));
      blocks.push(makeBlock('ep-2-text', section, 'prayer', 'reader', sec.text, { density: 'compact', ...prov }));
    } else {
      blocks.push(makeBlock('ep-2-text', section, 'prayer', 'reader', `[${sec.display}]`, prov));
    }
  }
  blocks.push(
    makeBlock('ep-peace',   section, 'prayer',  'priest', r.peaceBeUntoThee),
    makeBlock('ep-peace-r', section, 'response', 'choir',  r.andToThySpirit),
  );
  return blocks;
}

function _litAlleluia(alleluia, f) {
  const section = 'Alleluia';
  if (!alleluia) return [];
  const r = readingsStrings(f);
  // The verses are the proper's; "Alleluia!" between them is fixed text.
  const prov = provenanceOf(alleluia);
  const blocks = [
    makeBlock('all-rubric', section, 'rubric', null,
      (alleluia.label ? `Alleluia in Tone ${alleluia.tone}: ${alleluia.label}` : `Alleluia in Tone ${alleluia.tone}.`)),
    makeBlock('all-text',   section, 'hymn',  'choir', r.alleluiaThrice,
      { tone: alleluia.tone }),
  ];
  (alleluia.verses || []).forEach((v, i) => {
    blocks.push(makeBlock(`all-v${i}`, section, 'verse', 'reader', `V. ${v}`, { ...prov, src: itemSrc(alleluia, 'verses', v) }));
    blocks.push(makeBlock(`all-r${i}`, section, 'hymn',  'choir', r.alleluia));
  });
  // Co-celebrated saint's alleluia verse(s) follow in the saint's tone.
  if (alleluia.secondary) {
    const sec = alleluia.secondary;
    blocks.push(makeBlock('all-2-rubric', section, 'rubric', null,
      `Tone ${sec.tone}${sec.label ? ` (${sec.label})` : ''}:`));
    (sec.verses || []).forEach((v, i) => {
      blocks.push(makeBlock(`all-2-v${i}`, section, 'verse', 'reader', `V. ${v}`, { ...provenanceOf(sec), src: itemSrc(sec, 'verses', v) }));
      blocks.push(makeBlock(`all-2-r${i}`, section, 'hymn', 'choir', r.alleluia));
    });
  }
  return blocks;
}

function _litGospel(gospel, f) {
  const section = 'Gospel Reading';
  if (!gospel) return [];
  const r = readingsStrings(f);
  const prov = provenanceOf(gospel);
  const blocks = [
    makeBlock('gos-deacon',  section, 'prayer',  'deacon', r.wisdomAriseGospel),
    makeBlock('gos-peace',   section, 'prayer',  'priest', r.peaceBeUntoAll),
    makeBlock('gos-peace-r', section, 'response', 'choir', r.andToThySpirit),
    makeBlock('gos-rubric',  section, 'prayer',  'priest',
      fmt(r.gospelReadingFromTemplate, { book: gospel.book }), prov),
    makeBlock('gos-attend',  section, 'response', 'choir', r.gloryToTheeOLord),
  ];
  if (gospel.text) {
    blocks.push(makeBlock('gos-ref', section, 'rubric', null, gospel.display || `${gospel.book} ${gospel.pericope}`, prov));
    blocks.push(makeBlock('gos-text', section, 'prayer', 'reader', gospel.text, { density: 'compact', ...prov }));
  } else {
    blocks.push(makeBlock('gos-text', section, 'prayer', 'reader',
      `[${gospel.display || `${gospel.book} ${gospel.pericope}`}]`, prov));
  }
  // Sunday-cycle pericope read as one with the primary (see epistle).
  if (gospel.continuation) {
    const c = gospel.continuation;
    blocks.push(makeBlock('gos-cont-ref', section, 'rubric', null, c.display, prov));
    blocks.push(makeBlock('gos-cont-text', section, 'prayer', 'reader',
      c.text || `[${c.display}]`, c.text ? { density: 'compact', ...prov } : prov));
  }
  // Co-celebrated saint's gospel, read immediately after the first.
  if (gospel.secondary) {
    const sec = gospel.secondary;
    blocks.push(makeBlock('gos-2-rubric', section, 'prayer', 'priest',
      fmt(r.gospelReadingFromTemplate, { book: sec.book }), prov));
    if (sec.text) {
      blocks.push(makeBlock('gos-2-ref', section, 'rubric', null, sec.display, prov));
      blocks.push(makeBlock('gos-2-text', section, 'prayer', 'reader', sec.text, { density: 'compact', ...prov }));
    } else {
      blocks.push(makeBlock('gos-2-text', section, 'prayer', 'reader', `[${sec.display}]`, prov));
    }
  }
  blocks.push(makeBlock('gos-end', section, 'response', 'choir', r.gloryToTheeOLord));
  return blocks;
}

module.exports = {
  _litProkeimenon,
  _litEpistle,
  _litAlleluia,
  _litGospel,
};
