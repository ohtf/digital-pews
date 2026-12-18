#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { readFileSync, writeFileSync } from 'node:fs';
import { SCENARIOS } from '../demo/scenarios.js';
import { fromChartModelToFhirBundle, fromFhirBundleToChartModel, isFhirId } from '../chart/fhir-adapter.js';

// Synthetic winter dates in these UK scenarios are GMT. Keep the seed explicit
// and deterministic regardless of the machine generating it.
function gmt(timestamp) {
  if (!/^\d{4}-(?:0[12]-\d\d|03-[01]\d)T\d\d:\d\d:\d\d$/.test(timestamp)) {
    throw new Error('Review the UTC offset for this new scenario before seeding');
  }
  return `${timestamp}Z`;
}

const output = new URL('../smart/fhir-sandbox/seed/generated-pews.json', import.meta.url);
const entry = [];
const urls = new Set();
for (const { id, patient, observations } of SCENARIOS) {
  // R38: seeding this case without its trigger inputs would change the meaning.
  if (id === 'non-score-escalation') continue;
  const unmapped = ['clinicalIntuition', 'carerQuestion', 'escalationTriggers', 'newSepsisSuspicion', 'abnormalPupillaryResponse'];
  if (observations.some(row => unmapped.some(field => row[field] != null))) {
    throw new Error(`Review unmapped trigger inputs before seeding ${id}`);
  }
  const bundle = fromChartModelToFhirBundle(
    { ...patient, admittedAt: gmt(patient.admittedAt) },
    observations.map(row => ({ ...row, timestamp: gmt(row.timestamp) })),
    { patientId: `patient-${id}`, encounterId: `encounter-${id}` },
  );
  fromFhirBundleToChartModel(bundle); // Check each admission before combining patients.
  for (const { resource } of bundle.entry) {
    // The simulator header reads structured names only. This convention belongs
    // to the invented two-part names in the catalogue, never to real names.
    if (resource.resourceType === 'Patient') {
      const [given, family] = patient.name.split(' ');
      resource.name = [{ text: patient.name, given: [given], family }];
    }
    if (resource.resourceType === 'Observation') resource.id = `${id}-${resource.id}`;
    const url = `${resource.resourceType}/${resource.id}`;
    if (!isFhirId(resource.id) || urls.has(url)) throw new Error(`Invalid or duplicate transaction ID: ${url}`);
    urls.add(url);
    entry.push({ resource, request: { method: 'PUT', url } });
  }
}

const transaction = { resourceType: 'Bundle', id: 'pews-generated-seed', type: 'transaction', entry };
const json = JSON.stringify(transaction, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(output, 'utf8') !== json) throw new Error('Stale seed: run npm run generate:smart-seed');
} else {
  writeFileSync(output, json);
}
console.log(`SMART sandbox: ${entry.length} synthetic resources in generated-pews.json`);
