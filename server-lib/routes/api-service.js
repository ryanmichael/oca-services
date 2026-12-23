'use strict';

const fs   = require('fs');
const path = require('path');
const { layerCommemorations } = require('../sources/jurisdiction-calendar');
const { familyOfText, LABEL: TRANSLATION_LABEL } = require('../sources/translation-provenance');
const { buildVespersEntryOverride } = require('../_shared/vespers-entry-override');
const { applyServicePropers } = require('../overlays/jurisdiction-propers');
const { attributionField } = require('../overlays/attribution');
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
    getMenaionRanked, getSticheraDay, getMenaionDay, getMenaionDayListOn,
    getGeneralMenaionTexts, GENERAL_MENAION_FALLBACK,
    GREAT_FEAST_VARIANTS, PENTECOSTARION_SUNDAY_OVERRIDES,
    LITURGICAL_DAY_LABELS, DAY_PATRONS,
    buildMatinsSpec, buildLiturgyFromOrthocal,
    buildDbSource, getDbBlocks, mapDbBlocks,
    openDb, ensureOrthocalCacheTable, fetchOrthocalDay,
    fixedTextRegistry, getOverlayFixed, getLiturgyFixed, getOverlayRubrics,
    getTranslationManifests, tagBlocksWithOverlay, diffOverlay, resolveTranslation, resolveStyle,
    resolveOctoechos, resolveTriodion, resolveProkeimena,
    assembleForDate, applyYouYour, resolvePronoun, getDayLabel,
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
      const format  = (q.format  || '').trim().toLowerCase();
      const translation = resolveTranslation(q);
      // Register: explicit ?pronoun wins; else the parish/overlay defaultPronoun; else 'tt'.
      const pronoun = resolvePronoun(q, getOverlayRubrics(translation));
      const style       = resolveStyle(q, translation);
      // Cascade any Octoechos overlay for the active stack (e.g. Myrrh-bearers)
      // so every octoechos read below picks up the parish's chosen translation.
      const reqSources  = { ...sources, octoechos: resolveOctoechos(sources, translation),
                           triodion: resolveTriodion(sources, translation),
                           prokeimena: resolveProkeimena(sources, translation) };

      res.setHeader('Access-Control-Allow-Origin', '*');

      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid or missing date parameter.' }));
        return;
      }

      (async () => {
      // ── Vespers date-shift ─────────────────────────────────────────────────
      // Vespers is the first service of the next liturgical day.  The API date
      // represents the civil evening the service is served; the liturgical
      // content comes from the *next* calendar date.
      //
      // Exception: Burial Vespers (Holy Friday afternoon) uses the day's own
      // texts — it is NOT the evening vespers that begins the next day.
      // Resolved here rather than below, because the Vespers entry itself is
      // shaped by the parish's Litya policy before assembly sees it.
      const overlayRubrics = getOverlayRubrics(translation);
      const dayEntry = getCalendarEntry(date, style, { rubrics: overlayRubrics });
      const isBurialVespers = dayEntry?.vespers?.serviceKey === 'burialVespers';
      const vespersDate = isBurialVespers ? date : getNextDateStr(date);

      // Old-Testament lessons get their text, Lenten weekday prokeimena their
      // pericope — the same enrichment the HTML /service page uses. Never throws.
      const entryOverride = await buildVespersEntryOverride(vespersDate,
        { style, rubrics: overlayRubrics, getCalendarEntry, fetchOrthocalDay });

      const vespersFixedResolved = translation
        ? (getOverlayFixed('vespers', translation) || fixedTexts)
        : fixedTexts;
      let result;
      try {
        result = assembleForDate(vespersDate, pronoun, entryOverride, vespersFixedResolved, reqSources, style,
          { rubrics: overlayRubrics, stack: translation });
      } catch (err) {
        console.error('assembleForDate error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
        return;
      }

      if (!result) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'No service available for this date.', date }));
        return;
      }

      const { calendarEntry, serviceTitle, tone } = result;
      // A jurisdiction's own Vespers variables for this evening — the hook
      // every service route runs (GL-072). assembleForDate has already run
      // the you/your pass, so the file's blocks get it here.
      const { blocks, jurisdictionPropers } = applyServicePropers(result.blocks,
        { translation, service: 'vespers', date, youYour: pronoun === 'yy' });
      const season = calendarEntry.liturgicalContext?.season || null;
      const dow    = calendarEntry.dayOfWeek || null;
      const liturgicalLabel = getDayLabel(calendarEntry, dow, season, calendarEntry.date, style, translation);

      // Use calendar entry commemorations if present; otherwise fall back to Menaion DB
      let commemorations = calendarEntry.commemorations || [];
      if (commemorations.length === 0) {
        const dayList = getMenaionDayListOn(vespersDate, { style });
        if (dayList) {
          commemorations = dayList.commemorations.map((title, i) => ({
            title,
            isPrincipal: i === 0,
            tone: null,
            hasStichera: false,
          }));
        }
      }

      // A jurisdiction's own saints for the day the Vespers belongs to (GL-090).
      commemorations = layerCommemorations(commemorations, overlayRubrics, vespersDate, style);

      // Relabel 'db' source to the actual liturgical book for dev-mode display
      const dbSourceLabel = season === 'pentecostarion' ? 'pentecostarion'
        : season === 'brightWeek' ? 'pentecostarion'
        : (season === 'greatLent' || season === 'holyWeek' || season === 'preLenten') ? 'triodion'
        : 'db';
      for (const b of blocks) {
        if (b.source === 'db') b.source = dbSourceLabel;
        // An unlabelled block used to default to 'OCA' outright, which is how
        // 1,052 lambertsen rows, 353 raphaela rows and the whole weekday
        // Octoechos came to display as OCA. Resolve the real translation from
        // the text instead; 'OCA' remains the fallback only for text the
        // corpus index does not hold — the fixed prayers and litanies, which
        // genuinely are the OCA base.
        if (!b.provenance) {
          const fam = b.text ? familyOfText(b.text) : 'unknown';
          b.provenance = fam === 'unknown' ? 'OCA' : (TRANSLATION_LABEL[fam] || 'OCA');
        }
      }

      if (format === 'html') {
        const toneLabel = tone ? ` · Tone ${tone}` : '';
        renderServiceHTML(res, blocks, serviceTitle, `${formatDate(date)}${toneLabel}`, pronoun);
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        date,
        vespersDate,
        serviceType:      calendarEntry.vespers?.serviceType || 'greatVespers',
        serviceName:      serviceTitle,
        tone,
        season,
        liturgicalLabel,
        commemorations,
        translation:      translation || null,
        style,
        // The notice for any licensed text the render carries (GL-067), e.g.
        // a jurisdiction's Vespers propers swapped in above (GL-072).
        ...attributionField(blocks),
        blocks,
        ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
      }));
      })().catch(err => {
        console.error('/api/service async error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      });

}

module.exports = handle;
