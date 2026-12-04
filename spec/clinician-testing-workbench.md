# Clinician testing workbench

Status: proposed, 4 December 2026. Requested by the maintainer for OHTF-organised testing with paid volunteer clinicians. This specifies future work, not an implemented service or clinical approval. Delivery is tracked under R72-R74 in the [roadmap](roadmap.md).

## Purpose and boundary

Let doctors and nurses open a private invitation link, enter plausible synthetic cases, inspect the actual chart and submit feedback that maintainers can reproduce without asking them to recreate the case. Capture positive reviews and uncertainty as well as defects.

The workbench is a separate testing application around the existing component. Observation entry, session storage, participant administration and feedback collection do not become responsibilities or runtime dependencies of `chart/`. It is not a clinical service, EPR or operational escalation system. Existing [product](product-boundary.md), [medical-device](medical-device-boundary.md) and [safety](../SAFETY.md) limitations continue to apply. ED testing must visibly identify its provisional policy and unresolved interpretations.

## Participant workflow

1. Open an individual invitation link without installing software or obtaining a GitHub account. Explain the session, collected information, use of feedback, payment terms and synthetic-data restriction before participation.
2. Choose a prepared task or create a case. Prepared tasks provide comparable coverage; free exploration lets clinicians investigate their own questions.
3. Enter observations through a labelled form or table with explicit units, timestamps and relevant categorical controls. Offer a synthetic patient and a useful starting set rather than a blank technical data structure.
4. Inspect the chart and submit one of “Matches my expectation”, “Something looks wrong” or “I'm unsure”. Keep feedback available beside the chart.
5. Receive a submission reference and an explicit saved/failed status. Preserve the draft on recoverable errors and avoid duplicate submissions on retry.

### Case entry and review

