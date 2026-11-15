import type { NavEntry } from '@/core/navigation/navConfig';
import { HOME_SEARCH_GROUP_LIMIT, rankNames, type HomeSearchResult } from '@/features/home/utils/homeSearch';

export interface PageSearchResult extends HomeSearchResult {
  /** The menu group the page sits in; plain links have none */
  readonly section: string | null;
}

interface PageName {
  readonly name: string;
  readonly id: string;
  readonly section: string | null;
}

function pageNames(entries: readonly NavEntry[]): PageName[] {
  return entries.flatMap((entry): PageName[] =>
    entry.kind === 'group'
      ? entry.items.map((item) => ({ name: item.label, id: item.to, section: entry.label }))
      : [{ name: entry.item.label, id: entry.item.to, section: null }]
  );
}

/** The pages' extra search words, each as a name of its page (shown under the page's label) */
function keywordNames(entries: readonly NavEntry[]): PageName[] {
  return entries.flatMap((entry) =>
    (entry.kind === 'group' ? entry.items.map((item) => ({ item, section: entry.label })) : [{ item: entry.item, section: null }]).flatMap(
      ({ item, section }) => (item.keywords ?? []).map((keyword) => ({ name: keyword, id: item.to, section }))
    )
  );
}

/**
 * The menu pages matching `query`, at most `limit`: those whose own label matches, ranked like the item results (`rankNames`),
 * then the pages of the menu groups whose label matches, in menu order ("my data" lists My Character and the stash pages).
 */
export function searchPages(query: string, entries: readonly NavEntry[], limit = HOME_SEARCH_GROUP_LIMIT): PageSearchResult[] {
  const pages = pageNames(entries);
  const labelOf = new Map(pages.map((page) => [page.id, page.name]));
  const labelled = rankNames(pages, query, limit);
  const listedLabels = new Set(labelled.map((page) => page.id));
  // A keyword match ranks after the label matches and shows the page's label
  const byKeyword = rankNames(keywordNames(entries), query, limit)
    .filter((page) => !listedLabels.has(page.id))
    .map((page) => ({ ...page, name: labelOf.get(page.id) ?? page.name }))
    .filter((page, index, list) => list.findIndex((other) => other.id === page.id) === index);
  const byLabel = [...labelled, ...byKeyword];
  const listed = new Set(byLabel.map((page) => page.id));
  const groupLabels = entries.flatMap((entry) => (entry.kind === 'group' ? [entry.label] : []));
  const byGroup = rankNames(groupLabels, query, limit).flatMap((label) =>
    pages.filter((page) => page.section === label && !listed.has(page.id))
  );
  return [...byLabel, ...byGroup].slice(0, limit).map(({ name, id, section }) => ({ name, href: id, section }));
}
