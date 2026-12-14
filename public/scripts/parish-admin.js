// Parish admin settings — Option A layout.
//
// Main view:   compact summary card → variant choices + rubrics → live preview
// Setup view:  screenfill (slides up) with parish info / hierarchs / patron
//
// One DB row; two forms. Each Save POSTs only the dirty fields (the route's
// PATCH-style merge handles partial payloads).

const slug = location.pathname.split('/').filter(Boolean)[1];
const SETTINGS_URL = `/parish-admin/${slug}/settings`;
const PATRON_URL   = (q) => `/parish-admin/${slug}/patron-search?q=${encodeURIComponent(q)}`;
const VARIANTS_URL = (key) => `/parish-admin/${slug}/variants?key=${encodeURIComponent(key)}`;
// The read-only Verification page (server-lib/verification/page.js).
document.getElementById('pa-verification-link')?.setAttribute('href', `/parish-admin/${slug}/verification`);
const PICK_LIBRARY_URL = '/api/pick-library';
const RUBRIC_REGISTRY_URL = '/api/rubric-registry';
const REGISTRY_URL = '/api/rubric-registry';

let rubricRegistry = null;

// Mirrors server-lib/derivations/hierarch-style.js: the honorific tracks the
// RANK. Archbishop is tested before bishop because it contains it.
function hierarchStyleFor(title) {
  const t = String(title || '');
  if (/\bmetropolitan\b/i.test(t)) return 'His Beatitude, the Most Blessed';
  if (/\barchbishop\b/i.test(t))   return 'His Eminence, the Most Reverend';
  if (/\bbishop\b/i.test(t))       return 'His Grace, the Right Reverend';
  return 'His Eminence, the Most Reverend';
}

function deriveDomId(dbColumn) {
  return 'f-' + dbColumn.replace(/^rubric_/, '').replace(/_/g, '-');
}

const $ = (id) => document.getElementById(id);
const els = {
  loading:        $('pa-loading'),
  unauthorized:   $('pa-unauthorized'),
  grid:           $('pa-grid'),

  // Summary card
  summaryName:    $('pa-summary-name'),
  summaryMeta:    $('pa-summary-meta'),
  editDetails:    $('pa-edit-details'),
  linkRow:        $('pa-link'),
  linkUrl:        $('pa-link-url'),
  linkCopy:       $('pa-link-copy'),
  qrImg:          $('pa-qr-img'),
  qrSvg:          $('pa-qr-svg'),
  qrGif:          $('pa-qr-gif'),

  // Main form (service text + rubrics)
  form:           $('pa-form'),
  save:           $('pa-save'),
  dirty:          $('pa-dirty'),

  // Setup form (identity, hierarchs, patron)
  setupForm:      $('setup-form'),
  setupView:      $('view-setup'),
  setupBack:      $('setup-back'),
  setupSave:      $('setup-save'),
  setupDirty:     $('setup-dirty'),

  name:           $('f-name'),
  city:           $('f-city'),
  jurisdiction:   $('f-jurisdiction'),
  primate:        $('f-primate'),
  primateShort:   $('f-primate-short'),
  ruling:         $('f-ruling'),
  rulingShort:    $('f-ruling-short'),
  primateDerived: $('d-primate'),
  rulingDerived:  $('d-ruling'),
  patronSearch:   $('f-patron-search'),
  patronTypeahead:$('patron-typeahead'),
  patronSelected: $('patron-selected'),
  patronTitle:    $('patron-title-display'),
  patronFeast:    $('patron-feast-display'),
  patronClear:    $('patron-clear'),

  // Service text + rubrics (main form)
  confessFirst:    $('f-confess-first'),
  omitPreTrisagion:$('f-omit-pre-trisagion'),
  lesserSaints:    $('f-lesser-saints'),
  secondGospel:    $('f-second-gospel'),
  paschalComm:     $('f-paschal-comm'),
  beatitudesReaderLed: $('f-beatitudes-reader-led'),
  faithfulLitany2Long: $('f-faithful-litany-2-long'),
  catechSeasons:   document.querySelectorAll('.catech-season'),

  // Service tabs (drive both form section visibility AND preview service)
  serviceTabs:     document.querySelectorAll('.pa-tab[data-service-tab]'),
  servicePanels:   document.querySelectorAll('.pa-service-panel[data-service]'),
  previewSvcLabel: $('preview-service-label'),

  // Preview
  previewDate:    $('preview-date'),
  previewFrame:   $('preview-frame'),
  previewReload:  $('preview-reload'),
  quickLinks:     document.querySelectorAll('.pa-quick[data-quick]'),
};

