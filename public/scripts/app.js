/**
 * app.js
 *
 * Main frontend application for Gladsome Light (the daily services browser).
 */

'use strict';

// ─── State ────────────────────────────────────────────────────────────────────

let days = [];
let activeRow = null;
let activeDate = null;
let activeSvcType = null;
// The language register the visitor chose: 'tt' (Thee / Thy), 'yy' (You /
// Your), or '' = not chosen. Unset sends no `pronoun=`, so the server follows
// the parish's own `defaultPronoun` (else Thee / Thy). Sending a default here
// used to override every parish's register (features/parish-switcher.md INV-20).
let activePronoun = (() => {
  try { const p = localStorage.getItem('pronoun'); return p === 'tt' || p === 'yy' ? p : ''; }
  catch (e) { return ''; }
})();
// Reading light: 'day' (the default), 'lamp', or 'auto' (follow the device's
// dark mode). The inline script in index.html applies it before first paint;
// with nothing saved it pins Day, so a dark-mode device still opens in Day.
let activeTheme = (() => { try { return localStorage.getItem('theme') || 'day'; } catch (e) { return 'day'; } })();
// 'laity' or 'choir'. Choir mode is not offered yet (2026-11-30): its setting
// is hidden, so a 'choir' saved before then is ignored, or that reader would
// be stuck in it with no way back. Flip CHOIR_MODE_OFFERED to bring it back.
const CHOIR_MODE_OFFERED = false;

// ─── Decisions (projects/texts-picker/PLAN.md D1–D3) ─────────────────────────
// Each is one line, so a different answer is a one-line change.
// D1: what a visitor with nothing chosen reads. The client asks for the OCA's
//     curated texts; the server's own default (the base) does not change, so
//     audits, scorecard and snapshots that call the API don't move.
const NO_PARISH_TEXTS = 'oca';
// D2: the first-visit welcome asks only once this many parishes are listed
//     (2 since 2026-11-29: with one, it reads as that parish's app). INV-6.
const WELCOME_MIN_PARISHES = 2;
// D3: where a Coming request can be written. Empty: the capture line thanks
//     the visitor and sends the count-only beacon, with no mailto row. INV-21.
const REQUEST_INBOX = '';
let activeMode    = (CHOIR_MODE_OFFERED && localStorage.getItem('mode')) || 'laity';
let activeEducation = localStorage.getItem('education') || 'off'; // 'on' or 'off'
// Saved choices from the retired Jurisdictions & translations screen
// (features/parish-switcher.md INV-22). The ids still resolve on the server,
// so a `?translation=` link keeps working; only the SAVED choice moves to what
// it really rendered. Calendar-only entries become no texts + Old Calendar.
const RETIRED_TEXTS = {
  serbian:             { translation: '',      style: 'old' },
  georgian:            { translation: '',      style: 'old' },
  julian:              { translation: '',      style: 'old' },
  antiochian:          { translation: 'oca' },
  'antiochian-aocana': { translation: 'oca' },
  hapgood:             { translation: 'oca' },
  'htm-boston':        { translation: 'oca' },
  jordanville:         { translation: 'rocor' },
};

/** Moves a saved retired id to its successor, once, before anything reads it.
 *  A calendar-only choice keeps an explicit New/Old the visitor already set,
 *  since that override was what they saw. */
function migrateRetiredTexts() {
  try {
    localStorage.removeItem('jurisdiction');   // the retired screen's pill row
    const saved = localStorage.getItem('translation');
    const to = saved && Object.prototype.hasOwnProperty.call(RETIRED_TEXTS, saved) ? RETIRED_TEXTS[saved] : null;
    if (!to) return;
    if (to.translation) localStorage.setItem('translation', to.translation);
    else localStorage.removeItem('translation');
    if (to.style && !localStorage.getItem('style')) localStorage.setItem('style', to.style);
  } catch (e) { /* no storage: nothing saved to move */ }
}

// Translation source order: URL `?translation=` param wins (used by the
// parish-admin preview iframe so it can pin a specific parish without
// touching this tab's localStorage), then localStorage, then default.
//
// `?parish=<id>` arrives two ways (features/parish-switcher.md):
//  - bare, `/?parish=<id>`, from a /p/<slug> parish link
//    (server-lib/parishes/links.js). That is the visitor's CHOICE, saved like
//    a pick from the header switcher; init() strips it from the address.
//  - on a shared service link, `/?date=…&svc=…&parish=<id>` (setUrlState
//    adds it while a parish is active). It is saved only for someone who has
//    chosen nothing; anyone who has chosen sees that parish for this visit,
//    their own choice untouched, as `?translation=` pins.
const INITIAL_PARAMS = new URLSearchParams(location.search);
const PARISH_LINK_BARE = !INITIAL_PARAMS.has('date') && !INITIAL_PARAMS.has('svc');
const LINKED_PARISH = (() => {
  const linked = INITIAL_PARAMS.get('parish');
  if (!linked || !/^[a-z0-9][a-z0-9-]{1,49}$/.test(linked)) return '';
  try {
    const saved = localStorage.getItem('translation');
    // The parish-admin preview iframe shares the admin's storage: a service
    // URL reloaded there must not choose a parish for them.
    const save = PARISH_LINK_BARE || (!saved && window.self === window.top);
    if (save) {
      localStorage.setItem('translation', linked);
      localStorage.setItem('parishAsked', '1');
    }
  } catch (e) { /* private mode: still applies for this visit, below */ }
  return linked;
})();
migrateRetiredTexts();
let activeTranslation = INITIAL_PARAMS.get('translation') || LINKED_PARISH
  || localStorage.getItem('translation') || '';
// The visitor's own calendar: '' = not chosen (the texts' own calendar
// applies), 'new' or 'old'. Only without a parish: a parish's calendar is the
// parish's (styleParam sends nothing while one is in use).
let activeStyle = (() => { try { const v = localStorage.getItem('style'); return v === 'new' || v === 'old' ? v : ''; } catch (e) { return ''; } })();
let translationsCache = null; // { default, translations: [...] } from /api/translations
let educationModules = null; // cached education modules data (liturgy)
let educationModulesVespers = null; // cached education modules data (vespers)
let choirData     = null;  // cached choir-prep response for current date
let choirEnabled  = {};    // { svcType: true/false } — which services are toggled on
let weekStart   = null;   // Date object: Sunday of the displayed week
let calDayCache = {};     // { 'YYYY-MM-DD': dayObject | null }

// ─── Date utilities ───────────────────────────────────────────────────────────

const MONTH_NAMES = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE',
                     'JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const MONTH_ABBR  = ['Jan','Feb','Mar','Apr','May','Jun',
                     'Jul','Aug','Sep','Oct','Nov','Dec'];
const DOW_NAMES   = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
const DOW_ABBR    = ['SUN','MON','TUE','WED','THU','FRI','SAT'];

function toIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function todayStr() { return toIso(new Date()); }

/** Format YYYY-MM-DD as "Saturday, March 14, 2026" */
function formatLong(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
}

/** Given two ISO date strings, format as "MARCH 7 – 14, 2026" */
function formatWeekRange(startStr, endStr) {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [, em, ed]   = endStr.split('-').map(Number);
  if (sm === em) return `${MONTH_NAMES[sm - 1]} ${sd} \u2013 ${ed}, ${sy}`;
  return `${MONTH_NAMES[sm - 1]} ${sd} \u2013 ${MONTH_NAMES[em - 1]} ${ed}, ${sy}`;
}

// ─── Fetch helpers ────────────────────────────────────────────────────────────

/** The order services (GL-148: a jurisdiction's service we do not build,
 *  served from its order file at /api/order/<key>) the day list has named,
 *  key → name. /api/days names them on the days they are served
 *  (`orderServices`), so the client keeps no list of its own. */
const ORDER_SERVICE_NAMES = new Map();

async function fetchDays(from, to) {
  const res = await fetch(`/api/days?from=${from}&to=${to}&today=${todayStr()}${translationParam()}${styleParam()}`);
  if (!res.ok) throw new Error(`/api/days failed: ${res.status}`);
  const days = await res.json();
  for (const d of days) for (const o of d.orderServices || []) ORDER_SERVICE_NAMES.set(o.key, o.name);
  return days;
}

/** The texts in use: the visitor's choice (or a pin), else NO_PARISH_TEXTS. */
function textsId() {
  return activeTranslation || NO_PARISH_TEXTS;
}

/** Builds the &translation= suffix for the texts in use (D1: with nothing
 *  chosen, NO_PARISH_TEXTS). */
function translationParam() {
  const id = textsId();
  return id ? `&translation=${encodeURIComponent(id)}` : '';
}

/** Builds the &pronoun= suffix only once the visitor has chosen a register.
 *  Unset, the server reads the parish's `defaultPronoun` (INV-20). */
function pronounParam() {
  return activePronoun ? `&pronoun=${activePronoun}` : '';
}

/** The register the texts are in: the visitor's choice, else the parish's
 *  (or jurisdiction's) default from /api/translations, else Thee / Thy. Used
 *  to mark the Settings toggle; never sent. */
function effectivePronoun() {
  if (activePronoun) return activePronoun;
  const t = (translationsCache?.translations || []).find(x => x.id === textsId());
  return t && (t.defaultPronoun === 'tt' || t.defaultPronoun === 'yy') ? t.defaultPronoun : 'tt';
}

/** Builds the &style= suffix when the user has explicitly overridden style.
 *  Empty `activeStyle` means "follow the overlay default" (which the server
 *  resolves from the active overlay's manifest, falling back to 'new'), and so
 *  does a parish in use: the calendar is the parish's (INV-7, INV-20). */
function styleParam() {
  if (!activeStyle || activeParishEntry()) return '';
  return `&style=${encodeURIComponent(activeStyle)}`;
}

/** The /api/translations entry of the parish in use, or null (no parish, or
 *  the list not loaded yet: init() waits for it when it matters). */
function activeParishEntry() {
  const t = (translationsCache?.translations || []).find(x => x.id === activeTranslation);
  return t && t.kind === 'parish' ? t : null;
}

/** The Divine Liturgy's SERVICE-TYPE axis — the celebration MODE.
 *
 *  Three different variant axes meet on this service and must not be confused:
 *    - `spec.variant` (chrysostom / basil) is CALENDAR-driven: which Liturgy
 *      the day appoints. Lives server-side in assembleLiturgy.
 *    - parish rubrics (confessFirst, omitPreTrisagionLitany, …) are POLICY:
 *      what this parish does.
 *    - this axis is CIRCUMSTANCE: who is available to serve. Typika belongs to
 *      it because the Liturgy cannot be served at all.
 *
 *  Typika deliberately does NOT appear in the home-page service list. It is
 *  reachable only from here, because presenting it as a peer of the Liturgy
 *  would misframe why it exists.
 *
 *  `chip` is the compact label on the TYPE: control, `panel` the panel heading,
 *  and they differ on purpose. Before this registry the two lived in separate
 *  ternary chains — along with the picker's own markup in index.html and the
 *  endpoint map in serviceUrl(), four hardcoded copies — and had already
 *  drifted: the chip read "+ DEACON" while the panel read "WITH DEACON", with
 *  nothing to say which was intended. Adding a fifth type meant four edits and
 *  a fourth chance to disagree.
 */
const LITURGY_SERVICE_TYPES = [
  { key: 'liturgy',
    name: 'Standard',
    chip: 'STANDARD',
    panel: 'DIVINE LITURGY',
    endpoint: '/api/liturgy',
    desc: 'The Divine Liturgy as celebrated by clergy' },
  { key: 'liturgyHierarchical',
    name: 'Hierarchical',
    chip: 'HIERARCHICAL',
    panel: 'HIERARCHICAL DIVINE LITURGY',
    endpoint: '/api/liturgy?as=hierarchical',
    desc: 'The Divine Liturgy served by a bishop, with the vesting and the hierarchical Trisagion' },
  { key: 'typika',
    name: "Reader's Typika",
    chip: "READER'S TYPIKA",
    panel: "READER'S TYPIKA",
    endpoint: '/api/typika',
    desc: 'Lay-led service of typika and obediential prayers when no priest is present' },
  { key: 'typikaDeacon',
    name: "Reader's Typika + Deacon",
    chip: "READER'S TYPIKA + DEACON",
    panel: "READER'S TYPIKA WITH DEACON",
    endpoint: '/api/typika?as=typika-deacon',
    desc: "Reader's Typika with deacon-led litanies" },
  { key: 'typikaCrg',
    name: 'Typika + Communion of Reserved Gifts',
    chip: 'TYPIKA + COMMUNION OF RESERVED GIFTS',
    panel: "READER'S TYPIKA WITH COMMUNION OF THE RESERVED GIFTS",
    endpoint: '/api/typika?as=typika-crg',
    desc: 'Typika followed by the rite of Communion from the Reserved Gifts' },
];

const LITURGY_TYPE_BY_KEY = Object.fromEntries(
  LITURGY_SERVICE_TYPES.map(t => [t.key, t]));

/** key → compact chip label. Derived, so it cannot drift from the registry. */
const LITURGY_VARIANT_LABELS = Object.fromEntries(
  LITURGY_SERVICE_TYPES.map(t => [t.key, t.chip]));

/** Sets the panel title everywhere it appears. The title is the part before
 *  the em-dash; phones carry the remainder ("Liturgy of St. John
 *  Chrysostom") into the details drawer as LITURGY, and the print footer
 *  names the service.
 *  Pass `print` when the print header should read differently. */
