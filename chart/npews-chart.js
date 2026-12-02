// SPDX-FileCopyrightText: 2026 The Royal College of Paediatrics and Child Health
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   <npews-chart> - framework-neutral Web Component - npews-chart.js
   ES module. No build step.

   A drop-in Custom Element that renders the NPEWS observation chart from a plain
   JSON object. It is the framework-neutral packaging of the chart: the same
   element works in plain HTML, React, Angular, Vue, or inside a SMART-on-FHIR
   app, and consumers never touch the internal engine.

     <script type="module" src="npews-chart.js"></script>
     <npews-chart id="c"></npews-chart>
     <script type="module">
       document.getElementById('c').data = { patient, observations };
     </script>

   Data is passed as a JS *property* (not an attribute) because it is a rich
   object - `.data = { patient, observations }`, or the `.patient` / `.observations`
   convenience setters. Presentation is configured separately through `.options`.
   Observations carry raw vitals only; the engine computes the PEWS score, escalation
   level and applicable age band from the patient's DOB.

   Phase 1 (this file): light DOM, one chart per page (the engine uses fixed DOM
   ids). For a SMART-on-FHIR deployment the app runs in its own EHR iframe, so the
   iframe already provides style/DOM isolation and light DOM is sufficient.
   Phase 2 (see spec/roadmap.md): Shadow DOM isolation + multiple instances per
   page + an NPM/UMD bundle with Subresource Integrity + TypeScript prop types.
   ============================================================ */

import { mountChartShell } from './chart-shell.js';
import { render } from './chart.js';
import { applyLayoutLock, chartConnected, chartDisconnected, ensureStyles, normaliseOptions } from './element-support.js';

/**
 * @typedef {Object} NpewsChartOptions
 * @property {boolean} [showDemographics] - Show the patient identification header. Default `true`.
 * @property {boolean} [showValues] - Show numeric value labels on plotted observations. Default `true`.
 * @property {'landscape'|'portrait'|'mobile'|'auto'} [initialLayout] - Lock the chart layout or auto-detect from viewport width. Default `'auto'`.
 * @property {number} [initialTimeWindow] - Initial visible time window in hours (e.g. `24`, `4`, `1`). Default `24`.
 */

// Stylesheet provisioning, option normalisation and the one-chart guard are
// shared with <ed-pews-chart> through element-support.js.

class NpewsChartElement extends HTMLElement {
  #data = null;
  #options = { showDemographics: true, showValues: true };

  /** @param {{patient: object, observations: object[]}|null} value */
  set data(value) {
    this.#data = value;
    if (this.isConnected) this.#renderNow();
  }
  get data() {
    return this.#data;
  }

  /** Convenience setter: `el.patient = {...}` (merges with any observations). */
  set patient(patient) {
    this.#data = { ...(this.#data || {}), patient };
    if (this.isConnected) this.#renderNow();
  }
  get patient() {
    return this.#data ? this.#data.patient ?? null : null;
  }

  /** Convenience setter: `el.observations = [...]` (merges with any patient). */
  set observations(observations) {
    this.#data = { ...(this.#data || {}), observations };
    if (this.isConnected) this.#renderNow();
  }
  get observations() {
    return this.#data ? this.#data.observations ?? null : null;
  }

  /**
   * Presentation options - visual controls separate from clinical data.
   *
   * @param {NpewsChartOptions|null} value
   */
  set options(value) {
    this.#options = normaliseOptions(value);
    // Apply layout immediately so canvas heights are correct on first render.
    applyLayoutLock(this.#options);
    if (this.isConnected) this.#renderNow();
  }
  get options() {
    return { ...this.#options };
  }

  connectedCallback() {
    chartConnected('npews-chart');
    this.#renderNow();
  }

  disconnectedCallback() {
    chartDisconnected();
  }

  #renderNow() {
    const data = this.#data;
    const options = this.#options;
    if (!data || !data.patient || !Array.isArray(data.observations)) {
      // Not enough to draw yet - wait for `.data` to be set.
      return;
    }
    // Wait for the stylesheet (and fonts) before drawing so the canvas reads the
    // clinically-mandated band/escalation colours rather than fallback defaults.
    ensureStyles().then(() => {
      // Bail if we were disconnected or re-fed different data while waiting.
      if (!this.isConnected || this.#data !== data || this.#options !== options) return;
      // Fresh shell each time so re-setting data re-mounts cleanly into empty DOM.
      mountChartShell(this);
      const patientHeader = this.querySelector('.patient-header');
      if (patientHeader) patientHeader.hidden = !options.showDemographics;
      render({ patient: data.patient, observations: data.observations, options: this.#options });
    });
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('npews-chart')) {
  customElements.define('npews-chart', NpewsChartElement);
}

export { NpewsChartElement };
