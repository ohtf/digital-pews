# Integration progress

Engineering review, 16 December 2026. Starting point: `759c578`. These changes concern the source checkout. Use synthetic data only. [Clinical safety status](../SAFETY.md) and [open findings](bug-log.md) apply to both routes.

## Where to start

The goal is one inpatient chart that an NHS team can embed or launch through SMART on FHIR. The [integration guide](../docs/integration.md) explains the direct route. The [SMART sandbox](../smart/README.md) supplies the other. Compare the same invented admission through both before approaching an EPR supplier.

## Housekeeping

The [data model](data-model.md) is the input contract. Earlier examples used `spo2`, `nhs_number` and `age_band`; these are not aliases. Use `oxygenSaturation`, `nhsNumber` and a date of birth. The [root example](../README.md#embed-the-web-component) and the [standalone example](../chart/example.html) are the starting points. Keep a copy of the whole chart directory together.

The single-chart demo imports synthetic data directly. The three unlisted `_probe_*.html` theme experiments have been retired; use the NHS, Slate and Midnight controls in the [inpatient demo](https://ohtf.github.io/digital-pews/demo.html). Published scenario paths and the historical [framework decision](react.md) remain available. The [traceability matrix](requirements-traceability.md) separates responsibility from the evidence available. D-01 to D-06 in the [bug log](bug-log.md) concern documentation only.
