// SPDX-FileCopyrightText: 2026 The Royal College of Paediatrics and Child Health
// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   RCPCH NPEWS Chart Engine - chart.js
   ES module. No build step required beyond native ESM.

   Responsibilities:
   - Render band-box backgrounds on canvas
   - Plot observation dots at exact y positions within bands (U3.14)
   - Draw trend lines between consecutive non-skipped observations (U3.13)
   - Break lines at skipped observations (U3.10) and O2 modality changes (U9.7)
   - Y-axis: highest value at top, lowest at bottom (U3.7)
   - Show exact values on hover (U3.5 / U3.6)
   - Select fixed clinically useful time windows ending at the latest observation
   - Compute the PEWS score for every observation via the scorer (single
     source of truth) and select the age band per observation from the
     patient's date of birth, joining charts seamlessly across a birthday.
   ============================================================ */

import { AGE_BANDS, ESCALATION_META } from './npews-scoring-config.js';
import { scoreObservationsForPatient } from './npews-scorer.js';
import { resolveAgeBand, ageBandSegments, completedYears } from './age-band.js';
import { escalationStatusLabel } from './escalation-presentation.js';
import { CHART_VERSION } from './version.js';

// ---- Clinical profile ----------------------------------------
//
// The engine renders one clinical profile at a time. The inpatient NPEWS
// profile is the default, so existing hosts are unchanged. Another profile
// (ED-PEWS, chart/ed-pews-profile.js) supplies its own age bands, scorer,
// escalation metadata and optional presentation hooks via render({ profile }).
// An absent hook keeps the inpatient behaviour.
const INPATIENT_PROFILE = Object.freeze({
  id: 'npews',
  ageBands: AGE_BANDS,
  ageBandBounds: undefined, // age-band.js defaults to the inpatient bounds
  escalationMeta: ESCALATION_META,
  scoreObservations: scoreObservationsForPatient,
});

let _profile = INPATIENT_PROFILE;

// ---- Plot geometry -----------------------------------------
// Horizontal padding inside every chart canvas. These are deliberately
// uniform across the numeric rows, the categorical rows, the PEWS row and
// the time axis so vertical grid lines and observation columns align
// exactly down the whole chart. Defined once here rather than re-declared
// in each render function, so the rows cannot drift apart.
const PAD_LEFT  = 55;
const PAD_RIGHT = 50;

// ---- Module-level data references --------------------------
//
// These are set by init() and used by all rendering functions.
// When loaded as a module from index.html, init() falls back to the window
// globals PATIENT / OBSERVATIONS (set by demo-data.js) and the imported
// AGE_BANDS. Stories and other callers pass data directly:
// NPEWSChart.init(patient, observations, ageBands).
//
// _scored mirrors _observations with computed { ageBand, pewsTotal,
// escalationLevel } added. _segments is the current view window split into
// contiguous age-band segments (for boundary-crossing backgrounds).

let _patient, _observations, _ageBands, _scored, _segments;
// Assessment-phase changes (ED-PEWS). Always empty for inpatient observations,
// which carry no phase.
let _phaseBoundaries = [];

// Presentation options set by the host through the Web Component's
// .options property. These are visual controls, not clinical data.
let _chartOptions = {
  showValues: true,
};

// ---- Colour helpers ----------------------------------------

// Returns the resolved value of a CSS custom property.
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// Returns the chart font stack from --font, for use in ctx.font assignments.
// Canvas ctx.font doesn't read CSS variables directly, so we resolve it here.
function chartFont(size, weight) {
  const stack = cssVar('--font') || "Lato, 'Noto Sans', Arial, 'Liberation Sans', sans-serif";
  return weight ? `${weight} ${size} ${stack}` : `${size} ${stack}`;
}

function getBandColour(bandName) {
  const s = getComputedStyle(document.documentElement);
  return {
    white:  s.getPropertyValue('--band-white').trim()  || '#ffffff',
    yellow: s.getPropertyValue('--band-yellow').trim() || '#fff8ae',
    orange: s.getPropertyValue('--band-orange').trim() || '#fcc88e',
    pink:   s.getPropertyValue('--band-pink').trim()   || '#f9cbd7',
  }[bandName] || '#ffffff';
}

// ---- Time helpers ------------------------------------------

function parseTs(ts) { return new Date(ts).getTime(); }

function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function fmtDateTime(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' +
    d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ---- Y-axis math -------------------------------------------

// Map a value to a pixel y position.
// yMin = bottom of chart, yMax = top of chart (highest value at top per U3.7)
function valueToY(value, yMin, yMax, chartHeight, paddingTop, paddingBottom) {
  const drawH = chartHeight - paddingTop - paddingBottom;
  const frac = (value - yMin) / (yMax - yMin);        // 0 = bottom, 1 = top
  return paddingTop + drawH * (1 - frac);              // canvas y is inverted
}

// ---- Band box drawing --------------------------------------

function drawBands(ctx, bands, yMin, yMax, x0, x1, chartHeight, padTop, padBot) {
  bands.forEach(band => {
    const bandMin = Math.max(band.min, yMin);
    const bandMax = Math.min(band.max, yMax);
    if (bandMin >= bandMax) return;

    const yTop = valueToY(bandMax, yMin, yMax, chartHeight, padTop, padBot);
    const yBot = valueToY(bandMin, yMin, yMax, chartHeight, padTop, padBot);

    ctx.fillStyle = getBandColour(band.color);
    ctx.fillRect(x0, yTop, x1 - x0, yBot - yTop);

    // Faint band border
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(x0, yTop, x1 - x0, yBot - yTop);
  });
}

// Draw a subtle dashed vertical divider at each internal age-band boundary
// (birthday) so the seam between the two charts is visible while they remain
// joined. `segs` are the per-row band segments; boundaries are the interior
// segment starts.
function drawAgeBandBoundaries(ctx, segs, tsToX, clampX, x0, x1, chartHeight, padTop, padBot) {
  if (!segs || segs.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(11,12,12,0.45)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  for (let i = 1; i < segs.length; i++) {
    if (segs[i].startKind === 'phase') continue; // drawn by drawPhaseDividers
    const x = clampX(tsToX(segs[i].startTs));
    if (x <= x0 || x >= x1) continue;
    ctx.beginPath();
    ctx.moveTo(x, padTop);
    ctx.lineTo(x, chartHeight - padBot);
    ctx.stroke();
  }
  ctx.restore();
}

// Solid divider where the assessment phase changes (ED-PEWS triage to ongoing
// observations), echoing the bar between the two sections of the paper chart.
// No-op when there are no phase changes.
function drawPhaseDividers(ctx, tsToX, x0, x1, top, bottom) {
  if (!_phaseBoundaries.length) return;
  ctx.save();
  ctx.strokeStyle = '#0b0c0c';
  ctx.lineWidth = 3;
  ctx.setLineDash([]);
  for (const boundary of _phaseBoundaries) {
    const x = tsToX(boundary.ts);
    if (x <= x0 || x >= x1) continue;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  ctx.restore();
}

// Stroke review boxes (ED-PEWS triage blood pressure red boxes) within each
// segment's time span. Segments without zones draw nothing.
function drawSegmentZones(ctx, segs, tsToX, clampX, yMin, yMax, chartHeight, padTop, padBot) {
  segs.forEach(seg => {
    if (!seg.zones || !seg.zones.length) return;
    const x0 = clampX(tsToX(seg.startTs));
    const x1 = clampX(tsToX(seg.endTs));
    if (x1 - x0 < 4) return;
    seg.zones.forEach(zone => {
      const lo = Math.max(zone.min, yMin);
      const hi = Math.min(zone.max, yMax);
      if (lo >= hi) return;
      const yTop = valueToY(hi, yMin, yMax, chartHeight, padTop, padBot);
      const yBot = valueToY(lo, yMin, yMax, chartHeight, padTop, padBot);
      ctx.save();
      ctx.strokeStyle = zone.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 1, yTop, x1 - x0 - 2, yBot - yTop);
      ctx.restore();
    });
  });
}

// ---- Grid lines & y-axis labels ----------------------------
function drawYAxis(ctx, yMin, yMax, step, chartHeight, padTop, padBot, padLeft, padRight, rightLabels) {
  ctx.save();
  ctx.font = chartFont('11px');
  ctx.fillStyle = '#505a5f';
  ctx.textBaseline = 'middle';

  // Draw finer grid lines at every integer value (lighter)
  for (let v = Math.ceil(yMin); v <= yMax; v++) {
    const y = valueToY(v, yMin, yMax, chartHeight, padTop, padBot);
    ctx.strokeStyle = 'rgba(0,0,0,0.05)'; // very light grey
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(ctx.canvas.width - padRight, y);
    ctx.stroke();
  }

  // Draw labeled ticks at step intervals (darker)
  ctx.textAlign = 'right';
  for (let v = yMin; v <= yMax; v += step) {
    const y = valueToY(v, yMin, yMax, chartHeight, padTop, padBot);
    // Darker grid line for labeled ticks
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(ctx.canvas.width - padRight, y);
    ctx.stroke();
    // Left label - positioned further left to be clearly outside chart area
    ctx.fillText(String(v), padLeft - 8, y);
  }
  
  // Draw right-side labels if provided
  if (rightLabels && rightLabels.length > 0) {
    ctx.textAlign = 'left';
    rightLabels.forEach(labelConfig => {
      const y = valueToY(labelConfig.value, yMin, yMax, chartHeight, padTop, padBot);
      ctx.fillText(labelConfig.label, ctx.canvas.width - padRight + 8, y);
    });
  }
  
  ctx.restore();
}

// ---- Temperature zone overlays -----------------------------
//
// Draws coloured border rectangles over the hot/cold zones on a temperature
// chart, matching the red/blue boxes on the NHS NPEWS paper form.
//
// overlays: array of { min, max, color, edgeLabel }
//   min/max are data values (°C). color is the stroke colour for the box.
//   edgeLabel (optional): text to show at the chart extremity instead of the
//   axis value (e.g. ">39" at the top of the red box, "<34.5" at the bottom
//   of the blue box).
//
// Call AFTER drawYAxis so the coloured labels paint on top of the grey ones.

function drawTemperatureOverlays(ctx, overlays, yMin, yMax, chartHeight, padTop, padBot, padLeft, padRight) {
  if (!overlays || overlays.length === 0) return;

  const W = ctx.canvas.width / (window.devicePixelRatio || 1);
  const drawW = W - padLeft - padRight;

  overlays.forEach(ov => {
    const zoneMin = Math.max(ov.min, yMin);
    const zoneMax = Math.min(ov.max, yMax);
    if (zoneMin >= zoneMax) return;

    const yTop = valueToY(zoneMax, yMin, yMax, chartHeight, padTop, padBot);
    const yBot = valueToY(zoneMin, yMin, yMax, chartHeight, padTop, padBot);

    // Coloured border rectangle - stroke only, no fill
    ctx.save();
    ctx.strokeStyle = ov.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(padLeft, yTop, drawW, yBot - yTop);
    ctx.restore();

    // Recolour the boundary tick labels and the edge label in the zone colour.
    ctx.save();
    ctx.font = chartFont('11px');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    function paintLabel(text, yValue) {
      const y = valueToY(yValue, yMin, yMax, chartHeight, padTop, padBot);
      // White knockout over the grey label already drawn, then coloured text
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, padLeft - 4, y);
      ctx.fillStyle = ov.color;
      ctx.fillText(text, padLeft - 8, y);
    }

    // Colour the bottom boundary tick (ov.min, clamped to yMin)
    if (ov.min > yMin) {
      paintLabel(String(ov.min % 1 === 0 ? Math.round(ov.min) : ov.min), ov.min);
    }

    // Colour the top boundary tick (ov.max, clamped to yMax)
    if (ov.max < yMax) {
      paintLabel(String(ov.max % 1 === 0 ? Math.round(ov.max) : ov.max), ov.max);
    }

    // Edge label at chart top (when zone extends to/beyond yMax)
    if (ov.max >= yMax && ov.edgeLabel) {
      paintLabel(ov.edgeLabel, yMax);
    }

    // Edge label at chart bottom (when zone extends to/below yMin)
    if (ov.min <= yMin && ov.edgeLabel) {
      paintLabel(ov.edgeLabel, yMin);
    }

    ctx.restore();
  });
}

// ---- Hour grid helpers -------------------------------------

// Returns an array of ms timestamps for each whole hour within [viewStart, viewEnd].
// Used to drive fixed grid lines and the time axis, independent of observations.
function hourTicks(viewStart, viewEnd) {
  const ticks = [];
  // Start at the first whole hour at or after viewStart
  const d = new Date(viewStart);
  d.setMinutes(0, 0, 0);
  if (d.getTime() < viewStart) d.setHours(d.getHours() + 1);
  while (d.getTime() <= viewEnd) {
    ticks.push(d.getTime());
    d.setHours(d.getHours() + 1);
  }
  return ticks;
}

// ---- X-axis (time) labels ----------------------------------

// Draws vertical grid lines at fixed hourly positions across the full canvas height.
// xPositions: array of pixel x values for each hourly tick.
function drawXAxis(ctx, xPositions, chartHeight) {
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;

  xPositions.forEach(x => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, chartHeight);
    ctx.stroke();
  });
  ctx.restore();
}

