# Launch with SMART on FHIR

Use the local sandbox to try a read-only EPR launch with synthetic data. The application reads inpatient observations from the FHIR server and gives them to the [same Web Component](integration.md) as the direct example.

1. Install Docker with Compose and clone the [repository](https://github.com/ohtf/digital-pews).
2. Run `s/up smart` and wait for `Seed complete.` in the terminal. The default seed is included. No local configuration file is required.
3. Use the launcher tab or the launch link on the [control panel](http://localhost:4000/). Check `http://localhost:9000/launch.html` and `patient-birthday-crossing` are filled in. Click **Launch App!** and choose the **in-progress** encounter.
4. Compare Sam Rivera's chart with the birthday case in the [inpatient demo](demo/index.md). Use a UK browser time zone. At midnight on 11 January the band changes from 1-4y to 5-12y. The last score is 0. The [repeatable comparison](../spec/integration-progress.md#reproduce-the-comparison) checks all nine rounds and compares Canvas output.
5. Press Ctrl+C or run `s/down smart` to stop the sandbox.

If you get no chart, check for a seed failure, an old `SEED_FILE` override or a blocked SMART client download from jsDelivr. See the [sandbox guide](../smart/README.md), [mapping contract](../spec/fhir.md) and [compatibility record](../spec/smart-compatibility.md). The application reads only supported inpatient observations. Non-score escalation inputs are incomplete. Use invented cases only. There is no clinical approval.

## Oracle sandbox registration

Use **SMART v2**, **FHIR R4**, **Provider** and **Public**. Register the exact URLs below. Opening either directly displays instructions. A working launch requires an EPR context and a configured sandbox client ID and issuer.

| Field | URL |
|---|---|
| SMART Launch URI | `https://ohtf.github.io/digital-pews/smart/launch.html` |
| Redirect URI | `https://ohtf.github.io/digital-pews/smart/index.html` |

See [Oracle registration and permissions](../spec/oracle-cerner-registration.md). The Pages deployment is for synthetic tests only.
