# SMART compatibility record

Engineering evidence updated 18 December 2026. Use synthetic data only. A local launch demonstrates a particular integration path. It does not establish national conformance or supplier support.

| Environment | Evidence | Limit |
|---|---|---|
| SMART v2 HTTPS fixture | [Pages browser checks](../test/browser/smart-pages.py) exercise the built registration and real SDK at the registered Pages paths. They check the public client ID, redirect, v2 permissions and S256 challenge against the verifier. Missing S256, another project path and unknown issuers stop the launch. | Discovery and OAuth requests are intercepted locally. The synthetic token endpoint deliberately refuses the exchange. |
| Local SMART launcher, HAPI R4, Chromium, Europe/London | Passed [browser comparison](../test/browser/smart.py) using the default generated transaction, OAuth redirect and encounter picker. All nine birthday-crossing rounds and Canvas output matched the direct embed. A second case retrieved 243 resources across two pages, giving 26 rounds. | Local synthetic data and project codes. The simulator calculates its own header age as of today; the chart uses observation dates. |
| Simulated client responses | [Search tests](../test/fhir/smart.test.js) exercise missing and mismatched launch IDs, multiple admissions, pagination, empty results, filter retries, access failures and incomplete results. | These tests exercise application behaviour, not a supplier's search implementation. |
| Oracle Health R4 | Provider application registered. The documented [secure sandbox](oracle-cerner-registration.md) returned HTTP 200 for `/.well-known/smart-configuration` and advertised EHR launch, public clients, patient and encounter context, v2 permissions and S256. | Public metadata only. The actual launch issuer, client authorisation, granted permissions and PEWS observations still need verification. |
| Independent NHS host | [Reproduction steps](integration-progress.md#reproduce-the-comparison) available. | Awaiting independent execution and feedback. |

The local run used a separate Compose project and disposable HAPI database. Docker's automatic address pools on the test machine were exhausted, so the test used a temporary network-only override with an unused subnet. No application settings or expected results were changed. The launcher form uses `launch_url`; `launch_uri` left the launch button disabled in the installed image. HAPI returned an absolute pagination link to the backing server. The app sends the cursor query back through the authorised launcher proxy on the default local ports. Other cross-origin links stop the load.

Test environment: Chromium `159.0.8154.58`, Docker Compose `5.8.1`, `fhirclient@2.5.0`, `smartonfhir/smart-launcher@sha256:6205aa295f1849598182bb97f7ddb982e23e78a212cfb1e33acd9b07e64fb538` and `smartonfhir/hapi-5@sha256:42d138f85967cbcde9ed4f74d8cd57adf9f0b057e9c45ba6a8e1713d3f9e1cea`. Upstream tags can move.

The local launch, pagination and error checks also passed with SMART v2 scope syntax. The legacy simulator omits S256 discovery. Only the exact loopback app and simulator pair uses the SDK's `unsafeV1` mode to send the challenge anyway. This is not evidence of server-side PKCE enforcement. The hosted app requires advertised S256.

## Record a supplier run

1. Record the environment name, date, reviewer, source revision, browser, time zone, SMART and FHIR versions, and permitted test scope. Store credentials outside the repository.
2. Verify the explicit read scopes, authorised launch and redirect origins, iframe policy, patient and encounter context. Check the no-encounter case against zero, one and two active admissions.
3. Record supported coding systems, UCUM codes, reference format, date precision, missing-data conventions, actual search parameters and pagination behaviour. Capture deviations from the [adapter contract](fhir.md), including unsupported non-score inputs.
4. Compare the same invented admission and expected outcomes [on both routes](integration-progress.md#reproduce-the-comparison). Confirm wrong-patient, incomplete, empty, access-denied and expired-session behaviour. Record pass, fail or untested per check and the owner of any follow-up. Never attach tokens, raw server logs, launch URLs with parameters or patient-derived material.
