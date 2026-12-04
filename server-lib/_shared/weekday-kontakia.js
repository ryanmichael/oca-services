'use strict';

/**
 * Weekday Liturgy kontakia: the "Glory…" / "Now and ever…" shape.
 *
 * The Sunday restructure in routes/api-liturgy.js gives every ordinary Sunday
 * the OCA shape — kontakia read unconnected, "Glory…" before the day's
 * kontakion, "Now and ever…" before the Theotokion-Kontakion ("Steadfast
 * Protectress"). Weekdays never got it: they printed the bare kontakia with no
 * Glory/Now at all, and the generic Beatitudes printed a Glory/Now that is not
 * sung without troparia (antiphons.js). Heard at St John of Damascus, Tyler,
 * on his feast, 2026-12-04: the Glory/Now came among the kontakia.
 *
 * The weekday shape is the Sunday shape without the Resurrection kontakion:
 *
 *   Kontakion of the Patron of the Temple            (unconnected, if he sings)
 *   any further day kontakia, in rank order          (unconnected)
 *   Glory…       → the day's own (first) kontakion
 *   Now and ever → Theotokion-Kontakion, or the Feast's kontakion in a feast
 *                  window (tagged `feastCycle` upstream)
 *
 * With no day kontakion the patron takes the Glory. A feast-window kontakion
 * standing alone takes a combined "Glory… now and ever…", as a Great Feast's
 * does. See features/weekday-kontakia-glory-now.md.
 *
 * Left untouched — each already has its own order:
 *   - a list where any kontakion already carries a connector;
 *   - feast-only days (Great Feasts), which set their own connector upstream;
 *   - the Triodion and Pentecostarion (`movableSeason`), whose own kontakion
 *     holds "Now and ever…" and is NOT tagged `feastCycle` upstream: shaped
 *     here it would take the Glory with "Steadfast Protectress" after it;
 *   - a day carrying a moveable-cycle kontakion that is not tagged
 *     `feastCycle` (e.g. "Second Day of the Nativity", a lesser feast's
 *     window) — same reason; no order in hand says how those connect;
 *   - an empty list.
 *
 * Mutates `lit.kontakia` in place, as the Sunday branch does.
 */
const { MOVEABLE_CYCLE_TITLE } = require('../sources/menaion-principal');

const GLORY     = 'Glory to the Father, and to the Son, and to the Holy Spirit.';
const NOW       = 'Now and ever, and unto ages of ages. Amen.';
const GLORY_NOW = 'Glory to the Father, and to the Son, and to the Holy Spirit. Now and ever, and unto ages of ages. Amen.';

// "Kontakion of <titles>, Tone N:" → "<titles>"
const titleOf = (k) => (/^Kontakion of (.+?), Tone \d+:?\s*$/.exec((k && k.rubric) || '') || [])[1] || '';

function applyWeekdayKontakiaShape(lit, {
  patronKontakion = null, theotokion = null, movableSeason = false,
} = {}) {
  if (!lit || lit.feastOnly || movableSeason || !Array.isArray(lit.kontakia)) return lit;
  if (!lit.kontakia.length) return lit;
  if (lit.kontakia.some(k => k && k.connector)) return lit;
  if (lit.kontakia.some(k => k && !k.feastCycle && MOVEABLE_CYCLE_TITLE.test(titleOf(k)))) return lit;

  const feastK  = lit.kontakia.find(k => k && k.feastCycle) || null;
  const dayKs   = lit.kontakia.filter(k => k && k !== feastK);
  // On his own feast the patron is already in the list (applyTemplePrincipal
  // + the templeDay branch); never print him twice.
  const patronListed = !!patronKontakion
    && dayKs.some(k => k.text === patronKontakion.text);
  const patronExtra = patronKontakion && !patronListed ? patronKontakion : null;

  let gloryK = null;
  let extraKs = [];
  if (dayKs[0]) {
    gloryK  = dayKs[0];
    extraKs = [...(patronExtra ? [patronExtra] : []), ...dayKs.slice(1)];
  } else if (patronExtra) {
    gloryK = patronExtra;
  }

  if (!gloryK) {
    if (feastK) lit.kontakia = [{ ...feastK, connector: GLORY_NOW }];
    return lit;
  }

  const nowK = feastK
    ? { ...feastK, connector: NOW }
    : theotokion && theotokion.text
      ? { tone: theotokion.tone, rubric: theotokion.rubric, text: theotokion.text,
          connector: NOW, theotokion: true }
      : null;

  lit.kontakia = [
    ...extraKs.map(k => ({ ...k, connector: null })),
    { ...gloryK, connector: nowK ? GLORY : GLORY_NOW },
    ...(nowK ? [nowK] : []),
  ];
  return lit;
}

module.exports = { applyWeekdayKontakiaShape };
