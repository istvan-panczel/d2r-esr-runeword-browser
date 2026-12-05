import type { ItemStatsViewMode } from './types';

/** localStorage key of the planned item preview's By source / Added up view (Item Planner, build editor). */
export const ITEM_STATS_VIEW_STORAGE_KEY = 'itemStatsView';

/** Each source's lines on its own, as the preview has always shown them. */
export const DEFAULT_ITEM_STATS_VIEW: ItemStatsViewMode = 'source';

/** The views in toggle order, with their labels. */
export const ITEM_STATS_VIEW_OPTIONS: readonly { readonly value: ItemStatsViewMode; readonly label: string }[] = [
  { value: 'source', label: 'By source' },
  { value: 'total', label: 'Added up' },
];

export function isItemStatsViewMode(value: unknown): value is ItemStatsViewMode {
  return ITEM_STATS_VIEW_OPTIONS.some((option) => option.value === value);
}
