// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   ED-PEWS demonstration scenarios - ed-scenarios.js
   ES module. SYNTHETIC DATA ONLY. Development demonstration of the
   provisional ED rules; not clinically reviewed.

   Kept separate from the inpatient catalogue (scenarios.js). Every
   observation carries raw vitals and an explicit assessment phase; the
   <ed-pews-chart> element computes scores, completeness and escalation.
   `expected` records hand-worked results from the printed ED bands, which
   test/ed-pews/ed-scenarios.test.js checks against the scorer.
   ============================================================ */

const ED = { ward: 'Paediatric ED' };

const ASTHMA = [
  { id: 'a1', timestamp: '2026-11-20T18:05:00', phase: 'initial', respiratoryRate: 38, respiratoryDistress: 'moderate', oxygenSaturation: 92, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 135, bloodPressureSystolic: 112, bloodPressureDiastolic: 70, capillaryRefill: 2, avpu: 'A', temperature: 37.4, carerQuestion: 'S' },
  { id: 'a2', timestamp: '2026-11-20T18:25:00', phase: 'initial', respiratoryRate: 34, respiratoryDistress: 'moderate', oxygenSaturation: 95, oxygenDevice: 'FM', oxygenDelivery: { value: 40, unit: '%' }, heartRate: 145, bloodPressureSystolic: 115, bloodPressureDiastolic: 72, capillaryRefill: 2, avpu: 'A', temperature: 37.4 },
  { id: 'a3', timestamp: '2026-11-20T19:10:00', phase: 'ongoing', respiratoryRate: 30, respiratoryDistress: 'mild', oxygenSaturation: 96, oxygenDevice: 'FM', oxygenDelivery: { value: 28, unit: '%' }, heartRate: 140, bloodPressureSystolic: 110, bloodPressureDiastolic: 68, capillaryRefill: 2, avpu: 'A', temperature: 37.2, carerQuestion: 'B' },
  { id: 'a4', timestamp: '2026-11-20T20:10:00', phase: 'ongoing', respiratoryRate: 26, respiratoryDistress: 'mild', oxygenSaturation: 95, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 128, bloodPressureSystolic: 108, bloodPressureDiastolic: 66, capillaryRefill: 2, avpu: 'A', temperature: 37.1, carerQuestion: 'B' },
  { id: 'a5', timestamp: '2026-11-20T21:10:00', phase: 'ongoing', respiratoryRate: 24, respiratoryDistress: 'none', oxygenSaturation: 96, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 118, bloodPressureSystolic: 105, bloodPressureDiastolic: 64, capillaryRefill: 2, avpu: 'A', temperature: 37.0, carerQuestion: 'B', clinicalIntuition: 'no' },
];

const BRONCHIOLITIS = [
  { id: 'b1', timestamp: '2026-11-20T02:10:00', phase: 'initial', respiratoryRate: 62, respiratoryDistress: 'moderate', oxygenSaturation: 91, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 168, bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: { attempted: false, concern: false }, capillaryRefill: 2, avpu: 'A', temperature: 37.9, carerQuestion: 'W', escalationTriggers: [{ code: 'CQ', level: 'medium' }] },
  { id: 'b2', timestamp: '2026-11-20T02:30:00', phase: 'initial', respiratoryRate: 60, respiratoryDistress: 'moderate', oxygenSaturation: 93, oxygenDevice: 'NP', oxygenDelivery: { value: 2, unit: 'L/min' }, heartRate: 165, bloodPressureSystolic: null, bloodPressureDiastolic: null, capillaryRefill: 2, avpu: 'A', temperature: 37.8, carerQuestion: 'S' },
  { id: 'b3', timestamp: '2026-11-20T03:30:00', phase: 'ongoing', respiratoryRate: 58, respiratoryDistress: 'moderate', oxygenSaturation: 95, oxygenDevice: 'HF', oxygenDelivery: { value: 40, unit: '%' }, heartRate: 160, bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: { attempted: true, concern: false }, capillaryRefill: 2, avpu: 'A', temperature: 37.7, carerQuestion: 'S' },
  { id: 'b4', timestamp: '2026-11-20T04:30:00', phase: 'ongoing', respiratoryRate: 66, respiratoryDistress: 'severe', oxygenSaturation: 92, oxygenDevice: 'HF', oxygenDelivery: { value: 50, unit: '%' }, heartRate: 172, bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: { attempted: true, concern: true }, capillaryRefill: null, avpu: 'A', temperature: 38.1, carerQuestion: 'W', escalationTriggers: [{ code: 'CQ', level: 'high' }] },
  { id: 'b5', timestamp: '2026-11-20T05:00:00', phase: 'ongoing', respiratoryRate: 64, respiratoryDistress: 'severe', oxygenSaturation: 93, oxygenDevice: 'HF', oxygenDelivery: { value: 50, unit: '%' }, heartRate: 170, bloodPressureSystolic: 92, bloodPressureDiastolic: 55, capillaryRefill: 3, avpu: 'A', temperature: 38.0, carerQuestion: 'S' },
];

