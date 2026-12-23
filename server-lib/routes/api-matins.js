'use strict';

const { attributionField } = require('../overlays/attribution');

const fs   = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const { buildDismissalSpec } = require('../sources/dismissal-spec');
const { applyServicePropers } = require('../overlays/jurisdiction-propers');

function handle(req, res, ctx) {
  const url = req.url || '/';
  const pathname = url.split('?')[0];

  const {
    sources, fixedTexts, liturgyFixed, presanctifiedFixed,
    paschalHoursFixed, midnightOfficeFixed, paschalMatinsFixed,
    passionGospelsFixed, bridegroomMatinsFixed, lamentationsFixed,
    vesperalLiturgyFixed, kneelingVespersFixed, royalHoursFixed,
    matinsFixed, panikhidaFixed,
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
    resolveOctoechos, resolveTriodion,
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
      // Cascade any Octoechos overlay for the active stack (e.g. Myrrh-bearers).
      const reqSources  = { ...sources, octoechos: resolveOctoechos(sources, translation),
                           triodion: resolveTriodion(sources, translation) };

      res.setHeader('Access-Control-Allow-Origin', '*');

      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid or missing date parameter.' }));
        return;
      }

      (async () => {
      const d      = new Date(date + 'T12:00:00Z');
      const dow    = getDayOfWeek(d);
      const season = getLiturgicalSeason(d);
      const tone   = getTone(d);

      // ── Bright Week: Matins = Paschal Matins (Pascha through Bright Saturday) ──
      if (season === 'brightWeek') {
        let blocks;
        try {
          // Through the translation cascade (GL-085). No overlay → the base.
          blocks = assemblePaschalMatins(getOverlayFixed('paschal-matins', translation) || paschalMatinsFixed);
        } catch (err) {
          console.error('assemblePaschalMatins error:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
          return;
        }
        // Before pronoun substitution, which would defeat the string match.
        tagBlocksWithOverlay(blocks, 'paschal-matins', translation);
        // The `matins` propers of the day, as on every other day (GL-072).
        let jurisdictionPropers;
        ({ blocks, jurisdictionPropers } = applyServicePropers(blocks,
          { translation, service: 'matins', date }));
        if (pronoun === 'yy') {
          for (const block of blocks) {
            if (block.text)  block.text  = applyYouYour(block.text);
            if (block.label) block.label = applyYouYour(block.label);
          }
        }
        if (format === 'html') {
          renderServiceHTML(res, blocks, 'Paschal Matins', formatDate(date), pronoun);
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          date,
          serviceType: 'matins',
          serviceName: 'Paschal Matins',
          season,
          ...attributionField(blocks),
          blocks,
          ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
        }));
        return;
      }

      // Build the matins spec from available data
      const matinsSpec = buildMatinsSpec(date, d, dow, season, tone, reqSources, style,
        { stack: translation });

      // Give Matins its own dismissal spec. Without one, assembleDismissal
      // falls back to the literal "[Proper Dismissal for the day]" placeholder,
      // which is what every Matins printed until 2026-09-13 (352 dates in 2026).
      // The spec used to be composed only on the Vespers path inside
      // assembleForDate; it now lives in server-lib/sources/dismissal-spec.js so
      // both services build it from the same rules. isGreatVespers is false
      // here: the Saturday-evening shift to the resurrectional dismissal belongs
      // to the evening service, not to Saturday Matins.
      // See audit rule M31-matins-dismissal-proper.
      if (matinsSpec && !matinsSpec.dismissal) {
        const dayEntry = getCalendarEntry(date, style, { rubrics: getOverlayRubrics(translation) });
        matinsSpec.dismissal = buildDismissalSpec(dayEntry, { isGreatVespers: false, stack: translation });
      }

      // Enrich Matins Gospel with full scripture text from orthocal API
      if (matinsSpec?.gospel && !matinsSpec.gospel.text) {
        try {
          const orthocalData = await fetchOrthocalDay(date);
          const matinsReading = (orthocalData.readings || []).find(
            r => r.source && r.source.includes('Matins Gospel')
          );
          if (matinsReading?.passage?.length) {
            matinsSpec.gospel.text = matinsReading.passage.map(v => v.content).join('\n\n');
            matinsSpec.gospel._source = 'orthocal';
          }
        } catch (err) {
          console.warn('Matins gospel enrichment failed (non-fatal):', err.message);
        }
      }

      if (!matinsSpec) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'No Matins data available for this date. Currently supported: Sundays (all tones) and great feasts with menaion data.',
          date,
        }));
        return;
      }

      const calendarDay = {
        date,
        dayOfWeek: dow,
        liturgicalContext: { season, tone },
        matins: matinsSpec,
      };

      const overlayRubrics = getOverlayRubrics(translation);

      let blocks;
      try {
        // Matins reads its shared texts (litanies, dismissal) from vespers-fixed;
        // resolve them through the translation/parish overlay like Vespers does,
        // so a parish's dismissal wording reaches Matins too.
        const vespersFixedResolved = translation
          ? (getOverlayFixed('vespers', translation) || fixedTexts)
          : fixedTexts;
        // Matins' own texts (Six Psalms, Polyeleos, Gospel versicles…) cascade
        // too: 'matins' is a registered base, so a translation or parish overlay
        // carrying matins-fixed keys must reach the assembler (GL-079).
        const matinsFixedResolved = translation
          ? (getOverlayFixed('matins', translation) || matinsFixed)
          : matinsFixed;
        // The parts for the departed after a Soul Saturday's Kathisma 17
        // (rubric matins.soulSaturdayKathisma17, GL-097), cascaded like the rest.
        const panikhidaFixedResolved = (translation && getOverlayFixed('panikhida', translation)) || panikhidaFixed;
        blocks = assembleMatins(calendarDay, matinsFixedResolved, vespersFixedResolved, reqSources,
          { rubrics: overlayRubrics, panikhidaFixed: panikhidaFixedResolved });
      } catch (err) {
        console.error('assembleMatins error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
        return;
      }

      // A jurisdiction's own Matins variables for this date: the hook every
      // service route runs (GL-072). Before the you/your pass.
      let jurisdictionPropers;
      ({ blocks, jurisdictionPropers } = applyServicePropers(blocks,
        { translation, service: 'matins', date }));

      if (pronoun === 'yy') {
        for (const block of blocks) {
          if (block.text)  block.text  = applyYouYour(block.text);
          if (block.label) block.label = applyYouYour(block.label);
        }
      }

      if (format === 'html') {
        const toneLabel = tone ? ` · Tone ${tone}` : '';
        renderServiceHTML(res, blocks, 'Matins (Orthros)', `${formatDate(date)}${toneLabel}`, pronoun);
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        date,
        serviceType:    'matins',
        serviceName:    'Matins (Orthros)',
        tone,
        season,
        translation:    translation || null,
        style,
        ...attributionField(blocks),
        blocks,
        ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
      }));
      })().catch(err => {
        // Without this a throw here (a DbReadError on a locked oca.db, GL-136,
        // or any other) was an unhandled rejection and the request hung.
        console.error('Matins route error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      });

}

module.exports = handle;
