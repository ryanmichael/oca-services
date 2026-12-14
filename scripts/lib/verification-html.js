'use strict';

/**
 * HTML for the verification report — the layout approved 2026-12-11
 * (two inks only: lampblack and cinnabar on rag paper; see STYLE.md).
 *
 * Marks encode state by how FULL they are, so nothing depends on colour:
 *   ■ checked · ▨ partly checked · □ never checked · — not measured
 * and two cinnabar marks, the states that need a person before the service:
 *   ■ seen on the sheet but wording unconfirmed
 *   ▨ changed since checked (a recorded text is no longer the one checked)
 *
 * Every string that came from a render or an evidence file is escaped.
 *
 * renderBody() is shared: the CLI's standalone report (renderHtml) and the
 * parish-admin Verification page (server-lib/verification/page.js) both draw
 * it. Every figure carries `data-fig="<key>"` (a mark adds `data-state`, a
 * listed text `data-fig-row`), so a test can read the page's figures by value
 * and compare them with the model's (test/contracts/parish-verification-page).
 */

const { STATE_LABEL, CLASSES } = require('./verification');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND_TAG = { tone: 'tone', saint: 'saint', season: 'season', feast: 'feast', fixed: 'fixed' };
const KIND_LABEL = { saint: 'saint of the day', season: 'Lent / Paschal season', feast: 'feast propers', tone: 'tone cycle' };
const fmtDate = (d, o) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });

const mark = (s, tip, fig) =>
  `<span class="m m-${s}"${fig ? ` data-fig="${esc(fig)}" data-state="${s}"` : ''} tabindex="0" data-tip="${esc(tip || STATE_LABEL[s])}" aria-label="${esc(tip || STATE_LABEL[s])}"></span>`;
// A figure the page shows, readable by value: <b data-fig="key">12</b>.
const fig = (key, v, tag = 'b') => `<${tag} data-fig="${esc(key)}">${v}</${tag}>`;

function segbar(counts, total, wide) {
  const segs = ['ok', 'diff', 'recheck', 'part'].filter(k => counts[k])
    .map(k => `<i class="s s-${k}" style="flex:${counts[k]}" tabindex="0" data-tip="${counts[k]} ${STATE_LABEL[k].toLowerCase()}"></i>`).join('');
  const rest = total - ['ok', 'diff', 'recheck', 'part'].reduce((a, k) => a + (counts[k] || 0), 0);
  const track = rest > 0 ? `<i class="s s-none" style="flex:${rest}"></i>` : '';
  return `<span class="bar${wide ? ' wide' : ''}" role="img" aria-label="${counts.ok || 0} of ${total} checked">${segs}${track}</span>`;
}
const total = (c) => Object.values(c).reduce((a, b) => a + b, 0);
const meter = (c, n, unit, key) =>
  `<div class="meter">${segbar(c, n)}<span class="fig">${key ? fig(`${key}.ok`, c.ok || 0) : `<b>${c.ok || 0}</b>`} of ${key ? fig(`${key}.total`, n, 'span') : n}<span class="unit"> ${esc(unit)}</span></span></div>`;

const num = (n) => Number(n).toLocaleString('en-US');
const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
const isoAdd = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const addCounts = (into, c) => { for (const [k, v] of Object.entries(c || {})) into[k] = (into[k] || 0) + v; return into; };
const FAMILY_LABEL = { vespers: 'Vespers', liturgy: 'Divine Liturgy' };
const TODO_STATES = ['diff', 'recheck', 'part', 'none'];

/**
 * The topline, derived from the model alone (no evidence of its own):
 *   sung     every text each time it is sung this year, all four services (and per family)
 *   week     the changing parts of the services from `today` through six days on
 *   look     sheet wording differences + texts changed since checked
 *   recent   texts first confirmed in the four weeks to the record's date
 */
function topline(m, today) {
  const classes = Object.values(m.classes);
  const sung = classes.reduce((a, c) => addCounts(a, c.sung), {});
  const fam = {};
  for (const c of classes) fam[c.family] = addCounts(fam[c.family] || {}, c.sung);
  const week = m.upcoming.filter(u => u.date >= today && u.date <= isoAdd(today, 6));
  const parts = {};
  for (const u of week) for (const p of u.parts) parts[p.state] = (parts[p.state] || 0) + 1;
  const prog = m.progress || [];
  const all = prog.length ? prog[prog.length - 1][1] : 0;
  const before = prog.filter(([d]) => d <= isoAdd(m.asOf, -28)).pop();
  return { sung, fam, week, parts, look: { wording: (m.wording || []).length, changes: (m.changes || []).length },
           recent: all - (before ? before[1] : 0), all };
}

