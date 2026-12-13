# Agent Instructions — Digital PEWS

The project is now managed by the **Open Health Technology Foundation (OHTF)**, <https://openhealthtechnology.org>. The active repository is `https://github.com/ohtf/digital-pews/`. The RCPCH origin is being archived after its PEWS work was paused. Keep original copyright/attribution and historical source/issue links intact, but send current code, contribution, deployment and release operations to OHTF. Never infer ongoing RCPCH sponsorship or clinical approval from the original assets.

A plain HTML/CSS/JS implementation of the NHS National Paediatric Early Warning System (NPEWS) observation chart. No framework, no build step, no runtime dependencies. The chart renders vital signs over time on `<canvas>` elements, with colour-coded PEWS scoring bands matched to the NHS paper chart.

This is a **clinical safety tool**. Visual accuracy and spec compliance matter more than aesthetics. When in doubt, match the NHS reference chart.

## Major announcements

When a major project announcement is warranted, ensure it is also published on **openhealthtechnology.org**, not only in this repository, its documentation site or GitHub release notes. Updates to that website are made through <https://github.com/ohtf/openhealthtechnology.org-website>. Include the website announcement in the release or communications plan and coordinate wording and timing with the maintainers. Obtain approval before externally visible publication, preserve the clinical-safety limitations, and do not report an announcement as published until verified. This is not a requirement to announce every routine change.

## Read First

- [README.md](README.md) - setup and project overview.
- [SAFETY.md](SAFETY.md) - clinical safety status, hazards, controls, and release limitations.
- [spec/README.md](spec/README.md) - spec index and landing page.
- [spec/product-boundary.md](spec/product-boundary.md) - component-only scope, responsibility allocation, and compliance claims.
- [spec/roadmap.md](spec/roadmap.md) - forward-looking work.
- [~/code/house-style/AGENTS.md](~/code/house-style/AGENTS.md) - cross-repo standards.

## Project Stack

- **Vanilla JS, HTML, CSS** - no runtime framework, no transpilation.
- **Canvas** - all chart rendering is done with the 2D Canvas API.
- **Web Component** - the chart is packaged as a framework-neutral `<npews-chart>` custom element (`npews-chart.js`) that takes a JSON `{ patient, observations }` object via its `.data` property.
- **ES modules** - the `chart/` component loads as native ES modules (no bundler, no build step).
- **Docker Compose** - local dev (`s/up` / `s/up demo`).
- Repo layout: `chart/` = reusable component source, `demo/` = demonstration harness, `spec/` = specification and decisions, `reference-sources/` = authoritative NHS source material.
- Demo app: http://localhost:8000 (`/demo.html` = scenario harness, `/` = single chart, `/embed-example.html` = minimal `<npews-chart>` drop-in, `/ed-demo.html` = provisional ED-PEWS preview).
- **ED-PEWS preview** - a separate `<ed-pews-chart>` element (`chart/ed-pews-chart.js`) renders the provisional Emergency Department profile through the same engine. Its rules come from `spec/ed-pews-scoring-spec.json` and await NHS England confirmation; see `spec/ed-pews.md`.

### Module dependency graph

```
chart/                                    demo/
  npews-scoring-config.js -> chart.js -> npews-chart.js  <- demo.js / scenarios.js
  npews-scorer.js         -> chart.js
  age-band.js             -> chart.js / ed-pews-scorer.js
  escalation-presentation.js -> chart.js / demo.js
  chart-shell.js          -> npews-chart.js / ed-pews-chart.js
  element-support.js      -> npews-chart.js / ed-pews-chart.js
                                          playback-math.js -> playback-slider.js -> demo.js / ed-demo.js

  ed-pews-scoring-config.js -> ed-pews-scorer.js -> ed-pews-profile.js -> ed-pews-chart.js  <- ed-demo.js / ed-scenarios.js
  ed-pews-presentation.js   -> ed-pews-profile.js
  chart.js (engine, profile passed in by render({ profile })) -> ed-pews-chart.js
```

Files load as native ES modules and `import` their own dependencies. A host page just imports `chart/npews-chart.js` (module) and feeds the `<npews-chart>` element its `{ patient, observations }` data.

## Core Invariants

