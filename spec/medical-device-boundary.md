# Chart display, scoring and escalation: medical-device boundary

Status: working regulatory-boundary note, 4 December 2026. This records the distinction raised by the maintainer after PCHT2026 and the published guidance considered below. It is not an MHRA determination, a signed regulatory assessment, or permission for clinical deployment.

## Separate the functions

A faithful display of supplied observations is a different function from interpreting those observations or running a clinical escalation workflow. Define and assess the intended purpose of each function, its interfaces and the integrated product; do not treat every function as having the same regulatory status merely because they share an EPR screen.

| Function | What it does | Current allocation | Regulatory question |
| --- | --- | --- | --- |
| Observation-chart display | Plots supplied observations, values, time and reference bands, with faithful handling of gaps and units. | Component. | A genuinely display-only function may fall outside medical-device qualification, depending on its intended purpose and behaviour. Clinical monitoring claims, patient-specific interpretation or additional analysis can change that assessment. |
| PEWS calculation | Selects the applicable age band, assigns parameter scores and adds the total. | Component. | Easily verified simple scores may be unlikely to qualify under current MHRA guidance, but that is not a blanket exemption. Assess the full lookup/calculation chain, data provenance and the intended user's ability to check the result. |
| Escalation interpretation and presentation | Combines the score, clinical intuition, carer concern and specific concerns into the highest supported level; presents prompts and associated guidance. | Component for supported rules; host supplies clinical decisions and governs their use. | Patient-specific interpretation that influences clinical decisions needs its own qualification assessment. A score-based level or concern override is more than passive drawing, even when no message is sent. |
| Operational escalation | Contacts the right team, routes/acknowledges alerts, tracks review and outcome deadlines, handles non-response and handover, and records actions. | Supplier/host clinical system and deployer; outside this component. | Clinical decision-making or treatment/monitoring functions may bring device obligations; purely administrative messaging is not automatically a device. Assess the actual workflow and its clinical purpose. |

This is a responsibility and assessment boundary, not an assertion that display is always unregulated or that any feature called “escalation” is automatically a medical device. Clinical risk and medical-device qualification are different questions. An incorrect display can harm patients even if it does not qualify as a device.

## What the MHRA guidance supports

