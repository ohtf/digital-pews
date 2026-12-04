// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED-PEWS scorer behaviour: phases, blood pressure, completeness, oxygen,
 * escalation and input validation. Expected results follow the provisional
 * choices recorded in spec/ed-pews-scoring-spec.json; each is a development
 * interpretation awaiting national confirmation, not clinical policy.
 */

import { describe, expect, it } from 'vitest';
import {
  edEscalationLevelFromScore,
  gcsTotalOf,
  scoreEdObservation,
  scoreEdObservationsForPatient,
  scoreFromContiguousBands,
} from '../../chart/ed-pews-scorer.js';
import { ED_POLICY } from '../../chart/ed-pews-scoring-config.js';

// 7-year-old throughout December 2026 (5-12y).
const PATIENT = { dob: '2019-05-01' };
const REQUIRED_ONGOING = ['respiratoryRate', 'respiratoryDistress', 'oxygenSaturation', 'oxygen', 'heartRate', 'bloodPressure', 'capillaryRefill'];

let minute = 0;
function observation(phase, overrides = {}) {
  minute += 15;
  return {
    id: `obs-${minute}`,
    timestamp: new Date(Date.UTC(2026, 11, 1, 8, minute)).toISOString(),
    phase,
    respiratoryRate: 22,
    respiratoryDistress: 'none',
    oxygenSaturation: 98,
    oxygenDevice: 'air',
    oxygenDelivery: null,
    heartRate: 100,
    bloodPressureSystolic: 100,
    bloodPressureDiastolic: 60,
    capillaryRefill: 2,
    avpu: 'A',
    temperature: 37,
    ...overrides,
  };
}

function score(...observations) {
  return scoreEdObservationsForPatient(PATIENT, observations);
}

function single(phase, overrides) {
  return score(observation(phase, overrides))[0];
}

function policyWith(change) {
  const policy = structuredClone(ED_POLICY);
  change(policy);
  return policy;
}

describe('result identity', () => {
  it('names the ED profile, rule revision, age band and phase', () => {
    const result = single('ongoing');
    expect(result.profile).toBe('ed-pews');
    expect(result.policyRevision).toBe(ED_POLICY.revision);
    expect(result.ageBand).toBe('5-12y');
    expect(result.phase).toBe('ongoing');
    expect(result.pewsTotal).toBe(0);
    expect(result.complete).toBe(true);
    expect(result.escalationLevel).toBeNull();
  });
});

describe('assessment phases', () => {
  it('requires an explicit phase on every observation', () => {
    expect(() => single(undefined)).toThrow(/obs-\d+: phase must be one of initial, ongoing/);
    expect(() => single('triage')).toThrow(/phase must be one of/);
    expect(() => single('order')).toThrow(/phase must be one of/);
  });

  it('accepts initial then ongoing observations', () => {
    const results = score(observation('initial'), observation('initial'), observation('ongoing'));
    expect(results.map((result) => result.phase)).toEqual(['initial', 'initial', 'ongoing']);
  });

  it('accepts a history that starts with ongoing observations', () => {
    expect(score(observation('ongoing'), observation('ongoing'))).toHaveLength(2);
  });

  it('rejects initial observations after ongoing observations have started', () => {
    expect(() => score(observation('initial'), observation('ongoing'), observation('initial')))
      .toThrow(/Initial observations cannot follow ongoing observations/);
  });

  it('rejects observations out of chronological order', () => {
    const later = observation('initial');
    const earlier = { ...observation('initial'), timestamp: '2026-11-30T08:00:00Z' };
    expect(() => score(later, earlier)).toThrow(/chronological order/);
  });

  it('accepts only the triage carer responses at triage', () => {
    for (const response of ['W', 'S', 'B', 'skip']) {
      expect(() => single('initial', { carerQuestion: response })).not.toThrow();
    }
    for (const response of ['A', 'U']) {
      expect(() => single('initial', { carerQuestion: response })).toThrow(/not a response for initial observations/);
      expect(() => single('ongoing', { carerQuestion: response })).not.toThrow();
    }
  });
});

