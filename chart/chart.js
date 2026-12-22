// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   NPEWS Chart Engine - chart.js
   ES module. No build step required beyond native ESM.

   Responsibilities:
   - Render band-box backgrounds on canvas
   - Plot observation dots at exact y positions within bands (U3.14)
   - Draw trend lines between consecutive non-skipped observations (U3.13)
   - Break lines at skipped observations (U3.10) and O2 modality changes (U9.7)
   - Y-axis: highest value at top, lowest at bottom (U3.7)
   - Show exact values by pointer, touch or keyboard (U3.5 / U3.6)
   - Select fixed clinically useful time windows ending at the latest observation
   - Compute the PEWS score for every observation via the scorer (single
     source of truth) and select the age band per observation from the
     patient's date of birth, joining charts seamlessly across a birthday.
   ============================================================ */

import { AGE_BANDS, ESCALATION_META } from './npews-scoring-config.js';
import { scoreObservationsForPatient } from './npews-scorer.js';
import { resolveAgeBand, ageBandSegments, completedYears, localBirthDate } from './age-band.js';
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

// ---- Plot geometry -----------------------------------------
// Horizontal padding inside every chart canvas. These are deliberately
// uniform across the numeric rows, the categorical rows, the PEWS row and
// the time axis so vertical grid lines and observation columns align
// exactly down the whole chart. Defined once here rather than re-declared
// in each render function, so the rows cannot drift apart.
const PAD_LEFT  = 68;
const PAD_RIGHT = 44;
const MARK_CLEARANCE = 7;
const OXYGEN_LABEL_HEIGHT = 24;

// The four rows on the NHS paper chart, most severe first (U3.7, U6.3).
// A mark belongs to an observation instant, never the interval that follows.
const DISTRESS_SCALE = [
  { value: 'severe', label: 'Severe', band: 'pink' },
  { value: 'moderate', label: 'Moderate', band: 'orange' },
  { value: 'mild', label: 'Mild', band: 'yellow' },
  { value: 'none', label: 'None', band: 'white' },
];

// NHS oxygen grid: each column of this table is a separate vertical scale.
// Use the profile's actual band edges (including the lowest scored level)
// and interpolate within the printed intervals. A row is not a conversion
// between flow and FiO₂. There is no flow tick opposite 90%.
function oxygenScale({ oxygenDeliveryPercent: percent, oxygenDeliveryLpm: flow }) {
  const ticks = [
    [percent[0].min, flow[0].min],
    [percent[1].min, flow[1].min],
    [24, 0.1], [28, 1],
    [percent[2].min, flow[2].min],
    [40, 4],
    [percent[3].min, flow[3].min],
    [60, 8], [70, 10], [80, 15], [90, null],
    [percent[3].max, flow[3].max],
  ];
  function row(value, unit) {
    const axis = unit === 'L/min' ? 1 : 0;
    let lower = 0;
    for (let upper = 1; upper < ticks.length; upper++) {
      const hi = ticks[upper][axis];
      if (hi == null) continue;
      const lo = ticks[lower][axis];
      if (value <= hi || upper === ticks.length - 1) {
        return lower + (upper - lower) * (value - lo) / (hi - lo);
      }
      lower = upper;
    }
  }
  return { ticks, row };
}

