// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED-PEWS policy generation and profile separation.
 *
 * - The generated runtime policy and reference tables match the canonical ED
 *   JSON (drift guard, like the inpatient generated-artifacts test).
 * - The generator rejects structurally invalid ED policies.
 * - ED modules never import the inpatient scorer or configuration, so an
 *   inpatient change cannot silently change ED scoring (and vice versa).
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ED_CONFIG_PATH,
  ED_TABLES_MD_PATH,
  buildEdPolicy,
  loadEdSpec,
  renderEdTablesMarkdown,
  spliceEdConfig,
} from '../../scripts/ed-pews-scoring-spec.mjs';
import { ED_AGE_BANDS, ED_ESCALATION_META, ED_POLICY } from '../../chart/ed-pews-scoring-config.js';

const spec = loadEdSpec();

describe('generated ED artifacts are up to date with the canonical ED spec', () => {
  it('chart/ed-pews-scoring-config.js generated block is current', () => {
    const current = readFileSync(ED_CONFIG_PATH, 'utf8');
    expect(spliceEdConfig(current, spec)).toBe(current);
  });

  it('spec/ed-pews-scoring-tables.generated.md is current', () => {
    expect(renderEdTablesMarkdown(spec)).toBe(readFileSync(ED_TABLES_MD_PATH, 'utf8'));
  });

  it('the runtime policy equals the policy built from the spec', () => {
    expect(JSON.parse(JSON.stringify(ED_POLICY))).toEqual(JSON.parse(JSON.stringify(buildEdPolicy(spec))));
  });

  it('the runtime policy is immutable', () => {
    expect(Object.isFrozen(ED_POLICY)).toBe(true);
    expect(Object.isFrozen(ED_POLICY.scoringBands['5-12y'].heartRate[0])).toBe(true);
  });
});

describe('ED policy content', () => {
  it('identifies itself as a provisional ED profile', () => {
    expect(ED_POLICY.profile).toBe('ed-pews');
    expect(spec.meta.status).toMatch(/^PROVISIONAL/);
    expect(ED_POLICY.revision).toMatch(/provisional$/);
  });

  it('records every interim choice with its evidence', () => {
    for (const choice of spec.provisionalChoices) {
      expect(choice.id).toMatch(/^[a-z0-9-]+$/);
      expect(choice.summary.length).toBeGreaterThan(20);
      expect(choice.evidence.length).toBeGreaterThan(10);
    }
  });

  it('exposes renderer tables for all four age bands', () => {
    expect(Object.keys(ED_AGE_BANDS)).toEqual(['0-11m', '1-4y', '5-12y', '13+y']);
    for (const band of Object.values(ED_AGE_BANDS)) {
      for (const axis of ['respiratoryRate', 'heartRate', 'bloodPressureSystolic', 'oxygenSaturation', 'temperature', 'oxygenDelivery']) {
        expect(band.chartConfig[axis].yMax).toBeGreaterThan(band.chartConfig[axis].yMin);
      }
    }
  });

  it('keeps the existing escalation colours', () => {
    expect(ED_ESCALATION_META.low.color).toBe('#1d70b8');
    expect(ED_ESCALATION_META.medium.color).toBe('#ffdd00');
    expect(ED_ESCALATION_META.high.color).toBe('#f47738');
    expect(ED_ESCALATION_META.emergency.color).toBe('#d4351c');
  });
});

describe('the generator rejects invalid ED policies', () => {
  const variants = {
    'a missing derogation combination': (s) => { s.bloodPressureDerogations.pop(); },
    'a duplicate derogation combination': (s) => { s.bloodPressureDerogations[3] = { ...s.bloodPressureDerogations[2] }; },
    'a derogation score other than 0 or 4': (s) => { s.bloodPressureDerogations[2].score = 2; },
    'an unknown blood pressure mode': (s) => { s.phases.initial.bloodPressure = 'sometimes'; },
    'a required but unscored triage blood pressure': (s) => { s.phases.initial.requiredParameters.push('bloodPressure'); },
    'an unknown required parameter': (s) => { s.phases.ongoing.requiredParameters.push('temperature'); },
    'overlapping escalation thresholds': (s) => { s.escalation.levels[1].min = 4; },
    'an inverted triage red box': (s) => { s.triageBloodPressureZones['5-12y'] = { below: 130, atOrAbove: 70 }; },
    'an unknown AVPU level': (s) => { s.nonScoring.avpu.triggers.V = 'urgent'; },
    'the wrong profile name': (s) => { s.meta.profile = 'npews'; },
  };
  for (const [name, change] of Object.entries(variants)) {
    it(name, () => {
      const broken = structuredClone(spec);
      change(broken);
      expect(() => buildEdPolicy(broken)).toThrow(/ed-pews-scoring-spec/);
    });
  }
});

describe('ED and inpatient clinical policies stay separate', () => {
  const edModules = ['chart/ed-pews-scorer.js', 'chart/ed-pews-scoring-config.js'];
  for (const file of edModules) {
    it(`${file} does not import the inpatient scorer or configuration`, () => {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toMatch(/from\s+['"]\.\/npews-scor(er|ing-config)\.js['"]/);
    });
  }

  it('the inpatient scorer does not import ED policy', () => {
    expect(readFileSync('chart/npews-scorer.js', 'utf8')).not.toMatch(/ed-pews/);
  });
});
