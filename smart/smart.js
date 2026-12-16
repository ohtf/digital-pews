// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import './chart/npews-chart.js';
import { LaunchError, loadAdmission } from './admission.js';

const chart = document.getElementById('chart');
const status = document.getElementById('chart-status');

function showStatus(message, kind) {
  chart.data = null;
  status.textContent = message;
  status.className = `chart-status chart-status--${kind}`;
}

chart.addEventListener('npews-chart-error', () => {
  showStatus('Chart unavailable. Check the source record and chart installation.', 'error');
});

async function start() {
  try {
    const client = await window.FHIR.oauth2.ready();
    showStatus('Loading inpatient observations…', 'loading');
    const data = await loadAdmission(client);
    if (!data) {
      showStatus('No supported final observations for this admission. Check the source record.', 'empty');
      return;
    }
    status.className = 'chart-status chart-status--hidden';
    chart.data = data;
  } catch (error) {
    const message = error instanceof LaunchError ? error.message :
      'Cannot verify this admission and its observations. Check the source record and relaunch from the EPR.';
    showStatus(message, 'error');
  }
}

start();
