import type { Gemword } from '@/core/db';
import { extractName, extractSockets, extractAllowedItems, type GemReqLevelLookup } from './runewordsParser';
import { isGemName } from './gemsParser';
import { labelledCell, parseReqLevel } from './shared/parserUtils';
import { extractRecipeRowBonuses, RECIPE_ROW_SELECTOR, recipeIngredientLines, recipeNameCell } from './shared/recipeRowBonuses';

export interface ExtractedGemwordIngredients {
  readonly gems: string[];
  readonly jewelInfo?: string;
}

/** The gems of a gemword row (its `data-runes` list, else the lines of its "Gems" cell) and its required jewel. */
function extractGemwordIngredients(row: Element): ExtractedGemwordIngredients {
  const lines = recipeIngredientLines(row, 'Gems');

  // Some gemword recipes also require a jewel, listed as a plain "Jewel" line
  const jewelInfo = lines.find((line) => /^Jewels?$/i.test(line));

  return {
    gems: lines.filter((line) => isGemName(line)),
    jewelInfo,
  };
}

export function calculateGemwordReqLevel(gems: readonly string[], gemReqLevelLookup?: GemReqLevelLookup): number {
  if (!gemReqLevelLookup) return 0;

  let maxReqLevel = 0;
  for (const gemName of gems) {
    const reqLevel = gemReqLevelLookup.get(gemName);
    if (reqLevel !== undefined && reqLevel > maxReqLevel) {
      maxReqLevel = reqLevel;
    }
  }
  return maxReqLevel;
}

/**
 * Parses gemwords.htm: one entry per `.recipeRow` (the markup of runewords.htm, see `RECIPE_ROW_SELECTOR`). The
 * "Bonuses" cell holds the gemword's own bonuses and its random pools ("N-M of the following:" groups), the
 * "Socketable Bonuses" cell the gem bonuses.
 */
export function parseGemwordsHtml(html: string, gemReqLevelLookup?: GemReqLevelLookup): Gemword[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const gemwords: Gemword[] = [];
  const variantCounters = new Map<string, number>();
  const seenRows = new Set<string>();
  const rows = doc.querySelectorAll(RECIPE_ROW_SELECTOR);

  for (const row of rows) {
    // ESR 3.2–3.3 listed a few recipes (America, Canada, China) twice with identical markup
    if (seenRows.has(row.innerHTML)) continue;
    seenRows.add(row.innerHTML);

    const nameCell = recipeNameCell(row);
    const name = extractName(row);
    if (!nameCell || !name) continue;

    const variant = (variantCounters.get(name) ?? 0) + 1;
    variantCounters.set(name, variant);

    const sockets = extractSockets(nameCell);
    const { gems, jewelInfo } = extractGemwordIngredients(row);
    const allowedItemsCell = labelledCell(row, 'Allowed Items');
    const allowedItems = allowedItemsCell ? extractAllowedItems(allowedItemsCell).allowedItems : [];
    const { affixes, columnAffixes, columnBonusPools, socketableBonuses } = extractRecipeRowBonuses(row, allowedItems);
    // The level the page prints ("Req Lvl: N"; it matches the gems' highest on every row), else the gems' highest
    const pageReqLevel = parseReqLevel(nameCell.textContent);
    const reqLevel = pageReqLevel > 0 ? pageReqLevel : calculateGemwordReqLevel(gems, gemReqLevelLookup);

    gemwords.push({
      name,
      variant,
      sockets,
      reqLevel,
      sortKey: reqLevel,
      gems,
      ingredients: gems,
      allowedItems,
      affixes,
      columnAffixes,
      columnBonusPools,
      ...(jewelInfo !== undefined && { jewelInfo }),
      socketableBonuses,
    });
  }

  console.log(`Parsed ${String(gemwords.length)} gemwords`);
  return gemwords;
}