// ---- Skip marker (dashed vertical line) --------------------

function drawSkipMarker(ctx, x, padTop, chartHeight, padBot) {
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = '#b1b4b6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, padTop);
  ctx.lineTo(x, chartHeight - padBot);
  ctx.stroke();
  ctx.restore();
}

// ---- Trend line & dots -------------------------------------

// segments: array of arrays of {x, y} points. Each sub-array is a continuous segment.
function drawTrendLine(ctx, segments) {
  ctx.save();
  ctx.strokeStyle = cssVar('--chart-line') || '#0b0c0c';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  segments.forEach(seg => {
    if (seg.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(seg[0].x, seg[0].y);
    for (let i = 1; i < seg.length; i++) {
      ctx.lineTo(seg[i].x, seg[i].y);
    }
    ctx.stroke();
  });
  ctx.restore();
}

function drawDots(ctx, points) {
  // points: [{x, y, skipped}]
  points.forEach(p => {
    if (p.skipped) return;
    ctx.save();
    ctx.fillStyle = cssVar('--chart-dot') || '#0b0c0c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

// ---- Blood pressure special rendering (U11.5) --------------
// Draws open inward-pointing arrows at the exact systolic and diastolic values.

function drawBPPoints(ctx, bpPoints) {
  // bpPoints: [{x, ySys, yDia}]
  bpPoints.forEach(p => {
    ctx.save();
    const arrowHalfWidth = 4;
    const arrowDepth = 3;
    ctx.strokeStyle = cssVar('--chart-line') || '#0b0c0c';
    ctx.lineWidth = 1.5;

    // Vertical join line
    ctx.beginPath();
    ctx.moveTo(p.x, p.ySys);
    ctx.lineTo(p.x, p.yDia);
    ctx.stroke();

    // Systolic: open arrow points down towards the diastolic value.
    ctx.beginPath();
    ctx.moveTo(p.x - arrowHalfWidth, p.ySys - arrowDepth);
    ctx.lineTo(p.x, p.ySys);
    ctx.lineTo(p.x + arrowHalfWidth, p.ySys - arrowDepth);
    ctx.stroke();

    // Diastolic: open arrow points up towards the systolic value.
    ctx.beginPath();
    ctx.moveTo(p.x - arrowHalfWidth, p.yDia + arrowDepth);
    ctx.lineTo(p.x, p.yDia);
    ctx.lineTo(p.x + arrowHalfWidth, p.yDia + arrowDepth);
    ctx.stroke();

    ctx.restore();
  });
}

// Systolic arrow alone, for a reading recorded without a diastolic value.
function drawSystolicArrow(ctx, x, ySys) {
  ctx.save();
  ctx.strokeStyle = cssVar('--chart-line') || '#0b0c0c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 4, ySys - 3);
  ctx.lineTo(x, ySys);
  ctx.lineTo(x + 4, ySys - 3);
  ctx.stroke();
  ctx.restore();
}

// A recorded reason for not measuring blood pressure, drawn as a boxed label
// on a dashed column so it reads as a deliberate entry, not a skipped value.
function drawDerogationLabel(ctx, x, chartHeight, padTop, padBot, lines) {
  const yMid = padTop + (chartHeight - padTop - padBot) / 2;
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = '#505a5f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, padTop);
  ctx.lineTo(x, chartHeight - padBot);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = chartFont('10px', 'bold');
  const width = Math.max(...lines.map(line => ctx.measureText(line.text).width)) + 8;
  const height = lines.length * 12 + 4;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - width / 2, yMid - height / 2, width, height);
  ctx.strokeStyle = '#0b0c0c';
  ctx.strokeRect(x - width / 2, yMid - height / 2, width, height);
  lines.forEach((line, i) => {
    ctx.font = chartFont(i === 0 ? '10px' : '9px', i === 0 ? 'bold' : null);
    ctx.fillStyle = line.color || '#0b0c0c';
    ctx.fillText(line.text, x, yMid - height / 2 + 8 + i * 12);
  });
  ctx.restore();
}

// Blood pressure where a reason for not measuring can be recorded (ED-PEWS):
// systolic alone is allowed, a recorded reason replaces the reading, and a
// missing reading with no reason is a skip.
function drawRecordedBloodPressure(ctx, inView, field, derogationLines, yMin, yMax, chartHeight, padTop, padBot, tsToX) {
  inView.forEach(o => {
    const x = tsToX(o.timestamp);
    const sys = o[field];
    const dia = o.bloodPressureDiastolic;
    if (sys != null) {
      const ySys = valueToY(sys, yMin, yMax, chartHeight, padTop, padBot);
      if (dia != null) drawBPPoints(ctx, [{ x, ySys, yDia: valueToY(dia, yMin, yMax, chartHeight, padTop, padBot) }]);
      else drawSystolicArrow(ctx, x, ySys);
      return;
    }
    const lines = derogationLines(o);
    if (lines) drawDerogationLabel(ctx, x, chartHeight, padTop, padBot, lines);
    else drawSkipMarker(ctx, x, padTop, chartHeight, padBot);
  });
}

// ---- Value labels (always visible per U3.5) ----------------

function drawValueLabels(ctx, points, unit) {
  ctx.save();
  ctx.font = chartFont('10px', 'bold');
  ctx.fillStyle = '#0b0c0c';
  ctx.textAlign = 'center';

  points.forEach(p => {
    if (p.skipped || p.value == null) return;
    const label = unit === '°C' ? p.value.toFixed(1) : String(p.value);
    // Draw small white box behind label
    const metrics = ctx.measureText(label);
    const lw = metrics.width + 4;
    const lh = 13;
    const lx = p.x - lw / 2;
    const ly = p.y - 18;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.fillStyle = '#0b0c0c';
    ctx.fillText(label, p.x, ly + 10);
  });
  ctx.restore();
}

// ---- Categorical row rendering -----------------------------
// Renders a thin row of coloured cells with text labels at each observation time.
// Used for: Respiratory Distress, AVPU, CRT

/**
 * renderCategoricalRow(canvas, config)
 * config: {
 *   observations: array
 *   getCell: fn(obs) => { label, color, textColor } | null
 *   viewStart, viewEnd
 * }
 */
function renderCategoricalRow(canvas, config) {
  const { observations, getCell, viewStart, viewEnd } = config;

  const dpr = window.devicePixelRatio || 1;
  const W = canvas.offsetWidth || 800;
  const H = canvas.offsetHeight || 30;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const drawW = W - PAD_LEFT - PAD_RIGHT;
  const range = viewEnd - viewStart;

  function tsToX(ts) {
    return PAD_LEFT + ((parseTs(ts) - viewStart) / range) * drawW;
  }

  const inView = observations.filter(o => {
    const t = parseTs(o.timestamp);
    return t >= viewStart && t <= viewEnd;
  });

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(PAD_LEFT, 0, drawW, H);

  // Draw cells between consecutive observation columns
  inView.forEach((o, i) => {
    const cell = getCell(o, i, inView);
    const x = tsToX(o.timestamp);
    const nextObs = inView[i + 1];
    const xEnd = nextObs ? tsToX(nextObs.timestamp) : W - PAD_RIGHT;
    const cellW = xEnd - x;

    // Background fill
    ctx.fillStyle = (cell && cell.color) ? cell.color : '#ffffff';
    ctx.fillRect(x, 1, cellW - 1, H - 2);

    // Label centred in cell
    if (cell && cell.label) {
      ctx.save();
      ctx.font = chartFont('10px', 'bold');
      ctx.fillStyle = cell.textColor || '#0b0c0c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cell.label, x + cellW / 2, H / 2);
      ctx.restore();
    }
  });

  // Vertical grid lines at fixed hourly positions
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  hourTicks(viewStart, viewEnd).forEach(t => {
    const x = PAD_LEFT + ((t - viewStart) / range) * drawW;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  });

  drawPhaseDividers(ctx, tsToX, PAD_LEFT, W - PAD_RIGHT, 0, H);

  // Border around draw area
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 0.75;
  ctx.strokeRect(PAD_LEFT, 0.5, drawW, H - 1);
}

// ---- Main chart render function ----------------------------

/**
 * renderChart(canvas, config)
 *
 * config: {
 *   observations: OBSERVATIONS array (from demo-data.js)
 *   field: string - which field to chart (e.g. 'respiratoryRate')
 *   bandSegments: array of { ageBand, bands, startTs, endTs } - scoring-band
 *     backgrounds segmented in time so colour zones switch at each age-band
 *     boundary (birthday) while the y-scale stays unified
 *   yMin, yMax, step: unified axis range across the spanned age bands
 *   unit: string for label
 *   viewStart: timestamp ms - left edge
 *   viewEnd:   timestamp ms - right edge
 *   bpMode: bool - if true, use BP special rendering
 *   isO2Delivery: bool - handle % / L/min modality breaks
 *   rightLabels: array - optional right Y-axis labels [{value, label}, ...]
 * }
 */
function renderChart(canvas, config) {
  const {
    observations, field, bandSegments, yMin, yMax, step, unit,
    viewStart, viewEnd, bpMode, isO2Delivery,
  } = config;

  const dpr = window.devicePixelRatio || 1;
  const W = canvas.offsetWidth || 800;
  const H = canvas.offsetHeight || 140;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const PAD_TOP    = 10;
  const PAD_BOTTOM = 8;

  const drawW = W - PAD_LEFT - PAD_RIGHT;

  // X positions
  const range = viewEnd - viewStart;
  function tsToX(ts) {
    return PAD_LEFT + ((parseTs(ts) - viewStart) / range) * drawW;
  }
  const clampX = (x) => Math.max(PAD_LEFT, Math.min(W - PAD_RIGHT, x));

  // Draw band backgrounds, segmented in time so the colour zones switch at each
  // age-band boundary (birthday) while the y-scale stays unified.
  const segs = (bandSegments && bandSegments.length)
    ? bandSegments
    : [{ bands: config.bands || [], startTs: viewStart, endTs: viewEnd }];
  segs.forEach(seg => {
    const x0 = clampX(tsToX(seg.startTs));
    const x1 = clampX(tsToX(seg.endTs));
    if (x1 > x0) drawBands(ctx, seg.bands, yMin, yMax, x0, x1, H, PAD_TOP, PAD_BOTTOM);
  });

  // Filter and sort observations within view window
  const inView = observations.filter(o => {
    const t = parseTs(o.timestamp);
    return t >= viewStart && t <= viewEnd;
  });

  if (inView.length === 0) {
    drawAgeBandBoundaries(ctx, segs, tsToX, clampX, PAD_LEFT, W - PAD_RIGHT, H, PAD_TOP, PAD_BOTTOM);
    ctx.fillStyle = '#505a5f';
    ctx.font = chartFont('12px');
    ctx.fillText('No observations in range', PAD_LEFT + 8, H / 2);
    return;
  }

  // Grid + y-axis
  drawYAxis(ctx, yMin, yMax, step, H, PAD_TOP, PAD_BOTTOM, PAD_LEFT, PAD_RIGHT, config.rightLabels);

  // Temperature zone overlays (red hot box, blue cold box) - drawn after y-axis so labels sit on top
  if (config.tempOverlays) {
    drawTemperatureOverlays(ctx, config.tempOverlays, yMin, yMax, H, PAD_TOP, PAD_BOTTOM, PAD_LEFT, PAD_RIGHT);
  }

  // X axis grid lines at fixed hourly positions
  const ticks = hourTicks(viewStart, viewEnd);
  const hourXPositions = ticks.map(t => PAD_LEFT + ((t - viewStart) / range) * drawW);
  drawXAxis(ctx, hourXPositions, H);

  // Age-band boundary dividers (birthday crossings) — drawn under the data.
  drawAgeBandBoundaries(ctx, segs, tsToX, clampX, PAD_LEFT, W - PAD_RIGHT, H, PAD_TOP, PAD_BOTTOM);
  drawSegmentZones(ctx, segs, tsToX, clampX, yMin, yMax, H, PAD_TOP, PAD_BOTTOM);
  drawPhaseDividers(ctx, tsToX, PAD_LEFT, W - PAD_RIGHT, 0, H);

  if (bpMode && config.derogationLines) {
    drawRecordedBloodPressure(ctx, inView, field, config.derogationLines, yMin, yMax, H, PAD_TOP, PAD_BOTTOM, tsToX);
    return;
  }

  if (bpMode) {
    // Blood pressure: no horizontal trend lines (U11.7), draw inward arrows
    const bpPoints = [];
    inView.forEach(o => {
      const sys = o[field];        // bloodPressureSystolic
      const dia = o.bloodPressureDiastolic;
      if (sys == null || dia == null) {
        drawSkipMarker(ctx, tsToX(o.timestamp), PAD_TOP, H, PAD_BOTTOM);
        return;
      }
      bpPoints.push({
        x:    tsToX(o.timestamp),
        ySys: valueToY(sys, yMin, yMax, H, PAD_TOP, PAD_BOTTOM),
        yDia: valueToY(dia, yMin, yMax, H, PAD_TOP, PAD_BOTTOM),
      });
    });
    drawBPPoints(ctx, bpPoints);
    return;
  }

  if (isO2Delivery) {
    // Group into segments, breaking on modality change (U9.7) or skip
    const segments = [];
    let current = [];

    inView.forEach(o => {
      const delivery = o.oxygenDelivery;
      const x = tsToX(o.timestamp);

      if (delivery == null) {
        if (current.length) segments.push(current);
        current = [];
        drawSkipMarker(ctx, x, PAD_TOP, H, PAD_BOTTOM);
        return;
      }

      // Normalise value to a common scale for charting.
      // We plot both % and L/min on the same axis (0-100 range).
      // L/min values are scaled up by *5 so 20 L/min ~ 100% visually - this is a
      // purely display approximation since the two units aren't directly comparable.
      // A break in the line signals the modality change.
      const prevO2 = current.length > 0 ? inView[inView.indexOf(o) - 1]?.oxygenDelivery : null;
      if (prevO2 && prevO2.unit !== delivery.unit) {
        // Modality change - break the line
        if (current.length) segments.push(current);
        current = [];
      }

      const displayVal = delivery.unit === 'L/min' ? delivery.value * 5 : delivery.value;
      current.push({ x, y: valueToY(displayVal, yMin, yMax, H, PAD_TOP, PAD_BOTTOM), value: delivery.value, unit: delivery.unit });
    });
    if (current.length) segments.push(current);

    drawTrendLine(ctx, segments);
    segments.flat().forEach(p => {
      ctx.save();
      ctx.fillStyle = cssVar('--chart-dot') || '#0b0c0c';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    {
      ctx.save();
      ctx.font = chartFont('10px', 'bold');
      ctx.textAlign = 'center';
      segments.flat().forEach(p => {
        const label = `${p.value}${p.unit === 'L/min' ? 'L' : '%'}`;
        const metrics = ctx.measureText(label);
        const lw = metrics.width + 4;
        const lh = 13;
        const lx = p.x - lw / 2;
        const ly = p.y - 18;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(lx, ly, lw, lh);
        ctx.fillStyle = '#0b0c0c';
        ctx.fillText(label, p.x, ly + 10);
      });
      ctx.restore();
    }
    return;
  }

  // Standard numeric chart
  const segments = [];
  let current = [];
  const allPoints = [];

  inView.forEach(o => {
    const value = o[field];
    const x = tsToX(o.timestamp);

    if (value == null) {
      if (current.length) { segments.push(current); current = []; }
      allPoints.push({ x, y: 0, skipped: true, value: null });
      drawSkipMarker(ctx, x, PAD_TOP, H, PAD_BOTTOM);
      return;
    }

    const y = valueToY(value, yMin, yMax, H, PAD_TOP, PAD_BOTTOM);
    current.push({ x, y });
    allPoints.push({ x, y, skipped: false, value });
  });
  if (current.length) segments.push(current);

  drawTrendLine(ctx, segments);
  drawDots(ctx, allPoints);
  if (_chartOptions.showValues !== false) drawValueLabels(ctx, allPoints, unit);
}

// ---- State & view controls ---------------------------------

let viewState = {
  // ms timestamps for visible window
  start: null,
  end:   null,
};
let activeTimeWindowHours = 24;

// ---- Layout helpers ----------------------------------------

const LAYOUT_CHART_HEIGHTS = {
  landscape: 140,
  portrait:   90,
  mobile:     70,
};

function getLayout() {
  return document.body.dataset.layout || 'landscape';
}

function getChartHeight() {
  return LAYOUT_CHART_HEIGHTS[getLayout()] ?? 140;
}

const LAYOUT_CATEGORICAL_HEIGHTS = {
  landscape: 28,
  portrait:  24,
  mobile:    20,
};

function getCategoricalHeight() {
  return LAYOUT_CATEGORICAL_HEIGHTS[getLayout()] ?? 28;
}

function computeDefaultView(observations) {
  return computeTimeWindow(observations, activeTimeWindowHours);
}

function computeTimeWindow(observations, hours) {
  const times = observations.map(o => parseTs(o.timestamp)).filter(Number.isFinite);
  const end = times.length ? Math.max(...times) : Date.now();
  return { start: end - hours * 60 * 60 * 1000, end };
}

function applyTimeWindow(hours, observations) {
  activeTimeWindowHours = hours;
  const window = computeTimeWindow(observations, hours);
  viewState.start = window.start;
  viewState.end = window.end;
}

// ---- Categorical row cell definitions ----------------------

function getRespiratoryDistressCell(obs) {
  const v = obs.respiratoryDistress;
  if (v == null) return { label: '—', color: '#f0f0f0', textColor: '#888' };
  const map = {
    none:     { label: 'None',     color: getBandColour('white'),  textColor: '#0b0c0c' },
    mild:     { label: 'Mild',     color: getBandColour('yellow'), textColor: '#0b0c0c' },
    moderate: { label: 'Moderate', color: getBandColour('orange'), textColor: '#0b0c0c' },
    severe:   { label: 'Severe',   color: getBandColour('pink'),   textColor: '#0b0c0c' },
  };
  return map[v] || { label: v, color: '#ffffff', textColor: '#0b0c0c' };
}

function getCRTCell(obs) {
  const v = obs.capillaryRefill;
  if (v == null) return { label: '—', color: '#f0f0f0', textColor: '#888' };
  // CRT <= 2s = 0 (white), 3s = 2 (orange), >= 4s = 4 (pink)
  let color;
  if (v <= 2)      color = getBandColour('white');
  else if (v <= 3) color = getBandColour('orange');
  else             color = getBandColour('pink');
  return { label: `${v}s`, color, textColor: '#0b0c0c' };
}

function getAVPUCell(obs) {
  const v = obs.avpu;
  if (v == null) return { label: '—', color: '#f0f0f0', textColor: '#888' };
  // A = 0 (white), V = 2 (orange), P/U = 4 (pink)
  const map = {
    A: { label: 'A', color: getBandColour('white'),  textColor: '#0b0c0c' },
    V: { label: 'V', color: getBandColour('orange'), textColor: '#0b0c0c' },
    P: { label: 'P', color: getBandColour('pink'),   textColor: '#0b0c0c' },
    U: { label: 'U', color: getBandColour('pink'),   textColor: '#0b0c0c' },
    asleep: { label: 'Asleep', color: getBandColour('white'), textColor: '#0b0c0c' },
  };
  return map[v] || { label: v, color: '#ffffff', textColor: '#0b0c0c' };
}

// ---- Age-band view (seamless boundary crossing) ------------
//
// A patient charted across a birthday changes age band mid-admission. Rather
// than stopping one chart and starting another, we draw a single continuous
// chart per parameter: the trend line uses one unified y-scale (the union of
// the spanned bands' ranges) while the coloured scoring-band backgrounds are
// segmented in time, switching at the exact birthday instant.

function spannedAgeBands() {
  const set = [];
  for (const seg of (_segments || [])) {
    if (seg.ageBand && _ageBands[seg.ageBand] && !set.includes(seg.ageBand)) set.push(seg.ageBand);
  }
  if (set.length === 0) {
    const fallback = resolveAgeBand(_patient, viewState.end, _profile.ageBandBounds);
    set.push(fallback && _ageBands[fallback] ? fallback : '5-12y');
  }
  return set;
}

// The age band the patient is in *now* (at the latest observation) - drives the
// unit labels.
function currentAgeBand() {
  if (_observations && _observations.length) {
    const latestTs = _observations[_observations.length - 1].timestamp;
    const band = resolveAgeBand(_patient, latestTs, _profile.ageBandBounds);
    if (band && _ageBands[band]) return band;
  }
  const spanned = spannedAgeBands();
  return spanned[spanned.length - 1];
}

// Unified y-scale across every age band spanned by the current view so the same
// value plots at the same height either side of a boundary.
function unifiedScale(chartParamKey) {
  let yMin = Infinity, yMax = -Infinity, step = 0;
  for (const ab of spannedAgeBands()) {
    const cfg = (_ageBands[ab] || _ageBands['5-12y']).chartConfig[chartParamKey];
    if (!cfg) continue;
    yMin = Math.min(yMin, cfg.yMin);
    yMax = Math.max(yMax, cfg.yMax);
    step = Math.max(step, cfg.step);
  }
  if (!Number.isFinite(yMin)) {
    const cfg = _ageBands['5-12y'].chartConfig[chartParamKey];
    return { yMin: cfg.yMin, yMax: cfg.yMax, step: cfg.step };
  }
  return { yMin, yMax, step };
}

// Resolve the per-segment scoring bands for one parameter. Each segment carries
// the bands for the age band that applies over its time span.
function rowBandSegments(scoringKey) {
  const segs = (_segments && _segments.length)
    ? _segments
    : [{ ageBand: spannedAgeBands()[0], startTs: new Date(viewState.start), endTs: new Date(viewState.end) }];
  return splitAtPhaseBoundaries(segs).map(seg => {
    const ab = (seg.ageBand && _ageBands[seg.ageBand]) ? seg.ageBand : '5-12y';
    const bands = scoringKey ? (_ageBands[ab].scoringBands[scoringKey] || []) : [];
    const out = { ageBand: ab, bands, startTs: seg.startTs, endTs: seg.endTs };
    if (seg.phase) out.phase = seg.phase;
    if (seg.startKind) out.startKind = seg.startKind;
    return out;
  });
}

// Where the assessment phase changes between consecutive observations.
function computePhaseBoundaries(scored) {
  const boundaries = [];
  for (let i = 1; i < scored.length; i++) {
    const from = scored[i - 1].phase;
    const to = scored[i].phase;
    if (from && to && from !== to) boundaries.push({ ts: parseTs(scored[i].timestamp), from, to });
  }
  return boundaries;
}

// The assessment phase in effect at an instant: that of the latest observation
// at or before it, or of the first observation for earlier instants.
function phaseAt(ts) {
  const phased = (_scored || []).filter(o => o.phase);
  if (!phased.length) return null;
  let phase = phased[0].phase;
  for (const o of phased) {
    if (parseTs(o.timestamp) > ts) break;
    phase = o.phase;
  }
  return phase;
}

// Split age-band segments where the assessment phase changes and annotate each
// piece with its phase. Inpatient observations carry no phase, so their
// segments are returned unchanged.
function splitAtPhaseBoundaries(segs) {
  if (!(_scored || []).some(o => o.phase)) return segs;
  const pieces = [];
  segs.forEach(seg => {
    const start = parseTs(seg.startTs);
    const end = parseTs(seg.endTs);
    const cuts = _phaseBoundaries.map(b => b.ts).filter(ts => ts > start && ts < end);
    let pieceStart = start;
    let startKind = seg.startKind;
    [...cuts, end].forEach(cut => {
      const piece = { ...seg, startTs: new Date(pieceStart), endTs: new Date(cut), phase: phaseAt(pieceStart) };
      if (startKind) piece.startKind = startKind;
      pieces.push(piece);
      pieceStart = cut;
      startKind = 'phase';
    });
  });
  return pieces;
}

// Split the current view window into age-band segments from the patient DOB.
function computeAgeBandView() {
  if (viewState.start == null || viewState.end == null) { _segments = []; return; }
  _segments = ageBandSegments(_patient, new Date(viewState.start), new Date(viewState.end), _profile.ageBandBounds);
}

// ---- Chart panel definitions --------------------------------

function getChartDefs() {
  const cfg = (_ageBands[currentAgeBand()] || _ageBands['5-12y']).chartConfig;

  // Numeric row: unified y-scale + per-segment scoring bands for boundary join.
  const numeric = (id, title, field, chartKey, scoringKey, extra = {}) => {
    const scale = unifiedScale(chartKey);
    return {
      id,
      title,
      unit: cfg[chartKey].unit,
      field,
      scoringKey,
      bandSegments: rowBandSegments(scoringKey),
      yMin: scale.yMin,
      yMax: scale.yMax,
      step: scale.step,
      ...extra,
    };
  };

  const temperature = numeric('temperature', 'Temperature', 'temperature', 'temperature', null, { section: 'disability' });
  // Temperature is not numerically scored (conformant); hot/cold zones drawn via
  // tempOverlays. bandSegments carry empty bands so no scoring colour is drawn.
  temperature.tempOverlays = [
    { min: 38, max: temperature.yMax, color: '#d4351c', edgeLabel: '>39' }, // red - hot
    { min: temperature.yMin, max: 36,  color: '#1d70b8' },                  // blue - cold
  ];

  const defs = [
    // --- Airway and Breathing ---
    numeric('respiratoryRate', 'Respiratory Rate', 'respiratoryRate', 'respiratoryRate', 'respiratoryRate', { section: 'airway' }),
    {
      id:          'respiratoryDistress',
      title:       'Respiratory Distress',
      unit:        '',
      categorical: true,
      getCell:     getRespiratoryDistressCell,
      section:     'airway',
    },
    numeric('oxygenSaturation', 'O\u2082 Saturation', 'oxygenSaturation', 'oxygenSaturation', 'oxygenSaturation', { section: 'airway' }),
    numeric('oxygenDelivery', 'O\u2082 Delivery / Respiratory Support', 'oxygenDelivery', 'oxygenDelivery', 'oxygenDeliveryPercent', {
      isO2Delivery: true,
      rightLabels: [
        { value: 100, label: '20 L' },
        { value: 75,  label: '15 L' },
        { value: 50,  label: '10 L' },
        { value: 40,  label: '8 L'  },
        { value: 25,  label: '5 L'  },
        { value: 10,  label: '2 L'  },
        { value: 5,   label: '1 L'  },
      ],
      section: 'airway',
    }),
    // --- Circulation ---
    numeric('heartRate', 'Heart Rate', 'heartRate', 'heartRate', 'heartRate', { section: 'circulation' }),
    numeric('bloodPressure', 'Blood Pressure', 'bloodPressureSystolic', 'bloodPressureSystolic', 'bloodPressureSystolic', {
      unit: 'mmHg (sys / dia)',
      bpMode: true,
      section: 'circulation',
    }),
    {
      id:          'capillaryRefill',
      title:       'Capillary Refill Time',
      unit:        'seconds',
      categorical: true,
      getCell:     getCRTCell,
      section:     'circulation',
    },
    // --- Disability and Exposure ---
    {
      id:          'avpu',
      title:       'AVPU / Neurological',
      unit:        '',
      categorical: true,
      getCell:     getAVPUCell,
      section:     'disability',
    },
    temperature,
  ];
  return _profile.adjustChartDefs ? _profile.adjustChartDefs(defs, { getBandColour }) : defs;
}

// ---- DOM building & wiring ---------------------------------

// ---- Unified chart grid builder ----------------------------
// Emits one grid row per parameter: [sidebar-cell | canvas-cell].
// Both cells share the same CSS grid row so their heights are always equal -
// no JS height-syncing needed.

const SIDEBAR_META = {
  respiratoryRate:  { unit: 'breaths/min', description: 'Count chest movements for 60 seconds', extra: null },
  oxygenSaturation: { unit: 'SpO\u2082 %', description: 'Peripheral O\u2082 saturation. Record probe site.', extra: '\u2265 95% normal | 92\u201394% low concern | \u2264 91% high concern' },
  oxygenDelivery:   { unit: 'FiO\u2082 % / L/min', description: 'HF = High Flow \u2022 BiPAP/CPAP \u2022 NP = Nasal Prongs \u2022 FM = Face Mask \u2022 HB = Head Box \u2022 NMR = Non-rebreather', extra: 'Left = FiO\u2082 % | Right = L/min' },
  heartRate:        { unit: 'bpm', description: 'Record pulse rate in beats per minute', extra: null },
  bloodPressure:    { unit: 'mmHg', description: 'Position: LA \u2022 RA \u2022 LL \u2022 RL. Derogation code if not attempted (NC).', extra: '\u2228 systolic \u2227 diastolic' },
  temperature:      { unit: '\u00b0C', description: 'Route: Tympanic \u2022 Axillary \u2022 Rectal', extra: null },
};

const SECTION_META = {
  airway:      { label: 'Airway and Breathing',    color: '#003087' },
  circulation: { label: 'Circulation',              color: '#003087' },
  disability:  { label: 'Disability and Exposure',  color: '#003087' },
};

function buildChartGrid(gridEl) {
  // Re-entrant: clear any previously built rows so init() can be called again to
  // swap the mounted scenario (the demo harness relies on this).
  gridEl.innerHTML = '';

  const defs = getChartDefs();

  // Count how many rows each section spans
  const sectionSpans = {};
  defs.forEach(d => {
    sectionSpans[d.section] = (sectionSpans[d.section] || 0) + 1;
  });

  // Three-column grid: section-label | param-label | canvas
  // We emit cells in DOM order: for rows belonging to the first section, the
  // section-span cell is emitted first (col 1, span N), then each row's col-2
  // and col-3 cells.  CSS grid auto-placement handles the rest.
  let currentSection = null;
  let rowIndex = 1; // 1-based CSS grid row

  // Map section -> start row (so we can explicitly place the section span)
  const sectionStartRow = {};
  let r = 1;
  defs.forEach(d => {
    if (!(d.section in sectionStartRow)) sectionStartRow[d.section] = r;
    r++;
  });
  // time axis row at the end
  const timeRow = r;

  defs.forEach((def, i) => {
    const isFirst = i === 0;
    const row = i + 1;

    // Emit section cell on section change (placed explicitly into col 1)
    if (def.section !== currentSection) {
      currentSection = def.section;
      const span = sectionSpans[def.section];
      const startRow = sectionStartRow[def.section];
      const meta = (_profile.sectionMeta && _profile.sectionMeta[def.section]) || SECTION_META[def.section] || {};

      const sectionCell = document.createElement('div');
      sectionCell.className = 'chart-grid__section';
      sectionCell.style.gridColumn = '1';
      sectionCell.style.gridRow = `${startRow} / span ${span}`;
      sectionCell.innerHTML = `<span class="chart-grid__section-text">${meta.label || ''}</span>`;
      gridEl.appendChild(sectionCell);
    }

    // --- Param label cell (column 2) ---
    const label = document.createElement('div');
    label.style.gridColumn = '2';
    label.style.gridRow = String(row);
    if (def.categorical) {
      label.className = 'chart-grid__label chart-grid__label--categorical';
      label.innerHTML = `<span class="chart-grid__label-title chart-grid__label-title--cat">${def.title}</span>`;
    } else {
      label.className = 'chart-grid__label';
      if (isFirst) label.classList.add('chart-grid__label--first');
      const meta = def.sidebar || SIDEBAR_META[def.id] || {};
      let html = `<span class="chart-grid__label-title">${def.title}</span>`;
      if (meta.unit)        html += `<span class="chart-grid__label-unit">${meta.unit}</span>`;
      if (meta.description) html += `<span class="chart-grid__label-desc">${meta.description}</span>`;
      if (meta.extra)       html += `<span class="chart-grid__label-codes">${meta.extra}</span>`;
      label.innerHTML = html;
    }

    // --- Canvas cell (column 3) ---
    const cell = document.createElement('div');
    cell.style.gridColumn = '3';
    cell.style.gridRow = String(row);
    cell.className = def.categorical ? 'chart-grid__cell chart-grid__cell--categorical' : 'chart-grid__cell';
    if (isFirst) cell.classList.add('chart-grid__cell--first');

    const h = def.categorical ? getCategoricalHeight() : getChartHeight();
    cell.innerHTML = `
      <canvas class="chart-canvas" id="canvas-${def.id}" style="width:100%;height:${h}px;"></canvas>
      <div class="obs-tooltip" id="tip-${def.id}"></div>
    `;

    gridEl.appendChild(label);
    gridEl.appendChild(cell);
  });

  // --- PEWS row (inside grid so canvas x-coordinates align with charts) ---
  const pewsRow = timeRow;       // PEWS is the next row after parameter rows
  const axisRow = timeRow + 1;   // time axis follows PEWS

  const pewsSectionCell = document.createElement('div');
  pewsSectionCell.className = 'chart-grid__section chart-grid__section--pews';
  pewsSectionCell.style.gridColumn = '1';
  pewsSectionCell.style.gridRow = String(pewsRow);
  gridEl.appendChild(pewsSectionCell);

  const pewsLabel = document.createElement('div');
  pewsLabel.className = 'chart-grid__label chart-grid__label--pews';
  pewsLabel.style.gridColumn = '2';
  pewsLabel.style.gridRow = String(pewsRow);
  pewsLabel.innerHTML = '<span class="chart-grid__label-title">PEWS Total</span>';

  const pewsCell = document.createElement('div');
  pewsCell.className = 'chart-grid__cell chart-grid__cell--pews';
  pewsCell.style.gridColumn = '3';
  pewsCell.style.gridRow = String(pewsRow);
  pewsCell.innerHTML = `<canvas class="chart-canvas" id="canvas-pews" style="width:100%;height:44px;"></canvas>`;

  gridEl.appendChild(pewsLabel);
  gridEl.appendChild(pewsCell);

  // --- Time axis row ---
  const timeSectionCell = document.createElement('div');
  timeSectionCell.className = 'chart-grid__section chart-grid__section--time';
  timeSectionCell.style.gridColumn = '1';
  timeSectionCell.style.gridRow = String(axisRow);
  gridEl.appendChild(timeSectionCell);

  const timeLabel = document.createElement('div');
  timeLabel.className = 'chart-grid__label chart-grid__label--time';
  timeLabel.style.gridColumn = '2';
  timeLabel.style.gridRow = String(axisRow);

  const timeCell = document.createElement('div');
  timeCell.className = 'chart-grid__cell chart-grid__cell--time chart-grid__cell--last';
  timeCell.style.gridColumn = '3';
  timeCell.style.gridRow = String(axisRow);
  timeCell.innerHTML = `<canvas class="chart-canvas" id="canvas-time-axis" style="width:100%;height:28px;"></canvas>`;

  gridEl.appendChild(timeLabel);
  gridEl.appendChild(timeCell);
}

// ---- PEWS canvas row (inside chart grid, aligned with parameter rows) ------

function renderPewsCanvas() {
  const canvas = document.getElementById('canvas-pews');
  if (!canvas) return;

  const dpr = window.devicePixelRatio || 1;
  const W = canvas.offsetWidth || 800;
  const H = canvas.offsetHeight || 44;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const drawW = W - PAD_LEFT - PAD_RIGHT;
  const range = viewState.end - viewState.start;

  const inView = (_scored || _observations).filter(o => {
    const t = parseTs(o.timestamp);
    return t >= viewState.start && t <= viewState.end;
  });
  canvas.title = '! indicates a clinical warning; CI:? or CQ:? indicates that an escalation level is required.';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', inView.map(observation => {
    const reasons = (observation.escalationReasons || []).map(escalationReasonText).filter(Boolean);
    const noneDecisions = (observation.escalationDecisions || [])
      .filter(decision => decision.level === 'none')
      .map(escalationReasonText)
      .filter(Boolean);
    const notices = observationNotices(observation);
    return `${fmtDateTime(observation.timestamp)}: PEWS ${pewsAriaText(observation)}${reasons.length ? `; ${reasons.join(', ')}` : ''}${noneDecisions.length ? `; recorded ${noneDecisions.join(', ')}` : ''}${notices.length ? `; ${notices.join(', ')}` : ''}`;
  }).join('. '));

  // White background for the draw area
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(PAD_LEFT, 0, drawW, H);

  // Escalation level -> background colour
  function escColor(level) {
    if (!level) return '#ffffff';
    return cssVar(`--esc-${level}`) || '#ffffff';
  }

  // Text colour: medium uses dark text, all others white
  function escTextColor(level) {
    if (level === 'medium') return cssVar('--esc-medium-text') || '#0b0c0c';
    if (level) return '#ffffff';
    return '#0b0c0c';
  }

  // Draw coloured column for each observation, extending to next observation
  inView.forEach((o, i) => {
    const x = PAD_LEFT + ((parseTs(o.timestamp) - viewState.start) / range) * drawW;
    const nextObs = inView[i + 1];
    const xEnd = nextObs
      ? PAD_LEFT + ((parseTs(nextObs.timestamp) - viewState.start) / range) * drawW
      : W - PAD_RIGHT;
    const colW = xEnd - x;

    const level = o.escalationLevel || null;
    const score = o.pewsTotal;

    // Background fill
    ctx.fillStyle = escColor(level);
    ctx.fillRect(x, 0, colW, H);
    if (o.complete === false) drawIncompleteHatch(ctx, x, colW, H, level);

    const activeTriggerCodes = new Set((o.escalationDecisions || [])
      .filter(decision => decision.level !== 'none')
      .map(decision => decision.code));
    const decisionCodes = (o.escalationDecisions || [])
      .map(decision => decision.level === 'none' && !activeTriggerCodes.has(decision.code) ? `${decision.code}:0` : decision.code)
      .filter((code, index, codes) => codes.indexOf(code) === index);
    const pendingCodes = (o.pendingEscalationResponses || []).map(response => `${response.code}:?`);
    const triggerCodes = [
      ...decisionCodes,
      ...pendingCodes,
      ...((o.clinicalWarnings || []).length ? ['!'] : []),
    ]
      .join('+');

    // Score number and any national non-score trigger codes centred in the column.
    ctx.save();
    ctx.fillStyle = escTextColor(level);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scoreText = score != null ? String(score) : incompleteScoreText(o);
    if (scoreText != null) {
      ctx.font = chartFont('16px', 'bold');
      ctx.fillText(scoreText, x + colW / 2, triggerCodes ? H * 0.37 : H / 2);
    }
    if (triggerCodes) {
      ctx.font = chartFont('9px', 'bold');
      ctx.fillText(triggerCodes, x + colW / 2, H * 0.72);
    }
    ctx.restore();
  });

  // Vertical grid lines at fixed hourly positions
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  hourTicks(viewState.start, viewState.end).forEach(t => {
    const x = PAD_LEFT + ((t - viewState.start) / range) * drawW;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  });

  // Age-band boundary markers (birthday crossings), labelled with the new band.
  const segs = _segments || [];
  if (segs.length > 1) {
    const clampX = (x) => Math.max(PAD_LEFT, Math.min(W - PAD_RIGHT, x));
    for (let i = 1; i < segs.length; i++) {
      const x = clampX(PAD_LEFT + ((parseTs(segs[i].startTs) - viewState.start) / range) * drawW);
      if (x <= PAD_LEFT || x >= W - PAD_RIGHT) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(11,12,12,0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
      ctx.setLineDash([]);
      const label = `\u2192 ${(_ageBands[segs[i].ageBand] || {}).label || segs[i].ageBand}`;
      ctx.font = chartFont('10px', 'bold');
      ctx.fillStyle = '#0b0c0c';
      ctx.textBaseline = 'top';
      ctx.textAlign = x > W - PAD_RIGHT - 60 ? 'right' : 'left';
      ctx.fillText(label, ctx.textAlign === 'right' ? x - 3 : x + 3, 2);
      ctx.restore();
    }
  }

  drawPhaseDividers(ctx, ts => PAD_LEFT + ((parseTs(ts) - viewState.start) / range) * drawW, PAD_LEFT, W - PAD_RIGHT, 0, H);

  // Border around draw area
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 0.75;
  ctx.strokeRect(PAD_LEFT, 0.5, drawW, H - 1);
}

// Text for an observation's PEWS in the row's accessible label. An incomplete
// ED set reports its lower bound and what is missing, never a bare number.
function pewsAriaText(o) {
  if (o.complete === false) {
    return `incomplete, at least ${o.partialTotal}, missing ${(o.missingParameters || []).join(', ')}`;
  }
  return o.pewsTotal ?? 'unavailable';
}

// Score text for an incomplete ED set: the points so far as a minimum.
function incompleteScoreText(o) {
  if (o.complete !== false) return null;
  return o.partialTotal > 0 ? `\u2265${o.partialTotal}` : '\u2013';
}

// Diagonal hatching marks an incomplete observation set in the PEWS row, so
// incompleteness is visible without relying on colour.
function drawIncompleteHatch(ctx, x, w, h, level) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, w, h);
  ctx.clip();
  ctx.strokeStyle = level ? 'rgba(255,255,255,0.5)' : 'rgba(11,12,12,0.2)';
  ctx.lineWidth = 2;
  for (let i = -h; i < w + h; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, h);
    ctx.lineTo(x + i + h, 0);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Time axis (dedicated row below all chart panels) ------

function renderTimeAxis() {
  const canvas = document.getElementById('canvas-time-axis');
  if (!canvas) return;

  const dpr = window.devicePixelRatio || 1;
  const W = canvas.offsetWidth || 800;
  const H = canvas.offsetHeight || 28;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const drawW = W - PAD_LEFT - PAD_RIGHT;
  const range = viewState.end - viewState.start;

  // Background
  ctx.fillStyle = '#f8f8f8';
  ctx.fillRect(0, 0, W, H);

  // Tick marks and HH:00 labels at fixed hourly positions
  ctx.font = chartFont('11px');
  ctx.fillStyle = '#505a5f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;

  hourTicks(viewState.start, viewState.end).forEach(t => {
    const x = PAD_LEFT + ((t - viewState.start) / range) * drawW;
    // Short tick from top of this canvas (= continuation of the column line)
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 6);
    ctx.stroke();
    // Format as HH:00
    const d = new Date(t);
    const label = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    ctx.fillText(label, x, 8);
  });

  drawPhaseDividers(ctx, ts => PAD_LEFT + ((parseTs(ts) - viewState.start) / range) * drawW, PAD_LEFT, W - PAD_RIGHT, 0, H);
}

function renderAll() {
  if (!_ageBands) return;
  computeAgeBandView();
  renderChartIdentifier();
  renderChartVersion();
  const defs = getChartDefs();
  const h = getChartHeight();
  const hCat = getCategoricalHeight();
  defs.forEach(def => {
    const canvas = document.getElementById(`canvas-${def.id}`);
    if (!canvas) return;

    if (def.categorical) {
      canvas.style.height = `${hCat}px`;
      renderCategoricalRow(canvas, {
        observations: _observations,
        getCell:      def.getCell,
        viewStart:    viewState.start,
        viewEnd:      viewState.end,
      });
    } else {
      canvas.style.height = `${h}px`;
      renderChart(canvas, {
        observations: _observations,
        field:        def.field,
        bandSegments: def.bandSegments,
        yMin:         def.yMin,
        yMax:         def.yMax,
        step:         def.step,
        unit:         def.unit,
        viewStart:    viewState.start,
        viewEnd:      viewState.end,
        bpMode:       def.bpMode || false,
        isO2Delivery: def.isO2Delivery || false,
        rightLabels:  def.rightLabels || null,
        tempOverlays: def.tempOverlays || null,
        derogationLines: def.derogationLines || null,
      });
    }
  });
  renderTimeAxis();
  renderPewsCanvas();
}

// ---- Escalation banner -------------------------------------

const ESCALATION_REASON_LABELS = {
  P: 'PEWS',
  CI: 'Clinical intuition',
  CQ: 'Carer question',
  SC: 'Specific concern',
};

const ESCALATION_CRITERION_LABELS = {
  'other-specific-concern': 'Other specific concern',
  'avpu-v': 'AVPU V',
  'avpu-p': 'AVPU P',
  'avpu-u': 'AVPU U',
  'abnormal-pupillary-response': 'abnormal pupillary response',
  'new-suspicion-of-sepsis': 'new suspicion of sepsis',
  'new-suspicion-of-septic-shock': 'new suspicion of septic shock',
};

function escalationReasonText(reason) {
  const label = (_profile.criterionLabels && _profile.criterionLabels[reason.criterion])
    || ESCALATION_CRITERION_LABELS[reason.criterion] || ESCALATION_REASON_LABELS[reason.code];
  const level = reason.level === 'none' ? 'None' : _profile.escalationMeta[reason.level]?.label;
  return label && level ? `${label} (${level})` : null;
}

function observationNotices(observation) {
  const warnings = (observation.clinicalWarnings || []).map(warning => warning.message);
  const pending = (observation.pendingEscalationResponses || []).map(response => {
    const label = ESCALATION_REASON_LABELS[response.code] || response.code;
    return `${label} escalation level required`;
  });
  return [...warnings, ...pending];
}

// Helpers handed to a profile's presentation hooks.
function presentationHelpers() {
  return { escalationReasonText, observationNotices, fmtDateTime, escalationMeta: _profile.escalationMeta };
}

function renderEscalationBanner() {
  const banner = document.getElementById('escalation-banner');
  if (!banner) return;

  if (_profile.renderBanner) {
    const scored = _scored || [];
    _profile.renderBanner(banner, scored.length ? scored[scored.length - 1] : null, presentationHelpers());
    return;
  }

  // Always use the globally latest observation - the selected time window must
  // not affect PEWS score display.
  const scored = _scored || [];
  if (scored.length === 0) { banner.style.display = 'none'; return; }

  const latest = scored[scored.length - 1];
  const level = latest.escalationLevel || 'normal';
  const meta = _profile.escalationMeta[latest.escalationLevel];
  const reasons = (latest.escalationReasons || [])
    .map(escalationReasonText)
    .filter(Boolean);
  const noneDecisions = (latest.escalationDecisions || [])
    .filter(decision => decision.level === 'none')
    .map(escalationReasonText)
    .filter(Boolean);
  const notices = observationNotices(latest);
  const source = reasons.length ? reasons.join(', ') : 'PEWS (Normal)';
  const detail = [
    `Source: ${source}`,
    noneDecisions.length ? `Recorded: ${noneDecisions.join(', ')}` : null,
    ...notices,
  ].filter(Boolean).join(' · ');
  const pending = (latest.pendingEscalationResponses || []).length > 0;
  const hasClinicalWarning = (latest.clinicalWarnings || []).length > 0;
  const statusLabel = escalationStatusLabel(latest, _profile.escalationMeta);
  banner.style.display = 'flex';
  banner.className = `escalation-banner escalation-banner--${level}`;
  banner.innerHTML = `
    <span class="escalation-banner__level">${statusLabel}</span>
    <span class="escalation-banner__score">PEWS ${latest.pewsTotal}</span>
    <span class="escalation-banner__action">${meta?.action || (pending ? 'Record an escalation level.' : hasClinicalWarning ? 'Think sepsis and assess for other signs.' : 'No escalation indicated.')}</span>
    <span class="escalation-banner__reason">${detail}</span>
  `;
}

// ---- Sticky footer -----------------------------------------

function renderFooter() {
  const footer = document.getElementById('sticky-footer');
  if (!footer) return;

  if (_profile.renderFooter) {
    const scored = _scored || [];
    _profile.renderFooter(footer, scored.length ? scored[scored.length - 1] : null, presentationHelpers());
    return;
  }

  const scored = _scored || [];
  if (scored.length === 0) { footer.innerHTML = ''; return; }
  const latest = scored[scored.length - 1];
  const level  = latest.escalationLevel;
  const meta   = level ? _profile.escalationMeta[level] : null;
  const nonScoreReasons = (latest.escalationReasons || [])
    .filter(reason => reason.code !== 'P')
    .map(escalationReasonText)
    .join(', ');
  const noneDecisions = (latest.escalationDecisions || [])
    .filter(decision => decision.level === 'none')
    .map(escalationReasonText)
    .join(', ');
  const notices = observationNotices(latest).join(' · ');

  footer.innerHTML = `
    <div class="sticky-footer__inner">
      <span class="sticky-footer__score-label">Latest PEWS</span>
      <span class="sticky-footer__score">${latest.pewsTotal}</span>
      ${meta ? `<span class="sticky-footer__escalation sticky-footer__escalation--${level}">${meta.label}</span>` : ''}
      ${nonScoreReasons ? `<span class="sticky-footer__reason">Trigger: ${nonScoreReasons}</span>` : ''}
      ${noneDecisions ? `<span class="sticky-footer__reason">Recorded: ${noneDecisions}</span>` : ''}
      ${notices ? `<span class="sticky-footer__reason">${notices}</span>` : ''}
      <span class="sticky-footer__time">${fmtDateTime(latest.timestamp)}</span>
    </div>
  `;
}

// ---- Hover tooltip -----------------------------------------

function attachTooltip(canvasId, field, unit, bpMode, isO2Delivery, formatLabel) {
  const canvas = document.getElementById(canvasId);
  const tip    = document.getElementById(`tip-${canvasId.replace('canvas-', '')}`);
  if (!canvas || !tip) return;

  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    // Find nearest observation in view
    const inView = _observations.filter(o => {
      const t = parseTs(o.timestamp);
      return t >= viewState.start && t <= viewState.end;
    });
    if (!inView.length) return;

    const range = viewState.end - viewState.start;
    const drawW    = canvas.offsetWidth - PAD_LEFT - PAD_RIGHT;

    let nearest = null;
    let nearestDist = Infinity;
    inView.forEach(o => {
      const x = PAD_LEFT + ((parseTs(o.timestamp) - viewState.start) / range) * drawW;
      const d = Math.abs(x - mouseX);
      if (d < nearestDist) { nearestDist = d; nearest = o; }
    });

    if (!nearest || nearestDist > 30) { tip.style.display = 'none'; return; }

    let label = '';
    if (formatLabel) {
      label = formatLabel(nearest);
    } else if (bpMode) {
      const sys = nearest[field];
      const dia = nearest.bloodPressureDiastolic;
      label = (sys != null && dia != null) ? `${sys}/${dia} mmHg` : 'Skipped';
    } else if (isO2Delivery) {
      const d = nearest.oxygenDelivery;
      label = d ? `${d.value} ${d.unit}` : 'Skipped';
    } else {
      const v = nearest[field];
      label = v != null ? `${v} ${unit}` : `Skipped`;
      const skipKey = `${field}_skipReason`;
      if (nearest[skipKey]) label += ` (${nearest[skipKey]})`;
    }

    tip.textContent = `${fmtTime(nearest.timestamp)}: ${label}`;
    tip.style.display = 'block';
    tip.style.left = `${e.clientX - rect.left + 8}px`;
    tip.style.top  = `${e.clientY - rect.top - 24}px`;
  });

  canvas.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
}

