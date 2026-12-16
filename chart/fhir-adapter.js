// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

// One inpatient admission, using the deliberately narrow R4 subset in spec/fhir.md.
// These identifiers are part of the existing wire format. No scoring lives here.
export const LOINC = 'http://loinc.org';
export const UCUM = 'http://unitsofmeasure.org';
export const PEWS_SYSTEM = 'https://rcpch.github.io/fhir/CodeSystem/pews';
export const PEWS_AGE_BAND_EXT = 'https://rcpch.github.io/fhir/StructureDefinition/pews-age-band';
export const PEWS_SKIP_REASON_EXT = 'https://rcpch.github.io/fhir/StructureDefinition/pews-skip-reason';
export const DATA_ABSENT_SYSTEM = 'http://terminology.hl7.org/CodeSystem/data-absent-reason';
const ESCALATION_LEVEL_EXT = 'https://rcpch.github.io/fhir/StructureDefinition/pews-escalation-level';
const NHS_NUMBER = 'https://fhir.nhs.uk/Id/nhs-number';
const ACT_CODE = 'http://terminology.hl7.org/CodeSystem/v3-ActCode';

// Search, decode and encode from the same list. BP components are not standalone
// search tokens; PEWS totals are for fixture comparison only.
const vitals = [
  { field: 'respiratoryRate', system: LOINC, code: '9279-1', display: 'Respiratory rate', unit: '/min' },
  { field: 'oxygenSaturation', system: LOINC, code: '59408-5', display: 'Oxygen saturation', unit: '%' },
  { field: 'heartRate', system: LOINC, code: '8867-4', display: 'Heart rate', unit: '/min' },
  { field: 'capillaryRefill', system: LOINC, code: '44963-7', display: 'Capillary refill time', unit: 's' },
  { field: 'temperature', system: LOINC, code: '8310-5', display: 'Body temperature', unit: 'Cel' },
  { field: 'respiratoryDistress', system: PEWS_SYSTEM, code: 'pews-resp-distress', values: ['none', 'mild', 'moderate', 'severe'] },
  { field: 'oxygenDevice', system: PEWS_SYSTEM, code: 'pews-o2-device', values: ['air', 'HF', 'BiP', 'CP', 'NP', 'FM', 'HB', 'NRB'] },
  { field: 'avpu', system: PEWS_SYSTEM, code: 'pews-avpu', values: ['A', 'V', 'P', 'U', 'asleep'] },
  { field: 'oxygenDelivery', system: PEWS_SYSTEM, code: 'pews-o2-delivery' },
  { field: 'bloodPressure', system: LOINC, code: '55284-4', display: 'Blood pressure systolic and diastolic' },
];
const pressure = [
  { field: 'bloodPressureSystolic', system: LOINC, code: '8480-6', display: 'Systolic blood pressure' },
  { field: 'bloodPressureDiastolic', system: LOINC, code: '8462-4', display: 'Diastolic blood pressure' },
];
const total = { field: 'pewsTotal', system: PEWS_SYSTEM, code: 'pews-total', display: 'PEWS total score' };
const observations = [...vitals, total];
export const CHART_CODES = Object.freeze(vitals.map(({ system, code }) => `${system}|${code}`));
// Retain the old code-only index for consumers. It must never drive inbound matching.
export const OBS_CODE_TO_FIELD = Object.freeze({
  ...Object.fromEntries(vitals.map(({ code, field }) => [code, field])), 'pews-total': null,
});

export function isFhirId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9.-]{1,64}$/.test(id) && id !== '.' && id !== '..';
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

// Keep offset-free times for the original local fixtures. Do not round finer
// precision into an existing round, or treat a date alone as midnight.
function instant(value) {
  const dateTime = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?$/;
  const match = typeof value === 'string' && dateTime.exec(value);
  if (!match || !validDate(match[1])) throw new Error('Invalid admission or observation timestamp');
  return { time: Date.parse(value), zoned: Boolean(match[2]) };
}

