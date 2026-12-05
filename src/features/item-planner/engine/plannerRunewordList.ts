/**
 * The crafter's runeword picker as plain data: which runewords a magic item can take (plannerRuneword.ts rules), one
 * entry per recipe variant (socket count + runes; rows that differ only by the jewel kind or the item types are one
 * entry), search, the other-item-type variants behind a toggle, a capped list. Gem recipes are never listed (the perk
 * excludes them).
 */
import { fitsItemTypes } from '@/features/game-data/engine/bestBase';
import type { Affix, BaseItem, TxtRuneword, TxtRunewordRow } from '@/features/game-data/engine/schema';
import { socketCapAt } from '@/features/game-data/engine/sockets';
import type { PlannedItem } from '../model/plannedItem';
import { affixSocketCount, baseThresholds, type PlannerType } from './plannerLegality';
import { isGemRow, rowRunes, runewordRowReasons, runewordState, type RunewordBlock, type RunewordSocketContext } from './plannerRuneword';

export const RUNEWORD_PICKER_PAGE_SIZE = 50;

export interface RunewordPickerEntry {
  readonly runeword: TxtRuneword;
  /** The row a pick makes (index into `runeword.rows`): the variant's first row that fits the base, else its first */
  readonly rowIndex: number;
  readonly row: TxtRunewordRow;
  /** Rune names in recipe order (runewords.json `ingredients`: jewels left out) */
  readonly runes: readonly string[];
  readonly reasons: readonly RunewordBlock[];
  /** The item's runeword (this variant) */
  readonly current: boolean;
  readonly selectable: boolean;
}

export interface RunewordPickerSource extends RunewordSocketContext {
  readonly entries: readonly RunewordPickerEntry[];
}

export interface RunewordPickerRules {
  readonly runewords: readonly TxtRuneword[];
  readonly affixes: readonly Affix[];
  readonly types: readonly PlannerType[];
}

/** Every recipe variant without gems, sorted by name then socket count, with the reasons it cannot be made in the item. */
export function runewordPickerSource(item: PlannedItem, base: BaseItem, rules: RunewordPickerRules): RunewordPickerSource {
  const thresholds = baseThresholds(base, rules.types);
  const cap = socketCapAt(base, item.ilvl, thresholds);
  const fromAffix = affixSocketCount(item, base, rules.affixes, thresholds);
  const state = runewordState(item, base, rules.runewords);
  const entries: RunewordPickerEntry[] = [];
  for (const runeword of rules.runewords) {
    const variants = new Map<string, { row: TxtRunewordRow; index: number }[]>();
    runeword.rows.forEach((row, index) => {
      if (isGemRow(row)) return;
      const key = `${String(row.sockets)}|${rowRunes(row).join(',')}`;
      variants.set(key, [...(variants.get(key) ?? []), { row, index }]);
    });
    for (const rows of variants.values()) {
      const first = rows.find((entry) => fitsItemTypes(base, entry.row)) ?? rows.at(0);
      if (first === undefined) continue;
      const { row, index: rowIndex } = first;
      const reasons = runewordRowReasons(base, row, { cap, fromAffix });
      const current =
        state.status === 'ok' &&
        state.runeword === runeword &&
        state.row.sockets === row.sockets &&
        rowRunes(state.row).join() === rowRunes(row).join();
      entries.push({ runeword, rowIndex, row, runes: row.ingredients, reasons, current, selectable: reasons.length === 0 && !current });
    }
  }
  entries.sort((a, b) => a.runeword.name.localeCompare(b.runeword.name) || a.row.sockets - b.row.sockets);
  return { cap, fromAffix, entries };
}

/** Lower-case text the search reads: name, runes, stat text */
function searchText(entry: RunewordPickerEntry): string {
  return [entry.runeword.name, ...entry.runes, ...entry.row.text].join(' ').toLowerCase();
}

export interface RunewordPickerList {
  /** Pickable entries (and the current one) first, then the blocked ones */
  readonly entries: readonly RunewordPickerEntry[];
  readonly selectableCount: number;
  /** Entries that match the search but are hidden as runewords for other item types */
  readonly hiddenOtherTypes: number;
}

/** The entries matching `query` (every term in the name, the runes or the stat text), other item types left out unless asked. */
export function runewordPickerList(
  entries: readonly RunewordPickerEntry[],
  options: { readonly query: string; readonly showOtherTypes: boolean }
): RunewordPickerList {
  const terms = options.query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = terms.length === 0 ? entries : entries.filter((entry) => terms.every((term) => searchText(entry).includes(term)));
  const shown = options.showOtherTypes ? matching : matching.filter((entry) => !entry.reasons.includes('type'));
  return {
    entries: [
      ...shown.filter((entry) => entry.selectable || entry.current),
      ...shown.filter((entry) => !entry.selectable && !entry.current),
    ],
    selectableCount: shown.filter((entry) => entry.selectable).length,
    hiddenOtherTypes: matching.length - shown.length,
  };
}

/** "Ma + Sa + Mu + Ne" ("Rune" dropped from each name) */
export function runeRecipe(runes: readonly string[]): string {
  return runes.map((name) => name.replace(/ Rune$/, '')).join(' + ');
}
