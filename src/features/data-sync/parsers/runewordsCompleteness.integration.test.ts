/**
 * Comprehensive integration test — the source of truth for runeword data parsing.
 *
 * This test verifies EVERY runeword parsed by our pipeline matches the original HTML
 * source, and that all calculated fields (reqLevel, sortKey, isLod, tierPointTotals) are correct.
 *
 * It replicates the full data sync pipeline from dataSyncSaga:
 * 1. Parse rune data from gems.htm (ESR, LoD, Kanji)
 * 2. Build lookup maps (runePoints, runeReqLevel, runePriority)
 * 3. Parse runewords from runewords.htm WITH all lookups
 * 4. Verify every field against raw HTML extraction
 *
 * This test should catch:
 * - Parsing regressions from code changes
 * - Data changes from ESR version updates
 * - HTML entity encoding issues
 * - Column mapping correctness (weapon/helm/armor)
 * - Calculated field correctness (reqLevel, sortKey, isLod, tierPointTotals)
 * - Display expansion logic (expandRunewordsByColumn)
 * - Item category mapping completeness
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  parseRunewordsHtml,
  type RunePointsLookup,
  type RuneReqLevelLookup,
  type RunePriorityLookup,
  type GemReqLevelLookup,
} from './runewordsParser';
import { parseEsrRunesHtml } from './esrRunesParser';
import { parseLodRunesHtml } from './lodRunesParser';
import { parseKanjiRunesHtml } from './kanjiRunesParser';
import { parseGemsHtml, isGemName } from './gemsParser';
import { extractValue, detectValueType } from './shared/parserUtils';
import { DEFAULT_ESR_RUNE_POINTS, DEFAULT_LOD_RUNE_POINTS } from '../constants/defaultRunePoints';
import { getRelevantCategories, getItemCategory } from '@/core/utils/itemCategoryMapping';
import { expandRunewordsByColumn } from '@/features/runewords/utils/filteringHelpers';
import type { EsrRune, LodRune, KanjiRune, Runeword } from '@/core/db/models';
import { decodeHtmlEntities, stripHtmlTags } from '@/lib/html';

// ─── Fixtures ────────────────────────────────────────────────────────────────

const runewordsHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/runewords.htm'), 'utf-8');
const gemsHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/gems.htm'), 'utf-8');

// ─── Parse rune data (same as dataSyncSaga) ──────────────────────────────────

const esrRunes = parseEsrRunesHtml(gemsHtml);
const lodRunes = parseLodRunesHtml(gemsHtml);
const kanjiRunes = parseKanjiRunesHtml(gemsHtml);
const gems = parseGemsHtml(gemsHtml);

// ─── Build lookup maps (replicating dataSyncSaga exactly) ────────────────────

function buildRunePointsLookup(esr: readonly EsrRune[], lod: readonly LodRune[]): RunePointsLookup {
  const lookup: RunePointsLookup = new Map();
  for (const rune of esr) {
    const info =
      rune.points !== undefined
        ? { points: rune.points, tier: rune.tier, category: 'esrRunes' as const }
        : rune.name in DEFAULT_ESR_RUNE_POINTS
          ? { points: DEFAULT_ESR_RUNE_POINTS[rune.name], tier: rune.tier, category: 'esrRunes' as const }
          : null;
    if (info) {
      lookup.set(rune.name, info);
      lookup.set(`esrRunes:${rune.name}`, info);
    }
  }
  for (const rune of lod) {
    const info =
      rune.points !== undefined
        ? { points: rune.points, tier: rune.tier, category: 'lodRunes' as const }
        : rune.name in DEFAULT_LOD_RUNE_POINTS
          ? { points: DEFAULT_LOD_RUNE_POINTS[rune.name], tier: rune.tier, category: 'lodRunes' as const }
          : null;
    if (info) {
      lookup.set(rune.name, info);
      lookup.set(`lodRunes:${rune.name}`, info);
    }
  }
  return lookup;
}

function buildRuneReqLevelLookup(esr: readonly EsrRune[], lod: readonly LodRune[], kanji: readonly KanjiRune[]): RuneReqLevelLookup {
  const lookup: RuneReqLevelLookup = new Map();
  for (const rune of esr) lookup.set(rune.name, rune.reqLevel);
  for (const rune of lod) lookup.set(rune.name, rune.reqLevel);
  for (const rune of kanji) lookup.set(rune.name, rune.reqLevel);
  return lookup;
}

function buildRunePriorityLookup(esr: readonly EsrRune[], lod: readonly LodRune[], kanji: readonly KanjiRune[]): RunePriorityLookup {
  const lookup: RunePriorityLookup = new Map();
  for (const rune of esr) {
    lookup.set(rune.name, rune.tier * 100);
    lookup.set(`esrRunes:${rune.name}`, rune.tier * 100);
  }
  for (const rune of kanji) {
    lookup.set(rune.name, 800);
    lookup.set(`kanjiRunes:${rune.name}`, 800);
  }
  for (const rune of lod) {
    lookup.set(rune.name, 900 + rune.order);
    lookup.set(`lodRunes:${rune.name}`, 900 + rune.order);
  }
  return lookup;
}

const runePointsLookup = buildRunePointsLookup(esrRunes, lodRunes);
const runeReqLevelLookup = buildRuneReqLevelLookup(esrRunes, lodRunes, kanjiRunes);
const runePriorityLookup = buildRunePriorityLookup(esrRunes, lodRunes, kanjiRunes);

// Build gem reqLevel lookup (same as dataSyncSaga)
const gemReqLevelLookup: GemReqLevelLookup = new Map();
for (const gem of gems) {
  gemReqLevelLookup.set(gem.name, gem.reqLevel);
}

// ─── Parse runewords WITH all lookups (full pipeline) ────────────────────────

const parsedRunewords = parseRunewordsHtml(runewordsHtml, runePointsLookup, runeReqLevelLookup, runePriorityLookup, gemReqLevelLookup);

// ─── Independent raw extraction helpers ──────────────────────────────────────
// These intentionally re-implement extraction logic to verify the parser.

function norm(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** A row's cell by its column label, among the row's own children (the parser looks at any depth). */
function rawCell(row: Element, label: string): Element {
  const cell = [...row.children].find((child) => child.getAttribute('data-label') === label);
  if (!cell) throw new Error(`row without a "${label}" cell: ${row.outerHTML.slice(0, 200)}`);
  return cell;
}

/** The name cell: the first cell of the row, `<span class="gold rw-name">Name</span><br>(N Socket)<br>Req Lvl: N`. */
function rawNameCell(row: Element): Element {
  const cell = row.firstElementChild;
  if (!cell) throw new Error('row without cells');
  return cell;
}