function extension(resource, url) {
  const matches = resource.extension?.filter(ext => ext.url === url) ?? [];
  if (!matches.length) return undefined;
  if (matches.length !== 1 || typeof matches[0].valueCode !== 'string' || !matches[0].valueCode.trim()) {
    throw new Error('Invalid or ambiguous PEWS extension');
  }
  return matches[0].valueCode;
}

function patientDetails(patient) {
  const name = patient.name?.[0];
  const label = name?.text?.trim() || [...(name?.given ?? []), name?.family].filter(Boolean).join(' ').trim();
  if (!label || !validDate(patient.birthDate)) throw new Error('Patient name and full date of birth required');
  const numbers = new Set();
  for (const identifier of patient.identifier ?? []) {
    if (identifier.system !== NHS_NUMBER || identifier.use === 'old') continue;
    const digits = identifier.value?.replaceAll(' ', '');
    if (!/^\d{10}$/.test(digits)) throw new Error('Invalid NHS number format');
    numbers.add(digits);
  }
  if (numbers.size > 1) throw new Error('Conflicting NHS numbers');
  const [digits] = numbers;
  return {
    name: label, dob: patient.birthDate, ageBand: extension(patient, PEWS_AGE_BAND_EXT),
    nhsNumber: digits?.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3'),
  };
}

export function checkAdmission(patient, encounter) {
  if (!isFhirId(patient.id) || !isFhirId(encounter.id) || encounter.subject?.reference !== `Patient/${patient.id}` ||
      encounter.class?.system !== ACT_CODE || encounter.class.code !== 'IMP' ||
      !['in-progress', 'finished'].includes(encounter.status)) {
    throw new Error('Expected an inpatient Encounter for the selected Patient');
  }
  const start = instant(encounter.period?.start);
  const end = encounter.period.end == null ? null : instant(encounter.period.end);
  if ((end && (end.zoned !== start.zoned || end.time < start.time)) || (!end && encounter.status === 'finished')) {
    throw new Error('Invalid Encounter period');
  }
  return { start, end };
}

function matchCode(concept, definitions) {
  const matches = definitions.filter(def => concept?.coding?.some(c => c.system === def.system && c.code === def.code));
  if (matches.length > 1) throw new Error('Ambiguous Observation coding');
  return matches[0];
}

function readQuantity(quantity, units) {
  if (quantity?.system !== UCUM || !units.includes(quantity.code) ||
      (quantity.unit != null && quantity.unit !== quantity.code) || quantity.comparator != null ||
      !Number.isFinite(quantity.value)) throw new Error('Invalid quantity or unsupported UCUM unit');
  return quantity.value;
}

function readPressure(components) {
  const result = {};
  for (const component of components ?? []) {
    const def = matchCode(component.code, pressure);
    if (!def) continue;
    if (Object.hasOwn(result, def.field) || component.dataAbsentReason || valueKeys(component).length !== 1) {
      throw new Error('Ambiguous blood pressure component');
    }
    result[def.field] = readQuantity(component.valueQuantity, ['mm[Hg]']);
  }
  if (Object.keys(result).length !== 2) throw new Error('Incomplete blood pressure panel');
  return result;
}

function valueKeys(resource) {
  return Object.keys(resource).filter(key => key.startsWith('value') && resource[key] !== undefined);
}

