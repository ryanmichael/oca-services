'use strict';

/**
 * The searchable service catalog — one entry per service the app can render.
 *
 * Two jobs share this file so they cannot drift apart:
 *   1. `/api/days` asks each entry `isServed(day)` to build the per-date
 *      `services` map that drives the home-page week list.
 *   2. `/api/search` matches a query against `keywords` and, for date-bound
 *      services, scans forward with the same `isServed` to report the next
 *      date the service is actually sung.
 *
 * Entry shape:
 *   key         — the client's svcType (what app.js switches on)
 *   name        — display name
 *   description — one line for the search result
 *   keywords    — lower-case search terms beyond the name itself
 *   kind        — 'date' (opens on a date) | 'form' (opens a form view)
 *   isServed(d) — date-kind only. d = { cur: Date(UTC noon), dateStr, dow,
 *                 season, entry, vespersEntry, style, sources, ctx }
 *   searchable  — false hides an entry from search but keeps it in /api/days
 *                 (the Typika variants share a row with the Liturgy)
 *   propers     — date-kind only. The name a jurisdiction's own variables for
 *                 this service are filed under
 *                 (`local-sources/<jurisdiction>/<propers>/<date>.json`, see
 *                 server-lib/overlays/jurisdiction-propers.js). Several
 *                 services may share one (Great, Daily and Burial Vespers are
 *                 all `vespers`). A service sung in parts lists one name per
 *                 part, in service order: the Vigil is `vespers` + `matins`,
 *                 the same files /api/service and /api/matins read. Every
 *                 route applies them through ONE hook, `applyServicePropers`,
 *                 which refuses a name not listed here (GL-072).
 *   jurisdictions — optional. The jurisdictions (overlay manifests'
 *                 `jurisdiction`; no translation = 'oca') that serve this
 *                 service. /api/days and /api/search skip the entry for any
 *                 other, so their output for the rest is unchanged (GL-148).
 *   order       — optional, `true`: a service we do not build, rendered from
 *                 the jurisdiction's private ORDER FILE by the generic order
 *                 assembler (assemblers/order.js) at /api/order/<key>
 *                 (server-lib/routes/api-jurisdiction-order.js). It has no
 *                 `propers` (the order file already is the jurisdiction's
 *                 text), and its isServed is orderServed(key): a dated file
 *                 the route would serve (server-lib/overlays/jurisdiction-order.js).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

// Both sides are floored to UTC midnight before subtracting. Without that this
// is sensitive to the time of day on `cur`: /api/days passes midnight and gets
// 49.0, while /api/choir-prep passes noon and got 49.5, which Math.round takes
// to 50 — so Kneeling Vespers vanished on Pentecost for that caller alone.
const utcMidnight = (x) => Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());

const daysFromPascha = (d) => {
  const p = d.ctx.calculatePascha(d.cur.getUTCFullYear());
  return Math.round((utcMidnight(d.cur) - utcMidnight(p)) / DAY_MS);
};

// US Thanksgiving: the fourth Thursday of November, as a UTC day-of-month.
const usThanksgivingDay = (year) => {
  const firstDow = new Date(Date.UTC(year, 10, 1)).getUTCDay();   // 0 = Sunday
  return 1 + ((4 - firstDow + 7) % 7) + 21;
};

/** The jurisdiction a translation belongs to; no translation (or an overlay
 *  of none) is the base, 'oca'. */
function jurisdictionFor(translation) {
  return require('../overlays/jurisdiction-propers').jurisdictionOf(translation) || 'oca';
}

/** Does the entry serve the day's jurisdiction? A context without one (a
 *  caller that passes no translation) is the base's. */
const servesJurisdiction = (s, d) => !s.jurisdictions || s.jurisdictions.includes(d.jurisdiction || 'oca');

/** isServed for an `order: true` entry: a DATED order file for the day that
 *  the route would serve (resolveOrder, the route's own decision). */
const orderServed = (key) => (d) =>
  require('../overlays/jurisdiction-order').resolveOrder(d.jurisdiction, key, d.dateStr, d.translation,
                                                         { dated: true }).servable;

/** The Antiochian Archdiocese serves no Divine Liturgy on the Friday the
 *  Royal Hours of the Nativity or the Theophany are moved to when the Eve
 *  falls on a Saturday or Sunday (yearly instructions NAT22, NAT23, THEO25;
 *  projects/antiochian-liturgy/research/other-services.md §9) (GL-087). On a
 *  weekday Eve, a Royal Hours day too, the Liturgy entry already gives way to
 *  the Vesperal Liturgy. */
