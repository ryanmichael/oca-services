'use strict';

// Boot block. Loads sources + every base fixed-text JSON file, registers each
// in the overlay registry under its file stem (`royal-hours-fixed.json` →
// 'royal-hours'; an overlay's `<stem>-fixed.json` cascades onto it; a route
// reads it with getOverlayFixed(stem, translation)), validates all translation
// overlays, ensures
// the orthocal cache table exists, and returns a ctx object the routes
// dispatcher can read from.
//
// Any load failure exits the process with code 1: a missing/corrupt fixed-text
// file means the assembler can't render that service at all, and silently
// continuing would surface as opaque runtime errors per request.

const { loadJSON }     = require('../_shared/load-json');
const { escHtml, formatDate } = require('../_shared/html');
const { parseQuery }   = require('../_shared/parse-query');
const { serveStatic }  = require('../_shared/serve-static');

const { renderService, renderVespers }   = require('../../renderer');
const { getMatinsKathismata }            = require('../../kathisma');
const { deduplicateBySource }            = require('../../oca-psalter');

const overlays = require('../overlays');
const sourcesLib = require('../sources');
const cache = require('../cache');
const assemble = require('../assemble');
const render = require('../render');

function loadOrExit(label, loader) {
  try {
    return loader();
  } catch (err) {
    console.error(`Failed to load ${label}:`, err.message);
    process.exit(1);
  }
}

function runSchemaSweep() {
  let result;
  try {
    const { spawnSync } = require('node:child_process');
    const path = require('node:path');
    const root = path.resolve(__dirname, '..', '..');
    result = spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-schemas.js'), '--quiet'], {
      cwd: root, encoding: 'utf8'
    });
  } catch (err) {
    console.error('Schema sweep failed to run:', err.message);
    if (process.env.NODE_ENV !== 'production') process.exit(1);
    return;
  }
  const line = (result.stdout || '').trim().split('\n').pop() || '';
  if (result.status === 0) { console.log('Schema sweep:', line); return; }
  if (process.env.NODE_ENV === 'production') {
    console.warn('Schema sweep WARN:', line || '(no output)');
    console.warn(result.stderr || '');
    try {
      const { captureMessage } = require('../observability');
      captureMessage(`schema sweep failed in production: ${line}`, 'error', {
        stderr: (result.stderr || '').slice(0, 4000)
      });
    } catch { /* observability must never crash boot */ }
  } else {
    console.error('Schema sweep FAIL:', line || '(no output)');
    console.error(result.stderr || '');
    process.exit(1);
  }
}

