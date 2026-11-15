import { useSearchParams } from 'react-router-dom';
import { HELP_SEARCH_PARAM, HELP_TAB_PARAM, readHelpTab, withHelpSearch, withHelpTab, type HelpTab } from '../engine/helpTabs';

/**
 * The page's tab and search, kept in the URL (`?tab=`, `?search=`) so a tab can be linked and survives a reload. A tab
 * switch pushes a history entry (Back returns to the previous tab); typing replaces it.
 */
export function useHelpParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = readHelpTab(searchParams.get(HELP_TAB_PARAM));
  const search = searchParams.get(HELP_SEARCH_PARAM) ?? '';
  const setTab = (next: HelpTab) => {
    if (next === tab) return;
    setSearchParams((previous) => withHelpTab(previous, next));
  };
  const setSearch = (next: string) => {
    setSearchParams((previous) => withHelpSearch(previous, next), { replace: true });
  };
  return { tab, search, setTab, setSearch };
}
