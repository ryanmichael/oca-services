'use strict';

// Link-preview metadata (Open Graph + Twitter card) for pages people share.
//
// Messaging apps and social sites never run the page's JavaScript; they read
// <head> once, server-side. So the tags are built per request here and spliced
// into otherwise-static HTML. A link like /?date=2026-11-28&svc=vigil
// previews as "All-Night Vigil · Saturday, November 28, 2026", not as a
// generic home page.
//
// Absolute URLs (og:url, og:image) come from the request's own host, so the
// same build previews correctly on gladsomelight.org, staging, and the
// railway.app fallback alike.

// Attribute-safe: unlike _shared/html.js escHtml, this also escapes quotes,
// because every value here lands inside content="…" and og:url echoes the URL.
function escAttr(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const SITE_NAME   = 'Gladsome Light';
const DEFAULT_DESCRIPTION =
  'The daily services of the Orthodox Church: Vespers, Matins, and the ' +
  'Divine Liturgy for any day of the year, with the hymns and readings appointed for the day.';
const IMAGE_PATH  = '/og-image.png';
const IMAGE_ALT   = 'Gladsome Light: the daily services of the Orthodox Church';

// URL `svc` keys → display names. Keys not listed fall back to splitting
// camelCase ("bridegroomMatins" → "Bridegroom Matins"), so a new service type
// still previews sensibly before anyone adds it here.
const SERVICE_NAMES = {
  vespers:              'Vespers',
  greatVespers:         'Great Vespers',
  dailyVespers:         'Daily Vespers',
  vigil:                'All-Night Vigil',
  allNightVigil:        'All-Night Vigil',
  matins:               'Matins',
  liturgy:              'Divine Liturgy',
  liturgyHierarchical:  'Hierarchical Divine Liturgy',
  typika:               "Reader's Typika",
  typikaDeacon:         'Typika',
  typikaCrg:            'Typika',
  presanctified:        'Presanctified Liturgy',
  panikhida:            'Panikhida',
  baptism:              'Holy Baptism and Chrismation',
  passionGospels:       'Twelve Passion Gospels',
  royalHours:           'Royal Hours',
  lamentations:         'The Lamentations',
  vesperalLiturgy:      'Vesperal Liturgy of St. Basil',
  paschaCollection:     'Holy Pascha',
  paschalHours:         'Paschal Hours',
  kneelingVespers:      'Kneeling Vespers',
  akathistThanksgiving: 'Akathist of Thanksgiving',
  bridegroomMatins:     'Bridegroom Matins',
};

function serviceName(svc) {
  if (!svc || !/^[A-Za-z][A-Za-z-]{0,40}$/.test(svc)) return null;
  if (SERVICE_NAMES[svc]) return SERVICE_NAMES[svc];
  return svc.replace(/-/g, ' ')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/\b\w/g, c => c.toUpperCase());
}

/** "Saturday, November 28, 2026", or null for anything not a real date. */
function longDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
}

function requestOrigin(req) {
  const h = (req && req.headers) || {};
  const host = String(h['x-forwarded-host'] || h.host || 'localhost').split(',')[0].trim();
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) return 'https://gladsomelight.org';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || host.endsWith('.localhost');
  const proto = String(h['x-forwarded-proto'] || (local ? 'http' : 'https')).split(',')[0].trim();
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

/** "St. John of Damascus, Tyler, TX" with city "Tyler, TX" → "St. John of
 *  Damascus" (the app header's parishDisplayName, server-side). */
function parishShortName(p) {
  const name = p.name || p.id;
  if (p.city && name.endsWith(`, ${p.city}`)) return name.slice(0, -(p.city.length + 2));
  return name;
}

/** Title + description for a home-page URL (`/?date=…&svc=…`, or a parish
 *  link's `/?parish=<id>`, or a shared service link carrying both). `parishes`
 *  is [{ id, name, city, linkPath }] for the listed parishes; only an id found
 *  there is used, so request input never reaches a tag unchecked. */
function homeShareInfo(query, parishes = []) {
  const rawDate = query.get('date');
  const rawSvc  = query.get('svc');
  const date = longDate(rawDate);
  const svc  = serviceName(rawSvc);
  const parish = parishes.find(p => p.id === query.get('parish'));
  if (parish && !date) {
    return {
      pathAndQuery: parish.linkPath,
      title: `${parish.name} · ${SITE_NAME}`,
      description: `The daily services as prayed at ${parish.name}: Vespers, Matins, and the Divine Liturgy, with the hymns and readings appointed for each day.`,
    };
  }
  // A service or day shared from a parish keeps the parish on og:url, so the
  // link a messaging app opens is the one that was shared.
  const withParish = parish ? `&parish=${parish.id}` : '';
  const atParish   = parish ? ` · ${parishShortName(parish)}` : '';
  const asPrayed   = parish ? `, as prayed at ${parish.name}` : '';
  if (date && svc) {
    return {
      pathAndQuery: `/?date=${rawDate}&svc=${rawSvc}${withParish}`,
      title: `${svc} · ${date}${atParish}`,
      description: `${svc} for ${date}${asPrayed}: the full text, with the hymns and readings appointed for the day.`,
    };
  }
  if (date) {
    return {
      pathAndQuery: `/?date=${rawDate}${withParish}`,
      title: `Services for ${date}${atParish}`,
      description: `Vespers, Matins, and the Divine Liturgy for ${date}${asPrayed}, with the hymns and readings appointed for the day.`,
    };
  }
  return { pathAndQuery: '/', title: SITE_NAME, description: DEFAULT_DESCRIPTION };
}

/**
 * The <meta> block for one page. `title`/`description` default to the site's.
 * `pathAndQuery` is what og:url should point at; the request's bare path by
 * default (query dropped, so arbitrary request input never reaches the tag).
 */
function shareMetaTags(req, { title, description, pathAndQuery } = {}) {
  const origin = requestOrigin(req);
  const t = title || SITE_NAME;
  const d = description || DEFAULT_DESCRIPTION;
  const u = origin + (pathAndQuery || String((req && req.url) || '/').split('?')[0]);
  const img = origin + IMAGE_PATH;
  return [
    `<meta name="description" content="${escAttr(d)}" />`,
    `<meta property="og:site_name" content="${escAttr(SITE_NAME)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escAttr(t)}" />`,
    `<meta property="og:description" content="${escAttr(d)}" />`,
    `<meta property="og:url" content="${escAttr(u)}" />`,
    `<meta property="og:image" content="${escAttr(img)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escAttr(IMAGE_ALT)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escAttr(t)}" />`,
    `<meta name="twitter:description" content="${escAttr(d)}" />`,
    `<meta name="twitter:image" content="${escAttr(img)}" />`,
  ].join('\n  ');
}

/**
 * Splice tags into an HTML document: replace an existing <title> with `title`
 * (when given) and add the meta block just before </head>.
 */
function injectShareMeta(html, req, opts = {}) {
  let out = html;
  if (opts.title) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escAttr(opts.title)}</title>`);
  }
  return out.replace(/<\/head>/i, `  ${shareMetaTags(req, opts)}\n</head>`);
}

module.exports = {
  SITE_NAME, DEFAULT_DESCRIPTION, IMAGE_PATH,
  escAttr, serviceName, longDate, requestOrigin, homeShareInfo, shareMetaTags, injectShareMeta,
};
