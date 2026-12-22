# Local SMART sandbox

This is an R4-only adaptation of [smart-on-fhir/smart-dev-sandbox](https://github.com/smart-on-fhir/smart-dev-sandbox) for invented PEWS admissions. It is a local development tool. Keep credentials and patient data out of it.

Run `s/up smart` and wait for `Seed complete.` Follow the [launch walkthrough](../../docs/smart-launch.md). Stop with Ctrl+C or `s/down smart`. The database persists. The launcher form uses `launch_url` to fill in the application address. If the button is disabled, check this field first.

The [local launcher container](docker-compose.smart.yml) shows the FHIR date of birth in the simulated EHR header. Its original age display rounded against today's date, which gave a misleading age for historical fixtures. The chart labels age at the last supplied observation with its date. Scoring uses the age band at each observation. No chart code changes the enclosing EHR.

| Service | Default address |
|---|---|
| Control panel with prefilled launch link | <http://localhost:4000/> |
| SMART launcher | <http://localhost:4013/> |
| Patient browser | <http://localhost:4012/> |
| FHIR viewer | <http://localhost:4011/> |
| HAPI R4 | <http://localhost:4004/hapi-fhir-jpaserver/fhir> |
| SMART launch endpoint | <http://localhost:9000/launch.html> |

## Default seed

`npm run generate:smart-seed` builds `seed/generated-pews.json` directly from [SCENARIOS](../../demo/scenarios.js). `npm run generate:smart-seed -- --check` checks freshness without writing. The five supported inpatient scenarios supply 79 rounds. The sixth, `non-score-escalation`, needs trigger mappings under R38. No stored total is generated. The original synthetic dates are winter GMT and the generated transaction includes the UTC offset.

| Patient ID | Invented name | Age band | Rounds |
|---|---|---|---|
| `patient-birthday-crossing` | Sam Rivera | 1-4y to 5-12y | 9 |
| `patient-5-12y-deterioration` | Alex Thompson | 5-12y | 26 |
| `patient-0-11m-febrile-convulsion` | Zara Okafor | 0-11m | 20 |
| `patient-1-4y-deterioration` | Jamie Osei | 1-4y | 12 |
| `patient-13y-deterioration` | Morgan Clarke | 13+y | 12 |

To try a different case, change `patient` in the **local launcher** URL before clicking **Launch App!**. For example, [launch Alex Thompson](http://localhost:4013/?launch_url=http%3A%2F%2Flocalhost%3A9000%2Flaunch.html&patient=patient-5-12y-deterioration&sim_ehr=1&select_encounter=1) and select the `in-progress` encounter. Expect 26 rounds across two pages of FHIR results.

To add a case, use a wholly invented patient and a unique scenario ID in [the demo catalogue](../../demo/scenarios.js). The catalogue is public. Follow the [FHIR input contract](../../spec/fhir.md) and the [generator's date and trigger restrictions](../../scripts/generate-smart-seed.mjs). Run `npm run generate:smart-seed`, then `npm test`. Start a fresh local sandbox and select `patient-<scenario-id>` in the launcher. The transaction is for local HAPI only. See [Oracle sandbox limitations](../../spec/oracle-cerner-registration.md#using-our-own-synthetic-admissions).

## Configuration and existing databases

`s/smart-compose` loads `.env.example` and then `.env` if present. The default ports bind to loopback. An existing `SEED_FILE=pews.json` selects the original hand-authored Alex Thompson case (`patient-alex`) and its synthetic practitioner. Remove that override to use the birthday comparison. `SEED_ENABLED=0` disables re-seeding. The simulator may offer a practitioner picker when an old volume contains practitioners.

Transactions use stable PUT IDs. Re-seeding updates existing resources without removing obsolete ones. Use a clean, disposable project if earlier fixtures interfere. Stop the previous stack first because ports and container names are shared. Set `COMPOSE_PROJECT_NAME=pews-synthetic-review` for both startup and shutdown to isolate the database. Check `s/smart-compose config --quiet` and `s/smart-compose ps -a` if startup fails. Do not share raw container logs, OAuth URLs or environment files.

If Docker reports that all address pools have been subnetted, set `SMART_COMPOSE_OVERRIDE` in your shell to the absolute path of a local Compose file with an unused subnet under `networks.default.ipam.config`. Keep it set for startup and shutdown. Check the subnet against your own network first. The [test environment](../../spec/smart-compatibility.md) used this workaround.
