// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

// B-10 regression tests for <npews-chart>. Same approach as the ED lifecycle
// tests: the real element with a minimal DOM double; canvas rendering and
// stylesheet loading are replaced at their boundaries. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  render: vi.fn(),
  mount: vi.fn(),
  stylesReady: null,
}));

vi.mock('../../chart/chart.js', () => ({ render: mocks.render }));
vi.mock('../../chart/chart-shell.js', () => ({ mountChartShell: mocks.mount }));
vi.mock('../../chart/element-support.js', async (importOriginal) => ({
  ...await importOriginal(),
  ensureStyles: () => mocks.stylesReady,
}));

class NodeDouble {
  constructor(tagName = 'npews-chart') {
    this.tagName = tagName;
    this.children = [];
    this.attributes = {};
    this.events = [];
    this.className = '';
    this.textContent = '';
    this.isConnected = true;
  }
  attachShadow() { return this.shadowRoot = new NodeDouble('shadow-root'); }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  dispatchEvent(event) { this.events.push(event); return true; }
  querySelector(selector) {
    return this.children.find((node) => node.className === selector.slice(1)) ?? null;
  }
}

const validData = (name = 'Synthetic patient') => ({ patient: { name, dob: '2019-01-01' }, observations: [] });
const flush = () => new Promise((resolve) => setImmediate(resolve));
let element;
let content;

beforeEach(async () => {
  vi.resetModules();
  mocks.render.mockReset();
  mocks.mount.mockReset().mockImplementation((host) => {
    const header = new NodeDouble('div');
    header.className = 'patient-header';
    host.replaceChildren(header, new NodeDouble('canvas'));
  });
  mocks.stylesReady = Promise.resolve();
  vi.stubGlobal('HTMLElement', NodeDouble);
  vi.stubGlobal('CustomEvent', class { constructor(type, init) { this.type = type; this.detail = init?.detail; } });
  vi.stubGlobal('document', { createElement: (name) => new NodeDouble(name) });
  const { NpewsChartElement } = await import('../../chart/npews-chart.js');
  element = new NpewsChartElement();
  [content] = element.shadowRoot.children;
});

afterEach(() => { vi.unstubAllGlobals(); });

function expectError() {
  expect(content.children.length).toBe(1);
  expect(content.children[0].className).toBe('npews-chart-error');
  expect(content.children[0].attributes.role).toBe('alert');
  expect(element.events.at(-1).type).toBe('npews-chart-error');
}

async function displayValidChart() {
  element.data = validData();
  await flush();
  expect(mocks.render).toHaveBeenCalledOnce();
  expect(content.children.some((node) => node.tagName === 'canvas')).toBe(true);
}

