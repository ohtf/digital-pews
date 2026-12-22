# Integrate the chart

Digital PEWS is a framework-neutral `<npews-chart>` Web Component. The runtime uses native HTML, CSS and JavaScript modules, without a build step or runtime framework dependency.

## Start with the component contract

Read the [product boundary](../spec/product-boundary.md), [patient and observation data model](../spec/data-model.md) and [clinical safety file](../SAFETY.md) before integrating. The embedding application owns observation entry, patient identification, validation, records and operational escalation.

```html
<script type="module" src="./chart/npews-chart.js"></script>
<npews-chart id="pews"></npews-chart>
```

Assign `{ patient, observations }` to the element's `.data` property. Supply raw observations rather than calculated scores. Use `.options` for [presentation settings](../spec/data-model.md#3-presentation-options). See the [worked example](../README.md#embed-the-web-component) and the [minimal host](../chart/example.html) in the repository.

**Switch patients with a single `.data` assignment.** Replacing `.data` removes the previous chart immediately; `.data = null` clears without an error. If `.data` is missing a patient object or an observations array, or the renderer cannot draw it, an alert replaces the chart and the element emits a bubbling `npews-chart-error` event with `detail.message`. The `.patient` and `.observations` convenience setters merge with existing data. If you load a different patient in stages, clear with `.data = null` first so observations from the previous patient do not carry over. A staged input stays blank until both fields are set.

## Embed more than one chart

The `.d.ts` files beside the two entry modules type `document.createElement('npews-chart')` and `document.createElement('ed-pews-chart')`. Import the corresponding `.js` module at runtime. See the [TypeScript example](../test/consumer/embed.ts). Types describe the supported input shapes; the host must still validate values and patient context.

In this source checkout each chart owns an open shadow root. Import the element module once and give each element its own `.data` and `.options`. Allow the chart to fill a block with a defined available width. The automatic layout follows that width, even inside a changing split pane. Use `chart.options = { initialLayout: 'portrait', initialTimeWindow: 4 }` to lock one layout and start at four hours. Choosing another window changes only that chart. Data replacement and reconnection retain the chosen window.

The host owns the page title, layout and external patient identification. If you hide demographics, keep the matching patient identity visible beside each chart. Do not link `chart/styles.css` in the page head, query internal IDs or use the old `window.NPEWSChart` shortcut. For earlier tagged versions, continue to isolate charts in separate documents. See the [migration notes](../spec/integration-progress.md#chart-isolation).

The chart uses local sans-serif fonts. Set `--font` on the element or `:root` before assigning data for both Canvas text and labels. The component does not fetch webfonts. A host with an overlapping bottom bar can set `--pews-footer-inset` on the chart to reserve clearance for the sticky status line.

## Review a reading

The header gives the patient's age on the date of the last supplied observation. Each reading uses the age band that applied when it was taken. The banner and footer continue to show the latest supplied status while you review earlier readings.

- Choose a time window. If the readings need more space, scroll horizontally or use **Earlier** and **Later**. The dates between the buttons describe the part in view.
- Hover over or tap a reading to see its time, exact value and units or the supplied skip reason. With a keyboard, Tab to a parameter and use the arrow keys to move one reading at a time. Home and End go to the first and last readings in the window. Tab continues at the same time in the next parameter. Escape closes the readout.
- Read respiratory distress against the four labelled rows. A dot on **None** means no distress was recorded. A dashed column with a dash marks a skip. A question mark indicates an unknown category.
- Read oxygen percentage from the left axis (dot) and flow in L/min from the right (cross). The device box colour follows the calculated oxygen score, including any device override. **Air** means room air. A change of unit, room air or a skip breaks the oxygen line.

See the [display decisions and limitations](../spec/implementation-notes.md#reviewing-observations) before assessing the chart in a host application.

## Chart display and escalation responsibilities

The component plots observations, calculates PEWS and derives supported escalation levels and prompts. Your host system must implement the operational response: contacting the right team, acknowledging alerts, tracking review and outcome deadlines, handling non-response and handover, and recording clinical action. Showing an escalation on the chart does not send an alert or confirm that a review has happened.

Faithful chart display, simple score calculation, patient-specific escalation interpretation and operational workflow have different regulatory questions. A display-only function may not qualify as a medical device, and easily verified simple scores may be unlikely to qualify under current MHRA guidance. The current elements also perform clinical interpretation; they are not independently usable display-only products. Do not assume that embedding them in an EPR or hiding their escalation presentation removes the need for a medical-device assessment.

See the [medical-device boundary](../spec/medical-device-boundary.md) for the guidance, current functionality and proposed evaluation of display-only separation. Record the intended purpose, product/module boundaries, accountable manufacturer and applicable obligations for your integration. Clinical-safety assurance remains necessary where applicable regardless of the device conclusion.

## Emergency department chart (provisional preview)

A separate `<ed-pews-chart>` element renders the provisional Emergency Department profile. It is a development preview: the ED rules await NHS England confirmation and have not been clinically reviewed. Choose the element deliberately; it is never selected by an option, a location or missing data.

```html
<script type="module" src="./chart/ed-pews-chart.js"></script>
<ed-pews-chart id="ed-pews"></ed-pews-chart>
```

Every ED observation needs `phase: 'initial'` (triage, assessment and initial observations) or `phase: 'ongoing'`, in chronological order. Record a reason for not measuring blood pressure as `bloodPressureDerogation: { attempted, concern }`, and a GCS as `gcs: { eye, verbal, motor }`. Room air must be recorded as `oxygenDevice: 'air'`; an absent device counts as a missing observation. See the [ED data contract](../spec/data-model.md#ed-pews-observations) and the [provisional choices](../spec/ed-pews-scoring-tables.generated.md#provisional-choices-awaiting-national-confirmation).

Assigning new ED `.data` immediately removes the previous chart while the replacement renders. Assign `.data = null` to clear it without an error. A malformed input envelope (missing or invalid patient/observation collection) replaces the chart with an error and emits `ed-pews-chart-error`; it must never leave the previous patient's score visible. Pending renders are invalidated on replacement or disconnection.

## Interoperability and assurance

- [Launch the same chart in the SMART sandbox](../smart/README.md)
- [FHIR adapter and conformance](../spec/fhir.md)
- [Requirements allocation and evidence](../spec/requirements-traceability.md)
- [ED-PEWS development scope](../spec/ed-pews.md) - provisional `<ed-pews-chart>` preview; not clinically reviewed
- [Roadmap](../spec/roadmap.md)
