'use strict';

// The churches a visitor can pray with when they have no parish, plus the ones
// we can't serve yet. ONE ordered list: the parish sheet's "Without a parish"
// and "Coming" sections show it top to bottom, and /api/interest accepts only
// its Coming ids. Spec: features/church-list.md.
//
// Why a curated list and not the manifests: until 2026-12-13 the app listed
// every manifest, and 8 of 11 choices rendered the base text under another
// name, or only moved the calendar. A church appears here as ready/partial
// only when its texts differ from the base (INV-19, test/contracts/
// church-list.test.js). Every other non-parish manifest is `listed: false`.
//
// The copy is what a reader sees on the sheet. Write it that way: whose texts,
// from which books. Never "overlay", "stack" or "layer".
//
// readiness:
//   ready    the texts are here.
//   partial  some texts are here; `gap` says which, and what stands in.
//   coming   nothing yet. translationId is null; choosing one only asks
//            (GET /api/interest?church=<id>).
//
// `style` (the calendar) is not written here. It is read from the
// translation's manifest chain, the same way a service request resolves it,
// and the blurb's closing "New/Old Calendar." follows it, so the two cannot
// disagree.

const { getOverlayStyle } = require('./style');

const CHURCHES = [
  {
    id: 'oca',
    name: 'Orthodox Church in America',
    jurisdiction: 'oca',
    readiness: 'ready',
    translationId: 'oca',
    text: "The OCA's own texts: the priest's prayers from St. Tikhon's Service Book, the hymns from the OCA's weekly service texts.",
    // One church, two ways to sing its Sunday hymns (Ryan, 2026-12-13: "one
    // category for OCA and then a sub selection"). The first variant is the
    // church's own translationId. Each variant must render words unlike every
    // other choice (INV-19a), or it is no choice.
    variantsLabel: 'Sunday hymns',
    variants: [
      {
        id: 'oca',
        name: 'OCA',
        translationId: 'oca',
        text: "The OCA's own translation of the Sunday hymns of the eight tones.",
      },
      {
        id: 'myrrhbearers',
        name: 'Holy Myrrh-bearers',
        translationId: 'myrrhbearers',
        text: "The Sunday hymns of the eight tones (Saturday Vespers, Sunday Matins and the Beatitudes) as Holy Myrrh-bearers, Etna, California, translate them, used with their permission. Everything else is the OCA's.",
      },
    ],
  },
  {
    id: 'rocor',
    name: 'Russian Orthodox Church Outside of Russia',
    jurisdiction: 'rocor',
    readiness: 'partial',
    translationId: 'rocor',
    text: "The Russian Church Abroad's texts, as Holy Trinity Monastery, Jordanville, prints them.",
    // Checked against /api/translations/rocor/diff (liturgy + vespers) on
    // 2026-12-13. church-list.test.js INV-19c pins each differing key to a
    // phrase here, so new Jordanville texts fail the test until this is updated.
    gap: 'So far from Jordanville: the Creed, the Lord\'s Prayer, the Beatitudes, the first two antiphons and the prayer before Communion at the Liturgy, and "Blessed is the man" at Vespers. Everything else is the OCA\'s for now.',
  },
  // ── Coming ──────────────────────────────────────────────────────────────
  // The `antiochian` translation id still resolves (the ?preview=demo link,
  // projects/antiochian-liturgy). It flips to ready here once that project's
  // texts are licensed; until then it renders the base, so it is Coming.
  { id: 'antiochian', name: 'Antiochian Archdiocese',          jurisdiction: 'antiochian' },
  { id: 'goa',        name: 'Greek Orthodox Archdiocese',      jurisdiction: 'goa' },
  { id: 'serbian',    name: 'Serbian Orthodox Church',         jurisdiction: 'serbian' },
  { id: 'georgian',   name: 'Georgian Orthodox Church',        jurisdiction: 'georgian' },
  { id: 'romanian',   name: 'Romanian Orthodox Church',        jurisdiction: 'romanian' },
  { id: 'bulgarian',  name: 'Bulgarian Orthodox Church',       jurisdiction: 'bulgarian' },
  { id: 'other',      name: 'Another church',                  jurisdiction: null },
];

const CALENDAR_LINE = { new: 'New Calendar.', old: 'Old Calendar.' };

/** The ordered church list, as served in GET /api/translations → `churches`.
 *  A church with `variants` is one row; its variants are a sub-choice, each
 *  with its own translationId. The church's translationId is its first. */
function getChurches() {
  return CHURCHES.map(c => {
    if (!c.readiness || c.readiness === 'coming') {
      return {
        id: c.id,
        name: c.name,
        jurisdiction: c.jurisdiction,
        readiness: 'coming',
        translationId: null,
        style: null,
        blurb: c.id === 'other'
          ? "Your church isn't listed yet."
          : `The ${c.name}'s texts aren't here yet.`,
      };
    }
    // Same fallback as resolveStyle(): no style in the chain means 'new'.
    const style = getOverlayStyle(c.translationId) || 'new';
    const out = {
      id: c.id,
      name: c.name,
      jurisdiction: c.jurisdiction,
      readiness: c.readiness,
      translationId: c.translationId,
      style,
      blurb: `${c.text} ${CALENDAR_LINE[style]}`,
    };
    if (c.gap) out.gap = c.gap;
    if (c.variants) {
      out.variantsLabel = c.variantsLabel;
      out.variants = c.variants.map(v => ({
        id: v.id,
        name: v.name,
        translationId: v.translationId,
        style: getOverlayStyle(v.translationId) || 'new',
        blurb: v.text,
      }));
    }
    return out;
  });
}

/** The church a Coming id names, or null. Exact match only: /api/interest
 *  logs the id from this list, never the value it was given. */
function findComingChurch(id) {
  if (typeof id !== 'string') return null;
  const c = CHURCHES.find(x => x.id === id);
  if (!c || (c.readiness && c.readiness !== 'coming')) return null;
  return c;
}

module.exports = { getChurches, findComingChurch };
