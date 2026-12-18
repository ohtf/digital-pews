// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * FHIR <-> ChartModel round-trip tests
 *
 * Gate: round-trip
 * See spec/fhir.md for the implementation guide.
 */

import { describe, it, expect } from 'vitest';

import {
  fromFhirBundleToChartModel,
  fromChartModelToFhirBundle,
} from '../../chart/fhir-adapter.js';
import stableNormal from './fixtures/stable-normal-5-12y.json';
import skipReasons from './fixtures/skip-reasons-0-11m.json';
import oxygenModality from './fixtures/oxygen-modality-transition.json';

function sampleChartModel() {
  return {
    patient: {
      name: 'Alex Thompson',
      dob: '2017-03-14',
      ageBand: '5-12y',
      nhsNumber: '943 476 5210',
      admittedAt: '2025-01-10T08:00:00',
    },
    observations: [
      {
        id: 'obs-1',
        timestamp: '2025-01-10T08:00:00',
        respiratoryRate: 22,
        respiratoryDistress: 'none',
        oxygenSaturation: 98,
        oxygenDevice: 'air',
        oxygenDelivery: null,
        heartRate: 95,
        bloodPressureSystolic: 100,
        bloodPressureDiastolic: 62,
        capillaryRefill: 2,
        avpu: 'A',
        temperature: 36.9,
        pewsTotal: 0,
        escalationLevel: null,
      },
      {
        id: 'obs-2',
        timestamp: '2025-01-10T10:00:00',
        respiratoryRate: null,
        respiratoryRate_skipReason: 'procedure',
        respiratoryDistress: null,
        respiratoryDistress_skipReason: 'procedure',
        oxygenSaturation: 94,
        oxygenDevice: 'NP',
        oxygenDelivery: { value: 24, unit: '%' },
        heartRate: 130,
        bloodPressureSystolic: null,
        bloodPressureSystolic_skipReason: 'unable',
        bloodPressureDiastolic: null,
        bloodPressureDiastolic_skipReason: 'unable',
        capillaryRefill: 2,
        avpu: 'A',
        temperature: 38.2,
        pewsTotal: 2,
        escalationLevel: 'low',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// FHIR Bundle -> ChartModel
// ---------------------------------------------------------------------------

describe('fromFhirBundleToChartModel', () => {
  it('maps Patient.name to patient.name', () => {
    expect(fromFhirBundleToChartModel(stableNormal).patient.name).toBe('Alex Thompson');
  });

  it('maps Patient.birthDate to patient.dob', () => {
    expect(fromFhirBundleToChartModel(stableNormal).patient.dob).toBe('2017-03-14');
  });

  it('maps pews-age-band extension to patient.ageBand', () => {
    expect(fromFhirBundleToChartModel(stableNormal).patient.ageBand).toBe('5-12y');
  });

  it('produces one ChartObservation per observation timestamp', () => {
    expect(fromFhirBundleToChartModel(oxygenModality).observations).toHaveLength(2);
  });

  it('observations are sorted ascending by timestamp', () => {
    const timestamps = fromFhirBundleToChartModel(oxygenModality).observations.map((obs) => obs.timestamp);
    expect(timestamps).toEqual(['2026-01-01T10:00:00', '2026-01-01T10:30:00']);
  });

  it('maps core vital and coded fields', () => {
    const observation = fromFhirBundleToChartModel(stableNormal).observations[0];
    expect(observation.respiratoryRate).toBe(22);
    expect(observation.oxygenSaturation).toBe(98);
    expect(observation.heartRate).toBe(95);
    expect(observation.bloodPressureSystolic).toBe(100);
    expect(observation.bloodPressureDiastolic).toBe(62);
    expect(observation.temperature).toBe(36.9);
    expect(observation.capillaryRefill).toBe(2);
    expect(observation.avpu).toBe('A');
    expect(observation.respiratoryDistress).toBe('none');
    expect(observation.oxygenDevice).toBe('air');
    expect(observation.pewsTotal).toBe(0);
  });

  it('maps oxygen delivery quantity to value/unit object', () => {
    const firstObservation = fromFhirBundleToChartModel(oxygenModality).observations[0];
    expect(firstObservation.oxygenDelivery).toEqual({ value: 24, unit: '%' });
  });

  it('sets respiratoryRate to null when dataAbsentReason present', () => {
    const observation = fromFhirBundleToChartModel(skipReasons).observations[0];
    expect(observation.respiratoryRate).toBeNull();
  });

  it('sets respiratoryRate_skipReason from pews-skip-reason extension', () => {
    const observation = fromFhirBundleToChartModel(skipReasons).observations[0];
    expect(observation.respiratoryRate_skipReason).toBe('procedure');
  });

  it('throws when bundle has no Patient', () => {
    expect(() => fromFhirBundleToChartModel({ resourceType: 'Bundle', entry: [] })).toThrow(/No Patient/i);
  });

  it('throws when bundle has no Observations', () => {
    expect(() => fromFhirBundleToChartModel({
      resourceType: 'Bundle',
      entry: [{ resource: { resourceType: 'Patient', name: [{ text: 'Child' }] } }],
    })).toThrow(/No Observation resources/i);
  });
});

// ---------------------------------------------------------------------------
// ChartModel -> FHIR Bundle
// ---------------------------------------------------------------------------

describe('fromChartModelToFhirBundle', () => {
  it('emits a Bundle with core resources and expected references', () => {
    const bundle = fromChartModelToFhirBundle(sampleChartModel().patient, sampleChartModel().observations);
    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.entry.some((entry) => entry.resource.resourceType === 'Patient')).toBe(true);
    expect(bundle.entry.some((entry) => entry.resource.resourceType === 'Encounter')).toBe(true);
    expect(bundle.entry.some((entry) => entry.resource.code?.coding?.[0]?.code === 'pews-total')).toBe(true);

    const bpObservation = bundle.entry.find((entry) => entry.resource.code?.coding?.[0]?.code === '55284-4')?.resource;
    expect(bpObservation.component).toHaveLength(2);

    const skippedRespRate = bundle.entry.find((entry) => entry.resource.id === 'obs-2-respiratoryRate')?.resource;
    expect(skippedRespRate.dataAbsentReason?.coding?.[0]?.code).toBe('not-performed');
    expect(skippedRespRate.extension?.[0]?.valueCode).toBe('procedure');

    const percentDelivery = bundle.entry.find((entry) => entry.resource.id === 'obs-2-oxygenDelivery')?.resource;
    expect(percentDelivery.valueQuantity.unit).toBe('%');

    const references = bundle.entry
      .map((entry) => entry.resource)
      .filter((resource) => resource.resourceType === 'Observation');
    expect(references.every((resource) => resource.subject.reference === 'Patient/patient-1')).toBe(true);
    expect(references.every((resource) => resource.encounter.reference === 'Encounter/encounter-1')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Round-trip: Chart -> FHIR -> Chart
// ---------------------------------------------------------------------------

describe('round-trip: chart model -> FHIR -> chart model', () => {
  it('preserves chart-critical fields', () => {
    const chartModel = sampleChartModel();
    const roundTripped = fromFhirBundleToChartModel(
      fromChartModelToFhirBundle(chartModel.patient, chartModel.observations),
    );

    expect(roundTripped.patient.name).toBe(chartModel.patient.name);
    expect(roundTripped.patient.dob).toBe(chartModel.patient.dob);
    expect(roundTripped.patient.ageBand).toBe(chartModel.patient.ageBand);
    expect(roundTripped.observations).toHaveLength(2);
    expect(roundTripped.observations[0].respiratoryRate).toBe(22);
    expect(roundTripped.observations[1].respiratoryRate).toBeNull();
    expect(roundTripped.observations[1].respiratoryRate_skipReason).toBe('procedure');
    expect(roundTripped.observations[1].oxygenDelivery).toEqual({ value: 24, unit: '%' });
    expect(roundTripped.observations[1].pewsTotal).toBe(2);
    expect(roundTripped.observations[1].escalationLevel).toBe('low');
  });
});

// ---------------------------------------------------------------------------
// Round-trip: FHIR -> Chart -> FHIR
// ---------------------------------------------------------------------------

describe('round-trip: FHIR bundle -> chart model -> FHIR bundle', () => {
  function roundTrip(bundle) {
    const { patient, observations } = fromFhirBundleToChartModel(bundle);
    return fromChartModelToFhirBundle(patient, observations).entry.map(entry => entry.resource);
  }

  it('preserves the Patient demographics and NHS identifier', () => {
    const patient = roundTrip(stableNormal).find(r => r.resourceType === 'Patient');
    expect(patient).toMatchObject({
      name: [{ text: 'Alex Thompson' }], birthDate: '2017-03-14',
      identifier: [{ system: 'https://fhir.nhs.uk/Id/nhs-number', value: '943 476 5210' }],
    });
  });

  it('links the regenerated Encounter and Observations to the regenerated patient', () => {
    const resources = roundTrip(oxygenModality);
    const patient = resources.find(r => r.resourceType === 'Patient');
    const encounter = resources.find(r => r.resourceType === 'Encounter');
    expect(encounter.period.start).toBe('2026-01-01T10:00:00');
    expect(encounter.subject.reference).toBe(`Patient/${patient.id}`);
    for (const observation of resources.filter(r => r.resourceType === 'Observation')) {
      expect(observation.subject).toEqual(encounter.subject);
      expect(observation.encounter.reference).toBe(`Encounter/${encounter.id}`);
    }
  });

  it('preserves every mapped vital, including both BP components', () => {
    const resources = roundTrip(stableNormal).filter(r => r.resourceType === 'Observation');
    const tokens = r => r.code.coding.map(coding => `${coding.system}|${coding.code}`);
    const expected = stableNormal.entry.map(e => e.resource).filter(r => r.resourceType === 'Observation');
    expect(resources.flatMap(tokens).sort()).toEqual(expected.flatMap(tokens).sort());
    const panel = resources.find(r => r.code.coding[0].code === '55284-4');
    expect(panel.component.map(c => [c.code.coding[0].code, c.valueQuantity.value])).toEqual([
      ['8480-6', 100], ['8462-4', 62],
    ]);
  });

  it('preserves supplied scores, including zero, without inventing missing totals', () => {
    const totals = bundle => roundTrip(bundle).filter(r => r.code?.coding[0].code === 'pews-total');
    expect(totals(stableNormal).map(r => r.valueInteger)).toEqual([0]);
    expect(totals(oxygenModality).map(r => r.valueInteger)).toEqual([2, 5]);
    const noScore = stableNormal.entry.filter(e => e.resource.code?.coding[0].code !== 'pews-total');
    expect(totals({ ...stableNormal, entry: noScore })).toEqual([]);
  });

  it('preserves oxygen delivery modalities in order', () => {
    const delivery = roundTrip(oxygenModality).filter(r => r.code?.coding[0].code === 'pews-o2-delivery');
    expect(delivery.map(r => r.valueQuantity.code)).toEqual(['%', 'L/min']);
    expect(delivery.map(r => r.valueQuantity.unit)).toEqual(['%', 'L/min']);
  });

  it('keeps the local skip extension and the absent reason instead of a value', () => {
    const rr = roundTrip(skipReasons).find(r => r.code?.coding[0].code === '9279-1');
    expect(rr.valueQuantity).toBeUndefined();
    expect(rr.dataAbsentReason.coding[0].code).toBe('not-performed');
    expect(rr.extension).toEqual([{
      url: 'https://rcpch.github.io/fhir/StructureDefinition/pews-skip-reason', valueCode: 'procedure',
    }]);
  });
});
