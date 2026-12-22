# NPEWS Data Model

The `<npews-chart>` component consumes exactly **two clinical inputs**: a `Patient` and an
array of `Observation`s (raw vital signs). Everything else — the applicable age band, the
PEWS score, the escalation level — is **computed by the component**, never supplied. An
optional presentation-options object remains separate from both clinical inputs. This
document defines those inputs, presentation options, and the data-entry reference codes.

Derived/config structures are documented where they live:

- **Scoring thresholds** → [`npews-scoring-spec.json`](./npews-scoring-spec.json) (source
  of truth) and the [generated reference table](./npews-scoring-tables.generated.md).
- **Age bands, bounds and escalation metadata** → `chart/npews-scoring-config.js`.
- **Escalation levels, triggers and actions** → [`escalation.md`](./escalation.md).

---

## 1. Patient

```javascript
{
  name: string,          // required — full name
  dob: string,           // ISO 8601 (YYYY-MM-DD). Required for assured clinical scoring
  nhsNumber?: string,    // formatted with spaces
  ward?: string,
  bed?: string,
  consultant?: string,
  admittedAt?: string,   // ISO 8601
  // Display-only fallbacks (ignored when dob is present):
  age?: string,          // human-readable, e.g. "7 years"
  ageBracket?: string,   // e.g. "5-12"
  ageBand?: string,      // one of '0-11m' | '1-4y' | '5-12y' | '13+y'
}
```

### Age-band selection (important)

- `dob` is the **authoritative** input for age-band selection. The component resolves the
  applicable band per observation from `dob` + the observation timestamp using **calendar
  completed years** (`chart/age-band.js`), so the boundary lands exactly on the 1st /
  5th / 13th birthday. Day-based approximations (`days/365.25`) are deliberately avoided
  because they mis-fire around leap-year birthdays.
- `ageBand` is a **display/fallback hint only** — used only when `dob` is missing. It must
  match a key in `AGE_BANDS`. This compatibility fallback is not an alternate-form override
  and is not suitable for assured clinical scoring.
- The canonical half-open band bounds (years) live in `npews-scoring-spec.json`
  (`ageBandBounds`) → generated into `AGE_BAND_BOUNDS`: `0-11m`=[0,1), `1-4y`=[1,5),
  `5-12y`=[5,13), `13+y`=[13,∞).
