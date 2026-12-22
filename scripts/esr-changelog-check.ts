#!/usr/bin/env node
/**
 * The shareable report of an /esr-update: does the ESR patch note match what changed in the files?
 *
 *   node scripts/esr-changelog-check.ts --init --diff <esr:diff --json output> --out <check.json>
 *   node scripts/esr-changelog-check.ts --in <check.json> --diff <esr:diff --json output> --out <report.pdf>
 *
 * --init writes the file to fill in (one entry per patch-note line). The second form refuses a file with a line left
 * without a verdict, writes <report>.html and prints it to <report>.pdf with headless Chrome (CHROME_PATH, the macOS
 * app or `google-chrome` / `chromium` on the PATH); without Chrome only the HTML is written. Exit 1 on errors.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { changelogCheckErrors, changelogSkeleton, renderChangelogCheck, type ChangelogCheck } from './lib/esrChangelogCheck.ts';
import type { ReleaseDiff } from './lib/releaseDiff.ts';
import { htmlPathOf, printReport } from './lib/reportPdf.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function main(): void {
  const { values } = parseArgs({
    options: { init: { type: 'boolean', default: false }, in: { type: 'string' }, diff: { type: 'string' }, out: { type: 'string' } },
  });
  if (values.diff === undefined || values.out === undefined) fail('Needs --diff <esr:diff --json output> and --out <file>.');
  const diff = JSON.parse(readFileSync(resolve(values.diff), 'utf8')) as ReleaseDiff;
  const out = resolve(values.out);
  mkdirSync(dirname(out), { recursive: true });

  if (values.init) {
    const skeleton = changelogSkeleton(diff);
    writeFileSync(out, `${JSON.stringify(skeleton, null, 2)}\n`);
    console.log(`Wrote ${out}: ${String(skeleton.notes.length)} patch-note lines to check.`);
    return;
  }

  if (values.in === undefined) fail('Needs --in <check.json>, or --init to create it.');
  const check = JSON.parse(readFileSync(resolve(values.in), 'utf8')) as ChangelogCheck;
  const errors = changelogCheckErrors(check, diff);
  if (errors.length > 0) fail(`${values.in} is not complete:\n${errors.map((error) => `  - ${error}`).join('\n')}`);

  const htmlPath = htmlPathOf(out);
  writeFileSync(htmlPath, renderChangelogCheck(check, diff));
  const printed = printReport(htmlPath, out);
  if (printed === 'no-chrome') {
    console.warn(`No Chrome found (set CHROME_PATH): wrote only ${htmlPath}`);
    return;
  }
  if (printed === 'failed') fail(`Chrome did not write ${out}; the page is at ${htmlPath}`);
  console.log(`Wrote ${out} and ${htmlPath}`);
}

main();
