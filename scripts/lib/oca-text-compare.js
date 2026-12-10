'use strict';
/**
 * Text comparison used to pin base fixed texts to a printed OCA source.
 * Shared by scripts/vespers-base-vs-oca.js (report) and
 * test/contracts/vespers-base-oca-pin.test.js (guard), so the two can't drift.
 */

// Exact comparison, folding only what a printed page and JSON can't agree on:
// whitespace and line breaks, curly vs straight quotes, the ×N/Nx count mark.
function foldText(s) {
  return String(s)
    .normalize('NFC')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\(\s*[×x]\s*(\d+)\s*\)|\(\s*(\d+)\s*[×x]\s*\)/g, (_, a, b) => `(${a || b}x)`)
    .replace(/\s+/g, ' ')
    .trim();
}

// Word comparison: case and every punctuation mark ignored.
function wordsOf(s) {
  return foldText(s)
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

// LCS word diff of a (ours) against b (reference).
// Returns [{op:'='|'-'|'+', w}] where '-' is only in a, '+' only in b.
function wordDiff(a, b) {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ op: '=', w: a[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ op: '-', w: a[i++] });
    else out.push({ op: '+', w: b[j++] });
  }
  while (i < n) out.push({ op: '-', w: a[i++] });
  while (j < m) out.push({ op: '+', w: b[j++] });
  return out;
}

module.exports = { foldText, wordsOf, wordDiff };
