// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * Pure builders / renderers for the canonical ED-PEWS scoring spec.
 *
 * Single source of truth: spec/ed-pews-scoring-spec.json
 *
 * The ED profile is generated separately from the inpatient NPEWS profile so
 * the two clinical policies can diverge without either importing the other.
 * Only structural helpers (band expansion and age-bound validation) are shared
 * with scripts/scoring-spec.mjs.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildScoringBands, buildAgeBandBounds, scoreToColor } from './scoring-spec.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const ED_SPEC_PATH = join(__dirname, '..', 'spec', 'ed-pews-scoring-spec.json');
export const ED_CONFIG_PATH = join(__dirname, '..', 'chart', 'ed-pews-scoring-config.js');
export const ED_TABLES_MD_PATH = join(__dirname, '..', 'spec', 'ed-pews-scoring-tables.generated.md');

export const ED_GEN_START = '// <<< GENERATED ED-PEWS POLICY START - do not edit by hand; run `npm run generate:scoring` >>>';
export const ED_GEN_END = '// <<< GENERATED ED-PEWS POLICY END >>>';

export const ED_PARAM_ORDER = [
  'respiratoryRate',
  'heartRate',
  'bloodPressureSystolic',
  'oxygenSaturation',
  'oxygenDeliveryPercent',
  'oxygenDeliveryLpm',
];

const PARAM_LABELS = {
  respiratoryRate: 'Respiratory rate (breaths/min)',
  heartRate: 'Heart rate (bpm)',
  bloodPressureSystolic: 'Blood pressure - systolic, ongoing observations (mmHg)',
  oxygenSaturation: 'Oxygen saturation (SpO\u2082 %)',
  oxygenDeliveryPercent: 'Oxygen delivery (%)',
  oxygenDeliveryLpm: 'Oxygen delivery (L/min)',
};

const PHASE_BLOOD_PRESSURE_MODES = new Set(['scored', 'warning-zones']);
const REQUIRED_PARAMETERS = new Set([
  'respiratoryRate', 'respiratoryDistress', 'oxygenSaturation', 'oxygen',
  'heartRate', 'bloodPressure', 'capillaryRefill',
]);
const LEVELS = new Set(['low', 'medium', 'high', 'emergency']);

