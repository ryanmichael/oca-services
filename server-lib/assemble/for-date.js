'use strict';

// Per-date Vespers dispatcher. Resolves the calendar entry, runs through the
// Pentecostarion Sunday LIC override, injects Menaion stichera where the
// calendar entry's slots are generic, and hands off to assembleVespers.

const { assembleVespers } = require('../../assembler');
const { calculatePascha, fixedFeastDate, getFeastRank, VESPERS_SUNG_EVE } = require('../../calendar-rules');
const { orderResurrectionCount } = require('../sources/order-of-services');
const { familyOf: translationFamily, LABEL: TRANSLATION_LABEL } = require('../sources/translation-provenance');

const { getCalendarEntry }                        = require('../sources/calendar');
const { getMenaionRanked, getMenaionHymn, getLeavetakingFeastStichera, leavetakingFeastGlory, isGreatFeastLeavetaking } = require('../sources/menaion');
const { pickPrincipalByOrthocalOrder,
        applyPrincipalOverride,
        applyTemplePrincipal,
        isTempleDay,
        loadOrthocalForDate,
        FEAST_CYCLE_TITLE,
        windowClaimsNowAndEver,
        feastWindowCoCommemorations }             = require('../sources/menaion-principal');
const { movableEntry, entriesFallingOn }     = require('../sources/movable-commemorations');

