'use strict';

const { injectShareMeta } = require('../_shared/share-meta');
const { buildVespersEntryOverride } = require('../_shared/vespers-entry-override');
const { applyServicePropers } = require('../overlays/jurisdiction-propers');
const { attributionFor, attributionHtml } = require('../overlays/attribution');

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

      // The HTML page honours ?translation= exactly as /api/service does.
      //
      // It did not until 2026-11-07: it read only `date` and `pronoun`, passed
      // `null` where the resolved fixed texts belong, and destructured
      // `resolveTranslation` from ctx without ever calling it. So every parish
      // URL silently rendered base OCA, and anyone comparing this page against
      // what they heard in church was comparing against the wrong text —
      // including, for a while, us. Found while chasing a reported defect that
      // this page could never have shown.
      //
      // Each line below exists because something real rides on it:
      //   translation      — which overlay stack is active at all
      //   overlayRubrics   — parish rubrics AND menaionOverrides, i.e. the
      //                      parish's own Menaion hymn picks
      //   reqSources       — the Octoechos overlay cascade for the stack
      //   vespersFixed…    — the fixed-text cascade (Royster, Blessed is the Man)
      //   style            — Old vs New calendar
      //   pronoun          — explicit ?pronoun wins, else the parish default
      const translation = resolveTranslation(q);
      const overlayRubrics = getOverlayRubrics(translation);
      const pronoun = resolvePronoun(q, overlayRubrics);
      const style   = resolveStyle(q, translation);
      const reqSources = { ...sources, octoechos: resolveOctoechos(sources, translation),
                           triodion: resolveTriodion(sources, translation),
                           prokeimena: resolveProkeimena(sources, translation) };
      const vespersFixedResolved = translation
        ? (getOverlayFixed('vespers', translation) || fixedTexts)
        : fixedTexts;

      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderErrorPage('Invalid or missing date parameter.'));
        return;
      }

      (async () => {
      // Vespers date-shift: content belongs to the next liturgical day
      const vespersDate = getNextDateStr(date);

      // The SAME orthocal enrichment /api/service applies — Old-Testament
      // lessons get their text, Lenten weekday prokeimena their pericope.
      // Until 2026-11-30 this page passed `null` here and printed every
      // paremia's citation without the reading. If orthocal is unreachable
      // the helper logs and returns what it has (or null): the page still
      // renders, with bracketed citations, never a 500.
      const entryOverride = await buildVespersEntryOverride(vespersDate,
        { style, rubrics: overlayRubrics, getCalendarEntry, fetchOrthocalDay });

      // Try assembleForDate first
      let assembleResult;
      try {
        assembleResult = assembleForDate(vespersDate, pronoun, entryOverride, vespersFixedResolved,
          reqSources, style, { rubrics: overlayRubrics, stack: translation });
      } catch (err) {
        console.error('Assembly error:', err);
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderErrorPage(`Assembly error: ${err.message}`));
        return;
      }

      if (!assembleResult) {
        // Fall back to DB-collected texts (variable sections only)
        const dbBlocks = getDbBlocks(date, pronoun);
        if (dbBlocks.length > 0) {
          const blocks = mapDbBlocks(dbBlocks);
          const html = renderVespers(blocks, {
            title: 'Vespers (Collected Texts)',
            date:  formatDate(date),
          });
          const backBar = `<div style="font-family:sans-serif;font-size:10pt;padding:10px 40px;background:#f5f0ec;border-bottom:1px solid #ddd;">
  <a href="/" style="color:#A3261C;text-decoration:none;">← Back</a>
</div>`;
          const notice = `<div style="font-family:sans-serif;font-size:9.5pt;padding:8px 40px;background:#e8f4fb;border-bottom:1px solid #a0c8e0;color:#1a4a6a;">
  ℹ Showing collected variable texts only — fixed liturgy (litanies, psalms, prayers) not yet available for this season.
</div>`;
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(html.replace('<body>', '<body>' + backBar + notice));
          return;
        }

        const [year, month, day] = date.split('-').map(Number);
        const dateObj = new Date(Date.UTC(year, month - 1, day));
        const season  = getLiturgicalSeason(dateObj);
        const dow     = getDayOfWeek(dateObj);
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderErrorPage(
          `No service available for ${formatDate(date)}.`,
          `This is a ${dow} in the ${season} season. ` +
          `Automatic generation is currently supported for Saturdays in ordinary time only. ` +
          `Add a hand-authored calendar file to support this date.`
        ));
        return;
      }

      const { calendarEntry, serviceTitle, tone } = assembleResult;
      // The same jurisdiction propers /api/service applies, through the same
      // hook (GL-072), so this page never shows a different Vespers.
      const { blocks } = applyServicePropers(assembleResult.blocks,
        { translation, service: 'vespers', date, youYour: pronoun === 'yy' });
      const pronounLabel = pronoun === 'yy' ? ' (You/Your)' : ' (Thee/Thy)';
      const isGenerated  = calendarEntry._meta?.generated;
      const toneLabel    = tone ? ` · Tone ${tone}` : '';

      const html = renderVespers(blocks, {
        title: serviceTitle,
        date:  `${formatDate(date)}${toneLabel}${pronounLabel}`,
      });

      const backBar = `<div style="font-family:sans-serif;font-size:10pt;padding:10px 40px;background:#f5f0ec;border-bottom:1px solid #ddd;">
  <a href="/" style="color:#A3261C;text-decoration:none;">← Back</a>
</div>`;

      // Format assembly warnings into human-readable messages
      const rawWarnings = blocks._warnings || [];
      const warningMessages = rawWarnings.map(w => formatAssemblyWarning(w.source, w.key)).filter(Boolean);
      const uniqueWarnings = [...new Set(warningMessages)];

      const warningBanner = uniqueWarnings.length > 0
        ? `<div style="font-family:sans-serif;font-size:9.5pt;padding:10px 40px;background:#fff3cd;border-bottom:2px solid #e6ac00;color:#6b4800;">
             <strong>⚠ Some portions of this service are incomplete:</strong>
             <ul style="margin:4px 0 0 16px;padding:0;">${uniqueWarnings.map(m => `<li>${m}</li>`).join('')}</ul>
           </div>`
        : '';

      const injected = injectShareMeta(html, req, {
        title: `${serviceTitle} · ${formatDate(date)}`,
        description: `${serviceTitle} for ${formatDate(date)}${toneLabel}: the full text of the service.`,
        pathAndQuery: req.url,
      }).replace('<body>', '<body>' + backBar + warningBanner);

      // A licensed text's notice follows the service (GL-067), as on the
      // format=html sheet (render/service-page.js), e.g. after a
      // jurisdiction's Vespers propers swapped in above (GL-072). The LAST
      // </body>: the sheet's own print script quotes an earlier one.
      const notice = attributionHtml(attributionFor(blocks));
      let page = injected;
      const end = page.lastIndexOf('</body>');
      if (notice && end !== -1) {
        page = page.slice(0, end)
          + `<div style="padding:16px 40px 32px;font-style:italic;font-size:10pt;">${notice}</div>`
          + page.slice(end);
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(page);
      })().catch(err => {
        console.error('/service async error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderErrorPage('Internal server error.'));
        }
      });

}

module.exports = handle;
