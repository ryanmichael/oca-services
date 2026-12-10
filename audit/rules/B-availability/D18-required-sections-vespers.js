'use strict';

// Vespers skeleton — the sections that must be present on every Vespers, Great
// or Daily.
//
// WHY THIS EXISTS. Liturgy has L5 and Sunday Matins has M1, but Vespers had NO
// required-sections rule at all. That mattered because roughly a dozen Vespers
// rules open with `if (!blocks.length) return []` — a reasonable early exit ONLY
// when something else reports the section missing. With nothing behind them, an
// entire Vespers section could vanish and the audit would stay green: every rule
// that cared would quietly decline to run.
//
// That is the same shape of blind spot that let the Sunday Matins prokeimenon
// render empty on 15 of 51 Sundays (see d85e3a3 and M14's absence check).
//
// The list is DERIVED, not guessed: it is the intersection of section labels
// across all 365 days of 2026, so it holds for Great Vespers, Daily Vespers,
// Lenten weekdays and the Pentecostarion alike. Anything that varies by season
// or rank — Kathisma, The Entrance, Aposticha, Troparia, Little Litany — is
// deliberately absent, because a rule that fires on legitimate variation gets
// suppressed and then protects nothing.
const REQUIRED = [
  'Opening',
  'Psalm 103',
  'The Peace Litany',
  'Lord, I Have Cried',
  'Gladsome Light',
  'Evening Prokeimenon',
  'Vouchsafe, O Lord',
  'Litany of Completion',
  'Nunc Dimittis',
  'Litany of Fervent Supplication',
  'Dismissal',
];

module.exports = {
  id:             'D18-vespers-required-sections',
  family:         'availability',
  severity:       'high',
  description:    'Vespers must include the skeleton sections common to every form.',
  needsAssembled: true,
  appliesTo: (ctx) => ctx.service === 'vespers',
  check: (ctx) => {
    const blocks = ctx.assembled?.blocks || [];
    // Unlike the rules this backstops, an EMPTY render is itself the failure —
    // do not return clean on it.
    if (!blocks.length) {
      return [{
        message: 'Vespers rendered no blocks at all.',
        hint:    'The assembler produced an empty service; check the calendar entry for this date.',
      }];
    }

    // Vesperal Liturgy and Kneeling Vespers are served through their own
    // endpoints and assemblers with different skeletons; they are audited by the
    // V*/HW* rules, not this one.
    const name = ctx.assembled?.serviceName || '';
    if (/Vesperal Liturgy|Kneeling/i.test(name)) return [];

    // At an All-Night Vigil, Great Vespers takes NO dismissal of its own: after
    // the Blessing of Loaves the priest gives "The blessing of the Lord be upon
    // you…" and Matins follows immediately, with one dismissal closing the whole
    // service. reference/orders/2024-0908-order-services.txt prints the two
    // endings as explicit alternatives ("If a Vigil is Served" / "Or, if Great
    // Vespers alone is served").
    //
    // The REQUIRED list above was derived as the intersection across 2026 at a
    // time when every Vespers still emitted a dismissal, vigils included — which
    // was itself the bug. Narrowing the list here rather than dropping
    // 'Dismissal' outright keeps the check at full strength everywhere else.
    // Amended 2026-09-08 alongside /api/vigil.
    const isVigil = ctx.calendarEntry?.vespers?.serviceType === 'all-night-vigil';
    // Bright Week (`paschalEnding`, calendar/generators/bright-week.js): the OCA
    // texts end Vespers on the Aposticha's "Christ is risen (thrice)" and go
    // straight to the Paschal dismissal — no "Lord, now lettest Thou", no
    // Trisagion prayers, no Troparia (storage/raw/2026-0413…0418-texts-tt.xml;
    // features/bright-week-vespers-ending.md). Assert that ending instead of
    // requiring the Nunc Dimittis. Amended 2026-12-10.
    const paschalEnding = !!ctx.calendarEntry?.vespers?.paschalEnding;
    let required = isVigil ? REQUIRED.filter(s => s !== 'Dismissal') : REQUIRED;
    if (paschalEnding) required = required.filter(s => s !== 'Nunc Dimittis');

    const present = new Set(blocks.map(b => b.section).filter(Boolean));
    if (paschalEnding) {
      const order = [];
      for (const b of blocks) if (b.section && order[order.length - 1] !== b.section) order.push(b.section);
      const ap = order.lastIndexOf('Aposticha');
      const wrong = ['Nunc Dimittis', 'Troparia'].filter(s => present.has(s));
      if (wrong.length || ap < 0 || order[ap + 1] !== 'Dismissal' || ap + 2 !== order.length) {
        return [{
          message: `Bright Week Vespers must end Aposticha → Dismissal; got ${order.slice(Math.max(ap, 0)).join(' → ')}`
                 + (wrong.length ? ` (has ${wrong.join(', ')})` : '') + '.',
          hint:    'The paschalEnding branch of assembleVespers; features/bright-week-vespers-ending.md.',
        }];
      }
    }
    const missing = required.filter(s => !present.has(s));
    if (!missing.length) return [];
    return [{
      message: `Vespers missing required section(s): ${missing.join(', ')}.`,
      hint:    'A load-bearing section was dropped before render. Check assembleVespers and the '
             + 'service-structure spec for the branch this date took (Great vs Daily, Lenten, Pentecostarion).',
    }];
  },
};
