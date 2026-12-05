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
