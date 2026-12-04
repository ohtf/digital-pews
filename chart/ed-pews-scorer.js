// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED-PEWS scorer - PROVISIONAL development policy, not clinically approved.
 *
 * Pure functions that compute the Emergency Department PEWS from raw
 * observations using the ED policy generated from
 * spec/ed-pews-scoring-spec.json. This module never imports the inpatient
 * scorer or configuration: where an ED rule matches the inpatient rule today,
 * it is because the ED canonical JSON says so.
 *
 * Differences from the inpatient scorer:
 * - every observation states its assessment phase, and phases only move
 *   forward ('initial' then 'ongoing');
 * - a total is produced only when every parameter the phase requires is
 *   present. Otherwise pewsTotal is null, and the points recorded so far (a
 *   lower bound on the total) are reported with the missing parameters;
 * - blood pressure is scored only where the phase policy says so. Triage
 *   readings inside the printed red boxes raise a prompt instead;
 * - the four reasons for not recording blood pressure are scored from
 *   { attempted, concern }, so the unprinted fourth code is never invented;
 * - malformed, unknown or out-of-range input throws instead of scoring 0.
 */

import { ED_POLICY } from './ed-pews-scoring-config.js';
import { ageBandAt } from './age-band.js';

const LEVEL_RANK = new Map([
  ['none', 0],
  ['low', 1],
  ['medium', 2],
  ['high', 3],
  ['emergency', 4],
]);
const TRIGGER_CODES = ['CI', 'CQ', 'SC'];
const CLINICAL_INTUITION_RESPONSES = new Set(['yes', 'no', 'skip']);
const SEPSIS_SUSPICION_VALUES = new Set(['none', 'sepsis', 'septic-shock']);
const AVPU_VALUES = new Set(['A', 'V', 'P', 'U', 'asleep']);
const OXYGEN_UNITS = new Set(['%', 'L/min']);
const GCS_MAXIMA = { eye: 4, verbal: 5, motor: 6 };
const EXPLICIT_TRIGGER_CRITERIA = {
  SC: 'other-specific-concern',
  CQ: 'carer-question',
  CI: 'clinical-intuition',
};

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Score a value against ordered bands, treating them as contiguous: each band
 * runs from its own minimum up to the next band's minimum, so a value between
 * two printed boundaries (9.995) belongs to the lower band. Values outside the
 * charted range are rejected rather than scored 0.
 *
 * @param {number} value
 * @param {Array<{min:number, max:number, score:number}>} bands
 * @param {string} field
 * @returns {number}
 */
export function scoreFromContiguousBands(value, bands, field) {
  if (!isFiniteNumber(value)) throw new TypeError(`${field} must be a finite number or null`);
  const lowest = bands[0].min;
  const highest = bands[bands.length - 1].max;
  if (value < lowest || value > highest) {
    throw new RangeError(`${field} ${value} is outside the charted range ${lowest} to ${highest}`);
  }
  for (let i = bands.length - 1; i >= 0; i -= 1) {
    if (value >= bands[i].min) return bands[i].score;
  }
  throw new RangeError(`${field} ${value} matched no band`);
}

function scoreRespiratoryDistress(value, policy) {
  if (value == null) return null;
  if (!Object.hasOwn(policy.respiratoryDistress, value)) {
    throw new TypeError(`unknown respiratoryDistress "${value}"`);
  }
  return policy.respiratoryDistress[value];
}

function scoreCapillaryRefill(value, policy) {
  if (value == null) return null;
  const { thresholdSeconds, score, wholeSeconds } = policy.capillaryRefill;
  if (!isFiniteNumber(value) || value < 0) {
    throw new RangeError('capillaryRefill must be a non-negative number of seconds');
  }
  if (wholeSeconds && !Number.isInteger(value)) {
    throw new RangeError('capillaryRefill must be recorded in whole seconds');
  }
  return value >= thresholdSeconds ? score : 0;
}

function validateDelivery(delivery) {
  if (typeof delivery !== 'object' || !isFiniteNumber(delivery.value) || delivery.value < 0 || !OXYGEN_UNITS.has(delivery.unit)) {
    throw new TypeError('oxygenDelivery must be { value: number >= 0, unit: "%" | "L/min" } or null');
  }
}

