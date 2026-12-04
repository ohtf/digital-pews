<!-- GENERATED FILE - do not edit by hand.
     Source of truth: spec/ed-pews-scoring-spec.json
     Regenerate with: npm run generate:scoring -->

# ED-PEWS Scoring - Unified Reference Table

> **PROVISIONAL DEVELOPMENT POLICY. Not clinically reviewed or approved. Interim interpretations are listed under provisionalChoices and await NHS England confirmation. Do not use clinically.**
>
> Revision `2026-12-02-provisional`. NHS England Emergency Department NPEWS charts with GCS, all four age bands, labelled updated 3 November 2026 (see reference-sources/README.md).
>
> On 2026-12-02 the band colour immediately above and below every printed axis line on page 1 of all four public ED charts was sampled from a 200 dpi rendering, using the label positions reported by pdftotext -bbox (agent check, not clinical sign-off). Respiratory rate, SpO2, oxygen, heart rate, CRT and ongoing blood pressure match the inpatient canonical bands in both sections; the triage blood pressure grid has no bands, and its red-box edges are recorded under triageBloodPressureZones. test/ed-pews/ed-chart-vectors.test.js holds the transcribed values.

## Assessment phases

| Phase | Code | Carer question | Blood pressure | Required for a total |
| --- | --- | --- | --- | --- |
| Triage, assessment and initial observations | `initial` | How is your child different since the decision to bring them here? (W/S/B) | Plotted, not scored; red-box prompt | respiratoryRate, respiratoryDistress, oxygenSaturation, oxygen, heartRate, capillaryRefill |
| Ongoing observations | `ongoing` | How is your child different since I last saw them? (W/S/B/A/U) | Scored on the bands | respiratoryRate, respiratoryDistress, oxygenSaturation, oxygen, heartRate, bloodPressure, capillaryRefill |

## Numerically scored vital signs

### Respiratory rate (breaths/min)

| 0 to 11 months | 1 to 4 years | 5 to 12 years | ≥ 13 years |
| --- | --- | --- | --- |
| 0–9.99 → 4 (Pink)<br>10–19.99 → 2 (Orange)<br>20–29.99 → 1 (Yellow)<br>30–49.99 → 0 (White)<br>50–59.99 → 1 (Yellow)<br>60–69.99 → 2 (Orange)<br>70+ → 4 (Pink) | 0–9.99 → 4 (Pink)<br>10–19.99 → 2 (Orange)<br>20–39.99 → 0 (White)<br>40–49.99 → 1 (Yellow)<br>50–59.99 → 2 (Orange)<br>60+ → 4 (Pink) | 0–9.99 → 4 (Pink)<br>10–14.99 → 2 (Orange)<br>15–19.99 → 1 (Yellow)<br>20–24.99 → 0 (White)<br>25–39.99 → 1 (Yellow)<br>40–49.99 → 2 (Orange)<br>50+ → 4 (Pink) | 0–9.99 → 4 (Pink)<br>10–14.99 → 1 (Yellow)<br>15–24.99 → 0 (White)<br>25–29.99 → 1 (Yellow)<br>30–39.99 → 2 (Orange)<br>40+ → 4 (Pink) |

### Heart rate (bpm)

| 0 to 11 months | 1 to 4 years | 5 to 12 years | ≥ 13 years |
| --- | --- | --- | --- |
| 0–79.99 → 4 (Pink)<br>80–89.99 → 2 (Orange)<br>90–109.99 → 1 (Yellow)<br>110–149.99 → 0 (White)<br>150–169.99 → 1 (Yellow)<br>170–179.99 → 2 (Orange)<br>180+ → 4 (Pink) | 0–59.99 → 4 (Pink)<br>60–69.99 → 2 (Orange)<br>70–89.99 → 1 (Yellow)<br>90–139.99 → 0 (White)<br>140–149.99 → 1 (Yellow)<br>150–169.99 → 2 (Orange)<br>170+ → 4 (Pink) | 0–59.99 → 4 (Pink)<br>60–69.99 → 2 (Orange)<br>70–79.99 → 1 (Yellow)<br>80–119.99 → 0 (White)<br>120–139.99 → 1 (Yellow)<br>140–159.99 → 2 (Orange)<br>160+ → 4 (Pink) | 0–49.99 → 4 (Pink)<br>50–59.99 → 2 (Orange)<br>60–69.99 → 1 (Yellow)<br>70–99.99 → 0 (White)<br>100–119.99 → 1 (Yellow)<br>120–129.99 → 2 (Orange)<br>130+ → 4 (Pink) |

