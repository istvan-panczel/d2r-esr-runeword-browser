#!/usr/bin/env node
/**
 * The shareable "what changed for players" report of an /esr-update: uniques, runewords, gemwords, sets, skills,
 * affixes, cube recipes and the rest, each change with its old → new lines, a verdict and a one-sentence summary.
 *
 *   node scripts/esr-changes.ts --init --from <old rev> --to <tag> --out <changes.json>
 *   node scripts/esr-changes.ts --in <changes.json> --out owner-notes/ESR-<version>-unique-runeword-changes.pdf
 *
 * --init compares two releases and writes the file to fill in: one `pending` entry per changed thing. The docs-page
 * sections come from `docs/*.htm` of the ESR clone at both revisions, parsed with the app's runtime parsers; the bundle
 * sections from public/game-data/*.json at `--app-ref` (default HEAD) and in the working tree, so run it after
 * `game-data:generate` and before committing the bundles. `--old-pages-json <dump>` supplies the parsed old pages when
 * the current parsers no longer read the old page markup; `--carry <earlier.json>` keeps the verdicts of an earlier
 * file for entries whose lines did not change.
 *
 * The second form refuses a file with a pending verdict or an empty summary, repeats the diff to check that no entry
 * is missing or stale (`--no-verify` skips that), writes <report>.html and prints it to <report>.pdf with headless
 * Chrome; without Chrome only the HTML is written. No network; nothing is written but `--out`. Exit 1 on errors.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  carryOver,
  changesErrors,
  changesSkeleton,
  diffSection,
  mergeLevelTexts,
  substitutionCandidates,
  type ChangesFile,
  type ChangesInputs,
  type SectionDiff,
  type Thing,
} from './lib/esrChanges.ts';
import { renderChanges } from './lib/esrChangesRender.ts';
import {
  bundleThings,
  CHANGE_RULES,
  CHANGE_SECTIONS,
  dropUnprintedRunewordRows,
  PAGE_SECTIONS,
  pageRowCount,
  pageThings,
  SKILL_LEVELS,
  type PagesDump,
  type SkillLevelLines,
  type TxtRunewords,
} from './lib/esrChangesSources.ts';
import { REPO_ROOT, resolveEsrDir } from './lib/esrClone.ts';
import { resolveCommit, runGit } from './lib/esrGit.ts';
import { LAUNCHER_METADATA_FILE, parseLauncherMetadata } from './lib/launcherInfo.ts';
import { htmlPathOf, printReport } from './lib/reportPdf.ts';
import { importSrc } from './lib/srcImport.ts';

const GAME_DATA_DIR = 'public/game-data';
const BUNDLE_NAMES = [
  'sets',
  'skills',
  'skilldetails',
  'skillcalc',
  'affixes',
  'cube',
  'specializations',
  'mercenaries',
  'enhance',
  'crafting',
  'areas',
  'elixirs',
  'types',
  'runewords',
] as const;
type BundleName = (typeof BUNDLE_NAMES)[number];
type BundleSet = Partial<Record<BundleName, Record<string, unknown> | null>>;

/** The bundle each bundle section needs: a missing one skips the section with a reason */
const SECTION_BUNDLES: Readonly<Record<string, BundleName>> = {
  sets: 'sets',
  'class-skills': 'skilldetails',
  'item-skills': 'skilldetails',
  affixes: 'affixes',
  cube: 'cube',
  specializations: 'specializations',
  mercenaries: 'mercenaries',
  enhance: 'enhance',
  crafting: 'crafting',
  areas: 'areas',
  elixirs: 'elixirs',
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function parseJson(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readBundles(read: (file: string) => string | null): BundleSet {
  return Object.fromEntries(BUNDLE_NAMES.map((name) => [name, parseJson(read(`${GAME_DATA_DIR}/${name}.json`))]));
}

// ---------------------------------------------------------------------------------------------------------------------
// Docs pages (the app's runtime parsers, with a jsdom DOM)

type Lookup = Map<string, unknown>;

interface Parsers {
  parseGemsHtml: (html: string) => { name: string; reqLevel: number }[];
  parseEsrRunesHtml: (html: string) => { name: string; reqLevel: number; tier: number; points?: number }[];
  parseLodRunesHtml: (html: string) => { name: string; reqLevel: number; tier: number; order: number; points?: number }[];
  parseKanjiRunesHtml: (html: string) => { name: string; reqLevel: number }[];
  parseCrystalsHtml: (html: string) => unknown[];
  parseRunewordsHtml: (html: string, points?: Lookup, reqLevels?: Lookup, priorities?: Lookup, gemReqLevels?: Lookup) => unknown[];
  parseGemwordsHtml: (html: string, gemReqLevels?: Lookup) => unknown[];
  parseHtmUniqueItems: (html: string, page: string) => unknown[];
  parseMythicalUniques: (html: string) => unknown[];
  parseAscendanciesPage: (html: string) => unknown;
  DEFAULT_ESR_RUNE_POINTS: Record<string, number | undefined>;
  DEFAULT_LOD_RUNE_POINTS: Record<string, number | undefined>;
}

async function loadParsers(): Promise<Parsers> {
  // jsdom (a devDependency) ships no types; a variable specifier keeps tsc from looking for them
  const jsdomModule: string = 'jsdom';
  const { JSDOM } = (await import(jsdomModule)) as { JSDOM: new () => { window: Record<string, unknown> } };
  const window = new JSDOM().window;
  for (const name of ['DOMParser', 'Node', 'Element', 'HTMLElement', 'Text', 'NodeFilter'])
    (globalThis as Record<string, unknown>)[name] = window[name];
  const dir = 'features/data-sync/parsers';
  const modules = await Promise.all(
    [
      `${dir}/gemsParser.ts`,
      `${dir}/esrRunesParser.ts`,
      `${dir}/lodRunesParser.ts`,
      `${dir}/kanjiRunesParser.ts`,
      `${dir}/crystalsParser.ts`,
      `${dir}/runewordsParser.ts`,
      `${dir}/gemwordsParser.ts`,
      `${dir}/htmUniqueItemsParser.ts`,
      `${dir}/mythicalUniquesParser.ts`,
      `${dir}/ascendanciesParser.ts`,
      'features/data-sync/constants/defaultRunePoints.ts',
    ].map((path) => importSrc<Partial<Parsers>>(path))
  );
  return Object.assign({}, ...modules) as Parsers;
}

/** The parsers' output for the pages `read` returns (a page that is missing parses as an empty page) */
function parsePages(parsers: Parsers, read: (page: string) => string | null): PagesDump {
  // The parsers log their progress for the browser console
  const log = console.log;
  console.log = () => undefined;
  try {
    const page = (name: string) => read(name) ?? '<html><body></body></html>';
    const gemsHtml = page('gems.htm');
    const gems = parsers.parseGemsHtml(gemsHtml);
    const esrRunes = parsers.parseEsrRunesHtml(gemsHtml);
    const lodRunes = parsers.parseLodRunesHtml(gemsHtml);
    const kanjiRunes = parsers.parseKanjiRunesHtml(gemsHtml);
    // The lookups the app builds before it parses the runeword page (points, required levels, sort priority)
    const points: Lookup = new Map();
    for (const [category, runes, defaults] of [
      ['esrRunes', esrRunes, parsers.DEFAULT_ESR_RUNE_POINTS],
      ['lodRunes', lodRunes, parsers.DEFAULT_LOD_RUNE_POINTS],
    ] as const)
      for (const rune of runes) {
        const value = rune.points ?? defaults[rune.name];
        if (value === undefined) continue;
        const info = { points: value, tier: rune.tier, category };
        points.set(rune.name, info);
        points.set(`${category}:${rune.name}`, info);
      }
    const reqLevels: Lookup = new Map([...esrRunes, ...lodRunes, ...kanjiRunes].map((rune) => [rune.name, rune.reqLevel]));
    const priorities: Lookup = new Map();
    for (const rune of esrRunes) priorities.set(rune.name, rune.tier * 100).set(`esrRunes:${rune.name}`, rune.tier * 100);
    for (const rune of kanjiRunes) priorities.set(rune.name, 800).set(`kanjiRunes:${rune.name}`, 800);
    for (const rune of lodRunes) priorities.set(rune.name, 900 + rune.order).set(`lodRunes:${rune.name}`, 900 + rune.order);
    const gemReqLevels: Lookup = new Map(gems.map((gem) => [gem.name, gem.reqLevel]));
    return {
      gems,
      esrRunes,
      lodRunes,
      kanjiRunes,
      crystals: parsers.parseCrystalsHtml(gemsHtml),
      runewords: parsers.parseRunewordsHtml(page('runewords.htm'), points, reqLevels, priorities, gemReqLevels),
      gemwords: parsers.parseGemwordsHtml(page('gemwords.htm'), gemReqLevels),
      uniqueWeapons: parsers.parseHtmUniqueItems(page('unique_weapons.htm'), 'weapons'),
      uniqueArmors: parsers.parseHtmUniqueItems(page('unique_armors.htm'), 'armors'),
      uniqueOthers: parsers.parseHtmUniqueItems(page('unique_others.htm'), 'others'),
      mythicals: parsers.parseMythicalUniques(page('unique_mythicals.htm')),
      ascendancies: parsers.parseAscendanciesPage(page('ascendancies.htm')),
    } as unknown as PagesDump;
  } finally {
    console.log = log;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Skill values per level (the app's skill calculator)

interface TableCell {
  text: string;
  unavailable?: true;
}

interface SkillCalcModule {
  indexSkillCalc: (bundle: unknown) => { record: (id: string) => unknown };
  skillTable: (skill: unknown, index: unknown, levels: readonly number[]) => { cells: TableCell[] }[];
  factTable: (skill: unknown, index: unknown, levels: readonly number[]) => { cells: TableCell[] }[];
}

/**
 * "Fire Damage: 10-20 | 55-70 | …" (one value per level), or the line once when it does not change with the level; a
 * cell with several tooltip lines gives one line each
 */
function levelLines(cells: readonly TableCell[]): string[] {
  const perCell = cells.map((cell) => (cell.unavailable === true ? null : cell.text.split('\n').map((line) => line.trim())));
  const shown = perCell.filter((lines): lines is string[] => lines !== null);
  if (shown.length === 0) return [];
  const count = shown[0].length;
  if (shown.some((lines) => lines.length !== count))
    return [mergeLevelTexts(perCell.map((lines) => (lines === null ? '?' : lines.join(' '))))];
  return Array.from({ length: count }, (_, index) => mergeLevelTexts(perCell.map((lines) => (lines === null ? '?' : lines[index]))));
}

function skillLevelLines(calc: SkillCalcModule, bundle: Record<string, unknown> | null | undefined, failures: string[]): SkillLevelLines {
  if (bundle == null) return () => [];
  const index = calc.indexSkillCalc(bundle);
  return (id) => {
    const record = index.record(id);
    if (record === undefined) return [];
    try {
      return [...calc.skillTable(record, index, SKILL_LEVELS), ...calc.factTable(record, index, SKILL_LEVELS)]
        .flatMap((row) => levelLines(row.cells))
        .filter((line) => line !== '');
    } catch (error) {
      failures.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The diff

interface DiffOptions {
  esrDir: string;
  inputs: Omit<ChangesInputs, 'skipped'>;
}

interface Diffed {
  names: { from: string; to: string };
  inputs: ChangesInputs;
  diffs: Partial<Record<string, SectionDiff>>;
}

async function computeDiff(options: DiffOptions): Promise<Diffed> {
  const { esrDir, inputs } = options;
  const fromCommit = resolveCommit(esrDir, inputs.esrFrom);
  const toCommit = resolveCommit(esrDir, inputs.esrTo);
  if (toCommit === null) fail(`${inputs.esrTo} is not a revision of ${esrDir}.`);
  if (fromCommit === null && inputs.oldPagesJson === undefined)
    fail(`${inputs.esrFrom} is not a revision of ${esrDir} (a shallow clone? fetch it, or pass --old-pages-json).`);
  const showEsr = (commit: string | null) => (path: string) => (commit === null ? null : runGit(esrDir, ['show', `${commit}:${path}`]));
  const versionAt = (commit: string | null, fallback: string) =>
    parseLauncherMetadata(showEsr(commit)(LAUNCHER_METADATA_FILE)).modVersion ?? fallback;
  const names = { from: versionAt(fromCommit, inputs.esrFrom), to: versionAt(toCommit, inputs.esrTo) };
  const skipped: Partial<Record<string, string>> = {};

  // Docs pages
  const parsers = await loadParsers();
  const newPages = parsePages(parsers, (page) => showEsr(toCommit)(`docs/${page}`));
  if (pageRowCount(newPages) === 0)
    fail(`The app's parsers read 0 rows from docs/*.htm at ${inputs.esrTo}: fix the parsers (src/features/data-sync/parsers/) first.`);
  let oldPages: PagesDump;
  if (inputs.oldPagesJson !== undefined) oldPages = JSON.parse(readFileSync(resolve(inputs.oldPagesJson), 'utf8')) as PagesDump;
  else {
    oldPages = parsePages(parsers, (page) => showEsr(fromCommit)(`docs/${page}`));
    if (pageRowCount(oldPages) === 0)
      fail(
        `The app's parsers read 0 rows from docs/*.htm at ${inputs.esrFrom}: the page markup of that release is not the one they were written for.\n` +
          'Pass --old-pages-json <file>: a JSON dump of what the previous parsers returned for the old pages (the keys of PagesDump in scripts/lib/esrChangesSources.ts:\n' +
          'runewords, gemwords, uniqueWeapons, uniqueArmors, uniqueOthers, mythicals, gems, esrRunes, lodRunes, kanjiRunes, crystals, ascendancies).'
      );
  }

  // Bundles
  const oldBundles = readBundles((file) => runGit(REPO_ROOT, ['show', `${inputs.appRef}:${file}`]));
  const newBundles = readBundles((file) => (existsSync(join(REPO_ROOT, file)) ? readFileSync(join(REPO_ROOT, file), 'utf8') : null));
  const calc = await importSrc<SkillCalcModule>('features/game-data/engine/skillCalc/index.ts');
  const failures: string[] = [];
  const oldThings: Partial<Record<string, Thing[]>> = {
    ...pageThings(oldPages),
    ...bundleThings(oldBundles, skillLevelLines(calc, oldBundles.skillcalc, failures)),
  };
  const newThings: Partial<Record<string, Thing[]>> = {
    ...pageThings(newPages),
    ...bundleThings(newBundles, skillLevelLines(calc, newBundles.skillcalc, failures)),
  };
  if (failures.length > 0)
    console.warn(`Skill values not evaluated for ${String(failures.length)} skills: ${failures.slice(0, 5).join('; ')}`);

  const diffs: Partial<Record<string, SectionDiff>> = {};
  for (const section of CHANGE_SECTIONS) {
    const before = oldThings[section.id];
    const after = newThings[section.id];
    if (before === undefined || after === undefined) {
      const bundle = SECTION_BUNDLES[section.id];
      skipped[section.id] = PAGE_SECTIONS.includes(section.id)
        ? 'the docs page could not be read.'
        : `${GAME_DATA_DIR}/${bundle}.json is missing ${before === undefined ? `at ${inputs.appRef}` : 'in the working tree'}.`;
      continue;
    }
    let diff = diffSection(section.id, before, after, CHANGE_RULES);
    if (section.id === 'runewords')
      diff = dropUnprintedRunewordRows(diff, section.id, before, after, newBundles.runewords as TxtRunewords | null);
    diffs[section.id] = diff;
  }
  return { names, inputs: { ...inputs, skipped }, diffs };
}

function summarise(diffed: Diffed): string {
  return CHANGE_SECTIONS.map((section) => {
    const diff = diffed.diffs[section.id];
    if (diff === undefined) return `  ${section.label}: not compared (${diffed.inputs.skipped[section.id] ?? ''})`;
    const collapsed = diff.collapsed.map((note) => `${note.rule} ${String(note.count)}`).join(', ');
    return `  ${section.label}: ${String(diff.entries.length)}${collapsed === '' ? '' : ` (collapsed: ${collapsed})`}`;
  }).join('\n');
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      init: { type: 'boolean', default: false },
      in: { type: 'string' },
      out: { type: 'string' },
      from: { type: 'string' },
      to: { type: 'string' },
      esr: { type: 'string' },
      'app-ref': { type: 'string' },
      'old-pages-json': { type: 'string' },
      carry: { type: 'string' },
      'no-verify': { type: 'boolean', default: false },
    },
  });
  if (values.out === undefined) fail('Needs --out <file>.');
  const out = resolve(values.out);
  const esrDir = resolveEsrDir(values.esr);

  if (values.init) {
    if (values.from === undefined || values.to === undefined) fail('--init needs --from <old ESR revision> and --to <new ESR revision>.');
    const diffed = await computeDiff({
      esrDir,
      inputs: {
        esrFrom: values.from,
        esrTo: values.to,
        appRef: values['app-ref'] ?? 'HEAD',
        ...(values['old-pages-json'] === undefined ? {} : { oldPagesJson: resolve(values['old-pages-json']) }),
      },
    });
    let skeleton = changesSkeleton(diffed.names, diffed.inputs, CHANGE_SECTIONS, diffed.diffs);
    if (values.carry !== undefined) skeleton = carryOver(skeleton, JSON.parse(readFileSync(resolve(values.carry), 'utf8')) as ChangesFile);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(skeleton, null, 2)}\n`);
    const open = skeleton.entries.filter((entry) => entry.verdict === 'pending').length;
    console.log(
      `Wrote ${out}: ${String(skeleton.entries.length)} entries (${String(open)} to fill in), ESR ${diffed.names.from} → ${diffed.names.to}.`
    );
    console.log(summarise(diffed));
    const candidates = substitutionCandidates(skeleton.entries);
    if (candidates.length > 0) {
      console.log('Substitutions that explain many changed lines (a rewording or one change on many items? see CHANGE_RULES):');
      for (const candidate of candidates.slice(0, 12)) console.log(`  ${String(candidate.count)}× "${candidate.from}" → "${candidate.to}"`);
    }
    return;
  }

  if (values.in === undefined) fail('Needs --in <changes.json>, or --init to create it.');
  const file = JSON.parse(readFileSync(resolve(values.in), 'utf8')) as ChangesFile;
  let fresh = null;
  if (!values['no-verify']) {
    const diffed = await computeDiff({
      esrDir,
      inputs: {
        esrFrom: values.from ?? file.inputs.esrFrom,
        esrTo: values.to ?? file.inputs.esrTo,
        appRef: values['app-ref'] ?? file.inputs.appRef,
        ...(values['old-pages-json'] !== undefined
          ? { oldPagesJson: resolve(values['old-pages-json']) }
          : file.inputs.oldPagesJson === undefined
            ? {}
            : { oldPagesJson: file.inputs.oldPagesJson }),
      },
    });
    fresh = CHANGE_SECTIONS.flatMap((section) => diffed.diffs[section.id]?.entries ?? []);
  }
  const errors = changesErrors(file, fresh);
  if (errors.length > 0) {
    const shown = errors.slice(0, 60).map((error) => `  - ${error}`);
    fail(
      `${values.in} is not complete (${String(errors.length)} problems):\n${shown.join('\n')}${errors.length > shown.length ? '\n  …' : ''}`
    );
  }

  mkdirSync(dirname(out), { recursive: true });
  const htmlPath = htmlPathOf(out);
  writeFileSync(htmlPath, renderChanges(file));
  // A report with hundreds of table rows takes Chrome longer than the patch-note check
  const printed = printReport(htmlPath, out, 300_000);
  if (printed === 'no-chrome') {
    console.warn(`No Chrome found (set CHROME_PATH): wrote only ${htmlPath}`);
    return;
  }
  if (printed === 'failed') fail(`Chrome did not write ${out}; the page is at ${htmlPath}`);
  console.log(`Wrote ${out} and ${htmlPath}`);
}

await main();
