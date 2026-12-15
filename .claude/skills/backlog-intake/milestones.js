#!/usr/bin/env node
'use strict';
/**
 * Roll up dg milestones: each open ticket labelled `milestone`, its children
 * (tickets whose frontmatter has `parent: <milestone id>`), and its exit check.
 *
 *   node .claude/skills/backlog-intake/milestones.js [--json] [--all]
 *
 * A milestone is done when its "## Exit check" passes, not when its children
 * close. This script never runs the check and never changes a ticket; it
 * prints the check so whoever runs the intake can run it. Flags:
 *
 *   NO CHECK    the milestone has no "## Exit check" section
 *   AT RISK     "## Needed by" is within 21 days and children are still open
 *   OVERDUE     "## Needed by" has passed and the milestone is still open
 *   CHECK NOW   it has children and every one is closed: run the exit check
 *
 * --all also lists closed milestones.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const showAll = args.includes('--all');
const AT_RISK_DAYS = 21;

function readTicketFile(contextPath) {
  if (!contextPath) return '';
  for (const base of ['.dg', path.join('.dg', 'archive')]) {
    const p = path.join(ROOT, base, contextPath);
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  }
  return '';
}

function splitFrontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  return m ? { fm: m[1], body: m[2] } : { fm: '', body: text };
}

// `dg search --json` omits `parent`, so read it from the frontmatter.
function fmScalar(fm, key) {
  const m = new RegExp(`^${key}:\\s*["']?([^"'\\n]+?)["']?\\s*$`, 'm').exec(fm);
  return m ? m[1].trim() : null;
}

function section(body, heading) {
  const re = new RegExp(`^##\\s+${heading}\\s*$([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, 'mi');
  const m = re.exec(body);
  return m ? m[1].trim() : null;
}

function loadTickets() {
  const out = execFileSync('dg', ['search', '--json', '--include-archived'], { cwd: ROOT, encoding: 'utf8' });
  return (JSON.parse(out).issues || []).map(t => {
    const { fm, body } = splitFrontmatter(readTicketFile(t.context_path));
    const archived = t.archived === true || /archive/.test(t.context_path || '');
    // The ticket file is the source of truth; `dg search` reads a cached index
    // (.dg/.project/index.json) that a hand edit does not refresh.
    const status = fmScalar(fm, 'status') || t.status;
    return {
      id: t.id, title: t.title, status, priority: t.priority,
      labels: t.labels || [],
      closed: status === 'done' || archived,
      blocked: status === 'blocked' || t.blocked === true,
      parent: fmScalar(fm, 'parent'),
      body,
    };
  });
}

function daysUntil(iso, today) {
  const ms = Date.parse(iso + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z');
  return Math.round(ms / 86400000);
}

function main() {
  const tickets = loadTickets();
  const today = new Date().toISOString().slice(0, 10);
  const milestones = tickets.filter(t => t.labels.includes('milestone') && (showAll || !t.closed));

  const rows = milestones.map(m => {
    const children = tickets.filter(t => t.parent === m.id);
    const open = children.filter(c => !c.closed);
    const exitCheck = section(m.body, 'Exit check');
    const neededByText = section(m.body, 'Needed by');
    const neededBy = neededByText && (/\b(\d{4}-\d{2}-\d{2})\b/.exec(neededByText) || [])[1] || null;
    const days = neededBy ? daysUntil(neededBy, today) : null;

    const flags = [];
    if (!exitCheck) flags.push('NO CHECK');
    if (!m.closed && days !== null && days < 0) flags.push('OVERDUE');
    else if (!m.closed && days !== null && days <= AT_RISK_DAYS && open.length) flags.push('AT RISK');
    if (!m.closed && children.length && !open.length) flags.push('CHECK NOW');

    const byStatus = {};
    for (const c of children) {
      const k = c.closed ? 'closed' : (c.blocked ? 'blocked' : c.status);
      (byStatus[k] = byStatus[k] || []).push(c.id);
    }
    return {
      id: m.id, title: m.title, status: m.status, closed: m.closed, flags,
      neededBy, days, outcome: section(m.body, 'Outcome'), exitCheck,
      counts: { total: children.length, open: open.length, closed: children.length - open.length },
      byStatus,
      children: children.map(c => ({
        id: c.id, title: c.title, status: c.closed ? 'closed' : c.status,
        blocked: c.blocked, labels: c.labels,
      })),
    };
  });

  if (asJson) {
    console.log(JSON.stringify({ today, milestones: rows }, null, 2));
    return;
  }
  if (!rows.length) {
    console.log('No open milestones (tickets labelled `milestone`).');
    return;
  }
  for (const r of rows) {
    const due = r.neededBy ? `needed by ${r.neededBy} (${r.days >= 0 ? `${r.days} days` : `${-r.days} days ago`})`
      : 'no date';
    console.log(`${r.id}  ${r.title}`);
    console.log(`  ${r.closed ? 'CLOSED' : r.status} · ${due} · children ${r.counts.closed}/${r.counts.total} closed` +
      (r.flags.length ? ` · ${r.flags.join(' · ')}` : ''));
    if (r.outcome) console.log(`  Outcome: ${r.outcome.split('\n')[0]}`);
    for (const c of r.children) {
      const state = c.status === 'closed' ? 'closed' : (c.blocked ? 'blocked' : c.status);
      console.log(`    ${state.padEnd(12)} ${c.id}  ${c.title}`);
    }
    if (r.exitCheck) {
      console.log('  Exit check:');
      for (const line of r.exitCheck.split('\n')) console.log(`    ${line}`);
    }
    console.log('');
  }
}

main();
