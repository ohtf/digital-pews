// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { mountChartShell } from './chart-shell.js';
import { render } from './chart.js';
import { ensureStyles, normaliseOptions } from './element-support.js';

// Both profiles use the same replacement and cancellation rules. Only the
// element module chooses a profile; neither host data nor options can change it.
export function chartElement({ profile, styles, prepare, errorClass, errorTitle, errorEvent }) {
  return class ChartElement extends HTMLElement {
    #root = this.attachShadow({ mode: 'open' });
    #content = document.createElement('div');
    #ready;
    #revision = 0;
    #dispose;
    #options = normaliseOptions(null);
    #view = { hours: 24 };
    #data = null;
    #staging = false;
    #upgrading = true;

    constructor() {
      super();
      this.#root.append(this.#content);
      // A host may assign properties before the module finishes loading. Own
      // properties would mask our setters forever. An atomic .data takes priority.
      const keys = profile ? ['options', 'data'] : ['options', 'patient', 'observations', 'data'];
      const pending = keys.filter(key => Object.hasOwn(this, key)).map(key => [key, this[key]]);
      for (const [key] of pending) delete this[key];
      for (const [key, value] of pending) this[key] = value;
      this.#upgrading = false;
    }

    get data() { return this.#data; }
    set data(value) { this.replaceData(value, false); }

    replaceData(value, staging) {
      this.#data = value;
      this.#staging = staging;
      this.#update();
    }

    get options() { return { ...this.#options }; }
    set options(value) {
      const options = normaliseOptions(value);
      if (options.initialTimeWindow !== this.#options.initialTimeWindow) {
        this.#view.hours = options.initialTimeWindow ?? 24;
      }
      this.#options = options;
      this.#update();
    }

    connectedCallback() { this.#update(); }
    disconnectedCallback() { this.#clear(); }

    #clear() {
      this.#revision++;
      this.#dispose?.();
      this.#dispose = undefined;
      this.#content.replaceChildren();
    }

    async #update() {
      if (this.#upgrading) return;
      // Clear synchronously, including while detached. Reusing the same object
      // must not let an earlier render win after clear or reconnect (B-10).
      this.#clear();
      const revision = this.#revision;
      const data = this.#data;
      if (!this.isConnected || data === null) return;
      const { patient, observations } = data ?? {};
      const validPatient = patient != null && typeof patient === 'object' && !Array.isArray(patient);
      const validObservations = Array.isArray(observations);
      if (!validPatient || !validObservations || typeof data !== 'object' || Array.isArray(data)) {
        if (this.#staging && (validPatient || patient == null) && (validObservations || observations == null)) return;
        this.#error(new TypeError('data must contain a patient object and an observations array, or be null to clear the chart'));
        return;
      }

      try {
        this.#ready ??= ensureStyles(this.#root, styles).catch(error => {
          this.#ready = undefined;
          throw error;
        });
        await this.#ready;
        if (revision !== this.#revision || !this.isConnected) return;
        mountChartShell(this.#content);
        prepare?.(this.#content);
        this.#content.querySelector('.patient-header').hidden = !this.#options.showDemographics;
        this.#dispose = render({
          root: this.#root, patient, observations, profile,
          options: this.#options, view: this.#view,
        });
      } catch (error) {
        if (revision === this.#revision && this.isConnected) this.#error(error);
      }
    }

    #error(error) {
      const panel = document.createElement('div');
      panel.className = errorClass;
      panel.setAttribute('role', 'alert');
      const title = document.createElement('strong');
      title.textContent = errorTitle;
      const message = document.createElement('p');
      message.textContent = error?.message || String(error);
      const consequence = document.createElement('p');
      consequence.textContent = 'No PEWS score or escalation level is shown. Correct the problem and try again.';
      panel.append(title, message, consequence);
      this.#content.replaceChildren(panel);
      this.dispatchEvent(new CustomEvent(errorEvent, { detail: { message: message.textContent }, bubbles: true }));
    }
  };
}