function setPanelTitle(label, print = label) {
  const [short, ...rest] = label.split(' \u2014 ');
  const tail = rest.join(' \u2014 ').trim();
  // The title is the part before the em-dash ("DIVINE LITURGY"). The rest
  // ("Liturgy of St. John Chrysostom") is not shown in the head: the user
  // judged it noise (2026-11-29); phones keep it in the details drawer.
  document.getElementById('p-svc').textContent = short.trim();
  document.getElementById('p-svc-short').textContent = short.trim();
  document.getElementById('pf-svc').textContent = short.trim();
  document.getElementById('print-header-svc').textContent = print;
  const row = document.getElementById('pd-liturgy-row');
  document.getElementById('pd-liturgy-val').textContent = tail ? toTitleCase(tail) : '';
  row.hidden = !tail;
}

/** "READER'S TYPIKA + DEACON" → "Reader's Typika + Deacon" (drawer rows are
 *  sentence-case; the meta row and desktop stay upper-case Cinzel). */
function toTitleCase(str) {
  return str.toLowerCase().replace(/(^|[\s(\-])([a-z])/g, (m, pre, ch) => pre + ch.toUpperCase())
            .replace(/\bOf\b/g, 'of').replace(/\bThe\b/g, 'the').replace(/\bAnd\b/g, 'and');
}

/** Renders the metadata row under the panel title: `TYPE: <variant>` for
 *  the Liturgy's service types, which opens the liturgy-variant screenfill.
 *  The parish / version is NOT here: it scopes the whole app, so it lives in
 *  the header switcher (features/parish-switcher.md). `translationId` is kept
 *  in the signature for the callers that pass it. */
function updateMetaRow(translationId, svcType, date) {
  const row     = document.getElementById('p-meta-row');
  const typeBtn = document.getElementById('p-meta-type-btn');
  const typeNm  = document.getElementById('p-meta-type-name');
  if (!row) return;

  // Type half — visible when active service is one of the Liturgy variants.
  const hasType = svcType in LITURGY_VARIANT_LABELS;
  const pdType = document.getElementById('pd-type-btn');
  if (hasType) {
    typeNm.textContent = toTitleCase(LITURGY_VARIANT_LABELS[svcType]);
    document.getElementById('pd-type-val').textContent = toTitleCase(LITURGY_VARIANT_LABELS[svcType]);
    typeBtn.dataset.date = date;
    typeBtn.dataset.svc  = svcType;   // read back by the picker to mark .active
    typeBtn.hidden = false;
    pdType.hidden = false;
  } else {
    typeBtn.hidden = true;
    pdType.hidden = true;
  }

  row.hidden = !hasType;
}

/** The API path for one service. Shared by fetchService() and the booklet
 *  link, so the service-type → endpoint map has exactly one home. */
function serviceUrl(date, svcType) {
  // The Liturgy's service types carry their own endpoints in the registry.
  const endpoint = LITURGY_TYPE_BY_KEY[svcType]?.endpoint
                 ?? (ORDER_SERVICE_NAMES.has(svcType) ? `/api/order/${svcType}` : null)
                 ?? (  svcType === 'presanctified'     ? '/api/presanctified'
                 : svcType === 'passionGospels'    ? '/api/passion-gospels'
                 : svcType === 'bridegroomMatins'  ? '/api/bridegroom-matins'
                 : svcType === 'lamentations'      ? '/api/lamentations'
                 : svcType === 'royalHours'       ? '/api/royal-hours'
                 : svcType === 'vesperalLiturgy'  ? '/api/vesperal-liturgy'
                 : svcType === 'paschalHours'      ? '/api/paschal-hours'
                 : svcType === 'paschaCollection'  ? '/api/pascha-collection'
                 : svcType === 'kneelingVespers'   ? '/api/kneeling-vespers'
                 : svcType === 'akathistThanksgiving' ? '/api/akathist-thanksgiving'
                 : svcType === 'vigil'             ? '/api/vigil'
                 : svcType === 'matins'            ? '/api/matins'
                 : svcType === 'burialVespers'     ? '/api/service'
                 : '/api/service');
  const joiner = endpoint.includes('?') ? '&' : '?';
  return `${endpoint}${joiner}date=${date}${pronounParam()}${translationParam()}${styleParam()}`;
}

async function fetchService(date, svcType) {
  const url = serviceUrl(date, svcType);
  const res = await fetch(url);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`${url.split('?')[0]} failed: ${res.status}`);
  }
  return res.json();
}