// ---- Categorical row tooltip --------------------------------

function attachCategoricalTooltip(canvasId, getCell, formatLabel) {
  const canvas = document.getElementById(canvasId);
  const tip    = document.getElementById(`tip-${canvasId.replace('canvas-', '')}`);
  if (!canvas || !tip) return;

  canvas.addEventListener('mousemove', e => {
    const rect   = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    const inView = _observations.filter(o => {
      const t = parseTs(o.timestamp);
      return t >= viewState.start && t <= viewState.end;
    });
    if (!inView.length) { tip.style.display = 'none'; return; }

    const range = viewState.end - viewState.start;
    const drawW = canvas.offsetWidth - PAD_LEFT - PAD_RIGHT;

    // Find which cell the mouse is over
    let found = null;
    for (let i = 0; i < inView.length; i++) {
      const o    = inView[i];
      const x    = PAD_LEFT + ((parseTs(o.timestamp) - viewState.start) / range) * drawW;
      const next = inView[i + 1];
      const xEnd = next
        ? PAD_LEFT + ((parseTs(next.timestamp) - viewState.start) / range) * drawW
        : canvas.offsetWidth - PAD_RIGHT;
      if (mouseX >= x && mouseX < xEnd) { found = o; break; }
    }

    if (!found) { tip.style.display = 'none'; return; }

    const cell = getCell(found);
    const label = formatLabel ? formatLabel(found) : (cell ? cell.label : '—');
    tip.textContent = `${fmtTime(found.timestamp)}: ${label}`;
    tip.style.display = 'block';
    tip.style.left = `${e.clientX - rect.left + 8}px`;
    tip.style.top  = `${e.clientY - rect.top - 24}px`;
  });

  canvas.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
}