### Blood pressure - systolic, ongoing observations (mmHg)

| 0 to 11 months | 1 to 4 years | 5 to 12 years | ≥ 13 years |
| --- | --- | --- | --- |
| 0–49.99 → 4 (Pink)<br>50–59.99 → 2 (Orange)<br>60–69.99 → 1 (Yellow)<br>70–89.99 → 0 (White)<br>90–99.99 → 1 (Yellow)<br>100–109.99 → 2 (Orange)<br>110+ → 4 (Pink) | 0–49.99 → 4 (Pink)<br>50–59.99 → 2 (Orange)<br>60–79.99 → 1 (Yellow)<br>80–99.99 → 0 (White)<br>100–119.99 → 1 (Yellow)<br>120–129.99 → 2 (Orange)<br>130+ → 4 (Pink) | 0–69.99 → 4 (Pink)<br>70–79.99 → 2 (Orange)<br>80–89.99 → 1 (Yellow)<br>90–109.99 → 0 (White)<br>110–119.99 → 1 (Yellow)<br>120–129.99 → 2 (Orange)<br>130+ → 4 (Pink) | 0–79.99 → 4 (Pink)<br>80–89.99 → 2 (Orange)<br>90–99.99 → 1 (Yellow)<br>100–119.99 → 0 (White)<br>120–129.99 → 1 (Yellow)<br>130–139.99 → 2 (Orange)<br>140+ → 4 (Pink) |

### Oxygen saturation (SpO₂ %)

| 0 to 11 months | 1 to 4 years | 5 to 12 years | ≥ 13 years |
| --- | --- | --- | --- |
| 0–91 → 4 (Pink)<br>91.01–94.99 → 1 (Yellow)<br>95–100 → 0 (White) | 0–91 → 4 (Pink)<br>91.01–94.99 → 1 (Yellow)<br>95–100 → 0 (White) | 0–91 → 4 (Pink)<br>91.01–94.99 → 1 (Yellow)<br>95–100 → 0 (White) | 0–91 → 4 (Pink)<br>91.01–94.99 → 1 (Yellow)<br>95–100 → 0 (White) |

### Oxygen delivery (%)

| 0 to 11 months | 1 to 4 years | 5 to 12 years | ≥ 13 years |
| --- | --- | --- | --- |
| 0–15.99 → 0 (White)<br>16–29.99 → 1 (Yellow)<br>30–49.99 → 2 (Orange)<br>50–100 → 4 (Pink) | 0–15.99 → 0 (White)<br>16–29.99 → 1 (Yellow)<br>30–49.99 → 2 (Orange)<br>50–100 → 4 (Pink) | 0–15.99 → 0 (White)<br>16–29.99 → 1 (Yellow)<br>30–49.99 → 2 (Orange)<br>50–100 → 4 (Pink) | 0–15.99 → 0 (White)<br>16–29.99 → 1 (Yellow)<br>30–49.99 → 2 (Orange)<br>50–100 → 4 (Pink) |

### Oxygen delivery (L/min)

| 0 to 11 months | 1 to 4 years | 5 to 12 years | ≥ 13 years |
| --- | --- | --- | --- |
| 0–0.009 → 0 (White)<br>0.01–1.99 → 1 (Yellow)<br>2–5.99 → 2 (Orange)<br>6–20 → 4 (Pink) | 0–0.009 → 0 (White)<br>0.01–1.99 → 1 (Yellow)<br>2–5.99 → 2 (Orange)<br>6–20 → 4 (Pink) | 0–0.009 → 0 (White)<br>0.01–1.99 → 1 (Yellow)<br>2–5.99 → 2 (Orange)<br>6–20 → 4 (Pink) | 0–0.009 → 0 (White)<br>0.01–1.99 → 1 (Yellow)<br>2–5.99 → 2 (Orange)<br>6–20 → 4 (Pink) |

