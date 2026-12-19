'use strict';

// The translation a request is being rendered in, readable from anywhere
// below the route dispatcher without threading it through every signature.
//
// Why it exists (GL-073): the Psalter is quoted by Matins, Daily Vespers'
// kathisma, Presanctified, Panikhida, Royal Hours, Bridegroom Matins, the
// Passion Gospels and Lamentations, all through `getPsalter()` in
// oca-psalter.js, several of them from helpers that never see a translation
// (assembleKathismaReading, assembleRoyalHours, assembleBridegroomMatins). The
// dispatcher opens a scope per request with the same `resolveTranslation(q)`
// every route uses, so the Psalter follows `?translation=` on every surface,
// the in-process Parish Book included.
//
// Outside a scope (CLI scripts, unit tests calling an assembler directly) the
// value is null and the base Psalter is used, exactly as before.

const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();

/** Run `fn` with `translation` as the current request translation. */
function runWithTranslation(translation, fn) {
  return als.run({ translation: translation || null }, fn);
}

/** The translation of the request being served, or null outside one. */
function currentTranslation() {
  const store = als.getStore();
  return store ? store.translation : null;
}

module.exports = { runWithTranslation, currentTranslation };
