# FHIR adapter and conformance

This file documents the implemented FHIR boundary for Digital PEWS. The adapter maps between the chart's internal patient/observation model and FHIR R4 `Bundle` resources for interoperability; the first integration target is GESH on Oracle via SMART-on-FHIR. It records current code and tests only; draft or unresolved mapping ideas are quarantined in the appendix.

## Adapter contract

Implemented in `chart/fhir-adapter.js`:

- `fromFhirBundleToChartModel(bundle, { includeScores = true } = {})` parses a single inpatient admission into `{ patient, observations }`. The [SMART viewer](../smart/README.md) sets `includeScores: false`.
- `fromChartModelToFhirBundle(patient, observations, context?)` builds a FHIR R4 `Bundle` from chart data.
- Both functions are pure data transforms. The adapter does **not** compute or recompute PEWS scores. It copies `observation.pewsTotal` to/from the score `Observation`; score recomputation is a separate safety gate in `test/fhir/score-conformance.test.js` using `chart/npews-scorer.js`.

### FHIR -> chart behaviour

This is a deliberately narrow input contract. A general FHIR record or a multi-patient transaction cannot be given to the chart as one admission.

1. Supply `Bundle.entry[]` with exactly one Patient, one linked inpatient Encounter (`IMP` in the ActCode system) and at least one Observation. Both resources need logical IDs. References must be relative `Patient/{id}` and `Encounter/{id}`. The adapter accepts `in-progress` or `finished` with an end time. The viewer only accepts `in-progress`.
2. Supply a full, valid birth date and a name. The adapter uses the first name's `text` or its `given` and `family` together. It never relabels a local identifier as an NHS number. It reads the optional age-band hint and maps `Encounter.period.start` to `admittedAt`.
3. Match system and code together anywhere in `coding[]`. Ignore unrelated codes before grouping. Reject multiple different recognised meanings. Check both patient and encounter references. Only `final`, `amended` and `corrected` results can supply a measurement.
4. Supply date-times with seconds and up to three fractional digits. Use offsets throughout an admission. Offset-free local times remain supported for legacy fixtures, but mixing the two formats is rejected. Measurements must be within the admission period and cannot predate birth. Group and sort by instant, retaining the first timestamp spelling per round. There is no tolerance window. The chart still uses the browser's local calendar for birthdays. Test the intended time zone.
5. A repeated identical resource with the same ID is counted once. Reject conflicting versions, multiple observations of the same field at one instant, invalid units, contradictory values or incomplete rounds. A score by itself never creates a round. If only unrelated or excluded results remain, the returned array is empty.
6. Each round needs the six LOINC entries below and distress, oxygen device and AVPU, with an explicit absent reason for skips. The viewer accepts the synthetic `procedure` and `unable` skips only. It requires a recorded oxygen device and delivery for supplemental oxygen. The legacy skip fixture has `NP` without delivery; it can be mapped for comparison but is insufficient for SMART display. A stored score is optional. An absent score is not zero.

These checks do not validate all FHIR rules, clinically plausible ranges or the correctness of an explicitly recorded skip. The inpatient scorer's [open findings](bug-log.md) apply. A supplier omitting a whole round, or returning an unrelated code instead, cannot be detected from the remaining rounds alone. See the [verification record](smart-compatibility.md).

### Chart -> FHIR behaviour

`fromChartModelToFhirBundle`:

1. Emits a `Bundle` with `type: 'collection'`.
2. Emits a Patient and linked Encounter, using `context.patientId` and `context.encounterId` or defaults `patient-1` and `encounter-1`. Supply `patient.admittedAt` for the admission start.
3. Emits `final` Observations for numeric vitals, coded PEWS fields, blood pressure and optional oxygen delivery, referencing the emitted Patient and Encounter.
4. Emits `pews-total` only if `pewsTotal` is supplied. An accompanying `escalationLevel` is stored in the `pews-escalation-level` extension.
5. This is a fixture/export helper, not a lossless record conversion. It does not emit UK Core `meta.profile`, `QuestionnaireResponse`, `Condition`, `Flag`, `Provenance`, `Practitioner`, `Organization`, original resource IDs, trigger inputs or score `derivedFrom` links.

## Code systems and mappings

The adapter uses standard codes where available. The legacy PEWS codes and extensions are project-local conventions pending a national decision. Their identifier URLs are retained for compatibility with existing bundles and are not a claim of institutional sponsorship.

### Resource and identifier systems