// The order's Resurrection count at Lord I Call, or — for a year whose order is
// not in reference/orders/ yet — the count a registered movable Sunday states
// (`resurrectionStichera`). Without it 2027-12-26, the Sunday after the
// Nativity, sang 4 Resurrection + 6 where every order in hand appoints 3 + 7,
// and St James lost his sticheron.
function appointedResurrectionCount(sundayIso) {
  const fromOrder = orderResurrectionCount(sundayIso);
  if (fromOrder != null) return fromOrder;
  const d = new Date(`${sundayIso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return entriesFallingOn(d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCDay())
    .find(e => e.resurrectionStichera)?.resurrectionStichera ?? null;
}
const { getGeneralMenaionTexts }                  = require('../sources/general-menaion');
const { buildDbSource }                           = require('../sources/db-source');
const { withSrcOf, srcOf, srcOfItem }             = require('../sources/src-address');
const { VERSE_SRC }                               = require('../../assemblers/_shared/verse-src');
// A General-Menaion row's own Aposticha verse (GL-134): the row's address,
// naming its `verse` field rather than its text.
const verseOfRow = (row) => { const a = srcOf(row); return a ? { ...a, field: 'verse' } : null; };
const { propersFor } = require('../sources/propers');
const LIC_REPEAT_PATTERNS = require('../../variable-sources/lic-repeat-patterns.json');
const { buildDismissalSpec }                      = require('../sources/dismissal-spec');
const { serviceSetFor }                           = require('../sources/calendar');
const { applyServiceSet }                         = require('./service-set');

const { applyYouYour } = require('./pronouns');

/**
 * Core assembly function. Returns { blocks, calendarEntry, serviceTitle, tone }
 * or null if no calendar entry exists for the date.
 * Throws on assembly error.
 */
function assembleForDate(date, pronoun, entryOverride, vespersFixedBase, sources, style = 'new', opts = {}) {
  // opts.rubrics reaches getCalendarEntry so the parish's Litya policy can be
  // applied to the entry itself (see applyLityaPolicy in sources/calendar.js).
  const calendarEntry = entryOverride || getCalendarEntry(date, style, { rubrics: opts.rubrics });
  if (!calendarEntry) return null;
  // opts.stack — the active translation / parish overlay id. The propers
  // tables (Pentecostarion Sunday stichera, Great Feast aposticha verses, the
  // Menaion aposticha table) are read through its overlays (GL-141); omitted,
  // they are the base files.
  const { PENTECOSTARION_SUNDAY_OVERRIDES, GREAT_FEAST_VARIANTS, MENAION_APOSTICHA_VERSES } = propersFor(opts.stack);
  const vespersFixed = vespersFixedBase;

  const dbSource = buildDbSource(date, pronoun);

  // For Old Style, the Menaion injection consults the Julian (M, D) — the
  // saint's commemoration date on the Julian calendar, not the civil date.
  function adjustedMD() {
    const [y, m, d] = date.split('-').map(Number);
    const civil = new Date(Date.UTC(y, m - 1, d));
    const adj   = fixedFeastDate(civil, style);
    return [adj.getUTCMonth() + 1, adj.getUTCDate()];
  }

  // The translation label for a stored row. Hoisted to function scope because
  // the Pentecostarion-Sunday override projects Menaion hymns well before the
  // main injection block does.
  const provOf = (dbSrc) => TRANSLATION_LABEL[translationFamily(dbSrc)] || null;

  let menaionOverride = sources.menaion;

  // ── Pentecostarion Sunday vespers override: inject LIC stichera from JSON ─
  // PENTECOSTARION_SUNDAY_OVERRIDES[N].vespers.lordICall replaces DB-sourced
  // slots so the assembler emits the correct feast idiomela + Tone 8 doxastichon
  // instead of falling through to Menaion (May 31 = Hermias, etc.).
  {
    const [yy, mo, dd] = date.split('-').map(Number);
    const dObj = new Date(Date.UTC(yy, mo - 1, dd));
    const pa = calculatePascha(yy);
    const dsp = Math.round((dObj - pa) / (24 * 60 * 60 * 1000));
    const pentLic = PENTECOSTARION_SUNDAY_OVERRIDES[dsp]?.vespers?.lordICall;
    if (pentLic && Array.isArray(pentLic.stichera) && calendarEntry.vespers?.lordICall) {
      const stichera = pentLic.stichera;
      const dox      = pentLic.doxastichon;
      const total    = stichera.length;
      const verses   = Array.from({ length: total }, (_, i) => total - i);
      const lic      = calendarEntry.vespers.lordICall;
      const provLabel = 'OCA';
      lic.tone        = stichera[0].tone;
      lic.totalStichera = total;
      lic.slots = [{
        verses, count: total,
        source: 'menaion', provenance: provLabel,
        key:    `auto.${date}.lordICall`,
        tone:   stichera[0].tone,
        label:  'Stichera of Pentecost',
      }];
      lic.glory = dox ? {
        source: 'menaion', provenance: provLabel,
        key:    `auto.${date}.lordICall.glory`,
        tone:   dox.tone,
        label:  dox.label || 'Glory… Now and ever…',
        combinesGloryNow: true,
      } : null;
      lic.now = null;
      // Suppress generic Menaion injection (which would pull May-31 Hermias).
      calendarEntry.vespers.isPentecostarionSunday = true;
      const autoSlot = { lordICall: { hymns: stichera.map(s => (withSrcOf({ text: s.text, tone: s.tone, label: s.label, commemorationId: s.commemorationId, provenance: provOf(s.dbSource) }, s))) } };
      if (dox) autoSlot.lordICall.glory = withSrcOf({ text: dox.text, tone: dox.tone, label: dox.label }, dox);
      menaionOverride = { ...sources.menaion, auto: { ...(sources.menaion.auto || {}), [date]: autoSlot } };
    }
  }
  // 'greatLent' included so great feasts that fall in Lent (Annunciation, Meeting)
  // still get their menaion stichera injected; regular Lenten weekdays are protected
  // by hasTriodionContent (their slots already carry source:'db' Triodion content).
  const injectSeasons = ['ordinaryTime', 'pentecostarion', 'preLenten', 'greatLent'];
  const isGreatVespers      = calendarEntry.vespers?.serviceType === 'greatVespers' ||
                              calendarEntry.vespers?.serviceType === 'all-night-vigil';
  // "Saturday injection" means the Vespers spec leads with an Octoechos slot
  // from the Saturday-evening part of the book (`<tone>.saturday.vespers.
  // lordICall.<set>`) that the Menaion stichera should be split alongside
  // (not replaced wholesale). That is:
  //   - Sunday Great Vespers (Sat-eve service entering Sunday) — `.resurrectional`
  //   - Lenten Soul Saturdays — `.martyrs`, with the departed Glory
  // Lenten Sundays use db/triodion sources and fall out here as before.
  //
  // Decided by the slot's KEY, not by the day. It used to be `dayOfWeek in
  // {saturday, sunday}` + any Octoechos slot, which also matched an ordinary
  // liturgical Saturday (Friday evening) once that became a weekday spec: the
  // weekday generator leads with a plain `<tone>.<eve>.vespers.lordICall` slot,
  // so it would take the Sunday split and skip the weekday Theotokion and
  // Aposticha branches below. Found 2026-11-29.
  const isSaturdayInjection = calendarEntry.vespers?.lordICall?.slots?.[0]?.source === 'octoechos'
    && /^tone\d\.saturday\.vespers\.lordICall\.\w+$/.test(
         calendarEntry.vespers.lordICall.slots[0].key || '');
  const isWeekdayInjection  = !isSaturdayInjection;
  // Skip Menaion injection when the service already has complete Triodion content
  // (lordICall slots are DB-sourced, meaning a special observance like Meatfare Saturday)
  // Also skip for Pentecostarion Sundays — they use only Octoechos + Pentecostarion texts
  const hasTriodionContent = calendarEntry.vespers?.lordICall?.slots?.some(s => s.source === 'db');
  const isPentSundayVespers = calendarEntry.vespers?.isPentecostarionSunday;
  if (calendarEntry._meta?.generated && injectSeasons.includes(calendarEntry.liturgicalContext?.season) && !hasTriodionContent && !isPentSundayVespers) {
    const [mm, dd] = adjustedMD();
    // opts carries the parish rubrics, which may include menaionOverrides —
    // the one seam where a parish's own sticheron replaces a Menaion row.
    // `weekday` lets a movable commemoration stored on a fixed month-day (the
    // Sunday of the Forefathers) land on the Sunday it actually falls on.
    // `date` serves the year's Triodion / Pentecostarion rows (pascha_offset)
    // on their own day and not on the month-day they were scraped on. When the
    // generated spec already sings that day's troparion from the Triodion, a
    // pascha-keyed row with nothing else to give (Lazarus Saturday) steps out:
    // injecting it sang "By raising Lazarus…" twice and named the Raising of
    // Lazarus among the saints at the dismissal. See getMenaionRanked.
    const triodionTroparion = (calendarEntry.vespers?.troparia?.slots || [])
      .some(s => s.source === 'triodion');
    const ranked = getMenaionRanked(mm, dd, {
      ...opts, weekday: calendarEntry.dayOfWeek, date, paschalTroparionSung: triodionTroparion,
    });
    // Orthocal-aware principal override: when our stichera-rich default
    // disagrees with OCA's canonical principal (e.g. Apostle Mark Apr 25,
    // Spyridon Dec 12), rebind to the orthocal-listed saint. Conservative
    // guard inside the picker keeps deliberate OCA-cycle picks intact
    // (Mary of Egypt Apr 1). See server-lib/sources/menaion-principal.js.
    const orthocalData = loadOrthocalForDate(date);
    let primary = ranked?.notable?.length
      ? pickPrincipalByOrthocalOrder(ranked.notable, orthocalData, ranked.principal)
      : (ranked?.principal ?? null);
    // Path-A: hand-curated per-date override for afterfeast/forefeast days where
    // the moveable-cycle pick buries a co-commemorated great saint the parish
    // elevates (search the full enriched pool so a saint with no troparion in
    // `notable` is still reachable). See menaion-principal.js PRINCIPAL_OVERRIDES.
    primary = applyPrincipalOverride(mm, dd, ranked?.all, primary, opts.rubrics?.principalOverrides);
    // The parish's patron leads on his own feast (feast windows excepted).
    primary = applyTemplePrincipal(mm, dd, ranked?.all, primary, opts.rubrics?.temple);

    // When the picker rebound principal away from sticheraComm, prefer the
    // new principal's own stichera (if any). Otherwise the general-menaion
    // fallback below kicks in by saint_type.
    const pickerSwappedAway = primary && ranked?.sticheraComm && primary.id !== ranked.sticheraComm.id;
    let sticheraData;

    // Multi-saint Sunday Great Vespers: when more than one commemoration has its
    // own proper LIC stichera (e.g. Proclus & Hilary + Michael of Maleinus on
    // July 12), render each saint's stichera in calendar order and take the Glory
    // doxastikon from whichever saint supplies one (the elevated saint). The
    // resurrectional count auto-shrinks to fill the remaining verse slots.
    const multiSaintSunday = calendarEntry.dayOfWeek === 'sunday' && isGreatVespers && isSaturdayInjection;
    const licSticheraComms = multiSaintSunday
      ? (ranked?.all || []).filter(c =>
          c.saint_type !== 'theotokos' && c.saint_type !== 'icon' &&
          (c.stichera || []).some(s => s.section === 'lordICall' && s.order >= 1))
      : [];

    if (licSticheraComms.length > 1) {
      const combined = [];
      let n = 1, glory = null;
      for (const c of licSticheraComms) {
        const own = (c.stichera || [])
          .filter(s => s.section === 'lordICall')
          .sort((a, b) => a.order - b.order);
        for (const s of own) {
          // `commemorationId` travels with the Glory for the same reason it
          // travels with the numbered stichera: on a multi-saint Sunday the
          // doxastikon can belong to a different saint than the principal, and
          // the slot label has to follow the TEXT rather than the ranking.
          if (s.order === 0) { if (!glory) glory = { ...s, label: s.label || c.title, commemorationId: c.id }; }
          // order<0 is the Now-and-ever slot, not a numbered sticheron. Renumbering
          // it into the run cost the saint a slot — 8-09 sang the Afterfeast's
          // "In Thy goodness" as a numbered sticheron and dropped St. Herman's
          // third Tone-8 sticheron off the end.
          // `commemorationId` travels with the row so the assembler can tell a
          // merged multi-saint slot by STRUCTURE rather than by parsing the
          // label string — see the mixedSlots note in vespers-parts/lord-i-call.js.
          else if (s.order >= 1) combined.push({ ...s, order: n++, label: s.label || c.title, commemorationId: c.id });
        }
      }
      // The Forefathers' doxastikon yields the Glory to a saint whose stichera
      // are also sung (OCA order 2026-1213: "Glory… St. Herman, Tone 5"). The
      // calendar-order pick above took the first comm's, which is the Sunday's.
      if (glory && movableEntry(licSticheraComms.find(c => c.id === glory.commemorationId)?.title)?.saintTakesGlory) {
        for (const c of licSticheraComms) {
          if (c.id === glory.commemorationId) continue;
          const g = (c.stichera || []).find(s => s.section === 'lordICall' && s.order === 0);
          if (g) { glory = { ...g, label: g.label || c.title, commemorationId: c.id }; break; }
        }
      }
      if (glory) combined.unshift({ ...glory, order: 0 });
      // Carry the principal saint's aposticha (Glory doxastikon + its own
      // Theotokion) into the combined set so the aposticha injection below can
      // sing the saint's "Glory…" on multi-saint Sundays. Without this the
      // aposticha collapses to a bare resurrectional Theotokion — surfaced
      // 2026-07-25 auditing 7-26 (St. Jacob Netsvetov). The LIC selection above
      // filters by section==='lordICall', so these rows never affect the blend.
      let principalAposticha = (primary.stichera || []).filter(s => s.section === 'aposticha');
      // Same yielding at the Aposticha: the saint's doxastikon takes "Glory…",
      // and the Forefathers' own Glory steps down to "Now and ever…" in place
      // of their Theotokion — "Now and ever… Forefathers, Tone 3 (from the
      // 'Glory' of the Aposticha)", OCA order 2026-1213.
      if (movableEntry(primary.title)?.saintTakesGlory) {
        const donor = licSticheraComms.find(c => c.id !== primary.id
          && (c.stichera || []).some(s => s.section === 'aposticha' && s.order === 0));
        const ownGlory = principalAposticha.find(s => s.order === 0);
        if (donor) {
          const saintGlory = donor.stichera.find(s => s.section === 'aposticha' && s.order === 0);
          principalAposticha = [
            ...principalAposticha.filter(s => s.order !== 0 && s.order !== -1),
            { ...saintGlory, commemorationId: donor.id },
            ...(ownGlory ? [{ ...ownGlory, order: -1, commemorationId: primary.id }] : []),
          ];
        }
      }
      combined.push(...principalAposticha);
      sticheraData = [{ id: primary.id, title: primary.title, rank: primary.rank, stichera: combined }];
    } else if (pickerSwappedAway) {
      // A principal with no stichera of its own AND no General-Menaion category
      // used to leave Lord-I-Call verses 3-1 bare with no Glory or Now. Keep the
      // day's stichera commemoration as the donor instead — its own hymns,
      // under its own name (sticheraLabel below). 9-24: the Synaxis of Alaska
      // leads (PRINCIPAL_OVERRIDES) but has no stichera yet; Thecla's are sung,
      // which the OCA order permits ("sung whenever the Superior wishes").
      // Found 2026-09-23.
      sticheraData = primary.hasStichera
        ? [{ id: primary.id, title: primary.title, rank: primary.rank, stichera: primary.stichera }]
        : (!primary.saint_type && ranked?.sticheraComm)
          ? [{ id: ranked.sticheraComm.id, title: ranked.sticheraComm.title,
               rank: ranked.sticheraComm.rank, stichera: ranked.sticheraComm.stichera }]
          : null;
    } else {
      sticheraData = ranked?.sticheraComm
        ? [{ id: ranked.sticheraComm.id, title: ranked.sticheraComm.title,
             rank: ranked.sticheraComm.rank, stichera: ranked.sticheraComm.stichera }]
        : null;
    }

    // A leavetaking with no stichera of its own sings its FEAST's, never the
    // General Menaion's generic set: 8-23 rendered "(name of the event/Icon)"
    // hymns and a Tone-6 Glory where OCA order 2026-0823 appoints the
    // Dormition's own, Tone 1 (audit D24). The rows keep the leavetaking's
    // title, so the slot is labelled for the day being kept.
    // See getLeavetakingFeastStichera in sources/menaion.js.
    if (!sticheraData && primary) {
      const feastSet = getLeavetakingFeastStichera(...adjustedMD(), primary, opts);
      if (feastSet) {
        // `repeatsFeast`: these are the feast's stichera, which the feast
        // itself sings more than once each — the Lord-I-Call split below may
        // double them to the order's count (GL-006).
        sticheraData = [{ id: primary.id, title: primary.title,
          rank: primary.rank, stichera: feastSet.stichera, repeatsFeast: true }];
      }
    }

    // General Menaion fallback: when no day-specific stichera exist,
    // use generic texts for this saint's category
    if (!sticheraData && primary?.saint_type) {
      const gmTexts = getGeneralMenaionTexts(primary.saint_type, primary.title, primary.id);
      if (gmTexts) {
        // `generalMenaion`: the set is the book's generic one for the saint's
        // type, not the saint's own (GL-137 rulings below read it).
        sticheraData = [{ id: primary.id, title: primary.title,
          rank: primary.rank, stichera: gmTexts, generalMenaion: true }];
      }
    }

    // A parish may keep the ordinary weekday service on a day whose feast
    // window has its own (`windowOwnService` below): the Octoechos stichera and
    // Theotokion at Lord I Call and the Octoechos Aposticha, with only the
    // SAINT's stichera from the Menaion. The window's rows ("the forefeast":
    // stichera, both Glorys, the Aposticha) are not sung, so they leave the set
    // here and the ordinary 3 + 3 weekday split below does the rest.
    // Parish rubric vespers.weekdayOctoechosOn, per M-D. St John of Damascus,
    // Tyler on the Eve of the Nativity: sung 2026-12-23, packet 2026-12-17.
    const keepsWeekdayOctoechos = isWeekdayInjection && !isGreatVespers
      && calendarEntry.vespers?.serviceType === 'dailyVespers'
      && Array.isArray(opts.rubrics?.vespers?.weekdayOctoechosOn)
      && opts.rubrics.vespers.weekdayOctoechosOn.includes(adjustedMD().join('-'));
    if (keepsWeekdayOctoechos && sticheraData?.[0]) {
      // What is left is the saint's, though the rows are stored on the window's
      // commemoration: name the slot for the saint.
      const saint = feastWindowCoCommemorations(ranked?.all, primary, ...adjustedMD())[0];
      sticheraData = [{ ...sticheraData[0], title: saint?.title ?? sticheraData[0].title,
        stichera: sticheraData[0].stichera.filter(s => !/^the (fore|after)feast$/i.test(s.label || '')) }];
    }

    // Whose stichera these are — the principal's, except for the donor case above.
    const sticheraLabel = sticheraData?.[0]?.title ?? primary?.title;

    if (primary) {
      const troparion = primary.troparia.find(t => t.type === 'troparion');
      const autoSlot  = { troparion: withSrcOf({ text: troparion.text, tone: troparion.tone, label: primary.title }, troparion) };

      // Afterfeast/forefeast troparion for the Now-and-ever slot. When a saint
      // outranks the feast-cycle commemoration (so the feast is NOT the
      // principal), the Feast's troparion — not the resurrectional dismissal
      // Theotokion — takes "Now and ever…". Per the OCA order for 8-09:
      //   Resurrectional Troparion, Tone 1
      //   Glory… Troparion of St. Herman, Tone 7
      //   Now and ever… Troparion of the Feast, Tone 7
      // The row already carries the right text and tone; it was simply being
      // dropped because it is not the principal. Only fires when the two differ,
      // so ordinary afterfeast days (feast IS principal) are untouched.
      // A registered movable Sunday can name window rows the "Afterfeast of …"
      // test misses (`feastWindowTitle`): the Nativity's "Third Day of the
      // Nativity" on Sunday 2026-12-27 (order 2026-1227, Great Vespers alone:
      // "Resurrectional / Glory… Righteous Ones / Now and ever… Feast").
      const movableWindow = movableEntry(primary.title)?.feastWindowTitle;
      const feastCycleComm = (ranked?.notable || []).find(
        c => c.id !== primary.id && (FEAST_CYCLE_TITLE.test(c.title || '')
          || !!movableWindow?.test(c.title || '')));
      const feastCycleTrop = feastCycleComm?.troparia?.find(t => t.type === 'troparion');

      // ...but only a GREAT Feast's window claims "Now and ever…". A lesser
      // feast's window takes the GLORY instead, ahead of the day's saint, and
      // the resurrectional dismissal Theotokion still closes. The OCA order for
      // 2026-08-30 — inside the Afterfeast of the Beheading of the Forerunner,
      // which is not one of the Twelve — prints Great Vespers as:
      //   Resurrectional Troparion, Tone 4
      //   Glory… Troparion of the Forerunner, Tone 2
      //   Now and ever… Resurrectional Dismissal Theotokion, Tone 2
      // The Saints' troparion is not sung here at all; it appears at Matins and
      // the Liturgy, where more than one saint hymn is printed.
      const windowTakesNow = feastCycleTrop
        && (windowClaimsNowAndEver(feastCycleComm.title)
            || !!movableWindow?.test(feastCycleComm.title || ''));
      const windowTakesGlory = feastCycleTrop && !windowTakesNow;

      if (windowTakesNow) {
        autoSlot.feastTroparion = withSrcOf({
          text:  feastCycleTrop.text,
          tone:  feastCycleTrop.tone,
          label: feastCycleComm.title,
        }, feastCycleTrop);
      }
      if (windowTakesGlory) {
        autoSlot.troparion = withSrcOf({
          text:  feastCycleTrop.text,
          tone:  feastCycleTrop.tone,
          label: feastCycleComm.title,
        }, feastCycleTrop);
      }

      // The mirror case: the window IS the principal, and a co-commemoration
      // the picker would never elevate still owns the Glory — the Founding of
      // the Church inside the Forefeast of the Cross (OCA order 2026-0913:
      // "Resurrectional Troparion / Glory… Founding / Now and ever…
      // Forefeast"), St Tikhon inside the Transfiguration leavetaking. Same
      // shared map the Liturgy uses; `vespersTroparion` is decided per entry
      // (a simple saint yields on 9-21). Only a Great Feast's window steps to
      // "Now and ever…"; a lesser window would keep its Glory.
      //
      // With no co-commemoration the window still steps to "Now and ever…"
      // and takes the Glory with it. Measured across the 30 feast-window
      // Sunday orders in reference/orders/ (2022-2026): every Great-Feast
      // window sings at "Now and ever…"; the four with no saint at the Glory
      // (2022-0814, 2023-0108, 2023-0205, 2024-0114, and 2026-0823) print
      // "Glory… now and ever… Troparion of the Feast". We were singing the
      // window at the Glory and the dismissal Theotokion at Now on all five
      // 2026 dates (1-03, 8-15, 8-22, 9-19, 11-21 eves). Which SAINT takes the
      // Glory on the other dates is not derivable from the orders (Micah is
      // dropped on 2022-0814, Dometius sings on 2022-0807), so that half is
      // tracked by D21, not guessed.
      let windowCombinesGloryNow = false;
      if (windowClaimsNowAndEver(primary.title)) {
        const [mo, dy] = adjustedMD();
        const co = feastWindowCoCommemorations(ranked?.all, primary, mo, dy)
          .find(c => c.vespersTroparion && c.troparia?.some(t => t.type === 'troparion'));
        const coTrop = co?.troparia.find(t => t.type === 'troparion');
        autoSlot.feastTroparion = { ...autoSlot.troparion };
        if (coTrop) {
          autoSlot.troparion = withSrcOf({ text: coTrop.text, tone: coTrop.tone, label: co.title }, coTrop);
        } else {
          windowCombinesGloryNow = true;
        }
      } else if (movableEntry(primary.title)?.claimsNowAndEver) {
        // The Forefathers' troparion holds "Now and ever…" in every order in
        // reference/orders/: alone it is "Glory… now and ever… Troparion of the
        // Forefathers" (2022-1211, 2023-1217, 2024-1215, 2025-1214); beside a
        // saint whose stichera are sung it is "Glory… St. Herman / Now and
        // ever… Forefathers" (2026-1213). We sang it at the Glory and closed
        // with the dismissal Theotokion. The saint is one whose own stichera
        // this service sings — a lesser saint the order brackets is not.
        const co = licSticheraComms.find(c => c.id !== primary.id
          && c.troparia?.some(t => t.type === 'troparion'));
        const coTrop = co?.troparia.find(t => t.type === 'troparion');
        autoSlot.feastTroparion = { ...autoSlot.troparion };
        if (coTrop) {
          autoSlot.troparion = withSrcOf({ text: coTrop.text, tone: coTrop.tone, label: co.title }, coTrop);
        } else {
          windowCombinesGloryNow = true;
        }
      }

      // Whatever ends up at the Glory drives the label, and the tone the
      // dismissal Theotokion is re-keyed to ("Богородичен по гласу Славы").
      const gloryTone  = autoSlot.troparion.tone;
      const gloryLabel = autoSlot.troparion.label;

      // The translation label shown for this day's Menaion hymns.
      //
      // This read only the FIRST row and mapped anything that was not stSergius
      // to 'OCA', so all 1,052 lambertsen rows and 353 raphaela rows displayed
      // as OCA. Now every row is consulted: when they agree the slot carries
      // that label, and when they DISAGREE the slot carries null so the
      // per-hymn `provenance` set below wins — the renderers resolve
      // `slot.provenance || hymn.provenance`, so a null slot label is how a
      // mixed slot reports each hymn honestly.
      const dayFamilies = new Set(
        (sticheraData?.[0]?.stichera || []).map(s => translationFamily(s.dbSource)));
      let menaionProvenance = dayFamilies.size === 1
        ? (TRANSLATION_LABEL[[...dayFamilies][0]] || null)
        : null;

      // Great Feast all-night-vigil: up to 8 stichera (unique hymns repeat to fill slots)
      // Sunday Great Vespers: cap Menaion at 6 — a principal-feast Sunday (e.g. Synaxis
      //   of NA Saints) claims up to 6 of 10 slots (OCA pattern: 4 res + 6 feast).
      //   Ordinary Sundays whose principal has only 3-4 stichera leave the rest to
      //   Octoechos resurrectional (data ships 6 per tone, so a 7th slot may repeat
      //   sticheron #1 — see project-sunday-great-vespers-ordinary-time).
      // Saturday Great Vespers: up to 6; Daily Vespers: up to 3
      const isVigilFeast    = calendarEntry.vespers?.serviceType === 'all-night-vigil';
      // A weekday a jurisdiction's calendar layer lifts to a Vigil keeps its
      // own Menaion, the OCA's six-stichera saint (sources/calendar.js
      // `weekdayOctoechos`, GL-090): its Theotokia stay the weekday's.
      const weekdayTheotokia = (!isGreatVespers && !isVigilFeast)
        || (isVigilFeast && calendarEntry.vespers?.weekdayOctoechos === true);
      const isSundayGreatVespers = calendarEntry.dayOfWeek === 'sunday' && isGreatVespers && isSaturdayInjection;
      // ...unless the order appoints MORE than 6 to the Menaion. 2026-12-13
      // appoints "3 stichera of the Resurrection, 4 … of the Forefathers, 3 …
      // of St. Herman": the cap sliced the merged 4+6 to 6 before the
      // appointed-count trim below could keep 7, so Herman lost his third and
      // the Resurrection took 4. The trim still decides WHICH seven.
      const orderMenaionCount = (isSundayGreatVespers
        && (calendarEntry.vespers?.lordICall?.totalStichera || 0) === 10)
        ? (n => (n == null ? null : 10 - n))(appointedResurrectionCount(date))
        : null;
      // A weekday inside a Great Feast's window whose own Menaion service is
      // declared (menaion-aposticha-verses.json `ownWeekdayService`) sings it
      // whole: 6 Menaion stichera at Lord I Call and the Menaion Aposticha, no
      // Octoechos. OCA texts 2024-12-20, -21, -23: "3 Forefeast + 3 saint",
      // and the Forefeast's Aposticha with the Habakkuk verses. Daily Vespers
      // only — a Saturday evening keeps the Resurrection, a vigil its own shape.
      const windowOwnService = isWeekdayInjection && !isGreatVespers && !isVigilFeast
        && !keepsWeekdayOctoechos
        && calendarEntry.vespers?.serviceType === 'dailyVespers'
        && MENAION_APOSTICHA_VERSES[adjustedMD().join('-')]?.ownWeekdayService === true;
      // `alternative-set` rows are a SECOND set the Menaion offers in place of the
      // first ("And 3 Stichera, the composition of Anatolius, in Tone II"), not
      // extra slots. Counting them squeezes the resurrectional slot — 8-02 Stephen
      // rendered 6 Octoechos + 4 Menaion instead of the rubric's 7 + 3.
      const licRows = sticheraData?.[0]?.stichera.filter(
        // A Stavrotheotokion is an ALTERNATIVE for the Now-and-ever slot on
        // Wed/Fri, never a numbered sticheron. The corpus keeps 75 of 79 at
        // order=-1, but four commemorations hold one at a numbered order, where
        // it was being sung as an ordinary sticheron — 4-26 rendered "Upon
        // beholding Thee, the Lamb and Shepherd, upon the Cross" as its fourth
        // hymn. Excluded here rather than re-keyed, so the row stays available
        // to the Now-and-ever branches that look for it. Found 2026-08-29 (N1).
        s => s.section === 'lordICall' && s.order >= 1
          && s.groupRole !== 'alternative-set' && s.groupRole !== 'stavrotheotokion'
      ) ?? [];
      // The Octoechos/Menaion split of weekday Daily Vespers (the branch below
      // that splits 6 verses between the two). OCA: 3 + 3, the Menaion capped
      // at 3. `lordICall.dailyMenaionUpToSix` (Antiochian practice, GL-075:
      // "the Octoechos drops out when the saint has enough"): when the day's
      // Menaion holds six stichera, all six are the Menaion's and the
      // Octoechos sings none. With fewer the split stays 3 + 3: a 4 + 2 or
      // 5 + 1 split would follow how many rows the database happens to hold,
      // and no source appoints one.
      const isDailyOctoechosSplit = isWeekdayInjection && !isGreatVespers && !windowOwnService
        && calendarEntry.vespers?.lordICall?.slots?.[0]?.source === 'octoechos';
      const dailyMenaionMax = (isDailyOctoechosSplit && licRows.length >= 6
        && opts.rubrics?.lordICall?.dailyMenaionUpToSix) ? 6 : 3;
      const maxLicStichera  = isVigilFeast       ? 8
                            : isSundayGreatVespers ? Math.max(6, orderMenaionCount ?? 0)
                            : isGreatVespers     ? 6
                            : isSaturdayInjection ? 6
                            : windowOwnService   ? 6
                            : dailyMenaionMax;
      let licStichera = licRows.slice(0, maxLicStichera);
      const licGlory = sticheraData?.[0]?.stichera.find(
        s => s.section === 'lordICall' && s.order === 0
      ) ?? null;

      if (licStichera.length > 0) {
        const lic = calendarEntry.vespers.lordICall;

        if (isSaturdayInjection && !calendarEntry.liturgicalContext?.greatFeast && !isVigilFeast) {
          // Sat/Sun Great Vespers: split verses between resurrectional Octoechos and Menaion.
          // Total = the spec's totalStichera (6 for Saturday, 10 for Sunday).
          // licNoLeadingRepeat caps the resurrectional slot at however many DISTINCT
          // stichera the week's tone actually publishes, rather than doubling the
          // first to pad the count. A tone with the full 7 (e.g. Tone 5) then yields
          // the standard 10 with no repeat; a 6-count tone yields 9.
          let totalStichera         = calendarEntry.vespers.lordICall.totalStichera || 6;

          // The OCA Obikhod ships only 6 numbered resurrectional stichera per tone,
          // one short of the canonical 7. In SOME tones the resurrectional
          // doxastichon is itself a plain sticheron, and when the Menaion claims
          // the Glory it is sung as the 7th numbered one rather than dropped —
          // Tone 8 verified against the Tyler choir booklet for 8-02. Most tones'
          // doxastika are framed for the Glory slot instead (Tone 3: "we offer our
          // evening song") and must NOT be promoted, so this is opt-in per tone via
          // `_alsoNumberedSticheron` rather than inferred. See
          // features/lic-no-leading-repeat.md.
          // ── The Menaion count comes from the published OCA order ──────────
          // It used to be "the Menaion takes however many sticheron rows the
          // database happens to hold, and the Resurrection gets the remainder"
          // (see menaionCount below). On a Sunday carrying a second
          // stichera-bearing commemoration that silently demoted the
          // Resurrection: 2026-10-04 rendered 4 + 6 — four of Hierotheus and
          // two of Ven. Paul the Simple, whom the order does not sing at all —
          // where the order appoints 7 + 3. Heard in church on 2026-10-03 with
          // six of the ten stichera wrong; `audit:date` was 0/0/0 on it.
          //
          // Saint RANK cannot decide this and both candidates were tested and
          // rejected (D21): `commemorations.rank` is NULL for all 2,638 rows,
          // and orthocal's feast_level gives 07-12 Proclus (correctly 4+6) and
          // 10-25 Marcian (should be 7+3) the same level 0. The order states
          // the count per date and DOES separate them.
          //
          // Only the MENAION count is appointed here. How many resurrectional
          // stichera fill the rest stays with the logic below, so a parish
          // running licNoLeadingRepeat still gets its 9 rather than a doubled
          // first sticheron — Tone 1 publishes only 6 distinct.
          const appointedRes = (calendarEntry.dayOfWeek === 'sunday' && totalStichera === 10)
            ? appointedResurrectionCount(date)
            : null;
          if (appointedRes != null) {
            const appointedMenaion = Math.max(0, totalStichera - appointedRes);
            if (licStichera.length > appointedMenaion) {
              // Keep the PRINCIPAL's own stichera. The multi-saint merge above
              // concatenates in calendar order, so a plain slice would be at
              // the mercy of which commemoration happens to sort first.
              const principalId = primary?.id ?? null;
              licStichera = [...licStichera]
                .sort((a, b) => (a.commemorationId === principalId ? 0 : 1)
                              - (b.commemorationId === principalId ? 0 : 1))
                .slice(0, appointedMenaion)
                .sort((a, b) => a.order - b.order);
            } else if (licStichera.length < appointedMenaion && sticheraData?.[0]?.repeatsFeast) {
              // A leavetaking sings its FEAST's stichera, and the feast has
              // fewer rows than the order appoints: the Dormition holds 3,
              // order 2026-0823 appoints "4 stichera of the Resurrection, Tone 3
              // / 6 stichera of the Feast, Tone 1". With 3 the Resurrection took
              // the other 7 (its first sticheron printed twice) — GL-006.
              // The book doubles each feast sticheron IN PLACE, "(Repeat: …)"
              // on the next verse: OCA texts 2024-01-14 (Leavetaking of the
              // Theophany, order "6 stichera of the Feast") and 2025-09-21
              // (Sunday after the Exaltation, order "6 stichera of the Feast")
              // both print 3 feast stichera as A A B B C C on verses 6–1
              // (reference/scrape/ in the main checkout).
              //
              // Scoped to a leavetaking's feast set on purpose. A saint with
              // fewer rows than the order (06-28 Cyrus & John, 08-02 Stephen,
              // 09-06 Colossae) is NOT doubled: 08-02's 4th is an alternative-
              // set sticheron and the Tyler booklet sings 7 + 3 (see
              // `alternative-set` above), so which hymn fills the gap there is
              // a source question, not a repeat rule.
              const need = appointedMenaion - licStichera.length;
              const filled = [];
              licStichera.forEach((s, i) => {
                filled.push(s);
                if (i < need) filled.push({ ...s });   // repeat adjacent to its original
              });
              licStichera = filled;
            }
          }

          const resKey   = calendarEntry.vespers.lordICall.slots?.[0]?.key;
          const resNode  = resKey
            ? resKey.split('.').reduce((a, p) => (a ? a[p] : undefined), sources.octoechos)
            : null;
          const octoGlory = resKey
            ? resKey.split('.').slice(0, -1)
                .reduce((a, p) => (a ? a[p] : undefined), sources.octoechos)?.glory
            : null;
          // Promote it when the Menaion claims the Glory (Tone 4, 10-24) — OR
          // when the order itself appoints more Resurrection stichera than the
          // tone's numbered ones, with no saint's Glory at all. 2026-11-29
          // (Tone 1, Paramon) appoints "7 stichera of the Resurrection … 3
          // stichera of St. Paramon … Glory… now and ever… Dogmatic Theotokion":
          // the 7th is this text, sung numbered, and nothing is sung at Glory
          // but the Dogmatikon. Without this the text sang at Glory as a
          // doxastichon and the Resurrection ran 6 (Tyler packet 11.28.26).
          //
          // A General Menaion fallback saint with no Glory of his own takes the
          // same shape with or without an order for the date (ruling, Ryan
          // 2026-12-22, GL-137): 7 Resurrection + 3 of the saint, then one
          // "Glory… now and ever…" + the Dogmatikon. Without it, a no-order
          // date (2026-01-24, Tone 8) doubled the first Resurrection sticheron
          // and sang the doxastichon at Glory.
          const publishedRes = Array.isArray(resNode?.hymns) ? resNode.hymns.length : 6;
          const orderWantsSeventh = appointedRes != null && appointedRes > publishedRes;
          const gmWantsSeventh = sticheraData?.[0]?.generalMenaion === true && !licGlory;
          const displacedGlory =
            (octoGlory?.text && octoGlory._alsoNumberedSticheron && (licGlory || orderWantsSeventh || gmWantsSeventh))
              ? octoGlory : null;

          if (opts.rubrics?.lordICall?.noLeadingRepeat && totalStichera === 10) {
            const distinct = (Array.isArray(resNode?.hymns) ? resNode.hymns.length : 6)
                           + (displacedGlory ? 1 : 0);
            const desiredRes = totalStichera - licStichera.length;   // 10 − menaion
            const actualRes  = Math.min(desiredRes, distinct);       // cap: no doubling
            totalStichera    = actualRes + licStichera.length;       // 10 (Tone 5) or 9
            calendarEntry.vespers.lordICall.totalStichera = totalStichera;
          }
          const menaionCount        = licStichera.length;
          const resurrectionalCount = totalStichera - menaionCount;
          const allVerses           = Array.from({ length: totalStichera }, (_, i) => totalStichera - i);
          if (resurrectionalCount === 0) {
            lic.slots = [];
          } else {
            lic.slots[0].verses = allVerses.slice(0, resurrectionalCount);
            lic.slots[0].count  = resurrectionalCount;
            // Only hand the displaced doxastichon to the slot when the numbered
            // stichera alone can't fill it — otherwise the tone's own 6 suffice.
            const resHymns = Array.isArray(resNode?.hymns) ? resNode.hymns.length : 6;
            if (displacedGlory && resurrectionalCount > resHymns) {
              lic.slots[0].appendHymns = [displacedGlory];
              // Promoted with NO Menaion Glory: the generator put this same text
              // at Glory (ordinary-time.js, `lordICall.glory`) with the
              // Dogmatikon at Now. It is now numbered, so it must not ALSO sing
              // at Glory — Glory… now and ever… collapses onto the Dogmatikon,
              // the shape Tone 5 already has. Only when promoted, so a day that
              // keeps 6 is untouched.
              if (!licGlory && lic.glory?.source === 'octoechos'
                  && /\.lordICall\.glory$/.test(lic.glory.key || '') && lic.now) {
                lic.glory = { ...lic.now, combinesGloryNow: true };
                lic.now   = null;
              }
            } else if (gmWantsSeventh && /\.lordICall\.glory$/.test(lic.glory?.key || '')) {
              // A General Menaion fallback with no Glory collapses the same way
              // in EVERY tone (GL-137 ruling): the orders print "Glory… now and
              // ever… Dogmatic Theotokion" for such a Sunday in tones whose
              // doxastichon cannot be numbered too (Tone 6: orders 2023-0723,
              // 2024-1201; Tone 3: 2024-1110). The count stays the engine's
              // there (above): OCA's chant books print 6 Resurrection stichera.
              lic.glory = { ...lic.now, combinesGloryNow: true };
              lic.now   = null;
            }
          }
          lic.slots.push({
            verses: allVerses.slice(resurrectionalCount),
            count:  menaionCount,
            source: 'menaion', provenance: menaionProvenance,
            key:    `auto.${date}.lordICall`,
            tone:   licStichera[0].tone,
            label:  sticheraLabel,
          });
        } else if (isVigilFeast && licStichera.length < 8) {
          // All-Night Vigil: unique hymns repeat to fill 8 slots (e.g. 4 unique × 2)
          const totalSlots = lic.totalStichera || 8;
          const allVerses  = Array.from({ length: totalSlots }, (_, i) => totalSlots - i);
          lic.slots = [{
            verses: allVerses,
            count:  totalSlots,
            source: 'menaion', provenance: menaionProvenance,
            key:    `auto.${date}.lordICall`,
            tone:   licStichera[0].tone,
            label:  sticheraLabel,
          }];
          // Build hymns array with repeats to fill totalSlots.
          //
          // WHICH stichera repeat is printed in the book, not derivable: 9-08
          // publishes 6 idiomela for 8 stichoi and doubles the 3rd and 4th, so
          // the pattern is data (variable-sources/lic-repeat-patterns.json).
          // The previous `i % licStichera.length` fill appended repeats of
          // stichera 1 and 2 at the END, which pushed every hymn from stichos 5
          // down onto the wrong psalm verse. Found 2026-09-07 reviewing the
          // 9-08 vigil against OCA 2025-0908-texts-tt.docx.
          //
          // Fallback (no pattern authored) doubles the LEADING stichera in
          // place, so a repeat always sits adjacent to its original and the
          // sequence never goes backwards. See audit rule D20-vespers-lic-repeat-monotonic.
          const push = (s) => hymns.push(withSrcOf({ text: s.text, tone: s.tone, label: s.label, commemorationId: s.commemorationId, provenance: provOf(s.dbSource) }, s));
          const [pmm, pdd] = adjustedMD();
          const patternKey = `${String(pmm).padStart(2, '0')}-${String(pdd).padStart(2, '0')}`;
          const patternEntry = LIC_REPEAT_PATTERNS[patternKey];
          const pattern = patternEntry?.pattern;
          const hymns = [];
          const patternUsable = Array.isArray(pattern)
            && pattern.length === totalSlots
            && pattern.every(n => Number.isInteger(n) && n >= 1 && n <= licStichera.length);
          if (patternUsable) {
            for (const n of pattern) push(licStichera[n - 1]);
          } else {
            const extra = totalSlots - licStichera.length;
            for (let i = 0; i < licStichera.length; i++) {
              push(licStichera[i]);
              if (i < extra) push(licStichera[i]);   // double in place, not at the tail
            }
          }
          autoSlot.lordICall = { hymns };
        } else if (isWeekdayInjection && !isGreatVespers && !windowOwnService && lic.slots?.length > 0 && lic.slots[0].source === 'octoechos') {
          // Weekday Daily Vespers: split 6 stichera between Octoechos and Menaion
          // (the Menaion's share is capped by dailyMenaionMax above).
          const menaionCount    = Math.min(licStichera.length, dailyMenaionMax);
          const octoechosCount  = 6 - menaionCount;
          const allVerses       = [6, 5, 4, 3, 2, 1];
          lic.slots[0].verses   = allVerses.slice(0, octoechosCount);
          lic.slots[0].count    = octoechosCount;
          // The saints fill all six: the Octoechos slot sings nothing.
          if (octoechosCount === 0) lic.slots.shift();
          lic.slots.push({
            verses: allVerses.slice(octoechosCount),
            count:  menaionCount,
            source: 'menaion', provenance: menaionProvenance,
            key:    `auto.${date}.lordICall`,
            tone:   licStichera[0].tone,
            label:  sticheraLabel,
          });
        } else {
          // Great Vespers or Vigil with ≥8 unique stichera — all Menaion. Also a
          // window weekday's own service (`windowOwnService` above).
          const allVerses = isVigilFeast
            ? [8, 7, 6, 5, 4, 3, 2, 1].slice(0, licStichera.length)
            : [6, 5, 4, 3, 2, 1].slice(0, licStichera.length);
          lic.slots = [{
            verses: allVerses,
            count:  licStichera.length,
            source: 'menaion', provenance: menaionProvenance,
            key:    `auto.${date}.lordICall`,
            tone:   licStichera[0].tone,
            label:  sticheraLabel,
          }];
        }

        if (!autoSlot.lordICall) {
          autoSlot.lordICall = { hymns: licStichera.map(s => (withSrcOf({ text: s.text, tone: s.tone, label: s.label, commemorationId: s.commemorationId, provenance: provOf(s.dbSource) }, s))) };
        }

        if (licGlory) {
          // Combine Glory+Now into a single doxology ONLY when the spec has
          // no separate `now` slot (e.g. Tone 5 Saturday, where the dogmatikon
          // already absorbs the Glory). When the spec carries a distinct `now`
          // — the Theotokion-Dogmatikon of the week — the saint's doxastichon
          // goes under Glory and the Theotokion follows under Now and ever.
          // Otherwise we silently drop the Theotokion-Dogmatikon (OCA Sun
          // Great Vespers gap surfaced 2026-06-13 NA Saints audit).
          //
          // Weekday Daily Vespers ships `lic.now: null` from calendar-rules;
          // when a Menaion doxastichon is injected here, point `lic.now` at
          // the Octoechos LIC weekday Theotokion (sung-eve-keyed, week tone)
          // so the Glory/Now split renders correctly. Without this, every
          // weekday-saint Vespers collapses Glory+Now and drops the Theotokion.
          //
          // The Theotokion follows the tone of the Glory, not the week — the
          // same Slavic rubric the Aposticha branch below already applies.
          // 9-24 (Thecla, Tone 6 Glory, week Tone 7) sang a Tone 7 Now here and
          // a Tone 6 Now at the Aposticha of the same service. Mirrors that
          // branch: the Menaion's own order=-1 Theotokion first (a
          // Stavrotheotokion only on liturgical Wed/Fri), else the Octoechos
          // weekday Theotokion at the Glory tone (all 8×7 keys exist). Found
          // 2026-09-23.
          // A day whose Lord-I-Call Glory takes "Now and ever…" too, so no
          // Theotokion follows it (menaion-aposticha-verses.json
          // `licGloryClaimsNow`): the Eve of the Nativity, "Glory… Now and
          // ever… (of Christmas Eve) Tone 2" in Raphaela's December 24, the
          // parish's correction to its 2026-12-23 sheet (review D2).
          const licGloryClaimsNow =
            MENAION_APOSTICHA_VERSES[adjustedMD().join('-')]?.licGloryClaimsNow === true;
          if (!lic.now && isWeekdayInjection && weekdayTheotokia && !licGloryClaimsNow) {
            // Which tone the "Now and ever…" Theotokion takes. Both usages are
            // real and the comment on the aposticha branch below names them:
            // the calendar entry ships the Octoechos Theotokion in the WEEK's
            // tone, and the Slavic rubric re-keys it to the tone of the saint's
            // doxastichon. The Slavic reading is the default; a parish that
            // sings the week's tone sets lordICall.theotokionWeekTone.
            // St John of Damascus, Tyler: "not the tone of the glory verse on
            // LIC, even Wednesday" (choir director, 2026-10-02).
            const weekTone = calendarEntry.liturgicalContext?.tone;
            const nowTone  = opts.rubrics?.lordICall?.theotokionWeekTone
              ? (weekTone || licGlory.tone)
              : (licGlory.tone || weekTone);
            const eve     = VESPERS_SUNG_EVE[calendarEntry.dayOfWeek] || calendarEntry.dayOfWeek;
            const dow      = calendarEntry.dayOfWeek;
            const crossDay = dow === 'wednesday' || dow === 'friday';
            const licNowOwn = sticheraData?.[0]?.stichera.find(
              s => s.section === 'lordICall' && s.order === -1
                && (crossDay || s.groupRole !== 'stavrotheotokion')
            );
            if (licNowOwn) {
              lic.now = { source: 'menaion', provenance: provOf(licNowOwn.dbSource) || menaionProvenance, key: `auto.${date}.lordICall.now`, tone: licNowOwn.tone, label: 'Theotokion' };
              autoSlot.lordICall.now = withSrcOf({ text: licNowOwn.text, tone: licNowOwn.tone, label: licNowOwn.label }, licNowOwn);
            } else if (nowTone && eve) {
              lic.now = {
                source: 'octoechos',
                key:    `tone${nowTone}.${eve}.vespers.lordICall.theotokion`,
                tone:   nowTone,
                label:  'Theotokion',
              };
            }
          }
          // Saturday/Sunday Great Vespers ships the Theotokion-Dogmatikon in
          // `lic.glory` itself with combinesGloryNow, because with no saint's
          // doxastichon it absorbs both halves. When the Menaion DOES supply a
          // Glory, the dogmatikon has to step DOWN into the Now-and-ever — it
          // must not simply be overwritten. 9-06 (Archangel Michael at Colossae)
          // lost the Tone 5 "In the Red Sea of old" entirely, and the Michael
          // doxastichon was sung under a collapsed "Glory… now and ever".
          // Sibling of the weekday branch above; found 2026-09-05 against the
          // Tyler 09.05.26 Great Vespers booklet.
          // A movable Sunday inside a forefeast sings the Forefeast at "Now and
          // ever…", not the Dogmatikon: the Holy Fathers on 2024-12-22 and
          // 2026-12-20, "Glory… Fathers, Tone 6 / Now and ever… Forefeast, Tone
          // 6". Its own order=-1 row is present only on the days it applies
          // (movable-commemorations.js `forefeastFrom`); otherwise the
          // Dogmatikon stands, as 2022-12-18 prints it. The Saturday entry
          // usually ships the Dogmatikon in `lic.now` already, so this
          // replaces it rather than filling an empty slot.
          if (isSaturdayInjection && movableEntry(sticheraData?.[0]?.title)?.licNowFromOwnRow) {
            const own = sticheraData[0].stichera.find(
              s => s.section === 'lordICall' && s.order === -1 && s.groupRole !== 'stavrotheotokion');
            if (own) {
              lic.now = { source: 'menaion', provenance: provOf(own.dbSource) || menaionProvenance, key: `auto.${date}.lordICall.now`, tone: own.tone, label: 'Theotokion' };
              autoSlot.lordICall.now = withSrcOf({ text: own.text, tone: own.tone, label: own.label }, own);
            }
          }
          if (!lic.now && lic.glory?.combinesGloryNow && lic.glory.source === 'octoechos') {
            lic.now = { ...lic.glory, combinesGloryNow: false };
          }
          // A weekday Vigil / Great Vespers takes the Menaion's own Now too:
          // 10-1 is "Glory… St. Romanus, Tone 6 / Now and ever… Protection,
          // Tone 8" (OCA text, reference/scrape/2024-10-01.docx), but only the
          // Daily-Vespers branch above consulted order=-1, so the Vigil sang
          // Romanus under a collapsed "Glory… now and ever". Same
          // Stavrotheotokion rule. Found 2026-09-24 (Tyler 10.01.26 packet).
          if (!lic.now && isWeekdayInjection && (isGreatVespers || isVigilFeast)) {
            const dow = calendarEntry.dayOfWeek;
            const crossDay = dow === 'wednesday' || dow === 'friday';
            const own = sticheraData?.[0]?.stichera.find(
              s => s.section === 'lordICall' && s.order === -1
                && (crossDay || s.groupRole !== 'stavrotheotokion'));
            if (own) {
              lic.now = { source: 'menaion', provenance: provOf(own.dbSource) || menaionProvenance, key: `auto.${date}.lordICall.now`, tone: own.tone, label: 'Theotokion' };
              autoSlot.lordICall.now = withSrcOf({ text: own.text, tone: own.tone, label: own.label }, own);
            }
          }
          // The Glory slot used to take `sticheraLabel` unconditionally — the
          // PRINCIPAL's title. On a multi-saint Sunday where the doxastikon
          // belongs to the other saint that printed the right text under the
          // wrong name: 2026-07-12 appoints "Glory… Ven. Michael, Tone 6" while
          // the principal is the Martyrs Proclus and Hilary, and Michael's Glory
          // rendered as theirs. Found 2026-10-03 while re-pointing INV-8 of
          // hymn-label-choice. Decided on commemorationId — the structure — not
          // by parsing the label, which is the same discipline the numbered
          // stichera already use.
          const gloryOwner = (licGlory.commemorationId != null && licGlory.commemorationId !== primary?.id)
            ? (ranked?.all || []).find(c => c.id === licGlory.commemorationId)
            : null;
          // A leavetaking's own feast doxastikon takes "now and ever" too, so
          // whatever Theotokion the branches above found for Now is dropped —
          // except on Saturday evening, where the order keeps the Dogmatikon
          // ("Glory… Feast, Tone 1 / Now and ever… Dogmatic Theotokion, Tone
          // 3", order 2026-0823; 2024-0114 and 2025-0921 the same). Weekday:
          // reference/scrape/2024-11-25.docx. See leavetakingFeastGlory.
          if (!gloryOwner && calendarEntry.dayOfWeek !== 'sunday'
              && leavetakingFeastGlory(...adjustedMD(), primary, licGlory)) {
            lic.now = null;
            if (autoSlot.lordICall) delete autoSlot.lordICall.now;
          }
          lic.glory = { source: 'menaion', provenance: provOf(licGlory.dbSource) || menaionProvenance, key: `auto.${date}.lordICall.glory`, tone: licGlory.tone, label: gloryOwner?.title || sticheraLabel, combinesGloryNow: !lic.now };
          autoSlot.lordICall.glory = withSrcOf({ text: licGlory.text, tone: licGlory.tone, label: licGlory.label }, licGlory);
        } else if (isWeekdayInjection && weekdayTheotokia && !lic.glory && !lic.now) {
          // A simple weekday saint with NO doxastikon of his own. The books
          // print one combined "Glory… now and ever…" over the Theotokion —
          // the same shape Saturday Great Vespers already renders over its
          // Dogmatikon — not a bare Now, and certainly not nothing.
          //
          // Without this branch the whole Glory/Now block above is skipped
          // (it is guarded on `licGlory`), so the section ended on its sixth
          // sticheron and the Theotokion was never sung. Invisible until
          // 10-29's Theotokion was un-mis-keyed out of the Glory slot: while a
          // Theotokion sat at order=0 every such day rendered a Glory and a
          // Now, both of them Theotokia. Found 2026-10-27.
          //
          // Prefers the Menaion's own Now (order=-1), a Stavrotheotokion only
          // on liturgical Wed/Fri, exactly as the licGlory branch above does;
          // otherwise the Octoechos weekday Theotokion in the week's tone,
          // keyed by the evening the service is sung.
          const dow      = calendarEntry.dayOfWeek;
          const crossDay = dow === 'wednesday' || dow === 'friday';
          const eve      = VESPERS_SUNG_EVE[dow] || dow;
          const weekTone = calendarEntry.liturgicalContext?.tone;
          // A parish that sings the week's tone (lordICall.theotokionWeekTone)
          // keeps the Octoechos Theotokion over a General Menaion fallback's
          // generic one (ruling, Ryan 2026-12-22, GL-137): the book's
          // Theotokion is not this saint's own, so the parish's rule stands.
          const weekToneOverGM = !!opts.rubrics?.lordICall?.theotokionWeekTone
            && sticheraData?.[0]?.generalMenaion === true;
          const own = weekToneOverGM ? null : sticheraData?.[0]?.stichera.find(
            s => s.section === 'lordICall' && s.order === -1
              && (crossDay || s.groupRole !== 'stavrotheotokion'));
          if (own) {
            lic.glory = { source: 'menaion', provenance: provOf(own.dbSource) || menaionProvenance, key: `auto.${date}.lordICall.glory`, tone: own.tone, label: 'Theotokion', combinesGloryNow: true };
            autoSlot.lordICall.glory = withSrcOf({ text: own.text, tone: own.tone, label: own.label }, own);
          } else if (weekTone && eve) {
            lic.glory = {
              source: 'octoechos',
              key:    `tone${weekTone}.${eve}.vespers.lordICall.theotokion`,
              tone:   weekTone,
              label:  'Theotokion',
              combinesGloryNow: true,
            };
          }
        }
      }

      // Inject Menaion aposticha stichera when available
      let apostStichera = sticheraData?.[0]?.stichera.filter(
        // Same exclusion as Lord-I-Call above: a Stavrotheotokion is an
        // alternative for the Now-and-ever, never a numbered sticheron.
        s => s.section === 'aposticha' && s.order >= 1
          && s.groupRole !== 'stavrotheotokion'
      ).slice(0, 3) ?? [];
      let apostGlory = sticheraData?.[0]?.stichera.find(
        s => s.section === 'aposticha' && s.order === 0
      ) ?? null;

      // Inside a Great Feast's window the Aposticha Glory can belong to the
      // CO-COMMEMORATED SAINT rather than to the feast that is the principal:
      // 9-20 sings "Glory… St. Eustathius, Tone 6" over the Afterfeast of the
      // Elevation (reference/orders/2026-0920-order-services.txt). Reading only
      // the principal's stichera left the saint out of the Aposticha entirely.
      //
      // The saint's hymn is stored on the SAINT's commemoration, not shoved onto
      // the feast's — storing it on the feast is what drift:check flags as a
      // scraper mis-key, and it is right to. Same co-commemoration map the
      // troparia Glory uses. Found 2026-09-19 reviewing the choir packet.
      if (!apostGlory) {
        const [amo, ady] = adjustedMD();
        for (const co of feastWindowCoCommemorations(ranked?.all, primary, amo, ady)) {
          const coGlory = (co.stichera || []).find(
            s => s.section === 'aposticha' && s.order === 0);
          if (coGlory) { apostGlory = coGlory; break; }
        }
      }

      // General Menaion aposticha fallback when day-specific aposticha is missing.
      // Not when the day has a proper service of its own: a Menaion service that
      // prints no Aposticha simply has none — the OCA order for 9-27 reads
      // "Glory… now and ever… Resurrectional Aposticha Theotokion", and we sang a
      // generic "O come all ye lovers of the Martyrs… Callistratus" there. A saint
      // with no service at all already gets the whole General Menaion above.
      // Found 2026-09-24 against the Tyler 09.26.26 Great Vespers packet.
      //
      // Only a SIX-STICHERA service goes without: a polyeleos or vigil saint's
      // service does carry its own Aposticha Glory (1-11 "Glory… Ven. Theodosius,
      // Tone 8"), and until that text is in the DB the category stand-in is
      // closer than nothing.
      const dayHasOwnService = (sticheraData?.[0]?.stichera || [])
        .some(s => s.dbSource && s.dbSource !== 'stSergius-general');
      const [ry, rm, rd] = date.split('-').map(Number);
      const dayRank = getFeastRank(new Date(Date.UTC(ry, rm - 1, rd)), style);
      // The parish's patron on his own day is kept at vigil rank for that
      // parish (calendar.js isTemplePatronDay), whatever the general rank.
      // Tyler 12-04: St John's service carries no Aposticha of its own, and the
      // director sings the General Menaion monastic set (11-30 packet).
      const templePrincipal = !!primary && primary.id === opts.rubrics?.temple?.commemorationId
        && isTempleDay(...adjustedMD(), opts.rubrics?.temple);
      // A parish service set for the day supplies its own Aposticha (applied
      // below), so the category stand-in must not fire first: it would also
      // stamp the day's provenance "St. Sergius (General)", which then leaked
      // onto the patron's troparion (Tyler 12-03, 2026-11-30).
      const parishSetForDay = !!serviceSetFor(date, style, opts.rubrics)?.aposticha;
      const serviceHasOwnAposticha = dayRank === 'polyeleos' || dayRank === 'vigil' || templePrincipal;
      if (apostStichera.length === 0 && !apostGlory && primary?.saint_type && !parishSetForDay
          && (!dayHasOwnService || serviceHasOwnAposticha)) {
        const gmTexts = getGeneralMenaionTexts(primary.saint_type, primary.title, primary.id);
        if (gmTexts) {
          const gmApost = gmTexts.filter(r => r.section === 'aposticha' && r.order >= 1).slice(0, 3);
          const gmGlory = gmTexts.find(r => r.section === 'aposticha' && r.order === 0) ?? null;
          if (gmApost.length > 0 || gmGlory) {
            apostStichera = gmApost;
            apostGlory = gmGlory;
            menaionProvenance = 'St. Sergius (General)';
          }
        }
      }

      // A Vigil the calendar layer lifts over a weekday whose Menaion has no
      // Aposticha stichera sings the weekday's Octoechos ones, as the unlifted
      // service does; a Menaion Glory overlays them below, as on any weekday
      // (sources/calendar.js `weekdayAposticha`, GL-090).
      const weekdayApost = calendarEntry.vespers?.weekdayAposticha;
      if (isVigilFeast && weekdayApost && apostStichera.length === 0
          && !(calendarEntry.vespers.aposticha?.slots?.length > 0)) {
        calendarEntry.vespers.aposticha = { ...calendarEntry.vespers.aposticha, ...weekdayApost };
      }

      if (apostStichera.length > 0 || apostGlory) {
        autoSlot.aposticha = {
          hymns: apostStichera.map(s => (withSrcOf({ text: s.text, tone: s.tone, label: s.label, commemorationId: s.commemorationId, provenance: provOf(s.dbSource) }, s))),
        };

        const apost = calendarEntry.vespers.aposticha;
        const isGreatFeast = !!calendarEntry.liturgicalContext?.greatFeast;
        const hasOctoechosAposticha = apost.slots?.some(s => s.source === 'octoechos');

        if (hasOctoechosAposticha && !isGreatFeast && !windowOwnService) {
          // Weekday/Saturday: keep Octoechos aposticha, only overlay Menaion glory
          // (Octoechos provides the 3 base hymns; Menaion provides the Glory sticheron)
          //
          // A parish that serves no Litya may sing the feast's own Aposticha
          // (the stichera the order assigns to the Litya) AFTER the Octoechos
          // ones. The OCA order for 2026-11-22 puts them at the Litya only;
          // St John of Damascus, Tyler serves Great Vespers without a Litya
          // and sings them here (11.21.26 packet, scan p.9: three Tone 2
          // stichera, the 2nd and 3rd under Ps. 44 verses). Parish rubric
          // aposticha.feastAfterOctoechosOn, per M-D.
          const appendOn = opts.rubrics?.aposticha?.feastAfterOctoechosOn;
          if (Array.isArray(appendOn) && appendOn.includes(adjustedMD().join('-'))
              && apostStichera.length > 0) {
            const verses = MENAION_APOSTICHA_VERSES[adjustedMD().join('-')]?.apostichaVerses ?? null;
            const base = apost.slots.length;
            apostStichera.forEach((s, i) => {
              apost.slots.push({
                position: base + i + 1,
                source:   'menaion', provenance: provOf(s.dbSource) || menaionProvenance,
                key:      `auto.${date}.aposticha.hymns.${i}`,
                tone:     s.tone,
                label:    sticheraLabel,
                ...(i >= 1 && verses?.[i - 1] ? { verse: verses[i - 1], [VERSE_SRC]: srcOfItem(verses, i - 1) } : {}),
              });
            });
          }
        } else {
          // Great feast, a window weekday's own service, or no Octoechos base:
          // replace slots with Menaion stichera.
          // A Great Feast's aposticha takes PROPER verses; the assembler otherwise
          // falls back to the ordinary Ps. 122 table (Transfiguration printed
          // "To Thee I lift up mine eyes" instead of "Tabor and Hermon shall
          // rejoice"). Verses are indexed from the second sticheron — the first
          // carries none — so slot i takes verse i-1.
          // A Menaion feast can carry proper verses too (10-1 Protection:
          // "Hearken, O daughter…", Ps. 44) — variable-sources/menaion-aposticha-verses.json.
          const feastVerses = isGreatFeast
            ? GREAT_FEAST_VARIANTS[calendarEntry.liturgicalContext.greatFeast]?.apostichaVerses
            : MENAION_APOSTICHA_VERSES[adjustedMD().join('-')]?.apostichaVerses ?? null;
          apost.slots = apostStichera.map((s, i) => ({
            position: i + 1,
            source:   'menaion', provenance: menaionProvenance,
            key:      `auto.${date}.aposticha.hymns.${i}`,
            tone:     s.tone,
            label:    sticheraLabel,
            ...(i >= 1 && feastVerses?.[i - 1] ? { verse: feastVerses[i - 1], [VERSE_SRC]: srcOfItem(feastVerses, i - 1) }
              // The General Menaion prints its own Aposticha verses ("Precious
              // in the sight of the Lord…", "Blessed is the man…") on the rows.
              // Used on the patron's day only for now (Tyler 11-30 packet prints
              // exactly these); widening it reshapes every GM-fallback day.
              // (GL-134: the row's verse is addressed by its row, field `verse`.)
              : (i >= 1 && templePrincipal && s.verse) ? { verse: s.verse, [VERSE_SRC]: verseOfRow(s) } : {}),
          }));
          // Add repeatPrevious placeholders only when fewer than 3 stichera are available
          while (apost.slots.length < 3) {
            apost.slots.push({ position: apost.slots.length + 1, repeatPrevious: true });
          }
        }

        // Triodion / Pentecostarion Sundays: the calendar entry already ships
        // a glory + now in matching tones (e.g. Publican-Pharisee, Prodigal,
        // Forgiveness). The Triodion's doxastichon wins over the Menaion
        // saint's. Skip the Menaion glory override on those days.
        const triodionOwnsGlory = apost.glory && (
          apost.glory.source === 'triodion' || apost.glory.source === 'pentecostarion'
          || (typeof apost.glory.key === 'string'
              && (apost.glory.key.startsWith('triodion.') || apost.glory.key.startsWith('pentecostarion.')))
        );

        // Does the Menaion doxastikon take the "Now and ever" as well? A Great
        // Feast always does. A Menaion feast sometimes does, and rank does not
        // predict it — so it is declared per date in menaion-aposticha-verses.json
        // and each entry cites its oracles. Widening this globally would reshape
        // the Glory/Now of every Menaion-glory day in the year, which is exactly
        // what the 11-08 evidence does NOT license.
        //
        // A Great Feast whose day carries its OWN "Now and ever" row (order -1)
        // is the exception, the same rule the Litya below applies
        // (`lityaGloryClaimsNow = !lityaNow && greatFeast`): 01-01 sings
        // "Glory… St. Basil, Tone 6 / now and ever… Circumcision, Tone 8"
        // (reference/scrape/2024-01-01.docx), which rendered collapsed under one
        // "Glory… now and ever" with the Circumcision's hymn never sung. Checked
        // 2026-12-14: no other Great Feast day holds an Aposticha order -1 row.
        const greatFeastOwnNow = isGreatFeast
          ? sticheraData?.[0]?.stichera.find(
              s => s.section === 'aposticha' && s.order === -1 && s.groupRole !== 'stavrotheotokion')
          : null;
        // A leavetaking's own feast doxastikon claims it on every day of the
        // week, Saturday evening included: "Glory… now and ever… Feast, Tone
        // 4" (order 2026-0823; 2024-0114, 2025-0921; weekday
        // reference/scrape/2024-11-25.docx). See leavetakingFeastGlory.
        const gloryClaimsNow = (isGreatFeast && !greatFeastOwnNow)
          || MENAION_APOSTICHA_VERSES[adjustedMD().join('-')]?.apostichaGloryClaimsNow === true
          || leavetakingFeastGlory(...adjustedMD(), primary, apostGlory)
          // A General Menaion set that prints ONE hymn under "Glory…, Both
          // now…:" (sources/general-menaion.js, GL-137).
          || apostGlory?.claimsNow === true;

        if (apostGlory && !triodionOwnsGlory) {
          // A multi-saint Sunday can hand the Glory to a different saint than
          // the principal (the Forefathers yield it to St Herman): the label
          // follows the commemoration the row belongs to, as the LIC Glory does.
          const apostGloryOwner = apostGlory.commemorationId
            ? (ranked?.all || []).find(c => c.id === apostGlory.commemorationId)?.title
            : null;
          apost.glory = { source: 'menaion', provenance: provOf(apostGlory.dbSource) || menaionProvenance, key: `auto.${date}.aposticha.glory`, tone: apostGlory.tone, label: apostGloryOwner || sticheraLabel, combinesGloryNow: gloryClaimsNow };
          // Saturday: set the saint's own Theotokion (menaion order=-1) if present
          //   — that's the "Now and ever" of the feast, distinct from the
          //   Octoechos resurrectional Theotokion of the week. NA Saints
          //   Sunday (6-14) is the worked example. Otherwise fall back to
          //   the Octoechos Theotokion of the week's tone.
          // Weekday: the calendar entry ships the Octoechos aposticha
          //   theotokion in the WEEK tone, but Slavic rubric is that the
          //   aposticha theotokion follows the tone of the saint's
          //   doxastichon. Re-key into tone-of-glory + sung-eve so Wed/Fri
          //   eves still get a stavrotheotokion when applicable.
          if (greatFeastOwnNow) {
            // The feast's own Now (above), on whatever day of the week it falls.
            // Label stays structural; aposticha.js lets an explicit "(for X)"
            // row label name it ("For the Circumcision").
            apost.now = { source: 'menaion', provenance: provOf(greatFeastOwnNow.dbSource) || menaionProvenance, key: `auto.${date}.aposticha.now`, tone: greatFeastOwnNow.tone, label: 'Theotokion' };
            autoSlot.aposticha.now = withSrcOf({ text: greatFeastOwnNow.text, tone: greatFeastOwnNow.tone, label: greatFeastOwnNow.label }, greatFeastOwnNow);
          } else if (isSaturdayInjection && !isGreatFeast) {
            // A Stavrotheotokion (Theotokion at the Cross) belongs to Wed/Fri, the
            // days that commemorate the Crucifixion — never to a Sunday, whose
            // Theotokion is resurrectional. Many Menaion order=-1 rows carry the
            // Stavrotheotokion as the saint's alternative; skip those and fall
            // through to the Octoechos Theotokion of the Glory tone.
            const apostNow = sticheraData?.[0]?.stichera.find(
              s => s.section === 'aposticha' && s.order === -1
                && s.groupRole !== 'stavrotheotokion'
            );
            if (apostNow) {
              // Slot label stays structural ("Theotokion"); whether the ROW's
              // own label wins is decided by assemblers/_shared/hymn-label.js,
              // which already encodes that choice and is guarded by
              // test/contracts/hymn-label-choice.js INV-4/INV-5. Hardcoding the
              // row label here bypassed it and broke INV-4 (a mis-keyed
              // "the venerable martyr" descriptor printing over a Theotokion on
              // 2026-11-27).
              apost.now = { source: 'menaion', provenance: provOf(apostNow.dbSource) || menaionProvenance, key: `auto.${date}.aposticha.now`, tone: apostNow.tone, label: 'Theotokion' };
              autoSlot.aposticha.now = withSrcOf({ text: apostNow.text, tone: apostNow.tone, label: apostNow.label }, apostNow);
            } else {
              // Slavic rubric: aposticha Theotokion follows the tone of the
              // saint's doxastichon (Glory tone), not the week tone. All 8
              // `tone${T}.saturday.vespers.aposticha.theotokion` slots exist in
              // octoechos.json, so this is a simple re-key (parallel to the
              // weekday-injection branch below).
              apost.now = { source: 'octoechos', key: `tone${apostGlory.tone}.saturday.vespers.aposticha.theotokion`, tone: apostGlory.tone, label: 'Theotokion' };
            }
          } else if (isWeekdayInjection && (!isGreatVespers || calendarEntry.vespers?.serviceType === 'all-night-vigil')) {
            // Weekday Daily Vespers AND weekday-eve vigil-rank Vespers (Three
            // Hierarchs Fri-eve, Forerunner Nativity Wed-eve, Sts Peter & Paul
            // Mon-eve). For vigil-rank the calendar entry ships an empty
            // aposticha (slots: 0, now: undefined); for non-vigil weekday the
            // calendar entry ships an Octoechos Theotokion at the WEEK tone.
            // Either way, re-key/add the Now slot at the Glory tone + sung-eve
            // weekday — Slavic rubric for both shapes.
            //
            // The comment here used to claim "the saint's-own order=-1
            // Theotokion would have been used above if present". That was false:
            // the branch above is guarded by `isSaturdayInjection`, so on a
            // weekday the Menaion's own order=-1 was never consulted and the
            // Octoechos Theotokion always won. Inside an afterfeast the source
            // plainly appoints the feast's sticheron there — 1-13 and 8-12 both
            // print "Both now ..., of the feast" at Vespers on a weekday.
            // Fixed 2026-08-29 (backlog N15).
            //
            // A Stavrotheotokion (Theotokion at the Cross) belongs to the days
            // that commemorate the Crucifixion — liturgical Wednesday and
            // Friday. Many Menaion order=-1 rows carry one as the saint's
            // alternative; on any other weekday skip it and fall through to the
            // Octoechos, mirroring the Saturday branch above.
            const dow = calendarEntry.dayOfWeek;
            const crossDay = dow === 'wednesday' || dow === 'friday';
            const apostNowWeekday = sticheraData?.[0]?.stichera.find(
              s => s.section === 'aposticha' && s.order === -1
                && (crossDay || s.groupRole !== 'stavrotheotokion')
            );
            if (apostNowWeekday) {
              apost.now = {
                source: 'menaion', provenance: menaionProvenance,
                key:    `auto.${date}.aposticha.now`,
                tone:   apostNowWeekday.tone,
                label:  'Theotokion',
              };
              autoSlot.aposticha.now = withSrcOf({
                text:  apostNowWeekday.text,
                tone:  apostNowWeekday.tone,
                label: apostNowWeekday.label,
              }, apostNowWeekday);
            } else {
              const eve = VESPERS_SUNG_EVE[calendarEntry.dayOfWeek] || calendarEntry.dayOfWeek;
              apost.now = {
                source: 'octoechos',
                key:    `tone${apostGlory.tone}.${eve}.vespers.aposticha.theotokion`,
                tone:   apostGlory.tone,
                label:  'Theotokion',
              };
            }
          }
          autoSlot.aposticha.glory = withSrcOf({ text: apostGlory.text, tone: apostGlory.tone, label: apostGlory.label }, apostGlory);
        }
        // If no doxastichon, the calendar entry's Aposticha stands as shipped.
        // On a weekday that is `glory: null` + a `now` Theotokion — NOT a
        // combinesGloryNow Theotokion, as this comment used to claim — and
        // assemblers/vespers-parts/aposticha.js prints "Glory… now and ever"
        // over it when no Glory slot exists.
      }

      // ── Inject Litya stichera from DB (great feast and vigil services) ────
      if (calendarEntry.vespers?.litya) {
        const lityaStichera = sticheraData?.[0]?.stichera.filter(
          s => s.section === 'litya' && s.order >= 1
        ) ?? [];
        const lityaGlory = sticheraData?.[0]?.stichera.find(
          s => s.section === 'litya' && s.order === 0
        ) ?? null;
        const lityaNow = sticheraData?.[0]?.stichera.find(
          s => s.section === 'litya' && s.order === -1
        ) ?? null;

        if (lityaStichera.length > 0) {
          const litya = calendarEntry.vespers.litya;
          litya.slots = lityaStichera.map((s, i) => ({
            position: i + 1,
            // Per hymn, not per day: a parish translation layer (Raphaela)
            // can replace some rows of a day and not others.
            source:   'menaion', provenance: provOf(s.dbSource) || menaionProvenance,
            key:      `auto.${date}.litya.hymns.${i}`,
            tone:     s.tone,
            label:    sticheraLabel,
          }));

          autoSlot.litya = {
            hymns: lityaStichera.map(s => (withSrcOf({ text: s.text, tone: s.tone, label: s.label, commemorationId: s.commemorationId, provenance: provOf(s.dbSource) }, s))),
          };

          if (lityaGlory) {
            // On a Great Feast with no separate Now row, the Glory doxastichon
            // takes the "Now and ever" too — 11-21's Tone 5 (Leo the Master)
            // under "Glory... now and ever" per reference/scrape/2025-11-21.docx
            // and the Tyler 11.20.26 packet. A saint's vigil keeps Glory-only:
            // a missing Theotokion row there is a data gap, not a combined slot.
            const lityaGloryClaimsNow = !lityaNow && !!calendarEntry.liturgicalContext?.greatFeast;
            litya.glory = { source: 'menaion', provenance: provOf(lityaGlory.dbSource) || menaionProvenance, key: `auto.${date}.litya.glory`, tone: lityaGlory.tone, label: sticheraLabel, combinesGloryNow: lityaGloryClaimsNow };
            autoSlot.litya.glory = withSrcOf({ text: lityaGlory.text, tone: lityaGlory.tone, label: lityaGlory.label }, lityaGlory);
          }
          if (lityaNow) {
            litya.now = { source: 'menaion', provenance: provOf(lityaNow.dbSource) || menaionProvenance, key: `auto.${date}.litya.now`, tone: lityaNow.tone, label: sticheraLabel };
            autoSlot.litya.now = withSrcOf({ text: lityaNow.text, tone: lityaNow.tone, label: lityaNow.label }, lityaNow);
          }
        }
      }

      menaionOverride = { ...sources.menaion, auto: { [date]: autoSlot } };

      // A weekday Vespers closes with the DAILY dismissal Theotokion of its own
      // day, not the Saturday/resurrectional one. Until 2026-10-02 every weekday
      // read `tone${T}.saturday.vespers.dismissalTheotokion`, because that was
      // the only one the Octoechos held — so all five weekdays printed Sunday's
      // hymn at the right tone. Found by the choir director's 10-07 sheet, which
      // appoints the Thursday Theotokion ("O Pure Theotokos and gate of eternal
      // life") where we printed the Saturday one.
      //
      // Keyed by CIVIL EVENING per _meta.weekdayVespersConvention, so the
      // source's "Thursday (Wednesday Evening)" lives under `wednesday`.
      // Liturgical Saturday (sung Friday evening) has no daily Theotokion in our
      // source — see _meta.knownGaps. Guarded by D22.
      //
      // ── LITURGICAL SATURDAY IS TONE 8, NOT THE WEEK'S TONE (2026-10-06) ─────
      //
      // It used to fall back to `tone${tone}.saturday…`, i.e. the current week's
      // resurrectional dismissal Theotokion, which meant 52 evenings a year sang
      // whichever of the eight happened to belong to that week — Tone 2 printed
      // "All beyond thought, all most glorious", Tone 1 printed "When Gabriel
      // announced to thee".
      //
      // The choir director settled it when asked (Q2 of
      // docs/connie-questions-2026-10-05.md): Saturday's dismissal Theotokion is
      // the TONE 8 one, "O Good One, who for our sake wast born of a Virgin",
      // whatever tone the week is in. Her description matches
      // `tone8.saturday.vespers.dismissalTheotokion` clause for clause — born of
      // the Virgin, crucified and risen, accepting the Theotokos's intercession,
      // saving the despairing people — so the text was already in the corpus and
      // only the wiring was wrong.
      //
      // This is her answer, not an inference from the books: the other seven
      // tones' Saturday Theotokia are entirely different hymns, and she named
      // Tone 8 in reply to "what do you sing at a Saturday service that is not a
      // vigil?".
      const SATURDAY_DISMISSAL_THEOTOKION_TONE = 8;
      const dailyTheotokionKey = (tone) => {
        const eve = VESPERS_SUNG_EVE[calendarEntry.dayOfWeek] || calendarEntry.dayOfWeek;
        const key = `tone${tone}.${eve}.vespers.dismissalTheotokion`;
        const held = key.split('.').reduce((a, p) => (a ? a[p] : undefined), sources.octoechos);
        if (held) return key;
        // Liturgical Saturday: the fixed Tone 8 hymn. Anything else that is
        // somehow unheld keeps the old week-tone fallback rather than rendering
        // an empty slot.
        const fallbackTone = eve === 'friday' ? SATURDAY_DISMISSAL_THEOTOKION_TONE : tone;
        return `tone${fallbackTone}.saturday.vespers.dismissalTheotokion`;
      };

      const slots = calendarEntry.vespers.troparia.slots;
      if (slots.length === 0) {
        // Daily-Vespers / vigil-rank shape: spec ships no troparia. Emit the
        // saint's troparion as the leading (un-positioned) slot, and append a
        // Now-and-ever dismissal Theotokion in the tone of the troparion so
        // the section renders as `[troparion] → [Glory now and ever] →
        // [Theotokion]` per OCA Daily Vespers rubric. (For vigil rank,
        // repeatThrice in the troparia renderer filters out the position:'now'
        // slot and sings the order:1 troparion three times — correct shape.)
        slots.push({
          order:    1,
          source:   'menaion', provenance: menaionProvenance,
          key:      `auto.${date}.troparion`,
          tone:     gloryTone,
          label:    gloryLabel,
        });
        // A window principal with no co-commemoration already leads at
        // order 1; it must not also fill the Now (weekday shape unchanged —
        // the Saturday-eve combined "Glory… now and ever…" is handled below).
        //
        // EXCEPT a Great Feast's leavetaking: it repeats the feast's service,
        // and the feast troparion closes its Vespers troparia, never a
        // Dismissal Theotokion. With a saint it is "Saint / Glory… now and
        // ever… Feast" (reference/scrape/2024-11-25.docx, a Monday leavetaking
        // of the Entry; the branch above already does this). With no saint the
        // repo has no source; ruled 2026-12-17 (GL-044): "Feast / Glory… now
        // and ever… / Feast", the feast troparion sung twice. Every weekday
        // leavetaking evening (next 2026-12-30) was closing on the Theotokion.
        const leavetakingRepeatsFeast = windowCombinesGloryNow
          && isGreatFeastLeavetaking(...adjustedMD(), primary);
        slots.push((autoSlot.feastTroparion && (!windowCombinesGloryNow || leavetakingRepeatsFeast)) ? {
          position: 'now',
          source:   'menaion', provenance: menaionProvenance,
          key:      `auto.${date}.feastTroparion`,
          tone:     autoSlot.feastTroparion.tone,
          label:    autoSlot.feastTroparion.label,
        } : {
          position: 'now',
          source:   'octoechos',
          key:      dailyTheotokionKey(gloryTone),
          tone:     gloryTone,
          label:    'Dismissal Theotokion',
        });
      } else if (slots.some(s => s.position === 'glory')) {
        // Spec already supplies a Glory troparion (e.g. Lenten Saturday
        // Triodion: St Theodore + Soul Saturdays 2–4). Don't splice the
        // Menaion saint on top — would emit two consecutive `Glory` blocks
        // with id `troparion-glory` duplicated. Triodion wins.
      } else {
        // Saturday / Sunday Great Vespers shape: spec already carries the
        // resurrectional troparion (order:1) and dismissal theotokion
        // (position:'now'); splice the saint between them as the Glory.
        const nowIdx   = slots.findIndex(s => s.position === 'now');
        const insertAt = nowIdx !== -1 ? nowIdx : slots.length;
        // Once a Menaion Glory troparion intervenes, the dismissal Theotokion
        // follows the tone of the Glory (saint's troparion), per Slavic rubric
        // "Богородичен по гласу Славы" — the same principle D4 enforces for the
        // Aposticha. The generator authored it at the week tone (no saint yet);
        // re-key to the saint's tone (all 8 dismissal Theotokia exist in the
        // Octoechos). Guarded by D16-vespers-troparia-theotokion-tone.
        if (nowIdx !== -1 && slots[nowIdx].source === 'octoechos') {
          slots[nowIdx] = autoSlot.feastTroparion ? {
            ...slots[nowIdx],
            source:      'menaion', provenance: menaionProvenance,
            key:         `auto.${date}.feastTroparion`,
            tone:        autoSlot.feastTroparion.tone,
            label:       autoSlot.feastTroparion.label,
            ...(windowCombinesGloryNow ? { combinesGloryNow: true } : {}),
          } : {
            ...slots[nowIdx],
            // Same helper as the Daily-Vespers branch: for liturgical Sunday it
            // resolves to `saturday` exactly as this line used to hardcode, and
            // a weekday whose spec DOES ship troparia now gets its own daily
            // Theotokion instead of Sunday's.
            key:  dailyTheotokionKey(gloryTone),
            tone: gloryTone,
          };
        }
        if (!windowCombinesGloryNow) slots.splice(insertAt, 0, {
          position: 'glory',
          source:   'menaion', provenance: menaionProvenance,
          key:      `auto.${date}.troparion`,
          tone:     gloryTone,
          label:    gloryLabel,
        });
      }

      // A parish's named service set replaces the day's LIC / Aposticha /
      // Troparia wholesale (Tyler's Daily Vespers of the Protection). See
      // server-lib/assemble/service-set.js.
      const serviceSet = serviceSetFor(date, style, opts.rubrics);
      if (serviceSet) {
        applyServiceSet(serviceSet, calendarEntry.vespers, autoSlot, ranked?.all, date,
          MENAION_APOSTICHA_VERSES[`${mm}-${dd}`]?.apostichaVerses ?? null,
          calendarEntry.liturgicalContext?.tone ?? null);
      }

      // Populate all notable saints (those with troparia, in OCA priority order)
      calendarEntry.commemorations = (ranked?.notable ?? [{ ...primary }]).map(c => ({
        title:        c.title,
        tone:         c.troparia.find(t => t.type === 'troparion')?.tone ?? c.tone,
        isPrincipal:  c.id === primary.id,
        hasStichera:  c.hasStichera,
      }));
      // On the patron's own feast the header leads with him (Tyler 12-03 listed
      // St John third under Hotovitzky and Barbara, 2026-11-30). Other days keep
      // the calendar's order.
      if (primary.id === opts.rubrics?.temple?.commemorationId
          && isTempleDay(...adjustedMD(), opts.rubrics?.temple)) {
        const list = calendarEntry.commemorations;
        const ix = list.findIndex(c => c.isPrincipal);
        if (ix > 0) calendarEntry.commemorations = [list[ix], ...list.filter((_, i) => i !== ix)];
      }
    }
  }

  // ── A generated Aposticha Now that names its Menaion row (`menaionRef`) ──
  // The Triodion Sundays skip the Menaion injection above (their slots are
  // DB-sourced), so a feast hymn their generator appoints at the Now is
  // fetched here: the Publican / Prodigal in the Meeting's days
  // (calendar/generators/pre-lent.js, GL-047). If the row is missing, the
  // spec's own `fallback` stands.
  {
    const apNow = calendarEntry.vespers?.aposticha?.now;
    if (apNow?.menaionRef) {
      const hymn = getMenaionHymn(apNow.menaionRef, opts);
      if (hymn) {
        const { menaionRef, fallback, ...spec } = apNow;
        calendarEntry.vespers.aposticha.now = {
          ...spec, key: `auto.${date}.aposticha.now`, provenance: provOf(hymn.dbSource) || 'OCA',
        };
        const auto = menaionOverride?.auto || {};
        const day  = auto[date] || {};
        menaionOverride = { ...menaionOverride, auto: { ...auto, [date]: {
          ...day, aposticha: { ...(day.aposticha || {}), now: withSrcOf({ text: hymn.text, tone: hymn.tone, label: hymn.label }, hymn) },
        } } };
      } else {
        console.warn(`aposticha.now menaionRef did not resolve for ${date}; using the fallback`);
        calendarEntry.vespers.aposticha.now = apNow.fallback || null;
      }
    }
  }

  // Build Vespers dismissal spec if not already present
  if (!calendarEntry.vespers.dismissal) {
    // Composed by the shared helper so Vespers and Matins cannot drift —
    // see server-lib/sources/dismissal-spec.js for why it was extracted.
    calendarEntry.vespers.dismissal =
      buildDismissalSpec(calendarEntry, { isGreatVespers, stack: opts.stack });
  }

  const reqSources = Object.assign({}, sources, { db: dbSource, menaion: menaionOverride });
  const blocks = assembleVespers(calendarEntry, vespersFixed, reqSources, { rubrics: opts.rubrics });

  if (pronoun === 'yy') {
    for (const block of blocks) {
      if (block.text) block.text = applyYouYour(block.text);
      if (block.label) block.label = applyYouYour(block.label);
    }
  }

  const svcType = calendarEntry.vespers?.serviceType;
  const svcKey  = calendarEntry.vespers?.serviceKey;
  // A vigil-rank eve the parish serves as Great Vespers ALONE
  // (rubrics.vespers.greatVespersAloneOn → vespers.servedAlone) keeps its
  // vigil shape but no Matins follows, so it is titled plain Great Vespers.
  // A Great Vespers that carries a Litya says so: "Great Vespers with Litya"
  // is how the parish names it (Tyler's schedule and choir site, 2026-12). The
  // test is the rendered section, not the entry's litya spec, so the title
  // cannot claim a Litya the page does not print. The vigil title is left
  // alone: a Litya at a vigil is the expected shape, not a distinction.
  // The Antiochian order's one 'Litia and Artoklasia' block (GL-076) is a Litya too.
  const servesLitya = blocks.some(b => b.section === 'The Litya' || b.section === 'Litia and Artoklasia');
  const serviceTitle = svcKey === 'burialVespers'
    ? 'Burial Vespers'
    : svcType === 'dailyVespers'
      ? 'Daily Vespers'
      : svcType === 'all-night-vigil' && !calendarEntry.vespers?.servedAlone
        ? 'All-Night Vigil \u2014 Great Vespers'
        : servesLitya ? 'Great Vespers with Litya' : 'Great Vespers';
  const tone = calendarEntry.vespers?.lordICall?.tone ?? calendarEntry.liturgicalContext?.tone ?? null;

  return { blocks, calendarEntry, serviceTitle, tone };
}

module.exports = { assembleForDate };
