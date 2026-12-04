// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/* ============================================================
   ED-PEWS demo harness - ed-demo.js
   ES module. No build step. Development demonstration only.

   A plain consumer of <ed-pews-chart>, separate from the inpatient harness
   (demo.js) and its scenario catalogue. It owns the synthetic ED scenarios
   and the playback control; the element owns all scoring and display.
   ============================================================ */

import './chart/ed-pews-chart.js';
import { scoreEdObservationsForPatient } from './chart/ed-pews-scorer.js';
import { ED_ESCALATION_META } from './chart/ed-pews-scoring-config.js';
import { edPhaseLabel, edScoreText, edStatusLabel } from './chart/ed-pews-presentation.js';
import { ED_SCENARIOS, edScenarioById } from './ed-scenarios.js';
import { nearestObservationIndex, observationTimelinePositions } from './playback-math.js';

const host = document.getElementById('chart-host');
const list = document.getElementById('scenario-list');
const showDemographics = document.getElementById('show-demographics');
const showValues = document.getElementById('show-values');
const initialTimeWindow = document.getElementById('initial-time-window');
// The docs build hosts a self-contained copy of the demo below /_demo/.
if (location.pathname.includes('/_demo/')) document.getElementById('docs-link').href = '../';

const chartEl = document.createElement('ed-pews-chart');
host.appendChild(chartEl);
chartEl.options = {
  showDemographics: showDemographics.checked,
  showValues: showValues.checked,
  initialTimeWindow: Number(initialTimeWindow.value),
};

let selectedScenario = null;
let playbackIndex = 0;
let playbackPositions = [];

showDemographics.addEventListener('change', () => {
  chartEl.options = { ...chartEl.options, showDemographics: showDemographics.checked };
});
showValues.addEventListener('change', () => {
  chartEl.options = { ...chartEl.options, showValues: showValues.checked };
});
initialTimeWindow.addEventListener('change', () => {
  chartEl.options = { ...chartEl.options, initialTimeWindow: Number(initialTimeWindow.value) };
});

// -- Foldable controls sidebar ------------------------------------------------
const controls = document.getElementById('demo-controls');
const controlsToggle = document.getElementById('controls-toggle');
const COLLAPSE_KEY = 'npews-demo-controls-collapsed';

