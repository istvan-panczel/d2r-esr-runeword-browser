import type { Runeword, Affix, SocketableBonusGroup, SocketableBonuses, TierPointTotal, RuneCategory } from '@/core/db';
import { extractCellLines, labelledCell, parseReqLevel } from './shared/parserUtils';
import { extractRecipeRowBonuses, RECIPE_ROW_SELECTOR, recipeIngredientLines, recipeNameCell } from './shared/recipeRowBonuses';
import { isGemName } from './gemsParser';

export interface RunePointInfo {
  points: number;
  tier: number;
  category: RuneCategory;
}

export type RunePointsLookup = Map<string, RunePointInfo>;

// Maps rune name to its required level
export type RuneReqLevelLookup = Map<string, number>;

// Maps rune name to its priority (ESR: 100-700, Kanji: 800, LoD: 901-933); used to tell LoD runewords apart
export type RunePriorityLookup = Map<string, number>;

/**
 * Legacy: before `Runeword.isLod` existed, LoD runewords were stored with `sortKey = 10000 + reqLevel`
 * (so they sorted after ESR/Kanji). Only used to read the LoD flag from such old cached rows.
 */
const LEGACY_LOD_SORT_KEY_OFFSET = 10000;

/** The runeword's LoD flag; old cached rows have no `isLod` and carry it in the legacy sort key instead. */
export function runewordIsLod(runeword: { readonly isLod?: boolean; readonly sortKey?: number }): boolean {
  return runeword.isLod ?? (runeword.sortKey ?? 0) >= LEGACY_LOD_SORT_KEY_OFFSET;
}

interface RawRuneword {
  name: string;
  variant: number;
  sockets: number;
  socketsMax?: number;
  reqLevel: number;
  sortKey: number;
  isLod: boolean;
  runes: string[];
  gems: string[];
  ingredients: string[];
  allowedItems: string[];
  excludedItems: string[];
  affixes: Affix[];
  columnAffixes: SocketableBonuses;
  tierPointTotals: TierPointTotal[];
  jewelInfo?: string;
  socketableBonuses: SocketableBonusGroup[];
}

interface AllowedItemsResult {
  allowedItems: string[];
  excludedItems: string[];
}

/**
 * Extracts the recipe name of a runewords.htm / gemwords.htm row (or of its name cell):
 * `<span class="gold rw-name">Stone</span><br>(2 Socket)<br>Req Lvl: 4`. '' when there is none.
 */
