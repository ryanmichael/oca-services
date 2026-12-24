'use strict';

const { applyServicePropers } = require('../overlays/jurisdiction-propers');
const { applyParishTexts } = require('../overlays/parish-texts');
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
    royalHoursNativityFixed, royalHoursTheophanyFixed, getRoyalHoursKind,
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
      const translation = resolveTranslation(q);
      // Old Style parishes keep the Eve on the civil 6th of January.
      const kind = getRoyalHoursKind(d, resolveStyle(q, translation));
      if (!kind) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'The Royal Hours are served on the morning of Great Friday and on the Eves of the Nativity and Theophany.',
          date,
        }));
        return;
      }
      // `service` is the overlay-registry name (load-fixed.js): an overlay's
      // royal-hours-fixed.json / royal-hours-nativity-fixed.json /
      // royal-hours-theophany-fixed.json cascades onto
      // the matching base (GL-085). No overlay → the base.
      const KIND = {
        greatFriday: { service: 'royal-hours', fixed: royalHoursFixed, name: 'Royal Hours of Great Friday',
                       label: 'Great and Holy Friday', season: 'holyWeek' },
        nativity:    { service: 'royal-hours-nativity', fixed: royalHoursNativityFixed, name: 'Royal Hours of the Nativity',
                       label: 'Eve of the Nativity of Christ', season: null },
        theophany:   { service: 'royal-hours-theophany', fixed: royalHoursTheophanyFixed, name: 'Royal Hours of the Theophany',
                       label: 'Eve of the Theophany of Christ', season: null },
      }[kind];

      let blocks;
      try {
        blocks = assembleRoyalHours(
          applyParishTexts(KIND.service, getOverlayFixed(KIND.service, translation) || KIND.fixed, translation),
          { rubrics: getOverlayRubrics(translation) });
      } catch (err) {
        console.error('assembleRoyalHours error:', err);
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
        { translation, service: 'royal-hours', date }));

      if (pronoun === 'yy') {
        for (const block of blocks) {
          if (block.text)  block.text  = applyYouYour(block.text);
          if (block.label) block.label = applyYouYour(block.label);
        }
      }

      if (format === 'html') {
        renderServiceHTML(res, blocks, KIND.name, `${formatDate(date)} · ${KIND.label}`, pronoun);
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        date,
        serviceType:    'royalHours',
        royalHoursKind: kind,
        serviceName:    KIND.name,
        season:         KIND.season || getLiturgicalSeason(d),
        liturgicalLabel: KIND.label,
        ...attributionField(blocks),
        blocks,
        ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
      }));

}

module.exports = handle;