const SEPSIS = [
  { id: 's1', timestamp: '2026-11-20T10:00:00', phase: 'initial', respiratoryRate: 26, respiratoryDistress: 'none', oxygenSaturation: 96, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 128, bloodPressureSystolic: 78, bloodPressureDiastolic: 40, capillaryRefill: 3, avpu: 'A', temperature: 39.2, newSepsisSuspicion: 'sepsis', carerQuestion: 'W', escalationTriggers: [{ code: 'CQ', level: 'medium' }] },
  { id: 's2', timestamp: '2026-11-20T10:20:00', phase: 'initial', respiratoryRate: 28, respiratoryDistress: 'none', oxygenSaturation: 95, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 132, bloodPressureSystolic: 84, bloodPressureDiastolic: 45, capillaryRefill: 3, avpu: 'A', temperature: 39.0, newSepsisSuspicion: 'none' },
  { id: 's3', timestamp: '2026-11-20T11:00:00', phase: 'ongoing', respiratoryRate: 30, respiratoryDistress: 'mild', oxygenSaturation: 94, oxygenDevice: 'NP', oxygenDelivery: { value: 2, unit: 'L/min' }, heartRate: 138, bloodPressureSystolic: 82, bloodPressureDiastolic: 44, capillaryRefill: 4, avpu: 'V', temperature: 38.8, newSepsisSuspicion: 'septic-shock' },
  { id: 's4', timestamp: '2026-11-20T11:20:00', phase: 'ongoing', respiratoryRate: 28, respiratoryDistress: 'mild', oxygenSaturation: 95, oxygenDevice: 'NP', oxygenDelivery: { value: 2, unit: 'L/min' }, heartRate: 130, bloodPressureSystolic: 88, bloodPressureDiastolic: 48, capillaryRefill: 3, avpu: 'V', gcs: { eye: 3, verbal: 4, motor: 6 }, temperature: 38.5 },
  { id: 's5', timestamp: '2026-11-20T12:20:00', phase: 'ongoing', respiratoryRate: 24, respiratoryDistress: 'none', oxygenSaturation: 97, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 112, bloodPressureSystolic: 98, bloodPressureDiastolic: 56, capillaryRefill: 2, avpu: 'A', gcs: { eye: 4, verbal: 5, motor: 6 }, temperature: 37.9 },
];

const FEVER = [
  { id: 'f1', timestamp: '2026-11-20T14:00:00', phase: 'initial', respiratoryRate: 34, respiratoryDistress: 'none', oxygenSaturation: 97, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 152, bloodPressureSystolic: 115, bloodPressureDiastolic: 68, capillaryRefill: 2, avpu: 'A', temperature: 39.4, carerQuestion: 'W' },
  { id: 'f2', timestamp: '2026-11-20T14:30:00', phase: 'initial', respiratoryRate: 36, respiratoryDistress: 'none', oxygenSaturation: 97, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 148, bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: { attempted: true, concern: false }, capillaryRefill: 2, avpu: 'A', temperature: 39.1, carerQuestion: 'W', escalationTriggers: [{ code: 'CQ', level: 'low' }] },
  { id: 'f3', timestamp: '2026-11-20T15:30:00', phase: 'ongoing', respiratoryRate: 38, respiratoryDistress: 'none', oxygenSaturation: 96, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 145, bloodPressureSystolic: null, bloodPressureDiastolic: null, bloodPressureDerogation: { attempted: false, concern: true }, capillaryRefill: 3, avpu: 'A', temperature: 38.6, carerQuestion: 'A' },
  { id: 'f4', timestamp: '2026-11-20T16:30:00', phase: 'ongoing', respiratoryRate: 30, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 128, bloodPressureSystolic: 98, bloodPressureDiastolic: 60, capillaryRefill: 2, avpu: 'A', temperature: 37.8, carerQuestion: 'B' },
];

