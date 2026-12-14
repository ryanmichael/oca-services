'use strict';

// Parish-admin Verification page — how much of what the choir sings a
// director's sheet has confirmed (Ryan, 2026-12-13: a summary page in
// parish-admin, not per-hymn marks on the service page).
//
// READ-ONLY, and it never recomputes. The figures are the verification
// report's model (scripts/lib/verification-model.js) as `npm run
// report:verification:record` last wrote it to
// audit/verification/<parish>.snapshot.json. Recomputing needs ~1,500 renders
// and a choir-packet-diff run — far too much for a request on production.
// The snapshot is refreshed each choir week (choir-week step 6), committed
// with the ledger, and reaches production with the next promote.
// test/contracts/parish-verification-page.test.js asserts by value that its
// figures equal a fresh CLI run's for the same commit.
//
// The body is the CLI report's (scripts/lib/verification-html.js renderBody),
// so the page and the report cannot drift apart in what they show.

const fs   = require('fs');
const path = require('path');
const { renderBody, sourcesLine, esc, fmtDate, CSS, JS } = require('../../scripts/lib/verification-html');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR  = path.join(ROOT, 'audit', 'verification');
const PARISH_ID = /^[a-z0-9][a-z0-9-]{2,49}$/;

/**
 * What the page has to show for a parish:
 *   { state: 'none' }        no evidence file — nothing is being checked yet
 *   { state: 'unrecorded' }  evidence exists, no snapshot recorded yet
 *   { state: 'unreadable', error }
 *   { state: 'ok', model }
 */
function loadVerification(parishId, dir = DIR) {
  if (!PARISH_ID.test(parishId)) return { state: 'none' };
  const evidence = path.join(dir, `${parishId}.json`);
  const snapshot = path.join(dir, `${parishId}.snapshot.json`);
  if (!fs.existsSync(evidence)) return { state: 'none' };
  if (!fs.existsSync(snapshot)) return { state: 'unrecorded' };
  try {
    const { model } = JSON.parse(fs.readFileSync(snapshot, 'utf8'));
    if (!model || model.parish !== parishId || !model.classes || !Array.isArray(model.upcoming)) {
      throw new Error(`not a verification snapshot for ${parishId}`);
    }
    return { state: 'ok', model };
  } catch (e) {
    return { state: 'unreadable', error: e.message };
  }
}

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Today's date where the parish is. One date for every parish for now: US Central. */
function localToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const PAGE_CSS = `
header.vp-head{display:flex;align-items:center;gap:12px;height:52px;padding:0 32px;background:var(--surface);border-bottom:1px solid var(--border);position:relative;z-index:2}
.vp-logo{display:flex;align-items:center;gap:12px;color:var(--text);text-decoration:none}
.vp-cross{color:var(--rubric);font-size:18px}
.vp-title{font:400 13px Cinzel,serif;letter-spacing:.14em}
.vp-nav{margin-left:auto;display:flex;gap:20px}
.vp-nav a{font:10px Cinzel,serif;letter-spacing:.1em;color:var(--ink-2);text-decoration:none}
.vp-nav a:hover{color:var(--rubric)}
.vp-what{margin:14px 0 0;max-width:46em}
.vp-empty{margin:28px 0 0;padding:28px;border:1px solid var(--border);max-width:46em}
.vp-empty h2{margin-top:0}
.vp-stale{margin:14px 0 0;color:var(--rubric);font-style:italic}
@media (max-width:640px){header.vp-head{padding:0 16px}.vp-nav{gap:14px}.vp-hide-narrow{display:none}
 .up thead{display:none}.up tr,.up td{display:block;border:0;padding:4px 0}.up tr{padding:12px 0;border-bottom:1px solid var(--border)}
 .up td:first-child{width:auto;display:flex;gap:10px;align-items:baseline}.up .date{font-size:18px}
 .top{grid-template-columns:1fr}.kpi{border-left:0;padding-left:0}.kpi+.kpi{border-top:1px solid var(--border)}
 .todo li{white-space:normal}.tiles{grid-template-columns:1fr}.tile{border-left:0;border-top:1px solid var(--border)}.tile:first-child{border-top:0}
 h1{font-size:28px}
 .tg td.c,.tg th.c{padding:6px 1px;width:auto}.tg .m{width:18px;height:18px}.tg td.lab{white-space:normal;padding-left:0}
 .dt thead,.wd thead{display:none}
 .dt tr{display:grid;grid-template-columns:1fr auto;column-gap:12px;padding:8px 0;border-bottom:1px solid var(--border)}
 .dt td{border:0;padding:2px 0}.dt td:first-child{grid-column:1/-1;font-family:Cinzel,serif;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--rubric)}
 .dt tr.grp td{border-top:0}.dt tr.grp{border-top:1px solid var(--rule)}.dt td:first-child:empty{display:none}.dt td:nth-child(4){grid-column:1/-1}.dt .bar{flex:1;width:auto}
 .wd tr{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;padding:10px 0;border-bottom:1px solid var(--border)}
 .wd td{border:0;padding:2px 0}.wd td:nth-child(-n+2){grid-column:1/-1}}`;

