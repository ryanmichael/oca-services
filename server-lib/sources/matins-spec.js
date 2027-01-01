'use strict';

// Matins spec builder. Constructs the full matins spec for a given date by
// composing festal-matins overlays, octoechos resurrectional matins, the
// Cross-Sunday overlay, and after-feast canon merging.

const fs   = require('fs');
const path = require('path');

const { loadJSON } = require('../_shared/load-json');
const {
  getEothinon,
  getGreatFeastKey,
  getWeekOfLent,
  fixedFeastDate,
} = require('../../calendar-rules');
const { getMatinsKathismata } = require('../../kathisma');

const { getMenaionRanked }     = require('./menaion');
const { pickPrincipalByOrthocalOrder,
        applyPrincipalOverride,
        loadOrthocalForDate }  = require('./menaion-principal');
const { propersFor }           = require('./propers');
const { loadVariableSourceJSON } = require('./variable-source-overlay');
const { matinsGloryEntryOn }   = require('./movable-commemorations');
const { srcOf, srcAt, srcOfItem, withSrc, withSrcOf } = require('./src-address');

// ── Source addresses (GL-134) ────────────────────────────────────────────────
// The spec objects built below copy hymn texts out of stamped variable-source
// nodes and Menaion rows. A copied OBJECT carries its node's address
// (withSrcOf). Two shapes need more, both read by assemblers/matins.js:
//   FIELD_SRC — a spec object whose string fields come from different nodes
//     (the Sunday canon's `{ irmos }` per ode, a prokeimenon's refrain):
//     { field: address }.
//   ITEM_SRC — an array concatenated from several source arrays whose items
//     are bare strings (a merged canon's troparia): one address per index.
// Both are Symbol-keyed like the address itself: spread-copied, invisible to
// JSON and to Object.keys, so the spec renders exactly as before.
const FIELD_SRC = Symbol.for('gladsomelight.src.fields');
const ITEM_SRC  = Symbol.for('gladsomelight.src.items');
function withFieldSrc(obj, field, src) {
  if (!obj || typeof obj !== 'object' || !src) return obj;
  const map = { ...(obj[FIELD_SRC] || {}), [field]: src };
  Object.defineProperty(obj, FIELD_SRC, { value: map, enumerable: true, configurable: true, writable: true });
  return obj;
}
/** Address of item i of an array: its own, a recorded one, or the array's + i. */
function itemSrcOf(arr, i) {
  if (!Array.isArray(arr)) return null;
  return srcOf(arr[i]) || arr[ITEM_SRC]?.[i] || srcOfItem(arr, i);
}
/** Concatenate arrays, keeping every item's address. */
function concatWithSrc(...arrays) {
  const out = [];
  const srcs = [];
  for (const a of arrays) {
    (a || []).forEach((x, i) => { out.push(x); srcs.push(itemSrcOf(a, i)); });
  }
  Object.defineProperty(out, ITEM_SRC, { value: srcs, enumerable: true, configurable: true, writable: true });
  return out;
}

const ROOT = path.resolve(__dirname, '..', '..');

// ─── Per-stack reads (GL-141) ────────────────────────────────────────────────
// festal-matins/<feast>.json and feast-canons/<feast>.json were read with the
// plain loader, so no overlay (committed, or the private root) reached them.
// They are now read through the path cascade for the request's stack; with
// no stack, or none of its ids carrying the file, that is the base file with
// the same source addresses the plain loader stamped.
//
// The cascade caches its merge and hands every caller the same object, while
// the plain loader parsed afresh. The spec built below shares subtrees with
// what it read, and the Matins routes write into them (the Gospel enrichment
// sets `spec.gospel.text`), so the merge is copied first. Symbol-keyed
// metadata (source addresses, layer marks) is carried by reference.
function cloneTree(v) {
  if (!v || typeof v !== 'object') return v;
  const out = Array.isArray(v) ? [] : {};
  for (const k of Reflect.ownKeys(v)) {        // an array's `length` copies as itself
    if (typeof k === 'symbol') { Object.defineProperty(out, k, Object.getOwnPropertyDescriptor(v, k)); continue; }
    out[k] = cloneTree(v[k]);
  }
  return out;
}

/** `variable-sources/<relPath>` for `stack`, a private copy. A missing base
 *  file throws, as the plain loader did. */
function readVariableSource(relPath, stack) {
  const merged = loadVariableSourceJSON(relPath, stack);
  return merged ? cloneTree(merged) : loadJSON(`variable-sources/${relPath}`);
}

// ─── Matins Spec Builder ──────────────────────────────────────────────────────

/**
 * Builds the matins spec for a given date from available menaion data.
 * Currently supports:
 *   - Fixed-calendar Great Feasts with menaion matins data (e.g. Annunciation)
 *
 * Returns null if no matins data is available for the date.
 */

/**
 * Build Sunday Matins spec from Octoechos data.
 * Sundays always use the Great Doxology path and have a Gospel.
 */
function _loadFestalMatins(feastKey, season, dow, tone, stack) {
  const festalPath = path.join(ROOT, 'variable-sources', 'festal-matins', `${feastKey}.json`);
  if (!fs.existsSync(festalPath)) return null;

  const data = readVariableSource(`festal-matins/${feastKey}.json`, stack);
  const isSunday = dow === 'sunday';

  const spec = {
    isSunday,
    feastRank: data.feastRank || 'greatFeast',
    feastType: data.feastType || null,
    tone: data.tone || (data.troparion && data.troparion.tone) || tone || 1,
    useSmallDoxology: false,
    // Great feasts follow the Sunday kathisma layout (2+3) regardless of weekday.
    kathismaCount: 2,
    kathismaNumbers: getMatinsKathismata('sunday', season),
    sedalion: data.sedalion || [],
  };

  if (data.troparion)              spec.troparion              = data.troparion;
  if (data.magnification)          spec.magnification          = data.magnification;
  if (data.prokeimenon)            spec.prokeimenon            = data.prokeimenon;
  if (data.gospel)                 spec.gospel                 = data.gospel;
  if (data.postGospelSticheron)    spec.postGospelSticheron    = data.postGospelSticheron;
  if (data.canon)                  spec.canon                  = data.canon;
  if (data.exapostilaria)          spec.exapostilaria          = data.exapostilaria;
  if (data.exapostilarion)         spec.exapostilarion         = data.exapostilarion;
  if (data.lauds)                  spec.lauds                  = data.lauds;
  if (data.troparionAfterDoxology) spec.troparionAfterDoxology = data.troparionAfterDoxology;
  if (data.finalTroparion)         spec.finalTroparion         = data.finalTroparion;
  if (data.venerationStichera)     spec.venerationStichera     = data.venerationStichera;
  if (data.isGreatFeastOfLord != null) spec.isGreatFeastOfLord = data.isGreatFeastOfLord;
  if (data.includeHavingBeheld != null) spec.includeHavingBeheld = data.includeHavingBeheld;

  return spec;
}

