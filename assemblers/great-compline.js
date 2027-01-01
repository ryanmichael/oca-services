'use strict';

const makeBlock            = require('./_shared/make-block');
const assembleNuncDimittis = require('./vespers-parts/nunc-dimittis');
const { assembleLitya, assembleBlessingOfBread } = require('./vespers-parts/litya');
const { getPsalter, psalmBody } = require('../oca-psalter');
const { loadJSON }         = require('../server-lib/_shared/load-json');
const { srcOf, srcOfItem } = require('../server-lib/sources/src-address');
const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
// The sung texts, from variable-sources/ so every hymn carries its source
// address (GL-134). Loaded once: these files only change with a deploy.
const cache = new Map();
function load(rel) {
  if (!cache.has(rel)) {
    cache.set(rel, fs.existsSync(path.join(ROOT, rel)) ? loadJSON(rel) : null);
  }
  return cache.get(rel);
}
/** A parish's own Great Compline texts (its Intercessions, and per feast a
 *  Litya and Aposticha), or null. Only for that parish's translation id. */
function parishTexts(translation) {
  if (!translation || !/^[a-z0-9_-]+$/i.test(translation)) return null;
  return load(`variable-sources/parish-texts/great-compline-${translation}.json`);
}

/**
 * Great Compline with Litya: the first half of the All-Night Vigil on the eves
 * of the Nativity and Theophany, when Vespers was served that morning with the
 * Liturgy of St. Basil. Matins follows it (server-lib/routes/api-vigil.js).
 *
 * The order and every source are in fixed-texts/great-compline-fixed.json
 * (_meta). In short: Part I (psalms 4, 6, 12, 24, 30, 90, God Is With Us,
 * "The day is over", the Creed, the Intercessions, the Trisagion prayers, the
 * feast troparion), Part II (psalms 50, 101, the Prayer of Manasseh, the
 * Trisagion prayers, the kontakion), Part III to Psalm 142, then the Litya,
 * the Aposticha, St. Symeon's prayer, the troparion thrice and the Blessing of
 * Bread, ending as Great Vespers does at a vigil.
 *
 * @param {Object} gc        fixed-texts/great-compline-fixed.json (the order's
 *                           prayers and rubrics)
 * @param {string} feast     'nativity' | 'theophany':
 *                           variable-sources/great-compline/<feast>.json
 * @param {Object} vf        Vespers fixed texts, resolved for the translation
 *                           (the shared prayers, the Litya litany, the
 *                           Blessing of Bread)
 * @param {Object} lf        Liturgy fixed texts, resolved (the Creed)
 * @param {Object} [opts]
 * @param {string|null} [opts.translation]  the psalter cascade, and the
 *   parish's own texts (variable-sources/parish-texts/great-compline-<id>.json):
 *   its Intercessions, and per feast a Litya and Aposticha replacing the OCA's
 * @returns {ServiceBlock[]}
 */