// ---- Layout switching --------------------------------------

const LAYOUT_STORAGE_KEY = 'npews-layout';

function autoDetectLayout() {
  const w = window.innerWidth;
  if (w < 480)  return 'mobile';
  if (w < 720)  return 'portrait';
  return 'landscape';
}

function applyLayout(layout, persist) {
  document.body.dataset.layout = layout;
  if (persist) {
    try { localStorage.setItem(LAYOUT_STORAGE_KEY, layout); } catch (_) {}
  }
  renderAll();
}

function initLayout() {
  // If implementer has locked the layout, respect that and do nothing else
  if ('lockLayout' in document.body.dataset) {
    return;
  }

  // Restore user preference, or fall back to auto-detect
  let layout;
  try { layout = localStorage.getItem(LAYOUT_STORAGE_KEY); } catch (_) {}
  if (!layout) layout = autoDetectLayout();

  applyLayout(layout, false);
}

// ---- Toolbar wiring ----------------------------------------

// The toolbar persists across scenario switches, so its listeners must be bound
// exactly once. init() may run many times (the demo harness re-mounts on every
// scenario change); this guard stops handlers stacking up.
let _toolbarWired = false;

function wireToolbar() {
  if (_toolbarWired) return;
  _toolbarWired = true;
  // Delegate from document because the Web Component replaces its light-DOM
  // shell whenever data is reassigned.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('.toolbar__range-link');
    if (!link) return;
    event.preventDefault();
    const hours = Number(link.dataset.windowHours);
    if (!Number.isFinite(hours) || hours <= 0) return;
    applyTimeWindow(hours, _observations);
    renderAll();
    updateActiveTimeWindow(hours);
  });
}

