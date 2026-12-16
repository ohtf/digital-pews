// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/** Raw host input. See spec/data-model.md. Always supply a date of birth. */
export interface PatientObject {
  name: string;
  dob: string;
  nhsNumber?: string;
  ward?: string;
  bed?: string;
  consultant?: string;
  admittedAt?: string;
}

export interface ChartOptions {
  showDemographics?: boolean;
  showValues?: boolean;
  initialLayout?: 'auto' | 'mobile' | 'portrait' | 'landscape';
  initialTimeWindow?: number;
}

interface Vitals {
  respiratoryRate: number | null;
  respiratoryDistress: 'none' | 'mild' | 'moderate' | 'severe' | null;
  oxygenSaturation: number | null;
  oxygenDevice: 'air' | 'HF' | 'BiP' | 'CP' | 'NP' | 'FM' | 'HB' | 'NRB' | null;
  oxygenDelivery: { value: number; unit: '%' | 'L/min' } | null;
  heartRate: number | null;
  bloodPressureSystolic: number | null;
  bloodPressureDiastolic: number | null;
  capillaryRefill: number | null;
  avpu: 'A' | 'V' | 'P' | 'U' | 'asleep' | null;
  temperature: number | null;
}

export type ObservationObject = Vitals & Partial<Record<`${keyof Vitals}_skipReason`, string>> & {
  id: string;
  timestamp: string;
  abnormalPupillaryResponse?: boolean | null;
  newSepsisSuspicion?: 'none' | 'sepsis' | 'septic-shock' | null;
  clinicalIntuition?: 'yes' | 'no' | 'skip';
  carerQuestion?: 'W' | 'S' | 'B' | 'A' | 'U' | 'skip';
  escalationTriggers?: readonly {
    code: 'CI' | 'CQ' | 'SC';
    level: 'none' | 'low' | 'medium' | 'high' | 'emergency';
  }[];
};

export interface ChartData {
  patient: PatientObject;
  observations: readonly ObservationObject[];
}

export class NpewsChartElement extends HTMLElement {
  options: ChartOptions;
  /** Staging via convenience setters can leave a partial value. */
  get data(): { patient?: PatientObject | null; observations?: readonly ObservationObject[] | null } | null;
  set data(value: ChartData | null);
  patient: PatientObject | null;
  observations: readonly ObservationObject[] | null;
}

declare global {
  interface HTMLElementTagNameMap { 'npews-chart': NpewsChartElement }
}