function assembleGreatCompline(gc, feast, vf, lf, opts = {}) {
  const common  = load('variable-sources/great-compline/common.json');
  const propers = load(`variable-sources/great-compline/${feast}.json`);
  if (!propers) throw new Error(`Great Compline: no propers for feast '${feast}'`);
  const parish = parishTexts(opts.translation);
  const parishFeast = parish?.feasts?.[feast] || null;
  // The parish's own setting of the feast troparion, wherever it is sung.
  const troparion       = parishFeast?.troparion || propers.troparion;
  const kontakion       = parishFeast?.kontakion || propers.kontakion;
  const troparionThrice = parishFeast?.troparion || propers.troparionThrice;
  const o = gc.ordinary;
  const psalter = getPsalter(opts.translation ?? null);
  const blocks = [];
  const B = (id, section, type, speaker, text, extras) => {
    if (text == null || text === '') return;
    blocks.push(makeBlock(id, section, type, speaker, text, extras));
  };

  const psalm = (id, section, n) => {
    const ps = psalter[String(n)];
    if (!ps) return;
    B(`${id}-ps${n}-title`, section, 'rubric', null, `Psalm ${n}`);
    // Without the superscription, as the kathismata and Matins print psalms.
    // Read to the people: one size down (features/booklet-density-tiers.md).
    B(`${id}-ps${n}`, section, 'prayer', 'reader', psalmBody(ps).join('\n'), { density: 'compact' });
  };
  const comeLet = (id, section) => B(id, section, 'prayer', 'reader', vf.psalm103.intro);
  const trisagionPrayers = (pfx, section) => {
    B(`${pfx}-trisagion`, section, 'prayer', 'reader', vf.prayers.trisagion);
    B(`${pfx}-glory-now-1`, section, 'doxology', 'reader', vf.doxology.gloryNow);
    B(`${pfx}-trinity`, section, 'prayer', 'reader', vf.prayers.mostHolyTrinity);
    B(`${pfx}-lhm3`, section, 'response', 'reader', vf.responses.lordHaveMercyThrice);
    B(`${pfx}-glory-now-2`, section, 'doxology', 'reader', vf.doxology.gloryNow);
    B(`${pfx}-our-father`, section, 'prayer', 'reader', vf.prayers.ourFather);
    B(`${pfx}-kingdom`, section, 'prayer', 'priest', vf.prayers['ourFather.doxology']);
    B(`${pfx}-amen`, section, 'response', 'reader', 'Amen.');
  };
  // After the troparion (Part I) and the kontakion (Part II): Lord, have
  // mercy forty times, "More honorable", the blessing, and the part's prayer.
  const partEnding = (pfx, section, prayerRubric) => {
    B(`${pfx}-lhm40`, section, 'response', 'reader', o.lordHaveMercy40);
    B(`${pfx}-glory-now-3`, section, 'doxology', 'reader', vf.doxology.gloryNow);
    B(`${pfx}-more-honorable`, section, 'prayer', 'reader', vf.dismissal.magnification);
    B(`${pfx}-in-the-name`, section, 'prayer', 'reader', o.inTheName);
    B(`${pfx}-through-prayers`, section, 'prayer', 'priest', o.throughThePrayers);
    B(`${pfx}-through-amen`, section, 'response', 'reader', 'Amen.');
    B(`${pfx}-prayer-rubric`, section, 'rubric', null, prayerRubric);
  };
  const OCA = { provenance: 'OCA' };

  // ── Part I ────────────────────────────────────────────────────────────────
  {
    const sec = 'Opening';
    B('op-blessing', sec, 'prayer', 'priest', vf.opening.exclamation);
    B('op-amen', sec, 'response', 'reader', 'Amen.');
    B('op-glory-to-thee', sec, 'prayer', 'reader', o.gloryToThee);
    B('op-heavenly-king', sec, 'prayer', 'reader', vf.prayers.heavenlyKing);
    trisagionPrayers('op-tri', sec);
    B('op-lhm12', sec, 'response', 'reader', vf.responses.lordHaveMercyTwelve);
    B('op-glory-now-3', sec, 'doxology', 'reader', vf.doxology.gloryNow);
    comeLet('op-comelet', sec);
  }
  {
    const sec = 'Psalms';
    o.partOnePsalms.forEach((group, g) => {
      for (const n of group) psalm('p1', sec, n);
      B(`ps-glory-now-${g}`, sec, 'doxology', 'reader', vf.doxology.gloryNow);
      B(`ps-alleluia-${g}`, sec, 'response', 'reader', vf.responses.alleluiaThrice);
      B(`ps-lhm3-${g}`, sec, 'response', 'reader', vf.responses.lordHaveMercyThrice);
      B(`ps-glory-now-after-${g}`, sec, 'doxology', 'reader', vf.doxology.gloryNow);
    });
  }
  {
    const sec = 'God Is With Us';
    const g = common.godIsWithUs;
    const refrain = (id) => B(id, sec, 'hymn', 'choir', g.refrain, { tone: g.tone, ...OCA, src: srcOf(g) && { ...srcOf(g), path: [...srcOf(g).path, 'refrain'] } });
    B('gwu-reader', sec, 'prayer', 'reader', g.refrain);
    refrain('gwu-refrain');
    B('gwu-verses-rubric', sec, 'rubric', null, gc.godIsWithUs.versesRubric);
    B('gwu-short-refrain', sec, 'response', 'choir', g.shortRefrain);
    B('gwu-final-rubric', sec, 'rubric', null, gc.godIsWithUs.finalRubric);
    refrain('gwu-final');
    B('gwu-glory', sec, 'doxology', 'reader', vf.doxology.gloryOnly);
    refrain('gwu-glory-r');
    B('gwu-now', sec, 'doxology', 'reader', vf.doxology.nowOnly);
    refrain('gwu-now-r');
  }
  {
    const sec = 'The Day Is Over';
    const d = common.dayIsOver;
    d.stanzas.forEach((text, i) => {
      if (i === 1) B('dio-glory', sec, 'doxology', null, vf.doxology.gloryOnly);
      if (i === 2) B('dio-now', sec, 'doxology', null, vf.doxology.nowOnly);
      B(`dio-${i}`, sec, 'hymn', 'choir', text, { tone: d.tone, ...OCA, src: srcOfItem(d.stanzas, i) });
    });
    const c = common.bodilessCherubim;
    B('dio-cherubim', sec, 'hymn', 'choir', c.text, { tone: c.tone, ...OCA, src: srcOf(c) });
  }
  B('creed', 'The Creed', 'prayer', 'reader', lf.creed);
  {
    const sec = 'The Intercessions';
    if (Array.isArray(parish?.intercessions) && parish.intercessions.length) {
      parish.intercessions.forEach((line, i) =>
        B(`int-${i}`, sec, 'hymn', 'choir', line, { provenance: 'parish', src: srcOfItem(parish.intercessions, i) }));
    } else {
      B('int-rubric', sec, 'rubric', null, gc.rubrics.intercessions);
    }
  }
  {
    const sec = 'Troparion';
    trisagionPrayers('p1-tri', sec);
    B('p1-troparion', sec, 'hymn', 'choir', troparion.text,
      { tone: propers.troparion.tone, label: 'Troparion of the Feast', ...(parishFeast?.troparion ? {} : OCA), src: srcOf(troparion) });
    partEnding('p1', sec, gc.rubrics.basilPrayer);
  }

  // ── Part II ───────────────────────────────────────────────────────────────
  {
    const sec = 'Second Part';
    comeLet('p2-comelet', sec);
    for (const n of o.partTwoPsalms) psalm('p2', sec, n);
    B('p2-manasseh', sec, 'rubric', null, gc.rubrics.manasseh);
    trisagionPrayers('p2-tri', sec);
    B('p2-kontakion', sec, 'hymn', 'choir', kontakion.text,
      { tone: propers.kontakion.tone, label: 'Kontakion of the Feast', ...(parishFeast?.kontakion ? {} : OCA), src: srcOf(kontakion) });
    partEnding('p2', sec, gc.rubrics.partTwoPrayer);
  }

  // ── Part III, to Psalm 142; the Litya follows ────────────────────────────
  {
    const sec = 'Third Part';
    comeLet('p3-comelet', sec);
    for (const n of o.partThreePsalms) psalm('p3', sec, n);
  }

  // ── The Litya ─────────────────────────────────────────────────────────────
  // The parish's set, when it has one for this feast, replaces the OCA's whole:
  // a parish that sings two of the four stichera sings no others. The hymns
  // are emitted here (with their source addresses); assembleLitya, given no
  // slots, adds the litany.
  {
    const sec = 'The Litya';
    const litya = parishFeast?.litya || propers.litya;
    const prov = parishFeast?.litya ? (parishFeast.litya.provenance || parishFeast.provenance) : 'OCA';
    const hymn = (id, h) => B(id, sec, 'hymn', 'choir', h.text,
      { tone: h.tone, label: h.attribution ? `By ${h.attribution}` : undefined, provenance: prov, src: srcOf(h) });
    litya.stichera.forEach((h, i) => hymn(`litya-hymn-${i}`, h));
    if (litya.gloryNow) {
      B('litya-now-label', sec, 'doxology', null, vf.doxology.gloryNow);
      hymn('litya-now-hymn', litya.gloryNow);
    } else {
      if (litya.glory) {
        B('litya-glory-label', sec, 'doxology', null, vf.doxology.gloryOnly);
        hymn('litya-glory-hymn', litya.glory);
      }
      if (litya.now) {
        B('litya-now-label', sec, 'doxology', null, vf.doxology.nowOnly);
        hymn('litya-now-hymn', litya.now);
      }
    }
    blocks.push(...assembleLitya({ slots: [] }, vf, {}));
  }

  // ── Aposticha ─────────────────────────────────────────────────────────────
  {
    const sec = 'Aposticha';
    const ap = parishFeast?.aposticha || propers.aposticha;
    const prov = parishFeast?.aposticha ? parishFeast.provenance : 'OCA';
    const hymn = (id, h) => B(id, sec, 'hymn', 'choir', h.text,
      { tone: h.tone, label: h.attribution ? `By ${h.attribution}` : undefined, provenance: prov, src: srcOf(h) });
    ap.stichera.forEach((h, i) => {
      if (i > 0 && ap.verses?.[i - 1]) {
        B(`apost-verse-${i}`, sec, 'verse', 'reader', `V. ${ap.verses[i - 1]}`,
          { provenance: prov, src: srcOfItem(ap.verses, i - 1) });
      }
      hymn(`apost-hymn-${i}`, h);
    });
    if (ap.gloryNow) {
      B('apost-glory-now-label', sec, 'doxology', null, vf.doxology.gloryNow);
      hymn('apost-now-hymn', ap.gloryNow);
    } else {
      if (ap.glory) {
        B('apost-glory-label', sec, 'doxology', null, vf.doxology.gloryOnly);
        hymn('apost-glory-hymn', ap.glory);
      }
      if (ap.now) {
        B('apost-now-label', sec, 'doxology', null, vf.doxology.nowOnly);
        hymn('apost-now-hymn', ap.now);
      }
    }
  }

  // ── St. Symeon, the troparion thrice, the Blessing of Bread ──────────────
  blocks.push(...assembleNuncDimittis(vf));
  {
    const sec = 'Troparia';
    B('trop-thrice-rubric', sec, 'rubric', null, 'The Troparion is sung thrice:');
    for (let r = 1; r <= 3; r++) {
      B(`troparion-1-${r}`, sec, 'hymn', 'choir', troparionThrice.text,
        { tone: propers.troparionThrice.tone, label: 'Troparion of the Feast', ...(parishFeast?.troparion ? {} : OCA), src: srcOf(troparionThrice) });
    }
  }
  blocks.push(...assembleBlessingOfBread(vf, { skipRejoiceOVirgin: true }));
  {
    const sec = 'Blessing of Bread';
    B('vigil-blessing', sec, 'prayer', 'priest', vf.prayers.vigilBlessing);
    B('vigil-blessing-amen', sec, 'response', 'choir', 'Amen.');
    B('vigil-to-matins', sec, 'rubric', null, gc.rubrics.toMatins);
  }
  return blocks;
}

module.exports = assembleGreatCompline;