async function fetchSearch(query) {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&today=${todayStr()}${translationParam()}${styleParam()}`);
  if (!res.ok) throw new Error(`/api/search failed: ${res.status}`);
  return res.json();
}

// ─── Service list rendering ───────────────────────────────────────────────────

function getServiceRows(day) {
  // "Great Vespers with Litya" when this evening's Vespers carries one — the
  // same name /api/service gives the panel title, so the row and the page
  // agree. Kept inside: test/contracts/weekday-vigil-service-row.test.js
  // slices this function out of the file and evaluates it alone.
  const greatVespersName = (d) => d.vespersLitya ? 'Great Vespers with Litya' : 'Great Vespers';
  const dow = day.dayOfWeek;
  const rows = [];

  // Pascha Sunday: single combined service
  if (day.services.paschaCollection) {
    rows.push({ key: 'paschaCollection', name: 'Holy Pascha Collection', available: true });
    if (day.services.greatVespers) {
      rows.push({ key: 'greatVespers', name: 'Agape Vespers', available: true });
    }
    return rows;
  }

  // Morning services (day-of-week determines defaults)
  if (dow === 'saturday') {
    if (day.services.vesperalLiturgy) {
      rows.push({ key: 'vesperalLiturgy', name: 'Vesperal Liturgy of St. Basil', available: true });
    }
    if (day.services.royalHours) {
      rows.push({ key: 'royalHours', name: 'Royal Hours', available: true });
    }
    if (day.services.paschalHours) {
      rows.push({ key: 'paschalHours', name: 'Paschal Hours', available: true });
    }
    if (!day.services.vesperalLiturgy) {
      const vigilName = day.services.allNightVigil ? 'All-Night Vigil' : greatVespersName(day);
      rows.push({ key: day.services.allNightVigil ? 'vigil' : 'greatVespers', name: vigilName, available: day.services.greatVespers || day.services.allNightVigil });
      if (day.services.dailyVespers) rows.push({ key: 'dailyVespers', name: 'Daily Vespers', available: true });
      rows.push({ key: 'matins',  name: 'Matins',        available: day.services.matins });
      rows.push({ key: 'liturgy', name: 'Divine Liturgy', available: day.services.liturgy });
    }
  } else if (dow === 'sunday') {
    if (day.services.greatVespers || day.services.allNightVigil) {
      rows.push({ key: day.services.allNightVigil ? 'vigil' : 'greatVespers', name: day.services.allNightVigil ? 'All-Night Vigil' : greatVespersName(day), available: true });
    }
    rows.push({ key: 'matins',       name: 'Matins',        available: day.services.matins });
    rows.push({ key: 'liturgy',      name: 'Divine Liturgy', available: day.services.liturgy });
  } else {
    // Weekday morning services
    if (day.services.royalHours) {
      rows.push({ key: 'royalHours', name: 'Royal Hours', available: true });
    }
    if (day.services.paschalHours) {
      rows.push({ key: 'paschalHours', name: 'Paschal Hours', available: true });
    }
    if (day.services.matins) {
      rows.push({ key: 'matins', name: 'Matins', available: true });
    }
    if (day.services.presanctified) {
      rows.push({ key: 'presanctified', name: 'Presanctified Liturgy', available: true });
    }
    if (day.services.liturgy) {
      rows.push({ key: 'liturgy', name: 'Divine Liturgy', available: true });
    }
  }

  // Evening services — shown regardless of day-of-week
  if (day.services.burialVespers) {
    rows.push({ key: 'burialVespers', name: 'Burial Vespers', available: true });
  }
  if (day.services.vesperalLiturgy && dow !== 'saturday') {
    rows.push({ key: 'vesperalLiturgy', name: 'Vesperal Liturgy of St. Basil', available: true });
  }
  if (day.services.bridegroomMatins) {
    rows.push({ key: 'bridegroomMatins', name: 'Bridegroom Matins', available: true });
  }
  if (day.services.lamentations) {
    rows.push({ key: 'lamentations', name: 'The Lamentations', available: true });
  }
  if (day.services.passionGospels) {
    rows.push({ key: 'passionGospels', name: 'Twelve Passion Gospels', available: true });
  }
  if (day.services.kneelingVespers) {
    rows.push({ key: 'kneelingVespers', name: 'Kneeling Vespers of Pentecost', available: true });
  }
  if (day.services.akathistThanksgiving) {
    rows.push({ key: 'akathistThanksgiving', name: 'Akathist of Thanksgiving', available: true });
  }
  // A jurisdiction's order services (GL-148), named by /api/days.
  for (const o of day.orderServices || []) rows.push({ key: o.key, name: o.name, available: true });
  // A weekday Great Feast eve serves Great Vespers or an All-Night Vigil. The
  // weekday morning branch above emits only Matins/Liturgy, and the Saturday
  // and Sunday branches were the ONLY places that ever consulted
  // `allNightVigil` — so on a weekday vigil the day appeared in the list
  // (shouldShowDay does check it) with no vigil row to open. A direct
  // ?date=…&svc=greatVespers link did not help either: the boot handler looks
  // up `.svc-row[data-svc=…]` and silently no-ops when the row was never
  // rendered, so the service was unreachable from the UI entirely.
  // Found 2026-09-07, the eve of the Nativity of the Theotokos — the vigil the
  // whole day's texts had just been corrected for could not be printed.
  if (dow !== 'saturday' && dow !== 'sunday'
      && (day.services.greatVespers || day.services.allNightVigil)) {
    rows.push({
      key: day.services.allNightVigil ? 'vigil' : 'greatVespers',
      name: day.services.allNightVigil ? 'All-Night Vigil' : greatVespersName(day),
      available: true,
    });
  }
  if (dow !== 'saturday' && day.services.dailyVespers) {
    rows.push({ key: 'dailyVespers', name: 'Daily Vespers', available: true });
  }

  return rows;
}

function shouldShowDay(day) {
  const { dayOfWeek: dow, services } = day;
  if (day.orderServices && day.orderServices.length) return true;   // GL-148
  if (dow === 'saturday' || dow === 'sunday') return true;
  return services.dailyVespers || services.greatVespers || services.allNightVigil || services.burialVespers || services.bridegroomMatins || services.royalHours || services.lamentations || services.vesperalLiturgy || services.passionGospels || services.presanctified || services.paschalHours || services.liturgy || services.kneelingVespers || services.akathistThanksgiving;
}

function renderServiceList(daysList) {
  const today  = todayStr();
  const listEl = document.getElementById('service-list');
  listEl.innerHTML = '';

  for (const day of daysList) {
    if (!shouldShowDay(day)) continue;

    const isToday  = day.date === today;
    const feastLabel = day.liturgicalLabel || day.feast || '';

    // Day name, date, and "today" as a word; the commemoration takes its own
    // line (no leading middle dot), as in a printed church calendar.
    const headingHtml = `
      <div class="date-heading">
        <span class="dow">${day.displayDay}</span>
        <span class="date-d">${day.displayDate}</span>
        ${isToday ? '<span class="today-tag">today</span>' : ''}
        ${feastLabel ? `<span class="feast">${feastLabel}</span>` : ''}
      </div>`;

    const rowsHtml = getServiceRows(day).map(row => {
      if (row.available) {
        return `<button class="svc-row" data-date="${day.date}" data-svc="${row.key}">
          <span class="name">${row.name}</span>
          <span class="arrow">VIEW \u2192</span>
        </button>`;
      }
      return `<button class="svc-row dimmed" disabled>
        <span class="name">${row.name}</span>
        <span class="soon">COMING SOON</span>
      </button>`;
    }).join('');

    const block = document.createElement('div');
    block.className = 'date-block';
    block.id = `date-${day.date}`;
    block.dataset.date = day.date;
    block.innerHTML = headingHtml + `<div class="svc-rows">${rowsHtml}</div>`;
    listEl.appendChild(block);
  }

  listEl.querySelectorAll('.svc-row:not(.dimmed)').forEach(btn => {
    btn.addEventListener('click', () => openPanel(btn, btn.dataset.date, btn.dataset.svc));
  });
  initScrollTracker();
}

// ─── URL / History helpers ────────────────────────────────────────────────────

function getUrlParams() {
  const p = new URLSearchParams(location.search);
  return {
    date: p.get('date') || null, svc: p.get('svc') || null,
    names: p.get('names') || '', gender: p.get('gender') || 'm',
    canon: p.get('canon') || 'full', psalm90: p.get('psalm90') !== '0',
  };
}

/** The parish a shared URL should carry: the active translation when it is a
 *  listed parish, else ''. While /api/translations is still loading, an id
 *  that arrived in this page's own URL is trusted (it gets re-checked by
 *  syncUrlParish once the list is in). */
function urlParish() {
  if (!activeTranslation) return '';
  const label = versionLabel(activeTranslation);
  if (label) return label.isParish ? activeTranslation : '';
  return activeTranslation === LINKED_PARISH ? activeTranslation : '';
}

/** `&parish=<id>` for a service or date URL while a parish is active, so a
 *  link copied from the address bar opens in the sharer's parish. A bare
 *  address never carries it: `/?parish=` alone is a /p/ link, which saves. */
function parishSuffix() {
  const p = urlParish();
  return p ? `&parish=${encodeURIComponent(p)}` : '';
}

/** Brings the address's `parish=` in line with the active parish after a pick
 *  or once the translation list loads, without adding a history entry. */
function syncUrlParish() {
  const q = new URLSearchParams(location.search);
  if (!q.has('date') && !q.has('svc')) return;
  const want = urlParish();
  if ((q.get('parish') || '') === want) return;
  q.delete('parish');
  if (want) q.set('parish', want);
  history.replaceState(history.state, '', `?${q}`);
}

function setUrlState(date, svcType, replace = false) {
  const url   = svcType ? `?date=${date}&svc=${svcType}${parishSuffix()}`
              : (date ? `?date=${date}${parishSuffix()}` : location.pathname);
  const state = { date, svcType: svcType || null };
  if (replace) history.replaceState(state, '', url);
  else         history.pushState(state, '', url);
}

// ─── Share ────────────────────────────────────────────────────────────────────
//
// The reader's Share button shares the address bar's URL, which carries the
// date, the service and (while one is active) the parish. The device's share
// sheet where it has one; otherwise the link is copied and "Link copied"
// shows under the button.

/** "DIVINE LITURGY" → "Divine Liturgy", for the share sheet's title. */
function titleCase(s) {
  return String(s || '').toLowerCase()
    .replace(/(^|[\s\-(])([a-z])/g, (m, pre, c) => pre + c.toUpperCase())
    .replace(/ (Of|The|And|In|At) /g, w => w.toLowerCase());
}

function shareUrl() {
  syncUrlParish();
  return location.href;
}

let shareStatusTimer = null;
function showShareStatus(text) {
  const el = document.getElementById('share-status');
  el.textContent = text;
  clearTimeout(shareStatusTimer);
  shareStatusTimer = setTimeout(() => { el.textContent = ''; }, 2500);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    // No async clipboard (http, or permission refused): the old way.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  }
}

async function shareService() {
  const url = shareUrl();
  const svc = titleCase(document.getElementById('p-svc-short').textContent.trim());
  const parish = urlParish() ? versionLabel(activeTranslation)?.name : '';
  const title = [svc, activeDate ? formatLong(activeDate) : '', parish].filter(Boolean).join(' · ');
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;   // the visitor closed the sheet
      // Any other refusal falls through to copying.
    }
  }
  showShareStatus(await copyText(url) ? 'Link copied' : 'Copy the address to share');
}

// ─── Panel ────────────────────────────────────────────────────────────────────

async function _showPanel(rowEl, date, svcType) {
  setDateIconDay(date);
  if (activeRow) activeRow.classList.remove('active');
  activeRow     = rowEl;
  activeDate    = date;
  activeSvcType = svcType;
  if (rowEl) rowEl.classList.add('active');
  // Liturgy service types take their panel heading from the registry.
  const svcLabel = LITURGY_TYPE_BY_KEY[svcType]?.panel
                 ?? ORDER_SERVICE_NAMES.get(svcType)?.toUpperCase()
                 ?? (  svcType === 'dailyVespers'     ? 'DAILY VESPERS'
                 : svcType === 'burialVespers'   ? 'BURIAL VESPERS'
                 : svcType === 'bridegroomMatins' ? 'BRIDEGROOM MATINS'
                 : svcType === 'lamentations'    ? 'THE LAMENTATIONS'
                 : svcType === 'royalHours'      ? 'ROYAL HOURS'
                 : svcType === 'vesperalLiturgy' ? 'VESPERAL LITURGY OF ST. BASIL'
                 : svcType === 'passionGospels'  ? 'TWELVE PASSION GOSPELS'
                 : svcType === 'presanctified'    ? 'PRESANCTIFIED LITURGY'
                 : svcType === 'paschalHours'     ? 'PASCHAL HOURS'
                 : svcType === 'paschaCollection' ? 'HOLY PASCHA COLLECTION'
                 : svcType === 'kneelingVespers'  ? 'KNEELING VESPERS OF PENTECOST'
                 : svcType === 'akathistThanksgiving' ? 'AKATHIST OF THANKSGIVING'
                 : svcType === 'matins'          ? 'MATINS'
                 : 'GREAT VESPERS');
  setPanelTitle(svcLabel);

  // Collapse detail section on each new panel open
  document.getElementById('p-detail-body').classList.remove('open');
  document.getElementById('p-detail-toggle').classList.remove('open');

  document.getElementById('p-body').innerHTML = '<div class="panel-loading">Loading\u2026</div>';
  document.getElementById('panel').classList.add('open');
  document.body.classList.add('panel-open');
  await loadPanelContent(date, svcType);
}

async function openPanel(rowEl, date, svcType) {
  setUrlState(date, svcType);
  await _showPanel(rowEl, date, svcType);
}

async function loadPanelContent(date, svcType) {
  // The Panikhida has no date; re-render it from its own remembered options
  // (pronoun / translation changes land here like every other service).
  if (svcType === 'panikhida') return showPanikhidaPanel(pkLast, false, /*skipHistory=*/true);
  if (svcType === 'baptism')   return showBaptismPanel(bpLast, false, /*skipHistory=*/true);
  try {
    // Choir mode: fetch all services for the date
    if (activeMode === 'choir') {
      return await loadChoirContent(date);
    }

    const data = await fetchService(date, svcType);
    if (!data) {
      document.getElementById('p-body').innerHTML =
        '<div class="panel-loading">Service not available for this date.</div>';
      const fallbackDate = formatLong(date);
      document.getElementById('p-date').textContent = fallbackDate;
      document.getElementById('print-header-date').textContent = fallbackDate;
      return;
    }

    // Update panel service label from API response (shows variant name for liturgy)
    if (data.serviceName) setPanelTitle(data.serviceName.toUpperCase());

    const toneStr  = data.tone ? ` \u00B7 Tone ${data.tone}` : '';
    const labelStr = data.liturgicalLabel ? ` \u00B7 ${data.liturgicalLabel}` : '';
    // The Vigil is an evening service too: it carries a vespersDate and takes
    // the "(eve)" suffix like Great Vespers.
    const isVespers = svcType === 'greatVespers' || svcType === 'dailyVespers' || svcType === 'vigil';
    const eveSuffix = isVespers && data.vespersDate && data.vespersDate !== date ? ' (eve)' : '';
    const dateStr = `${formatLong(date)}${eveSuffix}${toneStr}${labelStr}`;
    document.getElementById('p-date').textContent = dateStr;
    document.getElementById('print-header-date').textContent = dateStr;

    // Meta row: SERVICE TEXT: <overlay> \u2022 TYPE: <variant>. Either half can be
    // hidden independently. Overlay name is resolved lazily from /api/translations.
    updateMetaRow(data.translation, svcType, date);

    // Populate saints list; auto-expand detail section when there are commemorations
    const comms    = data.commemorations || [];
    const saintsEl = document.getElementById('p-saints');
    if (comms.length > 0) {
      saintsEl.innerHTML = comms.map(c =>
        `<div class="p-saint${c.isPrincipal ? ' major' : ''}">${c.title}</div>`
      ).join('');
      saintsEl.style.display = '';
    } else {
      saintsEl.innerHTML = '';
      saintsEl.style.display = 'none';
    }
    updateDetailLabel();

    // Education modules — liturgy and vespers in laity mode
    let eduModules = null;
    if (activeEducation === 'on' && activeMode === 'laity') {
      if (svcType === 'liturgy') {
        eduModules = await getEducationModules();
      } else if (svcType === 'greatVespers' || svcType === 'dailyVespers') {
        eduModules = await getEducationModulesVespers();
      }
    }
    // A licensed text's notice prints after the service (GL-067).
    const html   = window.renderBlocks(data.blocks, { educationModules: eduModules, attribution: data.attribution });
    const bodyEl = document.getElementById('p-body');
    bodyEl.innerHTML = html;
    resetPanelScroll();
  } catch (err) {
    console.error('Panel load error:', err);
    document.getElementById('p-body').innerHTML =
      `<div class="panel-loading">Error loading service: ${err.message}</div>`;
  }
}

async function loadChoirContent(date) {
  try {
    choirData = await fetchChoirPrep(date);
    if (!choirData || !choirData.services || choirData.services.length === 0) {
      document.getElementById('p-body').innerHTML =
        '<div class="panel-loading">No services available for this date.</div>';
      return;
    }

    // Panel header
    setPanelTitle('CHOIR PREP', 'CHOIR REHEARSAL SHEET');

    const toneStr  = choirData.tone ? ` \u00B7 Tone ${choirData.tone}` : '';
    const labelStr = choirData.liturgicalLabel ? ` \u00B7 ${choirData.liturgicalLabel}` : '';
    const dateStr = `${formatLong(date)}${toneStr}${labelStr}`;
    document.getElementById('p-date').textContent = dateStr;
    document.getElementById('print-header-date').textContent = dateStr;

    // Commemorations — choir-prep returns strings, not objects
    const comms = choirData.commemorations || [];
    const saintsEl = document.getElementById('p-saints');
    if (comms.length > 0) {
      saintsEl.innerHTML = comms.map((c, i) => {
        const title = typeof c === 'string' ? c : (c.title || '');
        const major = (typeof c === 'object' && c.isPrincipal) || i === 0;
        return `<div class="p-saint${major ? ' major' : ''}">${title}</div>`;
      }).join('');
      saintsEl.style.display = '';
    } else {
      saintsEl.innerHTML = '';
      saintsEl.style.display = 'none';
    }
    updateDetailLabel();

    // Initialize all services as enabled
    choirEnabled = {};
    for (const svc of choirData.services) {
      choirEnabled[svc.type] = true;
    }

    renderChoirToggleChips(choirData.services);
    renderChoirPanel();
  } catch (err) {
    console.error('Choir prep load error:', err);
    document.getElementById('p-body').innerHTML =
      `<div class="panel-loading">Error loading choir prep: ${err.message}</div>`;
  }
}

function closePanel(skipHistory = false) {
  setRunningHead(false);
  document.getElementById('panel').classList.remove('open');
  document.body.classList.remove('panel-open');
  if (!skipHistory) setUrlState(activeDate, null);
  if (activeRow) { activeRow.classList.remove('active'); activeRow = null; }
  activeDate    = null;
  activeSvcType = null;
}

// ─── Panel scroll reset ───────────────────────────────────────────────────────
// Desktop scrolls #p-body (head pinned above it); phones scroll .panel-scroll
// (head flows away with the text). Zero both so a newly opened service always
// starts at the top whichever one is live.

function resetPanelScroll() {
  setRunningHead(false);
  document.getElementById('p-body').scrollTop = 0;
  const wrap = document.querySelector('.panel-scroll');
  if (wrap) wrap.scrollTop = 0;
}

// ─── Running head ─────────────────────────────────────────────────────────────
// Above phone width the reader's head is pinned and takes ~124px. Once the text
// scrolls past it, it folds to one 48px running head (.panel.head-run): the
// service, the day, and the section in view, with Share and × in place. It
// opens again only at the very top, never on a small scroll up, so it doesn't
// pop in and out during a service. Phones don't use it: their head scrolls
// away with the text (the user turned down a fixed reading bar there).

const RUN_DESK = '(min-width: 641px)';

/** Fold or unfold the head. Folding is one frame, and the text's scroll
 *  position takes up the head's lost height, so the words stay put on screen. */
function setRunningHead(on) {
  const panel = document.getElementById('panel');
  if (!panel || panel.classList.contains('head-run') === on) return;
  const body = document.getElementById('p-body');
  const head = panel.querySelector('.panel-head');
  const before = head.offsetHeight;
  panel.classList.toggle('head-run', on);
  if (on) {
    syncRunningHead();
    body.scrollTop -= before - head.offsetHeight;
  }
}

/** Fill the running head: title, short day, and the last section whose
 *  heading has scrolled up past the top of the text. */
function syncRunningHead() {
  const put = (id, text) => { const el = document.getElementById(id); if (el.textContent !== text) el.textContent = text; };
  put('run-svc', document.getElementById('p-svc').textContent.trim());
  put('run-date', activeDate
    ? new Date(activeDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : '');
  const body = document.getElementById('p-body');
  const line = body.getBoundingClientRect().top + 8;
  let sec = '';
  for (const h of body.querySelectorAll('.svc-head')) {
    if (h.getBoundingClientRect().top > line) break;
    // The heading's own words only: its dev-mode .src-tag is hidden on the
    // page but still part of textContent ("TROPARIAoctoechos").
    const copy = h.cloneNode(true);
    copy.querySelectorAll('.src-tag').forEach(t => t.remove());
    sec = copy.textContent.trim();
  }
  put('run-sec', sec);
}

// ─── Print's place ────────────────────────────────────────────────────────────
// One Print button, one handler, one accessible name, in one of two places.
// Above phone width the head is pinned and the week list stays beside the
// reader, so Print takes the head's far-right corner after Share and the
// footer band is dropped (2026-11-30). On a phone the head scrolls away, so
// Print stays in the footer, in the thumb zone (booklet-print INV-6/INV-7).

function placePrintButton() {
  const btn  = document.getElementById('btn-print');
  const row  = document.getElementById('panel-actions');
  const foot = document.querySelector('.panel-foot');
  if (!btn || !row || !foot) return;
  const desk = window.matchMedia(RUN_DESK);
  const place = () => {
    const home = desk.matches ? row : foot;
    if (btn.parentElement !== home) home.appendChild(btn);
  };
  place();
  if (desk.addEventListener) desk.addEventListener('change', place);
}

function initRunningHead() {
  const panel = document.getElementById('panel');
  const body  = document.getElementById('p-body');
  const head  = panel && panel.querySelector('.panel-head');
  if (!panel || !body || !head) return;
  const desk = window.matchMedia(RUN_DESK);
  let queued = false;
  const update = () => {
    queued = false;
    if (!desk.matches || !panel.classList.contains('open')) { setRunningHead(false); return; }
    const folded = panel.classList.contains('head-run');
    if (!folded && body.scrollTop > head.offsetHeight) setRunningHead(true);
    else if (folded && body.scrollTop <= 2) setRunningHead(false);
    else if (folded) syncRunningHead();
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  body.addEventListener('scroll', queue, { passive: true });
  if (desk.addEventListener) desk.addEventListener('change', queue);
}

// ─── Panel detail toggle ──────────────────────────────────────────────────────

function togglePanelDetail() {
  const body   = document.getElementById('p-detail-body');
  const toggle = document.getElementById('p-detail-toggle');
  const open   = body.classList.contains('open');
  body.classList.toggle('open', !open);
  toggle.classList.toggle('open', !open);
}

function updateDetailLabel() {
  const saints = document.querySelectorAll('#p-saints .p-saint');
  const count  = saints.length;
  const parts  = [];
  if (count) parts.push(`${count} commemoration${count > 1 ? 's' : ''}`);
  if (activeMode === 'choir' && choirData && choirData.services) {
    const svcCount = choirData.services.length;
    parts.push(`${svcCount} service${svcCount > 1 ? 's' : ''}`);
  }
  document.getElementById('p-detail-label').textContent = parts.length ? parts.join(', ') : 'Details';

  // Phone tap line reads "Settings • 10 Commemorations" — the same words on
  // every service so the drawer is always in the same place under the same name.
  const mobile = ['Settings'];
  if (count) mobile.push(`${count} Commemoration${count > 1 ? 's' : ''}`);
  if (activeMode === 'choir' && choirData && choirData.services) {
    const n = choirData.services.length;
    mobile.push(`${n} Service${n > 1 ? 's' : ''}`);
  }
  document.getElementById('p-detail-label-m').textContent = mobile.join(' \u2022 ');
  document.getElementById('pd-comms-head').hidden = !count;
}

// ─── Dev-mode toggle ─────────────────────────────────────────────────────────

function initDevMode() {
  const cb = document.getElementById('devmode-toggle');
  if (!cb) return;
  cb.addEventListener('change', () => {
    document.body.classList.toggle('dev-mode', cb.checked);
  });
}

// ─── Scroll tracker ───────────────────────────────────────────────────────────

let visibleDates = new Set();

function initScrollTracker() {
  const blocks = document.querySelectorAll('.date-block');
  if (!blocks.length) return;
  visibleDates.clear();

  // The week bar is sticky and covers the top of the list, so a day scrolled
  // under it is not in view. Count from below it, with the same clearance a
  // jump leaves (listClearance), or the label named the day before the one
  // that opens the list.
  const center = document.getElementById('center');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const date = entry.target.dataset.date;
      if (entry.isIntersecting) visibleDates.add(date);
      else                      visibleDates.delete(date);
    }
    updateWeekLabel();
  }, { root: center, rootMargin: `-${listClearance()}px 0px 0px 0px`, threshold: 0 });

  blocks.forEach(b => observer.observe(b));

  const firstDate = blocks[0]?.dataset.date;
  if (firstDate) {
    const end = toIso(addDays(new Date(firstDate.replace(/-/g, '/')), 6));
    document.getElementById('week-label').textContent = formatWeekRange(firstDate, end);
  }
}

function updateWeekLabel() {
  if (!visibleDates.size) return;
  const sorted = [...visibleDates].sort();
  document.getElementById('week-label').textContent =
    formatWeekRange(sorted[0], sorted[sorted.length - 1]);
}

// ─── Calendar view ────────────────────────────────────────────────────────────

function sundayOf(date) {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}

async function fetchCalWeek(sunday) {
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(sunday);
    d.setDate(d.getDate() + i);
    dates.push(toIso(d));
  }
  // Only fetch dates not already cached
  const missing = dates.filter(ds => !(ds in calDayCache));
  if (missing.length) {
    try {
      const data = await fetchDays(missing[0], missing[missing.length - 1]);
      // Index by date
      const byDate = {};
      for (const d of data) byDate[d.date] = d;
      for (const ds of missing) calDayCache[ds] = byDate[ds] || null;
    } catch (err) {
      console.error('fetchCalWeek error:', err);
      for (const ds of missing) calDayCache[ds] = null;
    }
  }
}

function openCal() {
  closeSearch(/*silent=*/true);
  document.getElementById('view-main').classList.add('hidden');
  document.getElementById('date-btn').classList.add('active');
  document.getElementById('view-cal').classList.add('visible');
  if (!weekStart) weekStart = sundayOf(new Date());
  fetchCalWeek(weekStart).then(() => renderWeek(weekStart));
  setTimeout(() => {
    document.getElementById('cal-week-wrap').classList.add('in');
    document.getElementById('cal-saint-strip').classList.add('in');
  }, 100);
}

function closeCal() {
  document.getElementById('view-cal').classList.remove('visible');
  document.getElementById('view-main').classList.remove('hidden');
  document.getElementById('date-btn').classList.remove('active');
  setTimeout(() => {
    document.getElementById('cal-week-wrap').classList.remove('in');
    document.getElementById('cal-saint-strip').classList.remove('in');
  }, 400);
}

function calShift(dir) {
  const next = new Date(weekStart);
  next.setDate(next.getDate() + dir * 7);
  weekStart = next;

  const strip = document.getElementById('cal-week-strip');
  const feast = document.getElementById('cal-saint-strip');
  strip.classList.add('shifting');
  feast.classList.remove('in');

  fetchCalWeek(next).then(() => {
    setTimeout(() => {
      renderWeek(next);
      strip.classList.remove('shifting');
      requestAnimationFrame(() => requestAnimationFrame(() => feast.classList.add('in')));
    }, 180);
  });
}

/**
 * The service key a DAY BOX opens, or null when the day has none: what is
 * served on that date. Pascha's is the Pascha service; otherwise the evening's
 * Vespers or Vigil, else the last service the day lists (Great Thursday's
 * Passion Gospels, Great Saturday's Vesperal Liturgy). It reads the week list's
 * own rows, so the calendar can't offer a row that isn't there or call a day
 * empty that has one. Until 2026-12-19 it asked for Great or Daily Vespers
 * only, and every All-Night Vigil read "NO SERVICE".
 * The list below the boxes names feasts, so its rows open `day.feastService`.
 * Test: test/contracts/calendar-day-service.test.js
 */
function calendarService(day) {
  if (!day) return null;
  const keys = getServiceRows(day).filter(r => r.available).map(r => r.key);
  if (keys.includes('paschaCollection')) return 'paschaCollection';
  return keys.find(k => k === 'vigil' || k === 'greatVespers' || k === 'dailyVespers')
    || keys[keys.length - 1] || null;
}

function renderWeek(sunday) {
  const today    = todayStr();
  const monthSet = new Set();

  let stripHtml  = '';
  const weekFeasts = [];

  for (let i = 0; i < 7; i++) {
    const d    = new Date(sunday);
    d.setDate(d.getDate() + i);
    const ds   = toIso(d);
    const mo   = d.getMonth();
    const day  = d.getDate();
    monthSet.add(MONTH_NAMES[mo]);

    const dayObj  = calDayCache[ds] || null;
    const isToday = ds === today;
    const hasSvc  = !!calendarService(dayObj);

    let cls = 'cal-week-day';
    if (hasSvc)  cls += ' has-svc';
    if (isToday) cls += ' today';

    stripHtml += `<div class="${cls}" data-date="${ds}" data-has="${hasSvc ? '1' : ''}">
      <span class="cwd-dow">${DOW_ABBR[d.getDay()]}</span>
      <span class="cwd-num">${day}</span>
      <span class="cwd-month">${MONTH_ABBR[mo].toUpperCase()}</span>
      <span class="cwd-dot"></span>
    </div>`;

    if (dayObj) weekFeasts.push({ day, mo, dayObj });
  }

  document.getElementById('cal-week-strip').innerHTML = stripHtml;

  // Week label
  const monthNames = [...monthSet];
  const label = monthNames.length > 1
    ? `${MONTH_ABBR[new Date(sunday).getMonth()].toUpperCase()} / ${MONTH_ABBR[new Date(sunday.getTime() + 6*86400000).getMonth()].toUpperCase()} ${sunday.getFullYear()}`
    : `${monthNames[0]} ${sunday.getFullYear()}`;
  document.getElementById('cal-week-label').textContent = label;

  // Wire up day clicks
  document.querySelectorAll('.cal-week-day.has-svc').forEach(cell => {
    cell.addEventListener('click', () => {
      const date = cell.dataset.date;
      const svc  = calendarService(calDayCache[date]);
      closeCal();
      setTimeout(() => pickResult(date, svc), 280);
    });
  });

  // Feast list
  const rows = document.getElementById('css-rows');
  if (!weekFeasts.length) {
    rows.innerHTML = `<div style="font-family:'EB Garamond',serif;font-size:16px;font-style:italic;color:var(--muted);padding:16px 0;">No feasts or services this week.</div>`;
    return;
  }

  rows.innerHTML = weekFeasts.map(({ day, mo, dayObj }) => {
    const label = dayObj.liturgicalLabel || dayObj.feast || dayObj.displayDay;
    const abbr  = `${MONTH_ABBR[mo]} ${day}`;
    const svc   = dayObj.feastService;   // the feast named here, often the evening before
    const cls   = svc ? 'css-row' : 'css-row unavail';
    return `<button class="${cls}" data-date="${svc?.dateStr || ''}" data-svc="${svc?.svcType || ''}">
      <span class="css-date">${abbr}</span>
      <span class="css-name">${label}</span>
      <span class="css-tag">${svc ? 'VIEW \u2192' : 'NO SERVICE'}</span>
    </button>`;
  }).join('');

  rows.querySelectorAll('.css-row:not(.unavail)').forEach(row => {
    row.addEventListener('click', () => {
      const date = row.dataset.date;
      const svc  = row.dataset.svc;
      closeCal();
      setTimeout(() => pickResult(date, svc), 280);
    });
  });
}

/** The Date button's calendar page shows the day in view (option D). */
function setDateIconDay(dateStr) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(dateStr || '');
  const el = document.getElementById('date-btn-day');
  if (!m || !el) return;
  const day = String(Number(m[2]));
  el.textContent = day;
  const label = `Go to a date (showing ${new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })})`;
  const btn = document.getElementById('date-btn');
  btn.setAttribute('aria-label', label);
  btn.title = label;
}

let jumpSettle = null;   // the ResizeObserver re-aiming the last jump

/** Room above a day's heading after a jump: the sticky week bar plus a gap. */
function listClearance() {
  const bar = document.querySelector('#center .center-bar');
  return (bar ? bar.offsetHeight : 44) + 12;
}

/** Scroll the day list so a day's heading sits just below the sticky bar.
 *  `smooth: false` lands at once (a page opened at a date, where the list
 *  has nothing to show on the way). */
function jumpToDate(dateStr, { smooth = true } = {}) {
  setDateIconDay(dateStr);
  const center = document.getElementById('center');
  const list   = document.getElementById('service-list');
  if (!center || !document.getElementById(`date-${dateStr}`)) return;
  // Land the day's heading just below the sticky bar, whatever height the bar
  // has at this width (it was a fixed 56px, which hid headings on phones).
  // Measured against the scrolling list itself: offsetTop counts from the
  // page and so included the app header, which a magic -56 used to cancel.
  const land = behavior => {
    const el = document.getElementById(`date-${dateStr}`);
    if (!el) return;
    const top = el.getBoundingClientRect().top - center.getBoundingClientRect().top + center.scrollTop;
    center.scrollTo({ top: top - listClearance(), behavior });
  };
  land(smooth ? 'smooth' : 'auto');

  // The list reflows AFTER we aim: opening the reader hides every day's feast
  // line and narrows the column over .28s (closing it does the reverse), and a
  // late web font changes line heights. Aimed once, a shared link to Tuesday
  // left Tuesday ~270px above the top and the sidebar read "December 2 – 6".
  // So for a moment after the jump, re-aim whenever the list changes size, or
  // the week bar does: below ~800px it wraps to a second row as the column
  // narrows, which left the heading 16px under it.
  if (jumpSettle) jumpSettle.disconnect();
  if (!list || typeof ResizeObserver === 'undefined') return;
  let initial = true;   // observe() reports the current sizes once; that is not a change
  const ro = new ResizeObserver(() => { if (initial) { initial = false; return; } land('auto'); });
  ro.observe(list);
  const bar = center.querySelector('.center-bar');
  if (bar) ro.observe(bar);
  jumpSettle = ro;
  setTimeout(() => { ro.disconnect(); if (jumpSettle === ro) jumpSettle = null; }, 1200);
}

// ─── Search ───────────────────────────────────────────────────────────────────

let searchTimer  = null;
let spinnerTimer = null;

function openSearch() {
  closeCal();
  document.getElementById('view-main').classList.add('hidden');
  document.getElementById('view-search').classList.add('visible');
  setTimeout(() => {
    document.getElementById('search-input-wrap').classList.add('in');
    document.getElementById('search-hint').classList.add('in');
    document.getElementById('search-input').focus();
  }, 100);
}

function closeSearch(silent = false) {
  if (!document.getElementById('view-search').classList.contains('visible') && silent) return;
  clearTimeout(searchTimer);
  clearTimeout(spinnerTimer);
  document.getElementById('view-search').classList.remove('visible');
  if (!silent) document.getElementById('view-main').classList.remove('hidden');
  setTimeout(resetSearch, 400);
}

function resetSearch() {
  const input = document.getElementById('search-input');
  input.value = '';
  document.getElementById('search-clear').classList.remove('visible');
  document.getElementById('search-spinner').classList.remove('active');
  document.getElementById('search-results').classList.remove('in');
  document.getElementById('search-results').innerHTML = '';
  // Reset hint: remove .in, show it, then re-add .in on next frame
  const hint = document.getElementById('search-hint');
  hint.classList.remove('in');
  hint.style.display = '';
  document.getElementById('search-input-wrap').classList.remove('in');
}

function onSearchInput() {
  const raw = document.getElementById('search-input').value;
  const q   = raw.trim();

  document.getElementById('search-clear').classList.toggle('visible', raw.length > 0);

  clearTimeout(searchTimer);
  clearTimeout(spinnerTimer);

  if (q.length < 2) {
    document.getElementById('search-spinner').classList.remove('active');
    document.getElementById('search-results').classList.remove('in');
    document.getElementById('search-results').innerHTML = '';

    // Re-show hint with transition
    const hint = document.getElementById('search-hint');
    hint.classList.remove('in');
    hint.style.display = '';
    requestAnimationFrame(() => requestAnimationFrame(() => hint.classList.add('in')));
    return;
  }

  // Hide hint
  const hint = document.getElementById('search-hint');
  hint.classList.remove('in');
  setTimeout(() => { hint.style.display = 'none'; }, 280);

  document.getElementById('search-results').classList.remove('in');
  document.getElementById('search-results').innerHTML = '';
  document.getElementById('search-spinner').classList.add('active');

  searchTimer = setTimeout(() => doSearch(q), 380);
}

async function doSearch(q) {
  try {
    const results = await fetchSearch(q);
    clearTimeout(spinnerTimer);
    document.getElementById('search-spinner').classList.remove('active');
    setTimeout(() => renderResults(results, q), 80);
  } catch (err) {
    console.error('Search error:', err);
    document.getElementById('search-spinner').classList.remove('active');
  }
}

function highlightMatch(text, query) {
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(${escaped})`, 'gi'), '<em>$1</em>');
}