function toplineBand(m, today) {
  const t = topline(m, today);
  const n = total(t.sung);
  if (!n) return '';                                   // a record from before 2026-12-13 has no sung counts
  const K = [];
  const fams = Object.entries(t.fam).filter(([, c]) => total(c))
    .map(([f, c]) => `${esc(FAMILY_LABEL[f] || f)} ${fig(`topline.${f}.pct`, pct(c.ok || 0, total(c)), 'span')}%`).join(' · ');
  K.push(`<div class="kpi"><p class="kl">Confirmed</p><p class="kv">${fig('topline.sung.pct', pct(t.sung.ok || 0, n))}<span class="pc">%</span></p>` +
    `<p class="ks">of everything the choir sings this year: ${fig('topline.sung.ok', num(t.sung.ok || 0), 'span')} of ${fig('topline.sung.total', num(n), 'span')} times sung</p>` +
    `${segbar(t.sung, n, true)}<p class="ks">${mark('diff')} ${fig('topline.sung.diff', num(t.sung.diff || 0), 'span')} more seen on a sheet, wording unconfirmed</p>` +
    `<p class="ks">${fams}</p></div>`);
  const w = total(t.parts);
  if (!t.week.length) K.push('<div class="kpi"><p class="kl">This week</p><p class="ks">No services in the next seven days.</p></div>');
  else {
    const todo = TODO_STATES.filter(s => t.parts[s])
      .map(s => `<li>${mark(s)} ${fig(`topline.week.${s}`, t.parts[s], 'span')} ${esc(STATE_LABEL[s].toLowerCase())}</li>`).join('');
    const noPacket = t.week.filter(u => !u.packet).map(u => `${CLASSES[u.cls].short} ${fmtDate(u.date, { weekday: 'short', month: 'short', day: 'numeric' })}`);
    K.push(`<div class="kpi"><p class="kl">This week</p><p class="kv">${fig('topline.week.ok', t.parts.ok || 0)} <span class="of">of ${fig('topline.week.total', w, 'span')}</span></p>` +
      `<p class="ks">changing parts confirmed, ${fig('topline.week.services', t.week.length, 'span')} services in the next seven days</p>` +
      (todo ? `<ul class="kt">${todo}</ul>` : '') +
      (noPacket.length ? `<p class="ks">No packet yet: ${esc(noPacket.join(', '))}</p>` : '') + '</div>');
  }
  const look = t.look.wording + t.look.changes;
  K.push(`<div class="kpi"><p class="kl">To look at</p><p class="kv">${fig('topline.look', look)}</p>` +
    `<p class="ks">${fig('topline.look.wording', t.look.wording, 'span')} where a sheet shows different words · ` +
    `${fig('topline.look.changes', t.look.changes, 'span')} changed since checked</p></div>`);
  K.push(`<div class="kpi"><p class="kl">Last four weeks</p><p class="kv">+${fig('topline.recent', t.recent)}</p>` +
    `<p class="ks">texts confirmed on sheets · ${fig('topline.all', t.all, 'span')} since the first sheet</p></div>`);
  return `<section class="top" aria-label="Summary">${K.join('')}</section>`;
}

// A record from before 2026-12-13 has no text or sung counts: the tile it had then.
function tileByParts(c) {
  const t = c.tiles;
  const row = (label, counts, unit, none, key) => {
    const n = total(counts);
    if (!n) return `<div class="tm"><div class="tl"><span>${label}</span><span class="unit">${none}</span></div></div>`;
    return `<div class="tm"><div class="tl"><span>${label}</span><span class="fig">${fig(`${c.id}.${key}.ok`, counts.ok || 0)} of ${fig(`${c.id}.${key}.total`, n, 'span')}` +
      `<span class="unit"> ${unit}</span></span></div>${segbar(counts, n, true)}</div>`;
  };
  return `<section class="tile"><h4>${esc(c.label)}</h4><p class="held">${fig(`${c.id}.packets`, c.packets, 'span')} packets of ${fig(`${c.id}.services`, c.services, 'span')} services</p>` +
    row('Fixed parts', t.fixed, 'sections', 'none measured', 'fixed') +
    row('Tone cycle', t.tones, 'tones', 'no tone cycle', 'tones') +
    row('Saint &amp; feast texts', t.dated, c.id === 'feast-liturgy' ? 'feasts' : 'dates', 'none measured', 'dated') + '</section>';
}