function _buildGreatFeastMatinsStub(feastKey, season, date, stack) {
  const variant = propersFor(stack).GREAT_FEAST_VARIANTS[feastKey];
  if (!variant) return null;

  const trop = variant.troparia?.[0];
  const kont = variant.kontakia?.[0];

  const spec = {
    isSunday: true,
    feastRank: 'greatFeast',
    feastType: variant.type || null,
    tone: trop?.tone || kont?.tone || 1,
    useSmallDoxology: false,
    kathismaCount: 2,
    kathismaNumbers: getMatinsKathismata('sunday', season),
    sedalion: [],
    _stub: true,
    _stubNote: `Festal Matins propers for ${variant.label} are a known content gap; serving troparion + kontakion only.`,
  };

  if (trop) spec.troparion = withSrcOf({ text: trop.text, tone: trop.tone, label: variant.label }, trop);
  if (kont) spec.kontakion = withSrcOf({ text: kont.text, tone: kont.tone, label: variant.label }, kont);
  if (variant.prokeimenon) spec.prokeimenon = variant.prokeimenon;

  if (spec.troparion) spec.finalTroparion = spec.troparion;

  return spec;
}

function _buildSundayMatinsFromOctoechos(tone, season, menaionData, date, sources) {
  const tk = `tone${tone}`;
  const oct = sources.octoechos[tk];
  if (!oct?.sunday?.matins) return null;

  const matins = oct.sunday.matins;
  const vespers = oct.saturday?.vespers;

  // ── Resurrectional troparion (from Saturday Vespers data) ──────────────
  const troparionRaw = vespers?.troparion;
  const troparionText = typeof troparionRaw === 'object' ? troparionRaw?.text : troparionRaw;

  // ── Sessional hymns → sedalion array ──────────────────────────────────
  // The assembler expects spec.sedalion[0] = after K2, spec.sedalion[1] = after K3
  const sedalion = [];
  if (matins.sessionalHymns?.afterKathisma2?.[0]) {
    const h = matins.sessionalHymns.afterKathisma2[0];
    sedalion[0] = withSrc({ text: h.text, tone, source: 'octoechos', label: 'Sessional Hymn' },
      itemSrcOf(matins.sessionalHymns.afterKathisma2, 0));
  }
  if (matins.sessionalHymns?.afterKathisma3?.[0]) {
    const h = matins.sessionalHymns.afterKathisma3[0];
    sedalion[1] = withSrc({ text: h.text, tone, source: 'octoechos', label: 'Sessional Hymn' },
      itemSrcOf(matins.sessionalHymns.afterKathisma3, 0));
  }

  // ── Antiphons of Degrees ──────────────────────────────────────────────
  // Combine all antiphon troparia into one text block
  let antiphonsText = '';
  if (matins.antiphonsOfDegrees) {
    const parts = [];
    matins.antiphonsOfDegrees.forEach((ant, i) => {
      parts.push(`Antiphon ${i + 1}`);
      ant.troparia.forEach(t => parts.push(t));
    });
    antiphonsText = parts.join('\n\n');
  }

  // ── Prokeimenon ───────────────────────────────────────────────────────
  const prokeimenon = matins.prokeimenon ? withSrcOf({
    refrain: matins.prokeimenon.refrain,
    verse: matins.prokeimenon.verse,
    tone,
  }, matins.prokeimenon) : null;

  // ── Canon irmoi + troparia → canon spec ──────────────────────────────
  const canonSpec = { tone };
  if (matins.canonIrmoi) {
    for (const [odeStr, irmosText] of Object.entries(matins.canonIrmoi)) {
      canonSpec[`ode${odeStr}`] = withFieldSrc({ irmos: irmosText }, 'irmos', srcAt(matins.canonIrmoi, [odeStr]));
    }
  }
  if (matins.canonTroparia) {
    for (const [odeStr, troparia] of Object.entries(matins.canonTroparia)) {
      const odeKey = `ode${odeStr}`;
      if (!canonSpec[odeKey]) canonSpec[odeKey] = {};
      canonSpec[odeKey].troparia = troparia;
    }
  }
  // Kontakion from Octoechos (resurrectional)
  const kontakionRaw = vespers?.kontakion || oct.sunday?.liturgy?.kontakion;
  if (kontakionRaw) {
    canonSpec.kontakion = typeof kontakionRaw === 'object'
      ? kontakionRaw
      : withSrc({ text: kontakionRaw, tone },
          vespers?.kontakion ? srcAt(vespers, ['kontakion']) : srcAt(oct, ['sunday', 'liturgy', 'kontakion']));
  }

  const matinsSource = matins._source || 'oca-parma-stsergius';

  // ── Post-Gospel sticheron ─────────────────────────────────────────────
  const postGospelSticheron = matins.postGospelSticheron ? withSrc({
    text: matins.postGospelSticheron,
    tone: 6, // always Tone 6
    source: 'octoechos',
    _source: matinsSource,
  }, srcAt(matins, ['postGospelSticheron'])) : null;

  // ── Lauds stichera ───────────────────────────────────────────────────
  const lauds = matins.laudsStichera ? {
    read: false,
    tone,
    stichera: matins.laudsStichera.map((s, i) => withSrc({
      text: s.text,
      verse: s.verse,
      tone,
    }, itemSrcOf(matins.laudsStichera, i))),
  } : null;

  // ── Build spec ────────────────────────────────────────────────────────
  const spec = {
    isSunday: true,
    feastRank: null,
    tone,
    useSmallDoxology: false,
    kathismaCount: 2, // Sundays: Kathisma 2 and 3 (17th read separately at Vigil)
    kathismaNumbers: getMatinsKathismata('sunday', season),
    sedalion,
  };

  if (troparionText) {
    spec.troparion = withSrc({ text: troparionText, tone }, srcAt(vespers, ['troparion']));
  }

  if (antiphonsText) {
    // One block joins all three antiphons (with "Antiphon N" headings): the
    // address is the antiphonsOfDegrees node it is built from.
    spec.antiphons = withSrc({ text: antiphonsText, tone, _source: matinsSource },
      srcAt(matins, ['antiphonsOfDegrees']));
  }

  if (prokeimenon) {
    prokeimenon._source = matinsSource;
    spec.prokeimenon = prokeimenon;
  }

  // ── Eothinon cycle (Gospel, Exapostilarion, Doxastikon) ────────────────
  const eothinonNum = date ? getEothinon(date) : null;
  const eothinonData = eothinonNum ? sources.eothinon?.[String(eothinonNum)] : null;

  if (eothinonData) {
    spec.gospel = {
      reading: eothinonData.gospel.reading,
      text: null, // Scripture text not yet sourced
      source: 'eothinon',
      _eothinon: eothinonNum,
      _source: eothinonData._source,
    };

    // Exapostilarion + theotokion
    spec.exapostilaria = [
      withSrc({
        text: eothinonData.exapostilarion,
        tone: eothinonData.tone,
        label: `Eothinon ${eothinonNum}`,
        source: 'eothinon',
        _source: eothinonData._source,
      }, srcAt(eothinonData, ['exapostilarion'])),
      ...(eothinonData.theotokion ? [withSrc({
        text: eothinonData.theotokion,
        tone: eothinonData.tone,
        label: 'Theotokion',
        source: 'eothinon',
        _source: eothinonData._source,
      }, srcAt(eothinonData, ['theotokion']))] : []),
    ];

    // Post-Gospel sticheron is tone-6 fixed (from Octoechos), not eothinon-specific
    if (postGospelSticheron) {
      spec.postGospelSticheron = postGospelSticheron;
    }

    // Lauds doxastikon (the eothinon sticheron sung after "Glory..." at Lauds)
    if (lauds && eothinonData.doxastikon) {
      lauds.doxastikon = withSrc({
        text: eothinonData.doxastikon,
        tone: eothinonData.tone,
        author: `Eothinon ${eothinonNum}`,
        _source: eothinonData._source,
      }, srcAt(eothinonData, ['doxastikon']));
    }
  } else {
    // No eothinon data (Triodion period or missing data)
    spec.gospel = {
      reading: eothinonNum
        ? `[Eothinon ${eothinonNum} — data not loaded]`
        : '[Sunday Matins Gospel — Eothinon suspended during Triodion]',
      text: null,
      source: 'eothinon',
    };

    if (postGospelSticheron) {
      spec.postGospelSticheron = postGospelSticheron;
    }
  }

  spec.canon = canonSpec;

  if (lauds) {
    spec.lauds = lauds;
  }

  return spec;
}