function updateActiveTimeWindow(activeHours) {
  document.querySelectorAll('.toolbar__range-link').forEach(link => {
    const active = Number(link.dataset.windowHours) === activeHours;
    link.classList.toggle('toolbar__range-link--active', active);
    if (active) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}

// ---- Resize handling ---------------------------------------

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    // If no user preference stored and layout is not locked, re-auto-detect
    if (!('lockLayout' in document.body.dataset)) {
      let stored;
      try { stored = localStorage.getItem(LAYOUT_STORAGE_KEY); } catch (_) {}
      if (!stored) applyLayout(autoDetectLayout(), false);
    }
    renderAll();
  }, 80);
});

// ---- Patient header ----------------------------------------

// Human-readable age from a date of birth, computed at `at` (defaults to now).
// Infants (<1 year) are shown in whole months; otherwise whole years. Returns
// null when no usable DOB is present so the caller can fall back.
function formatAge(dob, at = new Date()) {
  if (!dob) return null;
  try {
    const years = completedYears(dob, at);
    if (years < 0) return null;
    if (years >= 1) return `${years} year${years === 1 ? '' : 's'}`;
    const b = new Date(dob);
    const a = at instanceof Date ? at : new Date(at);
    let months = (a.getFullYear() - b.getFullYear()) * 12 + (a.getMonth() - b.getMonth());
    if (a.getDate() < b.getDate()) months -= 1;
    months = Math.max(0, months);
    return `${months} month${months === 1 ? '' : 's'}`;
  } catch (_) {
    return null;
  }
}