The MHRA's [software guidance](https://www.gov.uk/government/publications/medical-devices-software-applications-apps), under “Non medical functions”, distinguishes reproducing a paper document or supplying reference information for a professional's own decision from software applying automated reasoning or interpreting data for clinical decisions. Its [Appendix 2: clinical calculators](https://assets.publishing.service.gov.uk/media/64a7d23c7a4c230013bba33e/Appendix_2_-_clinical_calculators.pdf) says that simple scores consisting of addition of integer points are unlikely to be devices where the calculation/result can be easily verified. It also cautions that:

- More complex scoring tools may be devices; availability of a calculator alone does not settle the question.
- Linked lookup data that is not displayed can prevent verification.
- EPR-fed calculators are likely to be devices if the simple calculation or the data used cannot be easily verified.
- The intended user's numeracy and ability to verify the calculation need evidence, including user studies. Formulae and source research should be provided.

PEWS assessment therefore needs more than demonstrating that its final addition can be done by hand. Consider whether a clinician can check the actual inputs, units, timestamps, age-band selection, threshold lookups, omitted observations and any derived clinical decisions in the intended workflow. Displaying a total or its individual contributions does not by itself establish easy verification.

“A clinician could do this on paper” is a useful prompt for examining the function, not a general statutory test or exemption. Published paper PEWS material already includes scoring and, for the inpatient charts, escalation instructions. Automating patient-specific interpretation, routing or timed response adds behaviour that must be assessed; it does not establish that the paper version lacked escalation guidance. The existence of national guidance, a clinician remaining responsible, or an open-source licence does not independently resolve device status.

These notes concern qualification under the current Great Britain guidance. If a function qualifies as a device, risk classification and the applicable GB, Northern Ireland or EU route are separate questions. Do not apply EU MDR software classification rules as though they automatically govern every GB deployment. Recheck the applicable rules before supply or clinical use.

## Current implementation is not display-only

Both `<npews-chart>` and the provisional `<ed-pews-chart>` accept raw observations and calculate results. The implementation includes:

- Age-band selection, parameter scoring and total calculation.
- Supported non-score escalation triggers, highest-level selection and reason provenance.
- Patient-specific warning and escalation presentation, including associated guidance where implemented. ED policy includes provisional interpretations awaiting national confirmation.

See [`escalation.md`](escalation.md), [`ed-pews.md`](ed-pews.md), `chart/npews-scorer.js` and `chart/ed-pews-scorer.js`. The host owns notification, acknowledgement, deadline management, records and clinical action. An escalation shown by the chart is not an escalation sent or actioned by a clinical team.

The current public elements are not separately usable display-only products. Hiding a banner, calling the package a “chart”, or describing operational escalation as a host responsibility does not remove their calculation and interpretation functions from assessment. Documentation must not describe the present component as “not a medical device” on that basis or transfer responsibility for its implemented clinical logic entirely to the supplier.

## Implications for integration and procurement

For each proposed deployment, identify:

1. The precise supplied functions and intended clinical purpose, including patient population, users, environment and claims.
2. Which organisation is the accountable manufacturer for each relevant product/module and the final integration, and who maintains its clinical policy and change control.
3. Whether a non-device rationale is supported by the actual functionality and verification evidence, or whether device qualification, classification, conformity assessment and registration obligations apply.
4. The interfaces and failure behaviour between chart display, calculation/interpretation and operational workflows, including stale/missing data and a displayed escalation that nobody receives.

Adding a medical-device function to an EPR does not necessarily make every record-storage or administrative function a device. Equally, embedding it in a previously non-device EPR does not exempt the new function. Product/module boundaries and manufacturer responsibilities must be real, documented and supported by the integration and intended-purpose assessment, rather than chosen only to avoid regulation.

Procurement should distinguish obtaining a faithful chart display from commissioning clinical decision support and a reliable escalation workflow. Their evidence, maintenance and regulatory requirements can differ. The clinical-safety work under DCB0129/DCB0160 remains applicable where required, independently of a device/non-device conclusion.

## Possible future display-only product

Roadmap R71 will evaluate an independently usable display-only entry point and document its intended purpose, data contract and safety obligations before deciding whether to implement it. That assessment must establish what the renderer may display, how externally supplied scores or annotations are identified, and which computations or interpretations it must not perform. It must not silently run the current scoring/escalation pipeline and merely hide its output.

No new display-only mode, API, package or regulatory status is created by this note. Removing existing scoring or escalation behaviour requires a separate implementation decision and integration/safety review. Until then, the [existing product boundary](product-boundary.md) continues to apply.

## Assessment record and follow-up

| Field | Current record |
| --- | --- |
| Intended purpose under consideration | For the current component: calculate PEWS and supported escalation results from supplied paediatric observations and present them in a governed clinical system. Intended users are clinical-system integrators and clinicians within that deployment. A future display-only product would need a separate intended-purpose statement. |
| Decision-maker and responsible role | Not yet appointed for a formal regulatory determination. This is an agent-prepared documentation note requested by the maintainer, not a signed manufacturer/CSO decision. |
| Record date | 4 December 2026. No formal qualification/classification decision has been made. |
| Next review | Date and named reviewer to be agreed by the maintainer; review is required before clinical supply/deployment and before adopting a display-only intended-purpose claim. |
| Evidence considered | Maintainer-reported PCHT2026 discussions (not written regulator advice); current component code/contracts; public PEWS references; MHRA software guidance, clinical-calculator appendix, intended-purpose and borderline guidance, accessed 4 December 2026. |
| Working conclusion | Further advice required. The display/scoring/interpretation/workflow distinction is useful, but neither a non-device conclusion for the current component nor a device class is established. |
| Actions and owner | Maintainers to nominate the accountable regulatory decision-maker, arrange specialist/MHRA borderline advice if needed, record the intended-purpose and manufacturer assessment under R52/HS-2, and evaluate display-only separation under R71. Supplier/deployer responsibilities remain as set out above. |
| Reassessment triggers | Changes to intended purpose, clinical claims, users/population, data provenance, calculations, decision support, alerting, degree of automation, product/module boundaries, integration, market or applicable rules. |

### Sources

All accessed 4 December 2026:

- [MHRA: Medical devices: software applications](https://www.gov.uk/government/publications/medical-devices-software-applications-apps), including the software guidance's “Medical purpose” and “Non medical functions” sections and Appendix 2 linked above.
- [MHRA: Crafting an intended purpose in the context of SaMD](https://www.gov.uk/government/publications/crafting-an-intended-purpose-in-the-context-of-software-as-a-medical-device-samd/crafting-an-intended-purpose-in-the-context-of-software-as-a-medical-device-samd).
- [MHRA: Borderline products: classifying medical devices and risk](https://www.gov.uk/guidance/borderline-products-how-to-tell-if-your-product-is-a-medical-device).
- [MHRA: Regulating medical devices in the UK](https://www.gov.uk/guidance/regulating-medical-devices-in-the-uk).
- [NHS England: National PEWS observation and escalation charts](https://www.england.nhs.uk/publication/national-pews-observation-and-escalation-charts/); local provenance is recorded in [`../reference-sources/README.md`](../reference-sources/README.md).
