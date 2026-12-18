// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';
import { loadAdmission } from '../../smart/admission.js';
import stable from './fixtures/stable-normal-5-12y.json';

const [patient, encounter, ...observations] = stable.entry.map(e => e.resource);
const serverUrl = 'https://synthetic.example/r4';
const page = (resources, next) => ({
  resourceType: 'Bundle', type: 'searchset', entry: resources.map(resource => ({ resource })),
  link: next ? [{ relation: 'next', url: next }] : [],
});

function client(...responses) {
  return {
    state: { serverUrl },
    patient: { id: patient.id, read: vi.fn(async () => patient) },
    encounter: { id: encounter.id },
    request: vi.fn(async () => {
      const response = responses.shift();
      if (response instanceof Error) throw response;
      if (!response) throw new Error('Unexpected request');
      return response;
    }),
  };
}

function httpError(status) {
  return Object.assign(new Error('Synthetic supplier diagnostic'), { status });
}

describe('SMART launch context', () => {
  it('checks launch IDs and reads every page before mapping; ignores stored scores', async () => {
    const next = `${serverUrl}?_getpages=page-two`;
    const ehr = client(encounter, page(observations.slice(0, 4), next), page(observations.slice(4)));
    const data = await loadAdmission(ehr);
    expect(ehr.request.mock.calls[0][0]).toBe('Encounter/encounter-1');
    const query = new URL(ehr.request.mock.calls[1][0], serverUrl + '/').searchParams;
    expect(query.get('patient')).toBe('patient-1');
    expect(query.get('encounter')).toBe('encounter-1');
    expect(query.get('code')).toContain('http://loinc.org|9279-1');
    expect(query.get('code')).not.toContain('pews-total');
    expect(ehr.request.mock.calls[2][0]).toBe(next);
    expect(data.observations).toHaveLength(1);
    expect(data.observations[0]).toMatchObject({ heartRate: 95, respiratoryRate: 22 });
    expect(data.observations[0]).not.toHaveProperty('pewsTotal');
  });

  it.each(['', undefined, 'not/a/logical/id'])('rejects invalid patient context %s before the read', async id => {
    const ehr = client();
    ehr.patient.id = id;
    await expect(loadAdmission(ehr)).rejects.toThrow(/patient/i);
    expect(ehr.patient.read).not.toHaveBeenCalled();
  });

  it('rejects the wrong patient response before the encounter read', async () => {
    const ehr = client();
    ehr.patient.id = 'someone-else';
    await expect(loadAdmission(ehr)).rejects.toThrow(/patient/i);
    expect(ehr.request).not.toHaveBeenCalled();
  });

  it.each([{ id: 'other' }, { status: 'finished' }, { subject: { reference: 'Patient/other' } }, { class: { code: 'AMB' } }])(
    'rejects mismatched or inactive encounter before an observation search: %j', async change => {
      const ehr = client({ ...encounter, ...change });
      await expect(loadAdmission(ehr)).rejects.toThrow();
      expect(ehr.request).toHaveBeenCalledOnce();
    },
  );

  it('uses the only active inpatient admission when no encounter is launched', async () => {
    const ehr = client(page([encounter]), page(observations));
    delete ehr.encounter;
    expect((await loadAdmission(ehr)).observations).toHaveLength(1);
    expect(ehr.request.mock.calls[0][0]).toContain('Encounter?patient=patient-1&status=in-progress&class=IMP');
  });

  it('never guesses between admissions, including a later page', async () => {
    const ehr = client(page([encounter], 'Encounter?cursor=2'), page([{ ...encounter, id: 'earlier' }]));
    delete ehr.encounter;
    await expect(loadAdmission(ehr)).rejects.toThrow(/admission/i);
    expect(ehr.request).toHaveBeenCalledTimes(2);
  });
});

describe('SMART observation search', () => {
  it('keeps a local HAPI page cursor on the authorised launcher proxy', async () => {
    const cursor = '?_getpages=synthetic&_getpagesoffset=200';
    const next = `http://localhost:4004/hapi-fhir-jpaserver/fhir${cursor}`;
    const ehr = client(encounter, page(observations.slice(0, 5), next), page(observations.slice(5)));
    ehr.state.serverUrl = 'http://localhost:4013/v/r4/fhir';
    expect((await loadAdmission(ehr)).observations).toHaveLength(1);
    expect(ehr.request.mock.calls[2][0]).toEqual(ehr.state.serverUrl + cursor);
  });

  it.each([page([]), httpError(400), httpError(422)])('retries once without code only: %#', async response => {
    const ehr = client(encounter, response, page(observations));
    expect((await loadAdmission(ehr)).observations).toHaveLength(1);
    const [, filtered, fallback] = ehr.request.mock.calls.map(([url]) => new URL(url, serverUrl + '/'));
    filtered.searchParams.delete('code');
    expect(fallback.href).toBe(filtered.href);
  });

  it.each([401, 403, 429, 500])('never retries HTTP %i without the code filter', async status => {
    const ehr = client(encounter, httpError(status));
    await expect(loadAdmission(ehr)).rejects.toThrow();
    expect(ehr.request).toHaveBeenCalledTimes(2);
  });

  it.each([
    { resourceType: 'OperationOutcome' }, { resourceType: 'Bundle', type: 'collection' },
    { ...page(observations), total: 50 }, page([{ resourceType: 'OperationOutcome' }]),
    page(observations, 'https://foreign.example/r4/Observation'), page(observations, '/other/Observation'),
    page(observations, '/r4-other/Observation'),
  ])('refuses unsafe or incomplete results: %#', async response => {
    const ehr = client(encounter, response);
    await expect(loadAdmission(ehr)).rejects.toThrow();
    expect(ehr.request).toHaveBeenCalledTimes(2);
  });

  it.each([httpError(400), page([], '?cursor=2')])('does not retry a failed or looping second page: %#', async next => {
    const ehr = client(encounter, page(observations, '?cursor=2'), next);
    await expect(loadAdmission(ehr)).rejects.toThrow();
    expect(ehr.request).toHaveBeenCalledTimes(3);
  });

  it('reports no chart when the fallback contains unrelated results only', async () => {
    const ehr = client(encounter, page([]), page([{ ...observations[0], code: { coding: [{ code: 'unrelated' }] } }]));
    expect(await loadAdmission(ehr)).toBeNull();
  });

  it('refuses incomplete rounds instead of treating missing observations as normal', async () => {
    await expect(loadAdmission(client(encounter, page(observations.slice(1))))).rejects.toThrow();
  });

  it('does not treat a withheld measurement as an intentional skip', async () => {
    const resources = structuredClone(observations);
    const rr = resources.find(r => r.code.coding[0].code === '9279-1');
    delete rr.valueQuantity;
    rr.dataAbsentReason = { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/data-absent-reason', code: 'masked' }] };
    await expect(loadAdmission(client(encounter, page(resources)))).rejects.toThrow(/missing measurement/i);
  });
});
