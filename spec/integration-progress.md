# Integration progress

Engineering review, 16 December 2026. Starting point: `759c578`. These changes concern the source checkout. Use synthetic data only. [Clinical safety status](../SAFETY.md) and [open findings](bug-log.md) apply to both routes.

## Where to start

The goal is one inpatient chart that an NHS team can embed or launch through SMART on FHIR. The [integration guide](../docs/integration.md) explains the direct route. The [SMART sandbox](../smart/README.md) supplies the other. Compare the same invented admission through both before approaching an EPR supplier.

## Housekeeping

The [data model](data-model.md) is the input contract. Earlier examples used `spo2`, `nhs_number` and `age_band`; these are not aliases. Use `oxygenSaturation`, `nhsNumber` and a date of birth. The [root example](../README.md#embed-the-web-component) and the [standalone example](../chart/example.html) are the starting points. Keep a copy of the whole chart directory together.

The single-chart demo imports synthetic data directly. The three unlisted `_probe_*.html` theme experiments have been retired; use the NHS, Slate and Midnight controls in the [inpatient demo](https://ohtf.github.io/digital-pews/demo.html). Published scenario paths and the historical [framework decision](react.md) remain available. The [traceability matrix](requirements-traceability.md) separates responsibility from the evidence available. D-01 to D-06 in the [bug log](bug-log.md) concern documentation only.

## Consumer types

The source checkout includes handwritten declarations next to both entry modules. To check them with an existing TypeScript compiler, run `tsc --strict --noEmit --module nodenext --target es2022 test/consumer/embed.ts`. This checks positive examples and expected compiler errors for old field names, incomplete assignments, supplied totals and missing ED phase. Generation and testing against a packed distribution are still open under R28.

## Chart isolation

**Why:** clearing either chart removed the plotted data but left a synthetic patient's name in the browser tab. Global selectors, layout flags and a fixed footer also interfered with host pages. D28 gives each element its own shadow root, rendering state, controls and cleanup. The host now owns its title throughout.

**Migration from v0.2.0:** use the element entry points, not `window.NPEWSChart`, the internal `init`/`render` functions or CSS selectors targeting chart internals. Remove chart stylesheet links from the page head. Replace body layout flags with `.options.initialLayout`. The same width thresholds now apply to the space available to the element. Use `.data = null` to clear before staging inputs for another patient. [Integration guide](../docs/integration.md).

**Verification:** run `s/test-playback` and `python3 -B test/browser/integration.py` with the [browser tools](../s/README.md#browser-playback-checks). The second command uses the freshly built site. It exercises the actual README snippet, host styles and duplicate IDs, mixed profiles, patient replacement, keyboard controls, reconnection, narrow containers, themes and stylesheet failure. A local before/after comparison of 393 Canvas outputs across 11 renderable scenarios at 1440, 768 and 390 CSS px matched exactly. This covers default views in one Chromium environment. It does not establish clinical correctness, accessibility, full-page pixel parity, other engines or supplier compatibility.
