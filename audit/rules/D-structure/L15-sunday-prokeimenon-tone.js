'use strict';

// On every ordinary-time Sunday Liturgy the Prokeimenon section must contain
// a hymn at the Octoechos cycle tone (assembled.tone). Polyeleos+ saints
// falling on Sunday co-celebrate a second festal prokeimenon at their own
// tone — that's expected and is why this rule does a *presence* check
// ("at least one prokeimenon hymn at the Octoechos tone") rather than an
// all-hymns-match check.
//
// Excluded: pre-Lenten, Triodion, Great Lent, Bright Week, and Pentecostarion
// — all of those use season-specific prokeimena that don't follow the
// Octoechos cycle.

module.exports = {
  id:             'L15-sunday-prokeimenon-tone',
  family:         'structure',
  severity:       'high',
  description:    'Sunday Prokeimenon tone equals assembled.tone (Octoechos cycle).',
  needsAssembled: true,
  appliesTo: (ctx) => {
    if (ctx.service !== 'liturgy') return false;
    if (ctx.dow !== 'sunday') return false;
    if (ctx.season !== 'ordinaryTime') return false;
    // The Sunday of the Forefathers (Dec 11-17) sings its own Tone-4
    // prokeimenon IN PLACE of the Octoechos one; L47 owns it (2026-12-10).
    const md = (ctx.date || '').slice(5);
    if (md >= '12-11' && md <= '12-17') return false;
    return true;
  },
  check: (ctx) => {
    // The Sunday before the Theophany (Jan 2-5) has its own Tone-6 prokeimenon in
    // place of the Octoechos one (orders 2025-0105, 2026-0104, 2027-0103).
    const md = (ctx.date || '').slice(5);
    const beforeTheophany = md >= '01-02' && md <= '01-05';
    const expectedTone = beforeTheophany ? 6 : ctx.assembled?.tone;
    if (!expectedTone) return [];

    const label = (ctx.assembled?.liturgicalLabel || '').toLowerCase();
    if (/transfiguration|nativity of (christ|our lord)|theophany|elevation of the cross|meeting of (the )?lord|annunciation|ascension/.test(label)) {
      return [];
    }

    const prokHymns = (ctx.assembled?.blocks || [])
      .filter(b => b.section === 'Prokeimenon' && b.type === 'hymn' && b.tone != null);
    if (!prokHymns.length) return [];

    if (prokHymns.some(b => b.tone === expectedTone)) return [];
    const tones = prokHymns.map(b => b.tone).join(', ');
    return [{
      message: `Sunday Prokeimenon section has no hymn at the ${beforeTheophany ? 'Sunday before Theophany\'s' : 'Octoechos'} tone (expected tone ${expectedTone}, got tone(s) ${tones}).`,
      hint:    'Prokeimenon selector is reading a different tone than the Octoechos selector — check the liturgy prokeimenon builder.',
    }];
  },
};