function scoreOxygen(observation, bands, policy) {
  const device = observation.oxygenDevice;
  const delivery = observation.oxygenDelivery;
  if (device == null) {
    if (delivery != null) throw new TypeError('oxygenDelivery needs an oxygenDevice');
    return null;
  }
  if (device === 'air') {
    if (delivery != null) throw new TypeError('oxygenDelivery must be null on room air');
    return 0;
  }
  const highFlow = policy.oxygen.highFlowDevices.includes(device);
  if (!highFlow && !policy.oxygen.levelDevices.includes(device)) {
    throw new TypeError(`unknown oxygenDevice "${device}"`);
  }
  if (delivery != null) validateDelivery(delivery);
  if (highFlow && policy.oxygen.deviceOverride) return policy.oxygen.highFlowScore;
  // A device without a delivery level is an incomplete oxygen observation.
  if (delivery == null) return null;
  if (highFlow && delivery.unit === 'L/min') {
    throw new TypeError('high-flow support is scored by oxygen percentage; the L/min scale excludes high-flow delivery');
  }
  const scale = delivery.unit === 'L/min' ? bands.oxygenDeliveryLpm : bands.oxygenDeliveryPercent;
  return scoreFromContiguousBands(delivery.value, scale, 'oxygenDelivery');
}

function derogationFor(value, policy) {
  if (value == null) return null;
  if (typeof value !== 'object' || typeof value.attempted !== 'boolean' || typeof value.concern !== 'boolean') {
    throw new TypeError('bloodPressureDerogation must be { attempted: boolean, concern: boolean } or null');
  }
  return policy.bloodPressureDerogations.find(
    (derogation) => derogation.attempted === value.attempted && derogation.concern === value.concern,
  );
}

function assessBloodPressure(observation, ageBand, phasePolicy, bands, policy) {
  const systolic = observation.bloodPressureSystolic;
  const diastolic = observation.bloodPressureDiastolic;
  if (systolic != null && (!isFiniteNumber(systolic) || systolic < 0)) {
    throw new TypeError('bloodPressureSystolic must be a non-negative number or null');
  }
  if (diastolic != null && (!isFiniteNumber(diastolic) || diastolic < 0)) {
    throw new TypeError('bloodPressureDiastolic must be a non-negative number or null');
  }
  if (systolic != null && diastolic != null && diastolic > systolic) {
    throw new RangeError('bloodPressureDiastolic is higher than the systolic value');
  }
  const derogation = derogationFor(observation.bloodPressureDerogation, policy);
  if (systolic != null && derogation) {
    throw new TypeError('record a blood pressure or a reason for not recording it, not both');
  }

  if (phasePolicy.bloodPressure === 'warning-zones') {
    const warnings = [];
    const zone = policy.triageBloodPressureZones[ageBand];
    if (systolic != null && (systolic < zone.below || systolic >= zone.atOrAbove)) {
      warnings.push({
        code: 'TRIAGE_BP_ZONE',
        criterion: systolic < zone.below ? 'triage-systolic-low' : 'triage-systolic-high',
        message: `Triage systolic ${systolic} mmHg is in a red box - review`,
      });
    } else if (systolic == null && derogation?.concern) {
      warnings.push({
        code: 'TRIAGE_BP_CONCERN',
        criterion: 'triage-blood-pressure-not-recorded-with-concern',
        message: `Blood pressure ${derogation.label.toLowerCase()} - review`,
      });
    }
    return { scored: false, score: null, derogation, warnings };
  }

  if (systolic != null) {
    return {
      scored: true,
      score: scoreFromContiguousBands(systolic, bands.bloodPressureSystolic, 'bloodPressureSystolic'),
      derogation: null,
      warnings: [],
    };
  }
  return { scored: true, score: derogation ? derogation.score : null, derogation, warnings: [] };
}

/**
 * Sum of the GCS components, validating each, or null when not recorded.
 * @param {{eye:number, verbal:number, motor:number}|null|undefined} gcs
 * @returns {number|null}
 */
