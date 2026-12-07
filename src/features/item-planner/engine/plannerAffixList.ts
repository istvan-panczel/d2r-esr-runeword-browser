/**
 * The crafter's affix lists as plain data: which affixes the picker offers for a slot (search, order, the hidden
 * other-item-type affixes, a cap on what is rendered) and how a quality's prefix / suffix slots are filled. The
 * legality itself is plannerLegality.ts; this file only arranges its statuses for the UI.
 */
import type { Affix, BaseItem } from '@/features/game-data/engine/schema';
import { affixSearchText } from '@/features/game-data/utils/filterAffixes';
import type { PlannedItem } from '../model/plannedItem';
import { affixStatuses, hasFreeSlot, slotLimits, type AffixStatus, type PickedAffixStatus, type PlannerType } from './plannerLegality';
import { resolvePlannedAffix } from './plannerStats';

/** How many picker rows are rendered at first, and added by each "Show more" */
export const AFFIX_PICKER_PAGE_SIZE = 50;

export interface AffixPickerEntry {
  readonly status: AffixStatus;
  /** The affix being replaced (the picker was opened from its row) */
  readonly current: boolean;
  /** Already in another slot of the item: not offered again */
  readonly onItem: boolean;
  /** Can be picked: legal, not the one being replaced, not already on the item */
  readonly selectable: boolean;
}

export interface AffixPickerSource {
  /** The item's affix level */
  readonly alvl: number;
  readonly entries: readonly AffixPickerEntry[];
}

/**
 * The picker's entries for adding an affix of `kind`, or for replacing `item.affixes[replaceIndex]` (then the statuses
 * are those of the item without that affix: its own group and slot do not block the alternatives). `types` (socket
 * thresholds) matter for an item with a runeword: a Socketed affix must keep its socket count. `affixBase`: the base a
 * transformed item's affixes were rolled on (plannerTransform `affixBaseOf`).
 */
export function affixPickerSource(
  item: PlannedItem,
  base: BaseItem,
  affixes: readonly Affix[],
  kind: Affix['kind'],
  replaceIndex?: number,
  types: readonly PlannerType[] = [],
  affixBase: BaseItem = base
): AffixPickerSource {
  const replaced = replaceIndex === undefined ? undefined : item.affixes[replaceIndex];
  const rest = replaced === undefined ? item : { ...item, affixes: item.affixes.filter((_, i) => i !== replaceIndex) };
  const statuses = affixStatuses(rest, base, affixes, types, affixBase);
  const list = kind === 'p' ? statuses.prefixes : kind === 's' ? statuses.suffixes : statuses.automods;
  // compared by the affix a pick resolves to (a stored id an ESR update moved still counts)
  const onItem = new Set(statuses.picked.flatMap((status) => (status.affix === null ? [] : [status.affix])));
  const current = replaced === undefined ? undefined : resolvePlannedAffix(replaced, affixes);
  const entries = list.map((status): AffixPickerEntry => {
    const isCurrent = current === status.affix;
    const taken = onItem.has(status.affix);
    return { status, current: isCurrent, onItem: taken, selectable: status.ok && !isCurrent && !taken };
  });
  return { alvl: statuses.alvl, entries };
}

/** Blocked because the affix is for other item types (or another base's automatic affix pool): noise in the list */
export function isOtherTypeEntry(entry: Pick<AffixPickerEntry, 'status'>): boolean {
  return entry.status.reasons.includes('type') || entry.status.reasons.includes('automod-pool');
}

export interface AffixPickerList {
  /** Pickable entries (and the one being replaced) first, then the blocked ones; both in data order */
  readonly entries: readonly AffixPickerEntry[];
  /** How many of the entries can be picked */
  readonly selectableCount: number;
  /** Entries that match the search but are hidden as affixes for other item types */
  readonly hiddenOtherTypes: number;
}

/**
 * The entries matching `query` (every whitespace-separated term in the name or the stat text, case ignored), the
 * other-item-type ones left out unless `showOtherTypes`.
 */
