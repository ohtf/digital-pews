# ED-PEWS development preview

A provisional version of the chart for emergency departments, built from the four public NHS England Emergency Department NPEWS charts with GCS (November 2026). Choose a patient in the navigation to explore it.

**Synthetic data. Development preview only: the ED rules include interim choices that await NHS England confirmation, have not been clinically reviewed, and are not approved for clinical use.**

## How it differs from the inpatient chart

- Every set of observations belongs to an assessment phase: triage, assessment and initial observations, then ongoing observations. A thick line marks the change, and the strip above the patient name shows the current phase.
- Triage blood pressure is plotted without scoring bands. A reading inside one of the red boxes printed on the chart prompts a review instead of adding points.
- A reason for not recording blood pressure can be recorded. The chart shows its printed code (NCO, U0 or U4). "Not attempted (concern)" has no printed code, so the chart shows "No BP" rather than inventing one.
- No PEWS total is given until every scored observation in the set has been recorded. The points so far are shown as a minimum, for example ≥12, and set a minimum escalation level shown as "at least".
- AVPU and GCS share a row. A GCS is displayed but never converted into an escalation level.
- Data the chart cannot score safely, such as a triage set recorded after ongoing observations, replaces the chart with an error rather than a partial chart.

The scoring bands themselves match the inpatient chart in all four age bands. That was checked against every printed axis line on the public charts, not assumed.

## Provisional choices

The [ED scoring reference](../../spec/ed-pews-scoring-tables.generated.md) lists every interim interpretation and the evidence behind it. The [ED-PEWS development scope](../../spec/ed-pews.md) records what remains open, and [integration notes](../integration.md#emergency-department-chart-provisional-preview) describe the `<ed-pews-chart>` element.

The chart opens inside an isolated frame, as the inpatient demonstration does. Each scenario also links to the standalone ED harness, which has the scenario picker, playback and display controls.
