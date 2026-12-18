// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later
// One Pages artifact: Zensical at root, legacy demos at their existing URLs.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './prepare-docs.mjs';

// The sandbox, configuration files and synthetic transactions are local only.
// The app uses the same /chart/ modules as the standalone demos.
const SMART_FILES = ['launch.html', 'index.html', 'launch.js', 'smart.js', 'smart.css', 'admission.js', 'registration.js'];

// Explicit publication boundary: never copy a private workspace or an entire
// presentation directory, which could acquire prep notes or review captures.
export const PCHT2026_FILES = [
  'index.html', 'styles.css', 'img/inpatient-chart.png', 'img/nhse-announcement.png',
  'img/ohtf-avatar.svg', 'img/usb-plug.svg', 'img/usb-solder.svg',
];

function htmlFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(file) : file.endsWith('.html') ? [file] : [];
  });
}

export function assembleSite(root = ROOT) {
  const output = path.join(root, '_site');
  const site = path.join(root, 'site');
  rmSync(output, { recursive: true, force: true }); // Only our generated artifact.
  cpSync(site, output, { recursive: true });

  // Keep the old /docs/ assets and downloads available, but redirect its HTML
  // pages to their canonical root equivalents. Preserve query strings/hashes.
  cpSync(site, path.join(output, 'docs'), { recursive: true });
  for (const page of htmlFiles(site)) {
    const relative = path.relative(site, page);
    const oldPage = path.join(output, 'docs', relative);
    const target = path.relative(path.dirname(oldPage), path.join(output, relative)).split(path.sep).join('/').replace(/index\.html$/, '');
    const safeTarget = target.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    writeFileSync(oldPage, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Digital PEWS - page moved</title><meta http-equiv="refresh" content="0;url=${safeTarget}"></head><body><p><a href="${safeTarget}">Continue to Digital PEWS</a></p><script>const target = new URL(${JSON.stringify(target)}, location.href); target.search = location.search; target.hash = location.hash; location.replace(target.href);</script></body></html>`);
  }

  for (const entry of readdirSync(path.join(root, 'demo'))) {
    if (['index.html', 'assets', 'chart'].includes(entry)) continue;
    const destination = path.join(output, entry);
    if (existsSync(destination)) throw new Error(`Demo/docs path collision: ${entry}`);
    cpSync(path.join(root, 'demo', entry), destination, { recursive: true });
  }
  cpSync(path.join(root, 'demo/index.html'), path.join(output, 'single-chart.html'));
  // Both standalone harnesses link back to the documentation at the site root.
  for (const harness of ['demo.html', 'ed-demo.html']) {
    const page = path.join(output, harness);
    if (!existsSync(page)) continue;
    writeFileSync(page, readFileSync(page, 'utf8').replace('href="https://ohtf.github.io/digital-pews/"', 'href="./"'));
  }
  cpSync(path.join(root, 'chart'), path.join(output, 'chart'), { recursive: true });
  const smart = path.join(output, 'smart');
  if (existsSync(smart)) throw new Error('SMART/docs path collision: smart');
  mkdirSync(smart);
  for (const file of SMART_FILES) cpSync(path.join(root, 'smart', file), path.join(smart, file));

  const presentation = path.join(root, 'presentations/pcht2026');
  if (existsSync(presentation)) {
    const destination = path.join(output, 'pcht2026');
    if (existsSync(destination)) throw new Error('Presentation/docs path collision: pcht2026');
    const html = readFileSync(path.join(presentation, 'index.html'), 'utf8');
    if (!/<meta name="robots" content="noindex, nofollow">/.test(html)) {
      throw new Error('PCHT2026 must remain unlisted with a noindex robots tag');
    }
    for (const file of PCHT2026_FILES) {
      const target = path.join(destination, file);
      mkdirSync(path.dirname(target), { recursive: true });
      cpSync(path.join(presentation, file), target);
    }
  }
  // The same logo is already part of the Zensical assets; do not overwrite its
  // generated CSS/JS asset tree with an entire demo directory.
  console.log('Assembled documentation, demos, SMART, unlisted presentations and /docs/ redirects in _site/.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) assembleSite();