// When a simple- or doxology-rank menaion saint coincides with Sunday, the
// menaion-driven branch above produces a weekday-shaped spec (Small Doxology,
// no Gospel, no Lauds). Sunday Matins always uses Great Doxology, always has
// the eothinon Gospel, and always sings Lauds. Layer those defaults on top of
// whatever the menaion file supplied — keeping the saint's troparion / canon /
// sessional hymns intact while restoring the resurrectional skeleton.
function _overlaySundayDefaults(spec, tone, season, date, sources) {
  spec.useSmallDoxology = false;

  if (!spec.gospel) {
    const eothinonNum  = date ? getEothinon(date) : null;
    const eothinonData = eothinonNum ? sources.eothinon?.[String(eothinonNum)] : null;
    if (eothinonData) {
      spec.gospel = {
        reading: eothinonData.gospel.reading,
        text:    null,
        source:  'eothinon',
        _eothinon: eothinonNum,
        _source: eothinonData._source,
      };
    } else {
      spec.gospel = {
        reading: eothinonNum
          ? `[Eothinon ${eothinonNum} — data not loaded]`
          : '[Sunday Matins Gospel — Eothinon suspended during Triodion]',
        text:   null,
        source: 'eothinon',
      };
    }
  }

  const oct       = sources.octoechos?.[`tone${tone}`];
  const octMatins = oct?.sunday?.matins;

  // Fill missing Lauds stichera. The menaion-driven branch sets spec.lauds
  // when the menaion file has only a doxastikon (Glory hymn) — leaving
  // spec.lauds present but spec.lauds.stichera undefined. The Sunday-default
  // path used to early-exit because spec.lauds was truthy; now we restore
  // the Octoechos resurrection stichera so they aren't silently dropped.
  if (!spec.lauds || !spec.lauds.stichera || spec.lauds.stichera.length === 0) {
    const stichera = octMatins?.laudsStichera;
    if (stichera?.length) {
      const matinsSource = octMatins._source || 'oca-parma-stsergius';
      const eothinonNum  = date ? getEothinon(date) : null;
      const eothinonData = eothinonNum ? sources.eothinon?.[String(eothinonNum)] : null;
      const eothinonDoxastikon = eothinonData?.doxastikon ? withSrc({
        text:    eothinonData.doxastikon,
        tone:    eothinonData.tone,
        author:  `Eothinon ${eothinonNum}`,
        _source: eothinonData._source,
      }, srcAt(eothinonData, ['doxastikon'])) : null;

      if (!spec.lauds) {
        // No Lauds at all from the menaion path — synthesize the whole section
        // from Octoechos + eothinon doxastikon (existing behavior preserved).
        spec.lauds = {
          read: false,
          tone,
          stichera: stichera.map((s, i) => withSrc({ text: s.text, verse: s.verse, tone }, itemSrcOf(stichera, i))),
          _source: matinsSource,
        };
        if (eothinonDoxastikon) spec.lauds.doxastikon = eothinonDoxastikon;
      } else {
        // Lauds exists but stichera are missing (menaion supplied only a
        // doxastikon). Restore the resurrection-stichera blend without
        // disturbing the saint's doxastikon / theotokion.
        spec.lauds.stichera = stichera.map((s, i) => withSrc({ text: s.text, verse: s.verse, tone }, itemSrcOf(stichera, i)));
        if (!spec.lauds.tone) spec.lauds.tone = tone;
        if (!spec.lauds._source) spec.lauds._source = matinsSource;
      }
    }
  }

  // Fill missing Post-Gospel sticheron. Same class of bug — the menaion-driven
  // branch only sets postGospelSticheron when the menaion file has one; on
  // Sunday the Octoechos tone-6 default should always render.
  if (!spec.postGospelSticheron) {
    const text = octMatins?.postGospelSticheron;
    if (text) {
      spec.postGospelSticheron = withSrc({
        text,
        tone:    6,
        source:  'octoechos',
        _source: octMatins._source || 'oca-parma-stsergius',
      }, srcAt(octMatins, ['postGospelSticheron']));
    }
  }
}

