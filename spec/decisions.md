# Decision log

Durable decisions taken during the build, with rationale and where each is now
implemented/documented. Supersedes the old `queries.md` working notes. Newest first.

---

## D29 - Require one inpatient admission for SMART

**2026-12-16.** A patient identifier alone cannot establish which observations belong together. Check the launched encounter or require exactly one active inpatient match. Keep both constraints even when retrying without the code filter. Collect and validate all pages before assigning chart data. A partial result can look like a normal score. Reject unsupported or conflicting rounds and keep stored scores out of the viewer. Continue to support stored totals in conformance fixtures. Use the same element on both routes and compare an invented birthday crossing. [Contract](fhir.md), [evidence and external verification](smart-compatibility.md).

## D28 - Give each chart its own rendering state

**2026-12-16.** Supersedes the one-document restriction in D13 and the shared renderer state described in D25 for this source checkout. The public interface remains the two distinct custom elements. Each has an open shadow root, its own stylesheet links, selected time window and resize lifecycle. Each render captures exactly one data set and profile. Clear the previous shell and invalidate pending work before replacing data. The host owns the document title: writing a patient's name there previously left it visible after `.data = null`. Read layout width from the chart, not the viewport. The footer sticks within the chart. See the [integration record](integration-progress.md#chart-isolation) for migration and verification. This is an engineering change; independent clinical and visual review remain open.

## D27 - Correct project copyright notices and current stewardship

The maintainer confirmed that the original project-wide RCPCH SPDX notices reflected an anticipated handover that did not take place. Use `Open Health Technology Foundation contributors` for project-owned material and OHTF for current project identity. This corrects the project notices without changing licence terms. It supersedes D23's guidance on those notices only. Keep published history, source provenance, third-party material and its notices, and legacy FHIR identifier URLs intact. The NHS England reference charts are separate works.

## D26 - Distinguish chart display, scoring, escalation interpretation and operational response

**2026-12-04, documentation clarification; regulatory determination pending.** Following the maintainer's PCHT2026 discussions, make the functional and responsibility boundaries explicit in the [medical-device boundary note](medical-device-boundary.md). Faithful display and easily verified simple scores may be outside device qualification under current MHRA guidance, but paper reproducibility or calculator arithmetic alone is not a general exemption. The current elements calculate PEWS and derive supported escalation results; they are not separately usable display-only products. Operational notification, acknowledgement, review/outcome deadlines, non-response, handover and action records remain with the host/supplier and deployer. Assess intended purpose, actual functionality, manufacturer roles and integration boundaries rather than shifting implemented clinical logic out of scope through wording. R71 evaluates a future display-only entry point; it does not implement one or remove current scoring/escalation. R52/HS-2 remain open, and non-device status would not remove applicable clinical-safety obligations. No runtime, clinical-policy or regulatory-status change is made by this record.

## D25 - Build the ED preview as a separate element on a profile-driven engine

**2026-12-02.** Implement the R67 proposal provisionally so the ED chart can be demonstrated and its open questions put to NHS England with working examples. `<ed-pews-chart>` fixes the clinical profile; `spec/ed-pews-scoring-spec.json` is a separate canonical policy, generated like the inpatient one, and ED modules never import the inpatient scorer or configuration even where values agree today. The shared engine receives the profile through `render({ profile })` and resets to the inpatient profile on every render; ED-only drawing (phase dividers, triage review boxes, recorded blood pressure reasons, incomplete-set cells) activates only from the profile or the scored data. Interim interpretations favour never under-scoring and never hiding missing data: no total for an incomplete set, partial points as a minimum escalation level (they can only rise as observations are added), the inpatient high-flow score kept, no invented code for the fourth blood pressure reason, and malformed ED data replacing the chart with an error. Each interim choice is listed in the spec with its evidence and awaits NHS England confirmation (R69). The ED bands were checked against every printed axis line of the four public charts; inpatient rendering was compared before and after on 26 full-page screenshots with no pixel changes. This is a development preview, not clinical approval.