export function affixPickerList(
  entries: readonly AffixPickerEntry[],
  options: { readonly query: string; readonly showOtherTypes: boolean }
): AffixPickerList {
  const terms = options.query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = entries.filter((entry) => {
    if (terms.length === 0) return true;
    const text = affixSearchText(entry.status.affix);
    return terms.every((term) => text.includes(term));
  });
  const shown = options.showOtherTypes ? matching : matching.filter((entry) => !isOtherTypeEntry(entry));
  const first = shown.filter((entry) => entry.selectable || entry.current);
  const rest = shown.filter((entry) => !entry.selectable && !entry.current);
  return {
    entries: [...first, ...rest],
    selectableCount: shown.filter((entry) => entry.selectable).length,
    hiddenOtherTypes: matching.length - shown.length,
  };
}

export interface SlotRow {
  readonly status: PickedAffixStatus;
  /** Past the quality's slots on an item with the extra-affix perk: the perk's extra affix */
  readonly extra: boolean;
}

export interface KindSlots {
  /** Prefixes (or suffixes) the quality gives: 1 magic, 3 rare */
  readonly limit: number;
  /** The item's affixes of the kind, in pick order */
  readonly rows: readonly SlotRow[];
  /** Free slots of the quality (a rare jewel's total of 4 counts: with 3 prefixes it has 1 free suffix slot) */
  readonly empty: number;
  /** The quality's slots are full but the extra-affix perk still has its one affix to give */
  readonly canAddExtra: boolean;
  /** A total below both kinds' limits (a rare jewel: 4): the affixes in use of it; null without such a total */
  readonly total: { readonly used: number; readonly limit: number } | null;
  /** The kind has room of its own, but the total is reached (a rare jewel with 4 affixes and 2 of this kind) */
  readonly totalFull: boolean;
}

/** How the item fills its prefix (or suffix) slots. */
export function kindSlots(
  item: PlannedItem,
  base: Pick<BaseItem, 'ancestors'>,
  picked: readonly PickedAffixStatus[],
  kind: 'p' | 's'
): KindSlots {
  const limits = slotLimits(item.q, base);
  const limit = limits.perKind;
  const rows = picked
    .filter((status) => status.planned.k === kind)
    .map((status, i): SlotRow => ({ status, extra: i >= limit && item.extra === true }));
  // the slots in use: each kind up to its limit (the perk's extra affix is past them)
  const used = (k: 'p' | 's') => Math.min(limit, item.affixes.filter((planned) => planned.k === k).length);
  const empty = Math.max(0, Math.min(limit - rows.length, limits.total - used('p') - used('s')));
  const total = limits.total < 2 * limit ? { used: used('p') + used('s'), limit: limits.total } : null;
  return {
    limit,
    rows,
    empty,
    canAddExtra: rows.length >= limit && hasFreeSlot(item, base, kind),
    total,
    totalFull: total !== null && rows.length < limit && empty === 0,
  };
}

/** A kind block's heading: "Prefixes (2 of 3)", with a total below both limits "Prefixes (2 of 3 · 4 of 4 in total)" */
export function kindSlotsHeading(title: string, slots: Pick<KindSlots, 'rows' | 'limit' | 'total'>): string {
  const total = slots.total === null ? '' : ` · ${String(slots.total.used)} of ${String(slots.total.limit)} in total`;
  return `${title} (${String(slots.rows.length)} of ${String(slots.limit)}${total})`;
}

/**
 * The affix's name in the crafter; a nameless automatic modifier (most of them) is "Automatic modifier": its stat
 * text shows under the title already (the picker row, the roll row), so it is not repeated as the title.
 */
export function affixTitle(affix: Pick<Affix, 'name' | 'kind'>): string {
  if (affix.name !== '') return affix.name;
  return affix.kind === 'a' ? 'Automatic modifier' : '(unnamed)';
}
