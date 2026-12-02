// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED demonstration scenarios as fixtures. Each scenario's `expected` results
 * were worked out by hand from the printed ED bands; this suite checks the
 * scorer agrees, so the demo cannot silently show a different result.
 */

import { describe, expect, it } from 'vitest';
import { ED_SCENARIOS, edScenarioById } from '../../demo/ed-scenarios.js';
import { SCENARIOS } from '../../demo/scenarios.js';
import { scoreEdObservationsForPatient } from '../../chart/ed-pews-scorer.js';

describe('ED scenario catalogue', () => {
  it('uses unique, URL-safe ids that do not collide with inpatient scenarios', () => {
    const ids = ED_SCENARIOS.map((scenario) => scenario.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^ed-[a-z0-9-]+$/);
      expect(SCENARIOS.some((scenario) => scenario.id === id)).toBe(false);
    }
  });

  it('marks every observation with an explicit phase', () => {
    for (const scenario of ED_SCENARIOS) {
      for (const observation of scenario.observations) {
        expect(['initial', 'ongoing']).toContain(observation.phase);
      }
    }
  });

  it('finds scenarios by id', () => {
    expect(edScenarioById('ed-13y-sepsis').patient.name).toBe('Riya Shah');
    expect(edScenarioById('missing')).toBeNull();
  });
});

for (const scenario of ED_SCENARIOS) {
  describe(`${scenario.title} (${scenario.id})`, () => {
    if (scenario.expectError) {
      it('displays every observation before the invalid one', () => {
        const valid = scenario.observations.slice(0, scenario.expectError.index);
        expect(() => scoreEdObservationsForPatient(scenario.patient, valid)).not.toThrow();
      });
      it('refuses the invalid observation', () => {
        expect(() => scoreEdObservationsForPatient(scenario.patient, scenario.observations)).toThrow(scenario.expectError.message);
      });
      return;
    }

    const scored = scoreEdObservationsForPatient(scenario.patient, scenario.observations);

    it('scores in the stated age band and covers both phases', () => {
      expect(new Set(scored.map((observation) => observation.ageBand))).toEqual(new Set([scenario.ageBand]));
      expect(scored[0].phase).toBe('initial');
      expect(scored.some((observation) => observation.phase === 'ongoing')).toBe(true);
    });

    scenario.expected.forEach((expected, index) => {
      it(`observation ${index + 1} matches the hand-worked result`, () => {
        expect(scored[index]).toMatchObject(expected);
      });
    });

    it('scores every observation at every playback position', () => {
      for (let end = 1; end <= scenario.observations.length; end += 1) {
        expect(() => scoreEdObservationsForPatient(scenario.patient, scenario.observations.slice(0, end))).not.toThrow();
      }
    });
  });
}
