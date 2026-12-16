// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import '../../chart/npews-chart.js';
import '../../chart/ed-pews-chart.js';
import type { PatientObject, ObservationObject } from '../../chart/npews-chart.js';

declare const patient: PatientObject;
declare const round: ObservationObject;
const inpatient = document.createElement('npews-chart');
inpatient.options = { initialLayout: 'auto', initialTimeWindow: 4 };
inpatient.data = { patient, observations: [round] };
inpatient.data = null;
inpatient.patient = patient;
inpatient.observations = [{ ...round, heartRate: null, heartRate_skipReason: 'procedure' }];
// @ts-expect-error A direct replacement must include both inputs.
inpatient.data = { patient };
// @ts-expect-error Derived scores do not belong in raw inputs.
inpatient.observations = [{ ...round, pewsTotal: 0 }];
// @ts-expect-error No alias for oxygenSaturation.
inpatient.observations = [{ ...round, spo2: 98 }];
const ed = document.createElement('ed-pews-chart');
ed.data = { patient, observations: [{ ...round, phase: 'ongoing' }] };
// @ts-expect-error ED observations require an explicit assessment phase.
ed.data = { patient, observations: [round] };
