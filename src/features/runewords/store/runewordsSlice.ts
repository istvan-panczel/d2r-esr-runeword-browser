import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { createSelector } from 'reselect';
import type { SocketRange } from '@/core/utils/socketRange';
import { createItemTypeFilterSelectors, itemTypeFilterInitialState, itemTypeFilterReducers } from '@/core/store/itemTypeFilter';
import type { RootState } from '@/core/store/store';
import type { ItemSortOrder } from '@/core/utils/itemSort';
import type { SocketableMatchMode } from '@/core/utils/filterUrlParams';

interface RunewordsState {
  readonly searchText: string;
  readonly socketRange: SocketRange | null;
  readonly maxReqLevel: number | null;
  readonly selectedItemTypes: Record<string, boolean>;
  readonly exactName: string | null;
  readonly sort: ItemSortOrder;
  readonly selectedRunes: Record<string, boolean>;
  /** 'all' = strict (every rune selected), 'any' = contains at least one selected rune */
  readonly runeMatchMode: SocketableMatchMode;
  readonly maxTierPoints: Record<string, number | null>;
}

const initialState: RunewordsState = {
  ...itemTypeFilterInitialState,
  selectedRunes: {},
  runeMatchMode: 'all',
  maxTierPoints: {},
};

const runewordsSlice = createSlice({
  name: 'runewords',
  initialState,
  reducers: {
    ...itemTypeFilterReducers,
    toggleRune(state, action: PayloadAction<{ rune: string; category: string }>) {
      const { rune, category } = action.payload;
      const key = `${category}:${rune}`;
      state.selectedRunes[key] = !state.selectedRunes[key];
    },
    setAllRunes(state, action: PayloadAction<Record<string, boolean>>) {
      state.selectedRunes = action.payload;
    },
    selectAllRunes(state) {
      for (const key of Object.keys(state.selectedRunes)) {
        state.selectedRunes[key] = true;
      }
    },
    deselectAllRunes(state) {
      for (const key of Object.keys(state.selectedRunes)) {
        state.selectedRunes[key] = false;
      }
    },
    toggleRuneGroup(state, action: PayloadAction<{ runes: readonly string[]; category: string; selected: boolean }>) {
      const { runes, category, selected } = action.payload;
      for (const rune of runes) {
        const key = `${category}:${rune}`;
        state.selectedRunes[key] = selected;
      }
    },
    setRuneMatchMode(state, action: PayloadAction<SocketableMatchMode>) {
      state.runeMatchMode = action.payload;
    },
    setMaxTierPoints(state, action: PayloadAction<{ tierKey: string; value: number | null }>) {
      state.maxTierPoints[action.payload.tierKey] = action.payload.value;
    },
    clearAllTierPoints(state) {
      state.maxTierPoints = {};
    },
  },
});

export const {
  setSearchText,
  setExactName,
  setSocketRange,
  setMaxReqLevel,
  setSort,
  toggleItemType,
  setAllItemTypes,
  selectAllItemTypes,
  deselectAllItemTypes,
  toggleRune,
  setAllRunes,
  selectAllRunes,
  deselectAllRunes,
  toggleRuneGroup,
  setRuneMatchMode,
  toggleItemTypeGroup,
  setMaxTierPoints,
  clearAllTierPoints,
} = runewordsSlice.actions;

export default runewordsSlice.reducer;

// Selectors
const selectRunewordsState = (state: RootState) => state.runewords;

export const { selectSearchText, selectSocketRange, selectMaxReqLevel, selectSelectedItemTypes, selectExactName, selectSort } =
  createItemTypeFilterSelectors(selectRunewordsState);

export const selectSelectedRunes = createSelector([selectRunewordsState], (runewords) => runewords.selectedRunes);

export const selectMaxTierPoints = createSelector([selectRunewordsState], (runewords) => runewords.maxTierPoints);

export const selectRuneMatchMode = createSelector([selectRunewordsState], (runewords) => runewords.runeMatchMode);