// One service: the share of what is sung there, then its distinct texts. The
// all-or-nothing counts (a tone is its weakest section, a date its weakest
// part) read as 0 while most texts are confirmed; they stay in the tone grid
// and the saint/feast table, where each cell is one tone or one section.
function tile(c) {
  const n = c.sung ? total(c.sung) : 0;
  if (!n) return tileByParts(c);
  const row = (label, key) => {
    const counts = c.texts?.[key];
    const k = counts ? total(counts) : 0;
    if (!k) return '';
    return `<div class="tm"><div class="tl"><span>${label}</span><span class="fig">${fig(`${c.id}.texts.${key}.ok`, counts.ok || 0)} of ${fig(`${c.id}.texts.${key}.total`, k, 'span')}` +
      `<span class="unit"> texts</span></span></div>${segbar(counts, k, true)}</div>`;
  };
  return `<section class="tile"><h4>${esc(c.label)}</h4><p class="held">${fig(`${c.id}.packets`, c.packets, 'span')} packets of ${fig(`${c.id}.services`, c.services, 'span')} services</p>` +
    `<p class="tv">${fig(`${c.id}.sung.pct`, pct(c.sung.ok || 0, n))}<span class="pc">%</span> <span class="unit">of what is sung</span></p>` +
    `${segbar(c.sung, n, true)}<p class="ts">${fig(`${c.id}.sung.ok`, num(c.sung.ok || 0), 'span')} of ${fig(`${c.id}.sung.total`, num(n), 'span')} times sung</p>` +
    row('Fixed', 'fixed') + row('Tone cycle', 'tones') +
    row(c.id === 'feast-liturgy' ? 'Feast' : 'Saint &amp; feast', 'dated') + '</section>';
}

function toneGrid(c) {
  if (!c.toneRows.length) return '';
  const head = '<tr><th>Section</th>' + [1, 2, 3, 4, 5, 6, 7, 8].map(t => `<th class="c">${t}</th>`).join('') + '</tr>';
  const rows = c.toneRows.map(r => `<tr><td class="lab">${esc(r.section)}</td>` +
    r.cells.map((s, i) => `<td class="c">${mark(s, `${r.section}, Tone ${i + 1}: ${STATE_LABEL[s]}`, `${c.id}.tone.${r.section}.${i + 1}`)}</td>`).join('') + '</tr>').join('');
  return `<div><h3>${esc(c.label)}</h3><div class="scroll"><table class="tg"><thead>${head}</thead><tbody>${rows}</tbody></table></div></div>`;
}

