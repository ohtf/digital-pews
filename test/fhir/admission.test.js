// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { fromFhirBundleToChartModel as map } from '../../chart/fhir-adapter.js';
import stable from './fixtures/stable-normal-5-12y.json';

function admission() {
  const bundle = structuredClone(stable);
  const [patient, encounter, ...observations] = bundle.entry.map(e => e.resource);
  const vital = code => observations.find(r => r.code.coding[0].code === code);
  return { bundle, patient, encounter, observations, rr: vital('9279-1'), bp: vital('55284-4'), avpu: vital('pews-avpu') };
}

describe('one inpatient admission per chart', () => {
  it.each([
    ['another Patient', ({ bundle, patient }) => bundle.entry.push({ resource: { ...patient, id: 'second' } })],
    ['another Encounter', ({ bundle, encounter }) => bundle.entry.push({ resource: { ...encounter, id: 'other' } })],
    ['no Encounter', ({ bundle }) => bundle.entry.splice(1, 1)],
    ['wrong encounter subject', ({ encounter }) => encounter.subject.reference = 'Patient/other'],
    ['wrong observation subject', ({ rr }) => rr.subject.reference = 'Patient/other'],
    ['absent subject', ({ rr }) => delete rr.subject],
    ['another admission', ({ rr }) => rr.encounter.reference = 'Encounter/other'],
    ['no admission link', ({ rr }) => delete rr.encounter],
    ['foreign reference', ({ rr }) => rr.subject.reference = 'https://other.example/Patient/patient-1'],
    ['outpatient', ({ encounter }) => encounter.class.code = 'AMB'],
    ['cancelled admission', ({ encounter }) => encounter.status = 'cancelled'],
    ['before admission', ({ rr }) => rr.effectiveDateTime = '2025-01-10T07:59:59'],
    ['after discharge', ({ encounter }) => encounter.period.end = '2025-01-10T07:59:59'],
    ['non-existent day', ({ rr }) => rr.effectiveDateTime = '2025-02-30T10:00:00'],
    ['partial date', ({ rr }) => rr.effectiveDateTime = '2025-01-10'],
    ['incomplete birth date', ({ patient }) => patient.birthDate = '2017-03'],
    ['missing birth date', ({ patient }) => delete patient.birthDate],
    ['conflicting NHS numbers', ({ patient }) => patient.identifier.push({ ...patient.identifier[0], value: '111 111 1111' })],
    ['unrecognised unit', ({ rr }) => rr.valueQuantity.code = 'kg'],
    ['conflicting unit label', ({ rr }) => rr.valueQuantity.unit = 'kg'],
    ['unqualified quantity', ({ rr }) => delete rr.valueQuantity.system],
    ['inequality', ({ rr }) => rr.valueQuantity.comparator = '<'],
    ['non-numeric quantity', ({ rr }) => rr.valueQuantity.value = '22'],
    ['two values', ({ rr }) => rr.valueString = 'another'],
    ['value and absent reason', ({ rr }) => rr.dataAbsentReason = { text: 'not known' }],
    ['unknown AVPU', ({ avpu }) => avpu.valueCodeableConcept.coding[0].code = 'unknown'],
    ['foreign AVPU', ({ avpu }) => avpu.valueCodeableConcept.coding[0].system = 'urn:local'],
    ['BP component system', ({ bp }) => bp.component[0].code.coding[0].system = 'urn:local'],
    ['BP units', ({ bp }) => bp.component[1].valueQuantity.code = 'kPa'],
    ['duplicate systolic BP', ({ bp }) => bp.component.push(bp.component[0])],
    ['ambiguous coding', ({ rr }) => rr.code.coding.push({ system: 'http://loinc.org', code: '8867-4' })],
    ['conflicting values', ({ rr, bundle }) => bundle.entry.push({ resource: {
      ...rr, id: 'different', valueQuantity: { ...rr.valueQuantity, value: 99 },
    } })],
  ])('refuses %s', (_, change) => {
    const input = admission();
    change(input);
    expect(() => map(input.bundle)).toThrow();
  });

  it('selects the NHS system and combines given names and family name', () => {
    const { bundle, patient } = admission();
    patient.name = [{ given: ['Alex', 'A'], family: 'Example' }];
    patient.identifier.unshift({ system: 'urn:hospital', value: 'local-id' });
    expect(map(bundle).patient).toMatchObject({ name: 'Alex A Example', nhsNumber: '943 476 5210' });
    patient.identifier.pop();
    expect(map(bundle).patient.nhsNumber).toBeUndefined();
  });

  it('uses matching translations anywhere in coding arrays, including BP and AVPU values', () => {
    const { bundle, rr, bp, avpu } = admission();
    for (const concept of [rr.code, bp.component[0].code, avpu.valueCodeableConcept]) {
      concept.coding.unshift({ system: 'urn:elsewhere', code: 'different' });
    }
    expect(map(bundle).observations[0]).toMatchObject({ respiratoryRate: 22, bloodPressureSystolic: 100, avpu: 'A' });
  });

  it('never makes rounds from unsupported codes, invalidated observations or scores alone', () => {
    const { bundle, rr, observations } = admission();
    const extra = [
      { code: { coding: [{ system: 'urn:local', code: '9279-1' }] } },
      { code: { coding: [{ system: 'http://loinc.org', code: 'unrelated' }] }, effectiveDateTime: undefined },
      { status: 'preliminary' }, { status: 'entered-in-error' }, { status: 'cancelled' },
    ];
    bundle.entry.splice(2);
    for (const [index, changes] of extra.entries()) bundle.entry.push({ resource: { ...rr, ...changes, id: `extra-${index}` } });
    bundle.entry.push({ resource: observations.find(o => o.valueInteger === 0) });
    expect(map(bundle).observations).toEqual([]);
  });

  it('groups equivalent instants, tolerates a repeated resource and sorts by instant', () => {
    const { bundle, observations, encounter } = admission();
    encounter.period.start = '2025-01-10T08:00:00Z';
    for (const r of observations) {
      r.effectiveDateTime = '2025-01-10T09:00:00Z';
      bundle.entry.push({ resource: { ...r, id: `earlier-${r.id}`, effectiveDateTime: '2025-01-10T10:00:00+02:00' } });
    }
    observations[1].effectiveDateTime = '2025-01-10T10:00:00+01:00';
    bundle.entry.push({ resource: structuredClone(observations[1]) });
    expect(map(bundle).observations.map(o => [Date.parse(o.timestamp), o.respiratoryDistress])).toEqual([
      [Date.parse('2025-01-10T08:00:00Z'), 'none'], [Date.parse('2025-01-10T09:00:00Z'), 'none'],
    ]);
  });
});