let activeService = 'liturgy';

let initialState = { main: null, setup: null };
let currentPatron = { naturalKey: null, title: null };
let currentJurisdiction = '';

// ── State snapshot helpers ────────────────────────────────────────────────
function snapshotMain() {
  return {
    rubric_confess_first:                els.confessFirst.checked,
    rubric_omit_pre_trisagion_litany:    els.omitPreTrisagion.checked,
    rubric_include_lesser_saints:        els.lesserSaints.checked,
    rubric_include_second_gospel:        els.secondGospel.checked,
    rubric_paschal_communion_year_round: els.paschalComm.checked,
    rubric_beatitudes_reader_led:        els.beatitudesReaderLed.checked,
    rubric_faithful_litany_2_long:       els.faithfulLitany2Long.checked,
    rubric_omit_catechumens_seasons:     [...els.catechSeasons]
        .filter(c => c.checked).map(c => c.value).join(','),
    variant_picks_serialized:            pickSelects('variant')
        .map(s => `${s.dataset.pickKey}=${s.value}`).join(';'),
    practice_picks_serialized:           pickSelects('practice')
        .map(s => `${s.dataset.pickKey}=${s.value}`).join(';'),
    rubric_picks_serialized:             registryToggles()
        .map(c => `${c.dataset.rubricId}=${c.checked ? 1 : 0}`).join(';'),
    // Tristate rubrics are three-valued, so a 0/1 serialization would make
    // "unset" indistinguishable from "off" and the Save button would stay grey.
    tristate_picks_serialized:           tristateSelects()
        .map(s => `${s.dataset.rubricId}=${s.value}`).join(';'),
  };
}

function snapshotSetup() {
  return {
    name:                  els.name.value,
    city:                  els.city.value,
    primate_name:          els.primate.value,
    primate_short:         els.primateShort.value,
    ruling_hierarch_name:  els.ruling.value,
    ruling_hierarch_short: els.rulingShort.value,
    patron_natural_key:    currentPatron.naturalKey,
    patron_title:          currentPatron.title,
  };
}

function isDirty(which) {
  const init = initialState[which];
  if (!init) return false;
  const cur = which === 'main' ? snapshotMain() : snapshotSetup();
  return Object.keys(cur).some(k => cur[k] !== init[k]);
}

function refreshMainDirtyUI() {
  const d = isDirty('main');
  els.save.disabled = !d;
  els.dirty.textContent = d ? 'Unsaved changes' : 'No unsaved changes';
  els.dirty.classList.toggle('is-dirty', d);
}

function refreshSetupDirtyUI() {
  const d = isDirty('setup');
  els.setupSave.disabled = !d;
  els.setupDirty.textContent = d ? 'Unsaved changes' : 'No unsaved changes';
  els.setupDirty.classList.toggle('is-dirty', d);
}

// ── Derived previews + summary card ──────────────────────────────────────
function renderDerived() {
  const p = els.primate.value.trim() || '(your primate’s full title)';
  const r = els.ruling.value.trim()  || '(your ruling hierarch’s full title)';
  els.primateDerived.textContent =
    `Will render as: "…His Beatitude, the Most Blessed ${p}…"`;
  els.rulingDerived.textContent =
    `Will render as: "…${hierarchStyleFor(r)} ${r}…"`;
}

function renderSummary() {
  const name = els.name.value || '(unnamed parish)';
  const city = els.city.value;
  // The stored name often already ends with the city ("…, Tyler, TX").
  const showCity = city && !name.endsWith(`, ${city}`);
  els.summaryName.textContent = name + (showCity ? `  ·  ${city}` : '');

  const bits = [];
  if (currentJurisdiction) bits.push(currentJurisdiction.toUpperCase());
  if (els.primateShort.value) bits.push(els.primateShort.value);
  if (els.rulingShort.value) bits.push(els.rulingShort.value);
  if (currentPatron.title) bits.push(`Patron: ${currentPatron.title}`);

  els.summaryMeta.innerHTML = bits.length
    ? bits.map(b => escapeHtml(b)).join('<span class="sep">·</span>')
    : '<em>No identity details set yet — click "Edit details" to begin.</em>';

  document.title = `${name} — Settings`;
}