- Support adding later observations with a simple time increment and copying the preceding set. Clearly mark copied values for review; do not imply that they were newly measured.
- Distinguish not measured, skipped and invalid values from normal observations. Never fill missing measurements with reassuring defaults. Explain errors beside the relevant input without discarding entered data.
- Keep profile selection explicit and session/task-bound: inpatient and ED use separate elements and data contracts, never inferred from age, missing data or location. Preserve the fixed profile in every saved case.
- Expose clinically relevant fields without technical codes. For ED, include explicit initial/ongoing phase and the supported blood pressure and neurological inputs required by the [data contract](data-model.md).
- Show editor and chart together where space permits; retain a usable stacked layout on smaller screens. Provide keyboard operation, visible focus, labelled errors and an accessible textual review of inputs/results rather than requiring interpretation of Canvas alone. Target WCAG 2.2 AA.
- Use the real component with its unchanged scoring policy, NHS band colours and escalation colours. Respect the current one-chart-per-document restriction by isolating the rendered chart in an iframe. Side-by-side comparisons need separate documents until instance isolation is verified.
- A rendered chart must identify which case revision it represents. Disable feedback against a pending replacement or attach it explicitly to the last displayed revision; never associate new inputs with an old chart. Test clear, error, replacement and recovery paths, accounting for the inpatient lifecycle limitation recorded in [B-10](bug-log.md#data-replacement-finding-2026-12-04).

## Evidence, not a general approval vote

Keep the following evidence types distinct:

| Activity | Question answered | Limitation |
| --- | --- | --- |
| Usability task | Can the participant enter, find and understand the intended information? | Successful task completion does not establish clinical correctness. |
| Independent clinical expectation | Does the result match what this clinician expected? | Agreement may reflect shared assumptions; disagreement may reflect policy ambiguity or an entry error. |
| Reference-backed conformance check | Does behaviour match an independently established authoritative expectation? | Requires documented source, expected result and review; the implementation cannot supply its own oracle. |

For selected prepared tasks, capture the expected score or interpretation before revealing the calculated result, with “not sure” available. This reduces anchoring on the software's answer. Exploratory tasks may use immediate chart feedback; record which method was used. Reference material can be provided for a distinct reference-check task, without presenting the application's own output as the answer key.

Positive reviews identify what was checked: plotting, missing-data handling, score, escalation presentation or readability. They retain the reviewed case revision and any caveats. Report coverage and review outcomes, not a blanket percentage of clinicians who “approved” the product. User testing does not replace formal clinical safety assurance or a regulatory assessment.

## Feedback and frozen reproduction bundles

For a discrepancy, require only the participant's expected behaviour and what they observed. Offer an optional category and selection of parameter, observation or chart region; provide a keyboard-accessible alternative to pointing. Do not require screenshots or a technical bug report from participants.

Each submitted review must freeze a versioned reproduction bundle containing:

- A unique submission ID, pseudonymous participant/session ID, task ID and case revision.
- Exact patient/observation inputs and selected clinical profile, including missingness and relevant units/times; preserve the submitted input as well as any normalised representation used for replay.
- Chart version and exact source commit/artifact identity, scoring-policy identity or content hash, workbench version and task/reference revision. Obtain these from a deployment manifest; do not require a new build step in `chart/` or rely on semver alone.
- Presentation options and relevant view state, including time window, layout, viewport, device scale, browser and timezone needed to understand or reproduce the display.
- The actual displayed score/escalation results, warnings or errors, feedback, evidence type and any pre-reveal expectation. Preserve an optional chart capture where supported, rather than treating a screenshot as a substitute for structured data.
- Submission time and the notice/consent version applicable to the session.

Later case edits create another revision and cannot mutate a submitted bundle. The reviewer must be able to distinguish captured historical output from a replay on a newer build. Unavailable historical artifacts or replay failures must be reported explicitly, not silently replaced with current behaviour.

## Private triage and improvement loop

Route submissions to an access-controlled review queue, not directly to public GitHub. A reviewer can replay the pinned case, inspect inputs/output and classify it as a rendering defect, scoring discrepancy, clinical-policy question, usability issue, entry error, duplicate, confirmed expected behaviour or unresolved finding. Retain positive and uncertain reviews, not only issues.

The improvement loop is:

```text
Submission → private triage → reviewed issue/change request
           → approved synthetic regression fixture → fix → targeted retest
```

Issue export creates a draft with expected/actual behaviour, minimal reproduction data, version identity and evidence links. A maintainer reviews for disclosure risk and authorises public publication. Keep private participant references out of public exports. Deduplicate related reports while retaining their independent evidence.

Clinician expectations must not automatically become assertions, scoring changes or screenshot baselines. Review against authoritative sources, record unresolved policy questions and follow existing clinical-policy change governance. Link accepted fixtures and fixes back to the originating finding and record the retest outcome; a positive original review is not evidence for an unreviewed later version.

## Storage, privacy and operation

Central collection requires a small private backend/service, separate from the static demonstration and reusable component. Hosting, storage technology and implementation language remain undecided. Do not introduce a service dependency into the chart or collect real clinical records to make testing easier.

- Permit invented cases only, consistent with the [synthetic-data assessment](patient-derived-data-assessment.md). Do not provide patient-record imports or use lightly perturbed identifiable cases.
- Warn against patient details in free text and captures. Provide a restricted quarantine/removal process for accidental disclosures before anyone exports material; a warning alone is not a control against disclosure.
- Separate contact and payment records from pseudonymous testing evidence, with restricted linkage. Pseudonymous submissions remain potentially personal data and need appropriate access and retention controls.
- Before recruitment, agree the responsible service/data owner, participant information, applicable lawful basis, retention/deletion schedule, withdrawal handling, access controls and incident contact. Protect invitation tokens, define expiry/revocation and keep credentials out of public URLs, exports and logs.
- Screen/audio recording is optional, separately consented, access-restricted and unnecessary for basic participation. Avoid collecting unrelated desktop content or unnecessary telemetry.
- Define reliable saved/unsaved states, authenticated reviewer access, input limits/validation, secure transport, backups and recovery appropriate to the service. Agree hosting and security review before deployment; no externally visible publication or recruitment is authorised by this spec.

## Pilot and expansion

Recommended first phase: 4-6 paid moderated pilot sessions of approximately 45-60 minutes. Include nurses who record observations and clinicians who review or act on PEWS, with relevant inpatient and ED experience. Payment is for time and is independent of positive or negative findings. Recruitment, rates, budget, session protocol and named facilitator/reviewer require maintainer agreement.

Each session includes a practice task, several prepared cases, participant-created exploration and a closing discussion. Use the pilot to identify problems in the workbench itself before opening a larger asynchronous cohort. Moderated-first is a recommendation pending agreement, not a prerequisite for recording this proposal.

Plan task coverage across age bands, normal/deteriorating/recovering trajectories, threshold and birthday boundaries, gaps/skips, oxygen transitions, non-score triggers and provisional ED phases/incomplete sets. Reuse and extend the scenario work under R5/R36/R43 rather than creating an untracked catalogue. Record participant role/experience at the minimum useful level and identify coverage gaps; the small pilot is not representative validation.

Report task completion, entry/interpretation misunderstandings, uncertainty, reproducible findings, positive checks and coverage by profile/task/version. Review the pilot findings before deciding whether the harness and session protocol are ready for unattended use.

## Delivery and acceptance

| Roadmap item | Completion evidence |
| --- | --- |
| R72 - Build the participant workbench | Invitation flow, synthetic templates/editor, explicit profiles, isolated real chart, accessible review and structured feedback operate end to end. Tests prove that pending/failed renders cannot submit feedback against the wrong revision, snapshots remain immutable, and save failures/retries preserve work without duplicating evidence. |
| R73 - Build evidence capture and private triage | Pinned reproduction bundles can be saved and replayed; version mismatches and unavailable artifacts are explicit. Reviewer authorisation, disclosure review, issue-draft export, deduplication and links to approved fixtures/fixes are tested. Privacy, retention, operational ownership and hosting/security decisions are recorded before collection. |
| R74 - Run and evaluate the clinician pilot | Approved recruitment/payment/protocol arrangements, moderated sessions, coverage and findings summary, triaged issues/positive evidence, reviewed fixture candidates and a recorded decision on readiness for asynchronous testing. Preserve the distinction between usability, clinician agreement and conformance evidence. |

This proposal does not select a vendor, authorise spending, recruit participants, deploy a service or change the chart API. Those decisions and the detailed storage/submission contracts remain implementation prerequisites.