function fixedTable(title, classes) {
  const order = [];
  const cell = new Map();
  for (const c of classes) for (const r of c.fixedRows) {
    if (r.occasional || (r.state === 'na' && !r.source)) continue;
    if (!order.includes(r.section)) order.push(r.section);
    cell.set(`${r.section}|${c.id}`, r);
  }
  const head = '<tr><th>Section</th>' + classes.map(c => `<th class="c">${esc(c.unit.replace(/s$/, ''))}</th>`).join('') + '<th>Checked against</th></tr>';
  const rows = order.map(sec => {
    let src = '', cit = '';
    const tds = classes.map(c => {
      const r = cell.get(`${sec}|${c.id}`);
      if (!r) return `<td class="c">${mark('na', `${sec}: not in this service`)}</td>`;
      src = src || r.source; cit = cit || r.citation;
      const label = r.pick ? 'Parish pick, not compared with a sheet' : STATE_LABEL[r.state] +
        (r.state === 'recheck' || /reset/.test(r.citation) ? ` — ${r.citation.split(' · ').filter(x => !/\(checked|\(abridged|\(pick/.test(x)).join('; ')}` : '');
      return `<td class="c">${mark(r.state, `${sec}: ${label}`, `${c.id}.fixed.${sec}`)}</td>`;
    }).join('');
    const chip = src ? `<span class="chip" tabindex="0" data-tip="${esc(cit || src)}">${esc(src)}</span>` : '';
    return `<tr><td>${esc(sec)}</td>${tds}<td>${chip}</td></tr>`;
  }).join('');
  return `<h3>${esc(title)}</h3><div class="scroll"><table class="fx"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
}

function spark(points, w = 560, h = 120) {
  if (points.length < 2) return '<p class="foot">Not enough sheets yet to draw progress.</p>';
  const t = (d) => Date.parse(`${d}T12:00:00Z`);
  const x0 = t(points[0][0]), x1 = t(points[points.length - 1][0]);
  const ymax = points[points.length - 1][1];
  const px = (x) => 40 + (x - x0) / (x1 - x0 || 1) * (w - 60);
  const py = (y) => h - 22 - y / ymax * (h - 40);
  let d = '';
  points.forEach(([dt, y], i) => { d += i ? `H${px(t(dt)).toFixed(1)}V${py(y).toFixed(1)}` : `M${px(t(dt)).toFixed(1)},${py(y).toFixed(1)}`; });
  const hits = points.map(([dt, y]) => `<circle class="pt" cx="${px(t(dt)).toFixed(1)}" cy="${py(y).toFixed(1)}" r="7" tabindex="0" ` +
    `data-tip="${y} texts confirmed by ${esc(fmtDate(dt, { month: 'short', day: 'numeric' }))}"/>`).join('');
  const [ld, ly] = points[points.length - 1];
  let ticks = '';
  const y0 = +points[0][0].slice(0, 4);
  for (let m = 0; m < 24; m++) {
    const dt = new Date(Date.UTC(y0, m, 1, 12)).toISOString().slice(0, 10);
    if (t(dt) < x0 || t(dt) > x1) continue;
    ticks += `<text x="${px(t(dt)).toFixed(1)}" y="${h - 4}" class="ax">${fmtDate(dt, { month: 'short' })}</text>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" role="img" aria-label="Texts confirmed on sheets, cumulative">` +
    `<line x1="40" x2="${w - 20}" y1="${py(ymax).toFixed(1)}" y2="${py(ymax).toFixed(1)}" class="gl"/>` +
    `<text x="34" y="${(py(ymax) + 4).toFixed(1)}" class="ax" text-anchor="end">${ymax}</text>` +
    `<line x1="40" x2="${w - 20}" y1="${py(0).toFixed(1)}" y2="${py(0).toFixed(1)}" class="base"/>` +
    `<text x="34" y="${(py(0) + 4).toFixed(1)}" class="ax" text-anchor="end">0</text>` +
    `<path d="${d}" class="ln"/><circle cx="${px(t(ld)).toFixed(1)}" cy="${py(ly).toFixed(1)}" r="4" class="end"/>` +
    `<text x="${(px(t(ld)) - 8).toFixed(1)}" y="${(py(ly) - 10).toFixed(1)}" class="dl" text-anchor="end">${ly} texts</text>` +
    hits + ticks + '</svg>';
}

/**
 * The report's sections, for the standalone report and the parish-admin page.
 *   opts.today   the upcoming list starts here (default: the model's asOf)
 *   opts.footer  false drops the closing note (the page writes its own)
 *   opts.upcomingEmpty  what to say when no upcoming service remains
 */
