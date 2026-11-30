'use strict';

const { matchOTReadings } = require('./match-ot-readings');

/**
 * The Vespers calendar entry, enriched from orthocal, that assembleForDate is
 * handed as `entryOverride`.
 *
 * ONE code path for every surface that renders the same Vespers: /api/service
 * and the HTML /service page. Until 2026-11-30 only /api/service did this, and
 * the page passed `null` — so on every feast eve with paremias the page printed
 * the Old-Testament citations without the readings, while the API (and every
 * client built on it) printed both. The page is the surface people open to
 * check our text against what they heard in church; it must not be a second,
 * poorer assembly of the same service.
 *
 * Two enrichments, chained (see the 2026-03-09 note below):
 *   1. otReadings — the declared lessons get their scripture text, paired by
 *      CITATION (match-ot-readings.js), never by position.
 *   2. Lenten weekday daily Vespers — prokeimenon entries get their pericope.
 *
 * orthocal is vendored for the canonical window (data/orthocal/), but a date
 * outside it goes to the live API. If that fails, the caller still gets a
 * usable answer: whatever was enriched before the failure, or `null` (the
 * plain entry — citations print as bracketed references). It never throws.
 *
 * @param {string} vespersDate   the liturgical date the Vespers content is from
 * @param {object} deps
 * @param {string} deps.style            calendar style (resolveStyle)
 * @param {object} deps.rubrics          the overlay rubrics bag
 * @param {Function} deps.getCalendarEntry
 * @param {Function} deps.fetchOrthocalDay
 * @returns {Promise<object|null>} the override entry, or null for "use the plain entry"
 */
async function buildVespersEntryOverride(vespersDate, { style, rubrics, getCalendarEntry, fetchOrthocalDay }) {
  let entryOverride = null;
  try {
    const baseEntry = getCalendarEntry(vespersDate, style, { rubrics });
    if (baseEntry?.vespers?.otReadings?.length > 0) {
      const orthocalData = await fetchOrthocalDay(vespersDate);
      const vesperReadings = (orthocalData.readings || []).filter(r => r.source === 'Vespers');
      // Paired by CITATION, never by position: orthocal's Vespers list is
      // not always our appointed list in our order (2026-11-08 carries
      // six, ours are at indices 1/3/5). See match-ot-readings.js.
      const enrichedReadings = matchOTReadings(baseEntry.vespers.otReadings, vesperReadings);
      entryOverride = {
        ...baseEntry,
        vespers: { ...baseEntry.vespers, otReadings: enrichedReadings },
      };
    }
    if (baseEntry?.liturgicalContext?.season === 'greatLent' &&
        baseEntry?.vespers?.serviceType === 'dailyVespers') {
      const orthocalData = await fetchOrthocalDay(vespersDate);
      const vesperReadings = (orthocalData.readings || []).filter(r => r.source === 'Vespers');
      if (vesperReadings.length > 0) {
        // Deep-clone just the prokeimenon entries so we don't mutate the shared calendar entry
        const entries = (baseEntry.vespers?.prokeimenon?.entries || []).map(e => {
          // API returns book:"OT" for all Vespers readings; match by book name in display field
          const match = vesperReadings.find(r =>
            r.display && e.reading?.book &&
            r.display.toLowerCase().startsWith(e.reading.book.toLowerCase())
          );
          if (match && match.display) {
            // Extract pericope from display (e.g. "Genesis 10.32-11.9" → "10:32–11:9")
            const raw = match.display.replace(/^[A-Za-z ]+/, '').trim();
            // Normalize: first dot between digits becomes colon, subsequent dot becomes em-dash start
            const pericope = raw.replace(/(\d+)\.(\d+)-(\d+)\.(\d+)/, '$1:$2–$3:$4')
                                .replace(/(\d+)\.(\d+)/, '$1:$2');
            return { ...e, reading: { ...e.reading, pericope } };
          }
          return e;
        });
        // Build on whatever the paremia branch above produced, not on
        // baseEntry: a Lenten weekday can be BOTH a daily Vespers with an
        // enriched prokeimenon AND a polyeleos saint with appointed
        // lessons. 2026-03-09 (the Forty Martyrs of Sebaste, a Monday in
        // Lent) is exactly that, and rebuilding from baseEntry threw away
        // all three lessons' scripture text — they rendered as bracketed
        // placeholders while orthocal held the text all along. Found
        // 2026-11-07.
        const prior = entryOverride || baseEntry;
        entryOverride = {
          ...prior,
          vespers: {
            ...prior.vespers,
            prokeimenon: { ...prior.vespers.prokeimenon, entries },
          },
        };
      }
    }
  } catch (err) {
    console.warn(`Orthocal pericope fetch failed for ${vespersDate} (non-fatal):`, err.message);
  }
  return entryOverride;
}

module.exports = { buildVespersEntryOverride };
