#!/usr/bin/env node
'use strict';
/**
 * PreToolUse guard for DispatchGraph agent worktrees (DRAFT).
 *
 * Wired in .claude/settings.json for Bash, Edit, Write and NotebookEdit. It
 * does nothing unless the session runs inside a dg worktree
 * (`/.dg-worktrees/` in the project dir or cwd), so sessions in the main
 * checkout (the services lane) see no change. Inside one, it blocks the
 * actions .dg/docs/agent-rules.md forbids and the ways around the repo's git
 * hooks. Exit 2 = block; stderr is shown to the agent.
 *
 * It matches command TEXT, so it is a guardrail, not a sandbox: review at
 * merge (the services lane) is still the real gate.
 */
const fs = require('node:fs');

let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }

const where = `${process.env.CLAUDE_PROJECT_DIR || ''}\n${input.cwd || ''}`;
if (!where.includes('/.dg-worktrees/')) process.exit(0);

const tool = input.tool_name || '';
const ti = input.tool_input || {};

const BASH_RULES = [
  [/\bgit\s+push\b/, 'agents never push; the services lane merges your branch (agent-rules 2)'],
  [/\bgit\s+(checkout|switch)\s+(-\S+\s+)*(staging|main)\b/, 'stay on your own branch; never check out staging or main'],
  [/\bpromote\.sh\b/, 'production only via the services lane (agent-rules 2)'],
  [/\bALLOW_DB_COMMIT\b/, 'never commit storage/oca.db; write a storage/migrations/*.sql file (agent-rules 1)'],
  [/\bgit\s+(-c\s+\S*hookspath\S*|config\s+(--\S+\s+)*core\.hookspath)/i, 'never change git hooks'],
  [/\b(pkill|killall)\b/, 'kill only the PID you started (agent-rules 5)'],
  [/\bdg\s+(pickup|config|agent|project\s+update)\b/, 'agents never start pickup or change dg config'],
  [/\bdg\s+issue\s+(merge|delete|archive|prepare)\b/, 'merging, deleting and promoting tickets are the human\'s steps'],
  [/\brailway\b/, 'no infrastructure changes from an agent'],
  [/\bgh\s+(pr\s+(merge|create)|secret|release|workflow\s+run|api)\b/, 'no GitHub writes from an agent'],
];

const PROTECTED_PATHS = [
  [/\/\.claude\/(settings[^/]*\.json|hooks\/)/, 'agents never change Claude settings or hooks'],
  [/\/\.githooks\//, 'agents never change git hooks'],
  [/\/\.dg\/dg\.yaml$/, 'agents never change dg config'],
  [/\/storage\/oca\.db(-wal|-shm)?$/, 'never write oca.db directly; write a migration (agent-rules 1)'],
];

function block(reason) {
  process.stderr.write(`Blocked in a dg agent worktree: ${reason}. If this is needed, block the ticket: ` +
    'dg issue block <id> --reason "…" --action "…"\n');
  process.exit(2);
}

if (tool === 'Bash') {
  const cmd = String(ti.command || '');
  for (const [re, why] of BASH_RULES) if (re.test(cmd)) block(why);
  // Flags are checked with quoted text removed, so a commit MESSAGE saying
  // "-n" is not mistaken for the flag.
  const unquoted = cmd.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, "''");
  if (/\bgit\s+commit\b[^;&|]*\s(--no-verify|-n)\b/.test(unquoted)) block('never skip the pre-commit hook');
} else if (['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].includes(tool)) {
  const p = String(ti.file_path || ti.notebook_path || '');
  for (const [re, why] of PROTECTED_PATHS) if (re.test(p)) block(why);
}
process.exit(0);
