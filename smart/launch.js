// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { registration } from './registration.js';

const url = new URL(window.location.href);
const status = document.getElementById('launch-status');
const settings = registration(url);
if (settings) {
  status.textContent = 'Redirecting to the EPR for authorisation…';
  try {
    await window.FHIR.oauth2.authorize(settings);
  } catch {
    status.textContent = 'SMART authorisation unavailable. Check the app registration and S256 PKCE support.';
  }
} else if (url.search) {
  status.textContent = 'Launch unavailable. Check the registered FHIR service and launch context.';
}
