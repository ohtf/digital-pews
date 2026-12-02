#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 The Royal College of Paediatrics and Child Health
// SPDX-License-Identifier: LGPL-3.0-or-later

/**
 * Generate runtime artifacts from the canonical scoring specs.
 *
 *   spec/npews-scoring-spec.json   (inpatient source of truth)
 *        |
 *        +--> chart/npews-scoring-config.js   (SCORING_BANDS_BY_AGE region)
 *        +--> spec/npews-scoring-tables.generated.md (unified human table)
 *
 *   spec/ed-pews-scoring-spec.json (ED source of truth, provisional)
 *        |
 *        +--> chart/ed-pews-scoring-config.js (ED_POLICY region)
 *        +--> spec/ed-pews-scoring-tables.generated.md
 *
 * Usage:
 *   npm run generate:scoring          # write the artifacts
 *   npm run generate:scoring -- --check   # fail (exit 1) if artifacts are stale
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import {
  loadSpec,
  spliceConfig,
  renderUnifiedMarkdown,
  CONFIG_PATH,
  TABLES_MD_PATH,
} from './scoring-spec.mjs';
import {
  loadEdSpec,
  spliceEdConfig,
  renderEdTablesMarkdown,
  ED_CONFIG_PATH,
  ED_TABLES_MD_PATH,
} from './ed-pews-scoring-spec.mjs';

const check = process.argv.includes('--check');

function readOrEmpty(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

const spec = loadSpec();
const edSpec = loadEdSpec();

const artifacts = [
  { path: CONFIG_PATH, next: spliceConfig(readFileSync(CONFIG_PATH, 'utf8'), spec) },
  { path: TABLES_MD_PATH, next: renderUnifiedMarkdown(spec) },
  { path: ED_CONFIG_PATH, next: spliceEdConfig(readFileSync(ED_CONFIG_PATH, 'utf8'), edSpec) },
  { path: ED_TABLES_MD_PATH, next: renderEdTablesMarkdown(edSpec) },
].map((artifact) => ({
  ...artifact,
  name: relative(process.cwd(), artifact.path),
  stale: artifact.next !== readOrEmpty(artifact.path),
}));

if (check) {
  const stale = artifacts.filter((artifact) => artifact.stale);
  if (stale.length) {
    console.error('Generated scoring artifacts are STALE. Run `npm run generate:scoring`.');
    for (const artifact of stale) console.error(` - ${artifact.name}`);
    process.exit(1);
  }
  console.log('Generated scoring artifacts are up to date.');
  process.exit(0);
}

for (const artifact of artifacts) {
  if (artifact.stale) {
    writeFileSync(artifact.path, artifact.next);
    console.log(`Wrote ${artifact.name}`);
  } else {
    console.log(`${artifact.name} already up to date`);
  }
}
