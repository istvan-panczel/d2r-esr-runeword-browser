/** Small view helpers of the planned item preview (the numbers themselves are plannerItemText.ts). */
import type { Affix, BaseItem } from '@/features/game-data/engine/schema';
import type { PlannedItem } from '../model/plannedItem';
import { resolvePlannedAffix } from './plannerStats';
import { transformKindWord } from './plannerTransform';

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

/**
 * What a base change removed (the reducer's setBase keeps what still fits): the affixes that cannot roll on the new base,
 * socket fillers past its limit, a lower socket count, a transform it does not take, the enhancements. Null when nothing
 * was removed.
 */
export function baseChangeMessage(before: PlannedItem, after: PlannedItem, baseName: string): string | null {
  const parts: string[] = [];
  const affixes = before.affixes.length - after.affixes.length;
  if (affixes > 0) parts.push(`${count(affixes, 'affix', 'affixes')} that cannot roll on it`);
  const sockets = before.sockets ?? 0;
  const newSockets = after.sockets ?? 0;
  const fillers = (before.socketed?.length ?? 0) - (after.socketed?.length ?? 0);
  if (newSockets < sockets) {
    const lost = fillers > 0 ? ` with ${count(fillers, 'socket filler', 'socket fillers')}` : '';
    parts.push(`${count(sockets - newSockets, 'socket', 'sockets')} past its limit${lost}`);
  }
  if (before.rolledAs !== undefined && after.rolledAs === undefined)
    parts.push('the transform (the affixes were rolled on a base it cannot be turned into)');
  if ((before.crafts?.length ?? 0) > 0 && (after.crafts?.length ?? 0) === 0) parts.push('the enhancements (they depend on the item type)');
  if (before.rw !== undefined && after.rw === undefined)
    parts.push(`the runeword ${before.rw.name} (it cannot be made in it; the sockets are empty now)`);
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
  if (after.q !== 'magic') return `Removed the runeword ${name}: a runeword can be made in a magic item only. The sockets are empty now.`;
  if (after.ilvl !== before.ilvl)
    return `Removed the runeword ${name}: the base cannot have its ${count(before.sockets ?? 0, 'socket', 'sockets')} at item level ${String(after.ilvl)}. The sockets are empty now.`;
  return `Removed the runeword ${name}. The sockets are empty now.`;
}

/**
 * What a change of "affixes rolled as" (the reducer's setRolledAs, a transformed item) removed: the affixes that cannot
 * roll on the new affix base ("Affixes rolled as a belt: removed 2 affixes that cannot roll on a belt."); null when it
 * kept them all.
 */
export function rolledAsChangeMessage(
  before: PlannedItem,
  after: PlannedItem,
  affixBase: Pick<BaseItem, 'ancestors' | 'name'>
): string | null {
  const removed = before.affixes.length - after.affixes.length;
  if (removed <= 0) return null;
  const word = transformKindWord(affixBase) ?? affixBase.name;
  const head = after.rolledAs === undefined ? 'Not transformed' : `Affixes rolled as ${word}`;
  return `${head}: removed ${count(removed, 'affix', 'affixes')} that cannot roll on ${word}.`;
}

/** Said when a switch to magic ended a transform (magic items cannot be transformed); null otherwise */
export function transformEndedMessage(before: PlannedItem, after: PlannedItem): string | null {
  if (before.rolledAs === undefined || after.rolledAs !== undefined || after.q !== 'magic') return null;
  return "Magic items cannot be transformed: the affixes are judged on the item's own base again.";
}
