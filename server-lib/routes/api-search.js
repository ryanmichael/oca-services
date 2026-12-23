'use strict';

const fs   = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const { searchServices } = require('../search/service-catalog');
const choirAssets        = require('../search/choir-assets');
const { nextOccurrence } = require('../search/next-occurrence');
const { feastService } = require('../search/feast-service');
const { visitorToday } = require('../search/visitor-today');
const { paschaOffsetSelect } = require('../sources/paschal-commemorations');
const { searchLayer } = require('../sources/jurisdiction-calendar');

const MAX_SAINTS = 40;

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

      const q = parseQuery(url);
      const query = (q.q || '').trim();
      res.setHeader('Access-Control-Allow-Origin', '*');

      if (query.length < 2) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ services: [], saints: [], music: [] }));
        return;
      }

      // The visitor's texts and calendar govern both halves of the answer.
      const translation = resolveTranslation(q);
      const style       = resolveStyle(q, translation);
      const rubrics     = getOverlayRubrics(translation);
      const today       = visitorToday(q.today);

      // Services first: the catalog answers "is there a Presanctified / a
      // Panikhida / a Vigil?" with the next date it is served (or a form).
      let services = [];
      try {
        services = searchServices(query, ctx, { style, sources, rubrics, translation,
                                                from: new Date(`${today}T12:00:00Z`) });
      } catch (err) {
        console.error('/api/search services error:', err);
      }

      let results = [];
      try {
        const db = openDb();
        if (db) {
          // Date every match before cutting the list, soonest first, so the
          // cut drops the most distant ones and a title held on several days
          // (an Afterfeast) is listed at the nearest.
          const rows = db.prepare(`
            SELECT id, month, day, title${paschaOffsetSelect(db)}
            FROM commemorations
            WHERE title LIKE ?
            ORDER BY month, day, id
          `).all(`%${query}%`)
            .map(row => ({ title: row.title, month: row.month, day: row.day, feastDate: nextOccurrence(row, today, style) }))
            .filter(row => row.feastDate);
          // A jurisdiction's calendar layer (GL-090): an OCA row it keeps on
          // another day goes there, and its own saints are found too.
          const layer = searchLayer(rubrics, style);
          if (layer) {
            for (const row of rows) row.feastDate = layer.redate(row, row.feastDate, today);
            rows.push(...layer.added(query, today, rows));
          }
          rows.sort((a, b) => (a.feastDate < b.feastDate ? -1 : a.feastDate > b.feastDate ? 1 : 0));

          const seen = new Set();
          for (const { title, feastDate } of rows) {
            if (results.length >= MAX_SAINTS) break;
            const key = title.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);

            const date    = new Date(`${feastDate}T12:00:00Z`);
            const service = feastService(feastDate, today, ctx, { style, sources, rubrics, translation });

            // The feast's own date, with the year when it is not this one —
            // as resultDate() in app.js labels the services above it.
            const label = { month: 'long', day: 'numeric', timeZone: 'UTC' };
            if (feastDate.slice(0, 4) !== today.slice(0, 4)) label.year = 'numeric';

            results.push({
              id:          feastDate,
              title,
              dateStr:     service ? service.dateStr : feastDate,
              feastDate,
              svcType:     service ? service.svcType : null,
              displayDate: date.toLocaleDateString('en-US', label),
              available:   !!service,
            });
          }
        }
      } catch (err) {
        console.error('/api/search error:', err);
      }

      // The choir's own sheets, from the asset index: a chorister searching
      // "Cosmas" or "tone 8" wants the music, not only the rendered texts.
      // Metadata only — see server-lib/search/choir-assets.js on redistribution.
      let music = [];
      try {
        music = choirAssets.searchMusic(query, { limit: 25 });
      } catch (err) {
        console.error('/api/search music error:', err);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ services, saints: results, music }));

}

module.exports = handle;