function boot() {
  const { registerBaseFixed, validateAllTranslations, validateVariantLibrary, validateParishVariantPicks } = overlays;
  const { loadSources } = sourcesLib;
  const { ensureOrthocalCacheTable } = cache;

  const sources = loadOrExit('sources', () => {
    const s = loadSources();
    console.log('Sources loaded: octoechos, prokeimena, menaion, triodion');
    return s;
  });

  const fixedTexts = loadOrExit('fixed texts', () => {
    const t = loadJSON('fixed-texts/vespers-fixed.json');
    registerBaseFixed('vespers', t);
    console.log('Fixed texts loaded.');
    return t;
  });

  const liturgyFixed = loadOrExit('liturgy fixed texts', () => {
    const t = loadJSON('fixed-texts/liturgy-fixed.json');
    registerBaseFixed('liturgy', t);
    console.log('Liturgy fixed texts loaded.');
    return t;
  });

  const presanctifiedFixed = loadOrExit('presanctified fixed texts', () => {
    const t = loadJSON('fixed-texts/presanctified-fixed.json');
    registerBaseFixed('presanctified', t);
    console.log('Presanctified fixed texts loaded.');
    return t;
  });

  // Defer translation validation until AFTER all base fixed-text files have
  // registered, so drift warnings have a base to check against.
  validateAllTranslations();
  validateVariantLibrary();
  validateParishVariantPicks();

  // Load any parish overlays from DB into the in-memory overlay registry.
  // Safe no-op when parish_settings doesn't exist (Phase 0 boots).
  try {
    const { loadAllParishOverlays } = require('../parishes');
    loadAllParishOverlays();
  } catch (err) {
    console.warn('Parish overlay load failed:', err.message);
  }

  // Schema sweep across all data layers. Dev = fail loud; prod = warn-only +
  // Sentry once Track C lands, so a single bad deploy can't take down the
  // running app (pre-push + CI already gate this). NODE_ENV=production gives
  // the warn-only path.
  runSchemaSweep();

  const paschalHoursFixed = loadOrExit('Paschal Hours fixed texts', () => {
    const t = loadJSON('fixed-texts/paschal-hours-fixed.json');
    registerBaseFixed('paschal-hours', t);
    console.log('Paschal Hours fixed texts loaded.');
    return t;
  });

  const midnightOfficeFixed = loadOrExit('Midnight Office fixed texts', () => {
    const t = loadJSON('fixed-texts/midnight-office-fixed.json');
    registerBaseFixed('midnight-office', t);
    console.log('Midnight Office fixed texts loaded.');
    return t;
  });

  const paschalMatinsFixed = loadOrExit('Paschal Matins fixed texts', () => {
    const t = loadJSON('fixed-texts/paschal-matins-fixed.json');
    registerBaseFixed('paschal-matins', t);
    console.log('Paschal Matins fixed texts loaded.');
    return t;
  });

  const passionGospelsFixed = loadOrExit('Passion Gospels fixed texts', () => {
    const t = loadJSON('fixed-texts/passion-gospels-fixed.json');
    registerBaseFixed('passion-gospels', t);
    console.log('Passion Gospels fixed texts loaded.');
    return t;
  });

  const bridegroomMatinsFixed = loadOrExit('Bridegroom Matins fixed texts', () => {
    const t = loadJSON('fixed-texts/bridegroom-matins-fixed.json');
    registerBaseFixed('bridegroom-matins', t);
    console.log('Bridegroom Matins fixed texts loaded.');
    return t;
  });

  const lamentationsFixed = loadOrExit('Lamentations fixed texts', () => {
    const t = loadJSON('fixed-texts/lamentations-fixed.json');
    registerBaseFixed('lamentations', t);
    console.log('Lamentations fixed texts loaded.');
    return t;
  });

  const vesperalLiturgyFixed = loadOrExit('Vesperal Liturgy fixed texts', () => {
    const t = loadJSON('fixed-texts/vesperal-liturgy-fixed.json');
    registerBaseFixed('vesperal-liturgy', t);
    console.log('Vesperal Liturgy fixed texts loaded.');
    return t;
  });

  const kneelingVespersFixed = loadOrExit('Kneeling Vespers fixed texts', () => {
    const t = loadJSON('fixed-texts/kneeling-vespers-fixed.json');
    registerBaseFixed('kneeling-vespers', t);
    console.log('Kneeling Vespers fixed texts loaded.');
    return t;
  });

  const royalHoursFixed = loadOrExit('Royal Hours fixed texts', () => {
    const t = loadJSON('fixed-texts/royal-hours-fixed.json');
    registerBaseFixed('royal-hours', t);
    console.log('Royal Hours fixed texts loaded.');
    return t;
  });

  // Eve of the Nativity: the same two services, their own texts
  // (calendar/holy-week-services.js getRoyalHoursKind / getVesperalLiturgyKind).
  const royalHoursNativityFixed = loadOrExit('Nativity Royal Hours fixed texts', () => {
    const t = loadJSON('fixed-texts/royal-hours-nativity-fixed.json');
    registerBaseFixed('royal-hours-nativity', t);
    return t;
  });
  const vesperalLiturgyNativityFixed = loadOrExit('Nativity Vesperal Liturgy fixed texts', () => {
    const t = loadJSON('fixed-texts/vesperal-liturgy-nativity-fixed.json');
    registerBaseFixed('vesperal-liturgy-nativity', t);
    return t;
  });
  // Eve of the Theophany: the same two services, their own texts.
  const royalHoursTheophanyFixed = loadOrExit('Theophany Royal Hours fixed texts', () => {
    const t = loadJSON('fixed-texts/royal-hours-theophany-fixed.json');
    registerBaseFixed('royal-hours-theophany', t);
    return t;
  });
  const vesperalLiturgyTheophanyFixed = loadOrExit('Theophany Vesperal Liturgy fixed texts', () => {
    const t = loadJSON('fixed-texts/vesperal-liturgy-theophany-fixed.json');
    registerBaseFixed('vesperal-liturgy-theophany', t);
    return t;
  });
  // Great Compline, the first half of the Vigil on the eves of the Nativity
  // and Theophany (calendar/holy-week-services.js getGreatComplineFeast).
  const greatComplineFixed = loadOrExit('Great Compline fixed texts', () => {
    const t = loadJSON('fixed-texts/great-compline-fixed.json');
    registerBaseFixed('great-compline', t);
    return t;
  });

  const matinsFixed = loadOrExit('Matins fixed texts', () => {
    const t = loadJSON('fixed-texts/matins-fixed.json');
    // Registered so a translation or parish layer can override Matins-only
    // keys: /api/matins, /api/vigil and the Passion Gospels all resolve it
    // through getOverlayFixed('matins', …) (GL-079). Drift for an overlay's
    // matins keys is checked when the cascade first merges it (warnUnknownKeys),
    // so registering after validateAllTranslations() loses nothing.
    registerBaseFixed('matins', t);
    console.log('Matins fixed texts loaded.');
    return t;
  });

  const typikaFixed = loadOrExit('Typika fixed texts', () => {
    const t = loadJSON('fixed-texts/typika-fixed.json');
    registerBaseFixed('typika', t);
    console.log('Typika fixed texts loaded.');
    return t;
  });

  const panikhidaFixed = loadOrExit('Panikhida fixed texts', () => {
    const t = loadJSON('fixed-texts/panikhida-fixed.json');
    registerBaseFixed('panikhida', t);
    console.log('Panikhida fixed texts loaded.');
    return t;
  });

  const baptismFixed = loadOrExit('Baptism fixed texts', () => {
    const t = loadJSON('fixed-texts/baptism-fixed.json');
    registerBaseFixed('baptism', t);
    console.log('Baptism fixed texts loaded.');
    return t;
  });

  const akathistThanksgivingFixed = loadOrExit('Akathist of Thanksgiving fixed texts', () => {
    const t = loadJSON('fixed-texts/akathist-thanksgiving-fixed.json');
    registerBaseFixed('akathist-thanksgiving', t);
    console.log('Akathist of Thanksgiving fixed texts loaded.');
    return t;
  });

  // The Psalter, registered so a translation overlay can replace psalms by
  // number (`<overlay>/psalter-fixed.json`) and /api/translations/<id>/diff
  // sees it. The same object oca-psalter.js serves as its base. GL-073.
  registerBaseFixed('psalter', require('../../oca-psalter').getPsalter(null));

  // Every base is registered now: check the git-ignored private fixed-text
  // root (licensed texts, GL-058) against them.
  overlays.validatePrivateFixedTexts();
  overlays.validatePrivateVariableSources();

  ensureOrthocalCacheTable();

  // Apply any pending schema migrations. Brownfield-safe: on first run,
  // existing historical files are recorded as already-applied (see
  // server-lib/storage/migrations.js).
  try {
    const { runMigrations } = require('../storage/migrations');
    const { applied, bootstrapped, pending, failed } = runMigrations({ verbose: false });
    if (bootstrapped > 0) console.log(`Schema migrations bootstrapped: ${bootstrapped} historical file(s) marked applied.`);
    if (applied.length > 0) console.log(`Schema migrations applied: ${applied.join(', ')}`);
    if (failed) {
      console.error(`Schema migration FAILED: ${failed.file}: ${failed.error}`);
      console.error(`  ${pending.length} migration(s) NOT applied: ${pending.join(', ')}`);
    }
  } catch (err) {
    console.error('Schema migrations failed at boot:', err.message);
  }
  // Non-fatal either way: the server still boots, and /healthz reports the
  // migration state (getMigrationStatus) so the failure is visible.

  return {
    // Boot-time state
    sources,
    fixedTexts, liturgyFixed, presanctifiedFixed,
    paschalHoursFixed, midnightOfficeFixed, paschalMatinsFixed,
    passionGospelsFixed, bridegroomMatinsFixed, lamentationsFixed,
    vesperalLiturgyFixed, kneelingVespersFixed, royalHoursFixed,
    royalHoursNativityFixed, vesperalLiturgyNativityFixed, greatComplineFixed,
    royalHoursTheophanyFixed, vesperalLiturgyTheophanyFixed,
    matinsFixed, typikaFixed, panikhidaFixed, baptismFixed, akathistThanksgivingFixed,
    // Shared helpers
    parseQuery, escHtml, formatDate, serveStatic, loadJSON,
    renderService, renderVespers,
    getMatinsKathismata, deduplicateBySource,
    // Project-level subsystems
    ...require('../../assembler'),
    ...require('../../calendar-rules'),
    // server-lib bundles
    ...overlays,
    ...sourcesLib,
    ...cache,
    ...assemble,
    ...render,
  };
}

module.exports = { boot };
