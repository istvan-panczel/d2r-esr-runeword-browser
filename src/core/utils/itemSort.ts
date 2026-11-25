/**
 * The sort control of the item list pages (Runewords, Gemwords, Uniques, Mythicals, Sets): level ascending, level
 * descending or name. Each page names which of the three its own order is (`defaultOrder`); that order stays exactly as
 * the page builds it, and the other two re-sort it stably, so ties keep the page's order.
 *
 * URL: `sort=level`, `sort=-level` (the Bases page style) or `sort=name`; omitted when it is the page's default.
 */
import { FILTER_URL_PARAM_KEYS } from '@/core/utils/filterUrlParams';

export const ITEM_SORT_ORDERS = ['level', '-level', 'name'] as const;
export type ItemSortOrder = (typeof ITEM_SORT_ORDERS)[number];

export const ITEM_SORT_LABELS: Readonly<Record<ItemSortOrder, string>> = {
  level: 'Level (low to high)',
  '-level': 'Level (high to low)',
  name: 'Name (A–Z)',
};

export function isItemSortOrder(value: unknown): value is ItemSortOrder {
  return typeof value === 'string' && (ITEM_SORT_ORDERS as readonly string[]).includes(value);
}

/** The `sort` param: null when absent or unknown (keep the page's default) */
export function parseItemSortParam(value: string | null): ItemSortOrder | null {
  return isItemSortOrder(value) ? value : null;
}

/** Adds `sort=<order>` unless it is the page's default */
export function appendItemSortParam(params: URLSearchParams, order: ItemSortOrder, defaultOrder: ItemSortOrder): void {
  if (order !== defaultOrder) params.set(FILTER_URL_PARAM_KEYS.SORT, order);
}

export interface ItemSortKeys<T> {
  /** The page's level (the required level; the highest piece's on Sets) */
  readonly level: (item: T) => number;
  readonly name: (item: T) => string;
}

/**
 * `items` in the page's own order sorted by `order`. The default order returns `items` unchanged; the others sort a
 * copy stably (ties keep the page's order). Names compare case- and accent-insensitively in English.
 */
export function sortItems<T>(items: readonly T[], order: ItemSortOrder, defaultOrder: ItemSortOrder, keys: ItemSortKeys<T>): readonly T[] {
  if (order === defaultOrder) return items;
  if (order === 'name') {
    return [...items].sort((a, b) => keys.name(a).localeCompare(keys.name(b), 'en', { sensitivity: 'base' }));
  }
  const sign = order === 'level' ? 1 : -1;
  return [...items].sort((a, b) => sign * (keys.level(a) - keys.level(b)));
}
