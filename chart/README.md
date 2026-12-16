# Embed Digital PEWS

Serve this directory over HTTP(S) and open [example.html](example.html). Import `npews-chart.js` as an ES module, keep the accompanying files together and set the element's `.data` property to `{ patient, observations }`. Use invented cases only. This prototype is not approved for clinical use.

The [data contract](../spec/data-model.md) defines the fields and units. Use `dob` for age-band selection, `nhsNumber` for an NHS number and `oxygenSaturation` for SpO₂. Pass raw observations, not calculated scores. Keep `.options` separate. See the [integration guide](../docs/integration.md) for patient switches, error events and the provisional ED element.

The [SMART application](../smart/README.md) consumes the same inpatient element via the [FHIR adapter](../spec/fhir.md). The [demo](../demo/embed-example.html) shows how a host supplies a scenario from a separate module.
