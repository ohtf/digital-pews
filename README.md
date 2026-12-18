# Digital PEWS

Embed the NHS National Paediatric Early Warning System (NPEWS) observation chart in a web page, or launch the same inpatient chart from an electronic patient record (EPR) using SMART on FHIR.

**Inpatient NPEWS prototype with synthetic data. Not approved for clinical use.** Developed independently by the [Open Health Technology Foundation](https://openhealthtechnology.org).

[![Inpatient NPEWS chart showing synthetic respiratory, oxygen and heart-rate observations over time](docs/img/inpatient-chart.png)](https://ohtf.github.io/digital-pews/demo/5-12y-deterioration/)

[Explore the inpatient demo](https://ohtf.github.io/digital-pews/demo/5-12y-deterioration/) · [Integration guide](docs/integration.md) · [Clinical safety](SAFETY.md)

## Embed the Web Component

Copy the complete `chart/` directory into a site served over HTTP(S). The chart uses native ES modules, local fonts and Canvas. It needs no framework, build step or external font service. Try the [runnable example](chart/example.html) or use this invented observation in a page alongside `chart/`:

```html
<npews-chart id="pews"></npews-chart>
<script type="module">
  import './chart/npews-chart.js';
  document.getElementById('pews').data = {
    patient: { name: 'Alex Example', dob: '2017-03-14' },
    observations: [{
      id: 'round-1', timestamp: '2025-01-10T08:00:00Z',
      respiratoryRate: 20, respiratoryDistress: 'none',
      oxygenSaturation: 99, oxygenDevice: 'air', oxygenDelivery: null,
      heartRate: 88, bloodPressureSystolic: 98, bloodPressureDiastolic: 62,
      capillaryRefill: 2, avpu: 'A', temperature: 36.8,
    }],
  };
</script>
```

Supply [raw observations in time order](spec/data-model.md). The chart derives age bands, scores and supported escalation levels. Switch patients with one `.data` assignment or clear with `.data = null` before staging inputs. The [host](spec/product-boundary.md) owns identity, validation, entry, records and operational escalation.

## Launch with SMART on FHIR

With Docker Compose, run `s/up smart` and wait for `Seed complete.` Follow the [launch walkthrough](docs/smart-launch.md) to see Sam Rivera's synthetic birthday admission. The read-only application retrieves FHIR R4 resources and passes observations to `<npews-chart>`. See [sandbox setup](smart/README.md) and [mapping limitations](spec/fhir.md) before testing another host.

## Develop and review

- `s/up demo` serves the [scenario picker](http://localhost:8000/demo.html) and [standalone example](http://localhost:8000/chart/example.html). See [development scripts and browser checks](s/README.md).
- Run `npm ci`, `npm test` and `npm run generate:scoring:check` for the unit and scoring checks.
- The separate [ED preview](spec/ed-pews.md) uses provisional rules pending NHS England confirmation and clinical review.
- [Specifications](spec/README.md) · [Integration progress](spec/integration-progress.md) · [Roadmap](spec/roadmap.md) · [Contributing](CONTRIBUTING.md)

## Development versions

Use a [tagged development snapshot](https://github.com/ohtf/digital-pews/releases) to reproduce a version. The [changelog](CHANGELOG.md) and [release process](spec/releases.md) describe source prereleases. The working tree may contain unreleased changes.

## Licence

Source code is licensed under [LGPL-3.0-or-later](LICENSE). Documentation and clinical content are licensed under CC-BY-SA-4.0. The NHS SPOT/NPEWS specification and reference chart images remain the property of NHS England.

Project-owned material, including the chart implementation, is credited to Open Health Technology Foundation contributors. The NHS England reference charts and other imported material retain their own notices and terms.

The imported OHTF branding assets and generated shared configuration in `theme/ohtf/` are CC-BY-SA-4.0, copyright Open Health Technology Foundation contributors. See the [bundle's provenance and reuse notes](theme/ohtf/README.md) and [`REUSE.toml`](REUSE.toml) for per-file notices.