function renderBody(m, opts = {}) {
  const C = m.classes;
  const today = opts.today || m.asOf;
  const P = [];
  P.push(toplineBand(m, today));
  P.push('<div class="legend">' + ['ok', 'diff', 'recheck', 'part', 'none', 'na'].map(s => `<span>${mark(s)} ${STATE_LABEL[s]}</span>`).join('') + '</div>');

  // 1. the next two weeks
  const upcoming = m.upcoming.filter(u => u.date >= today);
  P.push('<h2>The next two weeks</h2><p class="lede">Changing parts no sheet has confirmed word for word. Cinnabar marks a text whose wording differs from the sheet or that changed after it was checked; read those against the sheet first. Hover a mark for the words. Fixed parts not yet checked against the choir book are listed beneath; they are the same every week.</p>');
  if (!upcoming.length) P.push(`<p class="clear">${esc(opts.upcomingEmpty || 'No services in the window.')}</p>`);
  else {
    P.push('<div class="scroll"><table class="up"><thead><tr><th>Date</th><th>Service</th><th>Changing parts checked</th><th>Read before the service</th></tr></thead><tbody>');
    const weekEnd = new Date(Date.parse(`${today}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
    for (const u of upcoming) {
      const c = {}; u.parts.forEach(p => { c[p.state] = (c[p.state] || 0) + 1; });
      const todo = u.parts.filter(p => p.state !== 'ok');
      // Fixed parts no source has confirmed: the same every week, so one quiet
      // line under the week's propers (as the pre-service prompt does). A fixed
      // text in a section that also has changing parts is named by its words.
      const fx = u.fixedTodo || [];
      const changing = new Set(u.parts.map(p => p.section));
      const fxName = (f) => changing.has(f.section) && f.incipit ? `${f.section} (“${f.incipit}”)` : f.section;
      const fixedLine = fx.length
        ? `<div class="fxtodo"><span class="k">Fixed parts, not yet checked: ${fig(`upcoming.${u.cls}.${u.date}.fixed`, fx.length, 'span')}</span>` +
          `<ul class="todo">${fx.map(f => `<li>${mark(f.state, `${fxName(f)} (fixed, every week): ${STATE_LABEL[f.state]}`)} ${esc(fxName(f))}</li>`).join('')}</ul></div>`
        : '';
      const list = (todo.length
        ? `<ul class="todo">${todo.map(p => `<li>${mark(p.state, `${p.section} (${KIND_LABEL[p.kind] || p.kind}): ${STATE_LABEL[p.state]}${p.note ? ` — ${p.note}` : ''}`)} ${esc(p.section)} <span class="k">${KIND_TAG[p.kind]}</span></li>`).join('')}</ul>`
        : '<span class="clear">No changing part outstanding</span>') + fixedLine;
      const name = CLASSES[u.cls].short + (u.cls === 'feast-liturgy' && u.label ? ` · ${u.label}` : '');
      P.push(`<tr${u.date <= weekEnd ? ' class="next"' : ''}><td><span class="day">${fmtDate(u.date, { weekday: 'short' })}</span>` +
        `<span class="date">${fmtDate(u.date, { month: 'short', day: 'numeric' })}</span></td>` +
        `<td><span class="svc">${esc(name)}</span><span class="pk${u.packet ? ' yes' : ''}">${u.packet ? 'packet received' : 'no packet yet'}</span></td>` +
        `<td>${meter(c, u.parts.length, '', `upcoming.${u.cls}.${u.date}`)}</td><td>${list}</td></tr>`);
    }
    P.push('</tbody></table></div>');
  }

  // 1b. changed since checked — a warning, never a gate
  P.push('<h2>Changed since checked</h2><p class="lede">Texts recorded as checked whose words have since changed in our render. Not an error by itself — read the new text against its source.</p>');
  if (!(m.changes || []).length) P.push('<p class="clear">Nothing has changed since it was checked.</p>');
  else {
    P.push('<div class="scroll"><table><thead><tr><th>Checked</th><th>Service</th><th>Section</th><th>Against</th><th>Now</th></tr></thead><tbody>');
    for (const c of m.changes) {
      P.push(`<tr data-fig-row="changes"><td>${mark('recheck')} ${esc(fmtDate(c.date, { month: 'short', day: 'numeric' }))}</td><td>${esc(CLASSES[c.cls]?.short || '')}</td>` +
        `<td>${esc(c.section)}</td><td><span class="unit">${esc(c.sheet)}</span></td><td>${esc(c.now)}` +
        `${c.incipit ? `<span class="inc">“${esc(c.incipit)}…”</span>` : ''}</td></tr>`);
    }
    P.push('</tbody></table></div>');
  }

  // 2. tiles
  P.push('<h2>Where each service stands</h2><p class="lede">The large figure is the share of everything sung at that service this year that a sheet or the choir book confirms word for word, each text counted every time it is sung. Beneath it, the distinct texts, each counted once. Tone by tone and date by date, see the tables below.</p>');
  P.push('<div class="tiles">' + Object.values(C).map(tile).join('') + '</div>');

  // 3. tones + progress
  P.push('<h2>The eight tones</h2><p class="lede">Resurrection texts repeat every eight weeks, so one sheet in a tone covers every week in that tone. A tone is only as checked as its weakest section.</p>');
  const grids = ['sat-great-vespers', 'wed-daily-vespers', 'sun-liturgy'].map(k => toneGrid(C[k])).filter(Boolean);
  grids.push(`<div><h3>Texts confirmed on sheets, by week</h3>${spark(m.progress)}<p class="foot" style="margin-top:6px">Each step is a packet arriving. A flat stretch means weeks with no new texts confirmed.</p></div>`);
  P.push(`<div class="cols">${grids.join('')}</div>`);

  // 4. fixed parts
  P.push('<h2>Fixed parts</h2><p class="lede">The same every week. Checked once, against the choir book or a weekly sheet, and shown once for the services that share them.</p>');
  P.push(`<div class="cols"><div>${fixedTable('Divine Liturgy', [C['sun-liturgy'], C['feast-liturgy']])}</div>` +
         `<div>${fixedTable('Vespers', [C['sat-great-vespers'], C['wed-daily-vespers']])}</div></div>`);

  // 5. saint / season / feast
  P.push('<h2>Saint, season and feast texts</h2><p class="lede">These come round once a year, on their date or in their season, so a sheet confirms that day for the following years too.</p>');
  P.push('<div class="scroll"><table class="dt"><thead><tr><th>Service</th><th>Section</th><th>Kind</th><th>Dates confirmed</th></tr></thead><tbody>');
  for (const c of Object.values(C)) {
    c.datedRows.forEach((r, i) => {
      P.push(`<tr${i === 0 ? ' class="grp"' : ''}><td>${i === 0 ? esc(c.label) : ''}</td><td>${esc(r.section)}</td>` +
        `<td><span class="unit">${esc(KIND_LABEL[r.kind] || r.kind)}</span></td><td>${meter(r.counts, r.total, c.unit, `${c.id}.dated.${r.section}|${r.kind}`)}</td></tr>`);
    });
  }
  P.push('</tbody></table></div>');

  // 6. word differences the sheets show
  P.push('<h2>Where a sheet shows different words</h2><p class="lede">Texts the sheet carries almost letter for letter, but with these words different. Some are the scanner misreading the page; the rest are wording to bring in line with the director’s sheet.</p>');
  if (!(m.wording || []).length) P.push('<p class="clear">No word differences on the sheets read so far.</p>');
  else {
    P.push('<div class="scroll"><table class="wd"><thead><tr><th>Sheet</th><th>Section</th><th>The sheet has</th><th>We print</th></tr></thead><tbody>');
    for (const w of m.wording) {
      const hs = w.hunks.slice(0, 4);
      P.push(`<tr data-fig-row="wording"><td><span class="unit">${esc(w.sheet)}</span></td><td>${esc(w.section)} <span class="k">${esc(KIND_TAG[w.kind])}</span>` +
        `<span class="inc">“${esc(w.incipit)}…”</span></td>` +
        `<td>${hs.map(h => `<span class="w">${esc(h.sheet.join(' ') || '—')}</span>`).join('')}</td>` +
        `<td>${hs.map(h => `<span class="w rub">${esc(h.ours.join(' ') || '—')}</span>`).join('')}` +
        `${w.hunks.length > 4 ? `<span class="unit"> and ${w.hunks.length - 4} more</span>` : ''}</td></tr>`);
    }
    P.push('</tbody></table></div>');
  }
  if (opts.footer === false) return P.join('\n');

  const dropped = Object.entries(m.dropped).filter(([, n]) => n).map(([c, n]) => `${n} ${CLASSES[c].label} dates that rendered as another service`).join('; ');
  P.push(`<p class="foot">Out of scope: litany responses (too short to measure) and reader parts (never on a choir sheet).` +
    `${dropped ? ` Left out: ${esc(dropped)}.` : ''} Checked means choir-packet-diff matched the text on a weekly sheet, or a hand entry in audit/verification/${esc(m.parish)}.json cites its source. Hover or tab to any mark for its detail.</p>`);
  return P.join('\n');
}

/** The standalone report the CLI writes (audit/reports/verification-<parish>.html). */
function renderHtml(m) {
  const asOf = fmtDate(m.asOf, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Verification — ${esc(m.parish)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body><main>
<p class="eyebrow">Verification completeness</p><h1>${esc(m.parishName || m.parish)}</h1>
<p class="sub">As of ${esc(asOf)} · ${sourcesLine(m)}</p>
${renderBody(m)}
</main><div id="tip" role="tooltip"></div><script>${JS}</script></body></html>`;
}

/** "N dated sheets from N choir emails · N hand-entered sources", each figure readable. */
const sourcesLine = (m) => `${fig('sources.sheets', m.sources.sheets, 'span')} dated sheets from ${fig('sources.packets', m.sources.packets, 'span')} choir emails · ` +
  `${fig('sources.hand', m.sources.hand, 'span')} hand-entered sources`;

const CSS = `:root{--bg:#F6F4EF;--surface:#FBFAF6;--text:#1C1714;--rubric:#A3261C;--ink-2:#4A3A33;--rule:#D3A49D;--border:#E9D3CD;--track:#EFE7E3}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.55 "EB Garamond",Georgia,serif;font-variant-numeric:lining-nums}
main{max-width:1080px;margin:0 auto;padding:40px 32px 80px;background:var(--surface);min-height:100vh}
.eyebrow,h2,h3,th{font-family:Cinzel,serif;letter-spacing:.14em;text-transform:uppercase}
.eyebrow{color:var(--rubric);font-size:12px;margin:0}
h1{font:500 34px/1.15 "EB Garamond",serif;margin:6px 0 4px}
.sub{color:var(--ink-2);font-style:italic;margin:0}
h2{font-size:15px;font-weight:600;margin:48px 0 4px;padding-bottom:6px;border-bottom:1px solid var(--rule)}
h2 + .lede{margin:6px 0 16px;color:var(--ink-2);font-style:italic}
h3{font-size:12px;font-weight:600;color:var(--ink-2);margin:28px 0 8px}
table{border-collapse:collapse;width:100%}
th{font-size:11px;font-weight:500;color:var(--ink-2);text-align:left;padding:6px 10px;border-bottom:1px solid var(--rule)}
td{padding:9px 10px;border-bottom:1px solid var(--border);vertical-align:middle}
tr:last-child td{border-bottom:0}
tr.grp td{border-top:1px solid var(--rule)}
.legend{display:flex;flex-wrap:wrap;gap:18px;margin:18px 0 0;font-size:15px;color:var(--ink-2)}
.legend span{display:inline-flex;align-items:center;gap:7px}
.m{display:inline-block;width:14px;height:14px;border-radius:2px;vertical-align:-2px;flex:none}
.m-ok{background:var(--text)}
.m-diff{background:var(--rubric)}
.m-part{background:repeating-linear-gradient(135deg,var(--text) 0 2px,transparent 2px 5px);box-shadow:inset 0 0 0 1.5px var(--text)}
.m-none{box-shadow:inset 0 0 0 1.5px var(--ink-2);background:var(--surface)}
.m-recheck{background:repeating-linear-gradient(135deg,var(--rubric) 0 2px,transparent 2px 5px);box-shadow:inset 0 0 0 1.5px var(--rubric)}
.m-na{width:12px;height:2px;background:var(--rule);vertical-align:4px}
.bar{display:flex;gap:2px;width:160px;height:8px;background:var(--track);border-radius:4px;overflow:hidden;flex:none}
.bar.wide{width:100%}
.s{display:block;height:100%}
.s-ok{background:var(--text)}.s-diff{background:var(--rubric)}
.s-part{background:repeating-linear-gradient(135deg,var(--text) 0 2px,var(--track) 2px 5px)}
.s-recheck{background:repeating-linear-gradient(135deg,var(--rubric) 0 2px,var(--track) 2px 5px)}
.s-none{background:transparent}
.meter{display:flex;align-items:center;gap:12px}
.fig{white-space:nowrap;font-variant-numeric:tabular-nums}.fig b{font-weight:600}
.unit{color:var(--ink-2);font-style:italic}
.up td:first-child{width:92px}
.day{font-family:Cinzel,serif;font-size:11px;letter-spacing:.14em;color:var(--rubric);display:block}
.date{font-size:20px;line-height:1}
.svc{font-weight:500;display:block}
.pk{font-size:14px;color:var(--ink-2);font-style:italic;display:block}
.pk.yes::before{content:"✓ ";font-style:normal;color:var(--text)}
.todo{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px 16px}
.todo li{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.todo .k{color:var(--ink-2);font-style:italic;font-size:14px}
.fxtodo{margin-top:6px;font-size:14px}.fxtodo .k{display:block;margin-bottom:2px}.fxtodo .todo li{font-size:14px;white-space:normal}
.top{display:grid;grid-template-columns:1.35fr 1.25fr 1fr 1fr;margin:24px 0 0;border-top:2px solid var(--text);border-bottom:1px solid var(--rule)}
.kpi{padding:14px 18px 16px;border-left:1px solid var(--border);min-width:0}.kpi:first-child{border-left:0;padding-left:0}
.kl{font:600 11px Cinzel,serif;letter-spacing:.14em;text-transform:uppercase;color:var(--rubric);margin:0}
.kv{font:500 46px/1.05 "EB Garamond",serif;margin:6px 0 2px}.kv b{font-weight:500}.kv .pc{font-size:26px}.kv .of{font-size:20px;color:var(--ink-2);font-style:italic}
.ks{font-size:14px;line-height:1.4;color:var(--ink-2);font-style:italic;margin:5px 0 0}.ks span[data-fig]{font-style:normal;color:var(--text)}
.kpi .bar{margin-top:8px}
.kt{list-style:none;margin:6px 0 0;padding:0;font-size:14px;color:var(--ink-2)}.kt li{display:flex;align-items:center;gap:7px}.kt span[data-fig]{color:var(--text);min-width:1.4em;text-align:right}
.tv{font:500 32px/1.1 "EB Garamond",serif;margin:8px 0 6px}.tv b{font-weight:500}.tv .pc{font-size:20px}.tv .unit{font-size:15px}
.ts{font-size:14px;color:var(--ink-2);font-style:italic;margin:4px 0 0;text-align:right}.ts span{font-style:normal;color:var(--text)}
.clear{color:var(--ink-2);font-style:italic}
.inc{display:block;font-size:14px;color:var(--ink-2);font-style:italic}
.k{color:var(--ink-2);font-style:italic;font-size:14px}
.wd .w{display:block}.wd .rub{color:var(--rubric)}
tr.next{background:#F8EFEC}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}
.tile{padding:16px 18px 18px;border-left:1px solid var(--border)}
.tile:first-child{border-left:0}
.tile h4{font:600 12px/1.3 Cinzel,serif;letter-spacing:.12em;text-transform:uppercase;margin:0 0 2px}
.tile .held{font-size:14px;color:var(--ink-2);font-style:italic;margin:0 0 4px}
.tm{margin-top:12px}.tl{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:15px;color:var(--ink-2);margin-bottom:5px}.tl .fig{color:var(--text)}
.tg td.c{text-align:center;padding:6px 4px;width:44px}.tg th.c{text-align:center;padding:6px 4px}
.tg .m{width:22px;height:22px}.tg .m-na{width:14px;height:2px}.tg td.lab{white-space:nowrap}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:40px}
.cols>*{min-width:0}
.fx td.c,.fx th.c{text-align:center;width:84px}.fx td:first-child,.fx td:last-child{white-space:nowrap}
.chip{font-size:13px;color:var(--ink-2);font-style:italic;border-bottom:1px dotted var(--rule);cursor:help}
.spark{width:100%;max-width:560px;height:auto;display:block}
.spark .ln{fill:none;stroke:var(--text);stroke-width:2}
.spark .end{fill:var(--text);stroke:var(--surface);stroke-width:2}
.spark .pt{fill:transparent}
.spark .pt:hover,.spark .pt:focus{fill:var(--text);stroke:var(--surface);stroke-width:2;outline:none}
.spark .gl{stroke:var(--border);stroke-width:1}.spark .base{stroke:var(--rule);stroke-width:1}
.spark .ax{font:12px "EB Garamond",serif;fill:var(--ink-2)}.spark .dl{font:600 14px "EB Garamond",serif;fill:var(--text)}
#tip{position:fixed;pointer-events:none;background:var(--text);color:var(--surface);font-size:14px;padding:5px 9px;border-radius:3px;opacity:0;transition:opacity .08s;z-index:9;max-width:360px}
[data-tip]:focus{outline:2px solid var(--rubric);outline-offset:2px}
.foot{margin-top:40px;font-size:14px;color:var(--ink-2);font-style:italic}
.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
@media (max-width:820px){.top{grid-template-columns:1fr 1fr}.kpi:nth-child(3){border-left:0;padding-left:0}.kpi:nth-child(n+3){border-top:1px solid var(--border)}
.tiles{grid-template-columns:1fr 1fr}.tile:nth-child(3){border-left:0}.cols{grid-template-columns:1fr}main{padding:24px 16px}}
@media print{body{background:#fff}main{max-width:none;padding:0}#tip{display:none}tr.next{background:none}}`;

const JS = `const tip=document.getElementById('tip');
function show(e){const t=e.target.closest&&e.target.closest('[data-tip]');if(!t){tip.style.opacity=0;return}
tip.textContent=t.getAttribute('data-tip');const r=t.getBoundingClientRect();
tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,r.left+r.width/2-tip.offsetWidth/2))+'px';
tip.style.top=Math.max(8,r.top-tip.offsetHeight-8)+'px';tip.style.opacity=1}
document.addEventListener('pointerover',show);document.addEventListener('focusin',show);
document.addEventListener('pointerout',e=>{if(e.target.closest&&e.target.closest('[data-tip]'))tip.style.opacity=0});`;

module.exports = { renderHtml, renderBody, sourcesLine, esc, fmtDate, CSS, JS };
