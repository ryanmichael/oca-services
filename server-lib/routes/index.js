'use strict';

// Routes dispatcher. Maps pathname → route handler. Each handler has the
// signature `(req, res, ctx) => void`; ctx carries all the boot-time state
// (sources + 11 fixed-text objects + helpers exposed via destructure).
//
// The 5xx fallback at the bottom mirrors the original handleRequest:
// any uncaught error inside a route gets converted to an HTML error page.

const { captureException, requestLogger } = require('../observability');
const { serveStatic } = require('../_shared/serve-static');
const { parseQuery } = require('../_shared/parse-query');
const { resolveTranslation } = require('../overlays/provenance');
const { runWithTranslation } = require('../overlays/request-translation');
// Link-preview card; rebuild with `node scripts/share-image/build.js`.
const OG_IMAGE = require('path').resolve(__dirname, '..', '..', 'public', 'og-image.png');

const home                = require('./home');
const favicon             = require('./favicon');
const bookletPage         = require('./booklet-page');
const parishBook          = require('./parish-book');
const publicAssets        = require('./public-assets');
const apiService          = require('./api-service');
const apiEducationModules        = require('./api-education-modules');
const apiEducationModulesVespers = require('./api-education-modules-vespers');
const apiTranslations     = require('./api-translations');
const { handleParishLink, CANONICAL_ORIGIN } = require('../parishes/links');
const apiTranslationsDiff = require('./api-translations-diff');
const apiInterest         = require('./api-interest');
const parishAdmin         = require('./parish-admin');
const apiLiturgy          = require('./api-liturgy');
const apiTypika           = require('./api-typika');
const apiPanikhida        = require('./api-panikhida');
const apiBaptism          = require('./api-baptism');
const apiAkathistThanksgiving = require('./api-akathist-thanksgiving');
const apiPresanctified    = require('./api-presanctified');
const apiBridegroomMatins = require('./api-bridegroom-matins');
const apiMatins           = require('./api-matins');
const apiPassionGospels   = require('./api-passion-gospels');
const apiRoyalHours       = require('./api-royal-hours');
const apiLamentations     = require('./api-lamentations');
const apiVesperalLiturgy  = require('./api-vesperal-liturgy');
const apiKneelingVespers  = require('./api-kneeling-vespers');
const apiPaschalHours     = require('./api-paschal-hours');
const apiPaschaCollection = require('./api-pascha-collection');
const apiVigil            = require('./api-vigil');
const apiJurisdictionOrder = require('./api-jurisdiction-order');
const apiChoirPrep        = require('./api-choir-prep');
const apiChoirAsset       = require('./api-choir-asset');
const apiDays             = require('./api-days');
const apiSearch           = require('./api-search');
const servicePage         = require('./service-page');
const apiSticheraDay      = require('./api-stichera-day');
const apiMenaionDay       = require('./api-menaion-day');
const apiDashboard        = require('./api-dashboard');
const dashboardPage       = require('./dashboard-page');

const STICHERA_RE = /^\/api\/stichera\/(\d{1,2})\/(\d{1,2})$/;
const MENAION_RE  = /^\/api\/menaion\/(\d{1,2})\/(\d{1,2})$/;

// Per-jurisdiction route prefixes (e.g. /oca/api/service, /rocor/api/matins).
// Strips the prefix and injects `?translation=<jurisdiction>` as the default,
// so every existing route resolves unchanged. An explicit ?translation= in the
// query wins over the prefix.
const JURISDICTION_PREFIX_RE = /^\/(oca|rocor|antiochian|serbian|georgian)(\/[^?]*)?(\?.*)?$/;

function rewriteJurisdictionPrefix(req) {
  const m = JURISDICTION_PREFIX_RE.exec(req.url || '');
  if (!m) return;
  const jurisdiction = m[1];
  const rest         = m[2] || '/';
  const qs           = m[3] || '';
  if (qs && /[?&]translation=/.test(qs)) {
    req.url = `${rest}${qs}`;
  } else {
    const sep = qs ? '&' : '?';
    req.url = `${rest}${qs}${sep}translation=${jurisdiction}`;
  }
}

// The production service's own Railway address still answers. Send it to the
// real domain so shared and printed links (and og:url) carry gladsomelight.org.
// Staging's railway.app host is NOT redirected. /healthz stays answerable on
// any host for monitors.
const RETIRED_HOSTS = new Set(['oca-services-production.up.railway.app']);

