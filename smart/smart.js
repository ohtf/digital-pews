// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import '../chart/npews-chart.js';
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
  // Never let a bare visit restore an earlier patient from the SDK's session.
  const params = new URLSearchParams(window.location.search);
  if (!params.size) return;
  if (params.has('error') || !params.get('state') || !params.get('code') ||
      params.getAll('code').length !== 1 || params.getAll('state').length !== 1) {
    showStatus('SMART authorisation did not complete. Relaunch from the EPR.', 'error');
    return;
  }
  try {
    showStatus('Initialising SMART session…', 'loading');
    const client = await window.FHIR.oauth2.ready();
    if (!client.state.tokenResponse?.access_token) throw new LaunchError('No SMART access token. Relaunch from the EPR.');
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
