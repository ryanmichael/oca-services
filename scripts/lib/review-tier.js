'use strict';
/**
 * Review tier for a measured ticket (Option E of the 12-21 velocity review).
 *
 *   light  the change cannot reach anyone yet: Antiochian work, the
 *          Antiochian church not turned on, and the train measured NO
 *          render change for the base or Tyler, no red flag, no migration,
 *          no new repo-wide failure, passing tests that fail when the
 *          change is taken out, and no file on a surface the train does
 *          not render (UI, day list and search, boot, base texts).
 *          The round may MERGE it without settling questions of Antiochian
 *          PRACTICE (is this what the Guide means?); those are deferred to
 *          the full review at turn-on (GL-070), and act labels the ticket
 *          `turn-on-review` so none is forgotten.
 *   full   everything else: the usual bar (any doubt = BLOCK).
 *
 * Light changes what the reviewer may leave open, never the mechanical
 * gates: CHANGES and BLOCK work as before, and code correctness (guards,
 * tests, falsification, corpus-run) is still judged in full.
 *
 * Pure functions; the train (scripts/review-train.js) computes the tier and
 * scripts/dg-round.js checks it again at mark and at act.
 */

const fs = require('node:fs');
const path = require('node:path');

// Paths the train's render diff (vespers/vigil/matins/liturgy × base/Tyler)
// does not cover: a change there can reach every user unseen by the train.
const SHARED_SURFACES = [
  [/^public\//, 'the UI'],
  [/^server-lib\/search\//, 'the day list and search'],
  [/^server-lib\/routes\/index\.js$/, 'route dispatch'],
  [/^server-lib\/boot\//, 'boot'],
  [/^server\.js$/, 'the server'],
  [/^server-lib\/parish-book\//, 'the Parish Book'],
  [/^parish-books\//, 'a Parish Book edition'],
  [/^fixed-texts\/(?!translations\/antiochian)/, 'a non-Antiochian fixed text'],
  [/^variable-sources\//, 'the variable sources'],
  [/^storage\//, 'the database'],
  [/^\.github\//, 'CI'],
];

/** Is the Antiochian church served to the public (turned on)? */
function antiochianLive(root) {
  try {
    const churches = require(path.join(root, 'server-lib/overlays/churches.js')).getChurches();
    const a = churches.find(c => c.id === 'antiochian');
    if (a && a.readiness && a.readiness !== 'coming') return 'the church list marks it ' + a.readiness;
  } catch (e) {
    return `cannot read the church list (${e.message}): treated as live`;
  }
  try {
    const t = fs.readFileSync(path.join(root, '.dg/issues/GL-070.md'), 'utf8');
    if (/^status: *done\b/m.test(t)) return 'GL-070 (turn-on) is done';
  } catch { /* no ticket: fine */ }
  return null;
}

/**
 * @param t        a train ticket: { labels, merge, redFlags, migrations,
 *                 baselineGrowth, testResults, falsification, files }
 * @param ctx      { renderChanges: number of renders the train attributes to
 *                 this ticket, orphanChanges: renders no merge explains,
 *                 newCheckFailures: repo-wide checks that newly fail,
 *                 live: antiochianLive() }
 * @returns { tier: 'light'|'full', why: string[] }  why = the reasons it is
 *          NOT light (empty when light)
 */
function reviewTier(t, ctx) {
  const why = [];
  if (!(t.labels || []).includes('antiochian')) why.push('not an Antiochian ticket');
  if (ctx.live) why.push(`Antiochian is live (${ctx.live})`);
  if (t.merge !== 'clean') why.push(`merge ${t.merge || 'not run'}`);
  if ((t.redFlags || []).length) why.push(`red flags: ${t.redFlags.join(', ')}`);
  if ((t.migrations || []).length) why.push('has migrations');
  if (t.baselineGrowth && t.baselineGrowth.exit !== 0) why.push('baseline growth');
  if (!t.testResults) why.push('tests not run');
  else if (!t.testResults.length) why.push('no tests changed');
  else if (t.testResults.some(r => !r.pass)) why.push('a test fails');
  if (!/^ok\b/i.test(String(t.falsification || ''))) why.push(`falsification: ${String(t.falsification || 'not run').split(':')[0]}`);
  if (ctx.renderChanges) why.push(`${ctx.renderChanges} base/Tyler render(s) changed`);
  if (ctx.orphanChanges) why.push(`${ctx.orphanChanges} render change(s) no merge explains`);
  if (ctx.newCheckFailures) why.push(`${ctx.newCheckFailures} repo-wide check(s) newly fail`);
  const shared = (t.files || []).flatMap(f => SHARED_SURFACES.filter(([re]) => re.test(f)).map(([, w]) => `${f} (${w})`));
  if (shared.length) why.push(`touches ${shared.join(', ')}`);
  return { tier: why.length ? 'full' : 'light', why };
}

module.exports = { reviewTier, antiochianLive, SHARED_SURFACES };
