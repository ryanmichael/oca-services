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
 *   - the days whose kontakia the Triodion or Pentecostarion supplies
 *     (`movableSeasonOwnsKontakia`): Meatfare and Cheesefare Saturdays, and
 *     every day from Clean Monday through the Saturday before All Saints.
 *     Their own kontakion holds "Now and ever…" — the OCA weekday texts print
 *     the Pentecostarion kontakion LAST, after the saint, with no Theotokion
 *     (2026-04-21, -04-30, -05-07, -05-11) — but on a weekday we do not
 *     supply it (`pentOverride` is Sundays only), and shaped here the day
 *     would close on "Steadfast Protectress", which OCA does not sing then.
 *     The pre-Lenten weekdays (Publican, Prodigal and Cheesefare weeks) ARE
 *     shaped: the Triodion appoints nothing for them, and the OCA texts carry
 *     only the Menaion's hymns (2025-02-24, 2025-02-27, 2026-02-03);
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

// Days counted from Pascha (Pascha = 0).
const MEATFARE_SATURDAY   = -57;
const CHEESEFARE_SATURDAY = -50;
const CLEAN_MONDAY        = -48;
const SATURDAY_BEFORE_ALL_SAINTS = 55;

/**
 * Does the Triodion or Pentecostarion supply this day's kontakia? True from
 * Clean Monday through the Saturday before All Saints, and on the two
 * pre-Lenten Saturdays. False on the other pre-Lenten weekdays (the Triodion
 * appoints no weekday hymns in the Publican, Prodigal and Cheesefare weeks)
 * and outside the moveable cycle. Judged by the day's position, never by the
 * row's title: in 2027 those Saturdays carry ordinary saints (the 2026 rows
 * are keyed to fixed dates), and the Triodion still owns them.
 */
function movableSeasonOwnsKontakia(sincePascha) {
  if (!Number.isFinite(sincePascha)) return false;
  if (sincePascha === MEATFARE_SATURDAY || sincePascha === CHEESEFARE_SATURDAY) return true;
  return sincePascha >= CLEAN_MONDAY && sincePascha <= SATURDAY_BEFORE_ALL_SAINTS;
}

function applyWeekdayKontakiaShape(lit, {
  patronKontakion = null, theotokion = null, sincePascha = null,
} = {}) {
  if (!lit || lit.feastOnly || !Array.isArray(lit.kontakia)) return lit;
  if (movableSeasonOwnsKontakia(sincePascha)) return lit;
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

module.exports = { applyWeekdayKontakiaShape, movableSeasonOwnsKontakia };
