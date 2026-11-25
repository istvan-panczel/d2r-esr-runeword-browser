import type { Affix, BonusPool, ColumnBonusPools, SocketableBonuses } from '@/core/db/models';
import { BONUS_CATEGORIES, type BonusCategory } from './itemCategoryMapping';

/** Columns of a socketable that give the same bonus lines (`groupEqualColumns`) */
export interface BonusColumnGroup {
  /** In column order */
  readonly categories: readonly BonusCategory[];
  readonly affixes: readonly Affix[];
}

function sameLines(a: readonly Affix[], b: readonly Affix[]): boolean {
  return a.length === b.length && a.every((affix, index) => affix.rawText === b[index].rawText);
}

/**
 * The bonus columns of a socketable with equal columns merged: columns whose lines are the same raw text in the same
 * order form one group (all three → one group, two → that pair plus the third). Groups are in the order of their first
 * column; empty columns are left out.
 */
export function groupEqualColumns(bonuses: SocketableBonuses): BonusColumnGroup[] {
  const groups: { categories: BonusCategory[]; affixes: readonly Affix[] }[] = [];
  for (const category of BONUS_CATEGORIES) {
    const affixes = bonuses[category];
    if (affixes.length === 0) continue;
    const same = groups.find((group) => sameLines(group.affixes, affixes));
    if (same) same.categories.push(category);
    else groups.push({ categories: [category], affixes });
  }
  return groups;
}

/**
 * Whether a recipe's own bonuses differ between the given item categories
 * (compared by raw text, in order). Fewer than two categories never differ.
 */
export function hasColumnDifferences(columnAffixes: SocketableBonuses, categories: readonly BonusCategory[]): boolean {
  if (categories.length <= 1) return false;
  const firstColumn = columnAffixes[categories[0]];
  return categories.some((category) => {
    const column = columnAffixes[category];
    if (column.length !== firstColumn.length) return true;
    return column.some((affix, index) => affix.rawText !== firstColumn[index].rawText);
  });
}

function poolsKey(pools: readonly BonusPool[]): string {
  return JSON.stringify(pools.map((pool) => [pool.label, ...pool.affixes.map((affix) => affix.rawText)]));
}

/**
 * Whether a recipe's random bonus pools differ between the given item categories
 * (compared by label and raw text, in order). Fewer than two categories never differ.
 */
export function hasPoolColumnDifferences(columnBonusPools: ColumnBonusPools, categories: readonly BonusCategory[]): boolean {
  if (categories.length <= 1) return false;
  const firstColumn = poolsKey(columnBonusPools[categories[0]]);
  return categories.some((category) => poolsKey(columnBonusPools[category]) !== firstColumn);
}

/** The pools of the first column that has any (mirrors how `affixes` picks the first non-empty column). */
export function firstNonEmptyPools(columnBonusPools: ColumnBonusPools): readonly BonusPool[] {
  const { weaponsGloves, helmsBoots, armorShieldsBelts } = columnBonusPools;
  return [weaponsGloves, helmsBoots, armorShieldsBelts].find((pools) => pools.length > 0) ?? [];
}