/** "March 17" this year, "March 17, 2027" otherwise — matches the saints rows. */
function resultDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  const opts = { month: 'long', day: 'numeric' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-US', opts);
}

function renderResults(data, query) {
  const area = document.getElementById('search-results');
  area.innerHTML = '';
  // /api/search returns { services, saints }; tolerate the old bare array.
  const services = Array.isArray(data) ? [] : (data.services || []);
  const saints   = Array.isArray(data) ? data : (data.saints || []);

  if (!services.length && !saints.length) {
    area.innerHTML = `<div class="results-empty">No services, saints or feasts matching \u201C${query}\u201D.</div>`;
    area.classList.add('in');
    return;
  }

  let i = 0;
  const reveal = (el) => { area.appendChild(el); setTimeout(() => el.classList.add('in'), i++ * 30); };

  // ── Services: one-off and seasonal orders reachable by name ──
  if (services.length) {
    const eyebrow = document.createElement('div');
    eyebrow.className = 'results-eyebrow';
    eyebrow.textContent = 'SERVICES';
    area.appendChild(eyebrow);

    for (const svc of services) {
      const btn = document.createElement('button');
      const isForm = svc.kind === 'form';
      const available = isForm || !!svc.nextDate;
      btn.className = 'result-row result-row--service' + (available ? '' : ' unavailable');
      const tag  = isForm ? 'SET UP \u2192' : svc.nextDate ? 'VIEW \u2192' : 'NOT IN THE NEXT YEAR';
      const when = isForm ? 'Any day' : svc.nextDate ? `Next: ${resultDate(svc.nextDate)}` : '\u2014';
      btn.innerHTML = `
        <span class="result-date">${when}</span>
        <span class="result-name">${highlightMatch(svc.name, query)}<span class="result-desc">${svc.description}</span></span>
        <span class="result-tag">${tag}</span>
      `;
      if (isForm) btn.addEventListener('click', () => { closeSearch(); openFormService(svc.form); });
      else if (svc.nextDate) btn.addEventListener('click', () => pickResult(svc.nextDate, svc.svcType));
      reveal(btn);
    }
  }

  // ── Saints & feasts ──
  if (saints.length) {
    const eyebrow = document.createElement('div');
    eyebrow.className = 'results-eyebrow';
    eyebrow.textContent = `SAINTS & FEASTS MATCHING \u201C${query.toUpperCase()}\u201D`;
    area.appendChild(eyebrow);

    for (const r of saints) {
      const btn = document.createElement('button');
      btn.className = 'result-row' + (r.available ? '' : ' unavailable');
      btn.innerHTML = `
        <span class="result-date">${r.displayDate}</span>
        <span class="result-name">${highlightMatch(r.title, query)}</span>
        <span class="result-tag">${r.available ? 'VIEW \u2192' : 'NO SERVICE'}</span>
      `;
      if (r.available) btn.addEventListener('click', () => pickResult(r.dateStr, r.svcType));
      reveal(btn);
    }
  }

  area.classList.add('in');
}