| Use | System / URL | Code or value | Status | Implemented behaviour |
|---|---|---|---|---|
| LOINC | `http://loinc.org` | see vital-sign table below | Authoritative standard | Used for physiological observation codes and BP component codes. |
| UCUM | `http://unitsofmeasure.org` | `/min`, `%`, `s`, `Cel`, `mm[Hg]`; oxygen delivery preserves the chart/FHIR unit literally | Authoritative system; literal units are adapter conventions | Used in emitted `valueQuantity.system`; `unit` and `code` are written as listed. |
| Local PEWS code system | `https://rcpch.github.io/fhir/CodeSystem/pews` | see local-code table below | Repo-local convention | Used for PEWS-specific observation codes and their coded values. |
| NHS number identifier | `https://fhir.nhs.uk/Id/nhs-number` | `patient.nhsNumber` | NHS/UK convention | Only the named system, ignoring `use: old`. Ten digits, formatted for display. Reject conflicts. No checksum or identity verification. |
| Missing data | `http://terminology.hl7.org/CodeSystem/data-absent-reason` | `not-performed`, `unable-to-perform` | Authoritative HL7 terminology | Outbound maps local skip reason `unable` to `unable-to-perform`; any other skip reason to `not-performed`. |
| Encounter class | `http://terminology.hl7.org/CodeSystem/v3-ActCode` | `IMP` | Authoritative HL7 terminology | Outbound `Encounter.class`; status is `in-progress`. |
| Age band extension | `https://rcpch.github.io/fhir/StructureDefinition/pews-age-band` | copied `Patient.extension[].valueCode` | Repo-local convention | Written/read on `Patient.extension`; adapter does not derive age band. |
| Skip reason extension | `https://rcpch.github.io/fhir/StructureDefinition/pews-skip-reason` | copied local `valueCode` | Repo-local convention | Preserves field-level chart skip reasons when `dataAbsentReason` is present. |
| Escalation extension | `https://rcpch.github.io/fhir/StructureDefinition/pews-escalation-level` | copied score `valueCode` | Repo-local convention | Stored only on the score observation when present. |

### LOINC vital-sign mappings

| Chart field | Observation code system | Observation code | Display used outbound | Value |
|---|---|---|---|---|
| `respiratoryRate` | `http://loinc.org` | `9279-1` | `Respiratory rate` | `valueQuantity`, UCUM `/min` |
| `oxygenSaturation` | `http://loinc.org` | `59408-5` | `Oxygen saturation` | `valueQuantity`, UCUM `%` |
| `heartRate` | `http://loinc.org` | `8867-4` | `Heart rate` | `valueQuantity`, UCUM `/min` |
| `bloodPressureSystolic` / `bloodPressureDiastolic` | `http://loinc.org` | `55284-4` | `Blood pressure systolic and diastolic` | single BP `Observation` with components |
| `temperature` | `http://loinc.org` | `8310-5` | `Body temperature` | `valueQuantity`, UCUM `Cel` |
| `capillaryRefill` | `http://loinc.org` | `44963-7` | `Capillary refill time` | `valueQuantity`, UCUM `s` |

BP components inside the `55284-4` observation:

| Component | Code system | Code | Display used outbound | Unit |
|---|---|---|---|---|
| Systolic BP | `http://loinc.org` | `8480-6` | `Systolic blood pressure` | UCUM `mm[Hg]` |
| Diastolic BP | `http://loinc.org` | `8462-4` | `Diastolic blood pressure` | UCUM `mm[Hg]` |

### Local PEWS observation mappings

| Chart field | Observation code system | Observation code | FHIR value |
|---|---|---|---|
| `respiratoryDistress` | `https://rcpch.github.io/fhir/CodeSystem/pews` | `pews-resp-distress` | `valueCodeableConcept.coding[].code` |
| `oxygenDevice` | `https://rcpch.github.io/fhir/CodeSystem/pews` | `pews-o2-device` | `valueCodeableConcept.coding[].code` |
| `oxygenDelivery` | `https://rcpch.github.io/fhir/CodeSystem/pews` | `pews-o2-delivery` | `valueQuantity.value`, with unit/code copied from chart unit |
| `avpu` | `https://rcpch.github.io/fhir/CodeSystem/pews` | `pews-avpu` | `valueCodeableConcept.coding[].code` |
| `pewsTotal` | `https://rcpch.github.io/fhir/CodeSystem/pews` | `pews-total` | `valueInteger` |

Inbound local values must have one unambiguous code in the PEWS system from the [data model](data-model.md). Inbound quantities need a finite number, the stated UCUM system and code, no comparator and, if present, a `unit` label identical to `code`. This intentionally rejects alternative display labels and unverified conversions.

## Special handling

### Blood pressure

- Blood pressure is one `Observation` coded `55284-4`, not two separate observations.
- Systolic and diastolic are stored as `component[]` entries with LOINC `8480-6` and `8462-4`.
- Supply one component of each kind or one absent reason for the panel. A panel skip applies to both fields. Partial panels are rejected in both directions.

### Oxygen delivery modality

- Oxygen delivery is represented by the local observation code `pews-o2-delivery` with `valueQuantity`.
- The adapter preserves the FHIR/chart unit literally. Current tests exercise `%` and `L/min`.
- Outbound sets `valueQuantity.unit` and `valueQuantity.code` to the same chart unit, using UCUM as the system.
- The adapter itself only preserves the unit. The rendered chart line-break behaviour is in `chart/chart.js`: oxygen-delivery points are split into separate trend-line segments when a value is skipped/null or when adjacent non-null `oxygenDelivery.unit` values differ. `L/min` values are scaled for display on the shared axis; the break marks that `%` and `L/min` are not a continuous modality.

### Skipped observations and absent data

