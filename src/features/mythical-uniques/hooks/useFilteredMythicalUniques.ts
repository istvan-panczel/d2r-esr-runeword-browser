import { useLiveQuery } from 'dexie-react-hooks';
import { useSelector } from 'react-redux';
import { db } from '@/core/db';
import type { MythicalUnique } from '@/core/db';
import { selectSearchText, selectExactName, selectMaxReqLevel, selectSelectedCategories, selectSort } from '../store';
import { sortItems } from '@/core/utils/itemSort';
import { MYTHICAL_DEFAULT_SORT } from '../utils/urlParams';
import { matchesMaxReqLevel } from '../utils/filtering';
import { applyExactNameFocus } from '@/core/utils/exactName';
import { parseSearchTerms } from '@/core/utils/searchTerms';
import { matchesCategory } from '@/core/store/categorySelection';

/**
 * Hook to get filtered and sorted mythical unique items.
 * Returns undefined while loading.
 */
export function useFilteredMythicalUniques(): readonly MythicalUnique[] | undefined {
  const searchText = useSelector(selectSearchText);
  const maxReqLevel = useSelector(selectMaxReqLevel);
  const selectedCategories = useSelector(selectSelectedCategories);
  const exactName = useSelector(selectExactName);
  const sort = useSelector(selectSort);

  const allItems = useLiveQuery(() => db.mythicalUniques.toArray());

  if (!allItems) {
    return undefined;
  }

  const searchTerms = parseSearchTerms(searchText);

  const filtered = applyExactNameFocus(allItems, exactName, (list) =>
    list
      .filter((item) => matchesMaxReqLevel(item, maxReqLevel))
      .filter((item) => matchesCategory(item.category, selectedCategories))
      .filter((item) => matchesSearch(item, searchTerms))
  );

  // The page's own order (the sort control's default): by name alphabetically
  filtered.sort((a, b) => a.name.localeCompare(b.name));

  return sortItems(filtered, sort, MYTHICAL_DEFAULT_SORT, MYTHICAL_SORT_KEYS);
}

const MYTHICAL_SORT_KEYS = { level: (item: MythicalUnique) => item.reqLevel, name: (item: MythicalUnique) => item.name };

function matchesSearch(item: MythicalUnique, searchTerms: readonly string[]): boolean {
  if (searchTerms.length === 0) return true;

  const propertyText = item.properties.join(' ');
  const specialPropertyText = item.specialProperties.join(' ');
  const notesText = item.notes.join(' ');
  const searchableText = `${item.name} ${item.baseItem} ${item.category} ${propertyText} ${specialPropertyText} ${notesText}`.toLowerCase();

  return searchTerms.every((term) => searchableText.includes(term));
}
