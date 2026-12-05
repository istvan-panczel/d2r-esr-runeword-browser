/** Small view helpers of the planned item preview (the numbers themselves are plannerItemText.ts). */
import type { Affix } from '@/features/game-data/engine/schema';
import type { PlannedItem } from '../model/plannedItem';
import { resolvePlannedAffix } from './plannerStats';

/** The base lines with "(before enhancements)" after the required level when the item has enhancements. */
export function baseLinesWithEnhancements(lines: readonly string[], hasEnhancements: boolean): string[] {
  if (!hasEnhancements) return [...lines];
  return lines.map((line) => (line.startsWith('Required Level:') ? `${line} (before enhancements)` : line));
}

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
 * socket fillers past its limit, a lower socket count, the enhancements. Null when nothing was removed.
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
  if ((before.crafts?.length ?? 0) > 0 && (after.crafts?.length ?? 0) === 0) parts.push('the enhancements (they depend on the item type)');
  if (parts.length === 0) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
  return `Changed the base to ${baseName}: removed ${list}.`;
}