- Chart fields use `null` plus optional `field_skipReason`.
- Inbound: `Observation.dataAbsentReason` makes the mapped chart field `null`; the `pews-skip-reason` extension, when present, fills `field_skipReason`.
- Outbound: a null field with a skip reason emits no `value[x]`, adds `dataAbsentReason`, and adds the `pews-skip-reason` extension.
- Skip reason `unable` becomes `dataAbsentReason` code `unable-to-perform`; all other skip reasons become `not-performed` while the original local reason remains in the extension.
- A bare null without a skip reason generates `dataAbsentReason` code `unknown`; oxygen delivery is omitted entirely when null and not skipped.

### Age band

- The adapter reads and writes the age band only through `Patient.extension` URL `https://rcpch.github.io/fhir/StructureDefinition/pews-age-band`.
- It does not calculate age band from date of birth and timestamp. Age-band derivation belongs to scorer/chart logic, not this adapter.

## Conformance testing

Current fixtures live in `test/fhir/fixtures/`:

| Fixture | Role currently implemented |
|---|---|
| `stable-normal-5-12y.json` | Positive normal observations, stored score `0`. |
| `skip-reasons-0-11m.json` | Positive absent-data and skip-reason preservation, stored score `1`. |
| `oxygen-modality-transition.json` | Positive two-round `%` then `L/min` oxygen delivery, stored scores `2` then `5`. |
| `missing-patient.json` | Negative structural shape: no `Patient`. |
| `bad-score.json` | Negative score-conformance shape: stored score `5` while recomputed score is `0`. |

Current gates:

| Gate | Implemented by | What it proves today |
|---|---|---|
| Structural | `test/fhir/conformance-harness.test.js` | Positive bundles are `Bundle`s with non-empty entries, one `Patient`, observations with `effectiveDateTime`, codes, and integer `pews-total`; negative fixtures expose expected bad shapes. |
| Profile/coding, lightweight only | `test/fhir/conformance-harness.test.js`, fixture JSON | Checks local coding presence and selected clinical coding details: skip extension URL/value, `dataAbsentReason` codes, oxygen units, score observations. Strict UK Core/profile validation is not implemented. |
| Semantic mapping | `test/fhir/roundtrip.test.js` plus selected conformance-harness checks | FHIR -> chart maps patient fields, vitals, coded fields, BP components, oxygen delivery `{ value, unit }`, skip reasons, sorting, and hard errors for missing Patient/Observations. Chart -> FHIR emits the expected envelope, references, BP components, skip data, oxygen unit, and score observation. |
| Score conformance | `test/fhir/score-conformance.test.js` | Recomputes scores from adapter output with `npews-scorer.js`; stored `pewsTotal` must match for positive fixtures and mismatch for `bad-score`. This is the safety gate that keeps scoring outside the adapter. |
| Round trips | `test/fhir/roundtrip.test.js` | Both directions cover the supported patient, encounter, vital, skip, oxygen and score fields. This does not cover provenance. |
| Admission and search | `test/fhir/admission.test.js`, `test/fhir/smart.test.js` | Isolated context, recognition, pagination, retry and rejection cases. |
| Same admission through both routes | `test/fhir/seed.test.js`, `test/browser/smart.py` | Checks generated raw inputs, expected birthday transition and the actual local launch against direct rendering. |

## Appendix: future work / unresolved mappings

These items are draft or aspirational. They are **not** implemented by `chart/fhir-adapter.js` unless stated above.

- Strict FHIR R4 and UK Core profile validation with pinned package versions, validator reports, and warning allow-lists.
- National/canonical code decisions for PEWS total, escalation labels, respiratory distress values, oxygen device values, AVPU including `Asleep`, trigger codes, and skip-reason scoring impact. The legacy PEWS code system and extensions are interim project-local conventions.
- `QuestionnaireResponse` representation for carer concern and clinical intuition.
- `Condition` or `Flag` representation for sepsis/specific concern.
- `Provenance`, `Practitioner`, and `Organization` emission; the adapter currently ignores practitioner/organisation context. A `Provenance` resource referencing the rendered Observations, with an `agent` identifying the chart component and its version, would be the standard FHIR way to record which component version produced a given view (roadmap R61). It is not implemented because the SMART shell (`smart/smart.js`) is deliberately read-only (`patient/*.read`, see [`smart/README.md`](../smart/README.md)): writing a `Provenance` resource needs write scope, which most EHR deployments will not grant to a viewer-only app, and adding it would be a material change to the app's security posture requiring its own safety and governance review, not a drive-by addition. A custom request header (e.g. `X-Npews-Chart-Version`) was tried as a scope-free alternative and rejected: it needs no new grant in principle, but it turns every plain GET into a CORS preflight, and the local sandbox's HAPI server (representative of an unconfigured FHIR endpoint) does not allow the header, so the browser blocks the request outright - confirmed by running the SMART sandbox end-to-end. There is no channel demonstrated to work without either write scope or prior, EHR-specific CORS coordination, so R61 remains open pending that governance decision.
- Score observation `derivedFrom`, sub-score components, trigger metadata, and already-escalated flags.
- Additional fixture categories from the draft conformance plan, such as deterioration-escalation and age-band-boundary bundles.