function rawExtractName(cell: Element): string {
  return norm(cell.querySelector('span.rw-name')?.textContent ?? '');
}

interface RawSockets {
  sockets: number;
  socketsMax?: number;
}

/**
 * Sockets are shown either as "(N Socket)" or, for recipes accepting optional jewels,
 * as a range "(N-M Socket)". `sockets` is always the base/minimum count.
 */
function rawExtractSockets(cell: Element): RawSockets {
  const text = cell.textContent ?? '';
  const range = /\((\d+)\s*-\s*(\d+)\s*Socket\)/i.exec(text);
  if (range) {
    const sockets = parseInt(range[1], 10);
    const max = parseInt(range[2], 10);
    return max > sockets ? { sockets, socketsMax: max } : { sockets };
  }
  const m = /\((\d+)\s*Socket\)/i.exec(text);
  return m ? { sockets: parseInt(m[1], 10) } : { sockets: 0 };
}

/** Max number of optional jewels from a "(0-N) Jewels" string, or 0 when absent. */
function maxJewelsFrom(jewelInfo: string | undefined): number {
  if (jewelInfo === undefined) return 0;
  const m = /\(\d+-(\d+)\)/.exec(jewelInfo);
  return m ? parseInt(m[1], 10) : 0;
}

interface RawIngredients {
  /** Every <br> line of the cell as printed, jewel lines included */
  lines: string[];
  runes: string[];
  gems: string[];
  ingredients: string[];
  jewelInfo?: string;
}

/**
 * The ingredients as the "Runes" cell prints them: one <br> line per socketable, ESR / Kanji runes and gems in a
 * coloured <font>, LoD runes as plain text. Read from the visible cell on purpose: the parser takes the row's
 * `data-runes` list, so this is an independent source ("data-runes lists the Runes cell" checks the two agree).
 */
function rawExtractIngredients(cell: Element): RawIngredients {
  const lines = cell.innerHTML
    .split(/<br\s*\/?>/i)
    .map((part) => norm(decodeHtmlEntities(stripHtmlTags(part))))
    .filter((line) => line.length > 0);
  const runes: string[] = [];
  const gemsList: string[] = [];
  const ingredients: string[] = [];
  for (const text of lines) {
    if (text.endsWith(' Rune')) {
      runes.push(text);
      ingredients.push(text);
    } else if (isGemName(text)) {
      gemsList.push(text);
      ingredients.push(text);
    }
  }
  // Optional jewels: a "(0-3) Jewels" line; required jewels: bare "Jewel" lines. A row may have both
  // ("(0-2) Jewels" + one "Jewel" line): the parser reports the row's whole jewel range, "(1-3) Jewels"
  const jewelMatch = /\((\d+)(?:-(\d+))?\) Jewels?/.exec(lines.join(' '));
  const requiredJewels = lines.filter((line) => line === 'Jewel').length;
  const minJewels = requiredJewels + (jewelMatch ? parseInt(jewelMatch[1], 10) : 0);
  const maxJewels = requiredJewels + (jewelMatch ? parseInt(jewelMatch[2] ?? jewelMatch[1], 10) : 0);
  const jewelInfo =
    maxJewels === 0
      ? undefined
      : minJewels === maxJewels
        ? `(${String(maxJewels)}) Jewel${maxJewels > 1 ? 's' : ''}`
        : `(${String(minJewels)}-${String(maxJewels)}) Jewels`;
  return { lines, runes, gems: gemsList, ingredients, jewelInfo };
}

/** Number of required jewels: the "(N) Jewels" count, or the lower end of a "(N-M) Jewels" range; 0 without jewels. */
function requiredJewelsFrom(jewelInfo: string | undefined): number {
  const m = jewelInfo === undefined ? null : /^\((\d+)(?:-\d+)?\) Jewels?$/.exec(jewelInfo);
  return m ? parseInt(m[1], 10) : 0;
}

function rawExtractAllowedItems(cell: Element): { allowedItems: string[]; excludedItems: string[] } {
  const html = cell.innerHTML;
  const items = html
    .split(/<br\s*\/?>/i)
    .map((s) => stripHtmlTags(s).replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0);
  const exIdx = items.findIndex((s) => s === 'Excluded:');
  if (exIdx === -1) return { allowedItems: items, excludedItems: [] };
  return { allowedItems: items.slice(0, exIdx), excludedItems: items.slice(exIdx + 1) };
}

/** A printed line as the parser stores it: tags and entities gone, the unfilled bleed duration read as "over time". */
function rawLine(html: string): string {
  // The pages print the bleed duration's printf format unfilled; the parser reads it as "over time"
  return norm(decodeHtmlEntities(stripHtmlTags(html))).replace(/ over %\.\d*f seconds\b/g, ' over time');
}

/** The raw <br> lines of the "Bonuses" cell (`<div class="s">line<br>line</div>`): the runeword's own bonuses. */
function rawExtractCellAffixes(cell: Element): string[] {
  return cell.innerHTML
    .split(/<br\s*\/?>/i)
    .map((line) => rawLine(line))
    .filter((line) => line.length > 0);
}

interface RawSocketableGroup {
  label: string;
  /** One entry per socketable: a line marked "×N" is listed N times */
  lines: string[];
}

/**
 * The groups of the "Socketable Bonuses" cell: one `.rws-set` per group of bases, an optional `.rws-label`, then one
 * `<div class="s">` per bonus. A bonus that several socketables give is printed once with
 * `<span class="rws-x">×N</span>`; the parser stores it N times, as the page printed it before ESR 3.4.
 */
function rawExtractSocketableGroups(cell: Element): RawSocketableGroup[] {
  return [...cell.querySelectorAll('div.rws-set')].map((set) => {
    const lines: string[] = [];
    for (const child of set.children) {
      if (!child.classList.contains('s')) continue;
      const marker = child.querySelector('span.rws-x');
      const times = marker ? parseInt(/\d+/.exec(marker.textContent ?? '')?.[0] ?? '', 10) : 1;
      const text = rawLine(marker ? child.innerHTML.replace(marker.outerHTML, '') : child.innerHTML);
      for (let n = 0; n < times; n++) lines.push(text);
    }
    return { label: norm([...set.children].find((child) => child.classList.contains('rws-label'))?.textContent ?? ''), lines };
  });
}

/** "Req Lvl: N" as the page prints it in the name cell. */
function rawExtractReqLevel(cell: Element): number | undefined {
  const m = /Req Lvl:\s*(\d+)/i.exec(cell.textContent ?? '');
  return m ? parseInt(m[1], 10) : undefined;
}

/**
 * The parser re-joins hard-wrapped lines (one affix split over several <br> lines).
 * Instead of re-implementing that heuristic, regroup the raw <br> lines so that
 * consecutive lines are joined wherever the parser joined them. Any dropped, altered or
 * reordered text makes the regrouping fail, and the raw lines are returned unchanged so
 * the `toEqual` assertion shows a useful diff.
 */