export function gcsTotalOf(gcs) {
  if (gcs == null) return null;
  if (typeof gcs !== 'object') throw new TypeError('gcs must be { eye, verbal, motor } or null');
  let total = 0;
  for (const [component, maximum] of Object.entries(GCS_MAXIMA)) {
    const value = gcs[component];
    if (!Number.isInteger(value) || value < 1 || value > maximum) {
      throw new RangeError(`gcs.${component} must be a whole number from 1 to ${maximum}`);
    }
    total += value;
  }
  return total;
}

function deriveNonScoreEscalation(observation, policy) {
  const decisions = [];
  const clinicalWarnings = [];
  const avpu = observation.avpu;

  if (avpu != null && !AVPU_VALUES.has(avpu)) throw new TypeError(`unknown avpu value "${avpu}"`);
  const avpuLevel = avpu == null ? undefined : policy.avpu.triggers[avpu];
  if (avpuLevel) {
    decisions.push({ code: 'SC', level: avpuLevel, criterion: `avpu-${avpu.toLowerCase()}`, origin: 'derived' });
  }

  const gcsTotal = gcsTotalOf(observation.gcs);
  if (avpu != null && policy.avpu.gcsPrompt.includes(avpu) && gcsTotal == null) {
    clinicalWarnings.push({
      code: 'GCS_PROMPT',
      criterion: 'avpu-v-or-less-without-gcs',
      message: `AVPU ${avpu} - complete a GCS`,
    });
  }
  if (avpu == null && gcsTotal != null) {
    clinicalWarnings.push({
      code: 'GCS_REVIEW',
      criterion: 'gcs-without-avpu',
      message: `GCS ${gcsTotal} recorded without AVPU - conscious-level escalation needs clinical judgement`,
    });
  }

  const pupils = observation.abnormalPupillaryResponse;
  if (pupils != null && typeof pupils !== 'boolean') {
    throw new TypeError('abnormalPupillaryResponse must be a boolean or null');
  }
  if (pupils === true) {
    decisions.push({ code: 'SC', level: policy.abnormalPupillaryResponse, criterion: 'abnormal-pupillary-response', origin: 'derived' });
  }

  const sepsis = observation.newSepsisSuspicion;
  if (sepsis != null && !SEPSIS_SUSPICION_VALUES.has(sepsis)) {
    throw new TypeError(`unknown newSepsisSuspicion value "${sepsis}"`);
  }
  if (sepsis === 'sepsis' || sepsis === 'septic-shock') {
    decisions.push({ code: 'SC', level: policy.newSepsisSuspicion[sepsis], criterion: `new-suspicion-of-${sepsis}`, origin: 'derived' });
  }

  const temperature = observation.temperature;
  if (temperature != null && !isFiniteNumber(temperature)) {
    throw new TypeError('temperature must be a finite number or null');
  }
  if (temperature != null && temperature >= policy.temperature.hotZoneFrom) {
    clinicalWarnings.push({ code: 'THINK_SEPSIS', criterion: 'temperature-at-or-above-38', message: 'Temperature ≥38°C - think sepsis' });
  } else if (temperature != null && temperature < policy.temperature.coldZoneTo) {
    clinicalWarnings.push({ code: 'THINK_SEPSIS', criterion: 'temperature-below-36', message: 'Temperature <36°C - think sepsis' });
  }

  return { decisions, clinicalWarnings, gcsTotal };
}

function hostTriggerDecisions(observation) {
  const triggers = observation.escalationTriggers ?? [];
  if (!Array.isArray(triggers)) throw new TypeError('escalationTriggers must be an array');
  for (const code of TRIGGER_CODES) {
    if (triggers.filter((trigger) => trigger?.code === code).length > 1) {
      throw new TypeError(`escalationTriggers must contain at most one ${code} decision`);
    }
  }
  return triggers.map((trigger) => {
    if (!trigger || !TRIGGER_CODES.includes(trigger.code)) {
      throw new TypeError(`unknown escalation trigger code "${trigger?.code}"`);
    }
    if (!LEVEL_RANK.has(trigger.level)) throw new TypeError(`unknown escalation level "${trigger.level}"`);
    return { code: trigger.code, level: trigger.level, criterion: EXPLICIT_TRIGGER_CRITERIA[trigger.code], origin: 'host-selected' };
  });
}