describe('inpatient chart input replacement fails closed (B-10)', () => {
  it('clears an already rendered chart immediately when data is null', async () => {
    await displayValidChart();
    element.data = null;
    expect(content.children.length).toBe(0);
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
    expect(element.events).toEqual([]);
  });

  const malformed = [
    ['undefined', undefined],
    ['false', false],
    ['a number', 0],
    ['a string', 'bad'],
    ['an array', []],
    ['a missing patient', { observations: [] }],
    ['a null patient', { patient: null, observations: [] }],
    ['a string patient', { patient: 'another patient', observations: [] }],
    ['an array patient', { patient: [], observations: [] }],
    ['missing observations', { patient: { dob: '2019-01-01' } }],
    ['null observations', { patient: { dob: '2019-01-01' }, observations: null }],
    ['non-array observations', { patient: { dob: '2019-01-01' }, observations: 'bad' }],
  ];
  for (const [label, value] of malformed) {
    it(`replaces the previous patient with an error for ${label}`, async () => {
      await displayValidChart();
      element.data = value;
      expectError();
      expect(element.data).toBe(value);
      await flush();
      expect(mocks.render).toHaveBeenCalledOnce();
    });
  }

  it('accepts patient-first staged input after an explicit clear', async () => {
    await displayValidChart();
    element.data = null;
    element.patient = { name: 'Synthetic', dob: '2019-01-01' };
    expect(content.children.length).toBe(0);
    expect(element.events).toEqual([]);
    element.observations = [];
    await flush();
    expect(mocks.render).toHaveBeenCalledTimes(2);
  });

  it('accepts observations-first staged input on a new element', async () => {
    element.observations = [];
    expect(content.children).toEqual([]);
    expect(element.events).toEqual([]);
    const { patient } = validData();
    element.patient = patient;
    await flush();
    expect(mocks.render).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ patient, observations: [] }));
  });

  it('rejects a bad convenience field even when the other field is missing', async () => {
    element.observations = 'not an array';
    expectError();
    await flush();
    expect(mocks.render).not.toHaveBeenCalled();
  });

  it('clears a detached element too, before it is reconnected', async () => {
    await displayValidChart();
    element.isConnected = false;
    element.disconnectedCallback();
    element.data = null;
    expect(content.children.length).toBe(0);
    element.isConnected = true;
    element.connectedCallback();
    await flush();
    expect(content.children.length).toBe(0);
    expect(mocks.render).toHaveBeenCalledOnce();
    element.disconnectedCallback();
  });

  it('does not leave the old patient visible while a new valid render is queued', async () => {
    await displayValidChart();
    const next = validData('Replacement synthetic patient');
    element.data = next;
    expect(content.children.length).toBe(0);
    await flush();
    expect(mocks.render).toHaveBeenLastCalledWith(expect.objectContaining({ patient: next.patient }));
  });

  it('recovers from invalid data when valid data is supplied again', async () => {
    element.data = 'bad';
    expectError();
    element.data = validData();
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
    expect(content.children.some((node) => node.tagName === 'canvas')).toBe(true);
  });

  it('replaces a chart with an error if the renderer rejects the observation data', async () => {
    await displayValidChart();
    mocks.render.mockImplementationOnce(() => { throw new TypeError('Invalid observation'); });
    element.data = validData('New synthetic patient');
    await flush();
    expectError();
    expect(element.events.at(-1).detail.message).toBe('Invalid observation');
  });

  it('releases the previous resize subscription once per mounted shell', async () => {
    const first = vi.fn();
    const second = vi.fn();
    mocks.render.mockReturnValueOnce(first).mockReturnValueOnce(second);
    await displayValidChart();
    element.data = validData('New synthetic patient');
    expect(first).toHaveBeenCalledOnce();
    await flush();
    expect(second).not.toHaveBeenCalled();
    element.isConnected = false;
    element.disconnectedCallback();
    element.data = null;
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });
});

describe('inpatient chart pending renders cannot restore invalidated data', () => {
  for (const replacement of [null, { patient: null, observations: [] }, 'bad']) {
    it(`invalidates a queued render on ${JSON.stringify(replacement)}`, async () => {
      let release;
      mocks.stylesReady = new Promise((resolve) => { release = resolve; });
      element.data = validData();
      element.data = replacement;
      release();
      await flush();
      expect(mocks.render).not.toHaveBeenCalled();
    });
  }

  it('renders only the most recent patient after delayed stylesheet loading', async () => {
    let release;
    mocks.stylesReady = new Promise((resolve) => { release = resolve; });
    element.data = validData('First synthetic patient');
    const latest = validData('Latest synthetic patient');
    element.data = latest;
    release();
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
    expect(mocks.render).toHaveBeenCalledWith(expect.objectContaining({ patient: latest.patient }));
  });

  it('does not revive an invalidated request when the same input object is reused', async () => {
    let release;
    mocks.stylesReady = new Promise((resolve) => { release = resolve; });
    const data = validData();
    element.data = data;
    element.data = null;
    element.data = data;
    release();
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
  });

  it('does not render twice when disconnected and reconnected before styles load', async () => {
    let release;
    mocks.stylesReady = new Promise((resolve) => { release = resolve; });
    element.data = validData();
    element.isConnected = false;
    element.disconnectedCallback();
    element.isConnected = true;
    element.connectedCallback();
    release();
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
    element.disconnectedCallback();
  });
});