function fmtDob(dob) {
  if (!dob) return '';
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return String(dob);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Populate the patient header from the patient object. Nothing about a specific
// patient is hard-coded in the markup - the header is a pure function of data.
function renderPatientHeader() {
  const p = _patient || {};
  const nameEl = document.querySelector('.patient-header__name');
  const metaEl = document.querySelector('.patient-header__meta');
  if (nameEl) nameEl.textContent = p.name || '';

  if (metaEl) {
    // Age is derived from DOB (relative to the latest observation) so it can
    // never drift from the date of birth; fall back to a stored age string.
    const latestTs = (_observations && _observations.length)
      ? _observations[_observations.length - 1].timestamp
      : undefined;
    const age = formatAge(p.dob, latestTs ? new Date(latestTs) : new Date()) || p.age || '';
    const rows = [
      p.dob        ? ['DOB', fmtDob(p.dob)]     : null,
      age          ? ['Age', age]               : null,
      p.nhsNumber  ? ['NHS', p.nhsNumber]       : null,
      p.ward       ? ['Ward', p.ward]           : null,
      p.bed        ? ['Bed', p.bed]             : null,
      p.consultant ? ['Consultant', p.consultant] : null,
    ].filter(Boolean);
    metaEl.innerHTML = rows
      .map(([k, v]) => `<span><strong>${k}:</strong> ${v}</span>`)
      .join('');
  }

  if (typeof document !== 'undefined' && p.name) {
    document.title = `${_profile.documentTitle || 'NPEWS Chart'} - ${p.name}`;
  }
}

// ---- Chart identifier --------------------------------------

function renderChartIdentifier() {
  const identifier = document.querySelector('.toolbar__chart-identifier');
  if (!identifier) return;

  const spanned = spannedAgeBands();
  const custom = _profile.chartIdentifier ? _profile.chartIdentifier(spanned) : null;
  identifier.textContent = custom ? custom.text : spanned.join(' \u2192 ');
  identifier.setAttribute('aria-label', custom ? custom.label : `Chart age ${spanned.length === 1 ? 'band' : 'bands'}: ${spanned.join(' to ')}`);
}

function renderChartVersion() {
  const versionEl = document.querySelector('.toolbar__version');
  if (!versionEl) return;
  versionEl.textContent = `v${CHART_VERSION}`;
}

// ---- Init --------------------------------------------------

/**
 * Initialise / (re-)mount the chart. Idempotent: may be called repeatedly to
 * swap the mounted scenario (the demo harness relies on this).
 *
 * The chart is a pure visualisation device driven by a JSON props object:
 *   NPEWSChart.init({ patient, observations, ageBands })
 * Positional args are also accepted for convenience / back-compat:
 *   NPEWSChart.init(patient, observations, ageBands)
 * With no arguments it falls back to the window globals PATIENT / OBSERVATIONS
 * (set by demo-data.js) and the imported AGE_BANDS.
 *
 * `pewsTotal` / `escalationLevel` in the observations are ignored — scores are
 * always computed from the vitals (the algorithm is the single source of truth).
 */
function init(patient, observations, ageBands, options) {
  let profile;
  // Props-object form: init({ patient, observations, ageBands, options, profile })
  if (patient && !observations && Array.isArray(patient.observations)) {
    ({ patient, observations, ageBands, options, profile } = patient);
  }

  // Every render resets to the inpatient profile unless the host passes
  // another, so an earlier ED render can never leak into an inpatient one.
  _profile      = profile || INPATIENT_PROFILE;
  _patient      = patient      || (typeof window !== 'undefined' ? window.PATIENT : null);
  _observations = observations || (typeof window !== 'undefined' ? window.OBSERVATIONS : null) || [];
  _ageBands     = ageBands     || _profile.ageBands;

  // Apply presentation options from the host (visual controls only).
  if (options && typeof options === 'object') {
    if (Number.isFinite(options.initialTimeWindow) && options.initialTimeWindow > 0) {
      activeTimeWindowHours = options.initialTimeWindow;
    }
    _chartOptions = {
      showValues: options.showValues !== false,
    };
  } else {
    _chartOptions = { showValues: true };
  }

  // Compute the PEWS score, escalation level and applicable age band for every
  // observation from the patient's date of birth — the algorithm is the single
  // source of truth (any pewsTotal / escalationLevel in the input is ignored).
  _scored = [];
  _phaseBoundaries = [];
  _scored = _profile.scoreObservations(_patient, _observations);
  _phaseBoundaries = computePhaseBoundaries(_scored);

  const def = computeDefaultView(_observations);
  viewState.start = def.start;
  viewState.end   = def.end;
  computeAgeBandView();

  // Resolve layout before building panels so initial canvas heights are correct
  initLayout();

  // Header is a pure function of the patient and observations.
  renderPatientHeader();

  // Build chart grid (sidebar labels + canvases as a single CSS grid)
  const gridEl = document.getElementById('chart-grid');
  if (gridEl) buildChartGrid(gridEl);

  wireToolbar();
  updateActiveTimeWindow(activeTimeWindowHours);

  // Tooltips. buildChartGrid recreates the canvases on every call, so the old
  // listeners die with the old elements and we simply (re)attach to the new ones.
  getChartDefs().forEach(def => {
    if (def.categorical) {
      attachCategoricalTooltip(`canvas-${def.id}`, def.getCell, def.tooltipLabel || null);
    } else {
      attachTooltip(`canvas-${def.id}`, def.field, def.unit, def.bpMode || false, def.isO2Delivery || false, def.tooltipLabel || null);
    }
  });

  renderAll();
  renderEscalationBanner();
  renderFooter();
}

// The chart is a pure visualisation device: it renders when a host calls
// render({ patient, observations }). index.html and demo.js both mount the
// shared shell then call render() explicitly, so there is no auto-init off
// window globals here — nothing renders until a host passes in its data.

// Public API. `render` is the preferred props-object entry point; `init` is kept
// as an alias for back-compat and positional calls.
if (typeof window !== 'undefined') {
  window.NPEWSChart = { init, render: init };
}

export { init, init as render };