function pendingConcernResponses(observation, hostDecisions, phase, phasePolicy) {
  const { clinicalIntuition, carerQuestion } = observation;
  if (clinicalIntuition != null && !CLINICAL_INTUITION_RESPONSES.has(clinicalIntuition)) {
    throw new TypeError(`unknown clinicalIntuition response "${clinicalIntuition}"`);
  }
  const carerResponses = [...phasePolicy.carerQuestion.responses, 'skip'];
  if (carerQuestion != null && !carerResponses.includes(carerQuestion)) {
    throw new TypeError(`carerQuestion "${carerQuestion}" is not a response for ${phase} observations`);
  }
  const ciDecision = hostDecisions.find((decision) => decision.code === 'CI');
  const cqDecision = hostDecisions.find((decision) => decision.code === 'CQ');
  if (ciDecision && clinicalIntuition && clinicalIntuition !== 'yes') {
    throw new TypeError('CI escalation decision requires clinicalIntuition "yes" or an omitted raw response');
  }
  if (cqDecision && carerQuestion && carerQuestion !== 'W') {
    throw new TypeError('CQ escalation decision requires carerQuestion "W" or an omitted raw response');
  }
  const pending = [];
  if (clinicalIntuition === 'yes' && !ciDecision) pending.push({ code: 'CI', response: 'yes' });
  if (carerQuestion === 'W' && !cqDecision) pending.push({ code: 'CQ', response: 'W' });
  return pending;
}

/**
 * Escalation level for a PEWS total, or null for no escalation.
 * @param {number} total
 * @param {object} [policy]
 * @returns {'low'|'medium'|'high'|'emergency'|null}
 */
export function edEscalationLevelFromScore(total, policy = ED_POLICY) {
  if (!isFiniteNumber(total) || total < 0) throw new RangeError('PEWS total must be a non-negative number');
  const level = policy.escalationLevels.find((candidate) => total >= candidate.min && (candidate.max === null || total <= candidate.max));
  return level ? level.level : null;
}

/**
 * Score one observation set in a known age band and phase.
 *
 * @param {string} ageBand
 * @param {object} observation - raw ED observation including `phase`
 * @param {object} [policy]
 * @returns {{ total:number|null, partialTotal:number, complete:boolean, missingParameters:string[], fields:object, bloodPressure:object }}
 */
export function scoreEdObservation(ageBand, observation, policy = ED_POLICY) {
  const bands = policy.scoringBands[ageBand];
  if (!bands) throw new TypeError(`unknown ED age band "${ageBand}"`);
  if (!policy.phases.order.includes(observation.phase)) {
    throw new TypeError(`phase must be one of ${policy.phases.order.join(', ')}`);
  }
  const phasePolicy = policy.phases[observation.phase];
  const numeric = (field, key = field) => (observation[field] == null ? null : scoreFromContiguousBands(observation[field], bands[key], field));
  const bloodPressure = assessBloodPressure(observation, ageBand, phasePolicy, bands, policy);

  const fields = {
    respiratoryRate: numeric('respiratoryRate'),
    respiratoryDistress: scoreRespiratoryDistress(observation.respiratoryDistress, policy),
    oxygenSaturation: numeric('oxygenSaturation'),
    oxygen: scoreOxygen(observation, bands, policy),
    heartRate: numeric('heartRate'),
    ...(bloodPressure.scored ? { bloodPressure: bloodPressure.score } : {}),
    capillaryRefill: scoreCapillaryRefill(observation.capillaryRefill, policy),
  };

  const missingParameters = phasePolicy.requiredParameters.filter((parameter) => fields[parameter] == null);
  const partialTotal = Object.values(fields).reduce((sum, value) => sum + (value ?? 0), 0);
  const complete = missingParameters.length === 0;
  return { total: complete ? partialTotal : null, partialTotal, complete, missingParameters, fields, bloodPressure };
}

