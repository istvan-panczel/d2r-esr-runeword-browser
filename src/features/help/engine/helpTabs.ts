/**
 * The tabs of the Help with the app page, kept in `?tab=` (like My Character); the first tab is the default and has no
 * param. `content`: a hand-written content/help/<file>.md; `skill-text` and `mechanics` are built from the game data and
 * content/modifiers/open-questions.md.
 */
export const HELP_ROUTE = '/help';
export const HELP_TAB_PARAM = 'tab';
export const HELP_SEARCH_PARAM = 'search';

export const HELP_TABS = [
  { id: 'skills', label: 'Skill tooltips', kind: 'content' },
  { id: 'facts', label: 'Skill facts', kind: 'content' },
  { id: 'skill-text', label: 'Skill text vs game files', kind: 'skill-text' },
  { id: 'character', label: 'My Character', kind: 'content' },
  { id: 'items', label: 'Items & sources', kind: 'content' },
  { id: 'mechanics', label: 'Mechanics', kind: 'mechanics' },
  { id: 'loot-filter', label: 'Loot filter', kind: 'content' },
  { id: 'endgame', label: 'Ascendancies & endgame', kind: 'content' },
  { id: 'data', label: 'Game data questions', kind: 'content' },
  { id: 'other', label: 'Stash & other', kind: 'content' },
] as const;

export type HelpTab = (typeof HELP_TABS)[number]['id'];
export type HelpContentTab = Extract<(typeof HELP_TABS)[number], { kind: 'content' }>['id'];

export const DEFAULT_HELP_TAB: HelpTab = 'skills';

export function isHelpTab(value: string | null): value is HelpTab {
  return HELP_TABS.some((tab) => tab.id === value);
}

/** The tab of a `?tab=` value; unknown values (and none) are the first tab. Case-insensitive. */
export function readHelpTab(value: string | null): HelpTab {
  const lower = value?.trim().toLowerCase() ?? null;
  return isHelpTab(lower) ? lower : DEFAULT_HELP_TAB;
}

/** The params with the tab set (the default tab removes the param); other params are kept */
export function withHelpTab(params: URLSearchParams, tab: HelpTab): URLSearchParams {
  const next = new URLSearchParams(params);
  if (tab === DEFAULT_HELP_TAB) next.delete(HELP_TAB_PARAM);
  else next.set(HELP_TAB_PARAM, tab);
  return next;
}

/** The params with the search set (an empty search removes it) */
export function withHelpSearch(params: URLSearchParams, search: string): URLSearchParams {
  const next = new URLSearchParams(params);
  // Only an empty box drops the param: a leading space stays while typing
  if (search === '') next.delete(HELP_SEARCH_PARAM);
  else next.set(HELP_SEARCH_PARAM, search);
  return next;
}

/** The page's URL on a tab (`/help?tab=facts`) */
export function helpTabUrl(tab: HelpTab): string {
  const query = withHelpTab(new URLSearchParams(), tab).toString();
  return query === '' ? HELP_ROUTE : `${HELP_ROUTE}?${query}`;
}

export const HELP_TAB_PANEL_ID = 'help-tab-panel';
export const helpTabId = (tab: HelpTab) => `help-tab-${tab}`;
