// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { CHART_CODES, checkAdmission, fromFhirBundleToChartModel, isFhirId } from '../chart/fhir-adapter.js';

// Only messages authored here are safe to display. SDK errors may include the
// entire request URL and an OperationOutcome containing confidential details.
export class LaunchError extends Error {}

function nextPage(bundle, current, base) {
  const links = bundle.link?.filter(link => link.relation === 'next') ?? [];
  if (!links.length) return null;
  if (links.length !== 1 || !links[0].url) throw new Error('Invalid pagination');
  const url = new URL(links[0].url, current);
  if (url.username || url.password || url.hash) throw new Error('Invalid pagination URL');
  // The local launcher proxies HAPI, but the next link points directly at the
  // backing server. Send only its cursor query back through the launch proxy.
  // Never forward the SDK bearer token to the backing server or another origin.
  if (base.href === 'http://localhost:4013/v/r4/fhir/' &&
      url.origin === 'http://localhost:4004' && url.pathname === '/hapi-fhir-jpaserver/fhir' &&
      url.searchParams.has('_getpages')) {
    return base.href.slice(0, -1) + url.search;
  }
  // HAPI uses /fhir?_getpages=... rather than /fhir/Observation?... . Match
  // the service root or a path below it, never a sibling such as /fhir-other.
  const withinService = url.pathname === base.pathname.slice(0, -1) || url.pathname.startsWith(base.pathname);
  if (url.origin !== base.origin || !withinService) {
    throw new Error('Pagination outside the SMART service');
  }
  return url.href;
}

async function search(client, type, params) {
  const base = new URL(client.state.serverUrl.replace(/\/?$/, '/'));
  const resources = [];
  const visited = new Set();
  let url = `${type}?${new URLSearchParams(params)}`;
  let total;
  while (url) {
    const current = new URL(url, base);
    if (visited.has(current.href) || visited.size >= 100) throw new Error('Repeated or excessive pages');
    visited.add(current.href);
    let bundle;
    try {
      bundle = await client.request(url);
    } catch (error) {
      // Only the first filtered request can trigger a retry. A later failure
      // invalidates the entire result, even if earlier pages looked complete.
      const status = error.status ?? error.response?.status;
      if (params.code && visited.size === 1 && [400, 422].includes(status)) return [];
      throw error;
    }
    if (bundle?.resourceType !== 'Bundle' || bundle.type !== 'searchset' ||
        (bundle.entry !== undefined && !Array.isArray(bundle.entry))) throw new Error('Expected FHIR search results');
    if (bundle.total != null) {
      if (!Number.isInteger(bundle.total) || (total != null && total !== bundle.total)) throw new Error('Inconsistent result total');
      total = bundle.total;
    }
    for (const { resource, search } of bundle.entry ?? []) {
      if (resource?.resourceType !== type || (search?.mode && search.mode !== 'match')) throw new Error('Unexpected search entry');
      resources.push(resource);
      if (resources.length > 10000) throw new Error('Too many search results');
    }
    url = nextPage(bundle, current, base);
  }
  if (total != null && resources.length !== total) throw new Error('Incomplete search results');
  return resources;
}

async function activeEncounter(client, patient) {
  const id = client.encounter?.id;
  let encounter;
  if (id != null) {
    if (!isFhirId(id)) throw new LaunchError('Invalid encounter context. Relaunch from the inpatient record.');
    encounter = await client.request(`Encounter/${id}`);
    if (encounter?.id !== id) throw new LaunchError('The encounter does not match the launch.');
  } else {
    const admissions = await search(client, 'Encounter', { patient: patient.id, status: 'in-progress', class: 'IMP' });
    if (admissions.length !== 1) throw new LaunchError('Cannot identify a single active admission. Launch from the inpatient encounter.');
    [encounter] = admissions;
  }
  if (encounter.resourceType !== 'Encounter' || encounter.status !== 'in-progress') {
    throw new LaunchError('Open an active inpatient admission.');
  }
  checkAdmission(patient, encounter);
  return encounter;
}

/** Read one admission from an authorised R4 client. Never return a partial chart. */
export async function loadAdmission(client) {
  const id = client.patient?.id;
  if (!isFhirId(id)) throw new LaunchError('No valid launch patient. Open this app from the patient record.');
  const patient = await client.patient.read();
  if (patient?.resourceType !== 'Patient' || patient.id !== id) throw new LaunchError('The patient does not match the launch.');
  const encounter = await activeEncounter(client, patient);
  const scope = { patient: id, encounter: encounter.id, _count: '200' };
  let results = await search(client, 'Observation', { ...scope, code: CHART_CODES.join(',') });
  if (!results.length) results = await search(client, 'Observation', scope);
  if (!results.length) return null;
  const data = fromFhirBundleToChartModel({
    resourceType: 'Bundle', type: 'collection',
    entry: [patient, encounter, ...results].map(resource => ({ resource })),
  }, { includeScores: false });
  if (!data.observations.length) return null;
  // Comparison fixtures may preserve missing measurements. In the viewer,
  // an unknown absence could look like a genuine zero contribution.
  for (const round of data.observations) {
    if (!round.oxygenDevice || (round.oxygenDevice !== 'air' && !round.oxygenDelivery)) {
      throw new LaunchError('Incomplete oxygen observations. Check the admission in the source record.');
    }
    for (const [field, value] of Object.entries(round)) {
      if (value === null && field !== 'oxygenDelivery' && !['procedure', 'unable'].includes(round[`${field}_skipReason`])) {
        throw new LaunchError('Unsupported missing measurement. Check the admission in the source record.');
      }
    }
  }
  return data;
}
