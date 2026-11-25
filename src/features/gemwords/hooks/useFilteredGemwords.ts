import { useLiveQuery } from 'dexie-react-hooks';
import { useSelector } from 'react-redux';
import { db } from '@/core/db';
import type { Gemword } from '@/core/db/models';
import { parseSearchTerms } from '@/core/utils/searchTerms';
import {
  selectSearchText,
  selectSocketRange,
  selectMaxReqLevel,
  selectSelectedItemTypes,
  selectSelectedGems,
  selectExactName,
  selectSort,
} from '../store/gemwordsSlice';
import { RECIPE_DEFAULT_SORT } from '@/core/store/itemTypeFilter';
import { applyExactNameFocus } from '@/core/utils/exactName';
import { sortItems } from '@/core/utils/itemSort';
import {
  matchesGemSelection,
  matchesGemwordItemTypes,
  matchesGemwordMaxReqLevel,
  matchesGemwordSearch,
  matchesGemwordSockets,
} from '../utils/filteringHelpers';

export function useFilteredGemwords(): readonly Gemword[] | undefined {
  const searchText = useSelector(selectSearchText);
  const socketRange = useSelector(selectSocketRange);
  const maxReqLevel = useSelector(selectMaxReqLevel);
  const selectedItemTypes = useSelector(selectSelectedItemTypes);
  const selectedGems = useSelector(selectSelectedGems);
  const exactName = useSelector(selectExactName);
  const sort = useSelector(selectSort);

  const gemwords = useLiveQuery(() => db.gemwords.orderBy('sortKey').toArray(), []);

  if (!gemwords) return undefined;

  const searchTerms = parseSearchTerms(searchText);

  // Filtering keeps the query's order (the default sort: `sortKey` = required level, then name)
  const filtered = applyExactNameFocus(gemwords, exactName, (list) =>
    list.filter((gemword) => {
      if (!matchesGemwordSearch(gemword, searchTerms)) return false;
      if (!matchesGemwordSockets(gemword, socketRange)) return false;
      if (!matchesGemwordMaxReqLevel(gemword, maxReqLevel)) return false;
      if (!matchesGemwordItemTypes(gemword, selectedItemTypes)) return false;
      if (!matchesGemSelection(gemword, selectedGems)) return false;
      return true;
    })
  );
  return sortItems(filtered, sort, RECIPE_DEFAULT_SORT, GEMWORD_SORT_KEYS);
}

const GEMWORD_SORT_KEYS = { level: (gemword: Gemword) => gemword.reqLevel, name: (gemword: Gemword) => gemword.name };
