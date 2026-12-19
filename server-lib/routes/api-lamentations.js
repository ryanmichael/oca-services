'use strict';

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
    matinsFixed,
    parseQuery, escHtml, formatDate, serveStatic, loadJSON,
    getCalendarEntry, getNextDateStr,
    getMenaionRanked, getSticheraDay, getMenaionDay, getMenaionDayList,
    getGeneralMenaionTexts, GENERAL_MENAION_FALLBACK,
    GREAT_FEAST_VARIANTS, PENTECOSTARION_SUNDAY_OVERRIDES,
    LITURGICAL_DAY_LABELS, DAY_PATRONS,
    buildMatinsSpec, buildLiturgyFromOrthocal,
    buildDbSource, getDbBlocks, mapDbBlocks,
    openDb, ensureOrthocalCacheTable, fetchOrthocalDay,
    fixedTextRegistry, getOverlayFixed, getLiturgyFixed, getOverlayRubrics,
    getTranslationManifests, tagBlocksWithOverlay, diffOverlay, resolveTranslation,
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
      if (!isLamentationsDay(d)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'The Lamentations service is only served on the evening of Great Friday.',
          date,
        }));
        return;
      }

      const translation = resolveTranslation(q);
      // The PARISH-resolved Vespers fixed texts, as /api/service and the Vigil
      // use. Handing the assembler the raw base dropped every parish Vespers pick
      // here (Tyler's "O Gladsome Light", 2026-12-09) while base edits still
      // reached it. Contract: test/contracts/vespers-overlay-reach.test.js.
      const vespersFixedResolved = translation
        ? (getOverlayFixed('vespers', translation) || fixedTexts)
        : fixedTexts;
      let blocks;
      try {
        // Its own file and the Midnight Office canon it shares, through the
        // cascade (GL-085). No overlay → the base objects.
        blocks = assembleLamentations(
          getOverlayFixed('lamentations', translation) || lamentationsFixed,
          vespersFixedResolved,
          { midnightOfficeFixed: getOverlayFixed('midnight-office', translation) || midnightOfficeFixed });
      } catch (err) {
        console.error('assembleLamentations error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
        return;
      }

      // Before pronoun substitution, which would defeat the string match.
      tagBlocksWithOverlay(blocks, 'lamentations', translation);
      tagBlocksWithOverlay(blocks, 'midnight-office', translation);

      // A jurisdiction's own variables for this date: the hook every
      // service route runs (GL-072). Before the you/your pass.
      let jurisdictionPropers;
      ({ blocks, jurisdictionPropers } = applyServicePropers(blocks,
        { translation, service: 'lamentations', date }));

      if (pronoun === 'yy') {
        for (const block of blocks) {
          if (block.text)  block.text  = applyYouYour(block.text);
          if (block.label) block.label = applyYouYour(block.label);
        }
      }

      if (format === 'html') {
        renderServiceHTML(res, blocks, 'The Lamentations', `${formatDate(date)} · Great and Holy Friday`, pronoun);
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        date,
        serviceType:    'lamentations',
        serviceName:    'The Lamentations',
        season:         'holyWeek',
        liturgicalLabel: 'Great and Holy Friday',
        ...attributionField(blocks),
        blocks,
        ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
      }));

}

module.exports = handle;