## D24 - Pin reusable OHTF documentation branding without theming the clinical chart

**2026-11-13.** Use the official OHTF website as the single brand authority. Vendor its exact stylesheet and mark, and derive inherited Zensical theme/social settings into a self-contained `theme/ohtf/` bundle with source revision and SHA-256 hashes. Exclude website-specific content templates and retain project-specific content, navigation, footer/licensing and iframe geometry locally. Normal builds verify and stage the local bundle without a sibling checkout or mutable CDN branding dependency; deliberate refreshes use `s/sync-ohtf-theme`. Preserve imported CC-BY-SA-4.0 attribution without relicensing existing project material. The bundle is documented for adoption by other OHTF project sites and later coordinated extraction, not published as an independent package in this change. Clinical chart documents remain isolated, with unchanged NHS colours and runtime. Zensical 0.1.0 inheritance, both palettes, instant scenario navigation and responsive layouts were checked in the local build. See the [bundle contract](https://github.com/ohtf/digital-pews/tree/main/theme/ohtf).

## D23 - Continue development under OHTF and publish the first development snapshot

**2026-11-10.** Following the maintainer's report that RCPCH has paused PEWS work indefinitely, use `ohtf/digital-pews` as the active repository and Pages site. Preserve original copyrights, attribution, clinical references and archived issue evidence; remove current institutional logo placement and do not imply continuing RCPCH sponsorship. Current reporting routes use the maintainer-controlled `pews@openhealthtechnology.org`. Keep the package private under the OHTF namespace. The maintainer explicitly authorises the first source-only development prerelease at the existing `0.1.0` version; add a guarded `s/version++ --initial` path rather than fabricate a bump or bypass the tested CI tag cascade. Resolve publication targets from `origin` so GitHub CLI cannot select the fork's parent. This changes stewardship, not clinical scoring or approval status. See [`releases.md`](releases.md) for the documented initial human-approval exception and outstanding governance work.

**2026-11-15 clarification:** the active remote is now explicitly named `ohtf`, not `origin`; any retained archived remote is named `rcpch`. Release tooling requires the named `ohtf` remote and verifies all its fetch/push targets are `ohtf/digital-pews` before publication operations. This supersedes the remote-name detail above, not the OHTF stewardship or clinical-safety boundary.

## D22 - Make documentation the public site-root landing page

**2026-11-10.** Supersedes D20's `/docs/` placement only. Serve Zensical at the GitHub Pages project root, retaining its header and generated scenario navigation. Keep `/demo.html`, `/embed-example.html` and `/chart/` available, and expose the former single-chart root page as `/single-chart.html`. Generate redirects for old `/docs/` HTML pages with query/hash preservation, retaining their static assets and downloads for compatibility. Assemble one Pages artifact and fail on unexpected demo/docs path collisions; never overwrite the Zensical landing page with `demo/index.html`.

## D21 - Version development snapshots with a single-command CI cascade

**2026-11-10.** Keep `package.json` as the canonical version and update its lockfile and the browser-readable `chart/version.js` mirror together through `s/version++`. Retain 0.1.0 while setting up the tooling; do not fabricate a historical release. Use git-cliff with a pinned tool version for the changelog. Land a conventional release commit by direct push or release PR, run the full CI on its immutable push SHA, then create an annotated tag and explicitly invoke the reusable publication workflow. Publish only GitHub development prereleases with source archives and safety warnings; keep NPM private and distribution bundles deferred. Automatic 1.0 bumps are blocked pending a separate stability/governance decision. Versioning is not clinical approval. See [`releases.md`](releases.md).

## D20 - Use Zensical as the documentation shell, not a chart runtime

**2026-11-10.** Build documentation under `/docs/` in the same Pages artifact as the existing root demo. Generate scenario pages and sidebar entries from `demo/scenarios.js`, with each chart isolated in an iframe. Zensical retains its header and navigation; embedded demo mode hides the duplicate scenario picker and starts display controls collapsed without changing the stored standalone preference. Keep the standalone URLs and chart's native-module runtime unchanged. Stage authoritative `spec/`, safety and reference files at build time rather than maintaining duplicate clinical documentation. Zensical 0.1.0 was checked against official PyPI metadata (MIT, Python 3.11+, released 2026-11-05); dependencies are documentation-only, pinned with hashes, and tracked by Dependabot. Original Markdown and demo files remain usable if the site generator is later replaced. See [`../s/README.md`](../s/README.md) for build and preview commands.

## D19 - Develop ED support from explicit national sources, not missing-data heuristics

**2026-11-10.** The newly published NHS England ED charts with GCS provide evidence of distinct clinical semantics, meeting the evidence prerequisite in D16. Preserve the four public PDFs unchanged alongside the original inpatient baseline and reconcile both assessment phases against the current draft digital specification before implementing ED scoring. The public defaults retain BP and define concern-dependent non-measurement scores; missing BP alone must never select an ED profile or imply a normal score. Prefer explicit clinical-profile/phase selection and shared primitives over a forked renderer, with the API decision deferred until the comparison is complete. Existing inpatient behaviour remains unchanged. See [`ed-pews.md`](ed-pews.md) and roadmap R63-R65. Reader documentation starts in [`../docs/index.md`](../docs/index.md); the future Zensical build must share a single Pages artifact with the demo rather than competing for the same deployment (R66).

## D18 — Derive observation-state triggers without inventing concern levels

**2026-08-07, clinically reviewed 2026-08-11.** The scorer derives Specific Concern escalation from the current observation: AVPU `V` is High; `P` or `U` and abnormal pupillary response are Emergency; new suspicion of sepsis is Medium; and new suspicion of septic shock is High. The NHS England reference chart confirms this mapping: AVPU `V` is High; AVPU `P` or `U` and abnormal pupillary response are Emergency. The source table says “AVPU change”, but the available component input records the current AVPU value rather than a governed longitudinal transition rule. Current-value derivation is therefore the implemented deterministic interpretation. Temperature ≥38°C or <36°C produces a visible “Think sepsis” warning but does not independently assign an escalation level. Raw Clinical Intuition Yes and Carer Question Worse responses likewise do not imply a level because the source permits an explicit selection from None through Emergency; unresolved responses are surfaced for the host to complete. Every non-score decision retains its criterion and whether it was derived or host-selected.

## D17 — Keep presentation options separate from clinical data

**2026-08-07.** `<npews-chart>` exposes assignable presentation settings through a separate `.options` object rather than adding them to `Patient`, `Observation`, or inferring them from missing data. `showDemographics` defaults to `true` for standalone use; an embedding host must explicitly set it to `false` when patient identification is already provided elsewhere. Data reassignment preserves the selected presentation options. Roadmap R23 will type and extend this object without changing that separation.

## D16 — Use fixed time windows; do not create an ED variant without evidence
**2026-08-06.** Remove the ineffective zoom, calendar-range, and “Jump to Present” buttons.
The component instead offers small text links for fixed windows ending at the latest observation,
which provide the functional ability to see fewer observations in more detail or more observations
in less detail required by `U3.1`:
1 week, 3 days, 24, 12, 8, 4, 2, and 1 hour. This covers the currently described Emergency
Department need for fewer observations consulted more frequently without introducing an
ill-defined ED-specific chart. A separate ED variant requires evidence of distinct clinical
semantics that cannot be met by these windows. Missing blood pressure in ED is not addressed by
rescaling or altering PEWS; it remains an explicit research question under R53.

## D15 — Build a composable NPEWS component, not a complete SPOT/NPEWS solution
**2026-08-06.** This repository owns the bounded scoring and observation-chart component. It
does not own observation entry, EPR records, persistence, audit, operational escalation,
reporting, hosting, training, support, or the supplier-level obligations in the national
procurement specification, and it must not independently claim complete National PEWS
compliance. Integrators can compose the component into a wider solution and are responsible for
the surrounding workflow and deployment controls. The component deliberately does not implement
the adjacent-form override in `C2.2`: exact calendar age selects the scoring band, while clinical
intuition or specific concern must be recorded transparently rather than expressed by changing
the scoring frame. Full scope, allocation matrix, permitted claims, and rationale are in
[`product-boundary.md`](./product-boundary.md). This decision narrows D11 to conformance within
the component's defined algorithm and rendering scope.

## D14 — Component source (`chart/`) separated from the demo harness (`demo/`)
**2026-07-03.** The single `pews-chart/` folder was split into `chart/` (the reusable
component: scorer, config, age-band maths, canvas engine, chart shell, `<npews-chart>`
element, FHIR adapter, styles) and `demo/` (harness, example pages and scenario/demo data).
This makes the shippable surface obvious and keeps demo-only data out of the component.
Demo pages import the component with paths relative to the served demo root (`./chart/…`). The
dev server mounts `demo/` at the served root and `chart/` as a subdirectory (see
`docker-compose.yml`), so `http://localhost:8000/` renders the demo (not a directory listing)
and `./chart/…` resolves to `/chart/…`. The same paths also retain the GitHub Pages project
base (`/digital-pews/`). Demo app URLs are unchanged by the split: `/demo.html` (harness), `/`
(single chart), `/embed-example.html`.

## D13 — Chart packaged as a framework-neutral Web Component (not React)
**2026-07-02.** The chart ships as a standards-based `<npews-chart>` custom element with no
runtime framework dependency; optional thin framework wrappers are allowed but the core never
requires one. React was considered (team familiarity from the Digital Growth Charts) but
rejected: dGC benefits from React because it renders declarative SVG (Victory), whereas this
chart is an imperative canvas engine, so React would wrap the shell without simplifying the
hard part. A distribution-only build (NPM/UMD + SRI CDN bundle) is acceptable; the source
stays unbuilt. Rationale + alternatives in [`react.md`](./react.md). Implemented in
`chart/npews-chart.js`.

## D12 — Storybook removed in favour of a bespoke demo harness
**2026-07-02.** Storybook was only ever a static-page host here (no controls, Chromatic never
wired). A dependency-free harness (`demo/demo.html` + `demo.js`, scenarios in
`scenarios.js`) demonstrates the same "stories" without a build tool or SaaS — on-message for
a vendor-neutral, anti-lock-in NHS pitch. Visual regression, when wanted, will be PNG
baselines captured via browser automation (e.g. Playwright `toHaveScreenshot`), not a hosted
service.

## D11 — Conform, don't extend
**2026-06-30, reaffirmed 2026-07-02 and scoped by D15 on 2026-08-06.** Within the component's
defined responsibilities, the tool implements the national NPEWS scoring algorithm and chart
semantics without locally invented scoring behaviour. Algorithmic deviations are clinical-safety
issues. This principle governs D10; D15 separately defines which complete-solution workflow
requirements are outside the component or deliberately excluded.

## D10 — Temperature and AVPU are not numerically scored (conformant mode)
**2026-06-30, AVPU reconfirmed 2026-07-02** against the published PEWS PDFs and specs. Only
Respiratory Rate, Respiratory Distress, SpO₂, O₂ device, O₂ level, Heart Rate, systolic BP and
Capillary Refill contribute to the numeric total. Temperature (sepsis warning ≥38/<36) does not
alter the total or independently assign an escalation level; AVPU (specific-concern trigger:
V → High, P/U → Emergency) drives **escalation only**.
No "augmented" scoring mode. Implemented in `chart/npews-scorer.js`; documented in
[`npews-scoring.md`](./npews-scoring.md) and [`escalation.md`](./escalation.md).

## D9 — JSON is the canonical scoring source of truth
**2026-06-30.** `npews-scoring-spec.json` is the single source of truth for every numeric
threshold. A generator (`npm run generate:scoring`) produces both the runtime bands
(`chart/npews-scoring-config.js`) and the human-readable
[`npews-scoring-tables.generated.md`](./npews-scoring-tables.generated.md); drift tests fail if
they diverge or if the committed artifacts are stale. Structured-data-as-truth was chosen over
markdown-as-truth for a safety tool (least drift). Prose lives in
[`npews-scoring.md`](./npews-scoring.md) as clinical narrative only.

## D8 — Scoring thresholds corrected to match the authoritative charts
**2026-06-30 (clinical safety).** Three of the four age bands (0-11m, 1-4y, 13+y) had scoring
thresholds in the runtime config that disagreed with the national charts; only 5-12y matched.
All were corrected and are now generated from the canonical JSON, which was manually verified
against the live NHS England NPEWS charts (Marcus Baw, GMC 4712729).

## D7 — Scores are always computed, never authored
**Session 2.** The chart calls `scoreObservationsForPatient(patient, observations)` on render;
any `pewsTotal`/`escalationLevel` in the input is ignored and overwritten (single source of
truth). FHIR fixtures retain stored totals for interop fidelity — the conformance tests derive
independently and compare (see [`fhir.md`](./fhir.md)).

## D6 — Canonical age bands derived from date of birth
**Session 2 (clinical safety).** The applicable band is derived per observation from
`patient.dob` + the observation timestamp using **calendar completed years**
(`chart/age-band.js`), not a hand-set string and not `days/365.25` (which mis-fires around
leap-year birthdays). Bounds are half-open year intervals, canonical in
`npews-scoring-spec.json` (`ageBandBounds`): `0-11m`=[0,1), `1-4y`=[1,5), `5-12y`=[5,13),
`13+y`=[13,∞) — every boundary lands on an exact birthday. `patient.ageBand` is a
display/fallback hint used only when `dob` is absent.

## D5 — Seamless age-band boundary crossing
**Session 2.** When an admission spans a birthday the chart JOINS the two age-band charts
rather than stopping one and starting another: one continuous trend line on a unified y-scale
(the union of the spanned ranges), with the coloured scoring-band backgrounds segmented in time
at the exact birthday instant, a dashed divider, and a `→ <band>` marker on the PEWS row. Only
RR/HR/BP thresholds differ across bands, so SpO₂/O₂/temperature show no visible seam.

## D4 — The visible time window must not affect the PEWS score
**Implementation.** The escalation banner and sticky footer always use the globally latest
observation set, never the latest observation visible in the selected time window. See
[`implementation-notes.md`](./implementation-notes.md#u11-rcpch-11-accessible-design).

## D3 — Colour-blindness: follow WCAG 2.2 (RCPCH 1.1)
**Implementation.** SPOT NPEWS mandates a colour-blindness-friendly design without prescribing how; we follow WCAG 2.2 where it does not conflict with PEWS colour semantics. The mandated band/escalation palette is never changed. The `.cb-mode` toggle and its CSS overrides have been removed because Canvas rendering did not read them; an evidenced accessible mode will be reintroduced under roadmap R14. See [`implementation-notes.md`](./implementation-notes.md).

## D2 — Dependencies current + Dependabot per house style
**Session.** All dependencies were upgraded to latest and Dependabot was configured following
the local house-style rules (cooldown windows, grouping).

## D1 — Pseudonymised data must never be published
Any pseudonymised or patient-derived row-level data is treated as identifiable and must not be
committed or published. Small random perturbations do not make a rich longitudinal record
synthetic: they preserve timestamps, trajectory shape, rare events, and cross-variable patterns
that may permit linkage or singling out. Public fixtures must be independently generated from a
documented synthetic scenario or pass a formal disclosure-risk review with recorded approval.
The assessed ED resource, cohort-level statistics, replacement strategy, and rules for any
controlled local robustness exercise are documented in
[`patient-derived-data-assessment.md`](./patient-derived-data-assessment.md).

---

## References to fold into the docs (follow-up)
- RCPCH UK Paediatric Early Warning Systems resource collection:
  <https://www.rcpch.ac.uk/resources/UK-paediatric-early-warning-systems#_1-what-other-resources-might-be-of-interest>