function redirectRetiredHost(req, res) {
  const h = req.headers || {};
  const host = String(h['x-forwarded-host'] || h.host || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  if (!RETIRED_HOSTS.has(host)) return false;
  const path = req.url || '/';
  if (/^\/(healthz|health)(\?|$)/.test(path)) return false;
  const safeRead = req.method === 'GET' || req.method === 'HEAD';
  res.writeHead(safeRead ? 301 : 308, { Location: CANONICAL_ORIGIN + path });
  res.end();
  return true;
}

function dispatch(req, res, ctx) {
  if (redirectRetiredHost(req, res)) return;
  rewriteJurisdictionPrefix(req);
  // Scope the request's translation for code no route hands it to: the
  // Psalter (oca-psalter.js getPsalter) is read from helpers deep inside the
  // assemblers. Same resolution every route uses. GL-073.
  return runWithTranslation(resolveTranslation(parseQuery(req.url || '/')),
    () => dispatchRoute(req, res, ctx));
}

function dispatchRoute(req, res, ctx) {
  requestLogger(req, res);
  const url      = req.url || '/';
  const pathname = url.split('?')[0];

  // Liveness probe — answer fast. Railway uptime and external monitors hit
  // this, so it stays 200 while the process is up; `ok` means "alive".
  // `migrations` reports the boot-time migration result (cached, no DB work):
  // until 2026-12-12 a failed migration left this saying only ok:true.
  if (pathname === '/healthz' || pathname === '/health') {
    const { getMigrationStatus } = require('../storage/migrations');
    const m = getMigrationStatus();
    const body = { ok: true };
    if (m) body.migrations = { ok: m.ok, failed: m.failed, pending: m.pending };
    // The private jurisdiction-propers store (GL-057): mounted or not, and how
    // many of the next 4 Sundays each listed jurisdiction has a file for.
    // A few stat calls; absent when neither JURISDICTION_* variable is set.
    const { jurisdictionStoreStatus } = require('../overlays/jurisdiction-propers');
    const j = jurisdictionStoreStatus();
    if (j) body.jurisdictionPropers = j;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
    return;
  }
  // The propers check for the next 4 Sundays (GL-069): renders, so it is not
  // part of /healthz itself. Names only, never a text or a path.
  if (pathname === '/healthz/propers') return require('./healthz-propers').healthzPropers(req, res, ctx);

  try {
    if (pathname === '/')                                         return home(req, res, ctx);
    if (pathname.startsWith('/p/'))                               return handleParishLink(req, res, pathname);
    if (pathname === '/favicon.svg')                              return favicon(req, res, ctx);
    if (pathname === '/og-image.png')                             return serveStatic(res, OG_IMAGE, 'image/png', req);
    if (pathname === '/booklet')                                  return bookletPage(req, res, ctx);
    if (pathname === '/parish-book' || pathname === '/api/parish-book' || pathname.startsWith('/api/parish-book/'))
                                                                  return parishBook(req, res, ctx);
    if (pathname.startsWith('/styles/') || pathname.startsWith('/scripts/'))
                                                                  return publicAssets(req, res, ctx);
    if (pathname === '/api/service')                              return apiService(req, res, ctx);
    if (pathname === '/api/education-modules')                    return apiEducationModules(req, res, ctx);
    if (pathname === '/api/education-modules-vespers')            return apiEducationModulesVespers(req, res, ctx);
    if (pathname === '/api/rubric-registry')                      return parishAdmin.serveRegistry(req, res, ctx);
    if (pathname === '/api/pick-library')                         return parishAdmin.servePickLibrary(req, res, ctx);
    if (pathname.startsWith('/parish-admin/'))                    return parishAdmin(req, res, ctx);
    if (pathname === '/api/translations')                         return apiTranslations(req, res, ctx);
    if (pathname === '/api/interest')                             return apiInterest(req, res, ctx);
    if (pathname.startsWith('/api/translations/') && pathname.endsWith('/diff'))
                                                                  return apiTranslationsDiff(req, res, ctx);
    if (pathname === '/api/liturgy')                              return apiLiturgy(req, res, ctx);
    if (pathname === '/api/typika')                               return apiTypika(req, res, ctx);
    if (pathname === '/api/panikhida')                            return apiPanikhida(req, res, ctx);
    if (pathname === '/api/baptism')                              return apiBaptism(req, res, ctx);
    if (pathname === '/api/akathist-thanksgiving')                return apiAkathistThanksgiving(req, res, ctx);
    if (pathname === '/api/presanctified')                        return apiPresanctified(req, res, ctx);
    if (pathname === '/api/bridegroom-matins')                    return apiBridegroomMatins(req, res, ctx);
    if (pathname === '/api/matins')                               return apiMatins(req, res, ctx);
    if (pathname === '/api/passion-gospels')                      return apiPassionGospels(req, res, ctx);
    if (pathname === '/api/royal-hours')                          return apiRoyalHours(req, res, ctx);
    if (pathname === '/api/lamentations')                         return apiLamentations(req, res, ctx);
    if (pathname === '/api/vesperal-liturgy')                     return apiVesperalLiturgy(req, res, ctx);
    if (pathname === '/api/kneeling-vespers')                     return apiKneelingVespers(req, res, ctx);
    if (pathname === '/api/paschal-hours')                        return apiPaschalHours(req, res, ctx);
    if (pathname === '/api/pascha-collection')                    return apiPaschaCollection(req, res, ctx);
    if (pathname === '/api/vigil')                                return apiVigil(req, res, ctx);
    // Every `order: true` catalog service (GL-148): one handler.
    if (apiJurisdictionOrder.ORDER_PATH_RE.test(pathname))        return apiJurisdictionOrder(req, res, ctx);
    if (pathname === '/api/choir-prep')                           return apiChoirPrep(req, res, ctx);
    if (pathname === '/api/choir-asset')                          return apiChoirAsset(req, res, ctx);
    if (pathname === '/api/days')                                 return apiDays(req, res, ctx);
    if (pathname === '/api/search')                               return apiSearch(req, res, ctx);
    if (pathname === '/service')                                  return servicePage(req, res, ctx);
    if (STICHERA_RE.test(pathname))                               return apiSticheraDay(req, res, ctx);
    if (MENAION_RE.test(pathname))                                return apiMenaionDay(req, res, ctx);
    if (pathname === '/api/dashboard')                            return apiDashboard(req, res, ctx);
    if (pathname === '/dashboard')                                return dashboardPage(req, res, ctx);

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (err) {
    console.error(err);
    captureException(err, { route: pathname, query: (req.url || '').split('?')[1] || '' });
    const { renderErrorPage } = ctx;
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderErrorPage(`Internal error: ${err.message}`));
  }
}

module.exports = { dispatch };