/**
 * The whole page.
 *   parishId, parishName   from parish_settings (the name wins over the snapshot's)
 *   loaded                 loadVerification(parishId)'s result
 *   today                  YYYY-MM-DD; the upcoming list starts here
 */
function renderVerificationPage({ parishId, parishName, loaded, today = localToday() }) {
  const name = parishName || (loaded.model && loaded.model.parishName) || parishId;
  const P = [];
  P.push(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verification — ${esc(name)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600&family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet">
<style>${CSS}${PAGE_CSS}</style></head><body>
<header class="vp-head">
  <a class="vp-logo" href="/parish-admin/${esc(parishId)}"><span class="vp-cross">✛</span><span class="vp-title">PARISH SETTINGS</span></a>
  <nav class="vp-nav"><a href="/parish-admin/${esc(parishId)}">← SETTINGS</a><a class="vp-hide-narrow" href="/">BACK TO SERVICES</a></nav>
</header>
<main id="verification" data-state="${loaded.state}">
<p class="eyebrow">Verification</p><h1>${esc(name)}</h1>`);

  if (loaded.state !== 'ok') {
    const say = {
      none: ['Nothing has been checked yet',
        'This page shows how much of what your choir sings has been confirmed against your choir director’s weekly sheets. ' +
        'No sheets have been compared for this parish yet, so there is nothing to show. ' +
        'Once your director’s sheets are being filed with Gladsome Light, the figures appear here.'],
      unrecorded: ['No record yet',
        'Your director’s sheets are being compared, but no summary has been recorded yet. It is recorded each week when the sheets are filed.'],
      unreadable: ['The record could not be read',
        'The verification record for this parish is damaged. Nothing about your services is affected; the figures will return with the next weekly record.'],
    }[loaded.state];
    P.push(`<section class="vp-empty"><h2>${esc(say[0])}</h2><p>${esc(say[1])}</p></section>`);
    P.push('</main></body></html>');
    return P.join('\n');
  }

  const m = loaded.model;
  const age = daysBetween(m.asOf, today);
  P.push(`<p class="sub">Recorded ${esc(fmtDate(m.asOf, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))} · ${sourcesLine(m)}</p>`);
  P.push('<p class="vp-what">How much of what the choir sings at each service has been confirmed against a director’s sheet. ' +
    '<i>Checked</i> means a weekly sheet carries the text word for word, or the choir book has been compared with it by hand. ' +
    'It is a list to read before a service, not a grade: nothing here stops a service from being printed.</p>');
  if (age > 7) {
    P.push(`<p class="vp-stale">This record is ${age} days old. It is renewed each week when the choir director’s sheets are filed.</p>`);
  }
  P.push(renderBody(m, { today, footer: false,
    upcomingEmpty: 'The services in this record have all passed. The next record comes with this week’s sheets.' }));
  const dropped = Object.entries(m.dropped || {}).filter(([, n]) => n).map(([c, n]) => `${n} ${(m.classes[c] || {}).label || c} dates that are a different service`).join('; ');
  P.push(`<p class="foot">Not counted: litany responses (too short to compare) and parts the reader says (never on a choir sheet).` +
    `${dropped ? ` Left out: ${esc(dropped)}.` : ''} Hover or tab to any mark for its detail.</p>`);
  P.push(`</main><div id="tip" role="tooltip"></div><script>${JS}</script></body></html>`);
  return P.join('\n');
}

module.exports = { loadVerification, renderVerificationPage, localToday };