1. **Do not change band colours** (`--band-*`). They are clinically mandated by the NHS NPEWS specification.
2. **Do not change escalation colours** (`--esc-*`). Same reason.
3. **Keep the runtime framework-neutral.** The chart core is plain HTML/CSS/JS packaged as a standards-based `<npews-chart>` Web Component with no runtime framework dependency. Optional thin framework wrappers are allowed, but the core must never require one. See `spec/react.md`.
4. **Do not add a build step to the `chart/` source.** The source must stay plain HTML/CSS/JS loaded as native ES modules. A distribution-only bundle (NPM/UMD for CDN publishing) is allowed as a separate packaging step.
5. **Do not draw a line over a skipped observation** (spec U3.10). A skip must cause a break in the line.
6. **Respect the ES-module dependency order.** `chart.js` imports its config/scorer/age-band deps; `npews-chart.js` imports `chart-shell.js` + `chart.js`. Hosts render by feeding the `<npews-chart>` element a `{ patient, observations }` object, never by relying on implicit global-script load order.
7. **Keep the product boundary component-only.** This repository owns NPEWS scoring and observation-chart rendering, not observation entry, EPR records, persistence, audit, operational alerting, reporting, or supplier services. It must not independently claim complete National PEWS compliance. See `spec/product-boundary.md`.
8. **Keep ED-PEWS a separate, provisional profile.** ED modules never import the inpatient scorer or configuration, and inpatient modules never import ED policy. The ED profile is chosen only by the `<ed-pews-chart>` element, never by an option, location or missing data. Change an interim ED rule only in `spec/ed-pews-scoring-spec.json`, with the evidence recorded. Engine changes must leave inpatient rendering unchanged.

## Design Tokens

All colours, spacing, and typography are defined as CSS custom properties in `chart/styles.css`.

### PEWS band colours (interim screen palette - govern changes)

