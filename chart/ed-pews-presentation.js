// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED-PEWS presentation: wording, cells and status panels for the ED profile.
 *
 * Display only. Every score, completeness decision and escalation level comes
 * from chart/ed-pews-scorer.js; these functions describe those results and
 * never compute clinical outcomes of their own.
 */

import { ED_POLICY } from './ed-pews-scoring-config.js';
import { gcsTotalOf } from './ed-pews-scorer.js';

export const ED_PARAMETER_LABELS = {
  respiratoryRate: 'respiratory rate',
  respiratoryDistress: 'respiratory distress',
  oxygenSaturation: 'SpO\u2082',
  oxygen: 'oxygen',
  heartRate: 'heart rate',
  bloodPressure: 'blood pressure',
  capillaryRefill: 'CRT',
};

export const ED_CRITERION_LABELS = {
  'pews-incomplete': 'PEWS so far, incomplete',
};

const WARNING_STATUS = {
  THINK_SEPSIS: 'Think sepsis',
  TRIAGE_BP_ZONE: 'Check BP',
  TRIAGE_BP_CONCERN: 'Check BP',
  GCS_PROMPT: 'Do GCS',
  GCS_REVIEW: 'Review GCS',
};

const MISSING = { label: '\u2014', color: '#f0f0f0', textColor: '#888' };

export function edPhaseLabel(phase) {
  return ED_POLICY.phases[phase]?.label ?? 'Unknown phase';
}

export function edMissingText(observation) {
  return (observation.missingParameters || []).map((parameter) => ED_PARAMETER_LABELS[parameter] || parameter).join(', ');
}

/** PEWS as displayed: the total, or the points so far as a minimum. */
export function edScoreText(observation) {
  if (observation.complete === false) {
    return observation.partialTotal > 0 ? `\u2265${observation.partialTotal}` : '\u2013';
  }
  return observation.pewsTotal == null ? '\u2013' : String(observation.pewsTotal);
}

export function edStatusLabel(observation, escalationMeta) {
  const meta = escalationMeta[observation.escalationLevel];
  if (meta) return observation.complete === false ? `${meta.label} (at least)` : meta.label;
  if (observation.complete === false) return 'Incomplete';
  if ((observation.pendingEscalationResponses || []).length > 0) return 'Level required';
  const warning = (observation.clinicalWarnings || [])[0];
  if (warning) return WARNING_STATUS[warning.code] || 'Review';
  return 'Normal';
}

function derogationFor(observation) {
  const recorded = observation.bloodPressureDerogation;
  if (!recorded) return null;
  return ED_POLICY.bloodPressureDerogations.find(
    (derogation) => derogation.attempted === recorded.attempted && derogation.concern === recorded.concern,
  ) || null;
}

// ---- Chart rows ---------------------------------------------

/** Boxed label for a recorded reason: the printed code, never an invented one. */
export function edDerogationLines(observation) {
  const derogation = derogationFor(observation);
  if (!derogation) return null;
  return [
    { text: derogation.printedCode || 'No BP' },
    { text: derogation.concern ? 'concern' : 'no concern', color: derogation.concern ? '#d4351c' : '#505a5f' },
  ];
}

export function edBloodPressureTooltip(observation) {
  const triage = ED_POLICY.phases[observation.phase]?.bloodPressure === 'warning-zones' ? ' (triage: not scored)' : '';
  const sys = observation.bloodPressureSystolic;
  const dia = observation.bloodPressureDiastolic;
  if (sys != null) return `${dia != null ? `${sys}/${dia}` : `${sys} systolic`} mmHg${triage}`;
  const derogation = derogationFor(observation);
  if (derogation) {
    const code = derogation.printedCode ? ` (${derogation.printedCode})` : ' (no printed code)';
    return `${derogation.label}${code}${triage}`;
  }
  return `Not recorded${triage}`;
}

// Name the phase only where it starts, so narrow columns stay legible; the
// cell shading and tooltip still identify every observation's phase.
export function edPhaseCell(observation, index = 0, inView = []) {
  const phase = ED_POLICY.phases[observation.phase];
  if (!phase) return MISSING;
  const continues = index > 0 && inView[index - 1]?.phase === observation.phase;
  return {
    label: continues ? '' : phase.shortLabel,
    color: observation.phase === ED_POLICY.phases.order[0] ? '#dde4ee' : '#ffffff',
    textColor: '#0b0c0c',
  };
}

export function edPhaseTooltip(observation) {
  return edPhaseLabel(observation.phase);
}

export function edCarerCell(observation) {
  const response = observation.carerQuestion;
  if (response == null) return MISSING;
  return {
    label: response === 'skip' ? 'Skip' : response,
    color: '#ffffff',
    textColor: response === 'W' ? '#d4351c' : '#0b0c0c',
  };
}

const CARER_RESPONSES = { W: 'Worse', S: 'Same', B: 'Better', A: 'Parent/carer asleep', U: 'Unavailable', skip: 'Skipped' };

export function edCarerTooltip(observation) {
  const phase = ED_POLICY.phases[observation.phase];
  const response = CARER_RESPONSES[observation.carerQuestion] || 'Not recorded';
  return phase ? `${response} - "${phase.carerQuestion.prompt}"` : response;
}

