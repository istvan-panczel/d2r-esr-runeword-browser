import { useSelector } from 'react-redux';
import {
  FILTER_URL_PARAM_KEYS,
  appendCommonFilterParams,
  appendSelectionParam,
  buildShareUrl,
  appendExactNameParam,
} from '@/core/utils/filterUrlParams';
import { RECIPE_DEFAULT_SORT } from '@/core/store/itemTypeFilter';
import { appendItemSortParam } from '@/core/utils/itemSort';
import {
  selectSearchText,
  selectSocketRange,
  selectMaxReqLevel,
  selectSelectedItemTypes,
  selectSelectedGems,
  selectExactName,
  selectSort,
} from '../store/gemwordsSlice';

/**
 * Returns a function that generates a shareable URL with current filter state.
 * Used by CopyLinkButton to create links that can be shared.
 */
export function useShareUrl(): () => string {
  const searchText = useSelector(selectSearchText);
  const socketRange = useSelector(selectSocketRange);
  const maxReqLevel = useSelector(selectMaxReqLevel);
  const selectedItemTypes = useSelector(selectSelectedItemTypes);
  const selectedGems = useSelector(selectSelectedGems);
  const exactName = useSelector(selectExactName);
  const sort = useSelector(selectSort);

  return () => {
    const params = new URLSearchParams();
    appendCommonFilterParams(params, { searchText, socketRange, maxReqLevel, selectedItemTypes });
    appendSelectionParam(params, FILTER_URL_PARAM_KEYS.GEMS, selectedGems);
    appendExactNameParam(params, exactName);
    appendItemSortParam(params, sort, RECIPE_DEFAULT_SORT);
    return buildShareUrl('gemwords', params);
  };
}
