// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

// Exercise the real custom element with a minimal DOM double. Canvas rendering
// and stylesheet loading are replaced at their boundaries, not the element's
// setters, error handling or async lifecycle. Real-browser checks complement
// these tests; no browser/DOM runtime dependency is added to the component.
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
  constructor(tagName = 'ed-pews-chart') {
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
    const status = new NodeDouble('div');
    status.className = 'chart-status';
    const header = new NodeDouble('div');
    header.className = 'patient-header';
    host.replaceChildren(status, header, new NodeDouble('canvas'));
  });
  mocks.stylesReady = Promise.resolve();
  vi.stubGlobal('HTMLElement', NodeDouble);
  vi.stubGlobal('document', {
    createElement: (name) => new NodeDouble(name),
    querySelector: () => ({ sheet: {} }),
  });
  const { EdPewsChartElement } = await import('../../chart/ed-pews-chart.js');
  element = new EdPewsChartElement();
  [content] = element.shadowRoot.children;
});

afterEach(() => { vi.unstubAllGlobals(); });

function expectError() {
  expect(content.children.length).toBe(1);
  expect(content.children[0].className).toBe('ed-chart-error');
  expect(content.children[0].attributes.role).toBe('alert');
  expect(element.events.at(-1).type).toBe('ed-pews-chart-error');
}

async function displayValidChart() {
  element.data = validData();
  await flush();
  expect(mocks.render).toHaveBeenCalledOnce();
  expect(content.children.some((node) => node.tagName === 'canvas')).toBe(true);
}

describe('ED chart input replacement fails closed (B-10)', () => {
  it('clears an already rendered chart immediately when data is null', async () => {
    await displayValidChart();
    element.data = null;
    expect(content.children.length).toBe(0);
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
    expect(element.events).toEqual([]);
  });

  const invalid = [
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
  for (const [label, value] of invalid) {
    it(`replaces the previous patient with an error for ${label}`, async () => {
      await displayValidChart();
      element.data = value;
      expectError();
      expect(element.data).toBe(value);
      await flush();
      expect(mocks.render).toHaveBeenCalledOnce();
    });
  }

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
    element.data = { patient: null, observations: [] };
    expectError();
    element.data = validData();
    await flush();
    expect(mocks.render).toHaveBeenCalledOnce();
    expect(content.children.some((node) => node.tagName === 'canvas')).toBe(true);
  });

  it('replaces a chart with an error if the scorer/renderer rejects the observation data', async () => {
    await displayValidChart();
    mocks.render.mockImplementationOnce(() => { throw new TypeError('Invalid assessment phase'); });
    element.data = validData('New synthetic patient');
    await flush();
    expectError();
    expect(element.events.at(-1).detail.message).toBe('Invalid assessment phase');
  });
});

describe('ED chart pending renders cannot restore invalidated data', () => {
  for (const replacement of [null, { patient: null, observations: [] }]) {
    it(`invalidates a queued render on ${replacement === null ? 'clear' : 'malformed replacement'}`, async () => {
      let release;
      mocks.stylesReady = new Promise((resolve) => { release = resolve; });
      element.data = validData();
      element.data = replacement;
      release();
      await flush();
      expect(mocks.render).not.toHaveBeenCalled();
      if (replacement === null) expect(content.children.length).toBe(0);
      else expectError();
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