export function edCrtCell(observation, getBandColour) {
  const value = observation.capillaryRefill;
  if (value == null) return MISSING;
  const { thresholdSeconds } = ED_POLICY.capillaryRefill;
  return { label: `${value}s`, color: getBandColour(value >= thresholdSeconds ? 'orange' : 'white'), textColor: '#0b0c0c' };
}

const AVPU_COLOURS = { A: 'white', V: 'orange', P: 'pink', U: 'pink', asleep: 'white' };

export function edAvpuGcsCell(observation, getBandColour) {
  const avpu = observation.avpu;
  const gcs = gcsTotalOf(observation.gcs);
  if (avpu == null && gcs == null) return MISSING;
  const avpuText = avpu === 'asleep' ? 'Asleep' : avpu;
  const label = [avpuText, gcs == null ? null : String(gcs)].filter(Boolean).join('\u00b7');
  return { label, color: getBandColour(AVPU_COLOURS[avpu] || 'white'), textColor: '#0b0c0c' };
}

export function edAvpuGcsTooltip(observation) {
  const parts = [];
  if (observation.avpu != null) parts.push(`AVPU ${observation.avpu}`);
  const gcs = gcsTotalOf(observation.gcs);
  if (gcs != null) {
    const { eye, verbal, motor } = observation.gcs;
    parts.push(`GCS ${gcs} (E${eye} V${verbal} M${motor})`);
  }
  return parts.length ? parts.join(' \u00b7 ') : 'Not recorded';
}

// ---- Status panels ------------------------------------------

/** Update the identity strip mounted by <ed-pews-chart>, if present. */
function renderIdentity(banner, latest) {
  const phase = banner.getRootNode().querySelector('.ed-identity__phase');
  if (!phase) return;
  phase.textContent = latest ? edPhaseLabel(latest.phase) : '';
}

export function renderEdBanner(banner, latest, helpers) {
  renderIdentity(banner, latest);
  if (!latest) {
    banner.style.display = 'none';
    return;
  }
  const { escalationMeta, escalationReasonText, observationNotices } = helpers;
  const meta = escalationMeta[latest.escalationLevel];
  const incomplete = latest.complete === false;
  const pending = (latest.pendingEscalationResponses || []).length > 0;
  const reasons = (latest.escalationReasons || []).map(escalationReasonText).filter(Boolean);
  const noneDecisions = (latest.escalationDecisions || [])
    .filter((decision) => decision.level === 'none')
    .map(escalationReasonText)
    .filter(Boolean);
  const notices = observationNotices(latest);

  const actions = [];
  if (incomplete) {
    const sofar = latest.partialTotal > 0 ? ` ${latest.partialTotal} points so far.` : '';
    actions.push(`Incomplete set: ${edMissingText(latest)} not recorded.${sofar}`);
  }
  if (meta) actions.push(meta.action);
  else if (pending) actions.push('Record an escalation level.');
  else if (!incomplete) actions.push(notices.length ? 'Review the prompt.' : 'No escalation indicated.');

  const source = reasons.length ? reasons.join(', ') : (incomplete ? 'no complete PEWS' : 'PEWS (Normal)');
  const detail = [
    `Source: ${source}`,
    noneDecisions.length ? `Recorded: ${noneDecisions.join(', ')}` : null,
    ...notices,
  ].filter(Boolean).join(' \u00b7 ');

  banner.style.display = 'flex';
  banner.className = `escalation-banner escalation-banner--${latest.escalationLevel || 'normal'}${incomplete ? ' escalation-banner--incomplete' : ''}`;
  banner.innerHTML = `
    <span class="escalation-banner__level">${edStatusLabel(latest, escalationMeta)}</span>
    <span class="escalation-banner__score">PEWS ${edScoreText(latest)}</span>
    <span class="escalation-banner__action">${actions.join(' ')}</span>
    <span class="escalation-banner__reason">${detail}</span>
  `;
}

export function renderEdFooter(footer, latest, helpers) {
  if (!latest) {
    footer.innerHTML = '';
    return;
  }
  const { escalationMeta, escalationReasonText, observationNotices, fmtDateTime } = helpers;
  const level = latest.escalationLevel;
  const triggers = (latest.escalationReasons || [])
    .filter((reason) => reason.code !== 'P')
    .map(escalationReasonText)
    .join(', ');
  const notices = observationNotices(latest).join(' \u00b7 ');
  footer.innerHTML = `
    <div class="sticky-footer__inner">
      <span class="sticky-footer__score-label">Latest ED PEWS</span>
      <span class="sticky-footer__score">${edScoreText(latest)}</span>
      ${level ? `<span class="sticky-footer__escalation sticky-footer__escalation--${level}">${edStatusLabel(latest, escalationMeta)}</span>` : ''}
      ${latest.complete === false ? `<span class="sticky-footer__reason">Incomplete: ${edMissingText(latest)} not recorded</span>` : ''}
      ${triggers ? `<span class="sticky-footer__reason">Trigger: ${triggers}</span>` : ''}
      ${notices ? `<span class="sticky-footer__reason">${notices}</span>` : ''}
      <span class="sticky-footer__time">${ED_POLICY.phases[latest.phase]?.shortLabel ?? ''} \u00b7 ${fmtDateTime(latest.timestamp)}</span>
    </div>
  `;
}