const HEAD_INJURY = [
  { id: 'h1', timestamp: '2026-11-20T16:00:00', phase: 'initial', respiratoryRate: 20, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 96, bloodPressureSystolic: 118, bloodPressureDiastolic: 72, capillaryRefill: 2, avpu: 'A', gcs: { eye: 4, verbal: 5, motor: 6 }, temperature: 36.8, carerQuestion: 'S' },
  { id: 'h2', timestamp: '2026-11-20T16:45:00', phase: 'ongoing', respiratoryRate: 18, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 84, bloodPressureSystolic: 124, bloodPressureDiastolic: 76, capillaryRefill: 2, avpu: 'V', gcs: { eye: 3, verbal: 4, motor: 6 }, temperature: 36.9, carerQuestion: 'W', escalationTriggers: [{ code: 'CQ', level: 'high' }] },
  { id: 'h3', timestamp: '2026-11-20T17:15:00', phase: 'ongoing', respiratoryRate: 18, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 80, bloodPressureSystolic: 128, bloodPressureDiastolic: 80, capillaryRefill: 2, avpu: null, gcs: { eye: 3, verbal: 4, motor: 5 }, temperature: 36.9, clinicalIntuition: 'yes', escalationTriggers: [{ code: 'CI', level: 'high' }] },
  { id: 'h4', timestamp: '2026-11-20T17:45:00', phase: 'ongoing', respiratoryRate: 14, respiratoryDistress: 'none', oxygenSaturation: 97, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 62, bloodPressureSystolic: 136, bloodPressureDiastolic: 70, capillaryRefill: 2, avpu: 'P', gcs: { eye: 2, verbal: 2, motor: 5 }, abnormalPupillaryResponse: true, temperature: 37.0 },
];

const RE_TRIAGE = [
  { id: 'r1', timestamp: '2026-11-20T08:00:00', phase: 'initial', respiratoryRate: 22, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 100, bloodPressureSystolic: 104, bloodPressureDiastolic: 62, capillaryRefill: 2, avpu: 'A', temperature: 37.0 },
  { id: 'r2', timestamp: '2026-11-20T09:00:00', phase: 'ongoing', respiratoryRate: 22, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 98, bloodPressureSystolic: 102, bloodPressureDiastolic: 60, capillaryRefill: 2, avpu: 'A', temperature: 37.0 },
  { id: 'r3', timestamp: '2026-11-20T10:30:00', phase: 'initial', respiratoryRate: 24, respiratoryDistress: 'none', oxygenSaturation: 98, oxygenDevice: 'air', oxygenDelivery: null, heartRate: 104, bloodPressureSystolic: 106, bloodPressureDiastolic: 64, capillaryRefill: 2, avpu: 'A', temperature: 37.1 },
];

/**
 * Ordered catalogue of ED demonstration scenarios.
 * @type {{ id:string, title:string, ageBand:string, description:string, patient:object,
 *          observations:object[], expected?:object[], expectError?:{ index:number, message:RegExp } }[]}
 */
