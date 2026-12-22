# Implementation notes

Clarifications of ambiguities discovered during implementation and testing; a living doc.

## Decisions and clarifications

<a id="RCPCH1.1"></a>
### U1.1 / RCPCH 1.1 — Accessible design

The SPOT NPEWS specification requires a colour-blindness friendly design, but does not prescribe exactly how to implement it. [GOV.UK accessibility guidance](https://www.gov.uk/service-manual/helping-people-to-use-your-service/understanding-wcag) points to [WCAG version 2.2](https://www.w3.org/TR/wcag/). This project follows WCAG 2.2 where it does not conflict with the purpose and standards surrounding PEWS. The colour-blind toggle has been removed pending evidenced recommendations for what an accessible mode should look like in a PEWS chart; see roadmap R14.

### RCPCH 1.1 — Time-window selection must not affect PEWS score display

The selected time window **must not** affect calculation or display of the PEWS score. The escalation banner and sticky footer must always use the globally latest observation set, not the latest observation visible in the current window. This was not stated in the earlier spec text and was a bug in an initial implementation.

The demo's observation playback does not add a historical-status mode to the component. Instead, the harness supplies only the selected observation and its preceding history, so the selected point is the latest observation in that explicitly labelled simulated dataset. Production consumers receive no playback control or API and continue to show status for the latest supplied observation.

### Reviewing observations

All rows use the same proportional time scale. The chart measures the space needed by neighbouring values and scores. When the selected window is too dense, a shared horizontal scroll area opens at the latest end. Earlier and Later move through recorded observations. The full interval remains scrollable, including gaps. Only the visible portion gets a Canvas backing store. The renderer uses one neighbouring reading on either side to clip continuing lines at the edges. A skip still breaks the line.

Categorical and PEWS boxes centre on the observation time and stop short of distant neighbours. This leaves space for the final reading (B-09) and avoids implying that a recorded state continued throughout a gap. The ED phase is labelled in each box. The solid separator precedes the first ongoing column so it cannot mask its blood pressure arrows. The time of the phase change still determines the blood pressure background.

Each parameter has one keyboard stop. Its slider selects a reading within the window. The readout gives the date, time and value or skip reason. It supplies both `aria-valuetext` and an accessible description because local Chromium exposed only the numeric index in the slider value. See the [controls](../docs/integration.md#review-a-reading). The PEWS row has a separate text alternative listing the window's totals and triggers. Assistive technology testing, colour-blindness support and formal contrast and target-size review remain open (H-008). Test the actual host's fonts, zoom, sticky regions and time zone. Very close timestamps can exceed the bounded scroll area.

### Respiratory distress and oxygen

The four severity rows follow page 1 of the [infant chart](../reference-sources/images/chart-0-11-months-1.png) and [5-12 years chart](../reference-sources/images/chart-5-12-years-1.png). U6.3 allows a labelled scale. A dot marks the recorded category. A skipped value has a dashed column and a dash, and an unsupported category has a question mark. Neither gets a dot on None. Individual clinical signs cannot be inferred from a category.

The paper oxygen grid pairs separate scales. Multiplying flow by five put 1 L/min in the white percentage band even though nasal prongs at that flow score 1. The renderer now positions each value between adjacent ticks of its own scale. For example, 1 L/min (cross) and 28% (dot) share a grid line. They are different quantities. The trend breaks when the unit changes, on room air and on a skip. The device box uses the scorer's oxygen contribution, so an override can differ from the underlying delivery band.

The digital axes use the active profile's [configured band boundaries](npews-scoring-tables.generated.md), including 16%, 0.01 L/min and the upper flow limit of 20 L/min. The paper chart prints `<21%` and `<0.01` at the lower edge and labels flow up to 15 L/min. The extra numeric ticks make the configured range explicit. This interpretation, very low support levels and high-flow display need clinical review. No threshold, device rule or escalation level was changed. See the [scoring notes](npews-scoring.md#implementer-notes) and [open findings](bug-log.md).

### RCPCH 1.2 - Reference chart colours

NHSE has advised that Human Factors research informed the NPEWS colours, but the project does not yet have an authoritative written specification of their RGB values or screen colour-space intent. PDF rendering is not normative: print-oriented colours can be converted differently by PDF renderer, browser, operating system, output intent, and colour profile. [Issue #5](https://github.com/rcpch/digital-pews/issues/5) requests the requisite values and supporting governance from NHSE.

On 2026-08-07, Poppler rendering of the supplied PDFs and the repository reference PNGs produced yellow `#fffa99`, orange `#fbc07b`, and pink `#fabfda`. A screenshot of the same PDF rendered on the web produced the lighter yellow `#fff8ae`, orange `#fcc88e`, and pink `#f9cbd7`; white remained `#ffffff`. Because this component is viewed in a browser, it uses the web-rendered screenshot values as an explicitly interim screen approximation. These values are not represented as NHSE-approved RGB values and must be replaced or confirmed when NHSE supplies the normative specification.

## Visual verification checklist

Use this as a manual QA checklist when comparing the rendered chart with the PDF/image references. See `README.md` for how to run the chart and demonstration harness; keep the current render beside the reference image, especially `reference-sources/images/chart-5-12-years-1.png`.

### Header and patient context

- [ ] The toolbar identifies the visible chart age band; a boundary-crossing view shows both age-band codes in chronological order.
- [ ] DOB matches the supplied calendar date. Age at last observation includes the correct date and stays fixed while reviewing history.
- [ ] The combined patient-identification and current-escalation status remains sticky while scrolling.

### Chart layout and sidebars

- [ ] All chart rows rendered by `chart/chart.js` are visible and can be compared against the PDF row order: Respiratory Rate, Respiratory Distress, O₂ Saturation, O₂ Delivery / Respiratory Support, Heart Rate, Blood Pressure, Capillary Refill Time, AVPU / Neurological, Temperature.
- [ ] Parameter panels are stacked vertically with no visible gaps between panels.
- [ ] Respiratory Distress shows Severe, Moderate, Mild and None in that order from the top. Missing and unknown values remain distinct from None.
- [ ] Capillary Refill Time and AVPU / Neurological show individual boxes aligned with the PEWS row, including the final reading.
- [ ] Categorical sidebar entries remain compact and align to their panel heights.
- [ ] The left section sidebar uses NHS navy for section labels and vertical text.
- [ ] The parameter sidebar uses NHS blue, with parameter names, units and descriptions aligned to the matching canvas rows.
- [ ] A single shared legend appears above the charts; per-panel legends are absent.
- [ ] Chart border/frame treatment is checked against the PDF reference.

### Axes, gridlines and time spacing

- [ ] Y-axis ranges match the 5–12 years reference: RR 0–60 step 10; HR 40–180 step 20; BP 40–160 step 20; O₂ Saturation 80–100 step 5; Temperature 35–41 step 1.
- [ ] Y-axis labels sit outside the plot area on the left.
- [ ] Oxygen percentage dots use the left axis and flow crosses use the right. Check the shared grid lines at 30% / 2 L/min and 50% / 6 L/min, the separate device box colours and explicit Air entries.
- [ ] Subtle horizontal gridlines appear at y-axis ticks.
- [ ] Prominent vertical gridlines create the observation/time column structure and align across numeric rows, categorical rows, the PEWS row and the time axis.
- [ ] Numeric scoring bands finish immediately below the minimum-axis label and marker clearance, without a large blank strip at the bottom of each canvas.
- [ ] The time axis shows clock times in `HH:MM` format.
- [ ] Time spacing is proportional to timestamps, not forced into equal-width columns.

### PEWS bands and plotted observations

- [ ] PEWS band colours match the interim web-rendered screenshot values: `--band-white` `#ffffff`, `--band-yellow` `#fff8ae`, `--band-orange` `#fcc88e`, `--band-pink` `#f9cbd7`; authoritative NHSE RGB values remain open under issue #5.
- [ ] Accessible rendering meets WCAG 2.2 AA contrast and target-size requirements without changing the mandated default palette.
- [ ] 5-12 years RR thresholds match the reference: pink 0-9 and 50+; orange 10-14 and 40-49; yellow 15-19 and 25-39; white 20-24 breaths/min.
- [ ] 5–12 years HR thresholds match the reference: pink 0–59 and 160+; orange 60–69 and 140–159; yellow 70–79 and 120–139; white 80–119 bpm.
- [ ] Observation dots and trend lines are visible at the correct plotted positions.
- [ ] Trend lines break over skipped observations.
- [ ] O₂ Delivery trend lines break when modality changes between percentage and L/min.
- [ ] Blood pressure renders as small open inward-pointing systolic/diastolic arrows at the exact values, joined by a vertical line, rather than an ordinary trend line.
- [ ] Hover, tap and keyboard inspection give the same timestamp and value or skip reason. Labels never obscure adjacent marks. Escape dismisses the readout.
- [ ] At narrow widths and fractional zoom, check Earlier and Later, focus visibility, first and last readings, clipping and alignment while scrolling.

### PEWS row, escalation and controls

- [ ] PEWS Total row appears at the bottom of the chart grid and aligns with observation columns.
- [ ] PEWS scores in the row match the scorer output for each observation.
- [ ] PEWS row cell colours match the escalation level for the observation.
- [ ] Escalation banner appears when an escalation level exists.
- [ ] Escalation banner displays the correct level, PEWS score, action text and colour.
- [ ] Time-window selectors do not change the banner or sticky-footer score; both use the globally latest observation set.
- [ ] Every time-window selector works and the active window remains clear after component updates.
- [ ] Landscape, portrait and mobile layouts remain visually coherent.
