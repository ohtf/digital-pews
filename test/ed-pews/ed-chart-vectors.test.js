// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED-PEWS scorer against values transcribed from the printed charts.
 *
 * Source: page 1 of the four public NHS England Emergency Department NPEWS
 * charts with GCS (labelled updated 3 November 2026; hashes in
 * reference-sources/README.md). On 2026-12-02 the band colour immediately
 * above and below every printed axis line was sampled from a 200 dpi
 * rendering at the positions reported by `pdftotext -bbox`. A value on a
 * printed line takes the colour above it; one unit below takes the colour
 * below. White 0, yellow 1, orange 2, pink 4.
 *
 * These expectations are written out by hand from that transcription. They
 * deliberately do not read spec/ed-pews-scoring-spec.json, so a mistaken edit
 * to the canonical JSON fails here. This is a development check, not clinical
 * sign-off.
 */

import { describe, expect, it } from 'vitest';
import { scoreEdObservation } from '../../chart/ed-pews-scorer.js';

const PER_AGE_BAND = {
  '0-11m': {
    respiratoryRate: [[9, 4], [10, 2], [19, 2], [20, 1], [29, 1], [30, 0], [49, 0], [50, 1], [59, 1], [60, 2], [69, 2], [70, 4], [95, 4]],
    heartRate: [[79, 4], [80, 2], [89, 2], [90, 1], [109, 1], [110, 0], [149, 0], [150, 1], [169, 1], [170, 2], [179, 2], [180, 4]],
    bloodPressureSystolic: [[49, 4], [50, 2], [59, 2], [60, 1], [69, 1], [70, 0], [89, 0], [90, 1], [99, 1], [100, 2], [109, 2], [110, 4]],
  },
  '1-4y': {
    respiratoryRate: [[9, 4], [10, 2], [19, 2], [20, 0], [39, 0], [40, 1], [49, 1], [50, 2], [59, 2], [60, 4]],
    heartRate: [[59, 4], [60, 2], [69, 2], [70, 1], [89, 1], [90, 0], [139, 0], [140, 1], [149, 1], [150, 2], [169, 2], [170, 4]],
    bloodPressureSystolic: [[49, 4], [50, 2], [59, 2], [60, 1], [79, 1], [80, 0], [99, 0], [100, 1], [119, 1], [120, 2], [129, 2], [130, 4]],
  },
  '5-12y': {
    respiratoryRate: [[9, 4], [10, 2], [14, 2], [15, 1], [19, 1], [20, 0], [24, 0], [25, 1], [39, 1], [40, 2], [49, 2], [50, 4]],
    heartRate: [[59, 4], [60, 2], [69, 2], [70, 1], [79, 1], [80, 0], [119, 0], [120, 1], [139, 1], [140, 2], [159, 2], [160, 4]],
    bloodPressureSystolic: [[69, 4], [70, 2], [79, 2], [80, 1], [89, 1], [90, 0], [109, 0], [110, 1], [119, 1], [120, 2], [129, 2], [130, 4]],
  },
  '13+y': {
    respiratoryRate: [[9, 4], [10, 1], [14, 1], [15, 0], [24, 0], [25, 1], [29, 1], [30, 2], [39, 2], [40, 4]],
    heartRate: [[49, 4], [50, 2], [59, 2], [60, 1], [69, 1], [70, 0], [99, 0], [100, 1], [119, 1], [120, 2], [129, 2], [130, 4]],
    bloodPressureSystolic: [[79, 4], [80, 2], [89, 2], [90, 1], [99, 1], [100, 0], [119, 0], [120, 1], [129, 1], [130, 2], [139, 2], [140, 4]],
  },
};

// Identical on all four charts. The printed oxygen % scale has no line between
// 21% and 24%, so values below 24% are not transcribed here.
const ALL_AGE_BANDS = {
  oxygenSaturation: [[85, 4], [91, 4], [92, 1], [94, 1], [95, 0], [100, 0]],
  oxygenPercent: [[24, 1], [28, 1], [29, 1], [30, 2], [49, 2], [50, 4], [100, 4]],
  oxygenLitres: [[0.01, 1], [0.1, 1], [1, 1], [1.99, 1], [2, 2], [5.99, 2], [6, 4], [15, 4]],
  respiratoryDistress: [['none', 0], ['mild', 1], ['moderate', 2], ['severe', 4]],
  capillaryRefill: [[1, 0], [2, 0], [3, 2], [6, 2]],
};

// Red boxes over the triage blood pressure grid: [lower box below, upper box from].
const TRIAGE_RED_BOXES = {
  '0-11m': [50, 110],
  '1-4y': [50, 110],
  '5-12y': [70, 130],
  '13+y': [80, 140],
};