export const ED_SCENARIOS = [
  {
    id: 'ed-5-12y-asthma',
    title: 'Kai Mensah - asthma',
    ageBand: '5-12y',
    description: '8-year-old with acute asthma. Two triage sets, then ongoing observations as oxygen is weaned. Triage blood pressure is plotted without bands.',
    patient: { name: 'Kai Mensah', dob: '2018-03-09', nhsNumber: '999 000 1101', ...ED, bed: 'Majors 3' },
    observations: ASTHMA,
    expected: [
      { pewsTotal: 5, escalationLevel: 'medium' },
      { pewsTotal: 7, escalationLevel: 'medium' },
      { pewsTotal: 6, escalationLevel: 'medium' },
      { pewsTotal: 3, escalationLevel: 'low' },
      { pewsTotal: 0, escalationLevel: null },
    ],
  },
  {
    id: 'ed-0-11m-bronchiolitis',
    title: 'Isla Novak - bronchiolitis',
    ageBand: '0-11m',
    description: '4-month-old moved onto high flow. One ongoing set has no CRT, so it shows the points so far as a minimum. Blood pressure reasons NCO, U0 and U4.',
    patient: { name: 'Isla Novak', dob: '2026-07-02', nhsNumber: '999 000 1102', ...ED, bed: 'Resus 1' },
    observations: BRONCHIOLITIS,
    expected: [
      { pewsTotal: 9, escalationLevel: 'high' },
      { pewsTotal: 8, escalationLevel: 'medium' },
      { pewsTotal: 8, escalationLevel: 'medium' },
      { pewsTotal: null, partialTotal: 17, missingParameters: ['capillaryRefill'], escalationLevel: 'emergency' },
      { pewsTotal: 16, escalationLevel: 'emergency' },
    ],
  },
  {
    id: 'ed-13y-sepsis',
    title: 'Riya Shah - sepsis',
    ageBand: '13+y',
    description: '15-year-old with suspected sepsis. A triage systolic of 78 mmHg falls in the red box but is not scored; later AVPU V prompts a GCS.',
    patient: { name: 'Riya Shah', dob: '2011-01-15', nhsNumber: '999 000 1103', ...ED, bed: 'Majors 7' },
    observations: SEPSIS,
    expected: [
      { pewsTotal: 5, escalationLevel: 'medium' },
      { pewsTotal: 7, escalationLevel: 'medium' },
      { pewsTotal: 14, escalationLevel: 'emergency' },
      { pewsTotal: 12, escalationLevel: 'high' },
      { pewsTotal: 2, escalationLevel: 'low' },
    ],
  },
  {
    id: 'ed-1-4y-fever',
    title: 'Theo Walsh - fever',
    ageBand: '1-4y',
    description: '3-year-old with fever. Triage systolic 115 mmHg is inside the 1 to 4 years red box; later blood pressure is not attempted, with concern, and scores 4.',
    patient: { name: 'Theo Walsh', dob: '2023-04-27', nhsNumber: '999 000 1104', ...ED, bed: 'Paeds 2' },
    observations: FEVER,
    expected: [
      { pewsTotal: 2, escalationLevel: 'low' },
      { pewsTotal: 1, escalationLevel: 'low' },
      { pewsTotal: 7, escalationLevel: 'medium' },
      { pewsTotal: 0, escalationLevel: null },
    ],
  },
  {
    id: 'ed-5-12y-head-injury',
    title: 'Leo Fraser - head injury',
    ageBand: '5-12y',
    description: '10-year-old after a head injury. AVPU and GCS fall; a GCS recorded without AVPU needs clinical judgement, then AVPU P and abnormal pupils.',
    patient: { name: 'Leo Fraser', dob: '2016-09-03', nhsNumber: '999 000 1105', ...ED, bed: 'Majors 1' },
    observations: HEAD_INJURY,
    expected: [
      { pewsTotal: 0, escalationLevel: null },
      { pewsTotal: 3, escalationLevel: 'high' },
      { pewsTotal: 3, escalationLevel: 'high' },
      { pewsTotal: 8, escalationLevel: 'emergency' },
    ],
  },
  {
    id: 'ed-data-check-re-triage',
    title: 'Data check - re-triage',
    ageBand: '5-12y',
    description: 'A triage set recorded after ongoing observations have started. The chart refuses to display the data rather than guess which section it belongs to.',
    patient: { name: 'Sam Taylor', dob: '2019-06-12', nhsNumber: '999 000 1106', ...ED, bed: 'Majors 5' },
    observations: RE_TRIAGE,
    expectError: { index: 2, message: /Initial observations cannot follow ongoing observations/ },
  },
];

/** Look up an ED scenario by id. */
export function edScenarioById(id) {
  return ED_SCENARIOS.find((scenario) => scenario.id === id) || null;
}
