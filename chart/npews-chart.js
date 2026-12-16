// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { chartElement } from './chart-element.js';

/** Inpatient NPEWS. Switch patients atomically via .data, or clear before staging. */
export class NpewsChartElement extends chartElement({
  styles: ['./styles.css'],
  errorClass: 'npews-chart-error',
  errorTitle: 'NPEWS chart cannot display this data.',
  errorEvent: 'npews-chart-error',
}) {
  get patient() { return this.data?.patient ?? null; }
  set patient(patient) { this.replaceData({ ...this.data, patient }, true); }

  get observations() { return this.data?.observations ?? null; }
  set observations(observations) { this.replaceData({ ...this.data, observations }, true); }
}

if (typeof customElements !== 'undefined' && !customElements.get('npews-chart')) {
  customElements.define('npews-chart', NpewsChartElement);
}
