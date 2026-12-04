// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { nearestObservationIndex, observationTimelinePositions } from './playback-math.js';

export function bindPlaybackSlider(slider, onSelect) {
  let positions = [];
  let index = -1;

  function snap() {
    slider.value = positions[index] ?? 0;
  }

  function select(next) {
    if (next === index) return;
    index = next;
    onSelect();
  }

  slider.addEventListener('input', () => {
    if (slider.disabled) return;
    // Preview the nearest observation without fighting the browser for the thumb.
    select(nearestObservationIndex(positions, slider.valueAsNumber));
  });
  slider.addEventListener('change', snap);

  slider.addEventListener('keydown', (event) => {
    if (slider.disabled) return;
    let next = index;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = positions.length - 1; break;
      case 'ArrowLeft':
      case 'ArrowDown': next = Math.max(0, index - 1); break;
      case 'ArrowRight':
      case 'ArrowUp': next = Math.min(positions.length - 1, index + 1); break;
      default: return;
    }
    event.preventDefault();
    select(next);
    snap();
  });

  return {
    get index() { return index; },
    reset(observations) {
      positions = observationTimelinePositions(observations);
      index = positions.length - 1;
      slider.min = '0';
      slider.max = '1';
      slider.step = 'any';
      slider.disabled = positions.length <= 1;
      snap();
    },
  };
}
