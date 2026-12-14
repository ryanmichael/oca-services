#!/usr/bin/env node
'use strict';
/**
 * Match the latest audit report against the dg backlog.
 *
 *   node .claude/skills/backlog-intake/match-findings.js [--report <path>] [--json]
 *
 * Reads audit/reports/latest.json (written by `npm run audit:full`), groups the
 * unsuppressed findings by rule, and compares each group with the dg tickets
 * labelled `finding:<RULE>` (open AND done/archived). Prints one row per rule:
 *
 *   NEW          no ticket carries finding:<RULE>
 *   NEW-DATES    a ticket covers the rule, but some finding dates appear in no
 *                open ticket's text (same root cause? → comment; else new ticket)
 *   KNOWN        every finding date is mentioned in an open ticket, or an open
 *                ticket labelled `umbrella` covers the whole rule
 *   REGRESSION   only done/archived tickets carry the label: it came back
 *   GONE?        an open ticket carries finding:<RULE> but the rule reported
 *                nothing: possibly fixed. Never close on this alone.
 *
 * Read-only: it runs `dg search` and reads ticket files; it writes nothing.
 * Dates are matched by text: a finding on 2027-02-02 counts as covered when an
 * open ticket mentions "2027-02-02" or "02-02". It is a hint for triage, not a
 * verdict.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const asJson = args.includes('--json');
const reportPath = path.resolve(ROOT, opt('--report', 'audit/reports/latest.json'));

// Labels that are not audit rule ids and must never be reported as GONE?.
const NON_AUDIT_KEYS = new Set(['drift', 'verification', 'ci', 'packet']);

function loadReport() {
  if (!fs.existsSync(reportPath)) {
    console.error(`No report at ${path.relative(ROOT, reportPath)}. Run \`npm run audit:full\` first.`);
    process.exit(2);
  }
  const r = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const dates = r.scope?.dates ?? 0;
  const services = r.scope?.services ?? 0;
  if (dates < 365) {
    console.error(`warning: report covers ${dates} date(s) × ${services} service(s), not a full-year sweep. ` +
      'Findings outside it will look GONE?. Use `npm run audit:full`.');
  }
  return r;
}

function loadTickets() {
  const out = execFileSync('dg', ['search', '--json', '--include-archived'], { cwd: ROOT, encoding: 'utf8' });
  const issues = JSON.parse(out).issues || [];
  return issues.map(t => {
    let text = t.title;
    for (const base of ['.dg', path.join('.dg', 'archive')]) {
      const p = path.join(ROOT, base, t.context_path || '');
      if (t.context_path && fs.existsSync(p)) { text += '\n' + fs.readFileSync(p, 'utf8'); break; }
    }
    const keys = (t.labels || []).filter(l => l.startsWith('finding:')).map(l => l.slice(8));
    const closed = t.status === 'done' || t.archived === true || /archive/.test(t.context_path || '');
    const umbrella = (t.labels || []).includes('umbrella');
    return { id: t.id, title: t.title, status: t.status, closed, keys, text, umbrella };
  });
}

// A label `finding:D24` matches the rule `D24-sunday-lic-glory-tone`: rule ids
// are `<CODE>-<slug>`, and tickets carry the short code.
function keyMatches(key, ruleId) {
  return ruleId === key || ruleId.startsWith(key + '-');
}

function mentions(text, isoDate) {
  return text.includes(isoDate) || text.includes(isoDate.slice(5));
}

function main() {
  const report = loadReport();
  const tickets = loadTickets();

  const groups = new Map();
  for (const f of report.findings || []) {
    const g = groups.get(f.rule) || {
      rule: f.rule, family: f.family, severity: f.severity,
      dates: new Set(), services: new Set(), message: f.message, hint: f.hint,
    };
    g.dates.add(f.date); g.services.add(f.service);
    groups.set(f.rule, g);
  }

  const rows = [];
  for (const g of groups.values()) {
    const tagged = tickets.filter(t => t.keys.some(k => keyMatches(k, g.rule)));
    const open = tagged.filter(t => !t.closed);
    const dates = [...g.dates].sort();
    let state;
    let uncovered = [];
    if (!tagged.length) state = 'NEW';
    else if (!open.length) state = 'REGRESSION';
    else {
      // An `umbrella` ticket stands for every date of its rule (e.g. D23's 115).
      uncovered = open.some(t => t.umbrella) ? [] : dates.filter(d => !open.some(t => mentions(t.text, d)));
      state = uncovered.length ? 'NEW-DATES' : 'KNOWN';
    }
    rows.push({
      state, rule: g.rule, family: g.family, severity: g.severity,
      count: dates.length, dates, uncovered, services: [...g.services].sort(),
      tickets: tagged.map(t => `${t.id}${t.closed ? '(closed)' : ''}`),
      message: g.message, hint: g.hint,
    });
  }

  const reported = new Set(groups.keys());
  for (const t of tickets) {
    if (t.closed) continue;
    for (const k of t.keys) {
      if (NON_AUDIT_KEYS.has(k) || [...reported].some(r => keyMatches(k, r))) continue;
      rows.push({ state: 'GONE?', rule: k, tickets: [t.id], title: t.title });
    }
  }

  const order = { REGRESSION: 0, NEW: 1, 'NEW-DATES': 2, 'GONE?': 3, KNOWN: 4 };
  const sev = { high: 0, medium: 1, low: 2 };
  rows.sort((a, b) => (order[a.state] - order[b.state]) || ((sev[a.severity] ?? 3) - (sev[b.severity] ?? 3)) ||
    String(a.rule).localeCompare(String(b.rule)));

  if (asJson) {
    console.log(JSON.stringify({ runAt: report.runAt, scope: report.scope, rows }, null, 2));
    return;
  }
  console.log(`Audit run ${report.runAt} · ${report.scope?.dates} dates × ${report.scope?.services} services · ` +
    `${(report.findings || []).length} findings in ${groups.size} rules · ${tickets.length} tickets`);
  console.log('');
  for (const r of rows) {
    if (r.state === 'GONE?') {
      console.log(`GONE?       ${r.rule.padEnd(24)} ${r.tickets.join(',')}  ${r.title}`);
      continue;
    }
    const shown = (r.state === 'NEW-DATES' ? r.uncovered : r.dates);
    const list = shown.slice(0, 12).join(', ') + (shown.length > 12 ? `, … (+${shown.length - 12})` : '');
    console.log(`${r.state.padEnd(11)} ${r.rule.padEnd(24)} ${String(r.severity).padEnd(6)} x${String(r.count).padEnd(4)} ` +
      `${r.tickets.join(',') || '-'}`);
    console.log(`            ${r.state === 'NEW-DATES' ? 'not in any open ticket: ' : ''}${list}`);
    if (r.state !== 'KNOWN') console.log(`            ${String(r.message || '').slice(0, 160)}`);
  }
}

main();
