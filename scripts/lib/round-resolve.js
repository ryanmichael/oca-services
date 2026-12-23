'use strict';
/**
 * Which merge conflicts the dg round may resolve itself, and what a resolution
 * may touch. Anything else goes back to the agent, which knows the ticket.
 */
const MAX_FILES = 5;
const HARD = [
  [/^storage\//, 'database or migration'],
  [/^audit\//, 'audit baseline'],
  [/^(data|variable-sources)\//, 'source text or data'],
  [/^fixed-texts\/(?!translations\/antiochian\/)/, 'served fixed text'],
  [/^(\.githooks|\.github|\.claude)\//, 'gate or tooling config'],
  [/^package(-lock)?\.json$/, 'dependencies'],
];

/** null when the round may resolve it, else the reason it may not. */
function tooHard(files, missingSide = []) {
  if (!files.length) return 'git named no conflicting file';
  if (files.length > MAX_FILES) return `${files.length} conflicting files (limit ${MAX_FILES})`;
  if (missingSide.length) return `deleted or added on one side: ${missingSide.join(', ')}`;
  for (const f of files) {
    const hit = HARD.find(([re]) => re.test(f));
    if (hit) return `${f} (${hit[1]})`;
  }
  return null;
}

const hasMarkers = text => /^(<{7}|>{7}|\|{7})( |$)/m.test(text) || /^={7}$/m.test(text);

module.exports = { tooHard, hasMarkers, MAX_FILES };