describe('blood pressure by phase', () => {
  it('scores ongoing systolic blood pressure on the bands', () => {
    const result = single('ongoing', { bloodPressureSystolic: 75 });
    expect(result.scoreBreakdown.bloodPressure).toBe(2);
    expect(result.pewsTotal).toBe(2);
  });

  it('plots but does not score triage blood pressure', () => {
    const result = single('initial', { bloodPressureSystolic: 75 });
    expect(result.scoreBreakdown).not.toHaveProperty('bloodPressure');
    expect(result.bloodPressureScored).toBe(false);
    expect(result.pewsTotal).toBe(0);
  });

  it('prompts review for a triage reading inside a red box', () => {
    const result = single('initial', { bloodPressureSystolic: 65 });
    expect(result.clinicalWarnings).toContainEqual(expect.objectContaining({ code: 'TRIAGE_BP_ZONE', criterion: 'triage-systolic-low' }));
    expect(result.escalationLevel).toBeNull();
  });

  it('does not require blood pressure for a triage total', () => {
    const result = single('initial', { bloodPressureSystolic: null, bloodPressureDiastolic: null });
    expect(result.complete).toBe(true);
    expect(result.pewsTotal).toBe(0);
  });

  it('requires a blood pressure or a reason for an ongoing total', () => {
    const result = single('ongoing', { bloodPressureSystolic: null, bloodPressureDiastolic: null });
    expect(result.complete).toBe(false);
    expect(result.pewsTotal).toBeNull();
    expect(result.missingParameters).toEqual(['bloodPressure']);
  });

  it('allows a systolic value without a diastolic value', () => {
    expect(single('ongoing', { bloodPressureSystolic: 100, bloodPressureDiastolic: null }).pewsTotal).toBe(0);
  });

  it('rejects a diastolic value above the systolic value', () => {
    expect(() => single('ongoing', { bloodPressureSystolic: 60, bloodPressureDiastolic: 90 })).toThrow(/higher than the systolic/);
  });
});

describe('reasons for not recording blood pressure', () => {
  const REASONS = [
    { attempted: false, concern: false, score: 0, code: 'NCO', label: 'Not attempted (no concern)' },
    { attempted: true, concern: false, score: 0, code: 'U0', label: 'Unsuccessful attempt (no concern)' },
    { attempted: true, concern: true, score: 4, code: 'U4', label: 'Unsuccessful attempt (concern)' },
    { attempted: false, concern: true, score: 4, code: null, label: 'Not attempted (concern)' },
  ];

  for (const reason of REASONS) {
    const derogation = { attempted: reason.attempted, concern: reason.concern };

    it(`${reason.label} scores ${reason.score} in ongoing observations`, () => {
      const result = single('ongoing', { bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: derogation });
      expect(result.complete).toBe(true);
      expect(result.scoreBreakdown.bloodPressure).toBe(reason.score);
      expect(result.pewsTotal).toBe(reason.score);
      expect(result.bloodPressureDerogationCode).toBe(reason.code);
      expect(result.bloodPressureDerogationLabel).toBe(reason.label);
    });

    it(`${reason.label} at triage ${reason.concern ? 'prompts review' : 'is recorded'} without adding points`, () => {
      const result = single('initial', { bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: derogation });
      expect(result.pewsTotal).toBe(0);
      const prompted = result.clinicalWarnings.some((warning) => warning.code === 'TRIAGE_BP_CONCERN');
      expect(prompted).toBe(reason.concern);
    });
  }

  it('never invents a code for the fourth reason', () => {
    const fourth = ED_POLICY.bloodPressureDerogations.find((d) => !d.attempted && d.concern);
    expect(fourth.printedCode).toBeNull();
  });

  it('rejects a blood pressure and a reason together', () => {
    expect(() => single('ongoing', { bloodPressureDerogation: { attempted: true, concern: true } })).toThrow(/not both/);
  });

  it('rejects a malformed reason', () => {
    expect(() => single('ongoing', { bloodPressureSystolic: null, bloodPressureDerogation: 'U4' })).toThrow(/attempted: boolean/);
  });
});

