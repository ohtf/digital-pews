# Clinical Safety - Digital PEWS

> Status: draft, initial hazard identification. This file supports clinical safety work but is not evidence that the component is approved, compliant, or safe for clinical deployment.

## Summary

| Field | Value |
| --- | --- |
| Product | Digital PEWS NPEWS scoring and observation-chart component |
| Repository | <https://github.com/ohtf/digital-pews> |
| Configuration item | Current source on the default branch; no clinically approved release has been designated |
| Intended use | Calculate NPEWS scores from supplied patient and observation data and render the corresponding observation chart for integration into a governed clinical system |
| Excluded use | Observation entry, EPR records, persistence, audit, operational alerting, reporting, autonomous diagnosis, or use as a complete SPOT/NPEWS solution |
| Intended users | Clinical-system integrators and suppliers; clinicians may view the component only within a locally governed deployment |
| Use environment | Embedded within an EPR or other governed clinical application on supported desktop or mobile browsers |
| Safety documentation owner | OHTF Digital PEWS project maintainers, <pews@openhealthtechnology.org> |
| Clinical Safety Officer | Not yet appointed or recorded for this component; required before clinical deployment |
| Safety status | Prototype evidence under development; not approved for direct clinical use |
| Last reviewed | Not yet clinically reviewed; initial draft created 2026-08-06 |

## Product boundary

OHTF develops and maintains Digital PEWS independently. Historical clinical-review evidence is retained, but does not constitute organisational clinical approval, appoint a CSO or change any release limitation. The first `v0.1.0` release is a development source snapshot only.

The authoritative [product and compliance boundary](spec/product-boundary.md) limits this repository to a composable scoring and charting component. The host clinical system owns data entry, patient identity, validation, persistence, provenance, audit, user access, alerts, acknowledgement, reporting, and operational clinical workflow.

This repository does not independently claim complete National PEWS compliance. A deployer must assess the integrated system, transferred controls, local workflow, and residual risks. The public demonstration uses synthetic data and is not a clinical service.

### Medical-device boundary

Chart display, PEWS calculation, patient-specific escalation interpretation and operational escalation must be assessed as distinct functions with explicit interfaces and intended purposes. The current component performs the first three; the supplier/host owns operational notification, acknowledgement, deadlines and action. A display-only function or easily verified simple score may be unlikely to qualify as a device under current MHRA guidance, but there is no blanket paper-tool/calculator exemption and the current public elements are not display-only products.

The [working boundary and assessment record](spec/medical-device-boundary.md) records the guidance accessed on 4 December 2026, the unresolved qualification/manufacturer questions and reassessment triggers. It is not a signed regulatory determination. R52/HS-2 remain open pending a named accountable decision-maker, agreed review date and formal assessment. A non-device conclusion would not remove applicable DCB0129/DCB0160 or clinical hazard-management obligations.

## Current safety position

The component has automated evidence for canonical scoring-configuration freshness, selected source-derived scoring behaviour, exact calendar age-band transitions, and FHIR score conformance. Important safety evidence remains incomplete:

- The [inpatient scorer](chart/npews-scorer.js) derives supported Specific Concern criteria and temperature warnings. Clinical Intuition and Carer Question still require the host's selected level when indicated. See [trigger tests](test/scoring/non-score-escalation.test.js) and the [data contract](spec/data-model.md). Independent clinical review and end-to-end host verification remain open.
- Local Chromium checks cover playback, observation inspection and selected Canvas pixels. Independent visual review, assistive technology testing and cross-browser evidence remain open. See the [test plan](spec/visual-regression-testing-plan.md#interaction-tests).
- Local Chromium tests exercise isolated charts and reconnection. Real host identity, external controls, accessibility and browser compatibility require deployment-specific verification.
- Both elements clear previous display data synchronously and invalidate superseded renders on replacement (B-10). For patient switches, hosts must supply both patient and observations together via `.data`, or clear before staging inputs with the inpatient convenience setters. These controls do not establish complete lifecycle isolation.
- Missing or malformed required data is not yet covered by a complete validation and failure-presentation contract.
- The `patient.ageBand` fallback used without DOB is not suitable for assured clinical scoring.
- The FHIR adapter uses interim repository-local codes where national canonical codes remain unresolved.
- No formal hazard workshop, agreed risk-scoring method, residual-risk acceptance, DCB0129 safety case, or regulatory assessment has been completed.

There is therefore no approved clinical release. The component must not be used for direct patient care without supplier and deployer clinical-safety assessment, completion of applicable controls, and explicit release approval.

## Safety roles

| Role | Applies? | Organisation/person | Evidence and notes |
| --- | ---: | --- | --- |
| Component maintainer | Yes | OHTF Digital PEWS project maintainers | Own source, tests, documentation, issue triage, and communication of known limitations through this repository |
| Safety documentation owner | Yes | OHTF Digital PEWS project maintainers, <pews@openhealthtechnology.org> | Maintains this file pending formal governance arrangements |
| Clinical Safety Officer | Required before clinical deployment | Not yet appointed or recorded | Must review the intended purpose, hazard analysis, controls, residual risks, and release evidence |
| Manufacturer / supplier | Deployment-specific | Not determined by this repository | Must determine its role, applicable DCB0129 and medical-device obligations, and provide deployment evidence |
| Deployer / healthcare organisation | Deployment-specific | Integrating Trust or care organisation | Owns DCB0160 activities, local workflow, transferred controls, training, deployment, monitoring, and incident response |
| Operator | Outside component scope | Host clinical service | Uses the integrated clinical system, not this source repository directly |
| Relevant IT provider | Deployment-specific | Host EPR and infrastructure providers | Must be identified and assessed by the supplier and deployer |

## Applicable assurance domains

| Domain | Standard or source | Current position | Evidence / owner |
| --- | --- | --- | --- |
| National NPEWS requirements | NHS SPOT/NPEWS UI and clinical/technical specifications | Selected scoring and charting requirements apply; complete-solution compliance is expressly not claimed | [`spec/product-boundary.md`](spec/product-boundary.md); individual traceability planned under R9 |
| Clinical risk management during manufacture | DCB0129 | Applicability and accountable manufacturer require formal determination before clinical release; no safety case has been approved | Future appointed CSO and manufacturer/supplier |
| Clinical risk management during deployment | DCB0160 | Applies to each integrating healthcare organisation and cannot be discharged by this repository | Deployer CSO and local safety case |
| Medical-device regulation | UK MDR and current applicable guidance | Intended-purpose and classification assessment not completed | Supplier regulatory owner with clinical-safety input |
| Accessibility | WCAG 2.2 AA and NPEWS colour-blindness requirements | Partial; formal browser evidence and an evidenced colour-blindness approach remain open | R14-R18 and [`spec/visual-regression-testing-plan.md`](spec/visual-regression-testing-plan.md) |
| Information security | Secure development and deployment controls | Repository vulnerability reporting exists; deployment security is outside the component | [`SECURITY.md`](SECURITY.md), supplier, and deployer |
| Data protection and records management | UK GDPR, DPA 2018, local information governance | Component does not persist records; host handling of patient data requires local assessment | [`spec/product-boundary.md`](spec/product-boundary.md) and deployer evidence |

The project has access to a gitignored patient-derived ED resource for controlled analysis. It is not part of the component or public demo and will be replaced by independently generated fixtures. See [`spec/patient-derived-data-assessment.md`](spec/patient-derived-data-assessment.md).

## Assumptions and transferred controls

The component safety argument depends on the integrating system satisfying these controls:

| ID | Required host/deployer control | Responsible party | Verification required before use |
| --- | --- | --- | --- |
| TC-001 | Supply the correct patient, date of birth, observation timestamps, units, values, coded categories, skip reasons, and trigger data with validated provenance | Host/EPR integrator | Contract tests and local end-to-end clinical validation |
| TC-002 | Use DOB for assured age-band scoring and do not expose `patient.ageBand` as a clinician-selectable scoring override | Host/EPR integrator | Integration configuration and boundary tests |
| TC-003 | Preserve source observations and component results in the clinical record with author, timestamps, amendments, and audit history | Host/EPR and deployer | Local record and audit testing |
| TC-004 | Implement clinical-intuition, carer-concern, specific-concern, sepsis, AVPU, and other escalation workflows not supplied by the component, including acknowledgement and action | Host/EPR and deployer | Local workflow simulation and clinical sign-off |
| TC-005 | Treat component output as decision support, preserve clinician ability to escalate independently, and never use a low score to prevent escalation | Deployer clinical governance | Training, workflow design, and usability testing |
| TC-006 | Provide authentication, authorisation, availability, downtime procedures, monitoring, support, and incident response | Supplier and deployer | Operational readiness and DCB0160 evidence |
| TC-007 | Validate the integrated display on supported browsers, devices, zoom levels, fonts, themes, and EPR chrome without altering mandated clinical semantics | Supplier and deployer | Approved visual and accessibility test evidence |
| TC-008 | Review component updates, known limitations, changed clinical behaviour, and residual risks before promoting a new version | Supplier and deployer | Controlled release and configuration records |

## Initial hazard log

Risk ratings are deliberately not assigned yet. Severity, likelihood, acceptability criteria, and residual-risk approval require an agreed method and review by a competent Clinical Safety Officer. `Open` means further controls or evidence are required; `Controlled, unreviewed` means controls exist but have not received formal CSO effectiveness review.

| ID | Hazardous condition | Foreseeable causes | Potential clinical harm | Existing and planned controls | Owner | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H-001 | The component displays an incorrect PEWS component score or total | Incorrect threshold, stale generated configuration, scoring defect, unsupported input, or unit mismatch | Inappropriate escalation level, delayed review, unnecessary escalation, or loss of trust in the chart | Canonical JSON source; generated artifacts; freshness and scoring tests; source-derived vectors to expand under R11; host input control `TC-001` | Component maintainer | Controlled, unreviewed | [`spec/npews-scoring-spec.json`](spec/npews-scoring-spec.json), [`test/scoring/generated-artifacts-current.test.js`](test/scoring/generated-artifacts-current.test.js), [`test/fhir/score-conformance.test.js`](test/fhir/score-conformance.test.js) |
| H-002 | An observation is scored against the wrong age band | Incorrect/missing DOB, timestamp error, use of the unassured `patient.ageBand` fallback, boundary arithmetic defect, or discretionary band override in the host | PEWS under- or over-scoring near age thresholds and inappropriate escalation | Exact calendar arithmetic; birthday-boundary tests; no clinician band override; explicit chart boundary; `TC-001` and `TC-002`; open boundary-policy work under R46 | Component maintainer and integrator | Controlled, unreviewed | [`chart/age-band.js`](chart/age-band.js), [`test/scoring/age-band.test.js`](test/scoring/age-band.test.js), [`spec/product-boundary.md`](spec/product-boundary.md) |
| H-003 | The displayed escalation level is lower than the clinically indicated level | Trigger data is absent or incorrectly mapped; raw concern has no selected level; AVPU state is interpreted incorrectly; or specific-concern/sepsis data is omitted | Delayed senior review, treatment, or emergency response | Explicit and derived `CI`, `CQ`, and `SC` decisions participate in highest-level selection with criterion/origin provenance; unresolved raw concerns and abnormal-temperature sepsis prompts remain visible; automatic rules have unit tests and an isolated demo scenario; clinician review confirmed AVPU mapping against the NHS England reference chart on 2026-08-11; host controls `TC-004` and `TC-005` | Component maintainer and integrator | Open | [`spec/escalation.md`](spec/escalation.md), [`spec/decisions.md`](spec/decisions.md), [`chart/npews-scorer.js`](chart/npews-scorer.js), [`test/scoring/non-score-escalation.test.js`](test/scoring/non-score-escalation.test.js), roadmap R10 |
| H-004 | The chart visually implies a false trend or misrepresents a value | Skips joined by a line, flow plotted against the percentage scale, overlapping or clipped readings, incorrect colour or responsive-layout defect | Clinician misinterprets deterioration, recovery or severity | Proportional positions, separate oxygen axes and markers, skip and unit breaks, labelled distress rows and centred score boxes. Review the oxygen scale extremes, close timestamps and B-08. Screen colours await NHSE confirmation under R50. | Component maintainer | Open | [Rendering decisions](spec/implementation-notes.md#reviewing-observations), [pixel checks](test/browser/integration.py), [open findings](spec/bug-log.md) |
| H-005 | The chart presents stale or internally inconsistent patient state | Time-window selection affects latest status, replacement retains earlier identity or two instances share state | Clinician acts on old observations or mismatched score, chart and identity | Isolated shadow roots, atomic replacement, render cancellation, host-owned title and per-instance windows; host must switch external identification and data together; `TC-007` | Component maintainer and integrator | Open | [Integration evidence](spec/integration-progress.md#chart-isolation), [browser tests](test/browser/integration.py) |
| H-006 | Missing, malformed, or unsupported data appears normal or is silently omitted | Null/invalid values, unknown category/device code, missing required fields, unsupported unit, unavailable blood pressure, or host mapping failure | False reassurance, incomplete score, hidden deterioration, or inability to interpret the chart | Defined data model; skip-reason support; FHIR and scorer tests; malformed-input browser tests planned under R15; missing-BP policy research under R53; `TC-001`; explicit validation/failure contract still required | Component maintainer and integrator | Open | [`spec/data-model.md`](spec/data-model.md), [`spec/fhir.md`](spec/fhir.md), roadmap R15 and R53 |
| H-007 | FHIR conversion changes, loses, duplicates or miscodes clinical information | Mixed admissions, partial results, incorrect units, interim codes, unsupported triggers or stored score trusted without recomputation | Incorrect chart, score, provenance or transferred clinical record | Check patient, encounter, period, status, codes and units; reject ambiguous rounds; recompute scores; verify the supplier mapping and unmapped inputs separately; `TC-001` | Component maintainer and integrator | Open | [FHIR contract](spec/fhir.md), [compatibility record](spec/smart-compatibility.md), [admission tests](test/fhir/admission.test.js) |
| H-008 | Colour, labels or interaction make clinical state inaccessible or ambiguous | Colour-only distinction, insufficient contrast, small text or targets, unavailable exact values, keyboard failure or host styling interference | Missed score band, observation, escalation or action by a user with visual, motor or cognitive access needs | Labelled severity rows, distinct oxygen markers and timestamped keyboard, pointer and touch inspection. Review screen reader output, contrast, zoom and touch targets in the host under R14-R18 and `TC-007`. | Component maintainer and integrator | Open | [Inspection controls](docs/integration.md#review-a-reading), [browser checks](test/browser/integration.py), [test plan](spec/visual-regression-testing-plan.md) |
| H-009 | An integrator or user treats the component as a complete clinical workflow or compliant solution | Scope misunderstood, demo used clinically, missing host controls, alerts assumed to have been dispatched, or output treated as autonomous advice | Escalation not actioned, record not persisted, missing audit trail, or unsafe reliance on incomplete behaviour | Explicit product boundary and permitted claims; README warning; synthetic demo; transferred controls `TC-003-TC-008`; deployment safety assessment required | Component maintainer, supplier, and deployer | Controlled, unreviewed | [`spec/product-boundary.md`](spec/product-boundary.md), [`README.md`](README.md), this file |
| H-010 | The emergency department chart is shown with the wrong clinical profile or assessment phase, or its provisional ED rules are taken as national policy | Host chooses the wrong element, mislabels a phase, records a triage set after ongoing observations, mixes ED and inpatient histories, or reads the development preview as approved | Wrong score or escalation level, a false trend across the triage and ongoing sections, or reliance on unconfirmed rules | Separate `<ed-pews-chart>` element fixes the profile; every render resets the engine to the inpatient profile unless the ED profile is passed; explicit, validated phase on every observation that cannot go backwards; identity strip names the chart, current phase and rule revision; provisional labels in the UI, documentation and specification; ED data the scorer rejects replaces the chart with an error | Component maintainer and integrator | Open | [`spec/ed-pews.md`](spec/ed-pews.md), [`spec/ed-pews-scoring-spec.json`](spec/ed-pews-scoring-spec.json), [`test/ed-pews/ed-scorer.test.js`](test/ed-pews/ed-scorer.test.js) |

## Safety controls and evidence

| Control ID | Control | State | Linked hazards | Evidence |
| --- | --- | --- | --- | --- |
| SC-001 | Keep numeric scoring thresholds in one canonical JSON source and generate runtime/human-readable artifacts | Implemented | H-001 | [`spec/npews-scoring-spec.json`](spec/npews-scoring-spec.json), [`scripts/generate-scoring.mjs`](scripts/generate-scoring.mjs) |
| SC-002 | Fail tests when generated scoring artifacts drift or selected scoring behaviours disagree with expected results | Implemented, coverage incomplete | H-001 | [`test/scoring/generated-artifacts-current.test.js`](test/scoring/generated-artifacts-current.test.js), [`test/scoring/config-matches-spec.test.js`](test/scoring/config-matches-spec.test.js), [`test/fhir/score-conformance.test.js`](test/fhir/score-conformance.test.js) |
| SC-003 | Derive age band from calendar DOB at each observation and date the displayed age | Implemented, host identity checks required | H-002, H-005 | [Birthday boundaries](test/scoring/age-band.test.js), [calendar DOB](test/browser/integration.py), [simulated EHR](test/browser/smart.py) |
| SC-004 | Prevent discretionary scoring-band selection and visibly delineate birthday transitions | Implemented, policy review open | H-002 | [`spec/product-boundary.md`](spec/product-boundary.md), [`spec/decisions.md`](spec/decisions.md), roadmap R46 |
| SC-005 | Break trend lines for skipped values, changes of oxygen unit and room air | Implemented, selected Chromium pixels checked | H-004 | [Renderer](chart/chart.js), [line tests](test/browser/integration.py), requirements `U3.10`, `U9.7` and `C9.6` |
| SC-006 | Keep latest PEWS and escalation presentation independent of the selected time window and scrolling | Implemented, local Chromium checks | H-005 | [Window behaviour](spec/implementation-notes.md), [browser tests](test/browser/integration.py) |
| SC-007 | Map one admission, reject ambiguous results and recompute scores from raw inputs | Implemented for the local subset, trigger and supplier evidence incomplete | H-001, H-005, H-006, H-007 | [Conformance](test/fhir/score-conformance.test.js), [SMART search](test/fhir/smart.test.js), [route comparison](test/browser/smart.py) |
| SC-008 | Document the component boundary, known limitations, permitted claims, and transferred controls | Implemented, unreviewed | H-003, H-005-H-009 | [`spec/product-boundary.md`](spec/product-boundary.md), this file |
| SC-009 | Apply every supported non-score trigger, retain provenance, surface unresolved concern/warning states, and choose the highest indicated escalation | Implemented, clinician mapping review recorded; formal safety assurance pending | H-003 | [`chart/npews-scorer.js`](chart/npews-scorer.js), [`test/scoring/non-score-escalation.test.js`](test/scoring/non-score-escalation.test.js), roadmap R10, and [`spec/escalation.md`](spec/escalation.md) |
| SC-010 | Add deterministic browser interaction, accessibility and visual regression evidence | Partial, local Chromium checks only | H-004-H-006, H-008 | [Embedding](test/browser/integration.py), [SMART](test/browser/smart.py), [remaining work](spec/visual-regression-testing-plan.md) |
| SC-011 | Define validation and explicit failure behaviour for malformed or incomplete required input | Planned | H-001, H-002, H-006 | Roadmap R15; detailed acceptance criteria still required |
| SC-012 | Isolate component state, lifecycle and host identity during updates | Implemented, unreviewed | H-005 | [Browser tests](test/browser/integration.py), R25-R27 and R68 |
| SC-013 | Keep historical playback outside the component and label the demo's simulated current observation explicitly | Implemented, browser evidence incomplete | H-005 | [`demo/demo.js`](demo/demo.js), [`spec/implementation-notes.md`](spec/implementation-notes.md) |
| SC-014 | Score ED observations only from the separate provisional ED policy: no total for an incomplete set, partial points treated as a minimum, recorded blood pressure reasons scored without inventing codes, and malformed, out-of-order or out-of-range input rejected | Implemented, provisional and clinically unreviewed | H-001, H-003, H-006, H-010 | [`chart/ed-pews-scorer.js`](chart/ed-pews-scorer.js), [`test/ed-pews/ed-chart-vectors.test.js`](test/ed-pews/ed-chart-vectors.test.js), [`test/ed-pews/ed-scorer.test.js`](test/ed-pews/ed-scorer.test.js) |
| SC-015 | Remove the previous ED chart on data replacement, clear on null, show an error for malformed input envelopes, and prevent pending renders from restoring invalidated data | Implemented for ED only, unreviewed | H-005, H-006, H-010 | [`chart/ed-pews-chart.js`](chart/ed-pews-chart.js), [`test/ed-pews/ed-element-lifecycle.test.js`](test/ed-pews/ed-element-lifecycle.test.js), B-10 in [`spec/bug-log.md`](spec/bug-log.md) |
| SC-016 | Remove the previous inpatient chart on data replacement, reject malformed direct assignments, and prevent pending renders from restoring invalidated data | Implemented, not clinically reviewed | H-005, H-006 | [`chart/npews-chart.js`](chart/npews-chart.js), [`test/inpatient/npews-element-lifecycle.test.js`](test/inpatient/npews-element-lifecycle.test.js), B-10 in [`spec/bug-log.md`](spec/bug-log.md) |

## Safety change and release expectations

- A change to scoring, age-band selection, escalation, clinical colours, plotted geometry, line continuity, data mapping, or safety-relevant options must update the relevant specification, tests, and hazard/control evidence in the same change.
- Generated scoring artifacts must remain current and all automated tests must pass.
- Intentional visual changes require comparison with the authoritative NHS reference and explicit human review; regenerating a baseline is not approval by itself.
- Known limitations and transferred controls must accompany any component release or integration handover.
- No version may be designated for clinical deployment until a competent CSO has reviewed the intended use, hazard analysis, control effectiveness, residual risks, and release evidence.
- Deployment approval and local residual-risk acceptance remain the responsibility of the integrating healthcare organisation under its own governance.

## Incident and concern reporting

Report suspected patient-safety defects privately to <pews@openhealthtechnology.org>. Do not include patient-identifiable data. Security vulnerabilities should follow [`SECURITY.md`](SECURITY.md); a security issue with possible clinical impact must also be treated as a safety hazard.

For each confirmed safety incident or near miss, the maintainers must preserve the report, assess immediate containment, link or add the relevant hazard, identify affected versions, record corrective actions and evidence, and communicate residual risk to known integrators where possible.

## Open safety actions

- Appoint and record a competent Clinical Safety Officer before clinical deployment.
- Agree the risk-scoring and acceptability method, then clinically review and rate every hazard.
- Determine manufacturer/supplier roles and the applicability of DCB0129 and medical-device regulation for the intended release model.
- Complete R9 requirement allocation and traceability.
- Complete controls planned under R11-R19 and R25-R27 where required for the intended release.
- Run a multidisciplinary hazard workshop and decide whether to create a Tier 2 `HAZARD-LOG.md`, `SAFETY-CASE.md`, and `SAFETY-PLAN.md` file set.
- Define release configuration identification, safety sign-off, review cadence, and residual-risk communication.

## Review log

| Date | Reviewer | Scope | Outcome | Follow-up |
| --- | --- | --- | --- | --- |
| 2026-12-04 | Agent-prepared, unreviewed | ED input replacement and pending-render review (B-10, SC-015) | ED element clears old DOM on data replacement/null, rejects malformed envelopes, and invalidates superseded render callbacks; no scoring changes | Formal clinical-safety review remains required; inpatient counterpart remains open under H-005/R25-R27 |
| 2026-12-02 | Agent-prepared, unreviewed | Provisional ED-PEWS development preview (H-010, SC-014) | ED profile built on a separate policy with every interim interpretation recorded; ED bands checked against every printed axis line of the four public ED charts; inpatient rendering compared before and after on 26 full-page screenshots with no pixel changes. No clinical review and no approval claimed | Maintainer and clinical review of the provisional choices; NHS England answers to the open ED questions (roadmap R69) |
| 2026-08-11 | Clinician maintainer | R10 non-score escalation, including AVPU current-value interpretation | AVPU V/P/U mapping confirmed against the NHS England reference chart; R10 implementation accepted for this development stage | Formal safety assurance and integrated workflow validation remain required before clinical deployment |
| 2026-08-06 | Unreviewed working draft | Initial component boundary, known limitations, preliminary hazards, controls, and transferred responsibilities | Draft created; no maintainer or clinical safety approval and no residual-risk acceptance claimed | Maintainer review, formal CSO appointment, hazard workshop, risk assessment, and Tier 2 decision required before clinical deployment |
