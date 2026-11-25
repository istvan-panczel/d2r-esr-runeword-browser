import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { createSelector } from 'reselect';
import type { SocketRange } from '@/core/utils/socketRange';
import { createItemTypeFilterSelectors, itemTypeFilterInitialState, itemTypeFilterReducers } from '@/core/store/itemTypeFilter';
import type { RootState } from '@/core/store/store';
import type { ItemSortOrder } from '@/core/utils/itemSort';

interface GemwordsState {
  readonly searchText: string;
  readonly socketRange: SocketRange | null;
  readonly maxReqLevel: number | null;
  readonly selectedItemTypes: Record<string, boolean>;
  readonly exactName: string | null;
  readonly sort: ItemSortOrder;
  readonly selectedGems: Record<string, boolean>;
}

const initialState: GemwordsState = {
  ...itemTypeFilterInitialState,
  selectedGems: {},
};

const gemwordsSlice = createSlice({
  name: 'gemwords',
  initialState,
  reducers: {
    ...itemTypeFilterReducers,
    toggleGem(state, action: PayloadAction<string>) {
      const gem = action.payload;
      state.selectedGems[gem] = !state.selectedGems[gem];
    },
    setAllGems(state, action: PayloadAction<Record<string, boolean>>) {
      state.selectedGems = action.payload;
    },
    selectAllGems(state) {
      for (const key of Object.keys(state.selectedGems)) {
        state.selectedGems[key] = true;
      }
    },
    deselectAllGems(state) {
      for (const key of Object.keys(state.selectedGems)) {
        state.selectedGems[key] = false;
      }
    },
    toggleGemGroup(state, action: PayloadAction<{ gems: readonly string[]; selected: boolean }>) {
      const { gems, selected } = action.payload;
      for (const gem of gems) {
        state.selectedGems[gem] = selected;
      }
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
  toggleItemTypeGroup,
  toggleGem,
  setAllGems,
  selectAllGems,
  deselectAllGems,
  toggleGemGroup,
} = gemwordsSlice.actions;

export default gemwordsSlice.reducer;

const selectGemwordsState = (state: RootState) => state.gemwords;

export const { selectSearchText, selectSocketRange, selectMaxReqLevel, selectSelectedItemTypes, selectExactName, selectSort } =
  createItemTypeFilterSelectors(selectGemwordsState);

export const selectSelectedGems = createSelector([selectGemwordsState], (gemwords) => gemwords.selectedGems);