let _crossSundayOverlay = null;
function _applyCrossSundayOverlay(spec) {
  if (!_crossSundayOverlay) {
    _crossSundayOverlay = loadJSON('variable-sources/triodion/lent-sunday-cross.json');
  }
  const ov = _crossSundayOverlay.matins;
  if (!ov) return;

  // Sessional hymn of the Cross — sung after Polyeleios + Evlogitaria,
  // before the Antiphons of Degrees.
  if (ov.sessionalHymnAfterPolyeleios) {
    spec.sessionalHymnAfterPolyeleios = ov.sessionalHymnAfterPolyeleios;
  }

  // Cross Canon by St Theodore the Studite — interleaved as a third sub-canon
  // after the Octoechos resurrection / cross-resurrection / theotokos groups.
  // Each Cross-Theodore troparion is tagged `canon: 'crossOfTheStudite'`; the
  // first troparion of each ode carries the ode's irmos via `_irmos` so the
  // assembler can emit the header rubric + Irmos block before the troparia.
  if (ov.crossCanon?.odes) {
    spec.canon = spec.canon || {};
    const cc = ov.crossCanon;
    for (const [odeStr, ode] of Object.entries(cc.odes)) {
      const odeKey = `ode${odeStr}`;
      const odeSpec = spec.canon[odeKey] = spec.canon[odeKey] || {};
      odeSpec.troparia = odeSpec.troparia || [];
      const ccTroparia = [];
      (ode.troparia || []).forEach((text, i) => {
        const trop = withSrc({ canon: 'crossOfTheStudite', text, tone: cc.tone }, itemSrcOf(ode.troparia, i));
        if (i === 0 && ode.irmos) {
          trop._irmos = ode.irmos;
          trop._irmosTone = cc.tone;
          withFieldSrc(trop, '_irmos', srcAt(ode, ['irmos']));
        }
        ccTroparia.push(trop);
      });
      if (ode.theotokion) {
        ccTroparia.push(withSrc({
          canon: 'crossOfTheStudite',
          text: ode.theotokion,
          tone: cc.tone,
          type: 'theotokion',
        }, srcAt(ode, ['theotokion'])));
      }
      odeSpec.troparia = concatWithSrc(odeSpec.troparia, ccTroparia);
    }
  }

  // Cross kontakion + ikos (placed after Ode 6 by the canon assembler)
  spec.canon = spec.canon || {};
  if (ov.kontakion) {
    spec.canon.kontakion = withSrcOf({
      text: ov.kontakion.text,
      tone: ov.kontakion.tone,
      label: ov.kontakion._label,
      _source: ov.kontakion._source,
    }, ov.kontakion);
  }
  if (ov.ikos) {
    spec.canon.ikos = withSrcOf({
      text: ov.ikos.text,
      tone: ov.ikos.tone,
      label: ov.ikos._label,
      _source: ov.ikos._source,
    }, ov.ikos);
  }

  // Cross exapostilarion at Glory + Theotokion at Both now —
  // appended after the eothinon exapostilaria already in the array.
  if (ov.exapostilarion) {
    spec.exapostilaria = spec.exapostilaria || [];
    if (ov.exapostilarion.glory) {
      spec.exapostilaria.push(withSrcOf({
        text: ov.exapostilarion.glory.text,
        label: 'Glory — ' + (ov.exapostilarion.glory._label || 'Exapostilarion of the Cross'),
        source: 'triodion',
        _source: ov.exapostilarion._source,
      }, ov.exapostilarion.glory));
    }
    if (ov.exapostilarion.bothNow) {
      spec.exapostilaria.push(withSrcOf({
        text: ov.exapostilarion.bothNow.text,
        label: 'Both now — ' + (ov.exapostilarion.bothNow._label || 'Theotokion'),
        source: 'triodion',
        _source: ov.exapostilarion._source,
      }, ov.exapostilarion.bothNow));
    }
  }

  // Cross Lauds stichera — appended after the Octoechos Resurrection
  // stichera; doxastikon (Tone 8) replaces the eothinon; theotokion is
  // added at Both now.
  if (ov.laudsStichera && spec.lauds) {
    const cross = ov.laudsStichera;
    spec.lauds.stichera = concatWithSrc(spec.lauds.stichera || [],
      (cross.stichera || []).map(st => withSrcOf({
        text: st.text,
        tone: st.tone,
        verse: st.verse,
        _source: cross._source,
      }, st))
    );
    if (cross.doxastikon) {
      spec.lauds.doxastikon = withSrcOf({
        text: cross.doxastikon.text,
        tone: cross.doxastikon.tone,
        author: cross.doxastikon._label || 'Doxastikon of the Cross',
        _source: cross._source,
      }, cross.doxastikon);
    }
    if (cross.theotokion) {
      spec.lauds.theotokion = withSrcOf({
        text: cross.theotokion.text,
        tone: cross.theotokion.tone,
        label: cross.theotokion._label || 'Theotokion',
        _source: cross._source,
      }, cross.theotokion);
    }
  }

  // Cross troparion sung after the Great Doxology.
  if (ov.troparionAfterDoxology) {
    spec.troparionAfterDoxology = withSrcOf({
      text: ov.troparionAfterDoxology.text,
      tone: ov.troparionAfterDoxology.tone,
    }, ov.troparionAfterDoxology);
  }

  // Veneration of the Cross — stichera after the Great Doxology + troparion.
  if (ov.venerationStichera) {
    const v = ov.venerationStichera;
    spec.venerationStichera = {
      section: v.section || 'Veneration of the Cross',
      rubric: v.rubric,
      stichera: (v.stichera || []).map(s => withSrcOf({
        text: s.text,
        tone: s.tone,
        label: s.label || s.author || s._label,
        _source: v._source,
      }, s)).concat(v.closingSticheron ? [withSrcOf({
        text: v.closingSticheron.text,
        tone: v.closingSticheron.tone,
        label: v.closingSticheron.label,
        _source: v._source,
      }, v.closingSticheron)] : []),
      closingRubric: v.closingRubric,
    };
  }
}