export function extractName(rowOrCell: Element): string {
  return (rowOrCell.querySelector('.rw-name')?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export interface ExtractedSockets {
  sockets: number;
  socketsMax?: number;
}

/**
 * Extracts the socket count from the name cell.
 *
 * Two formats exist:
 * 1. Fixed: `(N Socket)` — the recipe always uses exactly N sockets.
 * 2. Range: `(N-M Socket)` — the recipe accepts optional jewels on top of its runes
 *    (see `jewelInfo`), so the item may have between N and M sockets.
 *
 * `sockets` is always the base/minimum count (the listed runes/gems plus any required jewels);
 * `socketsMax` is only set when the source shows a range.
 */
export function extractSocketRange(cell: Element): ExtractedSockets {
  const text = cell.textContent;
  if (!text) return { sockets: 0 };

  const rangeMatch = /\((\d+)\s*-\s*(\d+)\s*Socket\)/i.exec(text);
  if (rangeMatch) {
    const sockets = parseInt(rangeMatch[1], 10);
    const max = parseInt(rangeMatch[2], 10);
    return max > sockets ? { sockets, socketsMax: max } : { sockets };
  }

  const match = /\((\d+)\s*Socket\)/i.exec(text);
  return match ? { sockets: parseInt(match[1], 10) } : { sockets: 0 };
}

/**
 * Extracts the base socket count from the name cell.
 * @see extractSocketRange for the full extraction including the optional maximum.
 */
export function extractSockets(cell: Element): number {
  return extractSocketRange(cell).sockets;
}

export interface ExtractedIngredients {
  runes: string[];
  gems: string[];
  ingredients: string[];
  jewelInfo?: string;
}

/** A required jewel: one plain "Jewel" line per jewel. */
const REQUIRED_JEWEL_LINE = /^Jewel$/;

/** Optional jewels: "(0-2) Jewels", or a single count "(2) Jewels". */
const OPTIONAL_JEWELS_LINE = /^\((\d+(?:-\d+)?)\) Jewels?$/;

/**
 * Sorts the ingredient lines of a runeword row (see `recipeIngredientLines`) into runes (ending with " Rune") and gems
 * (matching isGemName), preserving their order, and reads the jewels the row takes from the jewel lines.
 *
 * The row lists jewels two ways, alone or (ESR 3.3) together:
 * 1. Optional jewels: a "(0-K) Jewels" line on a "(N-M Socket)" row.
 * 2. Required jewels: one plain "Jewel" line per jewel (sockets = runes + gems + required jewels).
 * E.g. ESR 3.4 Moonlight "(3-6 Socket)": "(0-3) Jewels" → "(0-3) Jewels"; an ESR 3.3 row "(4-6 Socket)":
 * "(0-2) Jewels" + one "Jewel" line → "(1-3) Jewels"; "(5 Socket)" with two "Jewel" lines → "(2) Jewels".
 */
export function classifyIngredients(lines: readonly string[]): ExtractedIngredients {
  const runes: string[] = [];
  const gems: string[] = [];
  const ingredients: string[] = [];
  let requiredJewels = 0;
  let optionalMin = 0;
  let optionalMax = 0;

  for (const line of lines) {
    const optional = OPTIONAL_JEWELS_LINE.exec(line);
    if (REQUIRED_JEWEL_LINE.test(line)) {
      requiredJewels += 1;
    } else if (optional) {
      const bounds = optional[1].split('-').map((bound) => parseInt(bound, 10));
      optionalMin = Math.min(...bounds);
      optionalMax = Math.max(...bounds);
    } else if (line.endsWith(' Rune')) {
      runes.push(line);
      ingredients.push(line);
    } else if (isGemName(line)) {
      gems.push(line);
      ingredients.push(line);
    }
  }

  return { runes, gems, ingredients, jewelInfo: formatJewelInfo(requiredJewels + optionalMin, requiredJewels + optionalMax) };
}

/** The jewel info text: "(0-3) Jewels" for a range, "(1) Jewel" / "(2) Jewels" for a count; undefined without jewels. */
export function formatJewelInfo(minJewels: number, maxJewels: number): string | undefined {
  if (maxJewels <= 0) return undefined;
  if (minJewels === maxJewels) return `(${String(maxJewels)}) Jewel${maxJewels > 1 ? 's' : ''}`;
  return `(${String(minJewels)}-${String(maxJewels)}) Jewels`;
}

/**
 * Extracts all ingredients (runes and gems) of a runeword row, in socket order, and its jewel info: the row's
 * `data-runes` list, else the lines of its "Runes" cell (see `recipeIngredientLines`).
 */
export function extractIngredients(row: Element): ExtractedIngredients {
  return classifyIngredients(recipeIngredientLines(row, 'Runes'));
}

/**
 * Extracts allowed items and excluded items from the "Allowed Items" cell: one item type per line, the excluded
 * ones after an "Excluded:" line.
 * Format: "Staff<br><br>Excluded:<br>Orb<br>Sorceress Mana Blade"
 */
export function extractAllowedItems(cell: Element): AllowedItemsResult {
  const items = extractCellLines(cell)
    .map((line) => line.text)
    .filter((item) => item.length > 0);

  const excludedIndex = items.findIndex((item) => item === 'Excluded:');

  if (excludedIndex === -1) {
    return { allowedItems: items, excludedItems: [] };
  }

  return {
    allowedItems: items.slice(0, excludedIndex),
    excludedItems: items.slice(excludedIndex + 1),
  };
}

interface TierPointEntry {
  tier: number;
  category: RuneCategory;
  totalPoints: number;
}

/**
 * Calculates tier point totals from a list of rune names.
 * Groups points by (category, tier) and sums them.
 *
 * For shared runes (e.g. Ko exists in both ESR and LoD), uses isLod to pick
 * the correct category via category-prefixed keys ("lodRunes:Ko Rune").
 */
export function calculateTierPointTotals(runes: string[], runePointsLookup: RunePointsLookup, isLod?: boolean): TierPointTotal[] {
  // Map of "category:tier" -> total points
  const totals = new Map<string, TierPointEntry>();

  const preferredCategory = isLod ? 'lodRunes' : 'esrRunes';

  for (const runeName of runes) {
    // Try category-specific key first to resolve shared runes correctly
    const info = runePointsLookup.get(`${preferredCategory}:${runeName}`) ?? runePointsLookup.get(runeName);
    if (!info) continue; // Skip unknown runes (e.g., Kanji runes don't have points)

    const key = `${info.category}:${String(info.tier)}`;
    const existing = totals.get(key);
    if (existing) {
      existing.totalPoints += info.points;
    } else {
      totals.set(key, { tier: info.tier, category: info.category, totalPoints: info.points });
    }
  }

  // Convert to array and sort by category then tier
  return Array.from(totals.values()).sort((a: TierPointEntry, b: TierPointEntry) => {
    if (a.category !== b.category) {
      return a.category.localeCompare(b.category);
    }
    return a.tier - b.tier;
  });
}

// Maps gem name to its required level
export type GemReqLevelLookup = Map<string, number>;

/**
 * Calculates the required level for a runeword.
 * Returns the highest required level among all runes and gems in the runeword.
 */
export function calculateReqLevel(
  runes: string[],
  runeReqLevelLookup: RuneReqLevelLookup,
  gems?: string[],
  gemReqLevelLookup?: GemReqLevelLookup
): number {
  let maxReqLevel = 0;
  for (const runeName of runes) {
    const reqLevel = runeReqLevelLookup.get(runeName);
    if (reqLevel !== undefined && reqLevel > maxReqLevel) {
      maxReqLevel = reqLevel;
    }
  }
  if (gems && gemReqLevelLookup) {
    for (const gemName of gems) {
      const reqLevel = gemReqLevelLookup.get(gemName);
      if (reqLevel !== undefined && reqLevel > maxReqLevel) {
        maxReqLevel = reqLevel;
      }
    }
  }
  return maxReqLevel;
}

/**
 * Tells whether a runeword is a LoD runeword.
 *
 * A runeword is LoD if it contains at least one rune that is exclusively LoD
 * (exists in LoD but not in ESR/Kanji). Shared runes like Ko (both ESR and LoD)
 * do not by themselves make a runeword LoD.
 *
 * The lookup contains category-prefixed keys ("lodRunes:Ko Rune", "esrRunes:Ko Rune")
 * to distinguish shared runes.
 */
export function isLodRuneword(runes: readonly string[], runePriorityLookup: RunePriorityLookup): boolean {
  return runes.some(
    (runeName) =>
      // A LoD rune that exists neither in ESR nor in Kanji
      runePriorityLookup.has(`lodRunes:${runeName}`) &&
      !runePriorityLookup.has(`esrRunes:${runeName}`) &&
      !runePriorityLookup.has(`kanjiRunes:${runeName}`)
  );
}

/**
 * Parses runewords from runewords.htm HTML: one entry per `.recipeRow` (see `RECIPE_ROW_SELECTOR` for the markup),
 * with its variant number = its place in page order among the rows of the same name, so saved `[name, variant]` ids
 * stay valid as long as the page keeps its rows and their order.
 * @param html The runewords.htm HTML content
 * @param runePointsLookup Optional lookup map for calculating tier point totals
 * @param runeReqLevelLookup Optional lookup map for calculating required level
 * @param runePriorityLookup Optional lookup map for telling LoD runewords apart (isLod)
 * @param gemReqLevelLookup Optional lookup map for gem required levels
 */
export function parseRunewordsHtml(
  html: string,
  runePointsLookup?: RunePointsLookup,
  runeReqLevelLookup?: RuneReqLevelLookup,
  runePriorityLookup?: RunePriorityLookup,
  gemReqLevelLookup?: GemReqLevelLookup
): Runeword[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const rawRunewords: RawRuneword[] = [];
  const variantCounters = new Map<string, number>();

  const rows = doc.querySelectorAll(RECIPE_ROW_SELECTOR);

  for (const row of rows) {
    const nameCell = recipeNameCell(row);
    const name = extractName(row);
    if (!nameCell || !name) continue;

    // Assign variant number (incrementing per runeword name)
    const variantNum = (variantCounters.get(name) ?? 0) + 1;
    variantCounters.set(name, variantNum);

    const { sockets, socketsMax } = extractSocketRange(nameCell);
    const { runes, gems, ingredients, jewelInfo } = extractIngredients(row);
    const allowedItemsCell = labelledCell(row, 'Allowed Items');
    const { allowedItems, excludedItems } = allowedItemsCell
      ? extractAllowedItems(allowedItemsCell)
      : { allowedItems: [], excludedItems: [] };
    const { affixes, columnAffixes, socketableBonuses } = extractRecipeRowBonuses(row, allowedItems);

    // Required level: the one the page prints ("Req Lvl: N"), else the highest among the runes and gems. The
    // page wins because the name-keyed lookup cannot tell ESR Ko (level 27) from LoD Ko (39); otherwise they agree
    const pageReqLevel = parseReqLevel(nameCell.textContent);
    const reqLevel =
      pageReqLevel > 0 ? pageReqLevel : runeReqLevelLookup ? calculateReqLevel(runes, runeReqLevelLookup, gems, gemReqLevelLookup) : 0;

    // LoD runewords (with a LoD-exclusive rune) are listed among the others; the flag picks the rune variant
    const isLod = runePriorityLookup ? isLodRuneword(runes, runePriorityLookup) : false;

    // Calculate tier point totals if lookup is provided.
    // Pass isLod so shared runes (e.g. Ko) resolve to the correct category.
    const tierPointTotals = runePointsLookup ? calculateTierPointTotals(runes, runePointsLookup, isLod) : [];

    rawRunewords.push({
      name,
      variant: variantNum,
      sockets,
      socketsMax,
      reqLevel,
      // One list for ESR, Kanji and LoD: by required level (ties: name, then variant)
      sortKey: reqLevel,
      isLod,
      runes,
      gems,
      ingredients,
      allowedItems,
      excludedItems,
      affixes,
      columnAffixes,
      tierPointTotals,
      jewelInfo,
      socketableBonuses,
    });
  }

  // Convert to readonly Runeword type
  const runewords: Runeword[] = rawRunewords.map((rw) => ({
    name: rw.name,
    variant: rw.variant,
    sockets: rw.sockets,
    reqLevel: rw.reqLevel,
    sortKey: rw.sortKey,
    isLod: rw.isLod,
    runes: rw.runes,
    gems: rw.gems,
    ingredients: rw.ingredients,
    allowedItems: rw.allowedItems,
    excludedItems: rw.excludedItems,
    affixes: rw.affixes,
    columnAffixes: rw.columnAffixes,
    tierPointTotals: rw.tierPointTotals,
    ...(rw.socketsMax !== undefined && { socketsMax: rw.socketsMax }),
    ...(rw.jewelInfo !== undefined && { jewelInfo: rw.jewelInfo }),
    socketableBonuses: rw.socketableBonuses,
  }));

  console.log(`Parsed ${String(runewords.length)} runewords`);
  return runewords;
}