describe('incomplete observation sets', () => {
  it('gives no total, lists what is missing and keeps the points recorded so far', () => {
    const result = single('ongoing', { respiratoryRate: 55, oxygenSaturation: 88, heartRate: 170, capillaryRefill: null });
    expect(result.pewsTotal).toBeNull();
    expect(result.complete).toBe(false);
    expect(result.missingParameters).toEqual(['capillaryRefill']);
    expect(result.partialTotal).toBe(12);
  });

  it('escalates to at least the level of the points recorded so far', () => {
    const result = single('ongoing', { respiratoryRate: 55, oxygenSaturation: 88, heartRate: 170, capillaryRefill: null });
    expect(result.scoreEscalationLevel).toBeNull();
    expect(result.escalationLevel).toBe('high');
    expect(result.escalationReasons).toContainEqual(expect.objectContaining({ code: 'P', criterion: 'pews-incomplete', level: 'high' }));
  });

  it('does not escalate on partial points when the policy says not to', () => {
    const policy = policyWith((p) => { p.incompleteSet.partialTotalEscalates = false; });
    const [result] = scoreEdObservationsForPatient(PATIENT, [observation('ongoing', { heartRate: 170, capillaryRefill: null })], policy);
    expect(result.escalationLevel).toBeNull();
  });

  it('never turns an observation with no scored parameters into PEWS 0', () => {
    const result = single('ongoing', {
      respiratoryRate: null, respiratoryDistress: null, oxygenSaturation: null, oxygenDevice: null,
      heartRate: null, bloodPressureSystolic: null, bloodPressureDiastolic: null, capillaryRefill: null,
      clinicalIntuition: 'no',
    });
    expect(result.pewsTotal).toBeNull();
    expect(result.partialTotal).toBe(0);
    expect(result.missingParameters).toEqual(REQUIRED_ONGOING);
    expect(result.escalationLevel).toBeNull();
  });

  it('keeps every partial result at or below the complete result (lower bound)', () => {
    const rank = (level) => ['none', 'low', 'medium', 'high', 'emergency'].indexOf(level ?? 'none');
    const blank = {
      respiratoryRate: { respiratoryRate: null },
      respiratoryDistress: { respiratoryDistress: null },
      oxygenSaturation: { oxygenSaturation: null },
      oxygen: { oxygenDevice: null, oxygenDelivery: null },
      heartRate: { heartRate: null },
      bloodPressure: { bloodPressureSystolic: null, bloodPressureDiastolic: null },
      capillaryRefill: { capillaryRefill: null },
    };
    const bases = [
      {},
      { respiratoryRate: 42, oxygenSaturation: 93, heartRate: 145, capillaryRefill: 3 },
      { respiratoryRate: 55, respiratoryDistress: 'severe', oxygenSaturation: 89, oxygenDevice: 'HF', oxygenDelivery: { value: 40, unit: '%' }, heartRate: 170, bloodPressureSystolic: 65, bloodPressureDiastolic: 30, capillaryRefill: 4 },
    ];
    for (const base of bases) {
      const complete = single('ongoing', base);
      for (let mask = 1; mask < 2 ** REQUIRED_ONGOING.length; mask += 1) {
        const removed = REQUIRED_ONGOING.filter((_, bit) => mask & (1 << bit));
        const partial = single('ongoing', Object.assign({}, base, ...removed.map((parameter) => blank[parameter])));
        expect(partial.pewsTotal).toBeNull();
        expect(partial.missingParameters).toEqual(removed);
        expect(partial.partialTotal).toBeLessThanOrEqual(complete.pewsTotal);
        expect(rank(partial.escalationLevel)).toBeLessThanOrEqual(rank(complete.escalationLevel));
      }
    }
  });
});

