// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

/** Normalise presentation only. No host option selects a clinical profile. */
export function normaliseOptions(value) {
  const o = value && typeof value === 'object' ? value : {};
  return {
    showDemographics: o.showDemographics !== false,
    showValues: o.showValues !== false,
    initialLayout: ['landscape', 'portrait', 'mobile'].includes(o.initialLayout) ? o.initialLayout : 'auto',
    initialTimeWindow: Number.isFinite(o.initialTimeWindow) && o.initialTimeWindow > 0
      ? o.initialTimeWindow : undefined,
  };
}

// Keep links in this shadow root when replacing the patient. Canvas must not
// draw with missing clinical colour tokens while the stylesheets are loading.
export async function ensureStyles(root, files) {
  const doc = root.ownerDocument;
  const links = files.map(file => {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(file, import.meta.url).href;
    return link;
  });
  try {
    await Promise.all(links.map(link => new Promise((resolve, reject) => {
      link.onload = resolve;
      link.onerror = () => reject(new Error('Chart stylesheet unavailable. Check the chart installation.'));
      root.append(link);
    })));
    const style = doc.defaultView.getComputedStyle(root.firstElementChild);
    const colours = ['--band-white', '--band-yellow', '--band-orange', '--band-pink',
      '--esc-low', '--esc-medium', '--esc-high', '--esc-emergency'];
    if (colours.some(key => !style.getPropertyValue(key).trim())) {
      throw new Error('Chart stylesheet missing required colours. Check the chart installation.');
    }
    await doc.fonts?.ready;
  } catch (error) {
    for (const link of links) link.remove();
    throw error;
  }
}
