/** Small view helpers of the planned item preview (the numbers themselves are plannerItemText.ts). */
import type { Affix } from '@/features/game-data/engine/schema';
import type { PlannedItem } from '../model/plannedItem';
import { resolvePlannedAffix } from './plannerStats';
import { isJewelEntry } from './plannerJewels';

/** The planned jewels in the item's sockets */
const jewelCount = (item: Pick<PlannedItem, 'socketed'>) => (item.socketed ?? []).filter(isJewelEntry).length;

/** The picked affixes that no longer resolve, with their index in `item.affixes` (for a remove button). */
export function outdatedAffixes(item: Pick<PlannedItem, 'affixes'>, affixes: readonly Affix[]): { index: number; name: string }[] {
  return item.affixes.flatMap((planned, index) =>
    resolvePlannedAffix(planned, affixes) === undefined ? [{ index, name: planned.name === '' ? '(unnamed)' : planned.name }] : []
  );
}

/** What the paste field says when a code does not load (decodePlannedItem's reasons). */
export function codeErrorText(reason: 'format' | 'newer' | 'invalid'): string {
  switch (reason) {
    case 'format':
      return 'This is not an item code. A code starts with ESRI1-; a link to the Item Planner works too.';
    case 'newer':
      return 'This code comes from a newer version of the site. Reload the page and try again.';
    case 'invalid':
      return 'The code reads, but the item in it is not valid. It may be damaged or cut short.';
  }
}

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** " (the planned jewel was removed too)" when the runeword's sockets held planned jewels */
const jewelsToo = (before: Pick<PlannedItem, 'socketed'>) => {
  const jewels = jewelCount(before);
  if (jewels === 0) return '';
  return jewels === 1 ? ' (the planned jewel was removed too)' : ` (the ${String(jewels)} planned jewels were removed too)`;
};

/**
 * What a base change removed (the reducer's setBase keeps what still fits): the affixes that cannot roll on the new base,
 * socket fillers past its limit, a lower socket count, the enhancements. Null when nothing was removed.
 */
export function baseChangeMessage(before: PlannedItem, after: PlannedItem, baseName: string): string | null {
  const parts: string[] = [];
  const affixes = before.affixes.length - after.affixes.length;
  if (affixes > 0) parts.push(`${count(affixes, 'affix', 'affixes')} that cannot roll on it`);
  const sockets = before.sockets ?? 0;
  const newSockets = after.sockets ?? 0;
  const jewels = jewelCount(before) - jewelCount(after);
  const fillers = (before.socketed?.length ?? 0) - (after.socketed?.length ?? 0) - jewels;
  if (newSockets < sockets) {
    const what = [
      ...(fillers > 0 ? [count(fillers, 'socket filler', 'socket fillers')] : []),
      ...(jewels > 0 ? [count(jewels, 'planned jewel', 'planned jewels')] : []),
    ];
    const lost = what.length > 0 ? ` with ${what.join(' and ')}` : '';
    parts.push(`${count(sockets - newSockets, 'socket', 'sockets')} past its limit${lost}`);
  }
  if ((before.crafts?.length ?? 0) > 0 && (after.crafts?.length ?? 0) === 0) parts.push('the enhancements (they depend on the item type)');
  if (before.rw !== undefined && after.rw === undefined)
    parts.push(
      `the runeword ${before.rw.name} (it cannot be made in it; the sockets are empty now${jewelCount(before) > 0 ? ', its planned jewels too' : ''})`
    );
  if (parts.length === 0) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
  return `Changed the base to ${baseName}: removed ${list}.`;
}

/**
 * What a quality or item level change did to the item's runeword (the reducer removes a runeword no row of which fits
 * any more and empties the sockets); null when the runeword is still there or there was none.
 */
export function runewordRemovedMessage(before: PlannedItem, after: PlannedItem): string | null {
  if (before.rw === undefined || after.rw !== undefined) return null;
  const name = before.rw.name;
  const empty = `The sockets are empty now${jewelsToo(before)}.`;
  if (after.q !== 'magic') return `Removed the runeword ${name}: a runeword can be made in a magic item only. ${empty}`;
  if (after.ilvl !== before.ilvl)
    return `Removed the runeword ${name}: the base cannot have its ${count(before.sockets ?? 0, 'socket', 'sockets')} at item level ${String(after.ilvl)}. ${empty}`;
  return `Removed the runeword ${name}. ${empty}`;
}

/**
 * What picking a runeword did to the item's planned jewels: they go into the recipe's jewel sockets when a row of it
 * takes them all, else they are removed (the reducer's setRuneword). Null when none was removed.
 */
export function runewordJewelsMessage(before: PlannedItem, after: PlannedItem): string | null {
  const lost = jewelCount(before) - jewelCount(after);
  if (lost <= 0 || after.rw === undefined) return null;
  return `Removed ${lost === 1 ? 'the planned jewel' : `the ${String(lost)} planned jewels`}: the recipe of ${after.rw.name} has no jewel sockets of their kind for ${lost === 1 ? 'it' : 'them'}.`;
}
