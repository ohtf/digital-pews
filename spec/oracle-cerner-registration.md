# Registering with Oracle Health (Cerner) code Console

Status: Two reported code Console launches reached the [admission check](smart-compatibility.md#oracle-sandbox-checks). Retrieving a complete observation round from Oracle remains open under [R42](./roadmap.md).

Use the GitHub Pages URLs below with invented patients only. The hosted app and local simulator have separate registrations. Oracle supports both SMART versions. Digital PEWS uses SMART App Launch 2.0 with FHIR R4.

## The short version

1. Create a free **CernerCare account** (the developer identity for the whole Oracle Health platform).
2. Register the app in **code Console** (<https://code-console.cerner.com/>) - this creates a sandbox client ID and lets the app be tested immediately against Oracle's shared sandbox. This step requires no relationship with GESH.
3. **Registration is not activation.** A registered app only runs against Oracle's sandbox until a specific customer (GESH) opts it into their tenant, which GESH does by logging a Service Request against "Cerner Ignite APIs for Millennium" - see [Per-tenant go-live](#3-per-tenant-go-live-separate-from-registration) below. This is a GESH-side action we cannot perform ourselves.
4. Production/PowerChart access additionally requires joining the **Oracle Health Developer Program**.

## 1. CernerCare account

Free, self-service, at <https://businesslogin.cerner.com/CernerCare>. This is the identity used to log into code Console and, later, to receive any client secrets. One account per developer/maintainer is normal; record who holds it (see [Credential handling](#credential-handling-and-ownership) below) rather than sharing logins.

## 2. Register the app in code Console

<https://code-console.cerner.com/> → "+ New App". Enter these URIs exactly, without a trailing slash or query string:

| Field | What to set |
| --- | --- |
| App Name | Paediatric Early Warning Score |
| App Type | **Provider** (provider-facing) - this is a clinical-workflow app, not patient-facing |
| App Privacy | **Public** client, unless a backend token-exchange service is added later (we have none; see [Authorization model](#authorization-model)) |
| SMART version | **v2** (STU2), authorisation code with S256 PKCE |
| SMART Launch URI | `https://ohtf.github.io/digital-pews/smart/launch.html` |
| Redirect URI | `https://ohtf.github.io/digital-pews/smart/index.html` |
| FHIR Spec | **R4** - Oracle documentation now explicitly says "develop your application for R4 as DSTU2 is being retired"; do not follow older DSTU2-era tutorials |
| Authorized | Yes (goes through OAuth2) |
| Scopes | Explicit patient-context permissions below. No wildcard or write permissions. |

Scopes requested by the read-only application in [registration.js](../smart/registration.js):

- `launch` for EHR context
- `patient/Patient.r` for the launch patient
- `patient/Encounter.rs` for reading or finding the admission
- `patient/Observation.rs` for the patient's measurements

The [browser registration](../smart/registration.js) uses the public **Client ID**. The separate **Application ID** is for provisioning. The expected `iss` is Oracle's [secure non-patient R4 sandbox](https://docs.oracle.com/en/industries/health/millennium-platform-apis/mfrap/srv_root_url.html):

```text
https://fhir-ehr-code.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d
```

After deploying the registration, launch from code Console with a synthetic inpatient. Confirm the actual `iss` matches the service root above. If the app refuses the launch, compare the decoded `iss` value alone. Do not share the launch URL, authorisation code or token. The app checks both the issuer and the registered callback before discovery.

Verify the granted scopes, encounter context, patient-scoped searches and accepted observation codes in the supplier sandbox. The local launcher supports this route; Oracle compatibility remains unverified. Record results in the [compatibility record](smart-compatibility.md).

The registration screen showed broader access than the viewer requests. Where editable, remove unused user-level and write permissions. Confirm the actual grants during sandbox testing. See [Oracle's guidance on launch scopes](https://docs.oracle.com/en/industries/health/millennium-platform-apis/fhir-faqs-common-issues/).

### Using our own synthetic admissions

Use the [local SMART launcher and HAPI R4](../docs/smart-launch.md) to test a known admission. The [five seeded cases](../smart/fhir-sandbox/README.md#default-seed) include the project codes for respiratory distress, oxygen device and AVPU. An inpatient label in code Console alone does not establish that the launch will supply an active encounter or these measurements.

[Oracle's provider test flow](https://docs.oracle.com/en/industries/health/millennium-platform-apis/build-smart-on-fhir-apps/) offers a list of sandbox patients. [Cerner's guidance on the list](https://groups.google.com/g/cerner-fhir-developers/c/V5dIz3yDFN4) describes a limited selection. Creating a patient does not guarantee a launch from that record.

The [secure sandbox metadata](https://fhir-ehr-code.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d/metadata) advertises individual Patient, Encounter and Observation creates and system-level `batch`. Our local seed uses a `transaction` with stable PUT IDs. Oracle infers [encounter class](https://docs.oracle.com/en/industries/health/millennium-platform-apis/mfrap/op-encounter-post.html) and constrains [observation writes](https://docs.oracle.com/en/industries/health/millennium-platform-apis/mfrap/op-observation-post.html). Keep the viewer read-only. Preparing records in Oracle would require separate authorisation, supported code mappings and a way to launch the selected encounter.

## 3. Per-tenant go-live (separate from registration)

Oracle's own docs are explicit that "self-service provisioning" is *customer*-initiated, not *developer*-initiated:

> When a developer creates an application in code Console, they are creating an application against the production cloud environment ... If a customer requires support for implementing an application, they can contact Oracle Health to request a contract for a custom scope.

For GESH (a Customer-Hosted Option / CHO customer, assumed - confirm which hosting model GESH uses) to actually run this app against their tenant, **GESH** must:

1. Find their tenant ID in Cerner Central.
2. Log a Service Request (SR) to "Cerner Ignite APIs for Millennium" asking for our application ID and client ID to be provisioned against their tenant ID.
3. Complete the SMART application setup so the app can be launched from PowerChart/FirstNet (a separate Cerner Wiki-documented step GESH's Oracle contacts handle).

We cannot log this SR ourselves - it has to come from GESH as the customer. Practically: get the app registered and working against the public sandbox first (steps 1-2 above, fully within our control), then hand GESH the application ID, client ID, and app name to include in their SR when they are ready to pilot.

## 4. PowerChart / production developer access

Testing in code Console's sandbox requires nothing beyond a CernerCare account. Testing inside PowerChart itself requires membership of the **Oracle Health Developer Program** (<https://www.oracle.com/health/developer/>), requested via <https://code.cerner.com/submit>. Do this once sandbox testing is working, before attempting a PowerChart pilot with GESH.

## Authorization model

- SMART App Launch **2.0.0 (STU2)**. The hosted app requires advertised S256 and uses the existing `fhirclient@2.5.0` SDK to generate and exchange the verifier. See the [compatibility record](smart-compatibility.md) for the loopback simulator exception.
- Web-based apps **must not** run the OAuth authorization step in an iframe (Oracle's docs are explicit: clickjacking/anti-phishing/third-party-cookie protections interfere). Our current `smart/launch.html` → `smart/index.html` flow is a top-level page redirect, which is correct; this only becomes relevant if we later embed the launch/auth step inside an MPages iframe, which needs the separate [Cerner SMART Embeddable Library](https://github.com/cerner/cerner-smart-embeddable-lib) (XFC) to avoid clickjacking protections blocking it.
- The viewer reads a snapshot. Relaunch for fresh data. It does not request user identity or a refresh token.
- No wildcard scopes, anywhere, ever - this is a hard platform rule, not a style preference.

## Credential handling and ownership

Per [`AGENTS.md`](../AGENTS.md)'s "Approval Required" and house-style `security.md`: the CernerCare account and any resulting client ID/secret are project credentials, not personal ones.

- Record the CernerCare account owner and approved credential store outside this repository.
- The sandbox client ID is a public identifier and can be committed once known. Never include a client secret, OAuth code, launch parameter or token.
- If the app is ever registered with **Confidential** privacy (requiring a client secret) for a backend/system-account flow, that secret must never be committed - follow the `.env`/`.env.example` pattern already used for `smart/fhir-sandbox/`.

## Open questions for GESH

- Which hosting model does GESH use - CHO, RHO, or a global/shared-domain arrangement? This determines which provisioning path in [FHIR Application Provisioning](https://docs.oracle.com/en/industries/health/millennium-platform-apis/fhir-app-provisioning/) applies and who GESH's Oracle Health contact is for the SR.
- Confirm GESH's target launch surface - PowerChart table of contents, an MPages-embedded component, or both - since MPages embedding needs the additional XFC library above.

## Sources (accessed 2026-09-30)

- [Build and Test SMART on FHIR Applications](https://docs.oracle.com/en/industries/health/millennium-platform-apis/build-smart-on-fhir-apps/) - registration overview, code Console link.
- [FHIR Application Provisioning](https://docs.oracle.com/en/industries/health/millennium-platform-apis/fhir-app-provisioning/) - the per-tenant SR/go-live process (CHO/RHO/Global).
- [SMART Application Overview Developer's Guide](https://docs.oracle.com/en/industries/health/millennium-platform-apis/smart-developer-overview/) - PowerChart access, Developer Program requirement, UI/UX and patient-safety guidance for embedded apps.
- [Oracle Health Authorization Framework](https://docs.oracle.com/en/industries/health/millennium-platform-apis/millennium-authorization-framework/) - SMART versions, v2 scope syntax and mandatory PKCE (rechecked 18 December 2026).
- [SMART on FHIR app tutorial](https://engineering.cerner.com/smart-on-fhir-tutorial/) - the code Console registration field list (dated; uses DSTU2 examples, cross-checked against the current R4-first guidance above).