// ── Patron handling ──────────────────────────────────────────────────────
function setPatron(naturalKey, title, feastLabel) {
  currentPatron = { naturalKey: naturalKey || null, title: title || null };
  if (naturalKey) {
    els.patronTitle.textContent = title;
    els.patronFeast.textContent = feastLabel || '';
    els.patronSelected.hidden = false;
    els.patronSearch.value = '';
  } else {
    els.patronSelected.hidden = true;
  }
  hidePatronTypeahead();
  refreshSetupDirtyUI();
  renderSummary();
}

// ── Loading + populating ─────────────────────────────────────────────────
function loadSettings() {
  return fetch(SETTINGS_URL, { credentials: 'same-origin' }).then(async (r) => {
    if (r.status === 401) {
      els.loading.hidden = true;
      els.unauthorized.hidden = false;
      return null;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
}

/** The parish's link and its QR code. The link is always the production
 *  address (`parish_url`), even on staging: it is what gets printed. The QR
 *  images are served by this site at <path>/qr.svg and <path>/qr.gif. */
function renderParishLink(path, url) {
  if (!path) { els.linkRow.hidden = true; return; }
  els.linkUrl.textContent = url || (location.origin + path);
  const short = path.replace(/^\/p\//, '');
  els.qrImg.src = `${path}/qr.svg`;
  els.qrSvg.href = `${path}/qr.svg`;
  els.qrSvg.setAttribute('download', `gladsome-light-${short}-qr.svg`);
  els.qrGif.href = `${path}/qr.gif`;
  els.qrGif.setAttribute('download', `gladsome-light-${short}-qr.gif`);
  els.linkRow.hidden = false;
}

function copyParishLink() {
  const text = els.linkUrl.textContent;
  const done = () => {
    els.linkCopy.textContent = 'Copied';
    setTimeout(() => { els.linkCopy.textContent = 'Copy'; }, 1600);
  };
  const selectIt = () => {
    const r = document.createRange();
    r.selectNodeContents(els.linkUrl);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(r);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, selectIt);
  } else {
    selectIt();
  }
}

function populate(data) {
  renderParishLink(data.parish_link, data.parish_url);
  // Setup form
  els.name.value         = data.name                  || '';
  els.city.value         = data.city                  || '';
  els.jurisdiction.value = (data.jurisdiction || '').toUpperCase();
  els.primate.value      = data.primate_name          || '';
  els.primateShort.value = data.primate_short         || '';
  els.ruling.value       = data.ruling_hierarch_name  || '';
  els.rulingShort.value  = data.ruling_hierarch_short || '';
  currentJurisdiction    = data.jurisdiction || '';

  // Main form: rubrics
  els.confessFirst.checked     = !!data.rubric_confess_first;
  els.omitPreTrisagion.checked = !!data.rubric_omit_pre_trisagion_litany;
  els.lesserSaints.checked     = !!data.rubric_include_lesser_saints;
  els.secondGospel.checked     = !!data.rubric_include_second_gospel;
  els.paschalComm.checked      = !!data.rubric_paschal_communion_year_round;
  els.beatitudesReaderLed.checked = !!data.rubric_beatitudes_reader_led;
  els.faithfulLitany2Long.checked = !!data.rubric_faithful_litany_2_long;
  const seasons = String(data.rubric_omit_catechumens_seasons || '').split(',').filter(Boolean);
  els.catechSeasons.forEach(c => { c.checked = seasons.includes(c.value); });

  // Patron
  if (data.patron_natural_key) setPatron(data.patron_natural_key, data.patron_title, '');

  // Pick controls are rendered from the library, not hand-written, so a new
  // library file gets a control with no page edit. Both sets are applied here.
  renderPickControls(
    Object.fromEntries((data.variant_picks  || []).map(p => [p.variant_key,  p.variant_id])),
    Object.fromEntries((data.practice_picks || []).map(p => [p.practice_key, p.preset_id]))
  );
  renderRegistryRubrics(data.rubric_picks || {}, data.tristate_rubrics || {});

  initialState.main  = snapshotMain();
  initialState.setup = snapshotSetup();
  renderDerived();
  renderSummary();
  refreshMainDirtyUI();
  refreshSetupDirtyUI();
}

/** Every pick <select> currently on the page, optionally filtered by kind. */
function pickSelects(kind) {
  const sel = kind
    ? `select[data-pick-kind="${kind}"]`
    : 'select[data-pick-key]';
  return [...document.querySelectorAll(sel)];
}

/** Build one labelled <select> for a library entry. */
function buildPickField(entry, kind, currentId) {
  const field = document.createElement('div');
  field.className = 'pa-field';

  const id = `f-pick-${kind}-${entry.key}`;
  const label = document.createElement('label');
  label.className = 'pa-field-label';
  label.setAttribute('for', id);
  label.textContent = entry.label;

  const select = document.createElement('select');
  select.className = 'pa-field-input';
  select.id = id;
  select.dataset.pickKey  = entry.key;
  select.dataset.pickKind = kind;

  const blank = document.createElement('option');
  blank.value = '';
  blank.textContent = '(inherit from jurisdiction default)';
  select.appendChild(blank);

  for (const o of entry.options) {
    // A deprecated option is offered only to a parish already pinned to it, so
    // their current choice stays visible instead of showing as blank.
    if (o.deprecated && o.id !== currentId) continue;
    const opt = document.createElement('option');
    opt.value = o.id;
    opt.textContent = o.deprecated ? `${o.label} (retired)` : o.label;
    select.appendChild(opt);
  }
  if (currentId) select.value = currentId;

  field.appendChild(label);
  field.appendChild(select);
  return field;
}

/** Render all pick controls from /api/pick-library into the per-service slots. */
function renderPickControls(variantPicks, practicePicks) {
  return fetch(PICK_LIBRARY_URL, { credentials: 'same-origin' })
    .then(r => (r.ok ? r.json() : { variants: [], practice: [] }))
    .then(({ variants, practice }) => {
      const slots = {};
      document.querySelectorAll('[data-pick-slots]').forEach(el => {
        slots[el.dataset.pickSlots] = el;
        el.innerHTML = '';
      });

      const add = (entries, kind, picks) => {
        for (const entry of entries) {
          const slot = slots[entry.service];
          // A library entry for a service with no panel (e.g. matins) is not an
          // error — it just has nowhere to render yet.
          if (!slot) continue;
          slot.appendChild(buildPickField(entry, kind, picks[entry.key] || ''));
        }
      };
      add(variants, 'variant',  variantPicks  || {});
      add(practice, 'practice', practicePicks || {});

      for (const el of Object.values(slots)) {
        if (!el.children.length) {
          const empty = document.createElement('p');
          empty.className = 'pa-field-label';
          empty.textContent = 'No choices available for this service yet.';
          el.appendChild(empty);
        }
      }

      // Selects did not exist when the form was first wired, so re-bind and
      // re-baseline the dirty check against what is now on screen.
      pickSelects().forEach(sel => sel.addEventListener('change', refreshMainDirtyUI));
      initialState.main = snapshotMain();
      refreshMainDirtyUI();
    })
    .catch(() => {});
}

function picksFromForm() {
  return pickSelects('variant')
    .filter(s => s.value)
    .map(s => ({ variant_key: s.dataset.pickKey, variant_id: s.value }));
}

function practicePicksFromForm() {
  return pickSelects('practice')
    .filter(s => s.value)
    .map(s => ({ practice_key: s.dataset.pickKey, preset_id: s.value }));
}

/** Checkboxes for registry rubrics that have no typed column. */
function registryToggles() {
  return [...document.querySelectorAll('input[type="checkbox"][data-rubric-id]')];
}

/** Selects for tristate rubrics. Values are 'unset' | '1' | '0'. */
function tristateSelects() {
  return [...document.querySelectorAll('select[data-rubric-id][data-tristate]')];
}

// A rubric declares the services it applies to; the page has three panels.
const RUBRIC_PANEL = {
  liturgy: 'liturgy',
  greatVespers: 'vespers', dailyVespers: 'vespers', vespers: 'vespers',
  matins: 'matins',
};

/** Render toggles for every registry rubric with no `dbColumn`. Column-backed
 *  rubrics keep their hand-written markup and their `rubric_*` payload fields;
 *  these have no other home, and before this they could only be set by editing
 *  the database by hand. */
function renderRegistryRubrics(current, tristateCurrent) {
  return fetch(RUBRIC_REGISTRY_URL, { credentials: 'same-origin' })
    .then(r => (r.ok ? r.json() : { rubrics: {} }))
    .then(({ rubrics }) => {
      renderTristateRubrics(rubrics || {}, tristateCurrent || {});
      const slots = {};
      document.querySelectorAll('[data-rubric-slots]').forEach(el => {
        slots[el.dataset.rubricSlots] = el;
        el.innerHTML = '';
      });

      for (const [id, def] of Object.entries(rubrics || {})) {
        if (def.dbColumn) continue;              // handled by the static markup
        if (def.type !== 'boolean') continue;    // only booleans render here
        const panel = (def.appliesTo || []).map(a => RUBRIC_PANEL[a]).find(Boolean);
        const slot = slots[panel];
        if (!slot) continue;

        const label = document.createElement('label');
        label.className = 'pa-toggle';

        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = def.domId || `f-rubric-${id}`;
        input.dataset.rubricId = id;
        input.checked = String(current[id] ?? '') === '1'
                     || current[id] === 1 || current[id] === true;

        const body = document.createElement('span');
        body.className = 'pa-toggle-body';
        const head = document.createElement('span');
        head.className = 'pa-toggle-head';
        const name = document.createElement('span');
        name.className = 'pa-toggle-label';
        name.textContent = def.label || id;
        const dflt = document.createElement('span');
        dflt.className = 'pa-toggle-default';
        dflt.textContent = `default: ${def.default ? 'on' : 'off'}`;
        head.appendChild(name); head.appendChild(dflt);
        const detail = document.createElement('span');
        detail.className = 'pa-toggle-detail';
        detail.textContent = def.description || '';
        body.appendChild(head); body.appendChild(detail);

        label.appendChild(input); label.appendChild(body);
        slot.appendChild(label);
      }

      for (const el of Object.values(slots)) {
        if (!el.children.length) {
          const p = document.createElement('p');
          p.className = 'pa-field-label';
          p.textContent = 'No additional rubrics for this service.';
          el.appendChild(p);
        }
      }

      registryToggles().forEach(c => c.addEventListener('change', refreshMainDirtyUI));
      initialState.main = snapshotMain();
      refreshMainDirtyUI();
    })
    .catch(() => {});
}

/**
 * Render a three-way <select> for every rubric the registry marks `tristate`.
 *
 * A checkbox cannot express these, and rendering one anyway is the bug this
 * replaces: unchecking "Second communion verse" stored an explicit `0`, which
 * suppresses the polyeleos saint's own Communion Verse on nine Sundays of 2026
 * rather than merely declining an extra — and there was no way to ask for the
 * default back. The options and all three pieces of copy come from the registry
 * (`tristateOptions`), so the wording lives next to the behaviour it describes.
 */
function renderTristateRubrics(rubrics, current) {
  for (const host of document.querySelectorAll('[data-tristate-rubric]')) {
    const id  = host.dataset.tristateRubric;
    const def = rubrics[id];
    host.innerHTML = '';
    // No registry entry, or it is no longer tristate: say so rather than
    // rendering an empty control that silently sends nothing.
    if (!def || def.tristate !== true || !Array.isArray(def.tristateOptions)) {
      const p = document.createElement('p');
      p.className = 'pa-field-label';
      p.textContent = 'This rubric is no longer configurable here.';
      host.appendChild(p);
      continue;
    }

    const head = document.createElement('span');
    head.className = 'pa-toggle-head';
    const name = document.createElement('span');
    name.className = 'pa-toggle-label';
    name.textContent = def.label || id;
    const dflt = document.createElement('span');
    dflt.className = 'pa-toggle-default';
    dflt.textContent = 'default: OCA';
    head.appendChild(name); head.appendChild(dflt);

    const detail = document.createElement('span');
    detail.className = 'pa-toggle-detail';
    detail.textContent = def.description || '';

    const select = document.createElement('select');
    select.className = 'pa-field-input';
    select.id = def.domId || `f-rubric-${id}`;
    select.dataset.rubricId = id;
    select.dataset.tristate = '1';
    for (const o of def.tristateOptions) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      select.appendChild(opt);
    }
    // An unrecognised stored value falls back to the default state rather than
    // to the first option, so a value we cannot represent never reads as a
    // deliberate suppression.
    const stored = String(current[id] ?? 'unset');
    select.value = def.tristateOptions.some(o => o.value === stored) ? stored : 'unset';

    const effect = document.createElement('p');
    effect.className = 'pa-tristate-effect';
    const showEffect = () => {
      const chosen = def.tristateOptions.find(o => o.value === select.value);
      effect.textContent = chosen?.detail || '';
    };
    showEffect();
    select.addEventListener('change', () => { showEffect(); refreshMainDirtyUI(); });

    host.appendChild(head);
    host.appendChild(detail);
    host.appendChild(select);
    host.appendChild(effect);
  }
}

function rubricPicksFromForm() {
  return [
    ...registryToggles().map(c => ({ rubric_id: c.dataset.rubricId, value: c.checked ? 1 : 0 })),
    // Sent as the raw three-way string; the server maps 'unset' to a DELETE.
    ...tristateSelects().map(s => ({ rubric_id: s.dataset.rubricId, value: s.value })),
  ];
}

// ── Save ─────────────────────────────────────────────────────────────────
function postSettings(payload) {
  return fetch(SETTINGS_URL, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then(async (r) => {
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(json.error || `HTTP ${r.status}`);
    return json;
  });
}

async function submitMain(e) {
  e.preventDefault();
  if (!isDirty('main')) return;
  els.save.disabled = true;
  els.save.textContent = 'Saving…';
  try {
    const s = snapshotMain();
    const payload = { ...s };
    delete payload.variant_picks_serialized;
    delete payload.practice_picks_serialized;
    delete payload.rubric_picks_serialized;
    delete payload.tristate_picks_serialized;
    payload.variant_picks  = picksFromForm();
    payload.practice_picks = practicePicksFromForm();
    payload.rubric_picks   = rubricPicksFromForm();
    for (const k of [
      'rubric_confess_first','rubric_omit_pre_trisagion_litany',
      'rubric_include_lesser_saints','rubric_include_second_gospel',
      'rubric_paschal_communion_year_round',
      'rubric_beatitudes_reader_led',
      'rubric_faithful_litany_2_long',
    ]) payload[k] = payload[k] ? 1 : 0;
    await postSettings(payload);
    initialState.main = snapshotMain();
    refreshMainDirtyUI();
    refreshPreview(true);
    showToast('success', 'Saved. Preview updated.');
  } catch (err) {
    showToast('error', `Couldn't save: ${escapeHtml(err.message)}. Try again.`);
    els.save.disabled = false;
  } finally {
    els.save.textContent = 'Save changes';
  }
}

async function submitSetup(e) {
  e.preventDefault();
  if (!isDirty('setup')) { closeSetupView(); return; }
  els.setupSave.disabled = true;
  els.setupSave.textContent = 'Saving…';
  try {
    const payload = snapshotSetup();
    await postSettings(payload);
    initialState.setup = snapshotSetup();
    refreshSetupDirtyUI();
    renderSummary();
    refreshPreview(true);
    closeSetupView();
    showToast('success', 'Setup saved. Preview updated.');
  } catch (err) {
    showToast('error', `Couldn't save: ${escapeHtml(err.message)}. Try again.`);
    els.setupSave.disabled = false;
  } finally {
    els.setupSave.textContent = 'Save & close';
  }
}

// ── Toast ────────────────────────────────────────────────────────────────
function showToast(kind, html, persistMs = 4000) {
  const t = document.createElement('div');
  t.className = `toast toast--${kind}`;
  t.innerHTML = html;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('is-visible'));
  setTimeout(() => {
    t.classList.remove('is-visible');
    setTimeout(() => t.remove(), 250);
  }, persistMs);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}

// ── Setup view (screenfill) ──────────────────────────────────────────────
function openSetupView() {
  els.setupView.classList.add('visible');
  // Focus first empty input for new-parish onboarding flow.
  setTimeout(() => {
    const focusEl = !els.name.value ? els.name : els.primate;
    focusEl.focus();
  }, 200);
}

function closeSetupView() {
  if (isDirty('setup')) {
    if (!confirm('You have unsaved setup changes. Discard and close?')) return;
    // Revert in-DOM values to the last-saved snapshot.
    const s = initialState.setup;
    if (s) {
      els.name.value         = s.name || '';
      els.city.value         = s.city || '';
      els.primate.value      = s.primate_name || '';
      els.primateShort.value = s.primate_short || '';
      els.ruling.value       = s.ruling_hierarch_name || '';
      els.rulingShort.value  = s.ruling_hierarch_short || '';
      setPatron(s.patron_natural_key || null, s.patron_title || null, '');
      renderDerived();
      renderSummary();
      refreshSetupDirtyUI();
    }
  }
  els.setupView.classList.remove('visible');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && els.setupView.classList.contains('visible')) {
    closeSetupView();
  }
});