export function loadEdSpec(path = ED_SPEC_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function assert(condition, message) {
  if (!condition) throw new Error(`ed-pews-scoring-spec: ${message}`);
}

function validateSpec(spec) {
  assert(spec.meta?.profile === 'ed-pews', 'meta.profile must be "ed-pews"');
  assert(typeof spec.meta?.revision === 'string' && spec.meta.revision, 'meta.revision is required');
  const phases = spec.phases;
  assert(Array.isArray(phases?.order) && phases.order.length > 0, 'phases.order is required');
  for (const phase of phases.order) {
    const p = phases[phase];
    assert(p, `phase "${phase}" is not defined`);
    assert(PHASE_BLOOD_PRESSURE_MODES.has(p.bloodPressure), `phase "${phase}" has unknown bloodPressure mode "${p.bloodPressure}"`);
    assert(Array.isArray(p.carerQuestion?.responses) && p.carerQuestion.responses.length > 0, `phase "${phase}" needs carer question responses`);
    for (const parameter of p.requiredParameters) {
      assert(REQUIRED_PARAMETERS.has(parameter), `phase "${phase}" requires unknown parameter "${parameter}"`);
    }
    if (p.bloodPressure === 'warning-zones') {
      assert(!p.requiredParameters.includes('bloodPressure'), `phase "${phase}" cannot require an unscored blood pressure`);
    }
  }
  for (const ageBand of spec.ageBands) {
    const zone = spec.triageBloodPressureZones[ageBand];
    assert(zone && zone.below < zone.atOrAbove, `triage blood pressure zones for "${ageBand}" are invalid`);
  }
  const keys = new Set();
  for (const d of spec.bloodPressureDerogations) {
    assert(typeof d.attempted === 'boolean' && typeof d.concern === 'boolean', 'derogations need boolean attempted/concern');
    const key = `${d.attempted}:${d.concern}`;
    assert(!keys.has(key), `duplicate derogation ${key}`);
    keys.add(key);
    assert(d.score === 0 || d.score === 4, 'derogation scores must be 0 or 4');
  }
  assert(keys.size === 4, 'all four attempted/concern combinations must be defined');
  for (const level of Object.values(spec.nonScoring.avpu.triggers)) assert(LEVELS.has(level), `unknown AVPU level "${level}"`);
  assert(LEVELS.has(spec.nonScoring.abnormalPupillaryResponse.level), 'unknown pupil level');
  for (const key of ['sepsis', 'septic-shock']) assert(LEVELS.has(spec.nonScoring.newSepsisSuspicion[key]), `unknown ${key} level`);
  let expectedMin = 1;
  for (const level of spec.escalation.levels) {
    assert(LEVELS.has(level.level), `unknown escalation level "${level.level}"`);
    assert(level.min === expectedMin, `escalation level "${level.level}" must start at ${expectedMin}`);
    expectedMin = level.max === null ? null : level.max + 1;
  }
  assert(expectedMin === null, 'the final escalation level must be open-ended');
}

/**
 * The runtime ED policy object, exactly as it is embedded in
 * chart/ed-pews-scoring-config.js.
 */
export function buildEdPolicy(spec) {
  validateSpec(spec);
  const scoringBands = {};
  for (const ageBand of spec.ageBands) scoringBands[ageBand] = buildScoringBands(spec, ageBand);
  const ageBandLabels = {};
  for (const ageBand of spec.ageBands) ageBandLabels[ageBand] = spec.ageBandDisplay[ageBand].label;
  const phases = { order: [...spec.phases.order] };
  for (const phase of spec.phases.order) {
    const p = spec.phases[phase];
    phases[phase] = {
      label: p.label,
      shortLabel: p.shortLabel,
      carerQuestion: { prompt: p.carerQuestion.prompt, responses: [...p.carerQuestion.responses] },
      bloodPressure: p.bloodPressure,
      requiredParameters: [...p.requiredParameters],
    };
  }
  return {
    profile: spec.meta.profile,
    revision: spec.meta.revision,
    ageBands: [...spec.ageBands],
    ageBandBounds: buildAgeBandBounds(spec),
    ageBandLabels,
    scoringBands,
    phases,
    triageBloodPressureZones: spec.triageBloodPressureZones,
    bloodPressureDerogations: spec.bloodPressureDerogations,
    respiratoryDistress: spec.categorical.respiratoryDistress,
    capillaryRefill: {
      thresholdSeconds: spec.categorical.capillaryRefill.thresholdSeconds,
      score: spec.categorical.capillaryRefill.score,
      wholeSeconds: spec.categorical.capillaryRefill.wholeSeconds,
    },
    oxygen: {
      highFlowDevices: spec.categorical.oxygen.highFlowDevices,
      levelDevices: spec.categorical.oxygen.levelDevices,
      deviceOverride: spec.categorical.oxygen.deviceOverride,
      highFlowScore: spec.categorical.oxygen.highFlowScore,
    },
    temperature: spec.nonScoring.temperature.display,
    avpu: { triggers: spec.nonScoring.avpu.triggers, gcsPrompt: spec.nonScoring.avpu.gcsPrompt },
    abnormalPupillaryResponse: spec.nonScoring.abnormalPupillaryResponse.level,
    newSepsisSuspicion: {
      sepsis: spec.nonScoring.newSepsisSuspicion.sepsis,
      'septic-shock': spec.nonScoring.newSepsisSuspicion['septic-shock'],
    },
    escalationLevels: spec.escalation.levels.map(({ level, min, max, label }) => ({ level, min, max, label })),
    incompleteSet: {
      showPartialTotal: spec.incompleteSet.showPartialTotal,
      partialTotalEscalates: spec.incompleteSet.partialTotalEscalates,
    },
  };
}

/**
 * Render the `const ED_POLICY = deepFreeze({...});` statement that sits between
 * the generation markers in chart/ed-pews-scoring-config.js.
 */
export function renderEdConfigBlock(spec) {
  const json = JSON.stringify(buildEdPolicy(spec), null, 2);
  return `const ED_POLICY = deepFreeze(${json});`;
}

export function spliceEdConfig(configSource, spec) {
  const startIdx = configSource.indexOf(ED_GEN_START);
  const endIdx = configSource.indexOf(ED_GEN_END);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('ed-pews-scoring-spec: generation markers not found in config source');
  }
  const before = configSource.slice(0, startIdx + ED_GEN_START.length);
  const after = configSource.slice(endIdx);
  return `${before}\n${renderEdConfigBlock(spec)}\n${after}`;
}

// ---------------------------------------------------------------------------
// Markdown generation
// ---------------------------------------------------------------------------

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function fmtRange(spec, band) {
  const { min, max, score } = band;
  const range = max === spec.sentinels.rate ? `${min}+` : `${min}\u2013${max}`;
  return `${range} \u2192 ${score} (${capitalise(scoreToColor(spec, score))})`;
}

function fmtLevelRange(level) {
  return level.max === null ? `${level.min}+` : `${level.min}\u2013${level.max}`;
}