const noLiturgyAfterRoyalHours = (d) => d.jurisdiction === 'antiochian'
  && ['nativity', 'theophany'].includes(d.ctx.getRoyalHoursKind(d.cur, d.style));

const SERVICE_CATALOG = [
  {
    key: 'greatVespers', name: 'Great Vespers', kind: 'date',
    propers: 'vespers',
    description: 'Saturday evening and the eve of feasts, with the Entrance and Kathisma.',
    keywords: ['vespers', 'evening', 'saturday night', 'lord i call', 'lord i have cried'],
    // A vigil-rank eve the parish serves as Great Vespers ALONE
    // (rubrics.vespers.greatVespersAloneOn → vespers.servedAlone) is a Great
    // Vespers here, not a vigil: /api/vigil 404s for it by design, so offering
    // the vigil row left the service unreachable. Tyler 2026-11-20 — the list
    // showed "All-Night Vigil" → "Service not available for this date".
    // `eveNotServed`: Holy Saturday evening, whose Vespers entry is Pascha's —
    // that Vespers is sung on Pascha evening (calendar/generators/bright-week.js);
    // and, under a usage that keeps few vigils (vespers.allNightVigilOnlyOn,
    // Antiochian), a weekday eve of the Nativity or Theophany it does not keep
    // as one: Vespers was the Vesperal Liturgy's, that afternoon (GL-091).
    isServed: (d) => !d.vespersEntry?.vespers?.eveNotServed && (
      (d.vespersEntry?.vespers?.serviceType === 'greatVespers' && !d.vespersEntry?.vespers?.serviceKey)
      || (d.vespersEntry?.vespers?.serviceType === 'all-night-vigil' && d.vespersEntry?.vespers?.servedAlone === true)),
  },
  {
    key: 'dailyVespers', name: 'Daily Vespers', kind: 'date',
    propers: 'vespers',
    description: 'Weekday evening service without the Entrance.',
    keywords: ['vespers', 'evening', 'weekday'],
    isServed: (d) => d.vespersEntry?.vespers?.serviceType === 'dailyVespers',
  },
  {
    key: 'allNightVigil', name: 'All-Night Vigil', kind: 'date',
    propers: ['vespers', 'matins'],
    description: 'Great Vespers and Matins served as one service on the eve of a great feast or Sunday.',
    keywords: ['vigil', 'all night', 'all-night', 'vsenoshchnaya', 'litya', 'blessing of loaves'],
    isServed: (d) => d.vespersEntry?.vespers?.serviceType === 'all-night-vigil' && !d.vespersEntry?.vespers?.servedAlone,
  },
  {
    key: 'burialVespers', name: 'Vespers of Great Friday', kind: 'date',
    propers: 'vespers',
    description: 'The Burial Vespers of Great and Holy Friday, with the bringing out of the Shroud.',
    keywords: ['burial', 'shroud', 'epitaphios', 'plashchanitsa', 'holy friday', 'great friday', 'good friday', 'unnailing'],
    isServed: (d) => d.ctx.isBurialVespersDay(d.cur),
  },
  {
    key: 'matins', name: 'Matins', kind: 'date',
    propers: 'matins',
    description: 'The morning office — Six Psalms, canon, praises and Great Doxology.',
    keywords: ['matins', 'orthros', 'morning', 'six psalms', 'canon', 'polyeleos'],
    isServed: (d) => !!d.ctx.buildMatinsSpec(d.dateStr, d.cur, d.dow, d.season, d.ctx.getTone(d.cur), d.sources, d.style),
  },
  {
    key: 'liturgy', name: 'Divine Liturgy', kind: 'date',
    propers: 'liturgy',
    description: 'The Eucharistic Liturgy of St. John Chrysostom or St. Basil.',
    keywords: ['liturgy', 'eucharist', 'communion', 'chrysostom', 'basil', 'antiphons', 'beatitudes'],
    // On the Eves of the Nativity and Theophany the Liturgy IS the Vesperal
    // Liturgy of St Basil.
    isServed: (d) => !['nativity', 'theophany'].includes(d.ctx.getVesperalLiturgyKind(d.cur, d.style))
      && !noLiturgyAfterRoyalHours(d)
      && (!!(d.entry?.liturgy) || d.ctx.isLiturgyServed(d.cur, d.style)),
  },
  {
    key: 'typika', name: "Reader's Typika", kind: 'date',
    propers: 'typika',
    description: 'Lay-led service of the Typika when no priest is present; also with deacon or Reserved Gifts.',
    keywords: ['typika', 'reader', 'readers service', 'obednitsa', 'no priest', 'lay led', 'reserved gifts'],
    isServed: (d) => !!(d.entry?.liturgy) || d.ctx.isLiturgyServed(d.cur, d.style),
    inDays: false,   // rides the Liturgy row via the TYPE picker; not its own /api/days flag
  },
  {
    key: 'presanctified', name: 'Presanctified Liturgy', kind: 'date',
    propers: 'presanctified',
    description: 'Lenten Wednesday and Friday evening Liturgy of the Presanctified Gifts.',
    keywords: ['presanctified', 'lent', 'lenten', 'wednesday', 'friday', 'let my prayer arise', 'gregory'],
    // The day's jurisdiction adds its own Lenten weekdays (GL-094: the
    // Antiochian Great Canon Thursday and saints' days, liturgy-day.js
    // PRESANCTIFIED_ADDED_DAYS); the route asks the same.
    isServed: (d) => d.ctx.isPresanctifiedDay(d.cur, d.style, { jurisdiction: d.jurisdiction }),
  },
  {
    key: 'bridegroomMatins', name: 'Bridegroom Matins', kind: 'date',
    propers: 'bridegroom-matins',
    description: 'Matins of Holy Monday, Tuesday and Wednesday — “Behold, the Bridegroom comes at midnight.”',
    keywords: ['bridegroom', 'holy week', 'holy monday', 'holy tuesday', 'holy wednesday', 'behold the bridegroom'],
    isServed: (d) => d.ctx.isBridegroomMatins(d.cur),
  },
  {
    key: 'passionGospels', name: 'Twelve Passion Gospels', kind: 'date',
    propers: 'passion-gospels',
    description: 'Matins of Great Friday, served Thursday evening, with the twelve Gospel readings.',
    keywords: ['passion', 'twelve gospels', '12 gospels', 'holy thursday', 'great thursday', 'crucifixion', 'today he who hung'],
    isServed: (d) => d.ctx.isPassionGospelsDay(d.cur),
  },
  {
    key: 'royalHours', name: 'Royal Hours', kind: 'date',
    propers: 'royal-hours',
    description: 'The First, Third, Sixth and Ninth Hours read together — Great Friday morning and the Eves of the Nativity and Theophany.',
    keywords: ['royal hours', 'hours', 'great friday', 'holy friday', 'good friday', 'nativity', 'christmas eve', 'eve of the nativity', 'theophany', 'epiphany', 'eve of the theophany'],
    isServed: (d) => d.ctx.isRoyalHoursDay(d.cur, d.style),
  },
  {
    key: 'lamentations', name: 'The Lamentations', kind: 'date',
    propers: 'lamentations',
    description: 'Matins of Great Saturday, served Friday evening — the Praises before the Tomb.',
    keywords: ['lamentations', 'praises', 'tomb', 'holy saturday', 'great saturday', 'epitaphios', 'noble joseph'],
    isServed: (d) => d.ctx.isLamentationsDay(d.cur),
  },
  {
    key: 'vesperalLiturgy', name: 'Vesperal Liturgy of St. Basil', kind: 'date',
    propers: 'vesperal-liturgy',
    description: 'Vespers with the Liturgy of St. Basil — Great Saturday, and the Eves of the Nativity and Theophany.',
    keywords: ['vesperal', 'basil', 'holy saturday', 'great saturday', 'fifteen readings', 'arise o god', 'nativity', 'christmas eve', 'eve of the nativity', 'theophany', 'epiphany', 'eve of the theophany', 'blessing of waters', 'blessing of water', 'holy water'],
    isServed: (d) => d.ctx.isVesperalLiturgyDay(d.cur, d.style),
  },
  {
    key: 'paschaCollection', name: 'Holy Pascha Collection', kind: 'date',
    propers: ['midnight-office', 'matins', 'paschal-hours', 'liturgy'],
    description: 'Midnight Office, Paschal Matins and the Paschal Liturgy as one night.',
    keywords: ['pascha', 'easter', 'paschal', 'midnight office', 'christ is risen', 'resurrection night', 'procession'],
    isServed: (d) => {
      const p = d.ctx.calculatePascha(d.cur.getUTCFullYear());
      return d.cur.getUTCMonth() === p.getUTCMonth() && d.cur.getUTCDate() === p.getUTCDate();
    },
  },
  {
    key: 'paschalHours', name: 'Paschal Hours', kind: 'date',
    propers: 'paschal-hours',
    description: 'The sung Hours that replace the read Hours through Bright Week.',
    keywords: ['paschal hours', 'bright week', 'hours', 'pascha', 'easter week'],
    isServed: (d) => d.ctx.getLiturgicalSeason(d.cur) === 'brightWeek',
  },
  {
    key: 'kneelingVespers', name: 'Kneeling Vespers of Pentecost', kind: 'date',
    propers: 'kneeling-vespers',
    description: 'Vespers of Pentecost Sunday with the three Kneeling Prayers.',
    keywords: ['kneeling', 'pentecost', 'trinity sunday', 'kneeling prayers', 'holy spirit', 'gonyklisia'],
    isServed: (d) => daysFromPascha(d) === 49,
  },
  {
    key: 'akathistThanksgiving', name: 'Akathist of Thanksgiving', kind: 'date',
    propers: 'akathist-thanksgiving',
    description: '“Glory to God for All Things” — served on the eve and the day of Thanksgiving.',
    keywords: ['akathist', 'akafist', 'thanksgiving', 'glory to god for all things', 'gratitude', 'kontakion', 'ikos'],
    // Listed on the Wednesday and Thursday of US Thanksgiving week: St John of
    // Damascus (Tyler) served it Wed 2026-11-25 in place of Daily Vespers, and
    // many parishes serve it on Thanksgiving Day itself. The route renders it
    // for any date, so search still opens it the rest of the year.
    // Not on any Antiochian day (GL-091): the Archdiocese appoints no Akathist
    // for Thanksgiving. Its Guide posts that day's Divine Liturgy, with its own
    // antiphons (the `liturgy` row), and the Akathist only as an undated file,
    // which, like an undated order file, is never listed on a day
    // (projects/antiochian-liturgy/research/other-services.md §17).
    isServed: (d) => {
      if (d.jurisdiction === 'antiochian' || d.cur.getUTCMonth() !== 10) return false;
      const tg = usThanksgivingDay(d.cur.getUTCFullYear());
      const day = d.cur.getUTCDate();
      return day === tg - 1 || day === tg;
    },
  },
  {
    // The first order-file service (GL-148): the Antiochian Great Compline,
    // listed on a day only when the Archdiocese's order file for that date
    // sits in the store. The converter (GL-095, scripts/lib/antiochian-
    // compline.js) writes one per night of the first week of Great Lent,
    // Clean Monday to Thursday, with that night's quarter of the Great Canon
    // of St Andrew and its Gospel. Other Lenten weeknights (the parish picks
    // one a week) have no file yet. (The OCA's Great Compline on a weekday
    // Nativity or Theophany eve is the first half of /api/vigil, not this entry.)
    key: 'greatCompline', name: 'Great Compline', kind: 'date',
    order: true, jurisdictions: ['antiochian'],
    description: 'The late-evening office of the Lenten weeknights; in the first week of Great Lent, with the Great Canon of St Andrew of Crete.',
    keywords: ['compline', 'great compline', 'apodeipnon', 'after supper'],
    isServed: orderServed('greatCompline'),
  },
  {
    // The second order-file service (GL-096): the Antiochian Little Compline
    // of the Lenten evenings, listed on a day only when its order file sits in
    // the store. The converter (scripts/lib/antiochian-little-compline.js)
    // writes one per evening, from Pascha: Fridays 1-5 of Great Lent with the
    // Akathist canon and that Friday's stasis of the Akathist Hymn (the whole
    // hymn on the fifth), the 5th Monday, Wednesday and Thursday with the
    // Great Canon of St Andrew and the Life of St Mary of Egypt, and the eve of
    // Lazarus Saturday with its canon.
    key: 'littleCompline', name: 'Little Compline', kind: 'date',
    order: true, jurisdictions: ['antiochian'],
    description: 'The late-evening office of the Lenten Fridays with the Akathist Hymn to the Theotokos; in the fifth week with the Great Canon of St Andrew of Crete.',
    keywords: ['little compline', 'compline', 'akathist', 'akathist hymn', 'salutations', 'salutations to the theotokos',
               'stasis', 'great canon', 'st andrew', 'mary of egypt', 'lazarus', 'apodeipnon'],
    isServed: orderServed('littleCompline'),
  },
  {
    key: 'panikhida', name: 'Panikhida', kind: 'form',
    description: 'Memorial service for the departed — enter the names; any day except Bright Week.',
    keywords: ['panikhida', 'pannikhida', 'panihida', 'memorial', 'requiem', 'departed', 'repose', 'reposed',
               'funeral', 'parastas', 'memory eternal', 'with the saints give rest', 'dead', 'death', 'anniversary',
               'forty days', '40 days', 'trisagion for the departed', 'mnemosyno', 'soul'],
    form: 'panikhida',
  },
  {
    key: 'baptism', name: 'Holy Baptism and Chrismation', kind: 'form',
    description: 'Reception of catechumens, Baptism and Chrismation, for children or adults — a generic text for any number.',
    keywords: ['baptism', 'baptize', 'baptise', 'baptismal', 'chrismation', 'chrism', 'christening', 'illumination',
               'newly illumined', 'catechumen', 'catechumens', 'godparent', 'godparents', 'sponsor', 'sponsors',
               'exorcism', 'renunciation', 'as many as have been baptized', 'robe of light', 'tonsure', 'churching',
               'convert', 'newly baptized'],
    form: 'baptism',
  },
];

