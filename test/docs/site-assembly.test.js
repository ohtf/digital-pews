// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assembleSite, PCHT2026_FILES } from '../../s/assemble-site.mjs';

const directories = [];
afterEach(() => directories.splice(0).forEach(directory => rmSync(directory, { recursive: true, force: true })));

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'pews-site-'));
  directories.push(root);
  const files = {
    'site/index.html': '<h1>Documentation landing page</h1>',
    'site/demo/example/index.html': '<h1>Scenario page</h1>',
    'site/reference-sources/chart.pdf': '%PDF-test-download',
    'site/assets/theme.css': '/* Zensical assets */',
    'site/search.json': '{"pages":["index.html"]}',
    'site/sitemap.xml': '<urlset><url><loc>https://example.invalid/</loc></url></urlset>',
    'demo/index.html': '<h1>Single chart</h1>',
    'demo/demo.html': '<a href="https://ohtf.github.io/digital-pews/">Documentation</a>',
    'demo/demo.js': '// Standalone harness',
    'demo/ed-demo.html': '<a href="https://ohtf.github.io/digital-pews/">ED documentation</a>',
    'chart/example.html': '<h1>Component example</h1>',
    'smart/launch.html': '<title>SMART launch</title>',
    'smart/index.html': '<title>SMART redirect</title>',
    'smart/launch.js': '// Launch',
    'smart/registration.js': '// Public app settings',
    'smart/smart.js': '// Callback',
    'smart/admission.js': '// Read admission',
    'smart/smart.css': '/* SMART styles */',
    'smart/fhir-sandbox/.env': 'Do not publish',
    'smart/fhir-sandbox/seed/pews.json': '{}',
    'smart/local.js': '// Not an app file',
  };
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

function presentationFixture(root) {
  const source = path.join(root, 'presentations/pcht2026');
  for (const file of PCHT2026_FILES) {
    const target = path.join(source, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, file === 'index.html'
      ? '<meta name="robots" content="noindex, nofollow"><h1>Slide draft</h1>'
      : `public asset: ${file}`);
  }
  writeFileSync(path.join(source, 'prep-notes.md'), 'Do not publish');
  return source;
}

describe('root documentation site assembly', () => {
  it('publishes only the SMART runtime at its registered paths, outside the docs mirror', () => {
    const root = fixture();
    assembleSite(root);
    const app = path.join(root, '_site/smart');
    expect(readdirSync(app).sort()).toEqual([
      'admission.js', 'index.html', 'launch.html', 'launch.js', 'registration.js', 'smart.css', 'smart.js',
    ]);
    expect(readFileSync(path.join(app, 'index.html'), 'utf8')).toContain('SMART redirect');
    expect(existsSync(path.join(root, '_site/docs/smart'))).toBe(false);
  });

  it('preserves Zensical at root and keeps standalone demo and component URLs', () => {
    const root = fixture();
    assembleSite(root);
    const read = file => readFileSync(path.join(root, '_site', file), 'utf8');
    expect(read('index.html')).toContain('Documentation landing page');
    expect(read('single-chart.html')).toContain('Single chart');
    expect(read('demo.html')).toContain('href="./"');
    expect(read('demo.js')).toContain('Standalone harness');
    expect(read('ed-demo.html')).toContain('href="./"');
    expect(read('chart/example.html')).toContain('Component example');
    expect(read('assets/theme.css')).toContain('Zensical assets');
  });

  it('redirects previous docs pages and preserves download bytes and URL state', () => {
    const root = fixture();
    assembleSite(root);
    const read = file => readFileSync(path.join(root, '_site', file), 'utf8');
    expect(read('docs/index.html')).toContain('content="0;url=../"');
    const redirect = read('docs/demo/example/index.html');
    expect(redirect).toContain('url=../../../demo/example/');
    expect(redirect).toContain('target.search = location.search');
    expect(redirect).toContain('target.hash = location.hash');
    expect(redirect).toContain('content="noindex"');
    expect(read('docs/reference-sources/chart.pdf')).toBe(read('reference-sources/chart.pdf'));
  });

  it('refuses unexpected demo/docs collisions instead of silently overwriting pages', () => {
    const root = fixture();
    writeFileSync(path.join(root, 'site/demo.html'), 'Unexpected generated page');
    expect(() => assembleSite(root)).toThrow('path collision: demo.html');
  });

  it('publishes only reviewed presentation assets without changing docs, search or sitemap', () => {
    const root = fixture();
    const source = presentationFixture(root);
    assembleSite(root);
    const output = path.join(root, '_site');
    for (const file of PCHT2026_FILES) {
      expect(readFileSync(path.join(output, 'pcht2026', file), 'utf8')).toBe(readFileSync(path.join(source, file), 'utf8'));
    }
    expect(existsSync(path.join(output, 'pcht2026/prep-notes.md'))).toBe(false);
    expect(existsSync(path.join(output, 'docs/pcht2026'))).toBe(false);
    for (const file of ['index.html', 'search.json', 'sitemap.xml']) {
      const content = readFileSync(path.join(output, file), 'utf8');
      expect(content).toBe(readFileSync(path.join(root, 'site', file), 'utf8'));
      expect(content).not.toContain('pcht2026');
    }
  });

  it('rejects presentation collisions and accidental removal of noindex', () => {
    const root = fixture();
    const source = presentationFixture(root);
    mkdirSync(path.join(root, 'site/pcht2026'));
    expect(() => assembleSite(root)).toThrow('Presentation/docs path collision');
    rmSync(path.join(root, 'site/pcht2026'), { recursive: true });
    writeFileSync(path.join(source, 'index.html'), '<h1>Missing robots metadata</h1>');
    expect(() => assembleSite(root)).toThrow('must remain unlisted');
  });
});
