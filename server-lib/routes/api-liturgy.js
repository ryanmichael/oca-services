'use strict';

const fs   = require('fs');
const path = require('path');
const { layerCommemorations } = require('../sources/jurisdiction-calendar');
const ROOT = path.resolve(__dirname, '..', '..');

const { getMenaionPatron } = require('../sources/menaion');
const { withSrcOf } = require('../sources/src-address');
const { isTemplePatronDay } = require('../sources/calendar');
const { applyPractice }    = require('../practice');
const { applyWeekdayKontakiaShape } = require('../_shared/weekday-kontakia');
const { activeSeasonalLayers, applySeasonalFixed,
        applySeasonalLiturgySpec } = require('../overlays/seasonal-layers');
const { applyServicePropers } = require('../overlays/jurisdiction-propers');
const { familyOfText, LABEL: TRANSLATION_LABEL } = require('../sources/translation-provenance');
const { attributionField } = require('../overlays/attribution');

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
    vesperalLiturgyTheophanyFixed, fixedTextRegistry, getOverlayFixed, getLiturgyFixed, getOverlayRubrics,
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
      // Service TYPE — the celebration mode, the axis Reader's Typika sits on
      // (/api/typika?as=…). A bishop presiding is a circumstance, not a calendar
      // variant (chrysostom/basil) and not a parish rubric.
      const servedAs    = (q.as || '').trim().toLowerCase();
      const hierarchical = servedAs === 'hierarchical';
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

      {
        const d = new Date(date + 'T12:00:00Z');
        if (!isLiturgyServed(d, style)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'No Divine Liturgy is served on this date.', date }));
          return;
        }
      }

      (async () => {
        let calendarEntry = getCalendarEntry(date, style);
        if (!calendarEntry) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'No liturgy available for this date.', date }));
          return;
        }

        const overlayRubrics       = getOverlayRubrics(translation);

        // Parish practice layer — non-destructive shape operations over the
        // canonical text (which stichoi are actually sung). Runs after the
        // translation cascade has resolved the words and before assembly, so a
        // selection always applies to whatever text the parish's overlay chain
        // produced. See server-lib/practice/index.js.
        let liturgyFixedResolved = getLiturgyFixed(translation);
        if (Array.isArray(overlayRubrics?.practice)) {
          const applied = applyPractice(liturgyFixedResolved, overlayRubrics.practice, 'liturgy');
          liturgyFixedResolved = applied.texts;
          for (const w of applied.warnings) {
            console.warn(`[practice] ${translation}: ${w}`);
          }
        }

        // Dated seasonal layer — a parish's second set of texts for a window of
        // dates (St John of Damascus sings "Liturgy #2" from 2026-11-29 until
        // Great Lent). Applied AFTER the practice layer on purpose: the layer's
        // arrays are already what is sung, and a practice `select` derived
        // against the standing text would mis-cut them (its fingerprint is of
        // the standing array). See server-lib/overlays/seasonal-layers.js.
        const seasonalLayers = activeSeasonalLayers(overlayRubrics, date, 'liturgy');
        if (seasonalLayers.length) {
          liturgyFixedResolved = applySeasonalFixed(liturgyFixedResolved, seasonalLayers);
        }

        // Lesser-saints toggle: query param wins; otherwise fall back to the
        // overlay's rubric setting; otherwise default to false (hidden).
        // Parishes that always commemorate every saint at Liturgy can set
        // rubrics.troparia.includeLesserSaints = true in their manifest.
        const includeLesserSaints = (() => {
          if (q.lesserSaints === 'show' || q.lesserSaints === 'true' || q.lesserSaints === '1') return true;
          if (q.lesserSaints === 'hide' || q.lesserSaints === 'false' || q.lesserSaints === '0') return false;
          return !!overlayRubrics?.troparia?.includeLesserSaints;
        })();

        // Second-Gospel toggle: same shape. Standard OCA practice reads only
        // one Gospel at Liturgy even when a feast Gospel is appointed. Parishes
        // that read both can set rubrics.readings.includeSecondGospel = true.
        // (Both Epistles always render — Epistle doubling is the norm.)
        const includeSecondGospel = (() => {
          if (q.secondGospel === 'show' || q.secondGospel === 'true' || q.secondGospel === '1') return true;
          if (q.secondGospel === 'hide' || q.secondGospel === 'false' || q.secondGospel === '0') return false;
          return !!overlayRubrics?.readings?.includeSecondGospel;
        })();

        // Second-Koinonikon (Communion Verse) toggle: tri-state, not boolean.
        // `undefined` (unset) is a distinct state from `false` — see the
        // opts.includeSecondKoinonikon contract in liturgy-from-orthocal.js.
        // Unset leaves the polyeleos+ saint's Communion Verse on and the
        // cocelebrated-overlay one off; an explicit false suppresses both.
        // Deliberately no `!!` here: coercing unset to false would silently
        // drop the saint's Communion Verse for every parish.
        const includeSecondKoinonikon = (() => {
          if (q.secondKoinonikon === 'show' || q.secondKoinonikon === 'true' || q.secondKoinonikon === '1') return true;
          if (q.secondKoinonikon === 'hide' || q.secondKoinonikon === 'false' || q.secondKoinonikon === '0') return false;
          const r = overlayRubrics?.readings?.includeSecondKoinonikon;
          return typeof r === 'boolean' ? r : undefined;
        })();

        if (!calendarEntry.liturgy) {
          try {
            const orthocalData = await fetchOrthocalDay(date);
            calendarEntry = { ...calendarEntry,
              liturgy: buildLiturgyFromOrthocal(orthocalData, date, reqSources, style,
                { includeLesserSaints, includeSecondGospel, includeSecondKoinonikon,
                  principalOverrides: overlayRubrics?.principalOverrides,
                  temple:             overlayRubrics?.temple,
                  antiphonSet:        overlayRubrics?.antiphonSet,
                  // A parish's own Menaion hymns (sticheron / troparion /
                  // kontakion). This route flattens rubrics into named opts
                  // rather than passing the bag, so it has to be named here
                  // too — see server-lib/sources/menaion-overrides.js.
                  menaionOverrides:   overlayRubrics?.menaionOverrides,
                  // Lets the Beatitudes blend's own Menaion / feast-canon
                  // reads go through the per-stack variable-source cascade.
                  stack:              translation || null }) };
          } catch (err) {
            console.error(`Orthocal API error for ${date}:`, err.message);
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Liturgy data unavailable for this date.', date }));
            return;
          }
        }

        // Patron-of-temple troparion + kontakion injection.
        //
        // Troparion: on Sundays inserted between Resurrection troparion and the
        //   day's saint(s); otherwise appended. Reader/choir skips if patron
        //   isn't being commemorated.
        // Kontakion: held in `patronKontakion` for the Sunday-kontakia restructure
        //   below. The restructure decides whether the patron or the day's saint
        //   claims the Glory slot, based on the principal-feast signal.
        let patronKontakion = null;
        let templeDayForList = false;   // the header list below follows the same rule
        if (overlayRubrics?.temple?.commemorationId && calendarEntry.liturgy) {
          const lit = calendarEntry.liturgy;
          const feastOnly = lit.feastOnly;
          // On the patron's OWN feast he is the day (applyTemplePrincipal
          // made him principal upstream): the day's other saints are dropped
          // and his troparion and kontakion are the ones sung, unless a feast
          // window holds the day. Tyler 12-04 packet, 2026-11-30: St John
          // only, though the calendar ranks Hotovitzky and Barbara first.
          const templeDay = !feastOnly
            && isTemplePatronDay(date, style, overlayRubrics)
            && !(lit.troparia || []).some(t => t.feastWindow)
            && !(lit.kontakia || []).some(k => k.feastCycle);
          if (templeDay) {
            templeDayForList = true;
            lit.troparia = (lit.troparia || []).filter(t => /Resurrection/i.test(t.rubric || ''));
            lit.kontakia = (lit.kontakia || []).filter(k => /Resurrection/i.test(k.rubric || ''));
          }
          if (!feastOnly && Array.isArray(lit.troparia)) {
            const patron = getMenaionPatron(overlayRubrics.temple.commemorationId);
            if (patron?.troparion) {
              const patronTrop = withSrcOf({
                tone: patron.troparion.tone,
                rubric: `Troparion of the Patron of the Temple, ${overlayRubrics.temple.title}, Tone ${patron.troparion.tone}:`,
                text: patron.troparion.text,
                // The patron's own Menaion row (getMenaionPatron reads the DB).
                source: 'menaion', sourceRef: 'temple-patron',
              }, patron.troparion);
              const d = new Date(date + 'T12:00:00Z');
              const isSundayLocal = d.getUTCDay() === 0;
              let resIdx = isSundayLocal
                ? lit.troparia.findIndex(t => /Resurrection/i.test(t.rubric || ''))
                : -1;
              // On a feast-window Sunday the Church's troparion follows the
              // FEAST, not the Resurrection: every OCA order that prints both
              // reads "Resurrection > Feast > Church (if of Patron Saint) >
              // Saint(s)". Inserting at resIdx+1 unconditionally put the patron
              // between the Resurrection and the feast. The window troparion is
              // tagged in liturgy-from-orthocal.js. Found 2026-09-19.
              if (resIdx >= 0 && lit.troparia[resIdx + 1]?.feastWindow) resIdx += 1;
              if (resIdx >= 0) {
                lit.troparia = [
                  ...lit.troparia.slice(0, resIdx + 1),
                  patronTrop,
                  ...lit.troparia.slice(resIdx + 1),
                ];
              } else {
                lit.troparia = [...lit.troparia, patronTrop];
              }
            }
            if (patron?.kontakion) {
              patronKontakion = withSrcOf({
                tone: patron.kontakion.tone,
                rubric: `Kontakion of the Patron of the Temple, ${overlayRubrics.temple.title}, Tone ${patron.kontakion.tone}:`,
                text: patron.kontakion.text,
                source: 'menaion', sourceRef: 'temple-patron',
              }, patron.kontakion);
            }
            // Weekday patronal feast: the Sunday restructure below never runs,
            // so the kontakion has to be placed here or it is lost.
            if (templeDay && patronKontakion && new Date(date + 'T12:00:00Z').getUTCDay() !== 0) {
              lit.kontakia = [...lit.kontakia, patronKontakion];
            }
          }
        }

        // Sunday Liturgy kontakia restructure. Standard OCA shape (per the OCA
        // Order of Services, ordinary Sunday):
        //   Kontakion of the Resurrection, Tone N   (first — NOT dropped)
        //   Glory: → Kontakion of the principal commemoration / patron of temple
        //   Now:   → Theotokion-Kontakion ("Protection of Christians...")
        // Verified 2026-07-11 against oca.org OOS 2021-0829 (10th Sun after
        // Pentecost): the Resurrection kontakion leads. Glory-slot selection by rank:
        //   - The day's own kontakion takes Glory whenever there is one; the
        //     patron-of-temple kontakion is then read unconnected, between the
        //     Resurrection kontakion and the Glory.
        //   - The patron takes Glory only when the day has no kontakion of its
        //     own. Measured 2026-08-29 across all 473 orders in
        //     `reference/orders/`: 101 print the Church kontakion before the
        //     Glory, 17 print it AT the Glory, and all 17 of those have no
        //     other day kontakion competing for the slot.
        //   - Every remaining day kontakion is carried as an extra in rank
        //     order rather than dropped (8-30 needs four plus the Theotokion).
        //   - No principal kontakion and no patron: falls back to the
        //     Resurrection kontakion alone.
        // Weekdays, Great Feasts, and feast-only days are left unchanged.
        if (calendarEntry.liturgy && Array.isArray(calendarEntry.liturgy.kontakia)
            && !calendarEntry.liturgy.feastOnly) {
          const d = new Date(date + 'T12:00:00Z');
          const isSundayLocal = d.getUTCDay() === 0;
          if (isSundayLocal) {
            const lit = calendarEntry.liturgy;
            const resK    = lit.kontakia.find(k => /Resurrection/i.test(k.rubric || ''));
            // Afterfeast/forefeast kontakion (tagged upstream in
            // liturgy-from-orthocal). It claims the "Now and ever…" slot, so it
            // is neither the Glory kontakion nor an extra saint kontakion.
            const feastK  = lit.kontakia.find(k => k.feastCycle);
            const saintKs = lit.kontakia.filter(k => k !== resK && k !== feastK);

            // On a principal-feast / high-rank-saint Sunday the patron-saints
            // church yields entirely. Measured across `reference/orders/`: the
            // 12 orders that give a patron-saints church no kontakion all read
            // "Troparion of the Church (if of Theotokos)" — Theotokos only —
            // against "(if of Theotokos or Patron Saint)" in the other 118.
            const principalSundayFeast = !!lit.hasCocelebratedOverlay;
            const patronSings = patronKontakion && !principalSundayFeast;

            let gloryK = null;
            // Kontakia read unconnected between the Resurrection kontakion and
            // the Glory, in rank order: patron of the temple first, then any
            // remaining day kontakia.
            let extraKs = [];
            if (saintKs[0]) {
              gloryK = saintKs[0];
              extraKs = [...(patronSings ? [patronKontakion] : []), ...saintKs.slice(1)];
            } else if (patronSings) {
              gloryK = patronKontakion;
            }

            // Lenten commemoration Sundays (Cross week 3, Palamas 2, Climacus
            // 4, Mary of Egypt 5, and Sunday of Orthodoxy week 1) sing the
            // Sunday's own kontakion under a COMBINED "Glory... now and
            // ever..." connector — no separate Theotokion-Kontakion at Now.
            // OCA typikon treats the day's own kontakion as claiming both
            // slots. Detect by getWeekOfLent (returns "1".."5") — falls
            // through to the standard Sunday-restructure otherwise.
            const lentenWeek = getWeekOfLent(d);
            const isLentenCommemorationSunday =
              lentenWeek === 1 || lentenWeek === 2 || lentenWeek === 3
              || lentenWeek === 4 || lentenWeek === 5;

            // A feast window (Forefeast of the Annunciation can fall on a
            // Lenten Sunday) needs the standard shape, since its kontakion owns
            // the "Now and ever…" the combined connector would swallow.
            if (gloryK && isLentenCommemorationSunday && !feastK) {
              lit.kontakia = [
                ...extraKs.map(k => ({ ...k, connector: null })),
                { ...gloryK, connector: 'Glory to the Father, and to the Son, and to the Holy Spirit. Now and ever, and unto ages of ages. Amen.' },
              ];
            } else if (gloryK) {
              const theo = liturgyFixedResolved['kontakion-theotokion'];
              // Inside a feast window the Feast's own kontakion takes "Now and
              // ever…"; the generic Theotokion-Kontakion yields to it.
              const theoK = feastK ? {
                ...feastK,
                connector: 'Now and ever, and unto ages of ages. Amen.',
              } : theo ? {
                tone:   theo.tone,
                rubric: theo.rubric,
                text:   theo.text,
                connector: 'Now and ever, and unto ages of ages. Amen.',
                theotokion: true,
              } : null;
              lit.kontakia = [
                ...(resK ? [{ ...resK, connector: null }] : []),
                ...extraKs.map(k => ({ ...k, connector: null })),
                { ...gloryK, connector: 'Glory to the Father, and to the Son, and to the Holy Spirit.' },
                ...(theoK ? [theoK] : []),
              ];
            } else if (resK) {
              // Inside a feast window with no other kontakion, the Resurrection
              // kontakion itself takes "Glory…" — the OCA order for 2026-08-23
              // (Leavetaking of the Dormition) prints "Glory… Kontakion of the
              // Resurrection, Tone 3 / Now and ever… Kontakion of the Feast,
              // Tone 2". Off a feast window it leads unconnected as before.
              lit.kontakia = [
                { ...resK, connector: feastK ? 'Glory to the Father, and to the Son, and to the Holy Spirit.' : null },
                ...(feastK ? [{ ...feastK, connector: 'Now and ever, and unto ages of ages. Amen.' }] : []),
              ];
            } else if (feastK) {
              // A Sunday that sings no Resurrection kontakion
              // (`noResurrectionKontakion`) and no saint or patron beside its
              // own: the Forefathers alone print "Glory… now and ever…
              // Kontakion of the Forefathers" (orders 2022-1211 … 2025-1214).
              lit.kontakia = [
                { ...feastK, connector: 'Glory to the Father, and to the Son, and to the Holy Spirit. Now and ever, and unto ages of ages. Amen.' },
              ];
            }
          } else {
            // Which days of the Triodion/Pentecostarion are left alone is
            // decided in weekday-kontakia.js (`movableSeasonOwnsKontakia`).
            const pascha = calculatePascha(d.getUTCFullYear());
            const sincePascha = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
              - Date.UTC(pascha.getUTCFullYear(), pascha.getUTCMonth(), pascha.getUTCDate())) / 864e5);
            applyWeekdayKontakiaShape(calendarEntry.liturgy, {
              patronKontakion,
              theotokion: liturgyFixedResolved['kontakion-theotokion'],
              sincePascha,
            });
          }
        }

        if (seasonalLayers.length && calendarEntry.liturgy) {
          calendarEntry = { ...calendarEntry,
            liturgy: applySeasonalLiturgySpec(calendarEntry.liturgy, seasonalLayers) };
        }

        let blocks;
        try {
          blocks = assembleLiturgy(calendarEntry, liturgyFixedResolved, reqSources,
            { rubrics: overlayRubrics, hierarchical,
              blessingOfWaters: calendarEntry.liturgy?.postAmbonRite?.blessingOfWaters
                ? ((translation && getOverlayFixed('vesperal-liturgy-theophany', translation))
                  || vesperalLiturgyTheophanyFixed).greatBlessingOfWaters
                : null });
        } catch (err) {
          console.error('assembleLiturgy error:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
          return;
        }

        // Tag blocks whose text came from the active overlay (must happen
        // BEFORE pronoun substitution, which would change the strings and
        // defeat the match).
        tagBlocksWithOverlay(blocks, 'liturgy', translation);

        // A jurisdiction's own variables for this date (git-ignored
        // local-sources/, or the private store when JURISDICTION_PUBLIC lists
        // the jurisdiction), swapped in whole-section and credited to its
        // document (stampPropers, GL-067: before the 'OCA' fallback below) —
        // the one hook every service route runs (GL-072). None →
        // the render is unchanged and the response says why (`status`),
        // never silently.
        let jurisdictionPropers;
        {
          // The day's Liturgy picks the Guide's Basil or John file (GL-088).
          const applied = applyServicePropers(blocks, { translation, service: 'liturgy', date,
            liturgy: calendarEntry.liturgy?.variant === 'basil' ? 'basil' : 'chrysostom' });
          blocks = applied.blocks;
          jurisdictionPropers = applied.jurisdictionPropers || applied.unapplied;
        }

        // Whose English is each block — the same rule the Vespers route
        // applies (api-service.js): resolved from the stored text, falling
        // back to 'OCA' only for text the corpus index does not hold. For a
        // fixed prayer that IS the OCA base; for a book hymn it is a default,
        // which scripts/provenance-sweep.js counts as `defaulted` rather than
        // trusting. Resolved BEFORE the you/your pass, which would change the
        // text and defeat the match.
        for (const b of blocks) {
          if (!b.provenance) {
            const fam = b.text ? familyOfText(b.text) : 'unknown';
            b.provenance = fam === 'unknown' ? 'OCA' : (TRANSLATION_LABEL[fam] || 'OCA');
          }
        }

        if (pronoun === 'yy') {
          for (const block of blocks) {
            if (block.text)  block.text  = applyYouYour(block.text);
            if (block.label) block.label = applyYouYour(block.label);
          }
        }

        const season = calendarEntry.liturgicalContext?.season || null;
        const tone   = calendarEntry.liturgicalContext?.tone ?? null;
        const dow    = calendarEntry.dayOfWeek || null;
        const liturgicalLabel = getDayLabel(calendarEntry, dow, season, calendarEntry.date, style, translation);
        let commemorations  = calendarEntry.commemorations || [];
        if (commemorations.length === 0) {
          const dayList = getMenaionDayListOn(date, { style });
          if (dayList) {
            commemorations = dayList.commemorations.map((title, i) => ({
              title,
              isPrincipal: i === 0,
              tone: null,
              hasStichera: false,
            }));
          }
        }
        // A jurisdiction's own saints for the day (GL-090), before the patron.
        commemorations = layerCommemorations(commemorations, overlayRubrics, date, style);
        // On the patron's own feast the header leads with him, as principal; the
        // day's other saints stay listed beneath. Tyler 12-04 showed Hotovitzky
        // in bold over St John (2026-11-30).
        if (templeDayForList) {
          const ix = commemorations.findIndex(c =>
            (c.title || '').includes(overlayRubrics.temple.title));
          if (ix !== -1) {
            commemorations = [commemorations[ix], ...commemorations.filter((_, i) => i !== ix)]
              .map((c, i) => ({ ...c, isPrincipal: i === 0 }));
          }
        }

        const variantName = calendarEntry.liturgy.variant === 'basil'
          ? 'Liturgy of St. Basil the Great'
          : 'Liturgy of St. John Chrysostom';
        const serviceName = hierarchical
          ? `Hierarchical Divine Liturgy — ${variantName}`
          : `Divine Liturgy — ${variantName}`;

        if (format === 'html') {
          const toneLabel = tone ? ` · Tone ${tone}` : '';
          renderServiceHTML(res, blocks, serviceName, `${formatDate(date)}${toneLabel}`, pronoun);
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          date,
          serviceType:    'liturgy',
          serviceVariant: hierarchical ? 'hierarchical' : 'standard',
          serviceName,
          tone,
          season,
          liturgicalLabel,
          commemorations,
          // Is today inside a feast's window, and is that a GREAT feast?
          // Surfaced so a consumer need not re-derive it — the parish rubric
          // "the patron is trumped by a feast or afterfeast" needs exactly this,
          // and `feastOnly` alone is true only ON a Great Feast.
          // NOTE the pair. `feastOnly` is true ON a Great Feast; `feastWindow`
          // is non-null on the days AROUND one and null on the feast itself.
          // A rule meaning "feast or afterfeast" is `feastOnly || feastWindow`
          // — neither alone covers it.
          feastOnly:      !!calendarEntry.liturgy?.feastOnly,
          feastWindow:    calendarEntry.liturgy?.feastWindow || null,
          // Which antiphons the Liturgy sings — the same branch the assembler
          // takes (assemblers/liturgy.js, _shared/paschal-state.js). A Feast of
          // the Lord's festal antiphons replace the Beatitudes; the Parish Book
          // (features/parish-book.md) claims only Sundays with 'typical' ones.
          antiphons: calendarEntry.liturgy?.feastAntiphons ? 'festal'
            : calendarEntry.liturgy?.paschalAntiphons12 ? 'paschal' : 'typical',
          translation: translation || null,
          // Dated seasonal layers in force for this date (empty outside every
          // window) — which set of the parish's texts this render used.
          seasonalLayers: seasonalLayers.map(l => ({ id: l.id, from: l.from, to: l.to })),
          style,
          ...(jurisdictionPropers ? { jurisdictionPropers } : {}),
          // The notice the page, booklet and Parish Book print after the
          // service when it carries a licensed text (overlays/attribution.js).
          ...attributionField(blocks),
          blocks,
        }));
      })().catch(err => {
        console.error('Liturgy route error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      });

}

module.exports = handle;