describe('oxygen and respiratory support', () => {
  it('scores room air as 0 only when air is recorded explicitly', () => {
    expect(single('ongoing').scoreBreakdown.oxygen).toBe(0);
    const unrecorded = single('ongoing', { oxygenDevice: null });
    expect(unrecorded.scoreBreakdown.oxygen).toBeNull();
    expect(unrecorded.missingParameters).toEqual(['oxygen']);
  });

  it('treats a level device without a delivery value as missing, not 0', () => {
    const result = single('ongoing', { oxygenDevice: 'NP', oxygenDelivery: null });
    expect(result.scoreBreakdown.oxygen).toBeNull();
    expect(result.missingParameters).toEqual(['oxygen']);
  });

  it('keeps the inpatient high-flow score of 4 while deviceOverride is set', () => {
    for (const device of ['HF', 'BiP', 'CP']) {
      expect(single('ongoing', { oxygenDevice: device, oxygenDelivery: { value: 30, unit: '%' } }).scoreBreakdown.oxygen).toBe(4);
      expect(single('ongoing', { oxygenDevice: device, oxygenDelivery: null }).scoreBreakdown.oxygen).toBe(4);
    }
  });

  it('scores high-flow support by oxygen percentage if the device stops scoring', () => {
    const policy = policyWith((p) => { p.oxygen.deviceOverride = false; });
    expect(scoreEdObservation('5-12y', observation('ongoing', { oxygenDevice: 'CP', oxygenDelivery: { value: 30, unit: '%' } }), policy).fields.oxygen).toBe(2);
    expect(() => scoreEdObservation('5-12y', observation('ongoing', { oxygenDevice: 'HF', oxygenDelivery: { value: 30, unit: 'L/min' } }), policy))
      .toThrow(/excludes high-flow delivery/);
  });

  it('rejects unknown devices, delivery on room air and out-of-range levels', () => {
    expect(() => single('ongoing', { oxygenDevice: 'XX', oxygenDelivery: { value: 2, unit: 'L/min' } })).toThrow(/unknown oxygenDevice/);
    expect(() => single('ongoing', { oxygenDevice: 'air', oxygenDelivery: { value: 2, unit: 'L/min' } })).toThrow(/null on room air/);
    expect(() => single('ongoing', { oxygenDevice: 'NP', oxygenDelivery: { value: 25, unit: 'L/min' } })).toThrow(RangeError);
    expect(() => single('ongoing', { oxygenDevice: 'NP', oxygenDelivery: { value: 2, unit: 'ml' } })).toThrow(/oxygenDelivery must be/);
  });
});

describe('numeric validation', () => {
  it('places values between printed boundaries in the lower band', () => {
    const bands = ED_POLICY.scoringBands['5-12y'].respiratoryRate;
    expect(scoreFromContiguousBands(9.995, bands, 'respiratoryRate')).toBe(4);
    expect(scoreFromContiguousBands(19.995, bands, 'respiratoryRate')).toBe(1);
  });

  it('rejects non-finite and out-of-range values instead of scoring 0', () => {
    expect(() => single('ongoing', { respiratoryRate: Number.NaN })).toThrow(TypeError);
    expect(() => single('ongoing', { heartRate: -5 })).toThrow(RangeError);
    expect(() => single('ongoing', { oxygenSaturation: 101 })).toThrow(RangeError);
    expect(() => single('ongoing', { respiratoryRate: '22' })).toThrow(TypeError);
  });

  it('requires whole seconds for CRT', () => {
    expect(() => single('ongoing', { capillaryRefill: 2.5 })).toThrow(/whole seconds/);
  });

  it('rejects unknown respiratory distress categories', () => {
    expect(() => single('ongoing', { respiratoryDistress: 'slight' })).toThrow(/unknown respiratoryDistress/);
  });

  it('requires a date of birth', () => {
    expect(() => scoreEdObservationsForPatient({ ageBand: '5-12y' }, [observation('ongoing')])).toThrow(/date of birth/);
  });
});

describe('escalation thresholds (provisional: inpatient thresholds)', () => {
  const cases = [[0, null], [1, 'low'], [4, 'low'], [5, 'medium'], [8, 'medium'], [9, 'high'], [12, 'high'], [13, 'emergency'], [30, 'emergency']];
  for (const [total, level] of cases) {
    it(`PEWS ${total} -> ${level ?? 'no escalation'}`, () => expect(edEscalationLevelFromScore(total)).toBe(level));
  }
});