// ── Patron typeahead ─────────────────────────────────────────────────────
let typeaheadTimer = null;
let activeRowIdx = -1;
let lastResults = [];

function hidePatronTypeahead() {
  els.patronTypeahead.hidden = true;
  els.patronTypeahead.innerHTML = '';
  activeRowIdx = -1; lastResults = [];
}
function renderTypeahead(results) {
  if (!results.length) {
    els.patronTypeahead.innerHTML = '<div class="pa-typeahead-empty">No matches.</div>';
    els.patronTypeahead.hidden = false; return;
  }
  els.patronTypeahead.innerHTML = results.map((r, i) =>
    `<div class="pa-typeahead-row" data-idx="${i}">
       <span>${escapeHtml(r.title)}</span>
       <span class="pa-feast">${escapeHtml(r.feastLabel)}</span>
     </div>`).join('');
  els.patronTypeahead.hidden = false;
  els.patronTypeahead.querySelectorAll('.pa-typeahead-row').forEach(row => {
    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const r = results[parseInt(row.dataset.idx, 10)];
      setPatron(r.naturalKey, r.title, r.feastLabel);
    });
  });
}
function runPatronSearch(q) {
  clearTimeout(typeaheadTimer);
  if (q.length < 2) { hidePatronTypeahead(); return; }
  typeaheadTimer = setTimeout(() => {
    fetch(PATRON_URL(q), { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : { results: [] })
      .then(({ results }) => { lastResults = results; renderTypeahead(results); });
  }, 200);
}
function updateActiveRow() {
  els.patronTypeahead.querySelectorAll('.pa-typeahead-row').forEach((row, i) => {
    row.classList.toggle('is-active', i === activeRowIdx);
  });
}

// ── Service tabs (also locks preview to active service) ──────────────────
function setActiveService(svc) {
  activeService = svc;
  els.serviceTabs.forEach(t => t.classList.toggle('is-active', t.dataset.serviceTab === svc));
  els.servicePanels.forEach(p => { p.hidden = p.dataset.service !== svc; });
  els.previewSvcLabel.textContent = svc.toUpperCase();
  refreshPreview(false);
}

// ── Preview ──────────────────────────────────────────────────────────────
// Tab values are the conceptual service category. The home app keys its
// service rows by specific variant (e.g. 'dailyVespers'); map here so the
// deep-link auto-opens the right row.
const TAB_TO_SVC_KEY = {
  liturgy: 'liturgy',
  vespers: 'dailyVespers',
  matins:  'matins',
};

function previewUrl(bustToken) {
  const d = els.previewDate.value || nextSundayISO();
  const bust = bustToken ? `&_=${bustToken}` : '';
  const svcKey = TAB_TO_SVC_KEY[activeService] || activeService;
  return `/?date=${d}&svc=${svcKey}&translation=${slug}${bust}`;
}
function refreshPreview(forceBust) {
  els.previewFrame.src = previewUrl(forceBust ? Date.now() : 0);
}
function nextSundayISO() {
  const d = new Date();
  const day = d.getDay();
  const ahead = day === 0 ? 7 : (7 - day);
  d.setDate(d.getDate() + ahead);
  return d.toISOString().slice(0, 10);
}
function pickQuickDate(kind) {
  if (kind === 'today') return new Date().toISOString().slice(0, 10);
  if (kind === 'next-sunday') return nextSundayISO();
  const PASCHA_2026         = '2026-04-12';
  const CHEESEFARE_SAT_2026 = '2026-02-21';
  if (kind === 'pascha') return PASCHA_2026;
  if (kind === 'cheesefare-sat') return CHEESEFARE_SAT_2026;
  return nextSundayISO();
}

// ── Wire events ──────────────────────────────────────────────────────────
['input', 'change'].forEach(evt => {
  els.form.addEventListener(evt, refreshMainDirtyUI);
  els.setupForm.addEventListener(evt, () => {
    renderDerived();
    renderSummary();
    refreshSetupDirtyUI();
  });
});

els.form.addEventListener('submit', submitMain);
els.setupForm.addEventListener('submit', submitSetup);
els.editDetails.addEventListener('click', openSetupView);
els.linkCopy.addEventListener('click', copyParishLink);
els.setupBack.addEventListener('click', closeSetupView);

els.patronSearch.addEventListener('input', (e) => runPatronSearch(e.target.value.trim()));
els.patronSearch.addEventListener('blur', () => setTimeout(hidePatronTypeahead, 150));
els.patronSearch.addEventListener('keydown', (e) => {
  if (els.patronTypeahead.hidden) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault(); activeRowIdx = Math.min(activeRowIdx + 1, lastResults.length - 1); updateActiveRow();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault(); activeRowIdx = Math.max(activeRowIdx - 1, 0); updateActiveRow();
  } else if (e.key === 'Enter' && activeRowIdx >= 0) {
    e.preventDefault();
    const r = lastResults[activeRowIdx];
    if (r) setPatron(r.naturalKey, r.title, r.feastLabel);
  } else if (e.key === 'Escape') {
    hidePatronTypeahead();
  }
});
els.patronClear.addEventListener('click', () => setPatron(null, null, null));