/** Shape the per-date context every `isServed` predicate reads. `translation`
 *  gives it the jurisdiction (GL-148): an order service's file is the
 *  jurisdiction's, and an entry with `jurisdictions` is skipped for others. */
function dayContext(ctx, cur, style, sources, rubrics = null, translation = null) {
  const dateStr = cur.toISOString().slice(0, 10);
  const dow = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][cur.getUTCDay()];
  const entry = ctx.getCalendarEntry(dateStr, style, { rubrics });
  const vespersEntry = ctx.getCalendarEntry(ctx.getNextDateStr(dateStr), style, { rubrics });
  const season = entry ? (entry.liturgicalContext?.season || null) : null;
  return { cur, dateStr, dow, season, entry, vespersEntry, style, sources, ctx,
           translation, jurisdiction: jurisdictionFor(translation) };
}

/** The `services` map /api/days emits for one date. */
function servicesForDay(d) {
  const out = {};
  for (const s of SERVICE_CATALOG) {
    if (s.kind !== 'date' || s.inDays === false || !servesJurisdiction(s, d)) continue;
    out[s.key] = !!s.isServed(d);
  }
  return out;
}

/** The order services served on a day, [{ key, name }], for /api/days to
 *  name its rows (the client has no fixed list of them). Empty for a
 *  jurisdiction that has none, and then /api/days leaves the field out. */
