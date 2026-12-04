// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { bindPlaybackSlider } from '../../demo/playback-slider.js';

const observations = ['00', '10', '40'].map(minute => ({ timestamp: `2026-01-01T12:${minute}:00Z` }));

function setup() {
  const slider = new class extends EventTarget {
    get valueAsNumber() { return Number(this.value); }
  }();
  const selections = [];
  const playback = bindPlaybackSlider(slider, () => selections.push(playback.index));
  playback.reset(observations);
  function input(value) {
    slider.value = value;
    slider.dispatchEvent(new Event('input'));
  }
  function press(key) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    slider.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { slider, playback, selections, input, press };
}

describe('demo playback slider', () => {
  it('previews the nearest observation without rewriting the thumb during a drag', () => {
    const { slider, playback, selections, input } = setup();
    expect(slider.valueAsNumber).toBe(1);
    for (const [value, index] of [[0.9, 2], [0.55, 1], [0.24, 1], [0.1, 0], [0.14, 1]]) {
      input(value);
      expect(playback.index).toBe(index);
      expect(slider.valueAsNumber).toBe(value);
    }
    expect(selections).toEqual([1, 0, 1]);
    slider.dispatchEvent(new Event('change'));
    expect(slider.valueAsNumber).toBe(0.25);
    expect(selections).toEqual([1, 0, 1]);
  });

  it('snaps on commit even if the nearest observation did not change', () => {
    const { slider, selections, input } = setup();
    input(0.8);
    expect(slider.valueAsNumber).toBe(0.8);
    slider.dispatchEvent(new Event('change'));
    expect(slider.valueAsNumber).toBe(1);
    expect(selections).toEqual([]);
  });

  it('steps by observation on keys and clamps at either end', () => {
    const { slider, selections, press } = setup();
    expect(press('ArrowRight')).toBe(true);
    expect(press('ArrowLeft')).toBe(true);
    expect(slider.valueAsNumber).toBe(0.25);
    expect(press('Home')).toBe(true);
    expect(slider.valueAsNumber).toBe(0);
    expect(press('ArrowDown')).toBe(true);
    expect(press('ArrowUp')).toBe(true);
    expect(press('End')).toBe(true);
    expect(slider.valueAsNumber).toBe(1);
    expect(press('Tab')).toBe(false);
    expect(selections).toEqual([1, 0, 1, 2]);
  });

  it('resets to the latest observation and disables a one-point or empty timeline', () => {
    const { slider, playback, input, press } = setup();
    input(0.2);
    playback.reset([observations[0]]);
    expect(slider.disabled).toBe(true);
    expect(playback.index).toBe(0);
    expect(slider.valueAsNumber).toBe(0);
    expect(press('End')).toBe(false);
    playback.reset([]);
    expect(slider.disabled).toBe(true);
    expect(playback.index).toBe(-1);
    playback.reset(observations);
    expect(slider.disabled).toBe(false);
    expect(slider.valueAsNumber).toBe(1);
    expect(playback.index).toBe(2);
  });
});
