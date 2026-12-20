'use strict';

/**
 * The visitor's date, from `?today=`. UTC turns over in the American evening,
 * the hour of Vespers, when tonight's service would already count as
 * yesterday's. The client sends its own date; anything over a day from the
 * server's is ignored.
 */
function visitorToday(asked) {
  const utc = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asked || '')) return utc;
  return Math.abs(Date.parse(asked) - Date.parse(utc)) <= 24 * 60 * 60 * 1000 ? asked : utc;
}

module.exports = { visitorToday };
