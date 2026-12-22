# SMART compatibility record

Engineering evidence updated 22 December 2026. Use synthetic data only. A local launch demonstrates a particular integration path. It does not establish national conformance or supplier support.

| Environment | Evidence | Limit |
|---|---|---|
| SMART v2 HTTPS fixture | [Pages browser checks](../test/browser/smart-pages.py) exercise the built registration and real SDK at the registered Pages paths. They check the public client ID, redirect, v2 permissions and S256 challenge against the verifier. Missing S256, another project path and unknown issuers stop the launch. | Discovery and OAuth requests are intercepted locally. The synthetic token endpoint deliberately refuses the exchange. |
| Local SMART launcher, HAPI R4, Chromium, Europe/London | Passed [browser comparison](../test/browser/smart.py) using the default generated transaction, OAuth redirect and encounter picker. All nine birthday-crossing rounds and Canvas output matched the direct embed. A second case retrieved 243 resources across two pages, giving 26 rounds. The infant launch confirmed that the simulator shows DOB and the chart shows age at the last observation with its date. | Local synthetic data and project codes. The [launcher header change](../smart/fhir-sandbox/README.md) applies only to the local simulator. |
| Simulated client responses | [Search tests](../test/fhir/smart.test.js) exercise missing and mismatched launch IDs, multiple admissions, pagination, empty results, filter retries, access failures and incomplete results. | These tests exercise application behaviour, not a supplier's search implementation. |
| Oracle Health R4 | The [secure sandbox](oracle-cerner-registration.md) advertised EHR launch, public clients, patient and encounter context, v2 permissions and S256. Two reported code Console launches reached the admission check. | Neither launch reached Observation search. See the [separate open sandbox checks](#oracle-sandbox-checks). |
| Independent NHS host | [Reproduction steps](integration-progress.md#reproduce-the-comparison) available. | Awaiting independent execution and feedback. |

The local run used a separate Compose project and disposable HAPI database. Docker's automatic address pools on the test machine were exhausted, so the test used a temporary network-only override with an unused subnet. No application settings or expected results were changed. The launcher form uses `launch_url`; `launch_uri` left the launch button disabled in the installed image. HAPI returned an absolute pagination link to the backing server. The app sends the cursor query back through the authorised launcher proxy on the default local ports. Other cross-origin links stop the load.

Test environment: Chromium `159.0.8154.58`, Docker Compose `5.8.1`, `fhirclient@2.5.0`, `smartonfhir/smart-launcher@sha256:6205aa295f1849598182bb97f7ddb982e23e78a212cfb1e33acd9b07e64fb538` and `smartonfhir/hapi-5@sha256:42d138f85967cbcde9ed4f74d8cd57adf9f0b057e9c45ba6a8e1713d3f9e1cea`. Upstream tags can move.

The local launch, pagination and error checks also passed with SMART v2 scope syntax. The legacy simulator omits S256 discovery. Only the exact loopback app and simulator pair uses the SDK's `unsafeV1` mode to send the challenge anyway. This is not evidence of server-side PKCE enforcement. The hosted app requires advertised S256.

On 22 December, all five [local synthetic admissions](../smart/fhir-sandbox/README.md#default-seed) rendered in Chromium `159.0.8154.112` with the same launcher and HAPI images. The chart showed the expected patient and round count for each case, 79 rounds in total. Only the birthday case had a Canvas comparison.

## Oracle sandbox checks

**Authenticated launch, 22 December 2026.** After [deployment of `836f330`](https://github.com/ohtf/digital-pews/actions/runs/51063308139), the maintainer reported the same message for two synthetic patients in code Console: “Open an active inpatient admission.” In this version, [the callback](../smart/smart.js) requires an access token and [the viewer](../smart/admission.js) checks the returned Patient ID before reaching that message. The encounter response failed the resource type or `in-progress` status check. The viewer stopped before checking inpatient class or requesting observations. The exact response, grants, browser and time zone were not recorded.

**Separate read-only check.** The [open R4 sandbox](https://docs.oracle.com/en/industries/health/millennium-platform-apis/mfrap/srv_root_url.html) contained finished inpatient encounters for both examples. The checks below sampled one finished inpatient encounter per example, without reusing any launch data. They cannot identify which encounter code Console supplied or rule out other admissions.

- The viewer's `patient`, `encounter`, `code` and `_count=200` search returned 200 observations on each first page. All referenced other encounters. Both responses had a next page. Oracle's [FAQ](https://docs.oracle.com/en/industries/health/millennium-platform-apis/fhir-faqs-common-issues/) and [R4 search parameters](https://docs.oracle.com/en/industries/health/millennium-platform-apis/mfrap/op-observation-get.html) explain that Observation search lacks an `encounter` filter.
- A second search using the patient, the same codes and the admission start and end as `date` bounds returned no complete PEWS round for either example. A date range alone cannot establish which visit a measurement belongs to.
- The secure sandbox's `metadata` also omits `class` from [Encounter search](https://docs.oracle.com/en/industries/health/millennium-platform-apis/mfrap/op-encounter-get.html). The viewer sends `class=IMP` when the launch omits an encounter. That path remains unverified on Oracle.

For R42, obtain an Oracle test launch with an `in-progress` inpatient encounter and complete mapped rounds. Verify the actual grants, patient and encounter references across pages, units and codes. Any supplier-specific search must preserve [D29](decisions.md) and the [admission checks](fhir.md). Never substitute local observations into a supplier launch.

## Record a supplier run

1. Record the environment name, date, reviewer, source revision, browser, time zone, SMART and FHIR versions, and permitted test scope. Store credentials outside the repository.
2. Verify the explicit read scopes, authorised launch and redirect origins, iframe policy, patient and encounter context. Check the no-encounter case against zero, one and two active admissions.
3. Record supported coding systems, UCUM codes, reference format, date precision, missing-data conventions, actual search parameters and pagination behaviour. Capture deviations from the [adapter contract](fhir.md), including unsupported non-score inputs.
4. Compare the same invented admission and expected outcomes [on both routes](integration-progress.md#reproduce-the-comparison). Confirm wrong-patient, incomplete, empty, access-denied and expired-session behaviour. Record pass, fail or untested per check and the owner of any follow-up. Never attach tokens, raw server logs, launch URLs with parameters or patient-derived material.