describe('conscious level, pupils and sepsis', () => {
  it('derives specific-concern levels from AVPU', () => {
    expect(single('ongoing', { avpu: 'V', gcs: { eye: 3, verbal: 4, motor: 6 } }).escalationLevel).toBe('high');
    expect(single('ongoing', { avpu: 'P', gcs: { eye: 2, verbal: 2, motor: 4 } }).escalationLevel).toBe('emergency');
    expect(single('ongoing', { avpu: 'U', gcs: { eye: 1, verbal: 1, motor: 1 } }).escalationLevel).toBe('emergency');
    expect(single('ongoing', { avpu: 'asleep' }).escalationLevel).toBeNull();
  });

  it('prompts for a GCS when AVPU is V or less', () => {
    const warning = single('ongoing', { avpu: 'V' }).clinicalWarnings.find((w) => w.code === 'GCS_PROMPT');
    expect(warning.message).toBe('AVPU V - complete a GCS');
    expect(single('ongoing', { avpu: 'V', gcs: { eye: 3, verbal: 4, motor: 6 } }).clinicalWarnings).toEqual([]);
  });

  it('shows a GCS without AVPU but never derives a level from it', () => {
    const result = single('ongoing', { avpu: null, gcs: { eye: 2, verbal: 3, motor: 4 } });
    expect(result.gcsTotal).toBe(9);
    expect(result.escalationLevel).toBeNull();
    expect(result.clinicalWarnings).toContainEqual(expect.objectContaining({ code: 'GCS_REVIEW' }));
  });

  it('validates GCS components', () => {
    expect(gcsTotalOf({ eye: 4, verbal: 5, motor: 6 })).toBe(15);
    expect(() => gcsTotalOf({ eye: 5, verbal: 5, motor: 6 })).toThrow(/gcs.eye/);
    expect(() => gcsTotalOf({ eye: 4, verbal: 5 })).toThrow(/gcs.motor/);
  });

  it('derives pupil and sepsis levels', () => {
    expect(single('ongoing', { abnormalPupillaryResponse: true }).escalationLevel).toBe('emergency');
    expect(single('ongoing', { newSepsisSuspicion: 'sepsis' }).escalationLevel).toBe('medium');
    expect(single('ongoing', { newSepsisSuspicion: 'septic-shock' }).escalationLevel).toBe('high');
  });

  it('prompts sepsis consideration for temperature without escalating', () => {
    const result = single('ongoing', { temperature: 38.2 });
    expect(result.clinicalWarnings).toContainEqual(expect.objectContaining({ code: 'THINK_SEPSIS' }));
    expect(result.escalationLevel).toBeNull();
  });
});

describe('clinical intuition and carer question', () => {
  it('uses the level the clinician selected', () => {
    const result = single('ongoing', { clinicalIntuition: 'yes', escalationTriggers: [{ code: 'CI', level: 'high' }] });
    expect(result.escalationLevel).toBe('high');
    expect(result.pendingEscalationResponses).toEqual([]);
  });

  it('flags a concerned response that has no level yet', () => {
    const result = single('initial', { carerQuestion: 'W' });
    expect(result.pendingEscalationResponses).toEqual([{ code: 'CQ', response: 'W' }]);
    expect(result.escalationLevel).toBeNull();
  });

  it('takes the highest of PEWS and every trigger', () => {
    const result = single('ongoing', { heartRate: 145, escalationTriggers: [{ code: 'CQ', level: 'medium' }], carerQuestion: 'W' });
    expect(result.pewsTotal).toBe(2);
    expect(result.escalationLevel).toBe('medium');
  });

  it('rejects duplicate or unknown triggers', () => {
    expect(() => single('ongoing', { escalationTriggers: [{ code: 'CI', level: 'low' }, { code: 'CI', level: 'high' }] })).toThrow(/at most one CI/);
    expect(() => single('ongoing', { escalationTriggers: [{ code: 'XX', level: 'low' }] })).toThrow(/unknown escalation trigger/);
    expect(() => single('ongoing', { escalationTriggers: [{ code: 'CI', level: 'urgent' }] })).toThrow(/unknown escalation level/);
  });
});
