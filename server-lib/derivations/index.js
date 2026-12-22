'use strict';

// Derivation templates for parish overlay materialization.
//
// Templates live in fixed-texts/derivation-templates/ as JSON. Each declares
// the jurisdiction it applies to, the service it targets, the inputs it
// consumes, and a `keys` map where each value is a template string with
// `{input_name}` placeholders.
//
// Templates: hierarch-commemoration-oca.json (Anaphora + litany short forms)
// and hierarch-commemoration-antiochian.json (GL-066: Metropolitan, then the
// diocesan bishop when the diocese has one; the Metropolitan alone at the
// Great Entrance).

const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR  = path.join(ROOT, 'fixed-texts', 'derivation-templates');
const { hierarchStyle } = require('./hierarch-style');

function listTemplates() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter(f => f.endsWith('.json'));
}

function loadTemplate(file) {
  return JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
}

/** Renders a template object against a set of inputs. Returns a partial
 *  overlay object suitable for deep-merging into the cascade — keys with
 *  dots are exploded into nested objects.
 *  Keys may be prefixed with `service:` (e.g. `vespers:hierarch-commemoration.litya`)
 *  to scope the output to a specific service when the template covers
 *  multiple services. Unprefixed keys use the requested service. */
function applyTemplate(template, inputs, service) {
  const out = {};
  for (const [rawKey, tmpl] of Object.entries(template.keys || {})) {
    let dottedKey = rawKey;
    let keyService = template.service || service;
    const colon = rawKey.indexOf(':');
    if (colon !== -1) {
      keyService = rawKey.substring(0, colon);
      dottedKey = rawKey.substring(colon + 1);
    }
    if (keyService !== service) continue;
    const text = renderString(tmpl, inputs);
    setDottedKey(out, dottedKey, text);
  }
  return out;
}

// An optional segment `[[...]]` renders only when every `{input}` inside it
// is non-empty; otherwise the whole segment, punctuation included, drops.
// It carries a hierarch who is not always there: an Antiochian diocese has a
// bishop, the Metropolitan's own diocese and a vicar's diocese do not
// (GL-066), and the petition must then name the Metropolitan alone rather
// than leave "for our ," behind. A segment with no placeholder always renders.
const OPTIONAL_SEGMENT = /\[\[([^\]]*)\]\]/g;
const PLACEHOLDER      = /\{([a-z_]+)\}/g;

function isFilled(v) {
  return v !== undefined && v !== null && String(v).trim() !== '';
}

function renderString(tmpl, inputs) {
  return String(tmpl)
    .replace(OPTIONAL_SEGMENT, (_, inner) => {
      const names = [...inner.matchAll(PLACEHOLDER)].map(m => m[1]);
      return names.every(n => isFilled(inputs[n])) ? inner : '';
    })
    .replace(PLACEHOLDER, (_, name) => {
      const v = inputs[name];
      return (v === undefined || v === null) ? `{${name}}` : String(v);
    });
}

/** A jurisdiction's default inputs: the `defaults` of its templates, merged.
 *  The Antiochian template names Metropolitan SABA here, so a parish that
 *  leaves the primate blank still commemorates him (GL-066). */
function templateDefaults(jurisdiction) {
  let out = {};
  for (const file of listTemplates()) {
    const t = loadTemplate(file);
    if (t.jurisdiction !== jurisdiction) continue;
    out = { ...out, ...(t.defaults || {}) };
  }
  return out;
}

/** The inputs every hierarch template consumes, from the four stored name
 *  fields. A blank field takes the jurisdiction's default. Each honorific
 *  tracks the RANK in the stored title (hierarch-style.js), read the way
 *  that jurisdiction reads it. */
function hierarchInputs(jurisdiction, fields = {}) {
  const defaults = templateDefaults(jurisdiction);
  const pick = (k) => (isFilled(fields[k]) ? fields[k] : (defaults[k] || ''));
  const inputs = {
    primate_name:          pick('primate_name'),
    ruling_hierarch_name:  pick('ruling_hierarch_name'),
    primate_short:         pick('primate_short'),
    ruling_hierarch_short: pick('ruling_hierarch_short'),
  };
  const primateStyle = hierarchStyle(inputs.primate_name, { jurisdiction });
  const rulingStyle  = hierarchStyle(inputs.ruling_hierarch_name, { jurisdiction });
  return {
    ...inputs,
    primate_style:               primateStyle.full,
    primate_style_short:         primateStyle.short,
    // The honorific tracks the RANK, not the office: an archbishop is
    // "His Eminence, the Most Reverend", a bishop "His Grace, the Right
    // Reverend". Derived from the stored title so the two cannot drift.
    ruling_hierarch_style:       rulingStyle.full,
    ruling_hierarch_style_short: rulingStyle.short,
  };
}

function setDottedKey(obj, dotted, value) {
  const parts = dotted.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

/** Loads templates that match (jurisdiction, service) and applies them.
 *  Returns an object that can be deep-merged into the overlay data for that
 *  service. Missing inputs are passed through as `{name}` placeholders so
 *  the gap is visible at render time rather than silently dropped. */
function deriveOverlayForService({ jurisdiction, service, inputs }) {
  let merged = {};
  for (const file of listTemplates()) {
    const t = loadTemplate(file);
    if (t.jurisdiction !== jurisdiction) continue;
    // If the template declares a single `service`, skip when it doesn't match.
    // Templates with multi-service `service:path` keys leave `service` unset.
    if (t.service && t.service !== service) continue;
    merged = deepMergePlain(merged, applyTemplate(t, inputs || {}, service));
  }
  return merged;
}

function deepMergePlain(a, b) {
  if (a === null || typeof a !== 'object' || Array.isArray(a)) return b;
  if (b === null || typeof b !== 'object' || Array.isArray(b)) return b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = (k in out) ? deepMergePlain(out[k], v) : v;
  }
  return out;
}

module.exports = {
  listTemplates, loadTemplate, applyTemplate, deriveOverlayForService,
  renderString, templateDefaults, hierarchInputs,
};
