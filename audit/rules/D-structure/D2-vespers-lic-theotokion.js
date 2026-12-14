'use strict';

// Lord-I-Call structural integrity: when a Menaion Glory (doxastichon) is
// rendered, the section must continue with a Now-and-ever doxology and a
// Theotokion hymn. The historic gap was `combinesGloryNow: !lic.now` silently
// collapsing the two doxologies and dropping the Theotokion on every weekday
// Daily Vespers with a saint (fixed in commit a3b0e8c).

module.exports = {
  id:             'D2-vespers-lic-theotokion',
  family:         'structure',
  severity:       'high',
  description:    'When LIC has a Menaion Glory, the section must contain a Now-and-ever Theotokion (not just a collapsed Glory+Now).',
  needsAssembled: true,
  appliesTo: (ctx) => ctx.service === 'vespers',
  check: (ctx) => {
    const blocks = ctx.assembled?.blocks || [];
    if (!blocks.length) return [];
    const lic = blocks.filter(b => b.section === 'Lord, I Have Cried');
    if (!lic.length) return [];

    // Find the Glory doxology + the following hymn.
    const gloryIdx = lic.findIndex(b =>
      b.type === 'doxology' &&
      /^Glory to the Father/i.test(b.text || '') &&
      !/now and ever/i.test(b.text || '')
    );
    if (gloryIdx === -1) return [];   // either no Menaion Glory, or Glory+Now still collapsed

    // After Glory + doxastichon hymn we expect a Now-and-ever doxology + Theotokion.
    const tail = lic.slice(gloryIdx + 1);
    const nowIdx = tail.findIndex(b =>
      b.type === 'doxology' && /^Now and ever/i.test(b.text || '')
    );
    const hasNow = nowIdx !== -1;
    // The Now-and-ever must carry a hymn — asserted by POSITION (the block
    // right after the "Now and ever" doxology), not by its label. Usually it
    // is a Theotokion, or the week's Dogmatikon on Saturday evening; but on a
    // co-celebrated feast it is the feast's own hymn: 01-01 sings "Now and
    // ever… (for the Circumcision)" (reference/scrape/2024-01-01.docx). That
    // hymn used to print under the spec's hard-coded label "Theotokion", which
    // is all this rule's old /theotokion|dogmatikon/ label test ever read, so
    // the position test is no weaker. Changed 2026-12-14 when the label began
    // naming the feast.
    const nowHymn = hasNow ? tail[nowIdx + 1] : null;
    const hasTheotokion = !!(nowHymn && nowHymn.type === 'hymn' && String(nowHymn.text || '').trim());
    const issues = [];
    if (!hasNow)         issues.push({ message: 'LIC Glory present but no separate "Now and ever" doxology follows (Glory+Now collapsed).' });
    if (!hasTheotokion)  issues.push({ message: 'LIC Glory present but no Theotokion hymn at Now-and-ever.' });
    return issues;
  },
};