els.serviceTabs.forEach(t => t.addEventListener('click', () => setActiveService(t.dataset.serviceTab)));
els.previewDate.addEventListener('change', () => refreshPreview(false));
els.previewReload.addEventListener('click', () => refreshPreview(true));
els.quickLinks.forEach(btn => btn.addEventListener('click', () => {
  els.previewDate.value = pickQuickDate(btn.dataset.quick);
  refreshPreview(false);
}));

window.addEventListener('beforeunload', (e) => {
  if (isDirty('main') || isDirty('setup')) { e.preventDefault(); e.returnValue = ''; }
});

// Boot: fetch the rubric registry first so we can validate the static DOM
// matches it (warns in console if a registry rubric has no checkbox, which
// means a developer added a registry entry without adding the HTML).
// Commit-2 will swap this for fully dynamic registry-driven rendering.
fetch(REGISTRY_URL, { credentials: 'same-origin' })
  .then(r => r.ok ? r.json() : null)
  .then(reg => {
    if (!reg) return;
    rubricRegistry = reg;
    for (const [id, def] of Object.entries(reg.rubrics)) {
      if (!def.appliesTo || def.appliesTo.length === 0) continue;
      const domId = def.domId || deriveDomId(def.dbColumn);
      if (!document.getElementById(domId)) {
        console.warn(`[parish-admin] registry rubric "${id}" has no DOM element #${domId}`);
      }
    }
  })
  .catch(() => {});

loadSettings().then(data => {
  if (!data) return;
  els.loading.hidden = true;
  els.grid.hidden = false;
  populate(data);
  els.previewDate.value = nextSundayISO();
  refreshPreview(false);

  // First-time setup heuristic: empty parish name → auto-open setup view.
  if (!data.name) openSetupView();
}).catch(err => {
  els.loading.textContent = `Failed to load settings: ${err.message}`;
});