function decorate(observation, ageBand, policy) {
  const phasePolicy = policy.phases[observation.phase];
  const hostDecisions = hostTriggerDecisions(observation);
  const derived = deriveNonScoreEscalation(observation, policy);
  const scored = scoreEdObservation(ageBand, observation, policy);
  const pendingEscalationResponses = pendingConcernResponses(observation, hostDecisions, observation.phase, phasePolicy);
  const decisions = [...hostDecisions, ...derived.decisions];

  const scoreEscalationLevel = scored.complete ? edEscalationLevelFromScore(scored.total, policy) : null;
  const reasons = [];
  if (scoreEscalationLevel) {
    reasons.push({ code: 'P', level: scoreEscalationLevel, criterion: 'pews', origin: 'derived' });
  }
  // Missing parameters can only add points, so the points recorded so far are
  // a lower bound: escalating on them never exceeds the complete-set level.
  if (!scored.complete && policy.incompleteSet.partialTotalEscalates) {
    const partialLevel = edEscalationLevelFromScore(scored.partialTotal, policy);
    if (partialLevel) reasons.push({ code: 'P', level: partialLevel, criterion: 'pews-incomplete', origin: 'derived' });
  }
  reasons.push(...decisions.filter((decision) => decision.level !== 'none'));
  const escalationLevel = reasons.reduce(
    (highest, reason) => (LEVEL_RANK.get(reason.level) > LEVEL_RANK.get(highest ?? 'none') ? reason.level : highest),
    null,
  );

  return {
    ...observation,
    profile: policy.profile,
    policyRevision: policy.revision,
    ageBand,
    pewsTotal: scored.total,
    partialTotal: scored.partialTotal,
    complete: scored.complete,
    missingParameters: scored.missingParameters,
    scoreBreakdown: scored.fields,
    bloodPressureScored: scored.bloodPressure.scored,
    bloodPressureDerogationLabel: scored.bloodPressure.derogation?.label ?? null,
    bloodPressureDerogationCode: scored.bloodPressure.derogation?.printedCode ?? null,
    gcsTotal: derived.gcsTotal,
    scoreEscalationLevel,
    escalationLevel,
    escalationReasons: reasons,
    escalationDecisions: decisions,
    pendingEscalationResponses,
    clinicalWarnings: [...scored.bloodPressure.warnings, ...derived.clinicalWarnings],
  };
}

/**
 * Decorate a patient's ED observations with their age band, PEWS result,
 * completeness, escalation level and provenance. Throws on any malformed,
 * out-of-order or out-of-range observation, naming the observation.
 *
 * @param {{dob:string}} patient
 * @param {Array<object>} observations - chronological raw ED observations
 * @param {object} [policy]
 * @returns {Array<object>}
 */
export function scoreEdObservationsForPatient(patient, observations, policy = ED_POLICY) {
  if (!patient || !patient.dob) {
    throw new TypeError('ED-PEWS needs the patient date of birth to select an age band');
  }
  if (!Array.isArray(observations)) throw new TypeError('observations must be an array');

  let previousTime = -Infinity;
  let previousPhaseIndex = 0;
  return observations.map((observation, index) => {
    const label = observation?.id ?? `#${index + 1}`;
    try {
      if (!observation || typeof observation !== 'object') throw new TypeError('observation must be an object');
      const time = Date.parse(observation.timestamp);
      if (!Number.isFinite(time)) throw new TypeError('timestamp is missing or invalid');
      if (time < previousTime) throw new TypeError('observations must be in chronological order');
      previousTime = time;

      const phaseIndex = policy.phases.order.indexOf(observation.phase);
      if (phaseIndex === -1) throw new TypeError(`phase must be one of ${policy.phases.order.join(', ')}`);
      if (phaseIndex < previousPhaseIndex) {
        const current = policy.phases[observation.phase].shortLabel;
        const previous = policy.phases[policy.phases.order[previousPhaseIndex]].shortLabel.toLowerCase();
        throw new TypeError(`${current} observations cannot follow ${previous} observations`);
      }
      previousPhaseIndex = phaseIndex;

      const ageBand = ageBandAt(patient.dob, observation.timestamp, policy.ageBandBounds);
      if (!ageBand) throw new RangeError('timestamp is before the date of birth');
      return decorate(observation, ageBand, policy);
    } catch (error) {
      error.message = `observation ${label}: ${error.message}`;
      throw error;
    }
  });
}