- **Boundary crossing:** when an admission spans a birthday the component does not stop one
  chart and start another — it joins them. The trend line stays continuous on a unified
  y-scale (the union of the spanned bands' ranges) while the coloured scoring-band
  backgrounds switch at the exact birthday instant, with a dashed divider marking the seam.
- `age` / `ageBracket` are human-readable display strings only and play no part in scoring.

The header treats a date-only DOB as a calendar day in the chart's local time zone. It labels the age at the last supplied observation with the date of that observation. With an empty history it labels a calculated age as age today. An age supplied without DOB is labelled as reported.

---

## 2. Observation

Raw vital signs at one instant. **No scores are authored here** — the component computes
`pewsTotal` / `escalationLevel` / per-observation age band from the vitals + the patient's
DOB, and ignores any score present in input.

```javascript
{
  id: string,                         // unique
  timestamp: string,                  // ISO 8601

  respiratoryRate: number | null,     // breaths/min
  respiratoryDistress: string | null, // 'none' | 'mild' | 'moderate' | 'severe'

  oxygenSaturation: number | null,    // %
  oxygenDevice: string | null,        // 'air' or a device code (see reference below)
  oxygenDelivery: { value: number, unit: '%' | 'L/min' } | null, // null = room air

  heartRate: number | null,           // bpm
  bloodPressureSystolic: number | null,  // mmHg (scored)
  bloodPressureDiastolic: number | null, // mmHg (carried for display; not scored)
  capillaryRefill: number | null,     // seconds

  avpu: string | null,                // 'A' | 'V' | 'P' | 'U' | 'asleep' (escalation only)
  abnormalPupillaryResponse?: boolean | null,
  temperature: number | null,         // °C (Think sepsis warning only, not scored)
  newSepsisSuspicion?: 'none' | 'sepsis' | 'septic-shock' | null,

  clinicalIntuition?: 'yes' | 'no' | 'skip',
  carerQuestion?: 'W' | 'S' | 'B' | 'A' | 'U' | 'skip',
  escalationTriggers?: Array<{
    code: 'CI' | 'CQ' | 'SC',
    level: 'none' | 'low' | 'medium' | 'high' | 'emergency',
  }>,

  // Optional, one per vital that was skipped (value then null):
  //   <field>_skipReason?: string    e.g. respiratoryRate_skipReason: 'U4'
}
```

Field constraints: `avpu` ∈ {A,V,P,U,asleep}; `respiratoryDistress` ∈ {none,mild,moderate,severe};
any vital may be `null` (skipped). `oxygenDelivery` is `null` on room air; a change of
`unit` (`%` ↔ `L/min`) causes a deliberate line break in the chart (a real modality change,
not a continuous trend).

`clinicalIntuition` and `carerQuestion` preserve the national response codes. A concerned response does not imply one fixed escalation level: the host supplies the explicitly selected level in `escalationTriggers`. An explicit `none` records that the response was assessed without activating escalation. The scorer automatically derives Specific Concern decisions from AVPU `V`/`P`/`U`, abnormal pupillary response, and new sepsis/septic-shock suspicion. Temperature ≥38°C or <36°C produces a “Think sepsis” warning but no escalation level. The scorer combines active decisions with numeric PEWS and selects the highest level.

The scorer adds these derived output fields to each observation:

- `scoreEscalationLevel`: the level from numeric PEWS alone.
- `escalationLevel`: the highest active level across PEWS and non-score decisions.
- `escalationReasons`: active contributors, including derived `P` provenance when numeric PEWS contributes.
- `escalationDecisions`: every non-score decision with `{ code, level, criterion, origin }`; `origin` is `host-selected` or `derived`.
- `pendingEscalationResponses`: raw Yes/Worse responses for which the host has not supplied a level.
- `clinicalWarnings`: non-escalating prompts such as `{ code: 'THINK_SEPSIS', criterion, message }`.

`SC`, `CQ`, `CI`, and derived `P` are the national short codes documented in [`escalation.md`](./escalation.md). Mapping these fields to EPR/FHIR structures remains open under R38; the component contract does not prescribe an EPR workflow.

---

## 3. Presentation options

Presentation options configure how the component is embedded without becoming part of the
patient or observation record. They are assigned through the Web Component's `.options`
property and persist when `.data` is replaced.

```javascript
chart.options = {
  showDemographics: false, // optional boolean; defaults to true
  showValues: true,        // show numeric labels by plotted points
  initialLayout: 'auto',   // auto, mobile, portrait or landscape
  initialTimeWindow: 24,   // positive finite number of hours
};
```

`showDemographics` controls the complete patient-identification header. The component does
not infer this setting from absent patient fields: only an explicit `false` hides the header.

Assigning `.options` replaces the options object. For partial changes, spread the previous value. Auto layout uses the chart's width: mobile below 480 CSS px, portrait below 720, landscape otherwise. An unchanged `initialTimeWindow` preserves a user's toolbar choice across data and presentation updates. Changing the option sets a new window; omitting a previously explicit window resets it to 24 hours. The window always ends at the latest supplied observation.

Supply one round per distinct instant in chronological order. Dense windows open at the latest end and allow horizontal review. `showValues` controls optional labels beside ordinary numeric points. The chart retains oxygen unit labels and device codes. It omits point labels that would obscure other marks. [Reading inspection](../docs/integration.md#review-a-reading) remains available with either setting.

---

## 4. Data-entry reference

> Source: Configuration Document for SPOT NPEWS (NHS England).

### Skip-reason options

A skipped vital sets its value to `null` and records a `<field>_skipReason` code.

**Blood pressure**

| Code | Meaning | Scores |
| --- | --- | --- |
| `NCO` | Not attempted (no concern) | 0 |
| `U0` | Unsuccessful attempt (no concern) | 0 |
| `U4` | Unsuccessful attempt (concern) | 4 |
| `Other` | Free-text; user chooses to score 0 or 4 | 0 or 4 |

**Carer Question / Clinical Intuition** — may be skipped (no reason required).

### Respiratory support device codes

| Code | Device | Scoring |
| --- | --- | --- |
| `HF` | High Flow | Score 4 (override) |
| `BiP` | BiPAP | Score 4 (override) |
| `CP` | CPAP | Score 4 (override) |
| `NP` | Nasal prongs | Per oxygen-delivery band |
| `FM` | Face mask | Per oxygen-delivery band |
| `HB` | Head box | Per oxygen-delivery band |
| `NRB` | Non-rebreather | Per oxygen-delivery band |

`air` denotes room air (no supplemental oxygen).

---

## 5. Data files

- **`npews-scoring-config.js`** — `AGE_BANDS`, `AGE_BAND_BOUNDS`, `ESCALATION_META` and the
  generated `SCORING_BANDS_BY_AGE`. Loaded as an ES module by `chart.js`, `npews-scorer.js`
  and `age-band.js`.
- **`age-band.js`** — pure module: selects the band for a DOB + instant (calendar
  completed-years) and splits a window into per-band segments for seamless crossing.
- **`npews-scorer.js`** — `scoreObservationsForPatient(patient, observations)` resolves the
  band per observation, scores the vitals and derives the escalation level. Single source of
  truth for `pewsTotal` / `escalationLevel`.
- **`demo-data.js`** — `PATIENT` + `OBSERVATIONS` (raw vitals only) for the standalone chart.
- **`scenarios.js`** — the demo-harness scenario catalogue.

---

## ED-PEWS observations

Provisional development contract for the separate `<ed-pews-chart>` element (`chart/ed-pews-chart.js`). It reuses the observation fields in section 2, with the differences below. The ED scorer (`chart/ed-pews-scorer.js`) rejects data that breaks them, and the element then shows an error instead of a chart. Interim interpretations are listed in [`ed-pews-scoring-tables.generated.md`](./ed-pews-scoring-tables.generated.md#provisional-choices-awaiting-national-confirmation).

```javascript
{
  phase: 'initial' | 'ongoing',  // required: triage, assessment and initial observations, or ongoing observations
  bloodPressureDerogation?: { attempted: boolean, concern: boolean } | null,  // why BP was not recorded
  gcs?: { eye: 1-4, verbal: 1-5, motor: 1-6 } | null,  // displayed; never mapped to an escalation level
  // ...all other fields as in section 2
}
```

- `phase` is required, and observations must not go back from `ongoing` to `initial`. Observations must be in chronological order. The component never infers the phase from position, time or location.
- Missing is not normal. `oxygenDevice: 'air'` records room air; a `null` device, or a level device without `oxygenDelivery`, leaves oxygen missing. No total is produced until every parameter the phase requires is present. The result then carries `pewsTotal: null`, `partialTotal`, `complete: false` and `missingParameters`, and the partial points set a minimum escalation level.
- Blood pressure: record a systolic value (diastolic optional, never above systolic) or a `bloodPressureDerogation`, not both. The four combinations are NCO (not attempted, no concern, scores 0), U0 (unsuccessful, no concern, 0), U4 (unsuccessful, concern, 4) and not attempted with concern (4, no printed code). Initial-phase blood pressure is plotted but not scored.
- `carerQuestion` accepts `W`, `S`, `B` or `skip` in the initial phase, plus `A` and `U` in the ongoing phase.
- Values outside the charted range, CRT in fractions of a second, unknown codes and malformed objects are rejected rather than scored 0.

Each scored ED observation also carries `profile: 'ed-pews'`, `policyRevision`, `ageBand`, `scoreBreakdown`, `bloodPressureScored`, `gcsTotal` and the escalation fields described in section 2.
