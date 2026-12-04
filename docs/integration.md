# Integrate the chart

Digital PEWS is a framework-neutral `<npews-chart>` Web Component. The runtime uses native HTML, CSS and JavaScript modules, without a build step or runtime framework dependency.

## Start with the component contract

Read the [product boundary](../spec/product-boundary.md), [patient and observation data model](../spec/data-model.md) and [clinical safety file](../SAFETY.md) before integrating. The embedding application owns observation entry, patient identification, validation, records and operational escalation.

```html
<script type="module" src="./chart/npews-chart.js"></script>
<npews-chart id="pews"></npews-chart>
```

Assign `{ patient, observations }` to the element's `.data` property. Supply raw observations rather than calculated scores. Use `.options` for presentation settings, not clinical-profile selection. See the [project overview](../README.md) for an example and supported options, and the [minimal host example](../chart/example.html) in the repository.

**Current limitation:** only one chart per document is supported. The demonstration pages use an iframe to isolate the component's styles, IDs and lifecycle from the documentation shell.

## Emergency department chart (provisional preview)

A separate `<ed-pews-chart>` element renders the provisional Emergency Department profile. It is a development preview: the ED rules await NHS England confirmation and have not been clinically reviewed. Choose the element deliberately; it is never selected by an option, a location or missing data.

```html
<script type="module" src="./chart/ed-pews-chart.js"></script>
<ed-pews-chart id="ed-pews"></ed-pews-chart>
```

Every ED observation needs `phase: 'initial'` (triage, assessment and initial observations) or `phase: 'ongoing'`, in chronological order. Record a reason for not measuring blood pressure as `bloodPressureDerogation: { attempted, concern }`, and a GCS as `gcs: { eye, verbal, motor }`. Room air must be recorded as `oxygenDevice: 'air'`; an absent device counts as a missing observation. See the [ED data contract](../spec/data-model.md#ed-pews-observations) and the [provisional choices](../spec/ed-pews-scoring-tables.generated.md#provisional-choices-awaiting-national-confirmation). Do not place `<ed-pews-chart>` and `<npews-chart>` in the same document.

Assigning new ED `.data` immediately removes the previous chart while the replacement renders. Assign `.data = null` to clear it without an error. A malformed input envelope (missing or invalid patient/observation collection) replaces the chart with an error and emits `ed-pews-chart-error`; it must never leave the previous patient's score visible. Pending renders are invalidated on replacement or disconnection.

## Interoperability and assurance

- [FHIR adapter and conformance](../spec/fhir.md)
- [Requirements allocation and evidence](../spec/requirements-traceability.md)
- [ED-PEWS development scope](../spec/ed-pews.md) - provisional `<ed-pews-chart>` preview; not clinically reviewed
- [Roadmap](../spec/roadmap.md)