// Put a movable Sunday commemoration (registry `matinsGlory`) into a Sunday
// Matins spec built from the Octoechos: its troparion at "Glory…" after the
// Resurrectional troparion (sung twice), the Resurrectional Dismissal
// Theotokion in the tone of that troparion at "Now and ever…", the
// Resurrection kontakion after Ode 3 and its own kontakion after Ode 6. The
// shape is the orders' (see MATINS_GLORY in movable-commemorations.js); the
// Theotokion follows the tone of the Glory, as at Vespers ("Tone 8" in every
// Fathers' order). Texts the corpus does not hold (the Fathers' ikos, canon,
// sessional hymns, exapostilarion and Lauds stichera) are left as the
// resurrectional service has them.
function _applyMovableGlory(spec, entry, mo, dy, dateStr, dow, sources) {
  const ranked = getMenaionRanked(mo, dy, { date: dateStr, weekday: dow });
  const comm = ranked?.all?.find(c => c.title === entry.title);
  if (!comm) return;
  const trop = comm.troparia.find(t => t.type === 'troparion');
  const kont = comm.troparia.find(t => t.type === 'kontakion');
  const theotokion = trop
    ? sources?.octoechos?.[`tone${trop.tone}`]?.saturday?.vespers?.dismissalTheotokion
    : null;
  if (trop && theotokion?.text && spec.troparion) {
    spec.gloryTroparion = withSrcOf({ text: trop.text, tone: trop.tone, label: comm.title }, trop);
    spec.nowTheotokion  = withSrcOf({
      text:  theotokion.text,
      tone:  theotokion.tone || trop.tone,
      label: theotokion.label || 'Resurrectional Dismissal Theotokion',
    }, theotokion);
  }
  if (kont && spec.canon) {
    if (spec.canon.kontakion) {
      spec.canon.kontakionAfterOde3 = {
        ...spec.canon.kontakion,
        label: spec.canon.kontakion.label || 'Resurrectional Kontakion',
      };
    }
    spec.canon.kontakion = withSrcOf({ text: kont.text, tone: kont.tone, label: comm.title }, kont);
    delete spec.canon.ikos;
  }
}

const AFTERFEAST_CANON_ODES = ['ode1', 'ode3', 'ode4', 'ode5', 'ode6', 'ode7', 'ode8', 'ode9'];

// Merge a shared feast canon (Canon I) with a saint's canon (Canon II).
// `saintCanon` is mat.canon from a menaion file that has `afterfeastOf: "<key>"`.
// Returns a merged canon object shaped exactly like a two-canon menaion file
// (irmos = feast, irmos2 = saint, secondCanon-tagged troparia = saint's).
function _mergeAfterFeastCanon(saintCanon, stack) {
  const feastKey = saintCanon.afterfeastOf;
  const feastCanon = readVariableSource(`feast-canons/${feastKey}.json`, stack);

  const merged = {
    tone: feastCanon.tone,
    _secondCanonTone: saintCanon.tone,
  };
  if (saintCanon._thirdCanonTone) merged._thirdCanonTone = saintCanon._thirdCanonTone;

  // Copy all non-ode saint-canon fields (kontakion, ikos, kontakionAfterOde3,
  // sedalenAfterOde3, skipMagnificat, joint flags, etc.)
  for (const [k, v] of Object.entries(saintCanon)) {
    if (k === 'afterfeastOf' || k === 'tone' || AFTERFEAST_CANON_ODES.includes(k)) continue;
    merged[k] = v;
    if (typeof v === 'string') withFieldSrc(merged, k, srcAt(saintCanon, [k]));
  }

  for (const ode of AFTERFEAST_CANON_ODES) {
    const fOde = feastCanon[ode] || {};
    const sOde = saintCanon[ode] || {};
    if (!fOde.irmos && !sOde.troparia?.length) continue;

    const mergedOde = {};
    if (fOde.irmos)  { mergedOde.irmos  = fOde.irmos;  withFieldSrc(mergedOde, 'irmos',  srcAt(fOde, ['irmos'])); }
    if (sOde.irmos2) { mergedOde.irmos2 = sOde.irmos2; withFieldSrc(mergedOde, 'irmos2', srcAt(sOde, ['irmos2'])); }
    if (sOde.irmos3) { mergedOde.irmos3 = sOde.irmos3; withFieldSrc(mergedOde, 'irmos3', srcAt(sOde, ['irmos3'])); }

    mergedOde.troparia = concatWithSrc(fOde.troparia || [], sOde.troparia || []);

    if (fOde.katavasia) { mergedOde.katavasia = fOde.katavasia; withFieldSrc(mergedOde, 'katavasia', srcAt(fOde, ['katavasia'])); }
    // Saint's sessional hymn takes precedence; fall back to feast's
    const sedalen = sOde.sedalenAfterOde3 || fOde.sedalenAfterOde3;
    if (sedalen) mergedOde.sedalenAfterOde3 = sedalen;

    merged[ode] = mergedOde;
  }

  return merged;
}

