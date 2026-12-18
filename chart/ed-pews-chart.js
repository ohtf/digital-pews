// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { chartElement } from './chart-element.js';
import { ED_PROFILE } from './ed-pews-profile.js';
import { ED_POLICY } from './ed-pews-scoring-config.js';

// Provisional development preview. Every observation explicitly carries its phase.
export class EdPewsChartElement extends chartElement({
  profile: ED_PROFILE,
  styles: ['./styles.css', './ed-pews.css'],
  errorClass: 'ed-chart-error',
  errorTitle: 'Emergency Department NPEWS cannot display this data.',
  errorEvent: 'ed-pews-chart-error',
  prepare(content) {
    const strip = document.createElement('div');
    strip.className = 'ed-identity';
    strip.setAttribute('role', 'note');
    strip.innerHTML = `
      <span class="ed-identity__name">Emergency Department NPEWS</span>
      <span class="ed-identity__phase" aria-live="polite"></span>
      <span class="ed-identity__rules">Provisional rules ${ED_POLICY.revision} · development only, not for clinical use</span>
    `;
    content.querySelector('.chart-status').prepend(strip);
  },
}) {}

if (typeof customElements !== 'undefined' && !customElements.get('ed-pews-chart')) {
  customElements.define('ed-pews-chart', EdPewsChartElement);
}
