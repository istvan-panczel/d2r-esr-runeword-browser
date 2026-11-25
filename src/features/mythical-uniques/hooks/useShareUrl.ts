import { useSelector } from 'react-redux';
import { buildShareUrl } from '@/core/utils/filterUrlParams';
import { selectSearchText, selectExactName, selectMaxReqLevel, selectSelectedCategoriesRaw, selectSort } from '../store';
import { buildMythicalShareParams } from '../utils/urlParams';

/**
 * Returns a function that generates a shareable URL with current filter state.
 * Used by CopyLinkButton to create links that can be shared.
 */
export function useShareUrl(): () => string {
  const searchText = useSelector(selectSearchText);
  const maxReqLevel = useSelector(selectMaxReqLevel);
  const selectedCategories = useSelector(selectSelectedCategoriesRaw);
  const exactName = useSelector(selectExactName);
  const sort = useSelector(selectSort);

  return () => buildShareUrl('mythicals', buildMythicalShareParams({ searchText, maxReqLevel, selectedCategories, exactName, sort }));
}