function readVital(resource, def) {
  const { field } = def;
  const reason = extension(resource, PEWS_SKIP_REASON_EXT);
  const keys = valueKeys(resource);
  if (resource.dataAbsentReason || reason) {
    const codes = resource.dataAbsentReason?.coding?.filter(c => c.system === DATA_ABSENT_SYSTEM).map(c => c.code) ?? [];
    if (keys.length || resource.component || codes.length !== 1 || !codes[0] ||
        (reason && codes[0] !== absenceCode(reason))) {
      throw new Error('Missing or contradictory absent-data information');
    }
    const result = {};
    for (const key of field === 'bloodPressure' ? pressure.map(p => p.field) : [field]) {
      result[key] = null;
      if (reason) result[`${key}_skipReason`] = reason;
    }
    return result;
  }
  if (field === 'bloodPressure' && !keys.length) return readPressure(resource.component);
  if (keys.length !== 1 || resource.component) throw new Error('Expected one Observation value');
  if (def.values) {
    const codes = resource.valueCodeableConcept?.coding?.filter(c => c.system === PEWS_SYSTEM).map(c => c.code) ?? [];
    if (new Set(codes).size !== 1 || !def.values.includes(codes[0])) throw new Error('Unknown or ambiguous PEWS value');
    return { [field]: codes[0] };
  }
  if (field === 'oxygenDelivery') {
    const value = readQuantity(resource.valueQuantity, ['%', 'L/min']);
    return { oxygenDelivery: { value, unit: resource.valueQuantity.code } };
  }
  if (!def.unit) throw new Error('Unsupported observation value');
  return { [field]: readQuantity(resource.valueQuantity, [def.unit]) };
}

function completeRound({ timestamp, fields }) {
  const round = { id: `obs-${timestamp}`, timestamp, oxygenDelivery: null };
  for (const def of vitals) {
    const measurement = fields.get(def.field);
    if (!measurement && def.field !== 'oxygenDelivery') throw new Error('Incomplete observation round');
    Object.assign(round, measurement);
  }
  if (round.oxygenDelivery && (!round.oxygenDevice || round.oxygenDevice === 'air')) {
    throw new Error('Oxygen device and delivery do not agree');
  }
  return Object.assign(round, fields.get('pewsTotal'));
}

/** Map exactly one admission. A stored score can annotate, never create, a round. */
export function fromFhirBundleToChartModel(bundle, { includeScores = true } = {}) {
  if (bundle?.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) throw new Error('Expected a FHIR Bundle with entries');
  const resources = bundle.entry.map(entry => entry.resource);
  const patients = resources.filter(r => r?.resourceType === 'Patient');
  const encounters = resources.filter(r => r?.resourceType === 'Encounter');
  const measurements = resources.filter(r => r?.resourceType === 'Observation');
  if (!patients.length) throw new Error('No Patient in bundle');
  if (!measurements.length) throw new Error('No Observation resources in bundle');
  if (patients.length !== 1 || encounters.length !== 1) throw new Error('Expected one Patient and one Encounter');
  const [patient] = patients;
  const [encounter] = encounters;
  const { start, end } = checkAdmission(patient, encounter);
  const details = { ...patientDetails(patient), admittedAt: encounter.period.start };
  const grouped = new Map();
  const seen = new Map();
  for (const resource of measurements) {
    const def = matchCode(resource.code, observations);
    if (!def || (def === total && !includeScores)) continue;
    if (resource.subject?.reference !== `Patient/${patient.id}` || resource.encounter?.reference !== `Encounter/${encounter.id}`) {
      throw new Error('Observation outside selected Patient or Encounter');
    }
    if (resource.id != null) {
      const previous = seen.get(resource.id);
      if (previous) {
        if (JSON.stringify(resource) !== JSON.stringify(previous)) throw new Error('Conflicting Observation versions');
        continue; // The same resource can be repeated at a page boundary.
      }
      seen.set(resource.id, resource);
    }
    if (!['final', 'amended', 'corrected'].includes(resource.status)) continue;
    const timestamp = resource.effectiveDateTime;
    const { time, zoned } = instant(timestamp);
    if (zoned !== start.zoned || time < start.time || (end && time > end.time) || timestamp.slice(0, 10) < details.dob) {
      throw new Error('Observation outside admission period or inconsistent timestamp');
    }
    let values;
    if (def === total) {
      if (!Number.isInteger(resource.valueInteger) || resource.dataAbsentReason || valueKeys(resource).length !== 1) {
        throw new Error('Invalid stored PEWS score');
      }
      values = { pewsTotal: resource.valueInteger, escalationLevel: extension(resource, ESCALATION_LEVEL_EXT) ?? null };
    } else {
      values = readVital(resource, def);
    }
    if (!grouped.has(time)) grouped.set(time, { time, timestamp, fields: new Map() });
    const { fields } = grouped.get(time);
    if (fields.has(def.field)) throw new Error('Duplicate measurement in observation round');
    fields.set(def.field, values);
  }
  const rounds = [...grouped.values()]
    .filter(({ fields }) => fields.size > 1 || !fields.has('pewsTotal'))
    .sort((a, b) => a.time - b.time)
    .map(completeRound);
  return { patient: details, observations: rounds };
}

