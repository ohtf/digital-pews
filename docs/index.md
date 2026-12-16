# Digital PEWS documentation

Use the same inpatient National PEWS chart in an existing application or a read-only SMART on FHIR view. **Development prototype. Use synthetic data only. No release is approved for clinical use.**

[![Inpatient NPEWS chart showing synthetic respiratory, oxygen and heart-rate observations over time](img/inpatient-chart.png)](https://ohtf.github.io/digital-pews/demo/5-12y-deterioration/)

Inpatient NPEWS prototype with synthetic data. Not approved for clinical use. [Explore this scenario](https://ohtf.github.io/digital-pews/demo/5-12y-deterioration/).

Digital PEWS is developed and maintained independently by the [Open Health Technology Foundation (OHTF)](https://openhealthtechnology.org). See the [licence notices](../README.md#licence) for attribution and the distinction between the software and the NHS England reference charts.

## Choose a route

- **Explore the chart.** Try an [inpatient scenario](demo/index.md) or the separate [provisional ED preview](ed-demo/index.md).
- **Embed the Web Component.** Start with the [runnable example](../README.md#embed-the-web-component), [integration guide](integration.md) and [data contract](../spec/data-model.md).
- **Launch with SMART on FHIR.** Follow the [local sandbox instructions](smart-launch.md), then check the [FHIR mapping](../spec/fhir.md).

## Review the evidence

- [Integration progress and open questions](../spec/integration-progress.md)
- [Product boundary and host responsibilities](../spec/product-boundary.md)
- [Clinical safety status and limitations](../SAFETY.md)

## Clinical references and development

- [Specification index](../spec/README.md)
- [NHS source register and local ED charts](../reference-sources/README.md)
- [ED-PEWS scope, findings and provisional preview](../spec/ed-pews.md) - development preview only; ED rules await national confirmation and clinical review
- [Decision log](../spec/decisions.md)
- [Roadmap](../spec/roadmap.md)

## Contribute

See the [contribution guide](../CONTRIBUTING.md) and [development scripts](../s/README.md). The [standalone demo](https://ohtf.github.io/digital-pews/demo.html) and guided scenarios use the same synthetic cases.