/** Services that open a form instead of a date (from the service catalog). */
function openFormService(form) {
  if (form === 'panikhida') { setTimeout(openPanikhidaView, 320); return; }
  if (form === 'baptism')   { setTimeout(openBaptismView, 320); return; }
  console.warn('Unknown form service:', form);
}

function fillSearch(query) {
  const input = document.getElementById('search-input');
  input.value = query;
  document.getElementById('search-clear').classList.add('visible');
  onSearchInput();
}

function clearSearch() {
  document.getElementById('search-input').value = '';
  document.getElementById('search-clear').classList.remove('visible');
  document.getElementById('search-input').focus();
  onSearchInput();
}

async function pickResult(dateStr, svcType) {
  closeSearch();
  await new Promise(r => setTimeout(r, 300));

  let btn = document.querySelector(`.svc-row[data-date="${dateStr}"][data-svc="${svcType}"]`);
  if (!btn) {
    const anchor = new Date(dateStr + 'T12:00:00');
    const from = toIso(addDays(anchor, -7));
    const to   = toIso(addDays(anchor, 28));
    try {
      days = await fetchDays(from, to);
      renderServiceList(days);
      for (const day of days) {
        calDayCache[day.date] = day;
      }
      weekStart = sundayOf(anchor);
    } catch (err) {
      console.error('pickResult: failed to load date range:', err);
      return;
    }
    btn = document.querySelector(`.svc-row[data-date="${dateStr}"][data-svc="${svcType}"]`);
  }

  jumpToDate(dateStr);
  if (btn) openPanel(btn, dateStr, svcType);
}

// ─── Init ─────────────────────────────────────────────────────────────────────

async function init() {
  // The calendar icon shows today before the week loads; jumpToDate and
  // _showPanel move it after.
  setDateIconDay(todayStr());

  // Panel
  document.getElementById('btn-close').addEventListener('click', () => closePanel());
  // Print goes straight to the booklet page, at a desk and on a phone alike:
  // it shows the spreads, carries its own settings, and offers Full pages
  // (the old Standard print) as a switch, so a screen whose only job was to
  // ask "booklet or standard?" was a stop on the way to the answer.
  //
  // From 2026-10-11 (4f46836) to 2026-12-03 a PHONE printed the service
  // directly instead, for fear a printer would ignore the two-sided request.
  // /booklet's phone bar now answers that (one-sided is two named passes,
  // "Double-sided on|off" and Landscape are named before the tap), and the
  // split meant a phone printed in reading order while a desk printed the
  // imposed booklet. INV-8c.
  document.getElementById('btn-print').addEventListener('click', () => printBooklet());
  document.getElementById('btn-share').addEventListener('click', shareService);
  placePrintButton();
  initRunningHead();

  // Liturgy variant picker
  document.getElementById('p-meta-type-btn').addEventListener('click', openLiturgyVariantView);
  document.getElementById('pd-type-btn').addEventListener('click', openLiturgyVariantView);
  document.getElementById('lv-back').addEventListener('click', closeLiturgyVariantView);
  renderLiturgyTypeOptions();

  // Parish switcher (header) + its sheet: the one place that chooses texts.
  const translationsReady = loadTranslations();
  initParishSwitcher();

  document.getElementById('p-detail-toggle').addEventListener('click', togglePanelDetail);
  initDevMode();

  // Settings
  document.getElementById('settings-btn').addEventListener('click', openSettings);
  document.getElementById('settings-back').addEventListener('click', closeSettings);
  document.getElementById('settings-done').addEventListener('click', closeSettings);
  initSettingsToggles();
  // Apply persisted mode on load
  if (activeMode === 'choir') document.body.classList.add('mode-choir');

  // Calendar
  document.getElementById('date-btn').addEventListener('click', openCal);
  document.getElementById('cal-back').addEventListener('click', closeCal);
  document.getElementById('cal-close-mobile').addEventListener('click', closeCal);
  document.getElementById('cal-prev').addEventListener('click', () => calShift(-1));
  document.getElementById('cal-next').addEventListener('click', () => calShift(1));

  // Search
  document.getElementById('search-btn').addEventListener('click', openSearch);
  document.getElementById('search-back').addEventListener('click', () => closeSearch());
  document.getElementById('search-close-mobile').addEventListener('click', () => closeSearch());
  document.getElementById('search-input').addEventListener('input', onSearchInput);
  document.getElementById('search-clear').addEventListener('click', clearSearch);
  document.querySelectorAll('.hint-tag').forEach(tag => {
    tag.addEventListener('click', () => fillSearch(tag.dataset.query));
  });

  // Panikhida (memorial service — not date-bound)
  initPanikhidaView();
  initBaptismView();

  // Keyboard
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    // The parish sheet is a dialog over everything: it closes first.
    if (!document.getElementById('parish-sheet').hidden) { closeParishSheet(); return; }
    // Close the reader only when no full-screen view sits over it; otherwise
    // Escape closes that view first, as before.
    const layered = ['view-panikhida', 'view-baptism', 'view-settings', 'view-search', 'view-cal',
      'view-liturgy-variant']
      .some(id => document.getElementById(id)?.classList.contains('visible'));
    if (!layered && document.getElementById('panel').classList.contains('open')) { closePanel(); return; }
    if (document.getElementById('view-panikhida').classList.contains('visible')) closePanikhidaView();
    if (document.getElementById('view-baptism').classList.contains('visible')) closeBaptismView();
    if (document.getElementById('view-settings').classList.contains('visible')) closeSettings();
    if (document.getElementById('view-search').classList.contains('visible'))  closeSearch();
    if (document.getElementById('view-cal').classList.contains('visible'))     closeCal();
    if (document.getElementById('view-liturgy-variant').classList.contains('visible')) closeLiturgyVariantView();
  });

  // A /p/<slug> link's ?parish= was saved at load; drop it from the address
  // so the visitor is left on the plain app URL. A service link keeps it:
  // setUrlState below writes it back while that parish is active.
  if (INITIAL_PARAMS.has('parish') && PARISH_LINK_BARE) {
    const clean = new URLSearchParams(location.search);
    clean.delete('parish');
    const qs = clean.toString();
    history.replaceState(history.state, '', qs ? `?${qs}` : location.pathname);
  }

  // URL params
  const urlParams = getUrlParams();
  const { date: urlDate, svc: urlSvc } = urlParams;
  const today  = new Date();
  const anchor = (urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate))
    ? new Date(urlDate + 'T12:00:00') : today;
  const from = toIso(addDays(anchor, -7));
  const to   = toIso(addDays(anchor, 28));

  weekStart = sundayOf(anchor);

  // A saved calendar applies only without a parish; whether the saved texts
  // are a parish is in the translations list, so wait for it in that case.
  if (activeStyle && activeTranslation) await translationsReady;

  try {
    days = await fetchDays(from, to);
    renderServiceList(days);

    // Pre-populate calendar day cache from loaded days
    for (const day of days) {
      calDayCache[day.date] = day;
    }

    if (urlSvc === 'panikhida') {
      jumpToDate(urlDate || todayStr(), { smooth: false });
      setPanikhidaForm(urlParams);
      await showPanikhidaPanel(urlParams, /*replace=*/true);
    } else if (urlSvc === 'baptism') {
      jumpToDate(urlDate || todayStr(), { smooth: false });
      const bp = baptismOptsFromUrl();
      setBaptismForm(bp);
      await showBaptismPanel(bp, /*replace=*/true);
    } else if (urlDate) {
      jumpToDate(urlDate, { smooth: false });
      if (urlSvc) {
        const btn = document.querySelector(`.svc-row[data-date="${urlDate}"][data-svc="${urlSvc}"]`);
        if (btn) {
          setUrlState(urlDate, urlSvc, true);
          await _showPanel(btn, urlDate, urlSvc);
        }
      } else {
        setUrlState(urlDate, null, true);
      }
    } else {
      jumpToDate(todayStr(), { smooth: false });
    }
  } catch (err) {
    console.error('Failed to load days:', err);
    document.getElementById('service-list').innerHTML =
      `<p style="font-family:'EB Garamond',serif;color:var(--muted);padding:20px">
        Failed to load services: ${err.message}
      </p>`;
  }

  // A first visit with nothing chosen asks once where the visitor worships.
  maybeWelcome();

  window.addEventListener('popstate', async e => {
    const state = e.state || {};
    // An entry pushed before a parish change carries the old parish; the
    // address follows the parish in use (and so does the reload below).
    syncUrlParish();
    if (state.svcType === 'panikhida') {
      await showPanikhidaPanel(state.panikhida || {}, /*replace=*/true, /*skipHistory=*/true);
      return;
    }
    if (state.svcType === 'baptism') {
      await showBaptismPanel(state.baptism || {}, /*replace=*/true, /*skipHistory=*/true);
      return;
    }
    if (state.date && state.svcType) {
      const btn = document.querySelector(`.svc-row[data-date="${state.date}"][data-svc="${state.svcType}"]`);
      if (btn) await _showPanel(btn, state.date, state.svcType);
      else location.reload();
    } else {
      closePanel(true);
      if (state.date) jumpToDate(state.date);
    }
  });
}

// ─── Panikhida (memorial service) ────────────────────────────────────────────
//
// Not date-bound: reached from SEARCH ("memorial", "panikhida", …) rather
// than a date row. The form collects names / gender / canon length / Psalm 90
// and the service renders into the ordinary right panel so PRINT and the
// booklet imposer work unchanged. URL: ?svc=panikhida&names=…&gender=…