export function renderEdTablesMarkdown(spec) {
  const policy = buildEdPolicy(spec);
  const bands = spec.ageBands;
  const header = `| ${bands.map((b) => policy.ageBandLabels[b]).join(' | ')} |`;
  const divider = `| ${bands.map(() => '---').join(' | ')} |`;

  const sections = ED_PARAM_ORDER.map((param) => {
    const cells = bands.map((ageBand) => policy.scoringBands[ageBand][param].map((band) => fmtRange(spec, band)).join('<br>'));
    return `### ${PARAM_LABELS[param]}\n\n${header}\n${divider}\n| ${cells.join(' | ')} |\n`;
  }).join('\n');

  const phaseRows = policy.phases.order.map((phase) => {
    const p = policy.phases[phase];
    const bp = p.bloodPressure === 'scored' ? 'Scored on the bands' : 'Plotted, not scored; red-box prompt';
    return `| ${p.label} | \`${phase}\` | ${p.carerQuestion.prompt} (${p.carerQuestion.responses.join('/')}) | ${bp} | ${p.requiredParameters.join(', ')} |`;
  }).join('\n');

  const zoneRows = bands.map((ageBand) => {
    const z = policy.triageBloodPressureZones[ageBand];
    return `| ${policy.ageBandLabels[ageBand]} | below ${z.below} | ${z.atOrAbove} or above |`;
  }).join('\n');

  const derogationRows = policy.bloodPressureDerogations.map((d) =>
    `| ${d.label} | ${d.printedCode ? `\`${d.printedCode}\`` : 'none printed'} | ${d.attempted} | ${d.concern} | ${d.score} |`,
  ).join('\n');

  const rd = Object.entries(policy.respiratoryDistress)
    .map(([k, v]) => `| ${k} | ${v} (${capitalise(scoreToColor(spec, v))}) |`).join('\n');

  const oxy = policy.oxygen;
  const deviceRule = oxy.deviceOverride
    ? `**Score ${oxy.highFlowScore}, overriding the delivery level:** ${oxy.highFlowDevices.join(', ')} (High Flow, BiPAP, CPAP)`
    : `**Recorded, not scored:** ${oxy.highFlowDevices.join(', ')}; score the delivery level instead`;

  const avpu = Object.entries(policy.avpu.triggers).map(([k, v]) => `${k} \u2192 ${capitalise(v)}`).join('; ');

  const provisional = spec.provisionalChoices
    .map((c) => `- **${c.id}:** ${c.summary} Evidence: ${c.evidence}`).join('\n');

  return `<!-- GENERATED FILE - do not edit by hand.
     Source of truth: spec/ed-pews-scoring-spec.json
     Regenerate with: npm run generate:scoring -->

# ED-PEWS Scoring - Unified Reference Table

> **${spec.meta.status}**
>
> Revision \`${spec.meta.revision}\`. ${spec.meta.source}
>
> ${spec.meta.verified}

## Assessment phases

| Phase | Code | Carer question | Blood pressure | Required for a total |
| --- | --- | --- | --- | --- |
${phaseRows}

## Numerically scored vital signs

${sections}
### Triage blood pressure red boxes (systolic mmHg)

| Age band | Lower box | Upper box |
| --- | --- | --- |
${zoneRows}

### Reasons for not recording blood pressure

| Reason | Printed code | Attempted | Concern | Scores |
| --- | --- | --- | --- | --- |
${derogationRows}

## Categorical parameters

### Respiratory distress

| Severity | Score |
| --- | --- |
${rd}

### Capillary refill time

| Range | Score |
| --- | --- |
| \u2264 2 seconds | 0 (White) |
| \u2265 ${policy.capillaryRefill.thresholdSeconds} seconds | ${policy.capillaryRefill.score} (Orange) |

Whole seconds only.

### Respiratory support device

- ${deviceRule}
- **Scored per delivery level:** ${oxy.levelDevices.join(', ')} (Nasal prongs, Face mask, Head box, Non-rebreather)

## Not numerically scored

- **Temperature:** think sepsis at ${spec.nonScoring.temperature.triggers.high} or ${spec.nonScoring.temperature.triggers.low}.
- **AVPU:** ${avpu}. Prompt for GCS at ${policy.avpu.gcsPrompt.join(', ')}. GCS is displayed, never mapped to a level.
- **Abnormal pupillary response:** ${capitalise(policy.abnormalPupillaryResponse)}.
- **New suspicion of sepsis:** ${capitalise(policy.newSepsisSuspicion.sepsis)}; septic shock: ${capitalise(policy.newSepsisSuspicion['septic-shock'])}.

## Incomplete observation sets

No PEWS total unless every required parameter for the phase is present. Partial points shown: ${policy.incompleteSet.showPartialTotal ? 'yes' : 'no'}. Partial points escalate on their own: ${policy.incompleteSet.partialTotalEscalates ? 'yes' : 'no'}.

## Escalation (PEWS total \u2192 level)

| Level | PEWS total |
| --- | --- |
${policy.escalationLevels.map((l) => `| ${l.label} | ${fmtLevelRange(l)} |`).join('\n')}

## Provisional choices awaiting national confirmation

${provisional}
`;
}
