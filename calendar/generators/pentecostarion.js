/**
 * Pentecostarion day Vespers generator.
 *
 * Pascha → Pentecost period:
 *   - Sundays + Ascension + Pentecost: Great Vespers with Pentecostarion
 *     texts and a per-week named-feast prokeimenon
 *   - Mon–Sat: Daily Vespers with weekday prokeimenon (Saturday = Friday
 *     evening; it was special-cased onto the Sunday shape until 2026-11-29)
 *
 * Extracted from calendar-rules.js as Track D Step 8g.
 */

'use strict';

const { calculatePascha } = require('../computus');
const {
  DAY_MS,
  nowIso,
  VESPERS_SUNG_EVE,
  SATURDAY_GREAT_VESPERS_PROKEIMENON,
  vespersDailyProkeimenon,
} = require('../vespers-shared');

function generatePentecostarionDay(dateStr, dow, tone, litKey) {
  // ── Fixed tones for Pentecostarion Sundays ─────────────────────────────────
  // Each Pentecostarion Sunday has a fixed tone, not the regular Octoechos cycle.
  const PENT_SUNDAY_TONES = {
    'pentecostarion.week.2.sunday': 1, // Thomas Sunday
    'pentecostarion.week.3.sunday': 2, // Myrrhbearers
    'pentecostarion.week.4.sunday': 3, // Paralytic
    'pentecostarion.week.5.sunday': 4, // Samaritan Woman
    'pentecostarion.week.6.sunday': 5, // Blind Man
    'pentecostarion.week.7.sunday': 6, // Holy Fathers
  };
  if (PENT_SUNDAY_TONES[litKey] !== undefined) {
    tone = PENT_SUNDAY_TONES[litKey];
  }

  // ── Paschal greeting window: Pascha day through Pascha leavetaking ────────
  // "Christ is risen" is sung at the start of services from Pascha (+0)
  // through the Tuesday before Ascension (+38). After +38 (Pascha leavetaking)
  // it ceases until next Pascha. This applies to weekdays too, not just
  // Pentecostarion Sundays.
  const [py, pm, pd]  = dateStr.split('-').map(Number);
  const dateObj       = new Date(Date.UTC(py, pm - 1, pd));
  const pascha        = calculatePascha(py);
  const daysSincePascha = Math.floor((dateObj - pascha) / DAY_MS);
  const isPaschalGreeting = daysSincePascha >= 0 && daysSincePascha <= 38;

  // Saturday (Friday-evening Vespers) is NOT special-cased: it is a weekday
  // and takes the weekday path below on the `friday` Octoechos keys. It used to
  // return the ordinary-time Sunday Great Vespers shape — resurrectional
  // stichera, "The Lord is King", Psalm 92 aposticha — on a Friday evening.
  // Found 2026-11-29 (calendar/entry.js has the full note).

  // ── Named feast labels ──────────────────────────────────────────────────────
  const FEAST_NAMES = {
    'pentecostarion.week.2.sunday': 'Thomas Sunday (Antipascha)',
    'pentecostarion.week.3.sunday': 'Sunday of the Myrrhbearers',
    'pentecostarion.week.4.sunday': 'Sunday of the Paralytic',
    'pentecostarion.week.5.sunday': 'Sunday of the Samaritan Woman',
    'pentecostarion.week.6.sunday': 'Sunday of the Blind Man',
    'pentecostarion.week.7.sunday': 'Sunday of the Holy Fathers',
    'pentecostarion.ascension':     'The Ascension of our Lord',
    'pentecostarion.pentecost':     'Holy Pentecost',
  };

  const name = FEAST_NAMES[litKey] || `Pentecostarion (${dow})`;

  // ── Service type: Great Vespers for Sundays and named feasts ───────────────
  // Pentecost and Ascension are served as All-Night Vigil (Great Vespers with
  // Entrance + Litya + Blessing of Bread) per OCA rubric. The Litya stichera
  // for these feasts already exist in the Pentecostarion DB block table.
  const isNamedFeast = litKey in FEAST_NAMES;
  const isGreat      = dow === 'sunday' || isNamedFeast;
  const VIGIL_PENT_FEASTS = new Set([
    'pentecostarion.pentecost',
    'pentecostarion.ascension',
  ]);
  const isVigilFeast = VIGIL_PENT_FEASTS.has(litKey);
  const serviceType  = isVigilFeast ? 'all-night-vigil'
                     : isGreat       ? 'greatVespers'
                     :                 'dailyVespers';
  const tk           = `tone${tone}`;

  // ── Prokeimenon ────────────────────────────────────────────────────────────
  // The great prokeimena of Thomas Sunday ("Who is so great a God") and of the
  // Ascension ("Our God is in heaven") belong to the EVENING of the feast —
  // the calendar entry of the day after — and are attached there by
  // attachGreatEveningProkeimenon (calendar/entry.js). They used to be set on
  // the feast's own entry, which after the Vespers date-shift is the eve's
  // vigil: the Saturday-evening Thomas vigil sang "Who is so great a God"
  // instead of "The Lord is King", the Wednesday-evening Ascension vigil sang
  // "Our God is in heaven" instead of Wednesday's prokeimenon, and both feast
  // evenings got the plain daily one. Fixed 2026-11-29.
  // Pentecost Vigil (Saturday evening) uses the regular Saturday Great
  // Prokeimenon "The Lord is King" Tone 6 per the OCA service-text bulletin.
  // Other Sundays / named feasts: Saturday Great Prokeimenon (from Octoechos)
  // Regular weekdays (and the Ascension vigil, Wednesday evening): appointed
  // weekday prokeimenon
  let prokeimenon;
  if (litKey === 'pentecostarion.ascension') {
    prokeimenon = vespersDailyProkeimenon(dow);
  } else if (isGreat) {
    prokeimenon = { ...SATURDAY_GREAT_VESPERS_PROKEIMENON };
  } else {
    prokeimenon = vespersDailyProkeimenon(dow);
  }

  // ── Lord I Call stichera slots ────────────────────────────────────────────
  // Pentecostarion Sunday Great Vespers: 10 stichera total. Most Sundays use
  // 7 resurrectional + 3 feast idiomela. Holy Fathers Sunday is special:
  // 3 resurrectional + 3 Ascension idiomela + 4 Fathers idiomela. Thomas /
  // Ascension / Pentecost are 10 all from feast.
  // Source: OCA rubrics for Pentecostarion Sunday Great Vespers.
  const PENT_SUNDAY_LIC_LAYOUT = {
    'pentecostarion.week.2.sunday': [{ count: 10, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
    'pentecostarion.week.3.sunday': [{ count: 7, source: 'octoechos' }, { count: 3, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
    'pentecostarion.week.4.sunday': [{ count: 7, source: 'octoechos' }, { count: 3, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
    'pentecostarion.week.5.sunday': [{ count: 7, source: 'octoechos' }, { count: 3, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
    'pentecostarion.week.6.sunday': [{ count: 7, source: 'octoechos' }, { count: 3, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
    'pentecostarion.week.7.sunday': [
      { count: 3, source: 'octoechos' },
      { count: 3, category: 'ascensionIdiomela', source: 'db', label: 'For the Ascension' },
      { count: 4, category: 'fatherIdiomela',    source: 'db', label: 'For the Fathers'   },
    ],
    'pentecostarion.ascension':     [{ count: 10, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
    'pentecostarion.pentecost':     [{ count: 10, category: 'feastIdiomela', source: 'db', label: 'Stichera' }],
  };
  // Sundays/named feasts in Pentecostarion: 10 stichera per the Sunday's
  // rubric (see PENT_SUNDAY_LIC_LAYOUT above). Weekday Daily Vespers: 6
  // stichera, pulling day-of-week-specific Octoechos content (e.g. for
  // Thursday Vespers the Apostles/St. Nicholas themed stichera in the
  // week's tone). Menaion stichera are injected at runtime by the server.
  const totalStichera = (dow === 'sunday' && litKey in PENT_SUNDAY_TONES) ? 10 : 6;
  // octoechos.json weekday vespers keys are keyed by sung-evening day, not
  // liturgical day. Monday-evening Vespers (sung Mon eve, opens Tue
  // liturgically) lives at `monday.vespers`. The calendar entry's `dow` is the
  // liturgical day, so look up under the PREVIOUS day for the correct theme.
  const vespersSungEve = VESPERS_SUNG_EVE[dow] || dow;
  const weekdayKey    = `${tk}.${vespersSungEve}.vespers.lordICall`;
  const layout        = PENT_SUNDAY_LIC_LAYOUT[litKey]
    || [{ count: totalStichera, source: 'octoechos', key: weekdayKey, label: 'Octoechos' }];
  const allVerses     = Array.from({ length: totalStichera }, (_, i) => totalStichera - i);
  const licSlots      = [];
  let cursor = 0;
  for (const part of layout) {
    const verseSlice = allVerses.slice(cursor, cursor + part.count);
    if (verseSlice.length === 0) break;
    if (part.source === 'octoechos') {
      // Sundays use Saturday-evening resurrectional content; weekdays use
      // the day-of-week-specific Octoechos key passed in `part.key`.
      const octoKey = part.key || `${tk}.saturday.vespers.lordICall.resurrectional`;
      licSlots.push({
        verses: verseSlice, count: part.count,
        source: 'octoechos', key: octoKey,
        tone, label: part.label || 'Resurrectional',
      });
    } else {
      licSlots.push({
        verses: verseSlice, count: part.count,
        source: 'db', key: `${litKey}.vespers.lordICall`,
        // Select by category so the slot pulls the right idiomela
        // regardless of where they live in the source's flat hymns array.
        category: part.category,
        tone, label: part.label || 'Stichera',
      });
    }
    cursor += part.count;
  }

  // Glory: feast doxastichon from DB; Now and ever: Dogmatikon from Octoechos.
  // `ownTone`: the doxastichon is sung in its OWN tone, which the DB row
  // carries, not the week's. Without it the Myrrhbearers' "The myrrhbearing
  // women reached Thy tomb" printed Tone 2 (the week's) where the OCA text and
  // order 2026-0426 give Tone 6; Paralytic 3 for 5, Samaritan Woman 4 for 6
  // (audit D24, 2026-12-13). The numbered stichera already take their row's
  // tone (`hymn.tone ?? slot.tone` in lord-i-call.js); only the Glory didn't.
  // Same flag the Lenten Sundays use (calendar/generators/lent.js).
  const licGlory = { source: 'db', key: `${litKey}.vespers.lordICall.glory`, tone, ownTone: true };

  // "Now and ever": Dogmatikon of the tone
  const nowSlot = { source: 'octoechos', key: `${tk}.saturday.vespers.dogmatikon`, tone, label: 'Theotokion — Dogmatikon' };

  // ── Aposticha ────────────────────────────────────────────────────────────
  // Pentecostarion Sunday aposticha (OCA rubric): 1 Resurrectional + Paschal stichera
  // with Psalm 67 verses. Glory: Pentecostarion, Now and ever: "This is the day…"
  // Major feasts (Thomas, Ascension, Pentecost): all aposticha from DB.
  // Holy Fathers Sunday (week 7) is AFTER Apodosis of Pascha (Pascha+38), so
  // Paschal aposticha no longer apply — uses regular Octoechos pattern
  // (1 idiomelon + 3 resurrectional with Ps 92 verses) which is stored in DB.
  const isPentSunday = dow === 'sunday' && litKey in PENT_SUNDAY_TONES;
  const DB_FULL_APOSTICHA = new Set([
    'pentecostarion.week.2.sunday',   // Thomas Sunday
    'pentecostarion.week.7.sunday',   // Holy Fathers (after Apodosis of Pascha)
    'pentecostarion.ascension',        // Ascension
    'pentecostarion.pentecost',        // Pentecost
  ]);
  const useDbAposticha = DB_FULL_APOSTICHA.has(litKey);

  // How many stichera the DB has for this litKey (varies by feast). Holy
  // Fathers Sunday has 4 (1 resurrectional idiomelon + 3 with Ps. 92 verses);
  // Thomas/Ascension/Pentecost have 3.
  const DB_APOSTICHA_HYMN_COUNT = {
    'pentecostarion.week.2.sunday': 3,
    'pentecostarion.week.7.sunday': 4,
    'pentecostarion.ascension':     3,
    'pentecostarion.pentecost':     3,
  };

  // Thomas, Ascension and Pentecost each have ONE Aposticha doxastichon for
  // "Glory… now and ever". The OCA service texts print "Glory to the Father…;
  // now and ever…" and then a single hymn:
  //   Thomas     storage/raw/2026-0419-texts-tt.xml — Tone 5 "How great is the abundance of Thy compassion"
  //   Ascension  storage/raw/2025-0529-texts-tt.xml — Tone 6 "God has gone up with a shout"
  //   Pentecost  storage/raw/2025-0608-texts-tt.xml — Tone 8 "The arrogance of building the tower"
  // (and the -yy files alike). The DB rows match: a glory_marker directly
  // followed by a now_marker, then one hymn at position 'now'. Asking for a
  // separate Glory printed a bare "Glory…" with nothing under it (2027-05-08,
  // 06-09, 06-19 eves). Holy Fathers (week 7) has a separate Glory and Now.
  const APOSTICHA_GLORY_NOW_COMBINED = new Set([
    'pentecostarion.week.2.sunday',
    'pentecostarion.ascension',
    'pentecostarion.pentecost',
  ]);

  // Their Aposticha verses are their own psalm, not the Paschal Ps. 67 nor the
  // weekday Ps. 122 (same OCA files): Thomas Ps. 147:1-2, Ascension Ps. 46:1,5,
  // Pentecost Ps. 50:10-11. Texts in vespers-fixed.json aposticha.feastVerses.
  const APOSTICHA_VERSE_SET = {
    'pentecostarion.week.2.sunday': 'thomas',
    'pentecostarion.ascension':     'ascension',
    'pentecostarion.pentecost':     'pentecost',
  };

  let apostichaSlots, apostichaGlory, apostichaNow;
  if (useDbAposticha) {
    // Each slot must point to a specific hymn index (hymns.0, hymns.1, …) —
    // otherwise the resolver returns hymns[0] for every slot and the first
    // sticheron is repeated.
    const count = DB_APOSTICHA_HYMN_COUNT[litKey] ?? 3;
    apostichaSlots = Array.from({ length: count }, (_, i) => ({
      position: i + 1,
      source: 'db',
      key: `${litKey}.vespers.aposticha.hymns.${i}`,
      tone,
      label: 'Sticheron',
    }));
    if (APOSTICHA_GLORY_NOW_COMBINED.has(litKey)) {
      // One doxastichon for "Glory… now and ever" — see the set's comment.
      apostichaGlory = { source: 'db', key: `${litKey}.vespers.aposticha.now`, tone, combinesGloryNow: true };
      apostichaNow = null;
    } else {
      apostichaGlory = { source: 'db', key: `${litKey}.vespers.aposticha.glory`, tone };
      apostichaNow = { source: 'db', key: `${litKey}.vespers.aposticha.now`, tone, label: 'Theotokion' };
    }
  } else if (isPentSunday) {
    // 1 Resurrectional idiomelon + 4 Paschal stichera (with Ps 67 verses)
    apostichaSlots = [
      { position: 1, source: 'octoechos', key: `${tk}.saturday.vespers.aposticha.hymns.0`, tone, label: 'Resurrectional Idiomelon' },
      { position: 2, source: 'fixed', key: 'paschalAposticha.1', tone: 5, label: 'Paschal Sticheron' },
      { position: 3, source: 'fixed', key: 'paschalAposticha.2', tone: 5, label: 'Paschal Sticheron' },
      { position: 4, source: 'fixed', key: 'paschalAposticha.3', tone: 5, label: 'Paschal Sticheron' },
      { position: 5, source: 'fixed', key: 'paschalAposticha.4', tone: 5, label: 'Paschal Sticheron' },
    ];
    apostichaGlory = { source: 'db', key: `${litKey}.vespers.aposticha.glory`, tone };
    // "Now and ever": "This is the day of Resurrection..." + "Christ is risen" ×1
    apostichaNow = { source: 'fixed', key: 'paschalAposticha.now', label: 'Paschal' };
  } else {
    // Weekday Pentecostarion: use day-of-week-specific Octoechos aposticha.
    // (Sundays/named feasts are handled by the branches above.)
    // See VESPERS_SUNG_EVE — data is keyed by sung-evening day, not liturgical.
    const apostBase = `${tk}.${VESPERS_SUNG_EVE[dow] || dow}.vespers.aposticha`;
    apostichaSlots = [
      { position: 1, source: 'octoechos', key: `${apostBase}.hymns.0`, tone, label: 'Aposticha' },
      { position: 2, repeatPrevious: true },
      { position: 3, repeatPrevious: true },
    ];
    apostichaGlory = null;
    apostichaNow = { source: 'octoechos', key: `${apostBase}.theotokion`, tone, label: 'Theotokion' };
  }

  return {
    _meta: {
      generated:   true,
      generatedAt: nowIso(),
      note:        `Auto-generated ${name}. Tone ${tone}. Variable texts (source:'db') keyed by '${litKey}'.`,
    },
    date:      dateStr,
    dayOfWeek: dow,
    liturgicalContext: { season: 'pentecostarion', tone, toneSource: isPentSunday ? 'pentecostarionFixed' : 'octoechosCycle' },
    commemorations: [],
    vespers: {
      serviceType,
      rubricNote: name,
      paschalOpening: isPaschalGreeting,  // "Christ is risen" before Psalm 103 (through Pascha leavetaking)
      isPentecostarionSunday: isPentSunday, // suppress Menaion injection
      // Paschal aposticha (Ps 67 verses + Paschal stichera) only while the Paschal
      // greeting is in effect. After Apodosis (Pascha+38) — i.e. Holy Fathers
      // Sunday at Pascha+42 — the regular Saturday Vespers aposticha is used.
      paschalAposticha: isPentSunday && isPaschalGreeting,
      // Three OT prophecies for the Holy Fathers (read at Great Vespers before
      // the Litya). Scripture text is enriched from orthocal in the server route.
      // Source: OCA 2026-0524-tt.docx.
      otReadings: litKey === 'pentecostarion.week.7.sunday'
        ? [
            { order: 1, book: 'Genesis',     pericope: '14:14-20' },
            { order: 2, book: 'Deuteronomy', pericope: '1:8-11, 15-17' },
            { order: 3, book: 'Deuteronomy', pericope: '10:14-21' },
          ]
        : litKey === 'pentecostarion.pentecost'
        ? [
            { order: 1, book: 'Numbers',  pericope: '11:16-17, 24-29' },
            { order: 2, book: 'Joel',     pericope: '2:23-32' },
            { order: 3, book: 'Ezekiel',  pericope: '36:24-28' },
          ]
        : litKey === 'pentecostarion.ascension'
        ? [
            { order: 1, book: 'Isaiah',    pericope: '2:2-3' },
            { order: 2, book: 'Isaiah',    pericope: '62:10-12; 63:1-3, 7-9' },
            { order: 3, book: 'Zechariah', pericope: '14:4, 8-11' },
          ]
        : null,
      lordICall: {
        tone,
        totalStichera,
        slots:  licSlots,
        glory:  licGlory,
        now:    nowSlot,
      },
      prokeimenon,
      // Litya stichera for vigil-served Pentecostarion feasts.
      // Texts live in fixed-texts/vespers-fixed.json under `pentecostarionLitya`
      // (Sergius English Pentecostarion translation; OCA service-text docx
      // ships only an abbreviated set). See [[project-pent-litya-coverage]].
      ...(isVigilFeast ? (() => {
        const slug = litKey === 'pentecostarion.pentecost' ? 'pentecost'
                   : litKey === 'pentecostarion.ascension' ? 'ascension'
                   : null;
        if (!slug) return {};
        const counts = { pentecost: 3, ascension: 6 };
        const n = counts[slug];
        return {
          litya: {
            slots: Array.from({ length: n }, (_, i) => ({
              position: i + 1,
              source: 'fixed',
              key: `pentecostarionLitya.${slug}.stichera.${i}`,
              label: 'Litya Sticheron',
            })),
            now: {
              source: 'fixed',
              key: `pentecostarionLitya.${slug}.now`,
              label: 'Glory/Both-now doxastichon',
              combinesGloryNow: true,
            },
          },
        };
      })() : {}),
      aposticha: {
        slots: apostichaSlots,
        ...(APOSTICHA_VERSE_SET[litKey] ? { verseSet: APOSTICHA_VERSE_SET[litKey] } : {}),
        ...(apostichaGlory ? { glory: apostichaGlory } : {}),
        ...(apostichaNow ? { now: apostichaNow } : {}),
      },
      troparia: {
        slots: (() => {
          // Hard-coded: which feasts have a feast troparion in the DB
          const DB_ONLY_TROPARION  = new Set(['pentecostarion.ascension', 'pentecostarion.pentecost']);
          const DB_GLORY_TROPARION = new Set(['pentecostarion.week.7.sunday']); // resurrectional + DB at Glory
          const dbKey    = `${litKey}.vespers.troparia`;
          const dismissal = { position: 'now', tone, source: 'octoechos', key: `${tk}.saturday.vespers.dismissalTheotokion`, label: 'Dismissal Theotokion' };
          // The three below follow the OCA service texts; the DB rows carry the
          // same structure (test/contracts/pentecostarion-sunday-troparia).
          // Until 2026-12-10 all three closed with the Octoechos dismissal
          // Theotokion instead.
          if (litKey === 'pentecostarion.week.2.sunday') {
            // Thomas: "From the sealed tomb" alone, "sung once at Great Vespers,
            // thrice at Vigil" (OCA 2026-0419). No Glory, no Theotokion.
            return [
              { order: 1, tone, source: 'db', key: dbKey, label: 'Troparion' },
            ];
          }
          if (litKey === 'pentecostarion.week.3.sunday') {
            // Myrrhbearers: Resurrection T2; Glory: "The noble Joseph"; Now:
            // "The Angel came to the myrrhbearing women" (OCA 2026-0426).
            return [
              { order: 1,          tone, source: 'db', key: dbKey, label: 'Troparion' },
              { position: 'glory', tone, source: 'db', key: dbKey, label: 'Pentecostarion' },
              { position: 'now',   tone, source: 'db', key: dbKey, label: 'Pentecostarion' },
            ];
          }
          if (litKey === 'pentecostarion.week.5.sunday') {
            // Samaritan Woman, in the Midfeast's afterfeast: Resurrection;
            // "Glory… now and ever…": Midfeast T8 "In the middle of the feast"
            // (OCA 2025-0518). The Resurrection troparion stays on the
            // Octoechos so a parish Octoechos overlay still reaches it.
            return [
              { order: 1,        tone, source: 'octoechos', key: `${tk}.saturday.vespers.troparion`, label: 'Resurrectional Troparion' },
              { position: 'now', tone, source: 'db',        key: dbKey,                              label: 'Midfeast' },
            ];
          }
          if (DB_ONLY_TROPARION.has(litKey)) {
            return [
              { order: 1,          tone, source: 'db',       key: dbKey,                                     label: 'Troparion' },
              dismissal,
            ];
          }
          if (DB_GLORY_TROPARION.has(litKey)) {
            // Holy Fathers Sunday (week 7): Resurrection + DB Glory (Fathers T8) + DB Now (Ascension T4).
            // The DB has the proper Now-and-ever theotokion for the day, which
            // supersedes the Saturday Vespers dismissal theotokion during the
            // Ascension afterfeast.
            return [
              { order: 1,          tone, source: 'octoechos', key: `${tk}.saturday.vespers.troparion`, label: 'Resurrectional Troparion' },
              { position: 'glory', tone, source: 'db',        key: dbKey,                              label: 'Feast Troparion' },
              { position: 'now',   tone, source: 'db',        key: dbKey,                              label: 'Feast Theotokion' },
            ];
          }
          // Weeks 4-6: resurrectional troparion from Octoechos only
          return [
            { order: 1, tone, source: 'octoechos', key: `${tk}.saturday.vespers.troparion`, label: 'Resurrectional Troparion' },
            dismissal,
          ];
        })(),
      },
    },
  };
}

module.exports = { generatePentecostarionDay };
