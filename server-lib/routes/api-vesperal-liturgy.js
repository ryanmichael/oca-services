'use strict';

const { applyParishTexts } = require('../overlays/parish-texts');
const { applyServicePropers } = require('../overlays/jurisdiction-propers');
const { attributionField } = require('../overlays/attribution');

const { routePronoun } = require('../overlays/route-pronoun');

const fs   = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');

function handle(req, res, ctx) {
  const url = req.url || '/';
  const pathname = url.split('?')[0];

  const {
    sources, fixedTexts, liturgyFixed, presanctifiedFixed,
    paschalHoursFixed, midnightOfficeFixed, paschalMatinsFixed,
    passionGospelsFixed, bridegroomMatinsFixed, lamentationsFixed,
    vesperalLiturgyFixed, kneelingVespersFixed, royalHoursFixed,
    vesperalLiturgyNativityFixed, vesperalLiturgyTheophanyFixed, getVesperalLiturgyKind, resolveProkeimena,
    matinsFixed,
    parseQuery, escHtml, formatDate, serveStatic, loadJSON,
    getCalendarEntry, getNextDateStr,
    getMenaionRanked, getSticheraDay, getMenaionDay, getMenaionDayList,
    getGeneralMenaionTexts, GENERAL_MENAION_FALLBACK,
    GREAT_FEAST_VARIANTS, PENTECOSTARION_SUNDAY_OVERRIDES,
    LITURGICAL_DAY_LABELS, DAY_PATRONS, propersFor,
    buildMatinsSpec, buildLiturgyFromOrthocal,
    buildDbSource, getDbBlocks, mapDbBlocks,
    openDb, ensureOrthocalCacheTable, fetchOrthocalDay,
    fixedTextRegistry, getOverlayFixed, getLiturgyFixed, getOverlayRubrics,
    getTranslationManifests, tagBlocksWithOverlay, diffOverlay, resolveTranslation, resolveStyle,
    assembleForDate, applyYouYour, getDayLabel,
    HOME_CSS, renderHomePage, getCollectedDates,
    formatAssemblyWarning, renderErrorPage, renderServiceHTML,
    buildDashboardData, formatSticheraSource,
    assembleVespers, assembleLiturgy, assemblePresanctified, assemblePaschalHours,
    assembleMidnightOffice, assemblePaschalMatins, assembleBridegroomMatins,
    assemblePassionGospels, assembleLamentations, assembleVesperalLiturgy,
    assembleRoyalHours, assembleMatins, resolveSource,
    generateCalendarEntry, getLiturgicalSeason, getDayOfWeek, getLiturgicalKey,
    getLiturgyVariant, getTone, getTrisagionSubstitution, isLiturgyServed,
    isPresanctifiedDay, isBridegroomMatins, isPassionGospelsDay, isLamentationsDay,
    isVesperalLiturgyDay, isRoyalHoursDay, isBurialVespersDay,
    getWeekOfLent, calculatePascha, getGreatFeastKey, isSoulSaturday, getEothinon,
    renderService, renderVespers, getMatinsKathismata, deduplicateBySource,
  } = ctx;

      const q       = parseQuery(url);
      const date    = (q.date    || '').trim();
      const pronoun = routePronoun(q);
      const format  = (q.format  || '').trim().toLowerCase();

      res.setHeader('Access-Control-Allow-Origin', '*');

      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid or missing date parameter.' }));
        return;
      }

      const d = new Date(date + 'T12:00:00Z');
      // Old Style parishes keep the Eve on the civil 6th of January.
      const translation = resolveTranslation(q);
      const kind = getVesperalLiturgyKind(d, resolveStyle(q, translation));
      if (!kind) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'The Vesperal Liturgy of St. Basil is served on Great Saturday morning and on the Eves of the Nativity and Theophany (Monday–Friday).',
          date,
        }));
        return;
      }
      const KIND = {
        holySaturday: { service: 'vesperal-liturgy', fixed: vesperalLiturgyFixed, label: 'Great and Holy Saturday', season: 'holyWeek' },
        nativity:     { service: 'vesperal-liturgy-nativity', fixed: vesperalLiturgyNativityFixed, label: 'Eve of the Nativity of Christ', season: null },
        theophany:    { service: 'vesperal-liturgy-theophany', fixed: vesperalLiturgyTheophanyFixed, label: 'Eve of the Theophany of Christ', season: null },
      }[kind];

      const liturgyFixedResolved = getLiturgyFixed(translation);
      // The PARISH-resolved Vespers fixed texts, as /api/service and the Vigil
      // use. Handing the assembler the raw base dropped every parish Vespers pick
      // here (Tyler's "O Gladsome Light", 2026-12-09) while base edits still
      // reached it. Contract: test/contracts/vespers-overlay-reach.test.js.
      const vespersFixedResolved = translation
        ? (getOverlayFixed('vespers', translation) || fixedTexts)
        : fixedTexts;

      let blocks;
      try {
        // Nativity and Theophany: the evening prokeimenon of the weekday (the
        // parish's stack reaches it) and the ordinary St Basil dismissal with
        // the day's patron.
        const opts = {};
        if (kind === 'nativity' || kind === 'theophany') {
          const dow = getDayOfWeek(d);
          opts.prokeimenon = resolveProkeimena(sources, translation)?.weekday?.[dow] || null;
          opts.dismissalSpec = { dayPatron: (propersFor(translation).DAY_PATRONS?.[dow]) || null };
        }
        // Its own file through the cascade too (GL-085); no overlay → the base.
        const vfResolved = applyParishTexts(KIND.service,
          getOverlayFixed(KIND.service, translation) || KIND.fixed, translation);
        blocks = assembleVesperalLiturgy(vfResolved, vespersFixedResolved, liturgyFixedResolved, opts);
      } catch (err) {
        console.error('assembleVesperalLiturgy error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
        return;
      }

      // Before pronoun substitution, which would defeat the string match.
      tagBlocksWithOverlay(blocks, KIND.service, translation);

      // A jurisdiction's own variables for this date: the hook every
      // service route runs (GL-072). Before the you/your pass.
      let jurisdictionPropers;
      ({ blocks, jurisdictionPropers } = applyServicePropers(blocks,
        { translation, service: 'vesperal-liturgy', date }));

      if (pronoun === 'yy') {
        for (const block of blocks) {
          if (block.text)  block.text  = applyYouYour(block.text);
          if (block.label) block.label = applyYouYour(block.label);
        }
      }

      if (format === 'html') {
        renderServiceHTML(res, blocks, 'Vesperal Liturgy of St. Basil', `${formatDate(date)} · ${KIND.label}`, pronoun);
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        date,
        serviceType:    'vesperal-liturgy',
        vesperalLiturgyKind: kind,
        serviceName:    'Vesperal Liturgy of St. Basil',
        season:         KIND.season || getLiturgicalSeason(d),
        liturgicalLabel: KIND.label,
        ...attributionField(blocks),
        blocks,
        ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
      }));

}

module.exports = handle;