// One renderer per mounted shell. A replacement discards this closure, its
// scored observations and its listeners. Only the chosen window survives.
export function render({
  root, patient: _patient, observations: _observations,
  options: _chartOptions, profile: _profile = INPATIENT_PROFILE, view,
}) {
  const document = root.ownerDocument;
  const window = document.defaultView;
  const layout = root.querySelector('.app-layout');
  const _ageBands = _profile.ageBands;
  const _scored = _profile.scoreObservations(_patient, _observations);
  const _phaseBoundaries = computePhaseBoundaries(_scored);
  let _segments;

  // ---- Colour helpers ----------------------------------------

  // Returns the resolved value of a CSS custom property.
  function cssVar(name) {
    return window.getComputedStyle(layout).getPropertyValue(name).trim();
  }

  // Returns the chart font stack from --font, for use in ctx.font assignments.
  // Canvas ctx.font doesn't read CSS variables directly, so we resolve it here.
  function chartFont(size, weight) {
    const stack = cssVar('--chart-font') || "Lato, 'Noto Sans', Arial, 'Liberation Sans', sans-serif";
    return weight ? `${weight} ${size} ${stack}` : `${size} ${stack}`;
  }

  function getBandColour(bandName) {
    const s = window.getComputedStyle(layout);
    return {
      white:  s.getPropertyValue('--band-white').trim()  || '#ffffff',
      yellow: s.getPropertyValue('--band-yellow').trim() || '#fff8ae',
      orange: s.getPropertyValue('--band-orange').trim() || '#fcc88e',
      pink:   s.getPropertyValue('--band-pink').trim()   || '#f9cbd7',
    }[bandName] || '#ffffff';
  }

  // Only allocate the visible area, including on long, high-DPI timelines.
  function prepareCanvas(canvas) {
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    const scale = window.devicePixelRatio || 1;
    const width = Math.round(W * scale);
    const height = Math.round(H * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    return { W, H, ctx };
  }

  // ---- Time helpers ------------------------------------------

  function parseTs(ts) { return new Date(ts).getTime(); }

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

  // Separate the ED assessment columns at the leading edge of the first
  // ongoing box. A heavy rule at its centre would obscure the BP arrows.
  // The plotted instants and source of the BP bands remain unchanged.
  function drawPhaseDividers(ctx, height) {
    if (!_phaseBoundaries.length) return;
    ctx.save();
    ctx.strokeStyle = cssVar('--chart-line');
    ctx.lineWidth = 3;
    ctx.setLineDash([]);
    for (const boundary of _phaseBoundaries) {
      const column = plot.columns.find(c => c.time === boundary.ts);
      if (!column || column.left < PAD_LEFT) continue;
      ctx.beginPath();
      ctx.moveTo(column.left, 0);
      ctx.lineTo(column.left, height);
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
  function drawYAxis(ctx, yMin, yMax, step, chartHeight, padTop, padBot, padLeft, padRight, oxygen) {
    const right = ctx.canvas.offsetWidth - padRight;
    ctx.save();
    ctx.font = chartFont('11px');
    ctx.fillStyle = cssVar('--chart-line');
    ctx.textBaseline = 'middle';

    // Draw finer grid lines at every integer value (lighter)
    for (let v = Math.ceil(yMin); v <= yMax; v++) {
      const y = valueToY(v, yMin, yMax, chartHeight, padTop, padBot);
      ctx.strokeStyle = 'rgba(0,0,0,0.05)'; // very light grey
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(right, y);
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
      ctx.lineTo(right, y);
      ctx.stroke();
      if (oxygen) {
        const [percent, flow] = oxygen.ticks[v];
        ctx.fillText(`${percent}%`, padLeft - 12, y);
        if (flow != null) ctx.fillText(`${flow} L`, right + padRight - 7, y, padRight - 15);
      } else {
        ctx.fillText(String(v), padLeft - 14, y);
      }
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

    const W = ctx.canvas.offsetWidth;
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
        ctx.fillStyle = cssVar('--band-white');
        ctx.fillRect(0, y - 6, padLeft - MARK_CLEARANCE, 12);
        ctx.fillStyle = ov.color;
        ctx.fillText(text, padLeft - 14, y);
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
    ctx.strokeStyle = cssVar('--chart-skip-stroke');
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
    // Clip just the line where a segment continues beyond the visible plot.
    ctx.beginPath();
    ctx.rect(PAD_LEFT, 0, ctx.canvas.offsetWidth - PAD_LEFT - PAD_RIGHT, ctx.canvas.offsetHeight);
    ctx.clip();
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

  function drawMarkers(ctx, points) {
    const ink = cssVar('--chart-dot');
    const outline = cssVar('--band-white');
    points.forEach(p => {
      ctx.save();
      ctx.strokeStyle = outline;
      ctx.beginPath();
      if (p.unit === 'L/min') {
        // The paper chart distinguishes flow (cross) from percentage (dot).
        ctx.moveTo(p.x - 4, p.y - 4);
        ctx.lineTo(p.x + 4, p.y + 4);
        ctx.moveTo(p.x - 4, p.y + 4);
        ctx.lineTo(p.x + 4, p.y - 4);
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = ink;
      } else {
        ctx.fillStyle = ink;
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = 2;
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

  // ---- Value labels (also available by interaction per U3.5) -

  function drawValueLabels(ctx, points, unit, height) {
    ctx.save();
    ctx.font = chartFont('10px', 'bold');
    ctx.textAlign = 'center';

    const occupied = [];
    points.forEach(p => {
      const label = p.unit ? `${p.value}${p.unit === 'L/min' ? 'L' : '%'}` :
        unit === '°C' ? p.value.toFixed(1) : String(p.value);
      const lw = ctx.measureText(label).width + 3;
      const lh = 13;
      const lx = Math.max(PAD_LEFT - MARK_CLEARANCE,
        Math.min(p.x - lw / 2, ctx.canvas.offsetWidth - PAD_RIGHT + MARK_CLEARANCE - lw));
      // Prefer above, then below, without covering another value or point.
      const ly = [p.y - lh - 6, p.y + 6].find(y =>
        y >= 0 && y + lh <= height &&
        !occupied.some(box => box.end > lx && Math.abs(y - box.y) < lh) &&
        !points.some(other => other !== p &&
          other.x + 5 > lx && other.x - 5 < lx + lw && other.y + 5 > y && other.y - 5 < y + lh));
      if (ly == null) return;
      occupied.push({ end: lx + lw, y: ly });
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = '#0b0c0c';
      ctx.fillText(label, lx + lw / 2, ly + 10);
    });
    ctx.restore();
  }

  // ---- Categorical row rendering -----------------------------

  function drawCategoryScale(ctx, { scale, field }, inView, tsToX, width, height) {
    const rowHeight = height / scale.length;
    ctx.font = chartFont('12px');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const ink = cssVar('--chart-line');
    scale.forEach(({ label, band }, i) => {
      ctx.fillStyle = ink;
      ctx.fillText(label, PAD_LEFT - 9, (i + 0.5) * rowHeight, PAD_LEFT - 12);
      ctx.fillStyle = getBandColour(band);
      ctx.fillRect(PAD_LEFT, i * rowHeight, width, rowHeight);
    });
    drawXAxis(ctx, plot.ticks.map(tsToX), height);
    drawPhaseDividers(ctx, height);
    const points = [];
    for (const o of inView) {
      const x = tsToX(o.timestamp);
      const row = scale.findIndex(entry => entry.value === o[field]);
      if (row >= 0) {
        points.push({ x, y: (row + 0.5) * rowHeight });
      } else {
        // Neither missing nor unsupported values belong on the 'None' row.
        drawSkipMarker(ctx, x, 0, height, 0);
        ctx.textAlign = 'center';
        ctx.fillStyle = cssVar('--chart-line');
        ctx.fillText(o[field] == null ? '–' : '?', x, height / 2);
      }
    }
    drawMarkers(ctx, points);
  }

  function drawCells(ctx, def, top, height) {
    ctx.save();
    ctx.font = chartFont('11px', 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    plot.columns.forEach(({ x, left, width }, i) => {
      const cell = def.getCell(plot.visible[i]);
      ctx.fillStyle = cell?.color || cssVar('--band-white');
      ctx.fillRect(left, top, width, height);
      ctx.strokeStyle = cssVar('--chart-grid');
      ctx.strokeRect(left, top, width, height);
      if (!cell?.label) return;
      ctx.fillStyle = cell.textColor || cssVar('--chart-line');
      ctx.fillText(cell.label, x, top + height / 2, width - 2);
    });
    ctx.restore();
  }

  function renderCategoricalRow(canvas, def, inView) {
    const { W, H, ctx } = prepareCanvas(canvas);
    const drawW = W - PAD_LEFT - PAD_RIGHT;
    const { tsToX } = plot;

    if (def.scale) {
      drawCategoryScale(ctx, def, inView, tsToX, drawW, H);
      return;
    }

    drawXAxis(ctx, plot.ticks.map(tsToX), H);
    drawCells(ctx, def, 0, H);
    drawPhaseDividers(ctx, H);
  }

  // ---- Main chart render function ----------------------------

  function renderChart(canvas, config) {
    const { field, bandSegments, yMin, yMax, step, unit, bpMode, oxygen } = config;
    const { tsToX, visible, withNeighbours } = plot;
    const { W, H: height, ctx } = prepareCanvas(canvas);
    const H = oxygen ? height - OXYGEN_LABEL_HEIGHT : height;
    const PAD_TOP    = 10;
    const PAD_BOTTOM = 8;

    const clampX = (x) => Math.max(PAD_LEFT, Math.min(W - PAD_RIGHT, x));

    // Draw band backgrounds, segmented in time so the colour zones switch at each
    // age-band boundary (birthday) while the y-scale stays unified.
    const segs = bandSegments;
    segs.forEach(seg => {
      const x0 = clampX(tsToX(seg.startTs));
      const x1 = clampX(tsToX(seg.endTs));
      if (x1 > x0) drawBands(ctx, seg.bands, yMin, yMax, x0, x1, H, PAD_TOP, PAD_BOTTOM);
    });

    // Grid + y-axis
    drawYAxis(ctx, yMin, yMax, step, H, PAD_TOP, PAD_BOTTOM, PAD_LEFT, PAD_RIGHT, oxygen);

    // Temperature zone overlays (red hot box, blue cold box) - drawn after y-axis so labels sit on top
    if (config.tempOverlays) {
      drawTemperatureOverlays(ctx, config.tempOverlays, yMin, yMax, H, PAD_TOP, PAD_BOTTOM, PAD_LEFT, PAD_RIGHT);
    }
    // X axis grid lines at fixed hourly positions
    drawXAxis(ctx, plot.ticks.map(tsToX), H);

    // Age-band boundary dividers (birthday crossings) — drawn under the data.
    drawAgeBandBoundaries(ctx, segs, tsToX, clampX, PAD_LEFT, W - PAD_RIGHT, H, PAD_TOP, PAD_BOTTOM);
    drawSegmentZones(ctx, segs, tsToX, clampX, yMin, yMax, H, PAD_TOP, PAD_BOTTOM);
    drawPhaseDividers(ctx, H);

    if (bpMode && config.derogationLines) {
      drawRecordedBloodPressure(ctx, visible, field, config.derogationLines, yMin, yMax, H, PAD_TOP, PAD_BOTTOM, tsToX);
      return;
    }

    if (bpMode) {
      // Blood pressure: no horizontal trend lines (U11.7), draw inward arrows
      const bpPoints = [];
      visible.forEach(o => {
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

    // Skip, room air and a change of oxygen unit all interrupt the trend.
    const segments = [];
    let current = [];
    const allPoints = [];

    withNeighbours.forEach(o => {
      const reading = o[field];
      const x = tsToX(o.timestamp);
      const roomAir = oxygen && o.oxygenDevice === 'air';
      if (reading == null || roomAir) {
        if (current.length) { segments.push(current); current = []; }
        if (!roomAir && plot.contains(x)) drawSkipMarker(ctx, x, PAD_TOP, H, PAD_BOTTOM);
        return;
      }
      if (oxygen && current.length && current.at(-1).unit !== reading.unit) {
        segments.push(current);
        current = [];
      }
      const position = oxygen ? oxygen.row(reading.value, reading.unit) : reading;
      const y = valueToY(position, yMin, yMax, H, PAD_TOP, PAD_BOTTOM);
      const point = oxygen ? { x, y, value: reading.value, unit: reading.unit } : { x, y, value: reading };
      current.push(point);
      if (plot.contains(x)) allPoints.push(point);
    });
    if (current.length) segments.push(current);

    drawTrendLine(ctx, segments);
    drawMarkers(ctx, allPoints);
    if (oxygen || _chartOptions.showValues !== false) drawValueLabels(ctx, allPoints, unit, H);
    if (oxygen) drawCells(ctx, config, H, OXYGEN_LABEL_HEIGHT);
  }

  // ---- State & view controls ---------------------------------

  let viewState = computeTimeWindow(_observations, view.hours);
  let plot;

  // ---- Layout helpers ----------------------------------------

  const LAYOUT_CHART_HEIGHTS = {
    landscape: 140,
    portrait:   90,
    mobile:     70,
  };

  function getLayout() {
    return layout.dataset.layout;
  }

  function getChartHeight() {
    return LAYOUT_CHART_HEIGHTS[getLayout()] ?? 140;
  }

  const LAYOUT_CATEGORICAL_HEIGHTS = {
    landscape: 28,
    portrait:  24,
    mobile:    24,
  };

  function getCategoricalHeight(def) {
    if (def.scale) return def.scale.length * 18;
    return LAYOUT_CATEGORICAL_HEIGHTS[getLayout()] ?? 28;
  }

  function computeTimeWindow(observations, hours) {
    const times = observations.map(o => parseTs(o.timestamp)).filter(Number.isFinite);
    const end = times.length ? Math.max(...times) : Date.now();
    return { start: end - hours * 60 * 60 * 1000, end };
  }

  // ---- Categorical row cell definitions ----------------------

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

  function oxygenPlot(bands) {
    // The two sets of oxygen bands are shared across ages within each
    // profile. Take both from the active profile, including the device score.
    const oxygen = oxygenScale(bands);
    const bandSegments = rowBandSegments('oxygenDeliveryPercent');
    for (const segment of bandSegments) {
      segment.bands = segment.bands.map(band => ({
        ...band, min: oxygen.row(band.min, '%'), max: oxygen.row(band.max, '%'),
      }));
    }
    return {
      oxygen, bandSegments,
      yMin: 0, yMax: oxygen.ticks.length - 1, step: 1,
      getCell(o) {
        const score = o.scoreBreakdown?.oxygen;
        const band = bands.oxygenDeliveryPercent.find(b => b.score === score);
        if (o.oxygenDevice === 'air') return { label: 'Air', color: getBandColour('white') };
        const label = o.oxygenDevice || '–';
        // A missing delivery for a level device can score zero (B-05).
        // Don't present that missing quantity as confirmed room air.
        if (!o.oxygenDevice || !band || (!o.oxygenDelivery && score === 0)) return { label, color: cssVar('--chart-bg') };
        return { label, color: getBandColour(band.color) };
      },
    };
  }

  function getChartDefs() {
    const age = _ageBands[currentAgeBand()] || _ageBands['5-12y'];
    const cfg = age.chartConfig;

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
        field:       'respiratoryDistress',
        scale:       DISTRESS_SCALE,
        section:     'airway',
      },
      numeric('oxygenSaturation', 'O\u2082 Saturation', 'oxygenSaturation', 'oxygenSaturation', 'oxygenSaturation', { section: 'airway' }),
      {
        id: 'oxygenDelivery', field: 'oxygenDelivery', title: 'O\u2082 Delivery / Respiratory Support',
        section: 'airway', unit: cfg.oxygenDelivery.unit, ...oxygenPlot(age.scoringBands),
      },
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
    oxygenDelivery:   { unit: '● FiO\u2082 %   × L/min', description: 'HF = High Flow • BiP = BiPAP • CP = CPAP • NP = Nasal Prongs • FM = Face Mask • HB = Head Box • NRB = Non-rebreather', extra: 'Device box: oxygen score' },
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

      const h = def.categorical ? getCategoricalHeight(def) : getChartHeight();
      cell.innerHTML = `
        <canvas class="chart-canvas" id="canvas-${def.id}" style="width:100%;height:${h}px;"></canvas>
        <div class="obs-tooltip" id="tip-${def.id}" hidden aria-hidden="true"></div>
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

  function triggerText(o) {
    const decisions = o.escalationDecisions || [];
    const active = new Set(decisions.filter(d => d.level !== 'none').map(d => d.code));
    const codes = decisions.map(d => d.level === 'none' && !active.has(d.code) ? `${d.code}:0` : d.code);
    return [
      ...new Set(codes),
      ...(o.pendingEscalationResponses || []).map(response => `${response.code}:?`),
      ...((o.clinicalWarnings || []).length ? ['!'] : []),
    ].join('+');
  }

  function describePews(inView) {
    const canvas = root.getElementById('canvas-pews');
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
  }

  function renderPewsCanvas(inView) {
    const { W, H, ctx } = prepareCanvas(root.getElementById('canvas-pews'));
    const { tsToX } = plot;
    drawXAxis(ctx, plot.ticks.map(tsToX), H);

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

    plot.columns.forEach(({ x, left, width }, i) => {
      const o = inView[i];
      const level = o.escalationLevel || null;
      const score = o.pewsTotal;

      // Background fill
      ctx.fillStyle = escColor(level);
      // Separate adjacent totals even when the escalation colour is identical.
      ctx.fillRect(left + 0.5, 0, width - 1, H);
      if (!level) {
        ctx.strokeStyle = cssVar('--chart-grid');
        ctx.strokeRect(left, 0, width, H);
      }
      if (o.complete === false) drawIncompleteHatch(ctx, left, width, H, level);

      const triggerCodes = triggerText(o);

      // Score number and any national non-score trigger codes centred in the column.
      ctx.save();
      ctx.fillStyle = escTextColor(level);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const scoreText = score != null ? String(score) : incompleteScoreText(o);
      if (scoreText != null) {
        ctx.font = chartFont('16px', 'bold');
        ctx.fillText(scoreText, x, triggerCodes ? H * 0.37 : H / 2, width - 1);
      }
      if (triggerCodes) {
        ctx.font = chartFont('9px', 'bold');
        ctx.fillText(triggerCodes, x, H * 0.72, width - 1);
      }
      ctx.restore();
    });

    // Age-band boundary markers (birthday crossings), labelled with the new band.
    const segs = _segments || [];
    if (segs.length > 1) {
      for (let i = 1; i < segs.length; i++) {
        const x = tsToX(segs[i].startTs);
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

    drawPhaseDividers(ctx, H);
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
    const canvas = root.getElementById('canvas-time-axis');
    if (!canvas) return;

    const { W, H, ctx } = prepareCanvas(canvas);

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

    const { ticks, tsToX } = plot;
    const labelWidth = ctx.measureText('00:00').width + 6;
    const stride = Math.max(1, Math.ceil(labelWidth * plot.msPerPixel / 3600000));
    ticks.forEach(t => {
      const x = tsToX(t);
      // Short tick from top of this canvas (= continuation of the column line)
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 6);
      ctx.stroke();
      if (Math.floor((viewState.end - t) / 3600000) % stride) return;
      // Format as HH:00
      const d = new Date(t);
      const label = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      ctx.fillText(label, x, 8);
    });

    drawPhaseDividers(ctx, 6);
  }

  // All rows share one proportional timeline. Reserve enough space for
  // adjacent columns without moving any reading away from its timestamp.
  function minimumPlotWidth(ctx, defs, inView, duration) {
    const cells = defs.filter(def => def.getCell);
    let plotWidth = 0;
    const cellFont = chartFont('11px', 'bold');
    const triggerFont = chartFont('9px', 'bold');
    const scoreFont = chartFont('16px', 'bold');
    let previous = 0;
    inView.forEach((o, i) => {
      ctx.font = triggerFont;
      let gap = Math.max(20, ctx.measureText(triggerText(o)).width + 2);
      ctx.font = scoreFont;
      const score = o.pewsTotal ?? incompleteScoreText(o);
      if (score != null) gap = Math.max(gap, ctx.measureText(String(score)).width + 2);
      ctx.font = cellFont;
      for (const def of cells) {
        const cell = def.getCell(o);
        if (cell?.label) gap = Math.max(gap, ctx.measureText(cell.label).width + 4);
      }
      if (i > 0) {
        const delta = parseTs(o.timestamp) - parseTs(inView[i - 1].timestamp);
        if (delta > 0) plotWidth = Math.max(plotWidth, Math.max(previous, gap) * duration / delta);
      }
      previous = gap;
    });
    return Math.ceil(plotWidth);
  }

  function sizeTimeline(defs, inView) {
    const canvas = root.getElementById('canvas-pews');
    const duration = viewState.end - viewState.start;
    const plotWidth = minimumPlotWidth(canvas.getContext('2d'), defs, inView, duration);
    // Bound the CSS track for unusually close timestamps. The canvas itself
    // never grows wider than the available space beside the parameter label.
    const span = Math.max(1, canvas.offsetWidth - PAD_LEFT - PAD_RIGHT);
    // Prefer fitting the whole window when only a small amount of text
    // compression is needed. The cell renderer constrains text to its box.
    const width = plotWidth <= span * 1.1 ? 0 : Math.min(1_000_000, plotWidth + PAD_LEFT + PAD_RIGHT);
    gridEl.style.setProperty('--timeline-width', `${width}px`);
    // At fractional zoom the integer scrollWidth - clientWidth may exceed
    // the reachable scrollLeft, excluding the last reading from every row.
    gridEl.scrollLeft = gridEl.scrollWidth;
    const maxOffset = gridEl.scrollLeft;
    const msPerPixel = duration / (span + maxOffset);
    const position = ts => (parseTs(ts) - viewState.start) / duration * (span + maxOffset);
    const positions = inView.map(o => position(o.timestamp));
    // Centre each box on its reading. The first and last can use the axis
    // margins, and long gaps between readings stay visibly empty (B-09).
    const widths = positions.map((x, i) => Math.min(
      56, x - (positions[i - 1] ?? -Infinity), (positions[i + 1] ?? Infinity) - x,
    ));
    pan.hidden = maxOffset === 0;

    // A native horizontal scroll moves one shared view of the selected
    // window. Keep a neighbour either side solely for clipping trend lines.
    function paint() {
      const offset = Math.max(0, Math.min(gridEl.scrollLeft, maxOffset));
      if (plot?.paint === paint && plot.offset === offset) return;
      const start = viewState.start + offset * msPerPixel;
      const end = viewState.end - (maxOffset - offset) * msPerPixel;
      let first = positions.findIndex(x => x >= offset);
      if (first === -1) first = positions.length;
      let after = first;
      while (after < positions.length && positions[after] <= offset + span) after++;
      const visible = inView.slice(first, after);
      const columns = visible.map((o, i) => {
        const x = PAD_LEFT + positions[first + i] - offset;
        const width = widths[first + i];
        return { x, width, left: x - width / 2, time: parseTs(o.timestamp) };
      });
      plot = {
        paint, offset, span, positions, msPerPixel,
        tsToX: ts => PAD_LEFT + position(ts) - offset,
        contains: x => x >= PAD_LEFT && x <= PAD_LEFT + span,
        ticks: hourTicks(start, end),
        visible, columns, first,
        withNeighbours: inView.slice(Math.max(0, first - 1), after + 1),
      };
      if (!pan.hidden) {
        pan.querySelector('.chart-pan__period').textContent = `${fmtDateTime(start)} – ${fmtDateTime(end)}`;
        pan.querySelector('[data-direction="-1"]').disabled = first === 0;
        pan.querySelector('[data-direction="1"]').disabled = after === positions.length;
      }
      dismissInspector();
      for (const def of defs) {
        const row = root.getElementById(`canvas-${def.id}`);
        if (def.categorical) renderCategoricalRow(row, def, plot.visible);
        else renderChart(row, def);
      }
      renderPewsCanvas(plot.visible);
      renderTimeAxis();
    }
    gridEl.onscroll = paint;
    paint();
  }

  function renderAll() {
    if (!_ageBands) return;
    computeAgeBandView();
    renderChartIdentifier();
    renderChartVersion();
    const defs = getChartDefs();
    const h = getChartHeight();
    const inView = _scored.filter(o => {
      const t = parseTs(o.timestamp);
      return t >= viewState.start && t <= viewState.end;
    });
    defs.forEach(def => {
      const canvas = root.getElementById(`canvas-${def.id}`);
      if (!canvas) return;

      if (def.categorical) {
        canvas.style.height = `${getCategoricalHeight(def)}px`;
      } else {
        // Leave a line of type per labelled interval, also on small displays.
        const steps = (def.yMax - def.yMin) / def.step;
        const plotHeight = Math.max(h, Math.ceil(steps * 13) + 18);
        canvas.style.height = `${plotHeight + (def.oxygen ? OXYGEN_LABEL_HEIGHT : 0)}px`;
      }
    });
    describePews(inView);
    sizeTimeline(defs, inView);
    for (const def of defs) attachInspector(root.getElementById(`canvas-${def.id}`), def, inView);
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
    const banner = root.getElementById('escalation-banner');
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
    const footer = root.getElementById('sticky-footer');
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

  // ---- Observation inspection (U3.5, U3.11, U6.8) ------------

  function observationLabel(def, o) {
    if (def.tooltipLabel) return def.tooltipLabel(o);
    const field = def.field || def.id;
    const value = o[field];
    const reason = o[`${field}_skipReason`] || (def.bpMode && o.bloodPressureDiastolic_skipReason)
      || (def.oxygen && o.oxygenDevice_skipReason);
    const skipped = reason ? `Skipped (${reason})` : 'Skipped';
    if (def.oxygen) {
      if (o.oxygenDevice === 'air' && !value) return 'Room air';
      const score = o.scoreBreakdown?.oxygen;
      const points = score != null && value ? ` (oxygen score ${score})` : '';
      const delivery = value ? `${value.value} ${value.unit}${points}` : skipped;
      return o.oxygenDevice ? `${o.oxygenDevice}: ${delivery}` : delivery;
    }
    if (value == null) return skipped;
    if (def.scale) return def.scale.find(entry => entry.value === value)?.label ?? `Unknown: ${value}`;
    if (def.id === 'capillaryRefill') return `${value} ${value === 1 ? 'second' : 'seconds'}`;
    if (def.categorical) return def.getCell(o).label;
    if (def.bpMode) return o.bloodPressureDiastolic == null ? skipped : `${value}/${o.bloodPressureDiastolic} mmHg`;
    return `${value} ${def.unit}`;
  }

  function dismissInspector() {
    const open = gridEl.querySelector('.obs-tooltip:not([hidden])');
    if (open) open.hidden = true;
  }

  // One tab stop per parameter. The slider selects a recorded instant in
  // this row. It never edits a value, changes the window or re-scores data.
  function attachInspector(canvas, def, inView) {
    const tip = root.getElementById(`tip-${def.id}`);
    const hide = () => { if (!tip.hidden) tip.hidden = true; };
    hide();
    if (!inView.length) return;
    const width = canvas.offsetWidth;
    const { positions } = plot;
    const last = inView.length - 1;
    let index = last;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', `${def.title} observation`);
    // Some accessibility trees expose only the numeric slider position.
    // Keep the exact readout available as a description even when hidden.
    canvas.setAttribute('aria-describedby', tip.id);
    canvas.setAttribute('aria-valuemin', '1');
    canvas.setAttribute('aria-valuemax', String(inView.length));

    function select(i, show = true, reveal = false) {
      index = Math.max(0, Math.min(i, last));
      const o = inView[index];
      const text = `${fmtDateTime(o.timestamp)}: ${observationLabel(def, o)}`;
      canvas.setAttribute('aria-valuenow', String(index + 1));
      canvas.setAttribute('aria-valuetext', `${text}, ${index + 1} of ${inView.length}`);
      tip.textContent = text;
      if (!show) return;
      if (reveal && !plot.contains(plot.tsToX(o.timestamp))) {
        gridEl.scrollLeft = positions[index] - plot.span / 2;
        plot.paint();
      }
      if (tip.hidden) dismissInspector();
      plot.selected = index;
      const x = plot.tsToX(o.timestamp);
      tip.hidden = false;
      const tipWidth = tip.getBoundingClientRect().width * width / canvas.getBoundingClientRect().width;
      tip.style.left = `${Math.max(0, Math.min(x - tipWidth / 2, width - tipWidth))}px`;
      tip.parentElement.style.setProperty('--observation-x', `${x}px`);
    }

    function inspect(event) {
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) * width / rect.width;
      let hit = -1;
      let distance = 30;
      plot.columns.forEach((column, i) => {
        const d = Math.abs(column.x - x);
        if (d <= distance) { hit = plot.first + i; distance = d; }
      });
      if (hit < 0) hide();
      else if (tip.hidden || hit !== index) select(hit);
    }

    select(last, root.activeElement === canvas);
    canvas.onfocus = () => {
      // Keep the same observation when tabbing down the parameter rows.
      if (canvas.matches(':focus-visible')) select(plot.selected ?? (plot.first + plot.visible.length - 1), true, true);
    };
    canvas.onblur = hide;
    canvas.onmousemove = inspect;
    canvas.onclick = inspect;
    canvas.parentElement.onmouseleave = hide;
    canvas.onkeydown = event => {
      const steps = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last };
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      select(steps[event.key], true, true);
    };
  }

  // ---- Layout switching --------------------------------------

  function initLayout() {
    const width = layout.clientWidth;
    layout.dataset.layout = _chartOptions.initialLayout === 'auto'
      ? (width < 480 ? 'mobile' : width < 720 ? 'portrait' : 'landscape')
      : _chartOptions.initialLayout;
  }

  // ---- Toolbar wiring ----------------------------------------

  function wireToolbar() {
    pan.querySelectorAll('button').forEach(button => {
      button.addEventListener('click', () => {
        // Step past empty intervals, for example when a week contains only
        // one short admission. Native scrolling still covers the full week.
        const { positions, span, offset, first, visible } = plot;
        const earlier = button.dataset.direction === '-1';
        const next = earlier ? positions[first - 1] : positions[first + visible.length];
        if (next == null) return;
        gridEl.scrollLeft = earlier
          ? Math.min(offset - span, Math.floor(next))
          : Math.max(offset + span, Math.ceil(next) - span);
      });
    });
    layout.addEventListener('click', (event) => {
      if (!layout.isConnected) return;
      const link = event.target.closest('.toolbar__range-link');
      if (!link) return;
      event.preventDefault();
      const hours = Number(link.dataset.windowHours);
      if (!Number.isFinite(hours) || hours <= 0) return;
      view.hours = hours;
      viewState = computeTimeWindow(_observations, hours);
      renderAll();
      updateActiveTimeWindow(hours);
    });
  }

  function updateActiveTimeWindow(activeHours) {
    root.querySelectorAll('.toolbar__range-link').forEach(link => {
      const active = Number(link.dataset.windowHours) === activeHours;
      link.classList.toggle('toolbar__range-link--active', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  // ---- Resize handling ---------------------------------------

  function watchSize() {
    let width = layout.clientWidth;
    let scale = window.devicePixelRatio;
    function resize() {
      if (!layout.isConnected || (layout.clientWidth === width && window.devicePixelRatio === scale)) return;
      width = layout.clientWidth;
      scale = window.devicePixelRatio;
      initLayout();
      renderAll();
    }
    const observer = new window.ResizeObserver(resize);
    observer.observe(layout);
    window.addEventListener('resize', resize);
    // A hover can open a readout without first moving keyboard focus.
    const escape = event => { if (event.key === 'Escape') dismissInspector(); };
    window.addEventListener('keydown', escape);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', escape);
    };
  }

  // ---- Patient header ----------------------------------------

  // Human-readable age from a calendar date of birth at a specified instant.
  // Infants (<1 year) are shown in whole months; otherwise whole years. Returns
  // null when no usable DOB is present so the caller can fall back.
  function formatAge(dob, at) {
    if (!dob) return null;
    try {
      const years = completedYears(dob, at);
      if (years < 0) return null;
      if (years >= 1) return `${years} year${years === 1 ? '' : 's'}`;
      const b = localBirthDate(dob);
      let months = (at.getFullYear() - b.getFullYear()) * 12 + (at.getMonth() - b.getMonth());
      if (at.getDate() < b.getDate()) months -= 1;
      months = Math.max(0, months);
      return `${months} month${months === 1 ? '' : 's'}`;
    } catch (_) {
      return null;
    }
  }

  function fmtDate(d) {
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  // Populate the patient header from the patient object. Nothing about a specific
  // patient is hard-coded in the markup - the header is a pure function of data.
  function renderPatientHeader() {
    const p = _patient || {};
    const nameEl = root.querySelector('.patient-header__name');
    const metaEl = root.querySelector('.patient-header__meta');
    if (nameEl) nameEl.textContent = p.name || '';

    if (metaEl) {
      const latestTs = _observations.at(-1)?.timestamp;
      const at = latestTs ? new Date(latestTs) : new Date();
      const age = formatAge(p.dob, at);
      const rows = [
        p.dob        ? ['DOB', fmtDate(localBirthDate(p.dob))] : null,
        age && latestTs ? ['Age at last observation', `${age} (${fmtDate(at)})`]
          : age ? ['Age today', age] : p.age ? ['Reported age', p.age] : null,
        p.nhsNumber  ? ['NHS', p.nhsNumber]       : null,
        p.ward       ? ['Ward', p.ward]           : null,
        p.bed        ? ['Bed', p.bed]             : null,
        p.consultant ? ['Consultant', p.consultant] : null,
      ].filter(Boolean);
      for (const [key, value] of rows) {
        const field = document.createElement('span');
        const label = document.createElement('strong');
        label.textContent = `${key}:`;
        field.append(label, ` ${value}`);
        metaEl.append(field);
      }
    }
  }

  // ---- Chart identifier --------------------------------------

  function renderChartIdentifier() {
    const identifier = root.querySelector('.toolbar__chart-identifier');
    if (!identifier) return;

    const spanned = spannedAgeBands();
    const custom = _profile.chartIdentifier ? _profile.chartIdentifier(spanned) : null;
    identifier.textContent = custom ? custom.text : spanned.join(' \u2192 ');
    identifier.setAttribute('aria-label', custom ? custom.label : `Chart age ${spanned.length === 1 ? 'band' : 'bands'}: ${spanned.join(' to ')}`);
  }

  function renderChartVersion() {
    const versionEl = root.querySelector('.toolbar__version');
    if (!versionEl) return;
    versionEl.textContent = `v${CHART_VERSION}`;
  }

  // ---- Init --------------------------------------------------

  computeAgeBandView();

  // Resolve layout before building panels so initial canvas heights are correct
  initLayout();

  // Header is a pure function of the patient and observations.
  renderPatientHeader();

  // Build chart grid (sidebar labels + canvases as a single CSS grid)
  const gridEl = root.getElementById('chart-grid');
  const pan = root.querySelector('.chart-pan');
  if (gridEl) buildChartGrid(gridEl);

  wireToolbar();
  updateActiveTimeWindow(view.hours);

  renderAll();
  renderEscalationBanner();
  renderFooter();
  return watchSize();
}