// opts.stack — the active translation / parish overlay id (GL-141): the
// festal-matins and feast-canons files and the Great Feast table are read
// through its overlays. Omitted, they are the base files.
function buildMatinsSpec(dateStr, date, dow, season, tone, sources, style = 'new', opts = {}) {
  const { stack } = opts;
  // For Old Style, the menaion / Great Feast / Vigil-saint lookups consult the
  // Julian (M, D), not the Gregorian civil date. Day-of-week, Pascha-relative
  // math, and the URL field continue to use the unadjusted civil date.
  const adjDate = fixedFeastDate(date, style);
  const mo = adjDate.getUTCMonth() + 1;
  const dy = adjDate.getUTCDate();
  const mm = String(mo).padStart(2, '0');
  const dd = String(dy).padStart(2, '0');

  // ── Check for great feast menaion data ──────────────────────────────────
  const feastKey = getGreatFeastKey(date, style);
  const monthNames = ['', 'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'];
  const menaionKey = `${monthNames[mo]}-${dd}`;
  const menaionPath = path.join(ROOT, 'variable-sources', 'menaion', `${menaionKey}.json`);

  let menaionData = null;
  if (fs.existsSync(menaionPath)) {
    menaionData = readVariableSource(`menaion/${menaionKey}.json`, stack);
  }

  const isSunday = dow === 'sunday';
  const isLent = season === 'greatLent';
  const isLentenWeekday = isLent && !isSunday && dow !== 'saturday';

  // ── Holy Week / Bright Week: no regular Matins ─────────────────────────
  // Mon–Sat of Holy Week have special services (Bridegroom, Passion Gospels,
  // Lamentations). Bright Week has Paschal Matins/Hours.
  // Palm Sunday keeps regular Sunday Matins (with festal content).
  // EXCEPTION: a Great Feast falling in this window keeps its festal propers
  // (Typikon rubric for "Annunciation on Holy ___"). The canonical case is
  // Old-Style Annunciation — Julian Mar 25 maps to early-to-mid-April civil,
  // which can land inside Holy Week (e.g. 2026-04-07 = Holy Tuesday).
  const isHolyWeekday = season === 'holyWeek' && !isSunday;
  const isBright      = season === 'brightWeek';
  if ((isHolyWeekday || isBright) && !feastKey) return null;

  // ── Moveable-feast / weekday festal matins (Pentecost, Ascension, …) ────
  // Tried first so that a feast falling on a weekday gets full festal
  // propers rather than the DB-injected weekday stub below. A festal-matins
  // file (great feast of the Lord) ALWAYS wins over a coincident menaion
  // saint — e.g. Ascension (May 21 in 2026) overrides Sts Constantine &
  // Helena. Saints with their own menaion files but no festal-matins file
  // (Theophany, Nativity, Transfiguration, Forerunner-feasts, etc.) fall
  // through to the menaion branch below.
  if (feastKey) {
    const festalSpec = _loadFestalMatins(feastKey, season, dow, tone, stack);
    if (festalSpec) return festalSpec;
    // No festal file AND the menaion has no matins data either — nothing
    // meaningful to render in Holy/Bright Week; bail rather than emit a
    // weekday stub through the fallback below.
    if ((isHolyWeekday || isBright) && !menaionData?.matins) return null;
  }

  // ── A movable Sunday commemoration sung at the Glory ──────────────────────
  // The Fathers' Sundays (July 13-19, October 11-17) are the resurrectional
  // service with the Fathers at the Glory; the fixed-date saint's Matins file
  // (St Seraphim on 07-19, St Andrew on 10-17) is not read. See MATINS_GLORY
  // in movable-commemorations.js.
  const gloryEntry = isSunday && !feastKey ? matinsGloryEntryOn(mo, dy, dow) : null;
  if (gloryEntry) {
    const sundaySpec = _buildSundayMatinsFromOctoechos(tone, season, null, date, sources);
    if (sundaySpec) {
      _applyMovableGlory(sundaySpec, gloryEntry, mo, dy, dateStr, dow, sources);
      return sundaySpec;
    }
  }

  // ── Sunday Matins from Octoechos ──────────────────────────────────────────
  if (isSunday && (!menaionData || !menaionData.matins)) {
    const sundaySpec = _buildSundayMatinsFromOctoechos(tone, season, menaionData, date, sources);
    if (sundaySpec) {
      // Cross-Sunday Triodion overlay (3rd Sunday of Great Lent)
      if (isLent && getWeekOfLent(date) === 3) {
        _applyCrossSundayOverlay(sundaySpec);
      }
      return sundaySpec;
    }

    // Octoechos returned null and no festal matins data — fall back to a
    // minimal stub from GREAT_FEAST_VARIANTS so the service is at least
    // browsable; this signals a content gap rather than a 404.
    if (feastKey && propersFor(stack).GREAT_FEAST_VARIANTS[feastKey]) {
      return _buildGreatFeastMatinsStub(feastKey, season, date, stack);
    }
    return null;
  }

  // ── Weekday/Saturday Matins (no menaion matins data) ────────────────────
  // Build a minimal spec with fixed content + Menaion DB troparion/kontakion
  if (!menaionData || !menaionData.matins) {
    const kathNums = getMatinsKathismata(dow, season);
    // `date`: a Triodion / Pentecostarion row is served on its own day of
    // this year (pascha_offset), not on the month-day it was scraped on.
    // `weekday`: a movable Sunday stored on this month-day (the Holy Fathers
    // of the Seventh Council on 10-11) is not sung on a weekday 10-11; until
    // 2026-12-18 weekday Matins of 2027-10-11 sang their troparion and
    // kontakion. See movable-commemorations.js.
    const menaionRanked = getMenaionRanked(mo, dy, { date: dateStr, weekday: dow });
    // Orthocal-aware override: bring weekday-Matins troparion/kontakion into
    // agreement with OCA's canonical principal saint when our default elevates
    // a stichera-rich lesser saint. Same picker used by Vespers + Liturgy.
    const orthocalData = loadOrthocalForDate(dateStr);
    let principal = menaionRanked?.notable?.length
      ? pickPrincipalByOrthocalOrder(menaionRanked.notable, orthocalData, menaionRanked.principal)
      : menaionRanked?.principal;
    // Per-date principal override (post-picker), same as Vespers/Liturgy.
    principal = applyPrincipalOverride(mo, dy, menaionRanked?.all, principal);

    const spec = {
      isSunday: false,
      feastRank: null,
      tone,
      alleluia: isLentenWeekday,
      useSmallDoxology: true,
      kathismaCount: kathNums.length || 2,
      kathismaNumbers: kathNums,
    };

    // Troparion from Menaion DB
    if (principal?.hasTroparion) {
      const trop = principal.troparia.find(t => t.type === 'troparion');
      if (trop) {
        spec.troparion = withSrcOf({ text: trop.text, tone: trop.tone, label: principal.title }, trop);
      }
    }

    // Kontakion from Menaion DB (placed after Ode 6 if we have a canon stub)
    if (principal) {
      const kont = principal.troparia.find(t => t.type === 'kontakion');
      if (kont) {
        spec.kontakion = withSrcOf({ text: kont.text, tone: kont.tone, label: principal.title }, kont);
      }
    }

    // Final troparion for small doxology path
    if (spec.troparion) {
      spec.finalTroparion = spec.troparion;
    }

    // Octoechos weekday Matins Aposticha for stub dates (no menaion matins file)
    if (!isSunday && !isLentenWeekday) {
      const weekdayAposticha = sources?.octoechos?.[`tone${tone}`]?.[dow]?.matins?.aposticha;
      if (weekdayAposticha) spec.aposticha = weekdayAposticha;
    }

    return spec;
  }

  const mat = menaionData.matins;

  // ── Determine doxology type ─────────────────────────────────────────────
  // During Lent on weekdays, even great feasts use the Small (read) Doxology.
  // Simple-rank (six-stichera) services also use Small Doxology by definition —
  // they have no Lauds and end with Small Doxology + festal troparion +
  // Octoechos Aposticha.
  const resolvedFeastRank = menaionData._meta?.feastRank
    || mat?._meta?.feastRank
    || (feastKey ? 'greatFeast' : null);
  const useSmallDoxology = isLentenWeekday || resolvedFeastRank === 'simple';

  // ── Build the spec ──────────────────────────────────────────────────────
  const spec = {
    isSunday,
    feastRank: resolvedFeastRank,
    feastType: menaionData._meta?.feastType || null,
    // NOTE: spec.tone is the tone of the WEEK (or the menaion file's declared
    // tone) and feeds several sections. It is deliberately NOT used to pick the
    // tone announced at "God is the Lord" — that follows the troparion actually
    // emitted, derived in assemblers/matins.js §4. See M29-matins-god-is-the-lord-tone.
    tone: menaionData._meta?.tone || tone,
    alleluia: false, // great feasts override Lenten Alleluia
    useSmallDoxology,
  };

  // Troparion — for afterfeast dates feastTroparion drives "God is the Lord"
  // and the saint's troparion fills the Glory slot
  if (menaionData.feastTroparion) {
    spec.feastTroparion = menaionData.feastTroparion;
  }
  if (menaionData.troparion) {
    spec.troparion = menaionData.troparion;
  }

  // Kathismata
  const kathNums = getMatinsKathismata(dow, season);
  spec.kathismaCount = kathNums.length || (isSunday ? 3 : 2);
  spec.kathismaNumbers = kathNums;

  // Magnification (at Polyeleios)
  if (mat.magnification) {
    spec.magnification = mat.magnification;
  }

  // Prokeimenon + Gospel.
  //
  // A menaion file's Matins prokeimenon and Gospel belong to the SAINT. On a
  // weekday they are what is sung. On a Sunday they are not: the resurrectional
  // Matins prokeimenon (Octoechos, in the week's tone) and the eothinon Gospel
  // govern, and a polyeleos or vigil saint does not displace them. Only a Great
  // Feast of the Lord displaces the Sunday cycle outright.
  //
  // Verified against reference/orders/2026-0809-order-services.txt, which prints
  // `Prokeimenon, Tone 1: "'I will now arise,' says the Lord…"` and
  // `10th Matins Gospel: (66) John 21:1-14` for a polyeleos saint on a Sunday —
  // where the menaion file supplies Apostle Matthias's Tone-4 prokeimenon and
  // John 21:15-25 (#67).
  //
  // Before this guard both were assigned unconditionally, so on all 13 Sundays
  // in 2026 that carry a menaion Matins prokeimenon the saint's propers bled
  // into the Sunday slots. Audit rules M3/M14 caught it on exactly one of them,
  // and only by coincidence — see their festal-override note.
  // Gate on getGreatFeastKey, NOT on resolvedFeastRank. 43 menaion files declare
  // `_meta.feastRank: 'greatFeast'` but only 14 dates are actually among the
  // Twelve Great Feasts + Pascha — the field is used loosely in the data to mean
  // "vigil rank". Keying the guard off it left St. Nicholas, St. Luke, the
  // Synaxis of Michael, St. Gregory the Theologian and the Uncovering of St.
  // Sergius's relics still overriding the Sunday cycle.
  const sundayCycleGoverns = isSunday && !feastKey;

  if (mat.prokeimenon && !sundayCycleGoverns) {
    spec.prokeimenon = mat.prokeimenon;
  } else if (sundayCycleGoverns) {
    // Suppressing the saint's prokeimenon is only half the job — this code path
    // (a date WITH a menaion matins file) never consulted the Octoechos, so
    // without this the section renders empty. Draw the resurrectional
    // prokeimenon from the week's tone, not spec.tone: a menaion _meta.tone is
    // the saint's, and the Sunday prokeimenon follows the Octoechos cycle.
    const oct = sources?.octoechos?.[`tone${tone}`]?.sunday?.matins?.prokeimenon;
    if (oct) {
      spec.prokeimenon = withSrcOf({ refrain: oct.refrain, verse: oct.verse, tone }, oct);
    }
  }

  if (mat.gospel && !sundayCycleGoverns) {
    spec.gospel = mat.gospel;
  }

  // Post-Gospel sticheron
  if (mat.postGospelSticheron) {
    spec.postGospelSticheron = mat.postGospelSticheron;
  }
  // Feast-of-the-Lord form (Nativity, Theophany): the feast sticheron is sung
  // at BOTH the Glory and the Now, and this doxasticon follows "Have mercy on
  // me, O God". Without it the ordinary Sunday intercessions ("Through the
  // prayers of the Apostles…") rendered on 12-25 and the Tone 6 "Glory to God
  // in the highest" was never sung. Found by the Tyler packet 2026-12-17.
  if (mat.postGospelDoxasticon) {
    spec.postGospelDoxasticon = mat.postGospelDoxasticon;
  }

  // Sessional hymns after Kathismata (rendered at the kathisma reading points)
  if (mat.sedalion) {
    spec.sedalion = mat.sedalion;
  }

  // Canon
  if (mat.canon) {
    // Afterfeast: merge shared feast canon (Canon I) with saint's canon (Canon II)
    const srcCanon = mat.canon.afterfeastOf
      ? _mergeAfterFeastCanon(mat.canon, stack)
      : mat.canon;

    const canonSpec = {
      tone: srcCanon.tone || spec.tone,
      author: srcCanon.author,
    };
    // Copy ode data + every canon-level field (metadata, skipMagnificat,
    // sedalenAfterOde3, etc.). `tone`/`author` are already set above.
    for (const [k, v] of Object.entries(srcCanon)) {
      if (k === 'tone' || k === 'author') continue;
      canonSpec[k] = v;
      if (typeof v === 'string') {
        withFieldSrc(canonSpec, k, srcCanon[FIELD_SRC]?.[k] || srcAt(srcCanon, [k]));
      }
    }
    // Sessional hymns after Ode 3 (matins-level overrides canon-level) —
    // EXCEPT a hymn the source itself labels "after the Polyeleos" when the
    // canon carries its own after-Ode-3 hymns. That hymn belongs at the
    // after-Polyeleos slot; letting it win here put "How can a womb contain
    // Him…" where the Nativity Ypakoe goes (Tyler packet 2026-12-17, matins
    // p10) and dropped the canon's own Ypakoe on 15 feasts.
    const shAfterPoly = mat.sessionalHymns && !Array.isArray(mat.sessionalHymns)
      && /polyele/i.test(String(mat.sessionalHymns.label || ''));
    if (shAfterPoly && srcCanon.sedalenAfterOde3) {
      if (!mat.sessionalHymnAfterPolyeleios) {
        spec.sessionalHymnAfterPolyeleios = {
          label: mat.sessionalHymns.label,
          stichera: [mat.sessionalHymns],
          _source: mat.sessionalHymns._source,
        };
      }
    } else if (mat.sessionalHymns) {
      canonSpec.sedalenAfterOde3 = mat.sessionalHymns;
    } else if (mat.sedalen) {
      canonSpec.sedalenAfterOde3 = mat.sedalen;
    }
    // Kontakion/ikos (placed inside canon spec so they appear after Ode 6).
    // Prefer the matins-canon kontakion if present (festal-specific text);
    // otherwise fall back to the top-level menaion kontakion.
    if (srcCanon.kontakion) {
      canonSpec.kontakion = srcCanon.kontakion;
    } else if (menaionData.kontakion) {
      canonSpec.kontakion = menaionData.kontakion;
    }
    // Skip Magnificat on great feasts that have their own Ode 9 megalynarion
    if (srcCanon.ode9?.megalynarion) {
      canonSpec.skipMagnificat = true;
    }
    spec.canon = canonSpec;
  }

  // Exapostilaria (array or singular with `repeat: N`)
  if (mat.exapostilaria) {
    spec.exapostilaria = mat.exapostilaria;
  } else if (mat.exapostilarion) {
    // When the menaion file ships a secondary Exapostilarion at `glory`
    // (co-commemoration days, e.g. Nov 7 33-Martyrs + St Lazarus), expand
    // into the exapostilaria array so the renderer emits both. The single
    // primary form falls through to spec.exapostilarion unchanged.
    if (mat.exapostilarion.glory) {
      const { glory, ...primary } = mat.exapostilarion;
      spec.exapostilaria = [primary, withSrcOf({
        text: glory.text,
        tone: glory.tone,
        label: glory.label || ('Glory — ' + (glory._label || 'Exapostilarion')),
        melody: glory.melody,
        _source: glory._source,
      }, glory)];
    } else {
      spec.exapostilarion = mat.exapostilarion;
    }
  }

  // Festal troparion after the Great Doxology (overrides Sunday default)
  if (mat.troparionAfterDoxology) {
    spec.troparionAfterDoxology = mat.troparionAfterDoxology;
  }

  // Veneration stichera (Elevation procession after the Great Doxology, etc.)
  if (mat.venerationStichera) {
    spec.venerationStichera = mat.venerationStichera;
  }

  // Sessional hymn after Polyeleios (polyeleos-rank menaion files supply this)
  if (mat.sessionalHymnAfterPolyeleios) {
    spec.sessionalHymnAfterPolyeleios = mat.sessionalHymnAfterPolyeleios;
  }

  // Flags forwarded from the festal matins data
  if (mat._meta?.feastRank)        spec.feastRank        = mat._meta.feastRank;
  if (mat._meta?.feastType)        spec.feastType        = mat._meta.feastType;
  if (mat.isGreatFeastOfLord != null) spec.isGreatFeastOfLord = mat.isGreatFeastOfLord;
  if (mat.includeHavingBeheld != null) spec.includeHavingBeheld = mat.includeHavingBeheld;

  // Lauds
  if (mat.lauds) {
    spec.lauds = {
      read: isLentenWeekday, // read on Lenten weekdays, sung otherwise
      tone: mat.lauds.stichera?.[0]?.tone || spec.tone,
      stichera: mat.lauds.stichera,
      sungOpening: mat.lauds.sungOpening,
      doxastikon: mat.lauds.doxastikon,
      theotokion: mat.lauds.theotokion,
    };
  }

  // Aposticha — two sources:
  //   1. Menaion file's own aposticha (Lenten weekday feasts, if authored)
  //   2. Octoechos weekday aposticha (ordinary time Mon–Sat, small-doxology path)
  if (isLentenWeekday && mat.aposticha) {
    spec.aposticha = mat.aposticha;
  } else if (useSmallDoxology && !isSunday) {
    // Inject Octoechos weekday Matins Aposticha for simple-rank weekday services
    const weekdayAposticha = sources?.octoechos?.[`tone${tone}`]?.[dow]?.matins?.aposticha;
    if (weekdayAposticha) {
      spec.aposticha = weekdayAposticha;
      // Menaion saint's Aposticha doxastikon — split the Octoechos `glory`
      // (which is semantically the Now+Theotokion in the OCA Octoechos data
      // shape) into a separate `now` slot and put the saint's doxastikon at
      // `glory`. OCA simple-rank weekday Matins ends Aposticha: 3 Octoechos
      // stichera + Glory + saint's doxastikon (in saint's tone) + Now and
      // ever + Octoechos Theotokion (kept). Cyrus & John 01-31 is the
      // worked example; the doxastikon was previously mis-located under
      // lauds.
      // The saint's doxastikon is authored under `aposticha` in some menaion
      // files (01-31, the worked example) and under `lauds` in others (01-18,
      // 05-24, 06-28, 09-05). Neither key is wrong: a fixed date falls on a
      // different weekday each year, and the SAME hymn belongs at the Aposticha
      // Glory when the day is simple-rank but at the Lauds Glory when the day
      // carries sung Lauds. So the location is a property of the service, not
      // of the date — read it from either key and let this branch, which only
      // runs for simple rank off a Sunday, decide.
      //
      // Before this, the four `lauds`-keyed files rendered the doxastikon as a
      // lone hymn in a Lauds section that a simple-rank service does not have
      // (M19-matins-lauds-shape, the only `high` in the year sweep, on 09-05).
      // Moving it in the DATA instead was tried and reverted: it dropped the
      // hymn entirely on 01-18, 05-24 and 06-28, all of which are Sundays in
      // 2026 and legitimately sing it at Lauds. Fixed 2026-09-19.
      const saintDoxastikon = mat.aposticha?.doxastikon || mat.lauds?.doxastikon;
      if (saintDoxastikon) {
        spec.aposticha = {
          ...spec.aposticha,
          glory: saintDoxastikon,
          now:   spec.aposticha.glory,
        };
        // A Lauds block holding nothing but the doxastikon exists only to carry
        // the hymn just relocated; drop it so it is not also sung at Lauds.
        // A file with real Lauds stichera is left alone.
        if (spec.lauds && !spec.lauds.stichera?.length) delete spec.lauds;
      }
    }
  }

  // Final troparion (for aposticha path)
  if (useSmallDoxology && menaionData.troparion) {
    spec.finalTroparion = menaionData.troparion;
  }

  // Sunday-coincident menaion saint: restore the resurrectional Sunday skeleton
  // (Gospel, Lauds, Great Doxology) that the weekday-shaped menaion branch above
  // strips out. The saint's troparion / canon / hymns stay; we only fill the
  // Sunday-required pieces the menaion file doesn't supply.
  if (isSunday) {
    _overlaySundayDefaults(spec, tone, season, date, sources);
  }

  return spec;
}

module.exports = { buildMatinsSpec };

