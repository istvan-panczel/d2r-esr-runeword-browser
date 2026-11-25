/**
 * Build-time guard for `self.coverage`: the committed bundles and manifest must not contain a bundle file, section,
 * count key or warning class that esr:review does not know. Without it a gap only shows the next time somebody runs
 * `npm run esr:review` (three skillQuestions* counts once stayed unregistered for weeks).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../esrClone.ts';
import { BUNDLE_SPECS, diffBundle } from './bundles.ts';
import { coverageCheck, warningClassesInSource } from './selfCheck.ts';

const GAME_DATA_DIR = join(REPO_ROOT, 'public', 'game-data');
const BUILD_DIR = join(REPO_ROOT, 'src', 'features', 'game-data', 'build');

interface Manifest {
  counts?: Record<string, number>;
  warnings?: string[];
}

const readJson = (file: string): unknown => JSON.parse(readFileSync(join(GAME_DATA_DIR, file), 'utf8'));

describe('review coverage of the committed game data', () => {
  it('knows every bundle file, section, count key and warning class', () => {
    const bundleFiles = readdirSync(GAME_DATA_DIR)
      .filter((name) => name.endsWith('.json'))
      .sort();
    const unknownSections = bundleFiles.flatMap((file) => {
      if (BUNDLE_SPECS[file] === null) return [];
      const doc = readJson(file);
      return diffBundle(file, doc, doc).unknownSections.map((section) => `${file} ${section}`);
    });
    const manifest = readJson('manifest.json') as Manifest;
    const sourceWarningClasses = readdirSync(BUILD_DIR, { recursive: true, encoding: 'utf8' })
      .filter((path) => path.endsWith('.ts') && !path.endsWith('.test.ts'))
      .flatMap((path) => {
        const full = join(BUILD_DIR, path);
        return warningClassesInSource(readFileSync(full, 'utf8')).map((cls) => ({ file: relative(REPO_ROOT, full), cls }));
      });

    const check = coverageCheck({
      bundleFiles,
      unknownSections,
      countKeys: Object.keys(manifest.counts ?? {}),
      warnings: manifest.warnings ?? [],
      sourceWarningClasses,
    });

    const message = [
      'esr:review does not know these (self.coverage):',
      ...check.details.map((line) => `  - ${line}`),
      'Register a bundle file or section in BUNDLE_SPECS (scripts/lib/esrReview/bundles.ts), a count key in',
      'KNOWN_COUNT_PREFIXES or a warning class in KNOWN_WARNING_CLASSES (scripts/lib/esrReview/selfCheck.ts), and',
      'explain it in .claude/skills/esr-update/reference.md.',
    ].join('\n');
    expect(check.status, message).toBe('ok');
  });
});