const pkState = { gender: 'm', canon: 'full', psalm90: true };
let pkLast = { names: '', ...pkState };

function initPanikhidaView() {
  document.getElementById('pk-back').addEventListener('click', closePanikhidaView);

  const seg = (id, key, attr) => {
    document.querySelectorAll(`#${id} .seg-btn`).forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll(`#${id} .seg-btn`).forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        pkState[key] = attr === 'ps90' ? btn.dataset.ps90 === '1' : btn.dataset[attr];
      });
    });
  };
  seg('pk-gender', 'gender', 'gender');
  seg('pk-canon',  'canon',  'canon');
  seg('pk-ps90',   'psalm90', 'ps90');

  // Gender only matters for exactly one name; grey the group out otherwise.
  const namesEl = document.getElementById('pk-names');
  const syncGender = () => {
    const n = parsePanikhidaNames(namesEl.value).length;
    document.getElementById('pk-gender-group').classList.toggle('disabled', n !== 1);
    document.getElementById('pk-names-hint').textContent =
      n === 0 ? 'Separate several names with commas. Leave blank for the general form.'
    : n === 1 ? 'One name — the service is read in the singular.'
    : `${n} names — the service is read in the plural.`;
  };
  namesEl.addEventListener('input', syncGender);
  syncGender();

  document.getElementById('pk-form').addEventListener('submit', async e => {
    e.preventDefault();
    const opts = { names: namesEl.value, ...pkState };
    closePanikhidaView();
    await showPanikhidaPanel(opts);
  });
}

function parsePanikhidaNames(str) {
  return String(str || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 50);
}

function setPanikhidaForm({ names, gender, canon, psalm90 }) {
  document.getElementById('pk-names').value = names || '';
  pkState.gender  = gender === 'f' ? 'f' : 'm';
  pkState.canon   = canon === 'brief' ? 'brief' : 'full';
  pkState.psalm90 = psalm90 !== false;
  const setSeg = (id, attr, val) => document.querySelectorAll(`#${id} .seg-btn`)
    .forEach(b => b.classList.toggle('active', b.dataset[attr] === val));
  setSeg('pk-gender', 'gender', pkState.gender);
  setSeg('pk-canon',  'canon',  pkState.canon);
  setSeg('pk-ps90',   'ps90',   pkState.psalm90 ? '1' : '0');
  document.getElementById('pk-names').dispatchEvent(new Event('input'));
}

function openPanikhidaView() {
  closeSearch(/*silent=*/true);
  closeCal();
  document.getElementById('view-main').classList.add('hidden');
  document.getElementById('view-panikhida').classList.add('visible');
  document.getElementById('pk-names').focus();
}

function closePanikhidaView() {
  document.getElementById('view-panikhida').classList.remove('visible');
  document.getElementById('view-main').classList.remove('hidden');
}

function panikhidaQuery(opts) {
  const names = parsePanikhidaNames(opts.names);
  const q = new URLSearchParams();
  if (names.length) q.set('names', names.join(','));
  if (names.length === 1 && opts.gender === 'f') q.set('gender', 'f');
  if (opts.canon === 'brief') q.set('canon', 'brief');
  if (opts.psalm90 === false) q.set('psalm90', '0');
  return q;
}

async function showPanikhidaPanel(opts, replace = false, skipHistory = false) {
  pkLast = { ...opts };
  const q = panikhidaQuery(opts);
  if (!skipHistory) {
    const url = `?svc=panikhida${q.toString() ? '&' + q.toString() : ''}${parishSuffix()}`;
    const state = { date: null, svcType: 'panikhida', panikhida: { names: opts.names || '', gender: opts.gender, canon: opts.canon, psalm90: opts.psalm90 !== false } };
    if (replace) history.replaceState(state, '', url); else history.pushState(state, '', url);
  }

  if (activeRow) { activeRow.classList.remove('active'); activeRow = null; }
  activeDate    = null;
  activeSvcType = 'panikhida';
  setPanelTitle('PANIKHIDA');
  document.getElementById('p-detail-body').classList.remove('open');
  document.getElementById('p-detail-toggle').classList.remove('open');
  document.getElementById('p-body').innerHTML = '<div class="panel-loading">Loading\u2026</div>';
  document.getElementById('panel').classList.add('open');
  document.body.classList.add('panel-open');

  try {
    const res = await fetch(`/api/panikhida?${q.toString()}${pronounParam()}${translationParam()}${styleParam()}`);
    if (!res.ok) throw new Error(`/api/panikhida failed: ${res.status}`);
    const data = await res.json();
    const label = data.liturgicalLabel ? data.liturgicalLabel[0].toUpperCase() + data.liturgicalLabel.slice(1) : '';
    document.getElementById('p-date').textContent = label;
    document.getElementById('print-header-date').textContent = label;
    updateMetaRow(data.translation, 'panikhida', null);
    const saintsEl = document.getElementById('p-saints');
    saintsEl.innerHTML = ''; saintsEl.style.display = 'none';
    updateDetailLabel();
    const bodyEl = document.getElementById('p-body');
    bodyEl.innerHTML = window.renderBlocks(data.blocks, { attribution: data.attribution });
    resetPanelScroll();
  } catch (err) {
    console.error('Panikhida load error:', err);
    document.getElementById('p-body').innerHTML =
      `<div class="panel-loading">Error loading service: ${err.message}</div>`;
  }
}

// ─── Holy Baptism and Chrismation ────────────────────────────────────────────
//
// Same shape as the Panikhida: reached from SEARCH ("baptism", "chrismation",
// "godparent", …), a form collects the options, and the service renders into
// the ordinary right panel so PRINT and the booklet work. Generic by design:
// no names (a parish may receive thirty at once). URL: ?svc=baptism&age=…

const bpState = { age: 'adult', tonsure: true, churching: false };
let bpLast = { ...bpState };

function baptismOptsFromUrl() {
  const p = new URLSearchParams(location.search);
  return {
    age: p.get('age') === 'child' ? 'child' : 'adult',
    tonsure: p.get('tonsure') !== '0',
    churching: p.get('churching') === '1',
  };
}

function initBaptismView() {
  document.getElementById('bp-back').addEventListener('click', closeBaptismView);

  const syncChurching = () =>
    document.getElementById('bp-churching-group').classList.toggle('disabled', bpState.age !== 'child');
  const seg = (id, key, attr, bool) => {
    document.querySelectorAll(`#${id} .seg-btn`).forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll(`#${id} .seg-btn`).forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        bpState[key] = bool ? btn.dataset[attr] === '1' : btn.dataset[attr];
        syncChurching();
      });
    });
  };
  seg('bp-age',       'age',       'age');
  seg('bp-tonsure',   'tonsure',   'tonsure', true);
  seg('bp-churching', 'churching', 'churching', true);
  syncChurching();

  document.getElementById('bp-form').addEventListener('submit', async e => {
    e.preventDefault();
    const opts = { ...bpState };
    closeBaptismView();
    await showBaptismPanel(opts);
  });
}

function setBaptismForm({ age, tonsure, churching }) {
  bpState.age       = age === 'child' ? 'child' : 'adult';
  bpState.tonsure   = tonsure !== false;
  bpState.churching = churching === true;
  const setSeg = (id, attr, val) => document.querySelectorAll(`#${id} .seg-btn`)
    .forEach(b => b.classList.toggle('active', b.dataset[attr] === val));
  setSeg('bp-age',       'age',       bpState.age);
  setSeg('bp-tonsure',   'tonsure',   bpState.tonsure ? '1' : '0');
  setSeg('bp-churching', 'churching', bpState.churching ? '1' : '0');
  document.getElementById('bp-churching-group').classList.toggle('disabled', bpState.age !== 'child');
}

function openBaptismView() {
  closeSearch(/*silent=*/true);
  closeCal();
  document.getElementById('view-main').classList.add('hidden');
  document.getElementById('view-baptism').classList.add('visible');
}

function closeBaptismView() {
  document.getElementById('view-baptism').classList.remove('visible');
  document.getElementById('view-main').classList.remove('hidden');
}

function baptismQuery(opts) {
  const q = new URLSearchParams();
  q.set('age', opts.age === 'child' ? 'child' : 'adult');
  if (opts.tonsure === false) q.set('tonsure', '0');
  if (opts.churching === true && opts.age !== 'adult') q.set('churching', '1');
  return q;
}

async function showBaptismPanel(opts, replace = false, skipHistory = false) {
  bpLast = { ...opts };
  const q = baptismQuery(opts);
  if (!skipHistory) {
    const url = `?svc=baptism${q.toString() ? '&' + q.toString() : ''}${parishSuffix()}`;
    const state = { date: null, svcType: 'baptism', baptism: { ...opts } };
    if (replace) history.replaceState(state, '', url); else history.pushState(state, '', url);
  }

  if (activeRow) { activeRow.classList.remove('active'); activeRow = null; }
  activeDate    = null;
  activeSvcType = 'baptism';
  setPanelTitle('HOLY BAPTISM AND CHRISMATION');
  document.getElementById('p-detail-body').classList.remove('open');
  document.getElementById('p-detail-toggle').classList.remove('open');
  document.getElementById('p-body').innerHTML = '<div class="panel-loading">Loading…</div>';
  document.getElementById('panel').classList.add('open');
  document.body.classList.add('panel-open');

  try {
    const res = await fetch(`/api/baptism?${q.toString()}${pronounParam()}${translationParam()}${styleParam()}`);
    if (!res.ok) throw new Error(`/api/baptism failed: ${res.status}`);
    const data = await res.json();
    const label = data.liturgicalLabel || '';
    document.getElementById('p-date').textContent = label;
    document.getElementById('print-header-date').textContent = label;
    updateMetaRow(data.translation, 'baptism', null);
    const saintsEl = document.getElementById('p-saints');
    saintsEl.innerHTML = ''; saintsEl.style.display = 'none';
    updateDetailLabel();
    document.getElementById('p-body').innerHTML = window.renderBlocks(data.blocks, { attribution: data.attribution });
    resetPanelScroll();
  } catch (err) {
    console.error('Baptism load error:', err);
    document.getElementById('p-body').innerHTML =
      `<div class="panel-loading">Error loading service: ${err.message}</div>`;
  }
}

// ─── Print dialog ─────────────────────────────────────────────────────────────

// ─── Liturgy variant picker ──────────────────────────────────────────────────

/** Builds the service-type picker from LITURGY_SERVICE_TYPES. Called once at
 *  startup; the options are static for the session, only `.active` moves. */
function renderLiturgyTypeOptions() {
  const list = document.getElementById('lv-options');
  if (!list) return;
  list.innerHTML = '';
  for (const t of LITURGY_SERVICE_TYPES) {
    const b = document.createElement('button');
    b.className = 'pd-option';
    b.dataset.svc = t.key;

    const n = document.createElement('span');
    n.className = 'pd-option-name';
    n.textContent = t.name;
    b.appendChild(n);

    const d = document.createElement('span');
    d.className = 'pd-option-desc';
    d.textContent = t.desc;
    b.appendChild(d);

    b.addEventListener('click', () => {
      const date = document.getElementById('p-meta-type-btn').dataset.date;
      closeLiturgyVariantView();
      if (!date) return;
      setUrlState(date, t.key);
      _showPanel(activeRow, date, t.key);
    });
    list.appendChild(b);
  }
}

function openLiturgyVariantView() {
  closeSearch(/*silent=*/true);
  closeCal();
  // Mark which type is showing — the picker gave no sign of it before, so the
  // panel said "TYPE: STANDARD" while the list looked like four equal choices.
  const current = (document.getElementById('p-meta-type-btn') || {}).dataset?.svc;
  document.querySelectorAll('#lv-options .pd-option').forEach(o => {
    o.classList.toggle('active', !!current && o.dataset.svc === current);
  });
  document.getElementById('view-main').classList.add('hidden');
  document.getElementById('view-liturgy-variant').classList.add('visible');
}

function closeLiturgyVariantView() {
  document.getElementById('view-liturgy-variant').classList.remove('visible');
  document.getElementById('view-main').classList.remove('hidden');
}

// ─── Parish switcher ─────────────────────────────────────────────────────────
//
// The header names the parish (or, without one, the jurisdiction) whose texts
// the whole app shows, and opens a sheet to change it. A first visit with
// nothing chosen gets the same sheet once, as a welcome. Contract:
// features/parish-switcher.md, test/contracts/parish-switcher.test.js.

// WELCOME_MIN_PARISHES and REQUEST_INBOX: see Decisions, at the top.

const JURISDICTION_NAMES = {
  oca:        'Orthodox Church in America',
  rocor:      'ROCOR',
  antiochian: 'Antiochian Archdiocese',
  goa:        'Greek Orthodox Archdiocese',
  serbian:    'Serbian Orthodox Church',
  georgian:   'Georgian Orthodox Church',
};

function listedParishes() {
  return (translationsCache?.translations || [])
    .filter(t => t.kind === 'parish' && t.listed !== false);
}

/** "St. John of Damascus, Tyler, TX" with city "Tyler, TX" → "St. John of
 *  Damascus": the header sets the city beside the name in italic. */
function parishDisplayName(t) {
  const name = t.name || t.id;
  if (t.city && name.endsWith(`, ${t.city}`)) return name.slice(0, -(t.city.length + 2));
  return name;
}

/** { name, place, isParish } for a translation id, or null while the list
 *  hasn't loaded and the id isn't the default. */