// Chart -> collection Bundle. The sandbox wraps these resources in PUT requests.
function concept({ system, code, display }) {
  return { coding: [display ? { system, code, display } : { system, code }] };
}

function quantity(value, unit) {
  return { value, unit, system: UCUM, code: unit };
}

function absenceCode(reason) {
  return reason === 'unable' ? 'unable-to-perform' : reason ? 'not-performed' : 'unknown';
}

function absent(reason) {
  const result = { dataAbsentReason: concept({ system: DATA_ABSENT_SYSTEM, code: absenceCode(reason) }) };
  if (reason) result.extension = [{ url: PEWS_SKIP_REASON_EXT, valueCode: reason }];
  return result;
}

function writeVital(round, def) {
  const value = round[def.field];
  const reason = round[`${def.field}_skipReason`];
  if (def.field === 'bloodPressure') {
    const parts = pressure.filter(p => round[p.field] != null);
    if (!parts.length) return absent(round.bloodPressureSystolic_skipReason || round.bloodPressureDiastolic_skipReason);
    if (parts.length !== 2) throw new Error('Incomplete blood pressure panel');
    return { component: parts.map(p => ({ code: concept(p), valueQuantity: quantity(round[p.field], 'mm[Hg]') })) };
  }
  if (value == null) return def.field === 'oxygenDelivery' && !reason ? null : absent(reason);
  if (def.field === 'oxygenDelivery') return { valueQuantity: quantity(value.value, value.unit) };
  if (def.values) return { valueCodeableConcept: concept({ system: PEWS_SYSTEM, code: value }) };
  return { valueQuantity: quantity(value, def.unit) };
}

export function fromChartModelToFhirBundle(patient, rounds, { patientId = 'patient-1', encounterId = 'encounter-1' } = {}) {
  const subject = { reference: `Patient/${patientId}` };
  const person = { resourceType: 'Patient', id: patientId, name: [{ text: patient.name }], birthDate: patient.dob };
  if (patient.nhsNumber) person.identifier = [{ system: NHS_NUMBER, value: patient.nhsNumber }];
  if (patient.ageBand) person.extension = [{ url: PEWS_AGE_BAND_EXT, valueCode: patient.ageBand }];
  const encounter = {
    resourceType: 'Encounter', id: encounterId, status: 'in-progress', class: { system: ACT_CODE, code: 'IMP' },
    subject, period: { start: patient.admittedAt },
  };
  const entry = [{ resource: person }, { resource: encounter }];
  rounds.forEach((round, index) => {
    function add(def, data) {
      if (!data) return;
      entry.push({ resource: {
        resourceType: 'Observation', id: `obs-${index + 1}-${def.field}`, status: 'final', code: concept(def),
        subject, encounter: { reference: `Encounter/${encounterId}` }, effectiveDateTime: round.timestamp, ...data,
      } });
    }
    for (const def of vitals) add(def, writeVital(round, def));
    if (round.pewsTotal != null) {
      const score = { valueInteger: round.pewsTotal };
      if (round.escalationLevel) score.extension = [{ url: ESCALATION_LEVEL_EXT, valueCode: round.escalationLevel }];
      add(total, score);
    }
  });
  return { resourceType: 'Bundle', type: 'collection', entry };
}