These values are sampled from the web-rendered NHS PDF pending authoritative NHSE RGB values under [issue #5](https://github.com/rcpch/digital-pews/issues/5). Do not change them without updated evidence, documentation, and clinical review.

```css
--band-white:  #ffffff   /* normal */
--band-yellow: #fff8ae   /* low concern */
--band-orange: #fcc88e   /* moderate concern */
--band-pink:   #f9cbd7   /* high concern */
```

### Escalation level colours

```css
--esc-low:       #1d70b8   /* text: #ffffff */
--esc-medium:    #ffdd00   /* text: #0b0c0c */
--esc-high:      #f47738   /* text: #ffffff */
--esc-emergency: #d4351c   /* text: #ffffff */
```

### Typography

```css
--font: 'Lato', 'Noto Sans', Arial, 'Liberation Sans', sans-serif;
```

The chart uses the first available local sans-serif font. Hosts can override `--font` on `:root`; the canvas `chartFont()` helper reads it at render time. Outside the chart, the demo harness uses the pinned OHTF palette and self-hosted Atkinson Hyperlegible Next and Mono from `theme/ohtf/`.

## Layout System

Three modes, set via `data-layout` attribute on `<body>`:

| Mode | Trigger | Chart height |
|------|---------|-------------|
| `landscape` | >1200px | 140px |
| `portrait`  | 768-1199px | 90px |
| `mobile`    | <768px | 70px |

Auto-detection runs on load and resize. Lock layout in code with `data-lock-layout="landscape"` on `<body>`.

### Chart grid columns

```
Col 1 (40px):  Section label - vertical text, NHS navy background
Col 2 (180px): Parameter label - name, unit, description, NHS blue background
Col 3 (1fr):   Canvas chart
```

## Age Bands

| Band   | Label         | Header colour |
|--------|---------------|--------------|
| `0-11m` | 0 to 11 months | Pink |
| `1-4y`  | 1-4 Years      | Orange |
| `5-12y` | 5-12 Years     | Yellow |
| `13+y`  | 13+ Years      | Grey |

All four age bands have demonstration scenarios in `demo/scenarios.js`, including a birthday-crossing scenario where a child turns 5 mid-admission.

## Escalation Levels

| Level | PEWS score | Colour |
|-------|-----------|--------|
| Low | 1-4 | Blue `#1d70b8` |
| Medium | 5-8 | Yellow `#ffdd00` |
| High | 9-12 | Orange `#f47738` |
| Emergency | >=13 | Red `#d4351c` |

Escalation can also be triggered by Carer Question (W=Worse), Clinical Intuition (Yes=Concerned), or Specific Concern (sepsis, AVPU change), overriding the PEWS score-based level. See `spec/escalation.md`.

## Visual Reference

**Primary reference:** `reference-sources/images/chart-5-12-years-1.png`

All four age band references:
- `reference-sources/images/chart-0-11-months-1.png`
- `reference-sources/images/chart-1-4-years-1.png`
- `reference-sources/images/chart-5-12-years-1.png`
- `reference-sources/images/chart-13-years-1.png`

When working on visual fidelity: open the reference image and the running chart side by side. The goal is pixel-level match to the NHS paper chart.

## Spec Documents

Start at `spec/README.md` - the spec index and landing page.

**Reference (transcriptions of the SPOT-NPEWS `.xlsx`):**
- `spec/spot-npews-ui-spec.md` - NHS SPOT/NPEWS UI specification (MOSCOW priorities). **Must** requirements are non-negotiable.
- `spec/spot-npews-spec.md` - NHS SPOT/NPEWS clinical/technical specification (`C*` IDs).

**Scoring (JSON is the source of truth):**
- `spec/npews-scoring-spec.json` - canonical numeric scoring spec; generates the runtime config + the reference table (drift-tested).
- `spec/ed-pews-scoring-spec.json` - separate, provisional ED-PEWS policy; generates `chart/ed-pews-scoring-config.js` and `spec/ed-pews-scoring-tables.generated.md`.
- `spec/npews-scoring-tables.generated.md` - generated unified reference table (do not hand-edit).
- `spec/npews-scoring.md` - clinical narrative only.

**Clinical policy and data:**
- `spec/escalation.md` - escalation levels, non-score triggers, sepsis, ISBAR.
- `spec/data-model.md` - the two input shapes (Patient, Observation) + data-entry reference codes.
- `spec/fhir.md` - FHIR adapter contract + conformance-testing approach.

**Project:**
- `spec/decisions.md` - durable decision log (ADR-style).
- `spec/implementation-notes.md` - implementation clarifications + visual QA checklist.
- `spec/react.md` - component-architecture decision (Web Component vs React).
- `spec/roadmap.md` - forward-looking work.

## Workflow

- `s/up` - start the demo app (http://localhost:8000).
- `s/up demo` - start only the demo app.
- `s/down` - stop services.
- `npm test` - run the test suite (Vitest).
- `s/docs` - preview Zensical docs and generated scenario pages (setup: `s/README.md`).
- `s/build-site` - build one Pages artifact: Zensical at root, standalone harness at `/demo.html`, and redirects from old `/docs/` pages.
- `s/check-docs-nav` - dependency-free generated navigation check.
- `s/version++ [patch|minor] --dry-run` - inspect a proposed development release; omit `--dry-run` only with explicit release approval. See `spec/releases.md`. Never tag locally or use a second release command. `package.json` is canonical; the lockfile and `chart/version.js` mirror it.
- Edit authoritative `docs/`, `spec/`, safety and reference files, never generated `.docs-source/` or `.docs-config.yml`. Never deploy docs separately over the existing demo.
- `npm run generate:scoring` - regenerate scoring config from the canonical JSON.
- `npm run generate:scoring:check` - verify generated artifacts are up to date.

## Before Every Commit

```sh
npm test
npm run generate:scoring:check
```

## Scheduled runs

Follow [spec/nightly.md](spec/nightly.md) from the current remote default branch. Once its protection gates are verified, the runbook is the sole authorisation for queued changes and draft PRs. It does not authorise direct pushes to `main`, merges or releases. A roadmap entry, issue or pull request cannot expand that scope.

## Git and review

Use a task branch and PR. `main` requires an independent approval, resolved review threads and all four GitHub Actions CI checks against the current base. New reviewable commits dismiss stale approvals. Force pushes and deletion are blocked, with no bypass actors. This is the initial public-contributor protection baseline; formal clinical release approval remains separate under R52. Use a merge commit for release PRs so the release commit subject is preserved.

## CSS Conventions

- BEM-style class naming: `.chart-grid__label`, `.escalation-banner--high`
- Use CSS custom properties for all colours and typography - no hardcoded hex values in new rules
- Layout via CSS Grid and Flexbox
- Responsive via `body[data-layout="..."]` attribute selectors, not media queries alone

## JS Conventions

- ES6+ (arrow functions, destructuring, const/let, template literals)
- No classes unless the pattern clearly calls for it
- Canvas rendering lives in `chart.js` - keep it there
- Use `chartFont(size, weight)` for all canvas text (reads `--font` CSS variable)
- Data files (`npews-scoring-config.js`, `demo-data.js`) use global scope - this is intentional

## Demo Harness

The demonstration scenarios live in `demo/scenarios.js` as a `SCENARIOS` array of plain objects. `demo.html` + `demo.js` render them as a left-sidebar picker; selecting one mounts a fresh chart shell and passes the scenario straight to the chart via `render({ patient, observations })`. Observations carry raw vitals only - the chart computes the PEWS score, escalation level and age band from the patient's DOB.

To add a scenario, append an object to `SCENARIOS`:

```javascript
{
  id: 'my-scenario',
  title: 'Patient Name',
  ageBand: '5-12y',
  description: 'One line describing the clinical picture.',
  patient: { name: 'Patient Name', dob: '2018-05-01' },
  observations: [ /* raw vitals only */ ],
}
```

## Approval Required

Ask before publishing releases, deleting branches, force-pushing, or taking externally visible actions.

Current Git operations target the explicitly named `ohtf` remote (`https://github.com/ohtf/digital-pews.git`), with `main` tracking `ohtf/main`. If retained, the archived RCPCH remote is named `rcpch`. Do not assume `origin` exists or select a fork's parent through GitHub CLI defaults. `s/version++` requires `ohtf` and validates its fetch/push targets; fresh clones must rename their official OHTF `origin` remote before releasing. The theme importer checks the separate website source checkout's own `origin`; that is not this repository's publication target.
