# Bug log

Findings awaiting review. Raised 2026-08-21 during the R11 source-derived scorer vector work.

Each `B-*` finding is pinned by a characterisation test in [`test/scoring/scorer-source-vectors.test.js`](../test/scoring/scorer-source-vectors.test.js). Those tests assert **current** behaviour so that any change is deliberate and visible. They are explicitly not an endorsement that the current behaviour is clinically correct.

Nothing in this log has been clinically reviewed. `B-01`, `B-02`, `B-05` and `B-06` change numeric PEWS output if resolved, so they are clinical-behaviour decisions, not refactors.

## Scorer findings

All six share one root cause: `scoreFromBands` and `scoreOxygen` in [`chart/npews-scorer.js`](../chart/npews-scorer.js) return `0` when no rule matches. A score of `0` is also the legitimate value for a normal observation, so an unmatched, malformed or unrecorded input is indistinguishable from a normal one. Every failure below therefore resolves towards *falsely reassuring*.

| ID | Finding | Current behaviour | Why it matters |
| --- | --- | --- | --- |
| B-01 | The canonical bands are not contiguous. Upper bounds use `.99` style values (`[0, 9.99, 4]` then `[10, 19.99, 2]`), leaving the open interval `(9.99, 10)` undeclared. | Scores `0`. | Unreachable for integer-valued vitals, but reachable for any parameter a device reports with more than two decimal places. Both neighbouring bands may score above `0`. |
| B-02 | A value beyond the outermost declared bounds matches no band. | Scores `0`. | `oxygenDeliveryLpm` tops out at `[6, 20, 4]`, so a level device charted at 25 L/min scores `0` rather than `4`. A unit-confusion or transcription error reads as "normal". |
| B-03 | `scoreObservation` performs no numeric validation, unlike `deriveNonScoreEscalation` which throws on unknown `avpu`, `newSepsisSuspicion` and non-finite `temperature`. | `NaN` and `Infinity` score `0` silently. | `NaN` fails every `>=` / `<=` comparison, so a corrupt reading is silently absorbed into the total. |
| B-04 | The canonical spec records that capillary refill 2.01-2.99s has no defined score. | `scoreCrt` resolves the hole downwards to `0`. | A known specification hole is currently closed by implementation accident rather than by decision. |
| B-05 | `scoreOxygen` requires `LEVEL_DEVICES.has(device) && delivery`. | A level device with `oxygenDelivery: null` scores `0`. | A patient demonstrably receiving oxygen scores identically to one breathing air. Relates to `H-006` in [`SAFETY.md`](../SAFETY.md). |
| B-06 | An unrecognised `oxygenDevice` code is neither high-flow nor level. | Scores `0` silently, no error. | Inconsistent with the strict validation applied to other coded fields. A host mapping defect fails silently. |

### Options for resolution

These interact, so they should be decided together rather than piecemeal:

1. **Clamp to the nearest declared band.** Extreme values score as the most abnormal band. Keeps `pewsTotal` a plain number; masks genuine data errors.
2. **Throw on unmatched input.** Consistent with existing validation. Requires every host to supply clean data, and an uncaught throw in a rendering path is its own hazard.
3. **Return an explicit unscoreable marker.** Safest clinically, but changes the contract of `pewsTotal` / `scoreBreakdown` and therefore affects the chart, the FHIR adapter, escalation selection and `SAFETY.md`.

Option 3 overlaps substantially with **R53** ("make the missing BP explicit with its applicable reason") and with the validation contract already queued as `SC-011`. Recommend deciding it once, there, rather than separately here.

## Chart and contract findings (2026-12-02)

Found while building the ED preview. None has been fixed: each changes inpatient behaviour, so each needs a clinical decision first.

| ID | Finding | Current behaviour | Why it matters |
| --- | --- | --- | --- |
| B-07 | The inpatient scorer ignores recorded blood pressure reasons. [`data-model.md`](./data-model.md) documents `bloodPressureSystolic_skipReason: 'U4'` as scoring 4, and the inpatient chart prints the same codes. | A blood pressure skipped with `U4` scores `0`. Demo data and FHIR fixtures use other codes (`unable`, `procedure`). | Under-scores a child whose blood pressure could not be measured despite concern. Overlaps R53 and option 3 above. The ED scorer handles the reasons explicitly. |
| B-08 | The inpatient CRT cell colours 3 seconds orange and 4 seconds or more pink. | The scorer gives 2 points for any CRT of 3 seconds or more; CRT never scores 4. A non-integer such as 2.5 s shows orange but scores 0. | The chart shows a 4-point colour for a 2-point observation (H-004). The ED chart colours CRT from its scoring rule. |
| B-09 | Categorical and PEWS-row cells extend from an observation to the next one, and the window ends at the latest observation. | The latest observation's cell has zero width, so its score and labels overlap the right edge. | The current PEWS is hard to read in the PEWS row; the banner and footer still show it. Affects both charts. |

