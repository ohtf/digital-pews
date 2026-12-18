# SMART on FHIR inpatient viewer

This read-only prototype loads one synthetic admission and supplies raw observations to the [inpatient Web Component](../docs/integration.md). The chart calculates the scores. It does not write to the EPR, capture observations or send alerts. Use invented cases only.

## Run the local comparison

1. Install Docker Compose and run `s/up smart` from the checkout. The default transaction is included. Wait for `Seed complete.`
2. Follow the [launch walkthrough](../docs/smart-launch.md) using the launcher tab or the [control panel](http://localhost:4000/). The default case is Sam Rivera (`patient-birthday-crossing`). Select the in-progress encounter. The chart should show nine rounds ending with PEWS 0.
3. For an automated comparison, build the public site with `s/build-site` and run `python3 -B test/browser/smart.py` in a second terminal. See [browser setup](../s/README.md#browser-playback-checks) and [expected results](../spec/integration-progress.md#reproduce-the-comparison). Stop with Ctrl+C or `s/down smart`.

The [sandbox notes](fhir-sandbox/README.md) list ports, patient IDs and the original single-patient alternative. `docker compose up smart` alone serves the application on port 9000 without a launcher or FHIR server. Opening `launch.html` directly does not supply EPR launch context.

## Read and display path

1. [launch.html](launch.html) starts a SMART EHR launch. [index.html](index.html) receives the redirect. Both use the existing `fhirclient@2.5.0` browser library from jsDelivr with a pinned integrity hash. Internet access to the CDN is required. The reusable chart itself has no SDK dependency.
2. [smart.js](smart.js) obtains the authorised client. [admission.js](admission.js) checks the launch patient against the returned Patient. It reads the launch Encounter, or searches for exactly one `in-progress` inpatient Encounter if none was launched. An ambiguous or invalid launch stops here.
3. Observation search always includes the patient and encounter. The first request adds the [adapter's](../chart/fhir-adapter.js) system-qualified `CHART_CODES` and requests 200 resources per page. If that search is empty, or its first request returns HTTP 400 or 422, the viewer retries once without `code`. It keeps both identity constraints. An authorisation error or later page failure never triggers a broader retry.
4. Both searches follow next links within the same FHIR service. On the default local ports only, HAPI cursor queries from `localhost:4004` are sent back through the authorised `localhost:4013` proxy. Cycles, more than 100 pages or 10,000 results, inconsistent totals, unexpected resources or failed pages stop the load. A server reporting estimated totals may therefore need integration work. No partial results reach the element.
5. The [FHIR adapter](../spec/fhir.md) checks and groups final measurements. The viewer ignores stored totals, rejects incomplete oxygen data and leaves the chart blank when there is no supported data or an error. Application status messages omit supplier diagnostics and identifiers. SDK and server logging still need host review.

## Registration and limitations

The [registration settings](registration.js) use SMART v2 scopes `launch patient/Patient.r patient/Encounter.rs patient/Observation.rs`. The redirect is `index.html` beside `launch.html`. The Pages deployment requires S256 PKCE and an exact registered HTTPS issuer. Configure the Oracle sandbox's public client ID and issuer after [registration](../spec/oracle-cerner-registration.md). Never include a secret. The loopback simulator alone uses `example-npews-smart-app` and sends an S256 challenge even though the simulator does not advertise it.

The integration currently expects relative references, exact round times and interim PEWS codes. National terminology, non-score input mapping, UK Core assurance and version pass-back remain open. A write to `Provenance` would need a new grant; a custom header previously broke the local CORS preflight. See [R61](../spec/fhir.md#appendix-future-work-unresolved-mappings), [Oracle registration notes](../spec/oracle-cerner-registration.md) and the [compatibility record](../spec/smart-compatibility.md).
