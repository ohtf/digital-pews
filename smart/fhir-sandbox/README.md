# Local SMART sandbox

This is an R4-only adaptation of [smart-on-fhir/smart-dev-sandbox](https://github.com/smart-on-fhir/smart-dev-sandbox) for invented PEWS admissions. It is a local development tool. Keep credentials and patient data out of it.

Run `s/up smart` and wait for `Seed complete.` Follow the [launch walkthrough](../../docs/smart-launch.md). Stop with Ctrl+C or `s/down smart`. The database persists. The launcher form uses `launch_url` to fill in the application address. If the button is disabled, check this field first.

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

## Configuration and existing databases

`s/smart-compose` loads `.env.example` and then `.env` if present. The default ports bind to loopback. An existing `SEED_FILE=pews.json` selects the original hand-authored Alex Thompson case (`patient-alex`) and its synthetic practitioner. Remove that override to use the birthday comparison. `SEED_ENABLED=0` disables re-seeding. The simulator may offer a practitioner picker when an old volume contains practitioners.

Transactions use stable PUT IDs. Re-seeding updates existing resources without removing obsolete ones. Use a clean, disposable project if earlier fixtures interfere. Stop the previous stack first because ports and container names are shared. Set `COMPOSE_PROJECT_NAME=pews-synthetic-review` for both startup and shutdown to isolate the database. Check `s/smart-compose config --quiet` and `s/smart-compose ps -a` if startup fails. Do not share raw container logs, OAuth URLs or environment files.

If Docker reports that all address pools have been subnetted, set `SMART_COMPOSE_OVERRIDE` in your shell to the absolute path of a local Compose file with an unused subnet under `networks.default.ipam.config`. Keep it set for startup and shutdown. Check the subnet against your own network first. The [test environment](../../spec/smart-compatibility.md) used this workaround.
