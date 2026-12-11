'use strict';

/**
 * Word-level differences between a sheet piece and the hymn it matched.
 *
 * Trigram dice ≥ 0.92 lets a one-word change in a long hymn through as
 * "verbatim": measured 2026-12-11, only 52 of 111 verbatim matches were
 * word-identical, and the rest included real wording ("hast" on the sheet,
 * "has" in our render; "ye" vs "thou"; "the" vs "thy"). This names them.
 *
 * Two things are NOT differences and are dropped:
 *   - sheet-only words at either EDGE of the piece — headings and footers the
 *     piece splitter kept ("Tone 6", "Glory… now and ever", "December 3");
 *   - a run whose letters join to the same string on both sides — compounds
 *     and the syllables music underlay splits ("sa vior" / "savior",
 *     "life creating" / "life-creating", "for ever" / "forever").
 * What remains is returned as hunks: { sheet: [...words], ours: [...words] }.
 * Reported only — packet-diff's verdicts and baseline do not use it;
 * scripts/verification-report.js does.
 */
function wordHunks(a, b) {
  const words = (t) => String(t || '').toLowerCase().replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(Boolean);
  const wa = words(a), wb = words(b);
  const L = Array.from({ length: wa.length + 1 }, () => new Uint16Array(wb.length + 1));
  for (let i = wa.length - 1; i >= 0; i--)
    for (let j = wb.length - 1; j >= 0; j--)
      L[i][j] = wa[i] === wb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = [];                         // '=' | ['-', sheetWord] | ['+', ourWord]
  let i = 0, j = 0;
  while (i < wa.length && j < wb.length) {
    if (wa[i] === wb[j]) { ops.push('='); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) ops.push(['-', wa[i++]]);
    else ops.push(['+', wb[j++]]);
  }
  while (i < wa.length) ops.push(['-', wa[i++]]);
  while (j < wb.length) ops.push(['+', wb[j++]]);
  while (ops.length && ops[0][0] === '-') ops.shift();                       // heading
  while (ops.length && ops[ops.length - 1][0] === '-') ops.pop();            // footer
  const hunks = [];
  let cur = null;
  for (const op of ops) {
    if (op === '=') { if (cur) hunks.push(cur); cur = null; continue; }
    cur = cur || { sheet: [], ours: [] };
    (op[0] === '-' ? cur.sheet : cur.ours).push(op[1]);
  }
  if (cur) hunks.push(cur);
  return { hunks: hunks.filter(h => h.sheet.join('') !== h.ours.join('')), words: wa.length };
}

module.exports = { wordHunks };
