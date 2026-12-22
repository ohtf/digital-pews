// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { fromFhirBundleToChartModel } from '../../chart/fhir-adapter.js';
import { scoreObservationsForPatient } from '../../chart/npews-scorer.js';
import { SCENARIOS } from '../../demo/scenarios.js';
import { ED_SCENARIOS } from '../../demo/ed-scenarios.js';
import seed from '../../smart/fhir-sandbox/seed/generated-pews.json';
import legacy from '../../smart/fhir-sandbox/seed/pews.json';

function readCase(id) {
  const entry = seed.entry.filter(({ resource: r }) =>
    r.id === `patient-${id}` || r.subject?.reference === `Patient/patient-${id}`);
  return fromFhirBundleToChartModel({ resourceType: 'Bundle', entry });
}

describe('synthetic SMART admissions', () => {
  it('keeps the transaction reproducible and excludes the unmapped trigger case', () => {
    execFileSync(process.execPath, ['scripts/generate-smart-seed.mjs', '--check']);
    const patients = seed.entry.filter(e => e.resource.resourceType === 'Patient');
    expect(patients.map(e => e.resource.id)).toEqual(SCENARIOS
      .filter(s => s.id !== 'non-score-escalation').map(s => `patient-${s.id}`));
    expect(seed.entry.some(e => e.resource.code?.coding[0].code === 'pews-total')).toBe(false);
    expect(fromFhirBundleToChartModel(legacy).observations).toHaveLength(26);
  });

  for (const scenario of SCENARIOS.filter(s => s.id !== 'non-score-escalation')) {
    it(`preserves the raw inputs for ${scenario.id}`, () => {
      const { patient, observations } = readCase(scenario.id);
      expect(patient.name).toBe(scenario.patient.name);
      expect(patient.dob).toBe(scenario.patient.dob);
      expect(observations).toHaveLength(scenario.observations.length);
      scenario.observations.forEach(({ id, timestamp, ...raw }, i) => {
        for (const key of Object.keys(raw)) {
          if (key.endsWith('_skipReason') && raw[key] == null) delete raw[key];
        }
        expect(observations[i]).toMatchObject({ ...raw, timestamp: `${timestamp}Z` });
      });
    });
  }

  it('reproduces the infant oxygen changes, totals and AVPU escalations on both routes', () => {
    const id = '0-11m-febrile-convulsion';
    for (const { patient, observations } of [SCENARIOS.find(s => s.id === id), readCase(id)]) {
      const prongs = ['NP', 1, 'L/min'];
      expect(observations.slice(0, 9).map(o => [o.oxygenDevice, o.oxygenDelivery?.value, o.oxygenDelivery?.unit])).toEqual([
        prongs, prongs, prongs, ['FM', 40, '%'], ['FM', 24, '%'],
        prongs, prongs, ['NP', 0.5, 'L/min'], ['air', undefined, undefined],
      ]);
      // Temperature and AVPU do not add points. V and P can raise the level.
      const scored = scoreObservationsForPatient(patient, observations);
      expect(scored.map(o => [o.pewsTotal, o.escalationLevel])).toEqual([
        [5, 'high'], [3, 'high'], [3, 'low'], [13, 'emergency'], [5, 'high'],
        [4, 'low'], [3, 'low'], [2, 'low'], ...Array(12).fill([0, null]),
      ]);
    }
  });

  it('crosses the fifth birthday at round five, with the expected score and level on both routes', () => {
    // Independent expectations for the catalogue case, not computed by the adapter.
    // The chart uses local calendar days. Interpret the UK winter seed in GMT
    // regardless of the test runner time zone; the browser test uses Europe/London.
    const id = 'birthday-crossing';
    for (const data of [SCENARIOS.find(s => s.id === id), readCase(id)]) {
      const local = data.observations.map(o => ({ ...o, timestamp: o.timestamp.replace(/Z$/, '') }));
      const results = scoreObservationsForPatient(data.patient, local);
      expect(results.map(r => [r.ageBand, r.pewsTotal, r.escalationLevel])).toEqual([
        ...Array(4).fill(['1-4y', 1, 'low']), ...Array(5).fill(['5-12y', 0, null]),
      ]);
    }
  });
});

it('uses plausible oxygen percentages in both synthetic catalogues', () => {
  // Fixture guard only. The national scoring bands and boundary tests include lower values.
  for (const { id, observations } of [...SCENARIOS, ...ED_SCENARIOS]) {
    for (const { timestamp, oxygenDelivery } of observations) {
      if (oxygenDelivery?.unit !== '%') continue;
      expect(oxygenDelivery.value, `${id} ${timestamp}`).toBeGreaterThanOrEqual(21);
      expect(oxygenDelivery.value, `${id} ${timestamp}`).toBeLessThanOrEqual(100);
    }
  }
});