function regroupRawLines(rawLines: readonly string[], parsedLines: readonly string[]): string[] {
  const regrouped: string[] = [];
  let index = 0;
  for (const parsed of parsedLines) {
    let joined = '';
    while (index < rawLines.length && joined.length < parsed.length) {
      joined = joined ? `${joined} ${rawLines[index]}` : rawLines[index];
      index++;
    }
    if (joined !== parsed) return [...rawLines];
    regrouped.push(joined);
  }
  return index === rawLines.length ? regrouped : [...rawLines];
}

// ─── Parse raw HTML DOM ──────────────────────────────────────────────────────

const domParser = new DOMParser();
const doc = domParser.parseFromString(runewordsHtml, 'text/html');
const rows = doc.querySelectorAll('div.recipeRow');

/**
 * The fewest rows the page can have (384 in ESR 3.4). The per-row checks below are generated from the rows found
 * here, so a page whose rows this file no longer finds would create no checks at all and pass.
 */
const MIN_RUNEWORD_ROWS = 380;

// ─── Build rune name sets for classification ────────────────────────────────

const esrRuneNames = new Set(esrRunes.map((r) => r.name));
const lodRuneNames = new Set(lodRunes.map((r) => r.name));
const kanjiRuneNames = new Set(kanjiRunes.map((r) => r.name));
const allRuneNames = new Set([...esrRuneNames, ...lodRuneNames, ...kanjiRuneNames]);

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: Per-runeword completeness (every field vs HTML source)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Per-runeword completeness check (every runeword vs HTML source)', () => {
  it('should find the rows of the page (a changed layout must not pass with no rows to check)', () => {
    expect(rows.length).toBeGreaterThanOrEqual(MIN_RUNEWORD_ROWS);
    // The parser has its own row selector: neither side may come up short
    expect(parsedRunewords.length).toBeGreaterThanOrEqual(MIN_RUNEWORD_ROWS);
    // Every element the page marks as a recipe is one of the rows checked below
    expect(doc.querySelectorAll('.recipeRow').length).toBe(rows.length);
    expect(doc.querySelectorAll('.rw-name').length).toBe(rows.length);
  });

  it('should have the same count of parsed runewords as HTML rows', () => {
    expect(parsedRunewords.length).toBe(rows.length);
  });

  it('should expand every "×N" marker of the page into N stored lines', () => {
    const markers = [...doc.querySelectorAll('.rws-x')];
    // 56 markers on 38 rows in ESR 3.4
    expect(markers.length).toBeGreaterThan(0);
    for (const marker of markers) {
      expect(marker.textContent, 'marker text').toMatch(/^×\d+$/);
      expect(marker.parentElement?.matches('.rws-set > .s'), `marker outside a bonus line: ${marker.parentElement?.outerHTML ?? ''}`).toBe(
        true
      );
    }
    const printedLines = doc.querySelectorAll('.recipeRow .rws-set > .s').length;
    const repeats = markers.reduce((sum, marker) => sum + parseInt(/\d+/.exec(marker.textContent ?? '')?.[0] ?? '1', 10) - 1, 0);
    const storedLines = parsedRunewords.reduce(
      (sum, rw) => sum + (rw.socketableBonuses ?? []).reduce((n, g) => n + g.affixes.length, 0),
      0
    );
    expect(storedLines).toBe(printedLines + repeats);
    for (const rw of parsedRunewords) {
      for (const affix of (rw.socketableBonuses ?? []).flatMap((group) => group.affixes)) {
        expect(affix.rawText, `${rw.name} v${String(rw.variant)}`).not.toMatch(/×/);
      }
    }
  });

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const nameCell = rawNameCell(row);
    const rawName = rawExtractName(nameCell);
    const rawSockets = rawExtractSockets(nameCell);
    const rawIngredients = rawExtractIngredients(rawCell(row, 'Runes'));
    const rawRunes = rawIngredients.runes;
    const rawItems = rawExtractAllowedItems(rawCell(row, 'Allowed Items'));
    const rawAffixLines = rawExtractCellAffixes(rawCell(row, 'Bonuses'));
    const rawGroups = rawExtractSocketableGroups(rawCell(row, 'Socketable Bonuses'));

    describe(`[${String(i + 1)}] ${rawName || `(row ${String(i)})`}`, () => {
      it('name', () => {
        expect(rawName).not.toBe('');
        expect(parsedRunewords[i].name).toBe(rawName);
      });

      it('sockets', () => {
        expect(parsedRunewords[i].sockets).toBe(rawSockets.sockets);
      });

      it('socketsMax', () => {
        expect(parsedRunewords[i].socketsMax).toBe(rawSockets.socketsMax);
      });

      it('data-runes lists the Runes cell', () => {
        expect((row.getAttribute('data-runes') ?? '').split('|')).toEqual(rawIngredients.lines);
      });

      it('runes', () => {
        expect(parsedRunewords[i].runes).toEqual(rawRunes);
      });

      it('allowed items', () => {
        expect([...parsedRunewords[i].allowedItems]).toEqual(rawItems.allowedItems);
      });

      it('excluded items', () => {
        expect([...parsedRunewords[i].excludedItems]).toEqual(rawItems.excludedItems);
      });

      it('affixes (runeword bonuses)', () => {
        const parsed = parsedRunewords[i].affixes.map((a) => a.rawText);
        expect(parsed).toEqual(regroupRawLines(rawAffixLines, parsed));
      });

      it('per-column affixes match the "Bonuses" cell', () => {
        // One "Bonuses" list, copied into the columns the row's bases use (the others stay empty)
        const { weaponsGloves, helmsBoots, armorShieldsBelts } = parsedRunewords[i].columnAffixes;
        const columns = [weaponsGloves, helmsBoots, armorShieldsBelts].map((column) => column.map((a) => a.rawText));
        const filled = columns.filter((column) => column.length > 0);
        expect(filled.length).toBeGreaterThan(0);
        for (const column of filled) expect(column).toEqual(regroupRawLines(rawAffixLines, column));
      });

      it('gems', () => {
        expect([...parsedRunewords[i].gems]).toEqual(rawIngredients.gems);
      });

      it('ingredients', () => {
        expect([...parsedRunewords[i].ingredients]).toEqual(rawIngredients.ingredients);
      });

      it('jewelInfo', () => {
        expect(parsedRunewords[i].jewelInfo).toEqual(rawIngredients.jewelInfo);
      });

      it('ingredient count plus required jewels equals socket count', () => {
        const requiredJewels = requiredJewelsFrom(parsedRunewords[i].jewelInfo);
        expect(parsedRunewords[i].ingredients.length + requiredJewels).toBe(parsedRunewords[i].sockets);
      });

      it('reqLevel is the one the page prints', () => {
        const rawReqLevel = rawExtractReqLevel(nameCell);
        expect(rawReqLevel).toBeDefined();
        expect(parsedRunewords[i].reqLevel).toBe(rawReqLevel);
      });

      it('socketable bonus groups match the "Socketable Bonuses" cell', () => {
        const groups = parsedRunewords[i].socketableBonuses ?? [];
        expect(rawGroups.length).toBeGreaterThan(0);
        expect(groups.map((group) => group.label)).toEqual(rawGroups.map((group) => group.label));
        groups.forEach((group, index) => {
          // Every bonus is its own block on the page: one stored line each, never joined
          expect(group.affixes.map((a) => a.rawText)).toEqual(rawGroups[index].lines);
        });
      });

      it('runes + gems equals ingredients', () => {
        expect(parsedRunewords[i].runes.length + parsedRunewords[i].gems.length).toBe(parsedRunewords[i].ingredients.length);
      });
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: Calculated fields (reqLevel, sortKey, isLod, tierPointTotals)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Calculated fields (reqLevel, sortKey, isLod, tierPointTotals)', () => {
  describe('reqLevel', () => {
    it('every runeword should have a non-negative reqLevel', () => {
      for (const rw of parsedRunewords) {
        expect(rw.reqLevel, `${rw.name} v${String(rw.variant)}`).toBeGreaterThanOrEqual(0);
      }
    });

    it('reqLevel should equal the max reqLevel among its runes and gems', () => {
      // The page's "Req Lvl" wins; the name-keyed lookup reads shared Ko as the LoD rune (39, ESR Ko is 27)
      const sharedRunes = new Set([...esrRuneNames].filter((name) => lodRuneNames.has(name)));
      for (const rw of parsedRunewords) {
        if (!rw.isLod && rw.runes.some((rune) => sharedRunes.has(rune))) continue;
        const runeReqLevels = rw.runes.map((r) => runeReqLevelLookup.get(r) ?? 0);
        const gemReqLevels = rw.gems.map((g) => gemReqLevelLookup.get(g) ?? 0);
        const allReqLevels = [...runeReqLevels, ...gemReqLevels];
        const expectedReqLevel = allReqLevels.length > 0 ? Math.max(...allReqLevels) : 0;
        expect(rw.reqLevel, `${rw.name} v${String(rw.variant)}: reqLevel`).toBe(expectedReqLevel);
      }
    });

    it('all runes used in runewords should exist in our rune lookup', () => {
      const missingRunes = new Set<string>();
      for (const rw of parsedRunewords) {
        for (const rune of rw.runes) {
          if (!runeReqLevelLookup.has(rune)) {
            missingRunes.add(rune);
          }
        }
      }
      expect(missingRunes.size, `Runes used in runewords but missing from gems.htm: ${[...missingRunes].join(', ')}`).toBe(0);
    });
  });

  describe('sortKey and isLod', () => {
    it('every runeword (ESR, Kanji and LoD) should have sortKey = reqLevel', () => {
      for (const rw of parsedRunewords) {
        expect(rw.sortKey, `${rw.name} v${String(rw.variant)}`).toBe(rw.reqLevel);
      }
    });

    it('LoD runewords should contain at least one LoD-exclusive rune', () => {
      const lodRunewords = parsedRunewords.filter((rw) => rw.isLod);
      for (const rw of lodRunewords) {
        const hasLodExclusive = rw.runes.some((rune) => lodRuneNames.has(rune) && !esrRuneNames.has(rune) && !kanjiRuneNames.has(rune));
        expect(hasLodExclusive, `${rw.name} v${String(rw.variant)}: marked LoD but no LoD-exclusive rune`).toBe(true);
      }
    });

    it('ESR/Kanji runewords should NOT contain any LoD-exclusive rune', () => {
      const esrRunewords = parsedRunewords.filter((rw) => !rw.isLod);
      for (const rw of esrRunewords) {
        const lodExclusiveRunes = rw.runes.filter((rune) => lodRuneNames.has(rune) && !esrRuneNames.has(rune) && !kanjiRuneNames.has(rune));
        expect(
          lodExclusiveRunes.length,
          `${rw.name} v${String(rw.variant)}: ESR runeword has LoD-exclusive runes: ${lodExclusiveRunes.join(', ')}`
        ).toBe(0);
      }
    });

    it('should have both ESR and LoD runewords', () => {
      const esrCount = parsedRunewords.filter((rw) => !rw.isLod).length;
      const lodCount = parsedRunewords.filter((rw) => rw.isLod).length;
      expect(esrCount).toBeGreaterThan(0);
      expect(lodCount).toBeGreaterThan(0);
    });
  });

  describe('tierPointTotals', () => {
    it('every runeword should have tierPointTotals array', () => {
      for (const rw of parsedRunewords) {
        expect(Array.isArray(rw.tierPointTotals), `${rw.name} v${String(rw.variant)}`).toBe(true);
      }
    });

    it('tierPointTotals should only contain valid categories and tiers', () => {
      for (const rw of parsedRunewords) {
        for (const entry of rw.tierPointTotals) {
          expect(['esrRunes', 'lodRunes']).toContain(entry.category);
          expect(entry.tier).toBeGreaterThanOrEqual(1);
          expect(entry.totalPoints).toBeGreaterThan(0);
        }
      }
    });

    it('tierPointTotals should be sorted by category then tier', () => {
      for (const rw of parsedRunewords) {
        for (let j = 1; j < rw.tierPointTotals.length; j++) {
          const prev = rw.tierPointTotals[j - 1];
          const curr = rw.tierPointTotals[j];
          const cmp = prev.category.localeCompare(curr.category);
          if (cmp === 0) {
            expect(prev.tier, `${rw.name}: tier order within category`).toBeLessThan(curr.tier);
          } else {
            expect(cmp, `${rw.name}: category order`).toBeLessThan(0);
          }
        }
      }
    });

    it('tierPointTotals should match independently calculated values', () => {
      for (const rw of parsedRunewords) {
        // Independently recalculate
        const preferredCategory = rw.isLod ? 'lodRunes' : 'esrRunes';
        const expectedTotals = new Map<string, { tier: number; category: string; totalPoints: number }>();

        for (const runeName of rw.runes) {
          const info = runePointsLookup.get(`${preferredCategory}:${runeName}`) ?? runePointsLookup.get(runeName);
          if (!info) continue;
          const key = `${info.category}:${String(info.tier)}`;
          const existing = expectedTotals.get(key);
          if (existing) {
            existing.totalPoints += info.points;
          } else {
            expectedTotals.set(key, { tier: info.tier, category: info.category, totalPoints: info.points });
          }
        }

        const sorted = Array.from(expectedTotals.values()).sort((a, b) => {
          if (a.category !== b.category) return a.category.localeCompare(b.category);
          return a.tier - b.tier;
        });

        expect(rw.tierPointTotals, `${rw.name} v${String(rw.variant)}: tierPointTotals`).toEqual(sorted);
      }
    });

    it('Kanji runes should not contribute to tierPointTotals (no points system)', () => {
      for (const rw of parsedRunewords) {
        const hasKanjiRune = rw.runes.some((r) => kanjiRuneNames.has(r) && !esrRuneNames.has(r) && !lodRuneNames.has(r));
        if (hasKanjiRune) {
          // Kanji-only runes should not appear in tierPointTotals
          for (const entry of rw.tierPointTotals) {
            expect(entry.category, `${rw.name}: Kanji runes shouldn't have tier points`).not.toBe('kanjiRunes');
          }
        }
      }
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Affix structure validation (ALL columns, not just legacy)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Affix structure correctness (all columns)', () => {
  /** Collect all affixes with source info for iteration */
  function getAllAffixesWithSource(): Array<{ rw: Runeword; affix: Runeword['affixes'][0]; source: string }> {
    const results: Array<{ rw: Runeword; affix: Runeword['affixes'][0]; source: string }> = [];
    for (const rw of parsedRunewords) {
      for (const affix of rw.columnAffixes.weaponsGloves) {
        results.push({ rw, affix, source: 'weaponsGloves' });
      }
      for (const affix of rw.columnAffixes.helmsBoots) {
        results.push({ rw, affix, source: 'helmsBoots' });
      }
      for (const affix of rw.columnAffixes.armorShieldsBelts) {
        results.push({ rw, affix, source: 'armorShieldsBelts' });
      }
    }
    return results;
  }

  const allAffixes = getAllAffixesWithSource();

  it('every affix should have correct pattern (numbers replaced with #)', () => {
    for (const { rw, affix, source } of allAffixes) {
      const expectedPattern = affix.rawText.replace(/[+-]?\d+/g, '#');
      expect(affix.pattern, `${rw.name} [${source}]: "${affix.rawText}"`).toBe(expectedPattern);
    }
  });

  it('every affix should have correct value', () => {
    for (const { rw, affix, source } of allAffixes) {
      const expectedValue = extractValue(affix.rawText);
      expect(affix.value, `${rw.name} [${source}]: "${affix.rawText}"`).toEqual(expectedValue);
    }
  });

  it('every affix should have correct valueType', () => {
    for (const { rw, affix, source } of allAffixes) {
      const expectedType = detectValueType(affix.rawText);
      expect(affix.valueType, `${rw.name} [${source}]: "${affix.rawText}"`).toBe(expectedType);
    }
  });

  it('no affix should have whitespace issues', () => {
    for (const { rw, affix, source } of allAffixes) {
      expect(affix.rawText, `${rw.name} [${source}]: newline in rawText`).not.toMatch(/\n/);
      expect(affix.rawText, `${rw.name} [${source}]: double space in rawText`).not.toMatch(/\s{2,}/);
      expect(affix.rawText, `${rw.name} [${source}]: untrimmed rawText`).toBe(affix.rawText.trim());
    }
  });

  it('no affix should contain HTML tags', () => {
    for (const { rw, affix, source } of allAffixes) {
      expect(affix.rawText, `${rw.name} [${source}]: HTML tag in rawText`).not.toMatch(/<[^>]*>/);
    }
  });

  it('no affix should contain HTML entities (all columns)', () => {
    for (const { rw, affix, source } of allAffixes) {
      expect(affix.rawText, `${rw.name} [${source}]: "${affix.rawText}"`).not.toMatch(/&amp;|&lt;|&gt;|&quot;/);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: HTML entity decoding
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML entity decoding', () => {
  it('should decode &amp; to & in "Pierce Flesh & Bone" affixes', () => {
    // ESR 3.12 reworked several affix lists — only these runewords still grant "Pierce Flesh & Bone".
    const affectedNames = ['Maniac', 'White'];
    for (const name of affectedNames) {
      const rw = parsedRunewords.find((r) => r.name === name);
      expect(rw, `${name} not found`).toBeDefined();

      // Check all columns, not just legacy affixes
      const allColumnAffixes = [
        ...rw!.columnAffixes.weaponsGloves,
        ...rw!.columnAffixes.helmsBoots,
        ...rw!.columnAffixes.armorShieldsBelts,
      ];
      const fleshBoneAffix = allColumnAffixes.find((a) => a.rawText.includes('Pierce Flesh'));
      expect(fleshBoneAffix, `${name} should have Pierce Flesh & Bone affix in column data`).toBeDefined();
      expect(fleshBoneAffix!.rawText).toContain('Pierce Flesh & Bone');
      expect(fleshBoneAffix!.rawText).not.toContain('&amp;');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: Column differences and display expansion
// ═══════════════════════════════════════════════════════════════════════════════

describe('Column differences and display expansion', () => {
  /** Dynamically detect runewords with different bonuses across non-empty columns */
  function findRunewordsWithColumnDifferences(): Runeword[] {
    return parsedRunewords.filter((rw) => {
      const { weaponsGloves, helmsBoots, armorShieldsBelts } = rw.columnAffixes;
      const nonEmpty = [weaponsGloves, helmsBoots, armorShieldsBelts].filter((col) => col.length > 0);
      if (nonEmpty.length <= 1) return false;

      const first = nonEmpty[0].map((a) => a.rawText);
      return nonEmpty.some((col) => {
        const texts = col.map((a) => a.rawText);
        return texts.length !== first.length || texts.some((t, j) => t !== first[j]);
      });
    });
  }

  const rwsWithDiffs = findRunewordsWithColumnDifferences();

  // ESR 3.12 normalized runeword bonuses across the item-type columns, so no runeword in the
  // current data has column-specific bonuses and the expansion feature is effectively dormant.
  // The splitting mechanism itself is covered synthetically in
  // src/features/runewords/utils/filteringHelpers.test.ts — these tests only assert that real
  // data still flows through it unharmed, and will pick up column differences if ESR reintroduces them.
  it('should report how many runewords have column-specific bonuses', () => {
    expect(rwsWithDiffs.length).toBeGreaterThanOrEqual(0);
    console.log(`[Test] Runewords with column differences: ${String(rwsWithDiffs.length)}`);
  });

  it('runewords with column differences should have 2+ relevant categories', () => {
    for (const rw of rwsWithDiffs) {
      const categories = getRelevantCategories(rw.allowedItems);
      expect(categories.length, `${rw.name} v${String(rw.variant)}`).toBeGreaterThan(1);
    }
  });

  describe('expandRunewordsByColumn with real parsed data', () => {
    const expanded = expandRunewordsByColumn(parsedRunewords);

    it('should never drop entries (splits column-different runewords, passes the rest through)', () => {
      expect(expanded.length).toBeGreaterThanOrEqual(parsedRunewords.length);
    });

    it('split entries should have single-category allowedItems', () => {
      // Find runewords that were split (name appears more than in the original)
      const originalCounts = new Map<string, number>();
      for (const rw of parsedRunewords) {
        originalCounts.set(rw.name, (originalCounts.get(rw.name) ?? 0) + 1);
      }
      const expandedCounts = new Map<string, number>();
      for (const rw of expanded) {
        expandedCounts.set(rw.name, (expandedCounts.get(rw.name) ?? 0) + 1);
      }

      for (const [name, expandedCount] of expandedCounts) {
        const originalCount = originalCounts.get(name) ?? 0;
        if (expandedCount > originalCount) {
          // This runeword was split — each entry should map to at most 1 category
          const splitEntries = expanded.filter((rw) => rw.name === name);
          for (const entry of splitEntries) {
            const categories = getRelevantCategories(entry.allowedItems);
            expect(categories.length, `${name}: split entry should have exactly 1 category`).toBe(1);
          }
        }
      }
    });

    it('non-split runewords should be unchanged', () => {
      // Runewords without column differences should remain identical
      const nonDiffNames = new Set(
        parsedRunewords
          .filter((rw) => !rwsWithDiffs.some((d) => d.name === rw.name && d.variant === rw.variant))
          .map((rw) => `${rw.name}:${String(rw.variant)}`)
      );
      for (const rw of expanded) {
        const key = `${rw.name}:${String(rw.variant)}`;
        if (nonDiffNames.has(key)) {
          const original = parsedRunewords.find((o) => o.name === rw.name && o.variant === rw.variant);
          expect([...rw.allowedItems], `${key}: allowedItems`).toEqual([...original!.allowedItems]);
          expect(
            rw.affixes.map((a) => a.rawText),
            `${key}: affixes`
          ).toEqual(original!.affixes.map((a) => a.rawText));
        }
      }
    });

    it('every runeword with column differences should be split per category', () => {
      for (const rw of rwsWithDiffs) {
        const entries = expanded.filter((e) => e.name === rw.name && e.variant === rw.variant);
        const categories = getRelevantCategories(rw.allowedItems);
        expect(entries.length, `${rw.name} v${String(rw.variant)}: expanded entries`).toBeGreaterThan(1);
        expect(entries.length, `${rw.name} v${String(rw.variant)}: expanded entries`).toBeLessThanOrEqual(categories.length);
      }
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: Variant numbering
// ═══════════════════════════════════════════════════════════════════════════════

describe('Variant numbering correctness', () => {
  it('should assign sequential variant numbers starting from 1 for each name', () => {
    const byName = new Map<string, number[]>();
    for (const rw of parsedRunewords) {
      const existing = byName.get(rw.name) ?? [];
      existing.push(rw.variant);
      byName.set(rw.name, existing);
    }
    for (const [name, variants] of byName) {
      const expected = Array.from({ length: variants.length }, (_, j) => j + 1);
      expect(variants, `${name} has wrong variant numbers`).toEqual(expected);
    }
  });

  it('should have unique [name, variant] combinations', () => {
    const keys = new Set<string>();
    for (const rw of parsedRunewords) {
      const key = `${rw.name}:${String(rw.variant)}`;
      expect(keys.has(key), `Duplicate key: ${key}`).toBe(false);
      keys.add(key);
    }
  });

  it('multi-variant runewords should exist (at least one name with 2+ variants)', () => {
    const byName = new Map<string, number>();
    for (const rw of parsedRunewords) {
      byName.set(rw.name, (byName.get(rw.name) ?? 0) + 1);
    }
    const multiVariant = [...byName.entries()].filter(([, count]) => count > 1);
    expect(multiVariant.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: Item category mapping completeness
// ═══════════════════════════════════════════════════════════════════════════════

describe('Item category mapping completeness', () => {
  it('every item type used in runewords should map to a known category', () => {
    const unmappedItems = new Set<string>();
    for (const rw of parsedRunewords) {
      for (const item of rw.allowedItems) {
        if (getItemCategory(item) === null) {
          unmappedItems.add(item);
        }
      }
    }
    expect(unmappedItems.size, `Item types not mapped to any category: ${[...unmappedItems].join(', ')}`).toBe(0);
  });

  it('every excluded item type should also map to a known category', () => {
    const unmappedItems = new Set<string>();
    for (const rw of parsedRunewords) {
      for (const item of rw.excludedItems) {
        if (getItemCategory(item) === null) {
          unmappedItems.add(item);
        }
      }
    }
    expect(unmappedItems.size, `Excluded item types not mapped to any category: ${[...unmappedItems].join(', ')}`).toBe(0);
  });

  it('every runeword should have at least one relevant bonus category', () => {
    for (const rw of parsedRunewords) {
      const categories = getRelevantCategories(rw.allowedItems);
      expect(categories.length, `${rw.name} v${String(rw.variant)}: no relevant categories`).toBeGreaterThan(0);
    }
  });

  it('every runeword should have non-empty affixes in at least one relevant column', () => {
    for (const rw of parsedRunewords) {
      const categories = getRelevantCategories(rw.allowedItems);
      const hasAffixes = categories.some((cat) => rw.columnAffixes[cat].length > 0);
      expect(hasAffixes, `${rw.name} v${String(rw.variant)}: no affixes in any relevant column`).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: Rune data cross-validation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Rune data cross-validation', () => {
  it('all rune names used in runewords should exist in the parsed rune data', () => {
    const missingRunes = new Set<string>();
    for (const rw of parsedRunewords) {
      for (const rune of rw.runes) {
        if (!allRuneNames.has(rune)) {
          missingRunes.add(rune);
        }
      }
    }
    expect(missingRunes.size, `Runes in runewords but not in gems.htm: ${[...missingRunes].join(', ')}`).toBe(0);
  });

  it('shared runes (ESR + LoD) should have category-prefixed keys in lookups', () => {
    const sharedRunes = [...esrRuneNames].filter((name) => lodRuneNames.has(name));
    for (const runeName of sharedRunes) {
      expect(runePointsLookup.has(`esrRunes:${runeName}`), `${runeName}: missing esrRunes prefixed key`).toBe(true);
      expect(runePointsLookup.has(`lodRunes:${runeName}`), `${runeName}: missing lodRunes prefixed key`).toBe(true);
      expect(runePriorityLookup.has(`esrRunes:${runeName}`), `${runeName}: missing esrRunes priority key`).toBe(true);
      expect(runePriorityLookup.has(`lodRunes:${runeName}`), `${runeName}: missing lodRunes priority key`).toBe(true);
    }
  });

  it('ESR runes should have points info in runePointsLookup', () => {
    for (const rune of esrRunes) {
      const info = runePointsLookup.get(`esrRunes:${rune.name}`);
      expect(info, `${rune.name}: missing from runePointsLookup`).toBeDefined();
      expect(info!.category).toBe('esrRunes');
      expect(info!.tier).toBe(rune.tier);
      expect(info!.points).toBeGreaterThan(0);
    }
  });

  it('LoD runes should have points info in runePointsLookup', () => {
    for (const rune of lodRunes) {
      const info = runePointsLookup.get(`lodRunes:${rune.name}`);
      expect(info, `${rune.name}: missing from runePointsLookup`).toBeDefined();
      expect(info!.category).toBe('lodRunes');
      expect(info!.tier).toBe(rune.tier);
      expect(info!.points).toBeGreaterThan(0);
    }
  });

  it('runePriorityLookup should have correct priority ranges', () => {
    for (const rune of esrRunes) {
      const priority = runePriorityLookup.get(`esrRunes:${rune.name}`);
      expect(priority, `${rune.name}: missing ESR priority`).toBeDefined();
      expect(priority!).toBe(rune.tier * 100);
      expect(priority!).toBeGreaterThanOrEqual(100);
      expect(priority!).toBeLessThanOrEqual(700);
    }
    for (const rune of kanjiRunes) {
      const priority = runePriorityLookup.get(`kanjiRunes:${rune.name}`);
      expect(priority, `${rune.name}: missing Kanji priority`).toBeDefined();
      expect(priority!).toBe(800);
    }
    for (const rune of lodRunes) {
      const priority = runePriorityLookup.get(`lodRunes:${rune.name}`);
      expect(priority, `${rune.name}: missing LoD priority`).toBeDefined();
      expect(priority!).toBe(900 + rune.order);
      expect(priority!).toBeGreaterThanOrEqual(901);
      expect(priority!).toBeLessThanOrEqual(933);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 9: Data quality invariants and edge cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('Data quality invariants', () => {
  it('every runeword should have a non-empty name', () => {
    for (const rw of parsedRunewords) {
      expect(rw.name.length).toBeGreaterThan(0);
    }
  });

  it('socket count should always be between 1 and 6', () => {
    for (const rw of parsedRunewords) {
      expect(rw.sockets).toBeGreaterThanOrEqual(1);
      expect(rw.sockets).toBeLessThanOrEqual(6);
    }
  });

  it('all rune names should end with " Rune"', () => {
    for (const rw of parsedRunewords) {
      for (const rune of rw.runes) {
        expect(rune.endsWith(' Rune'), `${rw.name}: rune "${rune}" doesn't end with " Rune"`).toBe(true);
      }
    }
  });

  it('all gem names should be recognized by isGemName', () => {
    for (const rw of parsedRunewords) {
      for (const gem of rw.gems) {
        expect(isGemName(gem), `${rw.name}: gem "${gem}" not recognized by isGemName`).toBe(true);
      }
    }
  });

  it('gems and ingredients arrays should be present on all runewords', () => {
    for (const rw of parsedRunewords) {
      expect(Array.isArray(rw.gems), `${rw.name}: gems should be an array`).toBe(true);
      expect(Array.isArray(rw.ingredients), `${rw.name}: ingredients should be an array`).toBe(true);
    }
  });

  it('most runewords should have empty gems array', () => {
    const withGems = parsedRunewords.filter((rw) => rw.gems.length > 0);
    // Currently only Richesdotcom has gems
    expect(withGems.length).toBeGreaterThanOrEqual(1);
    expect(withGems.length).toBeLessThanOrEqual(10); // Reasonable upper bound
  });

  it('every runeword should have at least one affix', () => {
    const noAffixes = parsedRunewords.filter((rw) => rw.affixes.length === 0);
    expect(noAffixes.length, `Runewords with no affixes: ${noAffixes.map((rw) => `${rw.name} v${String(rw.variant)}`).join(', ')}`).toBe(0);
  });

  it('every runeword should have at least one allowed item type', () => {
    const noItems = parsedRunewords.filter((rw) => rw.allowedItems.length === 0);
    expect(noItems.length, `Runewords with no allowed items: ${noItems.map((rw) => `${rw.name} v${String(rw.variant)}`).join(', ')}`).toBe(
      0
    );
  });

  it('no allowed/excluded item should contain HTML tags', () => {
    for (const rw of parsedRunewords) {
      for (const item of [...rw.allowedItems, ...rw.excludedItems]) {
        expect(item).not.toMatch(/<[^>]*>/);
      }
    }
  });

  it('columnAffixes should always have all 3 categories', () => {
    for (const rw of parsedRunewords) {
      expect(Array.isArray(rw.columnAffixes.weaponsGloves)).toBe(true);
      expect(Array.isArray(rw.columnAffixes.helmsBoots)).toBe(true);
      expect(Array.isArray(rw.columnAffixes.armorShieldsBelts)).toBe(true);
    }
  });

  // Until ESR 3.12 only Kanji runewords accepted jewels; since 3.12 regular runewords do too,
  // so the invariant is about the socket range instead. ESR 3.2–3.3 also listed every
  // socket count of a ranged recipe as its own fixed row with the extra sockets as "Jewel" lines.
  it('runewords with jewelInfo should have a well-formed jewel count and matching sockets', () => {
    const withJewels = parsedRunewords.filter((rw) => rw.jewelInfo !== undefined);
    expect(withJewels.length).toBeGreaterThan(0);
    for (const rw of withJewels) {
      const label = `${rw.name} v${String(rw.variant)}`;
      expect(rw.jewelInfo, `${label}: jewelInfo format`).toMatch(/^\(\d+(-\d+)?\) Jewels?$/);

      // "(N) Jewels" (required only) or "(N-M) Jewels" (N required, up to M with the optional ones)
      const maxJewels = maxJewelsFrom(rw.jewelInfo);
      const requiredJewels = requiredJewelsFrom(rw.jewelInfo);
      expect(Math.max(maxJewels, requiredJewels), `${label}: jewel count`).toBeGreaterThan(0);
      // Required jewels fill sockets next to the listed runes
      expect(rw.ingredients.length + requiredJewels, `${label}: sockets`).toBe(rw.sockets);
      if (maxJewels > 0) {
        // Optional jewels widen the socket count up to the listed runes + max jewels
        expect(rw.socketsMax, `${label}: socketsMax`).toBe(rw.ingredients.length + maxJewels);
      } else {
        expect(rw.socketsMax, `${label}: socketsMax`).toBeUndefined();
      }
    }
  });

  it('every required-jewel row should fall within the socket range of a same-named recipe with the same runes', () => {
    const withRequiredJewels = parsedRunewords.filter((rw) => requiredJewelsFrom(rw.jewelInfo) > 0);
    // 25 such rows in ESR 3.2–3.3; ESR 3.4 folded them into their "(N-M Socket)" rows, so none is left on the page.
    // The invariant below stays for the day they return (this count then needs its update)
    expect(withRequiredJewels).toHaveLength(0);
    for (const rw of withRequiredJewels) {
      const rangeRow = parsedRunewords.find(
        (other) =>
          other.name === rw.name &&
          other.socketsMax !== undefined &&
          other.runes.join() === rw.runes.join() &&
          rw.sockets > other.sockets &&
          rw.sockets <= other.socketsMax
      );
      expect(rangeRow, `${rw.name} v${String(rw.variant)}: no matching "(N-M Socket)" recipe`).toBeDefined();
    }
  });

  it('runewords with a socket range should accept optional jewels', () => {
    const withRange = parsedRunewords.filter((rw) => rw.socketsMax !== undefined);
    expect(withRange.length).toBeGreaterThan(0);
    for (const rw of withRange) {
      const label = `${rw.name} v${String(rw.variant)}`;
      expect(maxJewelsFrom(rw.jewelInfo), `${label}: socket range without optional jewels`).toBeGreaterThan(0);
      expect(rw.socketsMax, `${label}: socketsMax`).toBeGreaterThan(rw.sockets);
      expect(rw.socketsMax, `${label}: socketsMax`).toBeLessThanOrEqual(6);
    }
  });

  it('runewords without jewelInfo should have a fixed socket count', () => {
    for (const rw of parsedRunewords) {
      if (rw.jewelInfo === undefined) {
        expect(rw.socketsMax, `${rw.name} v${String(rw.variant)}: unexpected socket range`).toBeUndefined();
      }
    }
  });

  it('Richesdotcom should have gems and correct ingredients (mixed gem+rune recipe)', () => {
    const richesdotcom = parsedRunewords.find((rw) => rw.name === 'Richesdotcom');
    expect(richesdotcom).toBeDefined();
    expect(richesdotcom!.runes).toEqual(['Ru Rune']);
    expect(richesdotcom!.gems).toEqual(['Perfect Topaz', 'Perfect Topaz']);
    expect(richesdotcom!.ingredients).toEqual(['Perfect Topaz', 'Ru Rune', 'Perfect Topaz']);
    expect(richesdotcom!.sockets).toBe(3);
    expect(richesdotcom!.ingredients.length).toBe(richesdotcom!.sockets);
    // reqLevel should be 35 (Perfect Topaz) not 34 (Ru Rune) — verifies gem reqLevel is considered
    expect(richesdotcom!.reqLevel).toBe(35);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 10: Snapshot counts (detect ESR version changes)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Data snapshot counts (detect ESR version changes)', () => {
  it('should report counts for tracking ESR updates', () => {
    // These are informational — when an ESR update adds/removes runewords,
    // update these counts to document the change.
    const totalRunewords = parsedRunewords.length;
    const esrRunewordCount = parsedRunewords.filter((rw) => !rw.isLod).length;
    const lodRunewordCount = parsedRunewords.filter((rw) => rw.isLod).length;
    const uniqueNames = new Set(parsedRunewords.map((rw) => rw.name)).size;
    const withColumnDiffs = parsedRunewords.filter((rw) => {
      const { weaponsGloves, helmsBoots, armorShieldsBelts } = rw.columnAffixes;
      const nonEmpty = [weaponsGloves, helmsBoots, armorShieldsBelts].filter((col) => col.length > 0);
      if (nonEmpty.length <= 1) return false;
      const first = nonEmpty[0].map((a) => a.rawText);
      return nonEmpty.some((col) => {
        const texts = col.map((a) => a.rawText);
        return texts.length !== first.length || texts.some((t, j) => t !== first[j]);
      });
    }).length;
    const withExcludedItems = parsedRunewords.filter((rw) => rw.excludedItems.length > 0).length;
    const charmRunewords = parsedRunewords.filter((rw) => rw.allowedItems.some((item) => item.toLowerCase().includes('charm'))).length;
    const withSocketRange = parsedRunewords.filter((rw) => rw.socketsMax !== undefined).length;
    const withJewels = parsedRunewords.filter((rw) => rw.jewelInfo !== undefined).length;
    const withRequiredJewels = parsedRunewords.filter((rw) => requiredJewelsFrom(rw.jewelInfo) > 0).length;

    // If any of these change, it likely means an ESR update modified the runewords data.
    // Update the expected values and verify the changes are correct.
    expect(totalRunewords, 'total runewords').toBeGreaterThanOrEqual(300);
    expect(esrRunewordCount, 'ESR runewords').toBeGreaterThan(0);
    expect(lodRunewordCount, 'LoD runewords').toBeGreaterThan(0);
    expect(uniqueNames, 'unique runeword names').toBeGreaterThanOrEqual(200);
    // ESR 3.12 normalized bonuses across item-type columns — currently 0, tracked in case they return
    expect(withColumnDiffs, 'runewords with column differences').toBeGreaterThanOrEqual(0);
    expect(withExcludedItems, 'runewords with excluded items').toBeGreaterThan(0);
    expect(charmRunewords, 'charm runewords').toBeGreaterThanOrEqual(30);
    // Recipes accepting optional jewels are shown as "(N-M Socket)" — 12 in 3.12, 11 in 3.2 (Void became a fixed 2-socket recipe)
    expect(withSocketRange, 'runewords with a socket range').toBeGreaterThanOrEqual(11);
    // ESR 3.2–3.3 also listed each extra socket count of those recipes as a row with required jewels (25 rows);
    // ESR 3.4 prints only the range row
    expect(withRequiredJewels, 'runewords with required jewels').toBe(0);
    const withRangeOrRequired = parsedRunewords.filter((rw) => rw.socketsMax !== undefined || requiredJewelsFrom(rw.jewelInfo) > 0).length;
    expect(withJewels, 'runewords with jewelInfo').toBe(withRangeOrRequired);

    // Log counts for debugging when an ESR update changes things
    console.log('[Test] Data snapshot:', {
      totalRunewords,
      esrRunewords: esrRunewordCount,
      lodRunewords: lodRunewordCount,
      uniqueNames,
      withColumnDiffs,
      withExcludedItems,
      charmRunewords,
      withSocketRange,
      withRequiredJewels,
      withJewels,
      esrRunesParsed: esrRunes.length,
      lodRunesParsed: lodRunes.length,
      kanjiRunesParsed: kanjiRunes.length,
    });
  });
});
