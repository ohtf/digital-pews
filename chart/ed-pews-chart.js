// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   <ed-pews-chart> - Emergency Department NPEWS chart - ed-pews-chart.js
   ES module. No build step. PROVISIONAL DEVELOPMENT COMPONENT.

     <script type="module" src="ed-pews-chart.js"></script>
     <ed-pews-chart id="c"></ed-pews-chart>
     <script type="module">
       document.getElementById('c').data = { patient, observations };
     </script>

   A separate element from <npews-chart>: the element itself fixes the
   clinical profile, so a host chooses the ED chart deliberately rather than
   through an option. Every observation must carry `phase: 'initial' |
   'ongoing'`. The provisional ED rules (spec/ed-pews-scoring-spec.json) await
   NHS England confirmation and are not approved for clinical use.

   Like <npews-chart>, this is a light-DOM, one-chart-per-document component:
   the two elements share one engine, so do not place both in one document.

   If the data cannot be scored (missing phase, out-of-order observations,
   malformed or out-of-range values), the element shows an error in place of
   the chart rather than a partial chart or a misleading score.
   Replacing data clears the previous chart immediately; null explicitly
   clears it without an error. Pending renders cannot restore cleared data.
   ============================================================ */

import { mountChartShell } from './chart-shell.js';
import { render } from './chart.js';
import {
  applyLayoutLock,
  chartConnected,
  chartDisconnected,
  ensureStyles,
  linkLoaded,
  normaliseOptions,
} from './element-support.js';
import { ED_PROFILE } from './ed-pews-profile.js';
import { ED_POLICY } from './ed-pews-scoring-config.js';

let _edStylesReady = null;

function ensureEdStyles() {
  if (_edStylesReady) return _edStylesReady;
  let link = document.querySelector('link[data-ed-pews-chart-styles]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./ed-pews.css', import.meta.url).href;
    link.setAttribute('data-ed-pews-chart-styles', '');
    document.head.appendChild(link);
  }
  _edStylesReady = Promise.all([ensureStyles(), linkLoaded(link)]);
  return _edStylesReady;
}

function identityStrip() {
  const strip = document.createElement('div');
  strip.className = 'ed-identity';
  strip.setAttribute('role', 'note');
  strip.innerHTML = `
    <span class="ed-identity__name">Emergency Department NPEWS</span>
    <span class="ed-identity__phase" aria-live="polite"></span>
    <span class="ed-identity__rules">Provisional rules ${ED_POLICY.revision} · development only, not for clinical use</span>
  `;
  return strip;
}

class EdPewsChartElement extends HTMLElement {
  #data = null;
  #options = normaliseOptions(null);
  #renderRevision = 0;

  /** @param {{patient: object, observations: object[]}|null} value */
  set data(value) {
    this.#data = value;
    // Clear even while detached: no previous patient's display may survive a
    // data replacement or remain visible while new styles/scoring are pending.
    this.replaceChildren();
    if (this.isConnected) this.#renderNow();
  }
  get data() {
    return this.#data;
  }

  /** Presentation options, as for <npews-chart>. */
  set options(value) {
    this.#options = normaliseOptions(value);
    applyLayoutLock(this.#options);
    if (this.isConnected) this.#renderNow();
  }
  get options() {
    return { ...this.#options };
  }

  connectedCallback() {
    chartConnected('ed-pews-chart');
    this.#renderNow();
  }

  disconnectedCallback() {
    this.#renderRevision += 1;
    chartDisconnected();
  }

  #renderNow() {
    const revision = ++this.#renderRevision;
    const data = this.#data;
    const options = this.#options;
    if (data === null) {
      this.replaceChildren();
      return;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)
      || !data.patient || typeof data.patient !== 'object' || Array.isArray(data.patient)
      || !Array.isArray(data.observations)) {
      this.#renderError(new TypeError('data must contain a patient object and an observations array, or be null to clear the chart'));
      return;
    }
    ensureEdStyles().then(() => {
      // Identity checks alone miss clear/reuse of the same data object, or a
      // disconnect/reconnect while the stylesheet promise is still pending.
      if (!this.isConnected || this.#renderRevision !== revision || this.#data !== data || this.#options !== options) return;
      mountChartShell(this);
      this.querySelector('.chart-status')?.prepend(identityStrip());
      const patientHeader = this.querySelector('.patient-header');
      if (patientHeader) patientHeader.hidden = !options.showDemographics;
      try {
        render({ patient: data.patient, observations: data.observations, options, profile: ED_PROFILE });
      } catch (error) {
        this.#renderError(error);
      }
    });
  }

  #renderError(error) {
    const panel = document.createElement('div');
    panel.className = 'ed-chart-error';
    panel.setAttribute('role', 'alert');
    const title = document.createElement('strong');
    title.textContent = 'Emergency Department NPEWS cannot display this data.';
    const message = document.createElement('span');
    message.textContent = error && error.message ? error.message : String(error);
    const consequence = document.createElement('span');
    consequence.textContent = 'No PEWS score or escalation level is shown. Correct the observation data and try again.';
    panel.append(title, message, consequence);
    this.replaceChildren(panel);
    this.dispatchEvent(new CustomEvent('ed-pews-chart-error', { detail: { message: message.textContent }, bubbles: true }));
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('ed-pews-chart')) {
  customElements.define('ed-pews-chart', EdPewsChartElement);
}

export { EdPewsChartElement };