### Triage blood pressure red boxes (systolic mmHg)

| Age band | Lower box | Upper box |
| --- | --- | --- |
| 0 to 11 months | below 50 | 110 or above |
| 1 to 4 years | below 50 | 110 or above |
| 5 to 12 years | below 70 | 130 or above |
| ≥ 13 years | below 80 | 140 or above |

### Reasons for not recording blood pressure

| Reason | Printed code | Attempted | Concern | Scores |
| --- | --- | --- | --- | --- |
| Not attempted (no concern) | `NCO` | false | false | 0 |
| Unsuccessful attempt (no concern) | `U0` | true | false | 0 |
| Unsuccessful attempt (concern) | `U4` | true | true | 4 |
| Not attempted (concern) | none printed | false | true | 4 |

## Categorical parameters

### Respiratory distress

| Severity | Score |
| --- | --- |
| none | 0 (White) |
| mild | 1 (Yellow) |
| moderate | 2 (Orange) |
| severe | 4 (Pink) |

### Capillary refill time

| Range | Score |
| --- | --- |
| ≤ 2 seconds | 0 (White) |
| ≥ 3 seconds | 2 (Orange) |

Whole seconds only.

### Respiratory support device

- **Score 4, overriding the delivery level:** HF, BiP, CP (High Flow, BiPAP, CPAP)
- **Scored per delivery level:** NP, FM, HB, NRB (Nasal prongs, Face mask, Head box, Non-rebreather)

## Not numerically scored

- **Temperature:** think sepsis at >= 38 or < 36.
- **AVPU:** V → High; P → Emergency; U → Emergency. Prompt for GCS at V, P, U. GCS is displayed, never mapped to a level.
- **Abnormal pupillary response:** Emergency.
- **New suspicion of sepsis:** Medium; septic shock: High.

## Incomplete observation sets

No PEWS total unless every required parameter for the phase is present. Partial points shown: yes. Partial points escalate on their own: yes.

## Escalation (PEWS total → level)

| Level | PEWS total |
| --- | --- |
| Low | 1–4 |
| Medium | 5–8 |
| High | 9–12 |
| Emergency | 13+ |

## Provisional choices awaiting national confirmation

- **triage-blood-pressure:** Triage blood pressure is plotted without bands and is not added to the total; readings inside the printed red boxes, and reasons recorded with concern, raise a prompt instead of adding points. Evidence: Triage section of page 1 shows red boxes, no bands.
- **triage-zone-1-4y:** The 1 to 4 years triage upper red box is drawn from 110 mmHg as printed. Evidence: Ongoing 4-point band on the same chart starts at 130 mmHg.
- **derogation-fourth-reason:** 'Not attempted (concern)' is recorded as attempted=false, concern=true and scores 4; no code is invented. Evidence: The chart prints no code for this reason.
- **ongoing-blood-pressure-required:** An ongoing PEWS total needs a systolic blood pressure or one of the four reasons. Evidence: The chart offers derogation codes 'if required'.
- **incomplete-set:** No total for an incomplete set. The points recorded so far are shown with the missing parameters and set a minimum ('at least') escalation level, because missing parameters can only add points. Evidence: Project safety principle: missing input must not silently become a zero score.
- **device-override:** High flow, BiPAP and CPAP keep the inpatient score of 4. Evidence: ED chart legend omits the inpatient 'scores the maximum of 4' note.
- **escalation-thresholds:** Inpatient thresholds: 0 none, 1-4 Low, 5-8 Medium, 9-12 High, 13 or more Emergency. Evidence: NHS England describes ED PEWS as using consistent scoring and escalation levels.
- **specific-concerns:** AVPU, pupil and sepsis triggers use the inpatient escalation levels; GCS never derives a level. Evidence: ED page 1 prints no escalation table.
- **carer-question-triage:** The triage carer question accepts Worse, Same or Better; Asleep and Unavailable are accepted in ongoing observations only. Evidence: Printed response options for each question.
- **phase-order:** Every observation carries an explicit phase; once ongoing observations start, triage observations are rejected. Evidence: Page 1 layout: triage section followed by ongoing observations.