function orderServicesForDay(services) {
  return SERVICE_CATALOG.filter(s => s.order && services[s.key]).map(s => ({ key: s.key, name: s.name }));
}

const norm = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();

/**
 * Does this catalog entry match the query? Whole-query substring against the
 * name or any keyword, or every query word a prefix of some word in them.
 */
function matches(entry, query) {
  const q = norm(query);
  if (q.length < 2) return false;
  const hay = [entry.name, ...entry.keywords].map(norm);
  if (hay.some(h => h.includes(q))) return true;
  const words = new Set(hay.flatMap(h => h.split(' ')));
  return q.split(' ').every(t => [...words].some(w => w.startsWith(t)));
}

/**
 * First date on/after `from` (UTC noon) on which the service is served,
 * scanning up to `horizonDays` ahead. Null if none in range.
 */
function nextServed(entry, ctx, from, style, sources, horizonDays = 400, rubrics = null, translation = null) {
  let cur = new Date(from);
  for (let i = 0; i < horizonDays; i++) {
    if (entry.isServed(dayContext(ctx, cur, style, sources, rubrics, translation))) return cur.toISOString().slice(0, 10);
    cur = new Date(cur.getTime() + DAY_MS);
  }
  return null;
}

/** Search hits for a query, ready to serialize. */
function searchServices(query, ctx, { style = 'new', sources = null, from = null, rubrics = null,
                                      translation = null } = {}) {
  const start = from || new Date(new Date().toISOString().slice(0, 10) + 'T12:00:00Z');
  const jurisdiction = jurisdictionFor(translation);
  const hits = [];
  for (const s of SERVICE_CATALOG) {
    if (s.searchable === false || !servesJurisdiction(s, { jurisdiction }) || !matches(s, query)) continue;
    const hit = { key: s.key, name: s.name, description: s.description, kind: s.kind };
    if (s.kind === 'form') {
      hit.form = s.form;
    } else {
      hit.nextDate = nextServed(s, ctx, start, style, sources, 400, rubrics, translation);
      hit.svcType  = s.key;
    }
    hits.push(hit);
  }
  return hits;
}

/** Every propers name some catalog service declares (see `propers` above). */
const PROPERS_NAMES = new Set(SERVICE_CATALOG.flatMap(s => [].concat(s.propers || [])));

module.exports = { SERVICE_CATALOG, PROPERS_NAMES, dayContext, servicesForDay, orderServicesForDay,
                   searchServices, matches, nextServed, jurisdictionFor, servesJurisdiction };
