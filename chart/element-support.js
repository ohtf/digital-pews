// SPDX-FileCopyrightText: 2026 The Royal College of Paediatrics and Child Health
// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   Shared support for the chart custom elements - element-support.js
   ES module. No build step.

   Used by <npews-chart> (npews-chart.js) and <ed-pews-chart>
   (ed-pews-chart.js): stylesheet provisioning, presentation-option
   normalisation and the one-chart-per-document guard. Moved unchanged from
   npews-chart.js so the two elements cannot drift apart. Nothing here is
   clinical: profiles, scoring and escalation stay with each element.
   ============================================================ */

// The chart's stylesheet lives next to this module. Inject it once (resolved
// relative to this file) so each element is a genuine drop-in: a consumer only
// has to load the element module, not remember to link styles.css.
//
// CRITICAL: the chart's band and escalation colours are clinically mandated and
// are read from CSS custom properties at *canvas render time*. If we drew before
// the stylesheet had loaded, getComputedStyle would return empty and the engine
// would fall back to non-spec default colours. So ensureStyles() returns a promise
// that resolves only once the stylesheet has loaded (and fonts have settled), and
// the elements wait on it before rendering. Idempotent - runs once per document.
let _stylesReady = null;

export function linkLoaded(link) {
  // Already parsed/applied (e.g. a same-origin <link> in <head>)?
  if (link.sheet) return Promise.resolve();
  return new Promise((resolve) => {
    // Resolve on error too, so a blocked/missing sheet never hangs the chart.
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
}

function fontsSettled() {
  if (!(document.fonts && document.fonts.ready)) return Promise.resolve();
  // Wait for fonts so canvas text metrics are correct, but never block forever.
  return Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
}

export function ensureStyles() {
  if (_stylesReady) return _stylesReady;
  if (typeof document === 'undefined') {
    _stylesReady = Promise.resolve();
    return _stylesReady;
  }

  // Stylesheet (critical - see note above).
  let styleLink = document.querySelector('link[data-npews-chart-styles]');
  if (!styleLink) {
    styleLink = document.createElement('link');
    styleLink.rel = 'stylesheet';
    styleLink.href = new URL('./styles.css', import.meta.url).href;
    styleLink.setAttribute('data-npews-chart-styles', '');
    document.head.appendChild(styleLink);
  }

  // Lato approximates Frutiger (the NHS typeface). Non-critical for colour; if the
  // request is blocked the chart uses the open Noto Sans / Liberation Sans fallbacks.
  let fontLink = document.querySelector('link[data-npews-chart-fonts]');
  if (!fontLink) {
    fontLink = document.createElement('link');
    fontLink.rel = 'stylesheet';
    fontLink.href = 'https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap';
    fontLink.setAttribute('data-npews-chart-fonts', '');
    document.head.appendChild(fontLink);
  }

  _stylesReady = Promise.all([
    linkLoaded(styleLink),
    linkLoaded(fontLink).catch(() => {}),
  ]).then(fontsSettled);
  return _stylesReady;
}

/**
 * Normalise presentation options: documented defaults, invalid values dropped.
 * @param {object|null} value
 * @returns {{showDemographics:boolean, showValues:boolean, initialLayout:string, initialTimeWindow:number|undefined}}
 */
export function normaliseOptions(value) {
  const o = value && typeof value === 'object' ? value : {};
  return {
    showDemographics:  o.showDemographics !== false,
    showValues:        o.showValues !== false,
    initialLayout:     o.initialLayout || 'auto',
    initialTimeWindow: Number.isFinite(o.initialTimeWindow) && o.initialTimeWindow > 0
      ? o.initialTimeWindow
      : undefined,
  };
}

/** Apply (or release) a host's layout lock so canvas heights are right on first render. */
export function applyLayoutLock(options) {
  if (options.initialLayout && options.initialLayout !== 'auto') {
    document.body.dataset.layout = options.initialLayout;
    document.body.dataset.lockLayout = '';
  } else {
    delete document.body.dataset.lockLayout;
  }
}

// Both elements drive the same engine, which uses fixed DOM ids and module
// state, so the guard counts every chart element in the document together.
let _liveCharts = 0;

export function chartConnected(tagName) {
  _liveCharts += 1;
  if (_liveCharts > 1) {
    console.warn(
      `<${tagName}>: more than one instance is on the page. The chart engine ` +
        'currently uses fixed DOM ids, so only one chart per document is supported ' +
        'until Shadow DOM isolation lands (Phase 2). Embed additional charts in ' +
        'separate iframes for now.'
    );
  }
}

export function chartDisconnected() {
  _liveCharts = Math.max(0, _liveCharts - 1);
}
