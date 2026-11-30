// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later
// Portable branding adapter: no project data, runtime dependencies or network.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// Kept in step with FONT_FILES in s/sync-ohtf-theme.mjs, which a test checks.
export const FONT_FILES = [
  'atkinson-hyperlegible-mono/OFL.txt',
  'atkinson-hyperlegible-mono/atkinson-hyperlegible-mono-italic.woff2',
  'atkinson-hyperlegible-mono/atkinson-hyperlegible-mono.woff2',
  'atkinson-hyperlegible-next/OFL.txt',
  'atkinson-hyperlegible-next/atkinson-hyperlegible-next-italic.woff2',
  'atkinson-hyperlegible-next/atkinson-hyperlegible-next.woff2',
];
const PUBLIC_FILES = ['ohtf.css', 'fonts.css', 'ohtf-mark.svg', 'ohtf-avatar.svg'];
const sha256 = data => createHash('sha256').update(data).digest('hex');

export function verifyTheme(root = ROOT) {
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const expected = ['base.yml', ...PUBLIC_FILES.map(file => `assets/${file}`), ...FONT_FILES.map(file => `assets/fonts/${file}`)].sort();
  if (manifest.schemaVersion !== 1 || !/^[a-f0-9]{40}$/.test(manifest.sourceRevision) ||
      JSON.stringify(Object.keys(manifest.files).sort()) !== JSON.stringify(expected)) {
    throw new Error('Unsupported OHTF theme manifest');
  }
  for (const [file, expectedHash] of Object.entries(manifest.files)) {
    if (sha256(readFileSync(path.join(root, file))) !== expectedHash) {
      throw new Error(`OHTF theme drift: ${file}. Refresh from the canonical website rather than editing the snapshot.`);
    }
  }
  return manifest;
}

export function stageTheme(docsDirectory, root = ROOT) {
  verifyTheme(root);
  const output = path.join(docsDirectory, 'ohtf');
  mkdirSync(output, { recursive: true });
  for (const file of PUBLIC_FILES) {
    writeFileSync(path.join(output, file), readFileSync(path.join(root, 'assets', file)));
  }
  // fonts.css refers to ../assets/fonts/, so the fonts sit beside ohtf/.
  for (const file of FONT_FILES) {
    const destination = path.join(docsDirectory, 'assets', 'fonts', file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, readFileSync(path.join(root, 'assets', 'fonts', file)));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node theme/ohtf/stage.mjs /path/to/docs-directory');
  stageTheme(path.resolve(process.argv[2]));
}