function setCollapsed(collapsed, persist = true) {
  controls.classList.toggle('demo-controls--collapsed', collapsed);
  document.body.classList.toggle('demo--controls-collapsed', collapsed);
  controlsToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  if (persist) {
    try { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'); } catch (_) { /* private mode */ }
  }
}

let startCollapsed = false;
try { startCollapsed = localStorage.getItem(COLLAPSE_KEY) === '1'; } catch (_) { /* private mode */ }
setCollapsed(document.documentElement.classList.contains('demo-embedded') || startCollapsed, false);
controlsToggle.addEventListener('click', () => {
  setCollapsed(!controls.classList.contains('demo-controls--collapsed'));
});

// -- Scenario list ------------------------------------------------------------
list.innerHTML = ED_SCENARIOS.map((s) => `
  <li role="presentation">
    <button class="scenario" type="button" role="tab"
            id="scenario-tab-${s.id}" data-id="${s.id}"
            aria-selected="false" aria-controls="chart-host">
      <span class="scenario__title">${s.title}</span>
      <span class="scenario__band">${s.ageBand}</span>
      <span class="scenario__desc">${s.description}</span>
    </button>
  </li>`).join('');

const buttons = () => Array.from(list.querySelectorAll('.scenario'));

function select(id) {
  const scenario = edScenarioById(id) || ED_SCENARIOS[0];
  selectedScenario = scenario;
  buttons().forEach((btn) => {
    const active = btn.dataset.id === scenario.id;
    btn.classList.toggle('scenario--active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  if (location.hash.slice(1) !== scenario.id) history.replaceState(null, '', `#${scenario.id}`);
  initPlayback(scenario);
}

list.addEventListener('click', (event) => {
  const btn = event.target.closest('.scenario');
  if (btn) select(btn.dataset.id);
});

list.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const all = buttons();
  const i = all.indexOf(document.activeElement);
  if (i === -1) return;
  event.preventDefault();
  const next = event.key === 'ArrowDown' ? (i + 1) % all.length : (i - 1 + all.length) % all.length;
  all[next].focus();
  select(all[next].dataset.id);
});

// -- Observation playback (demo only) -----------------------------------------
const playback = document.getElementById('playback');
const playbackSlider = document.getElementById('playback-slider');
const playbackReadout = document.getElementById('playback-readout');

function renderSelectedScenario() {
  if (!selectedScenario) return;
  const observations = selectedScenario.observations.slice(0, playbackIndex + 1);
  chartEl.data = { patient: selectedScenario.patient, observations };
  updatePlayback(observations, selectedScenario.observations.length);
}

function initPlayback(scenario) {
  playbackIndex = scenario.observations.length - 1;
  playbackPositions = observationTimelinePositions(scenario.observations);
  playback.hidden = false;
  playbackSlider.min = 0;
  playbackSlider.max = 1;
  playbackSlider.step = 'any';
  playbackSlider.value = playbackPositions[playbackIndex];
  playbackSlider.disabled = scenario.observations.length === 1;
  renderSelectedScenario();
}

function updatePlayback(observations, observationCount) {
  const current = observations[observations.length - 1];
  const dateTime = new Date(current.timestamp).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const position = `Observation ${playbackIndex + 1} of ${observationCount}`;
  let summary;
  let spoken;
  try {
    const scored = scoreEdObservationsForPatient(selectedScenario.patient, observations);
    const latest = scored[scored.length - 1];
    const status = edStatusLabel(latest, ED_ESCALATION_META);
    const meta = ED_ESCALATION_META[latest.escalationLevel];
    const badge = meta
      ? `<span class="esc-badge" style="background:${meta.color};color:${meta.textColor}">${status}</span>`
      : `<span class="esc-badge" style="background:#dee0e2;color:#0b0c0c">${status}</span>`;
    summary = `${edPhaseLabel(latest.phase)} &middot; PEWS <strong>${edScoreText(latest)}</strong> ${badge}`;
    spoken = `${edPhaseLabel(latest.phase)}, PEWS ${edScoreText(latest)}, ${status}`;
  } catch (error) {
    summary = '<strong>Data error</strong> - the chart shows why';
    spoken = 'Data error';
  }
  playbackReadout.innerHTML = `${position} &middot; <strong>${dateTime}</strong> &middot; ${summary}`;
  playbackSlider.value = playbackPositions[playbackIndex];
  playbackSlider.setAttribute('aria-valuetext', `${position}, ${dateTime}, ${spoken}`);
}

playbackSlider.addEventListener('input', () => {
  const nearestIndex = nearestObservationIndex(playbackPositions, Number(playbackSlider.value));
  if (nearestIndex === playbackIndex) {
    playbackSlider.value = playbackPositions[playbackIndex];
    return;
  }
  playbackIndex = nearestIndex;
  renderSelectedScenario();
});

playbackSlider.addEventListener('keydown', (event) => {
  const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key)
    ? -1
    : ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : 0;
  if (direction === 0 && !['Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'Home') playbackIndex = 0;
  else if (event.key === 'End') playbackIndex = playbackPositions.length - 1;
  else playbackIndex = Math.max(0, Math.min(playbackPositions.length - 1, playbackIndex + direction));
  renderSelectedScenario();
});

new ResizeObserver(([entry]) => {
  const borderBox = Array.isArray(entry.borderBoxSize) ? entry.borderBoxSize[0] : entry.borderBoxSize;
  const height = playback.hidden ? 0 : (borderBox?.blockSize || playback.offsetHeight);
  document.body.style.setProperty('--demo-playback-h', `${height}px`);
}).observe(playback);

const requested = location.hash.slice(1);
select(edScenarioById(requested) ? requested : ED_SCENARIOS[0].id);