function versionLabel(id) {
  if (!id) return { name: JURISDICTION_NAMES.oca, place: '', isParish: false };
  const t = (translationsCache?.translations || []).find(x => x.id === id);
  if (!t) return translationsCache ? { name: id, place: '', isParish: false } : null;
  if (t.kind === 'parish') return { name: parishDisplayName(t), place: t.city || '', isParish: true };
  // A church chosen in the sheet is named as the sheet names it.
  const hit = churchFor(id);
  if (hit) {
    // "Holy Myrrh-bearers Sunday hymns": only a non-default variant is named.
    const variant = hit.variant && !hit.isDefault
      ? `${hit.variant.name} ${hit.church.variantsLabel || ''}`.trim() : '';
    return { name: hit.church.name, place: '', isParish: false, variant };
  }
  if (t.kind === 'jurisdiction') {
    return { name: JURISDICTION_NAMES[t.jurisdiction] || t.name.replace(/\s*\(default\)$/, ''), place: '', isParish: false };
  }
  return { name: t.name, place: '', isParish: false };
}

/** "St. John of Damascus · Tyler, TX" while a parish is active, else ''.
 *  Heads the printed booklet and the standard print header. */
function parishPrintLine() {
  const label = versionLabel(activeTranslation);
  if (!label || !label.isParish) return '';
  return label.place ? `${label.name} \u00b7 ${label.place}` : label.name;
}

function syncHeaderParish() {
  const btn = document.getElementById('header-parish');
  if (!btn) return;
  const label = versionLabel(activeTranslation);
  if (!label) return;   // list still loading; loadTranslations() re-runs this
  syncUrlParish();
  const printLine = document.getElementById('print-header-parish');
  if (printLine) { printLine.textContent = parishPrintLine(); printLine.hidden = !printLine.textContent; }
  const footParish = document.getElementById('pf-parish');
  if (footParish) {
    footParish.textContent = label.isParish ? label.name : '';
    footParish.hidden = !label.isParish;
    footParish.parentElement.classList.toggle('has-parish', label.isParish);
  }
  document.getElementById('hp-name').textContent = label.name;
  const place = document.getElementById('hp-place');
  place.textContent = label.place;
  place.hidden = !label.place;
  btn.classList.toggle('is-parish', label.isParish);
  btn.setAttribute('aria-label',
    `${label.isParish ? 'Parish' : 'Texts'}: ${label.name}${label.place ? ', ' + label.place : ''}. Change`);
}

function initParishSwitcher() {
  document.getElementById('header-parish').addEventListener('click', () => openParishSheet('switch'));
  document.getElementById('ps-close').addEventListener('click', () => closeParishSheet());
  document.getElementById('ps-scrim').addEventListener('click', () => closeParishSheet());
  document.getElementById('ps-skip').addEventListener('click', () => closeParishSheet());
  document.getElementById('ps-copy').addEventListener('click', e => {
    copyText(REQUEST_INBOX).then(ok => { e.target.textContent = ok ? 'Copied' : 'Copy address'; });
  });
  syncHeaderParish();
  loadTranslations().then(syncHeaderParish);
}

/** mode: 'switch' (from the header) or 'welcome' (first visit). `at`:
 *  'without' scrolls the sheet to the churches without a parish (Settings →
 *  Change, when no parish is chosen). */
function openParishSheet(mode = 'switch', { at = '' } = {}) {
  const sheet = document.getElementById('parish-sheet');
  sheet.dataset.mode = mode;
  document.getElementById('ps-eyebrow').textContent = mode === 'welcome' ? 'WELCOME' : 'YOUR PARISH';
  document.getElementById('ps-skip').hidden = mode !== 'welcome';
  comingPicked = '';
  renderParishOptions();
  sheet.hidden = false;
  loadTranslations().then(() => { if (!sheet.hidden) renderParishOptions(); });
  const first = sheet.querySelector('.ps-option.active') || sheet.querySelector('.ps-option');
  (first || document.getElementById('ps-close')).focus();
  if (at === 'without') {
    const sec = document.getElementById('ps-without');
    if (!sec.hidden) sec.scrollIntoView({ block: 'start' });
  }
}

function closeParishSheet(restoreFocus = true) {
  const sheet = document.getElementById('parish-sheet');
  if (sheet.hidden) return;
  sheet.hidden = true;
  // Any way out of the welcome counts as an answer: it is asked once.
  try { localStorage.setItem('parishAsked', '1'); } catch (e) { /* ignore */ }
  if (restoreFocus) document.getElementById('header-parish').focus();
}

/** The church list from /api/translations (Lane A's `churches`), or [] when
 *  the server doesn't send one: the sheet then shows parishes only. */
function sheetChurches() {
  const list = translationsCache?.churches;
  return Array.isArray(list) ? list.filter(c => c && c.id && c.name) : [];
}

/** The sheet church whose texts a translation id is, and which of its
 *  variants (a church's first variant is the church itself). { church,
 *  variant } or null. */
function churchFor(id) {
  if (!id) return null;
  for (const c of sheetChurches()) {
    const vs = Array.isArray(c.variants) ? c.variants : [];
    const v = vs.find(x => x.translationId === id);
    if (v) return { church: c, variant: v, isDefault: v === vs[0] };
    if (c.translationId === id) return { church: c, variant: null, isDefault: true };
  }
  return null;
}

function renderParishOptions() {
  const list = document.getElementById('ps-options');
  const without = document.getElementById('ps-without-options');
  list.innerHTML = '';
  without.innerHTML = '';
  const mk = (into, name, desc, active, onPick, extra = {}) => {
    const b = document.createElement('button');
    b.className = 'ps-option' + (active ? ' active' : '');
    if (active) b.setAttribute('aria-current', 'true');
    for (const [k, v] of Object.entries(extra.data || {})) b.dataset[k] = v;
    const n = document.createElement('span');
    n.className = 'ps-option-name';
    n.textContent = name;
    if (extra.eyebrow) {
      const e = document.createElement('span');
      e.className = 'ps-pr';
      e.textContent = extra.eyebrow;
      n.append(' ', e);
    }
    b.appendChild(n);
    for (const line of [desc, extra.gap]) {
      if (!line) continue;
      const d = document.createElement('span');
      d.className = 'ps-option-desc';
      d.textContent = line;
      b.appendChild(d);
    }
    b.addEventListener('click', onPick);
    into.appendChild(b);
  };

  if (!translationsCache) {
    const loading = document.createElement('div');
    loading.className = 'ps-option-desc';
    loading.textContent = 'Loading…';
    list.appendChild(loading);
    document.getElementById('ps-without').hidden = true;
    document.getElementById('ps-coming').hidden = true;
    return;
  }

  // The welcome marks nothing: the visitor hasn't answered yet.
  const welcoming = document.getElementById('parish-sheet').dataset.mode === 'welcome';
  const current = welcoming ? null : textsId();

  for (const t of listedParishes()) {
    const where = [JURISDICTION_NAMES[t.jurisdiction], t.city].filter(Boolean).join(' · ');
    mk(list, parishDisplayName(t), where, t.id === current, () => {
      setTranslation(t.id);
      closeParishSheet();
    }, { data: { parish: t.id } });
  }

  // Without a parish: the churches whose texts we have. Choosing one is the
  // visitor's texts (it leaves a parish); a partial one names its gap.
  const churches = sheetChurches();
  const readable = churches.filter(c => (c.readiness === 'ready' || c.readiness === 'partial') && c.translationId);
  for (const c of readable) {
    const variants = Array.isArray(c.variants) ? c.variants : [];
    const mine = variants.find(v => v.translationId === current);
    const active = c.translationId === current || !!mine;
    mk(without, c.name, c.blurb || '', active, () => {
      // Choosing the church keeps the variant already chosen, else its first.
      if (!mine) setTranslation(c.translationId);
      closeParishSheet();
    }, { data: { church: c.id }, eyebrow: churchTag(c, mine), gap: c.readiness === 'partial' ? c.gap : '' });
    if (variants.length > 1) renderVariants(without, c, variants, mine || (active ? variants[0] : null));
  }
  document.getElementById('ps-without').hidden = !readable.length;
  renderComingNames(churches.filter(c => c.readiness === 'coming'));
}

/** The tag beside a church's name: its calendar, then "Partly ready" if it
 *  is: "Old Calendar · Partly ready". The calendar is the chosen variant's
 *  when there is one, else the church's; the blurb never repeats it. */
function churchTag(church, variant) {
  const cal = STYLE_NAMES[(variant || church).style] || '';
  return [cal, church.readiness === 'partial' ? 'Partly ready' : ''].filter(Boolean).join(' · ');
}

/** A church's variants, under its row: "SUNDAY HYMNS  OCA · Holy
 *  Myrrh-bearers", words not a control with fills (Two Inks). The chosen
 *  one is rubric and aria-pressed; its blurb follows. Choosing one is the
 *  visitor's texts, the same as choosing a row. */
function renderVariants(into, church, variants, chosen) {
  const box = document.createElement('div');
  box.className = 'ps-variants';
  box.dataset.variantsOf = church.id;
  const label = document.createElement('span');
  label.className = 'ps-variants-label';
  label.id = `ps-variants-${church.id}`;
  label.textContent = church.variantsLabel || 'Texts';
  const names = document.createElement('span');
  names.className = 'ps-variant-names';
  names.setAttribute('role', 'group');
  names.setAttribute('aria-labelledby', label.id);
  variants.forEach((v, i) => {
    if (i) names.append(' \u00b7 ');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ps-variant' + (v === chosen ? ' active' : '');
    b.dataset.variant = v.id;
    b.dataset.translation = v.translationId;
    b.setAttribute('aria-pressed', v === chosen ? 'true' : 'false');
    b.textContent = v.name;
    b.addEventListener('click', () => {
      setTranslation(v.translationId);
      closeParishSheet();
    });
    names.appendChild(b);
  });
  box.append(label, names);
  // The first variant is the church's own texts: its label says all its blurb
  // would, so only another variant, once chosen, describes itself.
  const shown = chosen;
  if (shown && shown !== variants[0] && shown.blurb) {
    const d = document.createElement('span');
    d.className = 'ps-variant-desc';
    d.textContent = shown.blurb;
    box.appendChild(d);
  }
  into.appendChild(box);
}

// Coming: churches we can't serve yet. Choosing one saves nothing and asks
// nothing of the server's texts; it records one count-only request (INV-21).
let comingPicked = '';            // the church id whose capture line is open
const interestSent = new Set();   // one beacon per church per page load

