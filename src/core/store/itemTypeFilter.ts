import type { PayloadAction } from '@reduxjs/toolkit';
import { createSelector } from 'reselect';
import type { SocketRange } from '@/core/utils/socketRange';
import type { ItemSortOrder } from '@/core/utils/itemSort';

/** The list order of the recipe pages before the sort control: required level, then name */
export const RECIPE_DEFAULT_SORT: ItemSortOrder = 'level';

/**
 * Shared search/sockets/level/item-type filter state (plus the `?name=` exact-name focus and the sort order) used by recipe list slices
 * (runewords, gemwords). Spread `itemTypeFilterInitialState` into the slice's
 * initial state, `itemTypeFilterReducers` into its reducers, and build the
 * matching selectors with `createItemTypeFilterSelectors`.
 */
export interface ItemTypeFilterState {
  searchText: string;
  socketRange: SocketRange | null;
  maxReqLevel: number | null;
  selectedItemTypes: Record<string, boolean>;
  /** Exact-name focus from the `name` URL param; set only by URL init, never by the search box */
  exactName: string | null;
  sort: ItemSortOrder;
}

export const itemTypeFilterInitialState: ItemTypeFilterState = {
  searchText: '',
  socketRange: null,
  maxReqLevel: null,
  selectedItemTypes: {},
  exactName: null,
  sort: RECIPE_DEFAULT_SORT,
};

export const itemTypeFilterReducers = {
  setSearchText(state: ItemTypeFilterState, action: PayloadAction<string>) {
    state.searchText = action.payload;
  },
  setExactName(state: ItemTypeFilterState, action: PayloadAction<string | null>) {
    state.exactName = action.payload;
  },
  setSocketRange(state: ItemTypeFilterState, action: PayloadAction<SocketRange | null>) {
    state.socketRange = action.payload;
  },
  setMaxReqLevel(state: ItemTypeFilterState, action: PayloadAction<number | null>) {
    state.maxReqLevel = action.payload;
  },
  setSort(state: ItemTypeFilterState, action: PayloadAction<ItemSortOrder>) {
    state.sort = action.payload;
  },
  toggleItemType(state: ItemTypeFilterState, action: PayloadAction<string>) {
    const itemType = action.payload;
    state.selectedItemTypes[itemType] = !state.selectedItemTypes[itemType];
  },
  setAllItemTypes(state: ItemTypeFilterState, action: PayloadAction<Record<string, boolean>>) {
    state.selectedItemTypes = action.payload;
  },
  selectAllItemTypes(state: ItemTypeFilterState) {
    for (const key of Object.keys(state.selectedItemTypes)) {
      state.selectedItemTypes[key] = true;
    }
  },
  deselectAllItemTypes(state: ItemTypeFilterState) {
    for (const key of Object.keys(state.selectedItemTypes)) {
      state.selectedItemTypes[key] = false;
    }
  },
  toggleItemTypeGroup(state: ItemTypeFilterState, action: PayloadAction<{ itemTypes: readonly string[]; selected: boolean }>) {
    const { itemTypes, selected } = action.payload;
    for (const itemType of itemTypes) {
      state.selectedItemTypes[itemType] = selected;
    }
  },
};

interface ItemTypeFilterStateSlice {
  readonly searchText: string;
  readonly socketRange: SocketRange | null;
  readonly maxReqLevel: number | null;
  readonly selectedItemTypes: Record<string, boolean>;
  readonly exactName: string | null;
  readonly sort: ItemSortOrder;
}

export function createItemTypeFilterSelectors<RootStateT>(selectFilterState: (state: RootStateT) => ItemTypeFilterStateSlice) {
  return {
    selectSearchText: createSelector([selectFilterState], (filterState) => filterState.searchText),
    selectSocketRange: createSelector([selectFilterState], (filterState) => filterState.socketRange),
    selectMaxReqLevel: createSelector([selectFilterState], (filterState) => filterState.maxReqLevel),
    selectSelectedItemTypes: createSelector([selectFilterState], (filterState) => filterState.selectedItemTypes),
    selectExactName: createSelector([selectFilterState], (filterState) => filterState.exactName),
    selectSort: createSelector([selectFilterState], (filterState) => filterState.sort),
  };
}
