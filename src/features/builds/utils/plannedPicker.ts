/**
 * The slot picker's planned items (Item Planner): the saved items of this browser that fit a slot, the offer for a
 * pasted item code, and what placing an item does to the slot (its ref, and its own enhancements as the slot's crafts).
 * See builds-feature-docs/FEATURE-BUILD-SHARING.md ("Planned items in the picker").
 */
import type { BaseItem } from '@/features/game-data/engine/schema';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { decodePlannedItem } from '@/features/item-planner/engine/plannerCode';
import { codeErrorText } from '@/features/item-planner/engine/plannerPreview';
import { isJewelCode } from '@/features/item-planner/engine/plannerJewels';
import { plannerActions, reducePlanner } from '@/features/item-planner/engine/plannerReducer';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import type { PlannerLibraryEntry } from '@/features/item-planner/store/plannerLibrary';
import type { CraftAnnotation, PlannedItemRef } from '../buildData';
import { plannedRef } from './buildSnapshot';
import { plannedItemName } from './plannedItems';
import { baseSlotGroups, itemFitsSlot, type PickerSlot, type SlotTypeInfo } from './slotFit';

/** What the picker knows of the bases and types (bases.json + types.json, loaded when it opens) */
export interface PlannedSlotData {
  readonly baseByCode: ReadonlyMap<string, Pick<BaseItem, 'type' | 'name'>>;
  readonly typeByCode: ReadonlyMap<string, SlotTypeInfo>;
}

/**
 * Whether a planned item goes in the slot: by its base's slot groups (an unknown base or type fits everywhere). A
 * planned jewel never does: it goes in a socket.
 */
export function plannedFitsSlot(item: Pick<PlannedItem, 'base'>, slot: PickerSlot, data: PlannedSlotData): boolean {
  if (isJewelCode(item.base)) return false;
  const base = data.baseByCode.get(item.base);
  return itemFitsSlot(slot, { type: 'planned', slotGroups: base === undefined ? undefined : baseSlotGroups(base, data.typeByCode) });
}

/**
 * A short name without the text bundles (for the picker rows): rare = its own name, else the base name; magic = the
 * stored prefix and suffix names around the base name. Placing an item uses the rendered name (plannedItemName).
 */
export function quickPlannedName(item: PlannedItem, baseName: string | undefined): string {
  const base = baseName ?? item.base;
  if (item.q === 'rare') return item.name ?? base;
  const prefix = item.affixes.find((affix) => affix.k === 'p')?.name ?? '';
  const suffix = item.affixes.find((affix) => affix.k === 's')?.name ?? '';
  return [prefix, base, suffix].filter((part) => part !== '').join(' ');
}

export interface LibraryMatches {
  /** The entries to list (label or name matching the query; fitting the slot unless `showAll`) */
  readonly entries: readonly PlannerLibraryEntry[];
  /** Entries matching the query that the slot filter hides */
  readonly hidden: number;
}

/**
 * The saved items for the picker's "My items" group: the label or the quick name contains the query (case ignored; an
 * empty query matches all), and the item fits the slot unless `showAll`.
 */
export function libraryMatches(
  entries: readonly PlannerLibraryEntry[],
  query: string,
  slot: PickerSlot,
  showAll: boolean,
  data: PlannedSlotData
): LibraryMatches {
  const q = query.trim().toLowerCase();
  const matching = entries.filter(
    (entry) =>
      q === '' ||
      entry.label.toLowerCase().includes(q) ||
      quickPlannedName(entry.item, data.baseByCode.get(entry.item.base)?.name).toLowerCase().includes(q)
  );
  // a jewel goes in a socket, never in a gear slot: not even listed with "show all"
  const gear = matching.filter((entry) => !isJewelCode(entry.item.base));
  const fitting = showAll ? gear : gear.filter((entry) => plannedFitsSlot(entry.item, slot, data));
  return { entries: fitting, hidden: gear.length - fitting.length };
}

/** Text the picker reads as an item code attempt: it starts with the code prefix (`ESRI…`) or holds an `item=` link. */
export function looksLikeItemCode(text: string): boolean {
  const trimmed = text.trim();
  return /^ESRI\d*-/.test(trimmed) || /[?&]item=ESRI/.test(trimmed);
}

/** What the slot picker says for a pasted jewel's code */
export const JEWEL_CODE_TEXT = 'This code holds a jewel: a jewel goes in a socket, not in a gear slot.';

export type PastedOffer =
  | { readonly kind: 'none' }
  | { readonly kind: 'error'; readonly text: string }
  /** `fits`: the item goes in the slot (offered without "Show all items" only then) */
  | { readonly kind: 'item'; readonly item: PlannedItem; readonly fits: boolean };

/** What the picker offers for its search text: a decoded item, the decode error for a code attempt, or nothing. */
export function pastedOffer(text: string, slot: PickerSlot, data: PlannedSlotData): PastedOffer {
  if (!looksLikeItemCode(text)) return { kind: 'none' };
  const result = decodePlannedItem(text);
  if (!result.ok) return { kind: 'error', text: codeErrorText(result.reason) };
  if (isJewelCode(result.item.base)) return { kind: 'error', text: JEWEL_CODE_TEXT };
  return { kind: 'item', item: result.item, fits: plannedFitsSlot(result.item, slot, data) };
}

/**
 * Placing a planned item: the ref, the crafts the slot takes (undefined: the slot keeps its own) and, with them, the
 * slot's Maple Leaves flag (the item's `mapled`; undefined: the slot keeps its own).
 */
export interface PlannedPlacement {
  readonly ref: PlannedItemRef;
  readonly crafts: readonly CraftAnnotation[] | undefined;
  readonly mapled: boolean | undefined;
}

/**
 * A saved or pasted item placed in a slot. With the text data its stored affix ids are made current (the planner's
 * load) and its name is rendered; without (the bundles failed) it goes in as it is, under `fallbackName`. Its own
 * enhancements (`item.crafts`) become the slot's crafts and its `mapled` the slot's flag, replacing the slot's; without
 * enhancements the slot keeps its own (the ref never carries either: plannedItemForBuild).
 */
export function plannedPlacement(item: PlannedItem, data: PlannerTextData | null, fallbackName: string): PlannedPlacement {
  const loaded =
    data === null ? item : (reducePlanner(null, plannerActions.load(item), { ...data, runewords: data.runewords ?? [] }) ?? item);
  const name = data === null ? fallbackName : plannedItemName(loaded, data);
  const crafts = loaded.crafts !== undefined && loaded.crafts.length > 0 ? loaded.crafts : undefined;
  return { ref: plannedRef(loaded, name), crafts, mapled: crafts === undefined ? undefined : loaded.mapled === true };
}