function renderComingNames(coming) {
  const names = document.getElementById('ps-coming-names');
  names.innerHTML = '';
  coming.forEach((c, i) => {
    if (i) {
      const dot = document.createElement('span');
      dot.className = 'ps-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '·';
      names.appendChild(dot);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ps-coming-name';
    b.dataset.church = c.id;
    b.textContent = c.name;
    b.setAttribute('aria-pressed', String(c.id === comingPicked));
    b.addEventListener('click', () => pickComing(c));
    names.appendChild(b);
  });
  document.getElementById('ps-coming').hidden = !coming.length;
  const picked = coming.find(c => c.id === comingPicked);
  document.getElementById('ps-coming-note').hidden = !!picked;
  document.getElementById('ps-capture').hidden = !picked;
  if (picked) fillCapture(picked);
}

function pickComing(c) {
  comingPicked = c.id;
  if (!interestSent.has(c.id)) {
    interestSent.add(c.id);
    sendInterest(c.id);
  }
  renderComingNames(sheetChurches().filter(x => x.readiness === 'coming'));
  document.getElementById('ps-capture').scrollIntoView({ block: 'nearest' });
}

/** Count-only: the server logs one line for a Coming id and stores nothing.
 *  sendBeacon survives the sheet closing; it POSTs, which the route accepts. */
function sendInterest(id) {
  const url = `/api/interest?church=${encodeURIComponent(id)}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
  } catch (e) { /* fall through */ }
  fetch(url, { method: 'GET', keepalive: true, credentials: 'omit' }).catch(() => {});
}

function fillCapture(c) {
  const thanks = REQUEST_INBOX
    ? "Tell us your parish, and we'll write to you when they are."
    : "Thank you: we've noted that your parish is waiting.";
  document.getElementById('ps-capture-text').textContent = `${c.blurb || ''} ${thanks}`.trim();
  const row = document.getElementById('ps-write-row');
  row.hidden = !REQUEST_INBOX;
  if (REQUEST_INBOX) {
    const subject = `${c.name}: texts for Gladsome Light`;
    document.getElementById('ps-write').href = `mailto:${REQUEST_INBOX}?subject=${encodeURIComponent(subject)}`;
    document.getElementById('ps-addr').textContent = REQUEST_INBOX;
    document.getElementById('ps-copy').textContent = 'Copy address';
  }
}

/** Asks once, on a first visit that arrives with nothing chosen. Never in the
 *  parish-admin preview iframe, on a shared link that opens a service, or
 *  when there is no parish to offer.
 *
 *  Nor under browser automation (navigator.webdriver): the contract suites,
 *  e2e specs and render scripts all open the app in fresh profiles, and a
 *  dialog over the week would block every one of them. A test of the welcome
 *  itself opts in with localStorage `welcomeUnderAutomation=1`. */
async function maybeWelcome() {
  if (window.self !== window.top) return;
  try {
    if (navigator.webdriver && !localStorage.getItem('welcomeUnderAutomation')) return;
  } catch (e) { return; }
  if (INITIAL_PARAMS.get('translation') || INITIAL_PARAMS.get('svc')) return;
  if (activeTranslation) return;
  let asked = true;
  try { asked = !!localStorage.getItem('parishAsked'); } catch (e) { /* no storage: don't nag */ }
  if (asked) return;
  await loadTranslations();
  // One listed parish would make the question read as that parish's app to
  // every visitor from anywhere; its people arrive by its /p/ link instead.
  if (listedParishes().length < WELCOME_MIN_PARISHES) return;
  if (document.querySelector('.view.visible') || document.getElementById('panel').classList.contains('open')) return;
  openParishSheet('welcome');
}

// ─── Settings view ───────────────────────────────────────────────────────────

function openSettings() {
  closeSearch(/*silent=*/true);
  closeCal();
  document.getElementById('view-main').classList.add('hidden');
  document.getElementById('view-settings').classList.add('visible');
  // Kick off translations load (async); syncSettingsUI re-runs when it resolves.
  loadTranslations().then(syncSettingsUI);
  syncSettingsUI();
}

function closeSettings() {
  document.getElementById('view-settings').classList.remove('visible');
  document.getElementById('view-main').classList.remove('hidden');
}

function syncSettingsUI() {
  // Mode toggle
  document.querySelectorAll('#mode-toggle .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === activeMode);
  });
  // Reading light
  document.querySelectorAll('#theme-toggle .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.themeOpt === activeTheme);
  });
  // Education toggle — disabled when choir mode is active
  const eduGroup = document.getElementById('education-group');
  if (eduGroup) {
    eduGroup.classList.toggle('disabled', activeMode === 'choir');
  }
  document.querySelectorAll('#education-toggle .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.edu === activeEducation);
  });
  syncTextsGroup();
}

/** Fetches /api/translations once and caches the result; callers share
 *  the one request in flight. */
let translationsLoading = null;
function loadTranslations() {
  if (translationsCache) return Promise.resolve(translationsCache);
  if (!translationsLoading) {
    translationsLoading = (async () => {
      try {
        const res = await fetch('/api/translations');
        if (!res.ok) return null;
        translationsCache = await res.json();
        return translationsCache;
      } catch (e) {
        console.warn('Failed to load translations:', e);
        return null;
      } finally {
        translationsLoading = null;
      }
    })();
  }
  return translationsLoading;
}

// ─── Settings → Texts ─────────────────────────────────────────────────────────
// Three rows, each naming its value and where it comes from (INV-7). Church is
// never a personal override: Change opens the parish sheet. Language can be
// set for yourself, with a way back. Calendar is the parish's while one is
// chosen; only without one can the visitor set it.

const PRONOUN_NAMES = { tt: 'Thee / Thy', yy: 'You / Your' };
const STYLE_NAMES   = { new: 'New Calendar', old: 'Old Calendar' };
const NATIVITY_ON   = { new: 'Nativity on December 25', old: 'Nativity on January 7' };

/** The register the texts bring with them: the parish's (or the chosen
 *  texts') `defaultPronoun`, else Thee / Thy. */
function textsPronoun() {
  const t = (translationsCache?.translations || []).find(x => x.id === textsId());
  return t && (t.defaultPronoun === 'tt' || t.defaultPronoun === 'yy') ? t.defaultPronoun : 'tt';
}

/** The calendar the texts bring with them: the parish's, else the chosen
 *  church's, else the texts' manifest, else New. */
function textsStyle() {
  const t = (translationsCache?.translations || []).find(x => x.id === textsId());
  if (t && (t.style === 'new' || t.style === 'old')) return t.style;
  const hit = churchFor(textsId());
  const style = hit && (hit.variant ? hit.variant.style : hit.church.style);
  return style === 'old' ? 'old' : 'new';
}

function effectiveStyle() {
  return activeParishEntry() ? textsStyle() : (activeStyle || textsStyle());
}

function syncTextsGroup() {
  const value = document.getElementById('church-value');
  if (!value) return;
  const label = versionLabel(activeTranslation);
  if (!label) return;   // list still loading; openSettings re-runs this
  const parish = !!activeParishEntry();
  const whose = parish ? 'your parish' : activeTranslation ? label.name : '';

  document.getElementById('texts-desc').textContent = parish
    ? 'Your parish sets these, and you can change the language for yourself.'
    : 'Choose a church, or set the language and calendar for yourself.';

  // Church
  value.textContent = label.isParish && label.place ? `${label.name}, ${label.place}`
    : label.variant ? `${label.name}, ${label.variant}` : label.name;
  document.getElementById('church-src').textContent =
    parish ? 'your parish' : activeTranslation ? 'your choice' : 'not chosen yet';

  // Language
  const pron = effectivePronoun();
  document.querySelectorAll('#pronoun-toggle .seg-btn').forEach(btn => {
    const on = btn.dataset.pron === pron;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  document.getElementById('pronoun-src').textContent =
    activePronoun ? 'your choice' : whose ? `from ${whose}` : 'the default';
  document.getElementById('pronoun-reset-wrap').hidden = !activePronoun;
  document.getElementById('pronoun-reset').textContent = parish
    ? `Use your parish's (${PRONOUN_NAMES[textsPronoun()]})`
    : `Reset (${PRONOUN_NAMES[textsPronoun()]})`;

  // Calendar: the parish's while one is chosen, else the visitor's to set.
  const style = effectiveStyle();
  const calValue = document.getElementById('calendar-value');
  calValue.hidden = !parish;
  calValue.textContent = STYLE_NAMES[style];
  document.getElementById('style-toggle').hidden = parish;
  document.querySelectorAll('#style-toggle .seg-btn').forEach(btn => {
    const on = btn.dataset.style === style;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  const own = !parish && !!activeStyle;
  document.getElementById('calendar-src').textContent =
    `${own ? 'your choice' : whose ? `from ${whose}` : 'the default'} · ${NATIVITY_ON[style]}`;
  document.getElementById('style-reset-wrap').hidden = !own;
  document.getElementById('style-reset').textContent = `Reset (${STYLE_NAMES[textsStyle()]})`;
}

function setTranslation(translationId) {
  const styleBefore = styleParam();
  activeTranslation = translationId || '';
  if (activeTranslation) localStorage.setItem('translation', activeTranslation);
  else localStorage.removeItem('translation');
  try { localStorage.setItem('parishAsked', '1'); } catch (e) { /* ignore */ }
  syncSettingsUI();
  syncHeaderParish();
  // Joining or leaving a parish can change the calendar the week is read in.
  if (styleParam() !== styleBefore) reloadDays();
  if (activeSvcType) {
    loadPanelContent(activeDate, activeSvcType);
  }
}

function setMode(mode) {
  activeMode = mode;
  localStorage.setItem('mode', mode);
  document.body.classList.toggle('mode-choir', mode === 'choir');
  // Education mode only available in laity mode
  if (mode === 'choir' && activeEducation === 'on') {
    activeEducation = 'off';
    localStorage.setItem('education', 'off');
  }
  syncSettingsUI();
  if (activeSvcType) {
    loadPanelContent(activeDate, activeSvcType);
  }
}

function setEducation(val) {
  activeEducation = val;
  localStorage.setItem('education', val);
  syncSettingsUI();
  if (activeSvcType) {
    loadPanelContent(activeDate, activeSvcType);
  }
}

/** '' = follow overlay default; 'new' or 'old' = explicit override. Touches
 *  service availability (matins/liturgy badges on the home list), the day
 *  cache (which feasts get full propers), and the panel content. */
async function setStyle(val) {
  activeStyle = val || '';
  if (activeStyle) localStorage.setItem('style', activeStyle);
  else localStorage.removeItem('style');
  syncSettingsUI();
  await reloadDays();
  if (activeSvcType) {
    loadPanelContent(activeDate, activeSvcType);
  }
}

/** Reloads the week list after the calendar changed. */
async function reloadDays() {
  // Drop cached day data — the calendar style changes which dates are feasts.
  calDayCache = {};
  try {
    const today  = new Date();
    const anchor = activeDate ? new Date(activeDate + 'T12:00:00') : today;
    const from   = toIso(addDays(anchor, -7));
    const to     = toIso(addDays(anchor, 28));
    days = await fetchDays(from, to);
    for (const day of days) calDayCache[day.date] = day;
    renderServiceList(days);
  } catch (err) {
    console.error('Failed to reload days after style change:', err);
  }
}

async function getEducationModules() {
  if (educationModules) return educationModules;
  try {
    const res = await fetch('/api/education-modules');
    if (!res.ok) return null;
    const data = await res.json();
    educationModules = data.modules || null;
    return educationModules;
  } catch (e) {
    console.error('Failed to load education modules:', e);
    return null;
  }
}

async function getEducationModulesVespers() {
  if (educationModulesVespers) return educationModulesVespers;
  try {
    const res = await fetch('/api/education-modules-vespers');
    if (!res.ok) return null;
    const data = await res.json();
    educationModulesVespers = data.modules || null;
    return educationModulesVespers;
  } catch (e) {
    console.error('Failed to load vespers education modules:', e);
    return null;
  }
}

function setTheme(theme) {
  activeTheme = theme;
  try { localStorage.setItem('theme', theme); } catch (e) {}
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  syncThemeColor();
  syncSettingsUI();
}

/** Browser chrome (phone status bar) follows the page surface. */
function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  meta.content = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#FBFAF6';
}

/** 'tt' | 'yy' saves the visitor's register; '' forgets it, so the parish's
 *  own register applies again and requests carry no `pronoun=`. */
function setPronoun(pron) {
  activePronoun = pron === 'tt' || pron === 'yy' ? pron : '';
  try {
    if (activePronoun) localStorage.setItem('pronoun', activePronoun);
    else localStorage.removeItem('pronoun');
  } catch (e) { /* this visit only */ }
  syncSettingsUI();
  updateDetailLabel();
  if (activeSvcType) {
    loadPanelContent(activeDate, activeSvcType);
  }
}

function initSettingsToggles() {
  document.querySelectorAll('#mode-toggle .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });
  document.querySelectorAll('#pronoun-toggle .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setPronoun(btn.dataset.pron));
  });
  document.querySelectorAll('#theme-toggle .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setTheme(btn.dataset.themeOpt));
  });
  syncThemeColor();
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);
  } catch (e) {}
  document.querySelectorAll('#education-toggle .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setEducation(btn.dataset.edu));
  });
  document.querySelectorAll('#style-toggle .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setStyle(btn.dataset.style || ''));
  });
  document.getElementById('style-reset').addEventListener('click', () => setStyle(''));
  document.getElementById('pronoun-reset').addEventListener('click', () => setPronoun(''));
  document.getElementById('church-change').addEventListener('click', () => {
    closeSettings();
    openParishSheet('switch', { at: activeParishEntry() ? '' : 'without' });
  });
}

// ─── Choir mode helpers ──────────────────────────────────────────────────────

async function fetchChoirPrep(date) {
  const res = await fetch(`/api/choir-prep?date=${date}${pronounParam()}${translationParam()}${styleParam()}`);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`/api/choir-prep failed: ${res.status}`);
  }
  return res.json();
}

function renderChoirToggleChips(services) {
  const el = document.getElementById('choir-toggles');
  if (!services || services.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = services.map(svc =>
    `<button class="choir-chip${choirEnabled[svc.type] !== false ? ' active' : ''}" data-svc-type="${svc.type}">${svc.name}</button>`
  ).join('');
  el.querySelectorAll('.choir-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const t = chip.dataset.svcType;
      choirEnabled[t] = !choirEnabled[t] && choirEnabled[t] !== undefined ? true : choirEnabled[t] === false;
      // Simple toggle: if currently active, deactivate; if inactive, activate
      if (chip.classList.contains('active')) {
        choirEnabled[t] = false;
        chip.classList.remove('active');
      } else {
        choirEnabled[t] = true;
        chip.classList.add('active');
      }
      renderChoirPanel();
    });
  });
}

function renderChoirPanel() {
  if (!choirData || !choirData.services) return;
  const filtered = choirData.services.filter(svc => choirEnabled[svc.type] !== false);
  const allBlocks = [];
  for (const svc of filtered) {
    // Add service divider
    allBlocks.push({ type: 'choir-divider', text: svc.name });
    // Filter blocks for choir relevance, then add
    const choirBlocks = window.filterForChoir(svc.blocks);
    allBlocks.push(...choirBlocks);
  }
  const html = window.renderBlocks(allBlocks, { choirMode: true,
    attribution: filtered.map(svc => svc.attribution).filter(Boolean) });
  const bodyEl = document.getElementById('p-body');
  bodyEl.innerHTML = html;
  resetPanelScroll();
}

// The booklet is its own page (/booklet). It used to be built in a popup,
// which phones block; building it inside this document instead meant fighting
// the app shell — clipped print, a transform capturing fixed children, a
// measure node escaping its clip. A separate page has no shell to collide
// with, is a normal navigation rather than a popup, and prints what it shows.

function printBooklet() {
  const svc   = document.getElementById('p-svc').textContent;
  const date  = document.getElementById('p-date').textContent;
  const saintsEl = document.getElementById('p-saints');
  const principal = saintsEl
    ? (saintsEl.querySelector('.p-saint.major') || saintsEl.querySelector('.p-saint'))
    : null;
  const saintName = principal ? principal.textContent.trim() : '';

  // Form services (Panikhida, Baptism) have no date: their source is the
  // form's own query, remembered from the last render.
  // Only what the visitor chose rides along (INV-20): the same tail as the
  // reader's own request.
  const tail = `${pronounParam()}${translationParam()}${styleParam()}`;
  const formSrc = activeSvcType === 'panikhida' ? `/api/panikhida?${panikhidaQuery(pkLast)}${tail}`
                : activeSvcType === 'baptism'   ? `/api/baptism?${baptismQuery(bpLast)}${tail}`
                : null;
  if (!formSrc && (!activeDate || !activeSvcType)) { alert('No service loaded.'); return; }

  const params = new URLSearchParams({
    src: formSrc || serviceUrl(activeDate, activeSvcType),
    title: svc,
    sub: date + (saintName ? ' | ' + saintName : ''),
  });
  const parish = parishPrintLine();
  if (parish) params.set('parish', parish);
  location.href = '/booklet?' + params.toString();
}

document.addEventListener('DOMContentLoaded', init);
