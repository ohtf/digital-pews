# Integration progress

Engineering review, updated 22 December 2026. Starting point: `759c578`. These changes concern the source checkout. Use synthetic data only. [Clinical safety status](../SAFETY.md) and [open findings](bug-log.md) apply to both routes.

## Where to start

The same invented admission rendered through both entry points in local Chromium. The next adoption test is an independent team reproducing it without help. No supplier has been verified. Read the [embedding contract](../docs/integration.md), [launch walkthrough](../docs/smart-launch.md) and [compatibility record](smart-compatibility.md).

| Review order | What changed | Where to look |
|---|---|---|
| 1. Housekeeping (`12d3509`) | Corrected examples, retired experimental pages and removed patient globals. | [Quick start](../README.md), [documentation findings](bug-log.md) |
| 2. Drop-in charts (`1ca758e`) | Per-element state and lifecycle, source declarations and migration notes. | D28 in [decisions](decisions.md), `git show -w 1ca758e` to hide indentation changes |
| 3. SMART and FHIR (D29) | One verified inpatient admission, scoped searches, stricter mapping and repeatable comparison. | [FHIR contract](fhir.md), [browser comparison](../test/browser/smart.py), [safety file](../SAFETY.md) |

## Reproduce the comparison

1. In a checkout with Node, Docker Compose and the [browser tools](../s/README.md#browser-playback-checks), run `npm ci`, `npm test`, `npm run generate:scoring:check` and `npm run generate:smart-seed -- --check`.
2. Run `s/test-playback` to build the site and exercise both demos. Run `python3 -B test/browser/integration.py` against the built site.
3. Run `s/up smart` with the default seed. After `Seed complete.`, run `python3 -B test/browser/smart.py` in another terminal. This uses the local launcher and HAPI plus the existing SMART client from jsDelivr. Stop the stack with Ctrl+C.

Expected result: Sam Rivera, nine rounds, age band `1-4y` changing to `5-12y` at 00:00 GMT on 11 January 2025. The first four scores are 1 (low), the next five are 0 (no escalation). The [fixture test](../test/fhir/seed.test.js) checks those expectations independently of the transport. The browser test compares the actual Canvas output at equal widths and fonts, plus the name, age-band label and latest score and status. The local simulation passed. Ward, bed and consultant are outside the FHIR mapping, so do not compare whole-page screenshots.

## Housekeeping

The [data model](data-model.md) is the input contract. Earlier examples used `spo2`, `nhs_number` and `age_band`; these are not aliases. Use `oxygenSaturation`, `nhsNumber` and a date of birth. The [root example](../README.md#embed-the-web-component) and the [standalone example](../chart/example.html) are the starting points. Keep a copy of the whole chart directory together.

The single-chart demo imports synthetic data directly. The three unlisted `_probe_*.html` theme experiments have been retired; use the NHS, Slate and Midnight controls in the [inpatient demo](https://ohtf.github.io/digital-pews/demo.html). Published scenario paths and the historical [framework decision](react.md) remain available. The [traceability matrix](requirements-traceability.md) separates responsibility from the evidence available. D-01 to D-06 in the [bug log](bug-log.md) concern documentation only.

## Consumer types

The source checkout includes handwritten declarations next to both entry modules. To check them with an existing TypeScript compiler, run `tsc --strict --noEmit --module nodenext --target es2022 test/consumer/embed.ts`. This checks positive examples and expected compiler errors for old field names, incomplete assignments, supplied totals and missing ED phase. Generation and testing against a packed distribution are still open under R28.

## Chart isolation

**Why:** clearing either chart removed the plotted data but left a synthetic patient's name in the browser tab. Global selectors, layout flags and a fixed footer also interfered with host pages. D28 gives each element its own shadow root, rendering state, controls and cleanup. The host now owns its title throughout.

**Migration from v0.2.0:** use the element entry points, not `window.NPEWSChart`, the internal `init`/`render` functions or CSS selectors targeting chart internals. Remove chart stylesheet links from the page head. Replace body layout flags with `.options.initialLayout`. The same width thresholds now apply to the space available to the element. Use `.data = null` to clear before staging inputs for another patient. [Integration guide](../docs/integration.md).

**Verification:** run `s/test-playback` and `python3 -B test/browser/integration.py` with the [browser tools](../s/README.md#browser-playback-checks). The second command uses the freshly built site. It exercises the actual README snippet, host styles and duplicate IDs, mixed profiles, patient replacement, keyboard controls, reconnection, narrow containers, themes and stylesheet failure. At the isolation change, 393 Canvas outputs across 11 renderable scenarios at 1440, 768 and 390 CSS px matched exactly. That comparison predates the display changes below.

## Reading the chart

The simulated EHR shows DOB. The chart dates the age at the most recent supplied reading. For Zara, check DOB 18 June 2025 and age 9 months on 19 March 2026. The [SMART browser test](../test/browser/smart.py) checks both headers, all 20 rounds being present and selected readings through the local launcher. The [embed tests](../test/browser/integration.py) also check the date west of UTC.

The [display notes](implementation-notes.md#reviewing-observations) explain the severity scale, oxygen markers and navigation. A local Chromium sweep exercised 792 views: 11 renderable scenarios, three themes, eight windows and three width/scale pairs (1440/1, 768/1.25 and 390/2). It checked Canvas sizes, page overflow, reading counts, first and last distress readouts and unchanged status. The separate invalid ED case showed an alert. The sweep was a one-off engineering check. The retained [browser tests](visual-regression-testing-plan.md#interaction-tests) cover selected pixels and interactions. Clinical visual approval and formal accessibility assessment remain open.

## SMART migration

The old patient-only query could join multiple admissions. A code from another system could be treated as a PEWS measurement, an unrelated result could create a blank round and duplicate values could overwrite each other. The [admission tests](../test/fhir/admission.test.js) and [SMART tests](../test/fhir/smart.test.js) cover these failures. The six reverse-mapping tests now run. The application clears the chart on failure and reports a short message without echoing the server response.

Supply a single linked inpatient Encounter, including its start time, and a complete set of supported measurements or explicit skips for each instant. Check the [accepted inputs](fhir.md) before upgrading. The application rejects ambiguity rather than choosing the newest admission or filling gaps with zeros.

Regenerate with `npm run generate:smart-seed`. The seed covers five of six inpatient scenarios. `non-score-escalation` is excluded until national trigger representation and provenance are resolved (R38). Three synthetic admission starts now match the first recorded observation. The original single-patient seed remains selectable. Use the [sandbox notes](../smart/fhir-sandbox/README.md) when reusing a database.

**Infant fixture, 22 December 2026.** Zara's nasal prong readings of 20% and 15% were below room air. The replacement synthetic observations use 1 L/min, falling to 0.5 L/min at 07:00, then room air at 08:00. These are invented flows, not conversions from FiO₂. The face mask readings remain 40% and 24%. Only the 07:00 total changes (1 to 2, still Low). The [seed tests](../test/fhir/seed.test.js) check all 20 totals and escalation levels through both input routes. The scoring rules are unchanged. Clinical review of the scenarios remains open under R5.

### SMART v2 and Pages

The [Oracle registration guide](oracle-cerner-registration.md) lists the launch and redirect URLs and current permissions. The viewer requests a read-only snapshot using SMART v2 scopes. The Pages build copies an explicit list of application files into `/digital-pews/smart/` and shares the existing chart modules. After `s/build-site`, run `python3 -B test/browser/smart-pages.py` to check the registered client ID and callback with locally intercepted discovery and OAuth, including S256 and refusal to downgrade.

Oracle issued a provider R4 client ID for Paediatric Early Warning Score. Two reported code Console launches reached the admission check and stopped before Observation search. The [compatibility record](smart-compatibility.md#oracle-sandbox-checks) covers the separate open sandbox tests and Oracle's search limitations. Use the [local launcher](../docs/smart-launch.md) to test all five synthetic admissions.

## Remaining decisions

R37-R39 still need trigger provenance, terminology, strict validation and representative supplier evidence. R42 needs a launch with an active synthetic Oracle inpatient and complete observation rounds. R28 still needs generated types checked against a packaged release. Visual baseline approval including B-09, browser and accessibility coverage, clinical findings B-01 to B-08, medical-device assessment and ED approval are separate gates. See the [roadmap](roadmap.md).
