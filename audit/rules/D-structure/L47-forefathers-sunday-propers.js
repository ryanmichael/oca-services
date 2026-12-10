'use strict';

// The Sunday of the Holy Forefathers (the Sunday in Dec 11-17) sings its OWN
// prokeimenon and alleluia IN PLACE of the Octoechos pair, and adds "Rejoice
// in the Lord…" as a second koinonikon. Every Forefathers order in
// reference/orders/ prints only "Prokeimenon: Forefathers, Tone 4" and
// "Alleluia: Forefathers, Tone 4" (2022-1211, 2023-1217, 2024-1215,
// 2025-1214, 2026-1213), and both koinonika.
//
// Surfaced 2026-12-10 against the choir packet (docs/choir-packets/2026-12-10):
// every year sang the Tone-of-the-week pair and one koinonikon, and in 2027
// the Forefathers' troparion would have gone to MONDAY 12-13. audit:date was
// 0/0/0. So this rule asserts identity and position, not counts:
//   - the FIRST prokeimenon refrain is the Forefathers' text, at Tone 4
//   - the Alleluia rubric says Tone 4 and its FIRST verse is Ps 98:6
//   - a koinonikon "Rejoice in the Lord…" follows "Praise the Lord…"
//
// Detection is independent of the wiring it guards: the Luke 14:16-24 Gospel
// comes from orthocal, not from the forefathersSunday hook. L15/L20 exclude
// the same window, as they do for the Sunday Before the Exaltation (L41).

const FF_PROK = /^Blessed art Thou, O Lord,? (the )?God of our fathers/i;
const FF_ALL  = /^V\. Moses and Aaron were among His priests/i;

module.exports = {
  id:             'L47-forefathers-sunday-propers',
  family:         'structure',
  severity:       'high',
  description:    'Sunday of the Forefathers sings its own Tone-4 prokeimenon and alleluia in place of the Octoechos pair, and "Rejoice in the Lord" as a second koinonikon. Regression class discovered 2026-12-10.',
  needsAssembled: true,
  appliesTo: (ctx) => {
    if (ctx.service !== 'liturgy' || ctx.dow !== 'sunday') return false;
    const md = (ctx.date || '').slice(5);
    return md >= '12-11' && md <= '12-17';
  },
  check: (ctx) => {
    const blocks = ctx.assembled?.blocks || [];
    // Independent signal: orthocal appointed the Forefathers' Gospel.
    const gospelRef = blocks.some(b => b.section === 'Gospel Reading' && b.type === 'rubric'
      && /^Luke 14\.16-24/.test(b.text || ''));
    if (!gospelRef) return [];

    const findings = [];
    const prokHymns = blocks.filter(b => b.section === 'Prokeimenon' && b.type === 'hymn');
    if (!prokHymns[0] || !FF_PROK.test(prokHymns[0].text || '') || prokHymns[0].tone !== 4) {
      findings.push({
        message: `Forefathers Sunday prokeimenon is "${(prokHymns[0]?.text || '').slice(0, 50)}" (Tone ${prokHymns[0]?.tone ?? '?'}); expected Tone 4 "Blessed art Thou, O Lord God of our fathers…" as the FIRST prokeimenon.`,
        hint:    'Check the forefathersSunday branch of the prokeimenon chain in liturgy-from-orthocal.js.',
      });
    }

    const allRubric = blocks.find(b => b.section === 'Alleluia' && b.type === 'rubric');
    const allVerses = blocks.filter(b => b.section === 'Alleluia' && b.type === 'verse');
    if (!allRubric || !/Tone 4\b/.test(allRubric.text || '') || !allVerses[0] || !FF_ALL.test(allVerses[0].text || '')) {
      findings.push({
        message: `Forefathers Sunday alleluia is "${(allRubric?.text || '').slice(0, 30)}" / "${(allVerses[0]?.text || '').slice(0, 50)}"; expected Tone 4 "Moses and Aaron were among His priests" as the FIRST verse.`,
        hint:    'Check the forefathersSunday branch of the alleluia chain in liturgy-from-orthocal.js.',
      });
    }

    const ch = blocks.filter(b => b.section === 'Communion Hymn' && b.type === 'hymn').map(b => b.text || '');
    const iPraise  = ch.findIndex(t => /^Praise the Lord from the heavens/.test(t));
    const iRejoice = ch.findIndex(t => /^Rejoice in the Lord/.test(t));
    if (iPraise < 0 || iRejoice <= iPraise) {
      findings.push({
        message: 'Forefathers Sunday koinonikon: expected "Praise the Lord from the heavens…" followed by "Rejoice in the Lord, O ye righteous…".',
        hint:    'Check prescribedSecondKoinonikon / forefathersProper.communionHymn in liturgy-from-orthocal.js.',
      });
    }
    return findings;
  },
};