// A complete ongoing set scoring 0 in every age band, so one field can vary.
const ZERO = {
  '0-11m': { respiratoryRate: 40, heartRate: 130, bloodPressureSystolic: 80 },
  '1-4y': { respiratoryRate: 30, heartRate: 110, bloodPressureSystolic: 90 },
  '5-12y': { respiratoryRate: 22, heartRate: 100, bloodPressureSystolic: 100 },
  '13+y': { respiratoryRate: 18, heartRate: 80, bloodPressureSystolic: 110 },
};

function ongoing(ageBand, overrides = {}) {
  return {
    phase: 'ongoing',
    respiratoryDistress: 'none',
    oxygenSaturation: 98,
    oxygenDevice: 'air',
    oxygenDelivery: null,
    capillaryRefill: 2,
    ...ZERO[ageBand],
    ...overrides,
  };
}

const FIELD = {
  respiratoryRate: 'respiratoryRate',
  heartRate: 'heartRate',
  bloodPressureSystolic: 'bloodPressure',
};

describe('the zero baseline scores 0 in every age band', () => {
  for (const ageBand of Object.keys(ZERO)) {
    it(ageBand, () => {
      const result = scoreEdObservation(ageBand, ongoing(ageBand));
      expect(result.complete).toBe(true);
      expect(result.total).toBe(0);
    });
  }
});

for (const [ageBand, parameters] of Object.entries(PER_AGE_BAND)) {
  describe(`${ageBand} printed ongoing bands`, () => {
    for (const [parameter, vectors] of Object.entries(parameters)) {
      for (const [value, expected] of vectors) {
        it(`${parameter} ${value} scores ${expected}`, () => {
          const result = scoreEdObservation(ageBand, ongoing(ageBand, { [parameter]: value }));
          expect(result.fields[FIELD[parameter]]).toBe(expected);
          expect(result.total).toBe(expected);
        });
      }
    }
  });

  describe(`${ageBand} parameters printed identically on every chart`, () => {
    for (const [value, expected] of ALL_AGE_BANDS.oxygenSaturation) {
      it(`SpO2 ${value}% scores ${expected}`, () => {
        expect(scoreEdObservation(ageBand, ongoing(ageBand, { oxygenSaturation: value })).fields.oxygenSaturation).toBe(expected);
      });
    }
    for (const [value, expected] of ALL_AGE_BANDS.oxygenPercent) {
      it(`face mask at ${value}% scores ${expected}`, () => {
        const observation = ongoing(ageBand, { oxygenDevice: 'FM', oxygenDelivery: { value, unit: '%' } });
        expect(scoreEdObservation(ageBand, observation).fields.oxygen).toBe(expected);
      });
    }
    for (const [value, expected] of ALL_AGE_BANDS.oxygenLitres) {
      it(`nasal prongs at ${value} L/min scores ${expected}`, () => {
        const observation = ongoing(ageBand, { oxygenDevice: 'NP', oxygenDelivery: { value, unit: 'L/min' } });
        expect(scoreEdObservation(ageBand, observation).fields.oxygen).toBe(expected);
      });
    }
    for (const [value, expected] of ALL_AGE_BANDS.respiratoryDistress) {
      it(`respiratory distress ${value} scores ${expected}`, () => {
        expect(scoreEdObservation(ageBand, ongoing(ageBand, { respiratoryDistress: value })).fields.respiratoryDistress).toBe(expected);
      });
    }
    for (const [value, expected] of ALL_AGE_BANDS.capillaryRefill) {
      it(`CRT ${value} seconds scores ${expected}`, () => {
        expect(scoreEdObservation(ageBand, ongoing(ageBand, { capillaryRefill: value })).fields.capillaryRefill).toBe(expected);
      });
    }
  });

  describe(`${ageBand} triage blood pressure red boxes`, () => {
    const [below, from] = TRIAGE_RED_BOXES[ageBand];
    const triage = (systolic) => scoreEdObservation(ageBand, { ...ongoing(ageBand, { bloodPressureSystolic: systolic }), phase: 'initial' });
    const inBox = (systolic) => triage(systolic).bloodPressure.warnings.some((warning) => warning.code === 'TRIAGE_BP_ZONE');

    it(`${below - 1} mmHg is inside the lower box`, () => expect(inBox(below - 1)).toBe(true));
    it(`${below} mmHg is outside the boxes`, () => expect(inBox(below)).toBe(false));
    it(`${from - 1} mmHg is outside the boxes`, () => expect(inBox(from - 1)).toBe(false));
    it(`${from} mmHg is inside the upper box`, () => expect(inBox(from)).toBe(true));
    it('triage blood pressure does not add to the total', () => {
      const result = triage(below - 1);
      expect(result.fields).not.toHaveProperty('bloodPressure');
      expect(result.total).toBe(0);
    });
  });
}
