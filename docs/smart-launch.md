# Launch with SMART on FHIR

Use the local sandbox to try a read-only EPR launch with synthetic data. The application reads inpatient observations from the FHIR server and gives them to the [same Web Component](integration.md) as the direct example.

1. Install Docker with Compose and clone the [repository](https://github.com/ohtf/digital-pews).
2. From the checkout run `s/up smart`. Wait for the local FHIR server to start and the seed to load.
3. Open the [local launcher](http://localhost:4013). Check the launch URL, select a seeded synthetic patient and launch the app. Compare the chart with the [inpatient scenarios](demo/index.md).
4. Run `s/down smart` to stop the sandbox.

See the [sandbox guide](../smart/README.md) for configuration, [mapping contract](../spec/fhir.md) for supported codes and [integration progress](../spec/integration-progress.md) for evidence and limitations. This prototype has no clinical approval. Keep live credentials and patient data out of the sandbox.