## Data-replacement finding (2026-12-04)

**B-10 - Previous patient remains visible after clearing or malformed input.** The element's early return for missing patient/non-array observations left an already rendered chart intact. Assigning `.data = null` also retained the old chart. Queued callbacks were guarded only by object identity, so reusing the same data object or reconnecting before stylesheet loading completed could run an obsolete render.

Fixed for `<ed-pews-chart>`: every `.data` assignment removes the previous DOM immediately, null is an explicit clear, malformed envelopes produce the existing error panel/event, and a render revision invalidates superseded callbacks. Regression evidence: [`test/ed-pews/ed-element-lifecycle.test.js`](../test/ed-pews/ed-element-lifecycle.test.js), plus browser checks with synthetic data. No scoring policy changed.

Fixed for inpatient `<npews-chart>` as well: data replacement clears the previous display immediately, `null` clears without an error, and malformed `.data` assignments or renderer exceptions replace the chart with an alert and emit `npews-chart-error`. Only the convenience setters accept valid partial input while staging a case. A render revision invalidates superseded callbacks. [`test/inpatient/npews-element-lifecycle.test.js`](../test/inpatient/npews-element-lifecycle.test.js) checks the element with DOM and renderer doubles. Chromium checks with synthetic data covered clearing, invalid input, recovery, and replacement or reconnection while styles were pending. Chart text and canvas output matched the prior version for all six valid inpatient demo scenarios at 1280px and 390px. No scoring policy changed. For an atomic patient switch, use `.data`: the convenience setters still merge with existing values. Both elements remain limited to one chart per document; broader lifecycle work remains open under R25-R27 and H-005.

### Follow-up to B-10: host identity

The one-chart limitation above applied to the original fix. A subsequent Chromium check showed that clearing visible data still left the last patient's name in the document title. [Decision D28](decisions.md) removes title writes and shared renderer state. Hosts remain responsible for their own patient context (H-005). See [integration checks](integration-progress.md#chart-isolation).

## Documentation discrepancies

Reconciled 16 December 2026. D-01 to D-03 refer to earlier roadmap wording. The [roadmap](roadmap.md) now distinguishes implementation work from outstanding external review (including R50). For D-04 to D-06 the [matrix](requirements-traceability.md) defines partial evidence, lists C1.1 under interoperability and cites a test for C8.2. The original findings below are retained for context. This does not close any clinical finding.

| ID | Finding |
| --- | --- |
| D-01 | [`roadmap.md`](./roadmap.md) records `Last reviewed: 2026-08-06`, but the uncommitted changes incorporate clinical review through 2026-08-11 and further review on 2026-08-21. |
| D-02 | The roadmap section heading `Doing Next - Settle The Chart UI` no longer matches the stated priority. The intro now names requirements traceability and fixtures as immediate, and `R54` has moved to Stage 5. Every item in the section is `[x]` except `R41` and `R50`. |
| D-03 | `R50` sits under "Doing Next" but is blocked externally on NHSE supplying authoritative RGB values ([issue #5](https://github.com/rcpch/digital-pews/issues/5)). It is not actionable by this team. |
| D-04 | [`requirements-traceability.md`](./requirements-traceability.md) marks `C8.6` and `C15.2` as `Partial`, which is not one of the five allocation states its own legend defines. |
| D-05 | `C1.1` is allocated twice in the traceability matrix, to two different buckets (observation entry/workflow, and interoperability/coding). |
| D-06 | The `C8.2` evidence cell reads `C17.11 below` rather than citing code or a test, unlike every other row. |

## Withdrawn

| ID | Finding | Outcome |
| --- | --- | --- |
| W-01 | Suspected that the `U3.5`, `U3.6` and `U3.11` "available by interaction" claims in the traceability matrix were unsubstantiated. | **Not a defect.** `attachTooltip` and `attachCategoricalTooltip` implement hover tooltips, `chart.js:11` cites `U3.5`/`U3.6` directly, and canvases carry `aria-label` text alternatives. Worth noting only that the tooltips are `mousemove`-driven with no keyboard/focus equivalent, so keyboard-only users depend on the `aria-label` — a point for `R14`, not a traceability error. |
