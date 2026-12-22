import type { Affix, BonusPool, ColumnBonusPools, SocketableBonusGroup, SocketableBonuses } from '@/core/db';
import { BONUS_CATEGORIES, getItemCategory, getRelevantCategories, type BonusCategory } from '@/core/utils/itemCategoryMapping';
import { extractCellLines, labelledCell, parseRecipeBonusesCell, parseSocketableBonusGroups } from './parserUtils';

/**
 * A recipe of runewords.htm / gemwords.htm (ESR 3.4 markup): one `<div class="dg-r recipeRow">` grid row with
 * - `data-runes`: the ingredients in socket order, "|"-separated ("(0-3) Jewels|Moon Rune|Ko Rune|U Rune"), the
 *   list the page's own search filters on;
 * - a name cell: `<span class="rw-name">Name</span>`, "(N Socket)" or "(N-M Socket)" and "Req Lvl: N";
 * - cells named by `data-label`: "Runes" / "Gems" (the ingredients again, as coloured text), "Allowed Items",
 *   "Bonuses" (the recipe's own bonuses and random pools, the same for every base) and "Socketable Bonuses" (the
 *   rune / gem bonuses, one group per item-type label).
 */
export const RECIPE_ROW_SELECTOR = '.recipeRow';

const INGREDIENT_SEPARATOR = '|';

/** The row's own cell around the recipe name (sockets and required level are printed in it); null without a name. */
export function recipeNameCell(row: Element): Element | null {
  let cell = row.querySelector('.rw-name');
  while (cell?.parentElement && cell.parentElement !== row) cell = cell.parentElement;
  return cell;
}

/**
 * The ingredient lines of a recipe row, in socket order: its `data-runes` list, else (a row without the attribute)
 * the lines of the ingredients cell. The attribute comes first because the cell marks up the names differently per
 * kind (ESR runes in a coloured <font>, LoD runes and some gems as plain text).
 */
export function recipeIngredientLines(row: Element, ingredientsLabel: string): string[] {
  const listed = (row.getAttribute('data-runes') ?? '')
    .split(INGREDIENT_SEPARATOR)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => part.length > 0);
  if (listed.length > 0) return listed;

  const cell = labelledCell(row, ingredientsLabel);
  return cell
    ? extractCellLines(cell)
        .map((line) => line.text)
        .filter((text) => text.length > 0)
    : [];
}

export interface RecipeRowBonuses {
  readonly affixes: Affix[];
  readonly columnAffixes: SocketableBonuses;
  readonly columnBonusPools: ColumnBonusPools;
  readonly socketableBonuses: SocketableBonusGroup[];
}

function perCategory<T>(valueFor: (category: BonusCategory) => T): Record<BonusCategory, T> {
  return { weaponsGloves: valueFor('weaponsGloves'), helmsBoots: valueFor('helmsBoots'), armorShieldsBelts: valueFor('armorShieldsBelts') };
}

/**
 * The item categories (gems.htm columns) a row's bases use: the categories of its socketable bonus groups' item types,
 * or for an unlabelled group the categories of its allowed items (all three when none is known).
 */
export function socketableBonusCategories(groups: readonly SocketableBonusGroup[], allowedItems: readonly string[]): Set<BonusCategory> {
  const fromGroups = groups
    .flatMap((group) => group.itemTypes.map((type) => getItemCategory(type.name)))
    .filter((category) => category !== null);
  if (fromGroups.length > 0) return new Set(fromGroups);
  const fromItems = getRelevantCategories(allowedItems);
  return new Set(fromItems.length > 0 ? fromItems : BONUS_CATEGORIES);
}

/**
 * The recipe's own bonuses (and random bonus pools) and the socketable bonus groups of a runewords.htm / gemwords.htm
 * row. A row without a "Bonuses" or "Socketable Bonuses" cell has none of that kind.
 *
 * `columnAffixes` / `columnBonusPools` keep the shape of the pre-3.3 page, which had one bonus column per item
 * category: the one "Bonuses" list goes into every category the row's bases use and the others stay empty. So builds
 * saved with old data (whose snapshots hold the columns) do not all read as changed.
 */
export function extractRecipeRowBonuses(row: Element, allowedItems: readonly string[]): RecipeRowBonuses {
  const bonusesCell = labelledCell(row, 'Bonuses');
  const socketableCell = labelledCell(row, 'Socketable Bonuses');
  const { affixes, pools } = bonusesCell ? parseRecipeBonusesCell(bonusesCell) : { affixes: [], pools: [] };
  const socketableBonuses = socketableCell ? parseSocketableBonusGroups(socketableCell) : [];
  const categories = socketableBonusCategories(socketableBonuses, allowedItems);
  return {
    affixes,
    columnAffixes: perCategory((category): Affix[] => (categories.has(category) ? affixes : [])),
    columnBonusPools: perCategory((category): BonusPool[] => (categories.has(category) ? pools : [])),
    socketableBonuses,
  };
}
