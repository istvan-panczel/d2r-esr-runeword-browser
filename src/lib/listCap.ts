/**
 * Long picker lists render only their first options (nothing is virtualised); the rest are reached by typing.
 * `capList` cuts the list and keeps the full count, `listCapText` words the last row that says so.
 */

export interface CappedList<T> {
  /** The options to render */
  readonly shown: readonly T[];
  /** How many options there are before the cut */
  readonly total: number;
}

/** The first `max` items, with the full count. */
export function capList<T>(items: readonly T[], max: number): CappedList<T> {
  return { shown: items.length > max ? items.slice(0, max) : items, total: items.length };
}

/** "Showing 100 of 638: type to narrow." when the list was cut, null when everything is shown. */
export function listCapText(shown: number, total: number): string | null {
  if (shown >= total) return null;
  return `Showing ${String(shown)} of ${String(total)}: type to narrow.`;
}

/**
 * One line for a picker whose groups are each cut (their notes say "Showing 8 of 23: …"): "15 more matches are not
 * listed: type to narrow.", null when every group is whole. A picker's single live region reads it.
 */
export function groupsCapText(groups: readonly { readonly shown: number; readonly total: number }[]): string | null {
  const hidden = groups.reduce((sum, group) => sum + Math.max(0, group.total - group.shown), 0);
  if (hidden === 0) return null;
  return `${String(hidden)} more ${hidden === 1 ? 'match is' : 'matches are'} not listed: type to narrow.`;
}
