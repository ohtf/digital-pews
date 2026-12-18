// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import type { ChartOptions, ObservationObject, PatientObject } from './npews-chart.js';

/** Provisional ED input. The element checks phase order and clinical ranges at runtime. */
export type EdObservationObject = Omit<ObservationObject, 'carerQuestion'> & {
  bloodPressureDerogation?: { attempted: boolean; concern: boolean } | null;
  gcs?: { eye: number; verbal: number; motor: number } | null;
} & (
  | { phase: 'initial'; carerQuestion?: 'W' | 'S' | 'B' | 'skip' }
  | { phase: 'ongoing'; carerQuestion?: ObservationObject['carerQuestion'] }
);

export class EdPewsChartElement extends HTMLElement {
  options: ChartOptions;
  data: { patient: PatientObject; observations: readonly EdObservationObject[] } | null;
}

declare global {
  interface HTMLElementTagNameMap { 'ed-pews-chart': EdPewsChartElement }
}
