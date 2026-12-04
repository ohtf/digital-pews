// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * ED-PEWS clinical profile for the chart engine (chart.js render({ profile })).
 *
 * Bundles the provisional ED policy, the ED scorer and the ED presentation
 * hooks. The engine supplies only generic drawing mechanics; everything that
 * makes this the Emergency Department chart is defined here or in the modules
 * it imports, never in the inpatient configuration.
 */

import { ED_AGE_BANDS, ED_AGE_BAND_BOUNDS, ED_ESCALATION_META, ED_POLICY } from './ed-pews-scoring-config.js';
import { scoreEdObservationsForPatient } from './ed-pews-scorer.js';
import {
  ED_CRITERION_LABELS,
  edAvpuGcsCell,
  edAvpuGcsTooltip,
  edBloodPressureTooltip,
  edCarerCell,
  edCarerTooltip,
  edCrtCell,
  edDerogationLines,
  edPhaseCell,
  edPhaseTooltip,
  renderEdBanner,
  renderEdFooter,
} from './ed-pews-presentation.js';

// Matches the red boxes printed over the triage blood pressure grid.
const TRIAGE_BOX_COLOUR = '#d4351c';

const BLOOD_PRESSURE_SIDEBAR = {
  unit: 'mmHg',
  description: 'Ongoing: score systolic only. Triage: plotted without bands; red boxes prompt review.',
  extra: 'Not recorded: NCO • U0 • U4 • not attempted (concern)',
};

function triageZones(ageBand) {
  const zone = ED_POLICY.triageBloodPressureZones[ageBand];
  if (!zone) return [];
  return [
    { min: -Infinity, max: zone.below, color: TRIAGE_BOX_COLOUR },
    { min: zone.atOrAbove, max: Infinity, color: TRIAGE_BOX_COLOUR },
  ];
}

function adjustChartDefs(defs, { getBandColour }) {
  const adjusted = defs.map((def) => {
    if (def.id === 'bloodPressure') {
      return {
        ...def,
        sidebar: BLOOD_PRESSURE_SIDEBAR,
        derogationLines: edDerogationLines,
        tooltipLabel: edBloodPressureTooltip,
        bandSegments: def.bandSegments.map((seg) => (ED_POLICY.phases[seg.phase]?.bloodPressure === 'warning-zones'
          ? { ...seg, bands: [], zones: triageZones(seg.ageBand) }
          : seg)),
      };
    }
    if (def.id === 'capillaryRefill') {
      return { ...def, getCell: (observation) => edCrtCell(observation, getBandColour) };
    }
    if (def.id === 'avpu') {
      return {
        ...def,
        title: 'AVPU / GCS',
        getCell: (observation) => edAvpuGcsCell(observation, getBandColour),
        tooltipLabel: edAvpuGcsTooltip,
      };
    }
    return def;
  });

  return [
    { id: 'edPhase', title: 'Assessment phase', unit: '', categorical: true, section: 'assessment', getCell: edPhaseCell, tooltipLabel: edPhaseTooltip },
    { id: 'carerQuestion', title: 'Carer question', unit: '', categorical: true, section: 'assessment', getCell: edCarerCell, tooltipLabel: edCarerTooltip },
    ...adjusted,
  ];
}

export const ED_PROFILE = Object.freeze({
  id: 'ed-pews',
  ageBands: ED_AGE_BANDS,
  ageBandBounds: ED_AGE_BAND_BOUNDS,
  escalationMeta: ED_ESCALATION_META,
  scoreObservations: scoreEdObservationsForPatient,
  documentTitle: 'ED-PEWS Chart',
  chartIdentifier: (spanned) => ({
    text: `ED ${spanned.join(' → ')}`,
    label: `Emergency Department NPEWS, age ${spanned.length === 1 ? 'band' : 'bands'} ${spanned.join(' to ')}`,
  }),
  sectionMeta: { assessment: { label: 'ED', color: '#003087' } },
  criterionLabels: ED_CRITERION_LABELS,
  adjustChartDefs,
  renderBanner: renderEdBanner,
  renderFooter: renderEdFooter,
});
