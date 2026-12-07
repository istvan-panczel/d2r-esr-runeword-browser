// A slot's flags (SlotFlags in buildData.ts): a transformed glove, belt or boot and the added level requirement removed
// with Maple Leaves. What they mean for the slot's enhancement target, when the editor offers them, what happens to them
// when the slot's item changes, and the lines the slot shows. See builds-feature-docs/FEATURE-BUILD-SHARING.md
// ("Slot flags").

import { isJewelCode } from '@/features/item-planner/engine/plannerJewels';
import type { ItemRef, SlotFlags, TransformFamily } from '../buildData';
import { itemBase, itemEnhancementTarget, mapleLeafStep, TRANSFORM_KIND_TYPES, type CraftLookups, type EnhancementTarget } from './crafts';
import { isTransformedPlacement, slotTransformKind, transformKindOf, type PickerSlot } from './slotFit';

/** "gloves", "a belt", "boots": a transform kind in a sentence */
const KIND_NOUNS: Readonly<Record<TransformFamily, string>> = { gloves: 'gloves', belt: 'a belt', boots: 'boots' };

/**
 * Whether the slot's item can be marked transformed (`SlotFlags.transformed`, "This item was transformed"): a unique or
 * set glove, belt or boot in its own kind's slot (turned into another of the three and back). One in another kind's
 * slot is transformed anyway (isTransformedPlacement); a planned item by its own `rolledAs`.
 */
export function canMarkTransformed(slot: PickerSlot, ref: ItemRef | null | undefined): boolean {
  const kind = transformKindOf(ref);
  return kind !== undefined && kind === slotTransformKind(slot);
}

/**
 * The options of the slot's enhancement target (itemEnhancementTarget): `transformed` from the slot's flag where the
 * item can carry it (canMarkTransformed), a planned item's from its `rolledAs`; `mapled` from the slot's flag. A unique
 * or set item worn as another kind is transformed by itemEnhancementTarget itself.
 */
export function slotTargetOptions(
  slot: PickerSlot,
  ref: ItemRef | null | undefined,
  flags: SlotFlags | undefined
): { transformed: boolean; mapled: boolean } {
  const transformed =
    ref?.type === 'planned' ? ref.item.rolledAs !== undefined : canMarkTransformed(slot, ref) && flags?.transformed === true;
  return { transformed, mapled: flags?.mapled === true };
}

/** The enhancement target of a slot's item with the slot's flags (itemEnhancementTarget + slotTargetOptions) */
export function slotItemTarget(
  slot: PickerSlot,
  ref: ItemRef | null | undefined,
  lookups: CraftLookups | undefined,
  flags: SlotFlags | undefined
): EnhancementTarget {
  return itemEnhancementTarget(slot, ref, lookups, slotTargetOptions(slot, ref, flags));
}

/** The flags without the empty ones; undefined when none is left */
export function compactSlotFlags(flags: SlotFlags): SlotFlags | undefined {
  const result: SlotFlags = {
    ...(flags.transformed === true ? { transformed: true as const } : {}),
    ...(flags.mapled === true ? { mapled: true as const } : {}),
  };
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * The slot's flags once `ref` is its item. `transformed` stays only where the new item can carry it (canMarkTransformed);
 * `mapled` stays unless the new item is one no Maple Leaf recipe takes (mapleLeafStep: a quiver; judged only with the
 * lookups). `placedMapled`: the `mapled` of a planned item placed with its own enhancements (they become the slot's
 * crafts, so its flag becomes the slot's). Undefined for an empty slot or when nothing is left.
 */
export function slotFlagsAfterItemChange(
  slot: PickerSlot,
  ref: ItemRef | null,
  flags: SlotFlags | undefined,
  lookups: CraftLookups | undefined,
  placedMapled?: boolean
): SlotFlags | undefined {
  if (ref === null) return undefined;
  const mapled = placedMapled ?? flags?.mapled === true;
  const mapleable = lookups === undefined || mapleLeafStep(itemEnhancementTarget(slot, ref, lookups)) !== undefined;
  return compactSlotFlags({
    ...(flags?.transformed === true && canMarkTransformed(slot, ref) ? { transformed: true } : {}),
    ...(mapled && mapleable ? { mapled: true } : {}),
  });
}

/** "Transformed item (a belt worn as boots)" for a unique or set item worn as another kind; undefined otherwise */
export function transformedPlacementText(slot: PickerSlot, ref: ItemRef | null | undefined): string | undefined {
  const kind = transformKindOf(ref);
  const slotKind = slotTransformKind(slot);
  if (kind === undefined || slotKind === undefined || !isTransformedPlacement(slot, ref)) return undefined;
  return `Transformed item (${KIND_NOUNS[kind]} worn as ${KIND_NOUNS[slotKind]})`;
}

/** Said of a slot's item marked transformed in its own slot */
export const TRANSFORMED_BACK_TEXT = 'Transformed item (turned into gloves, a belt or boots and back)';
/** Said of a slot whose added level requirement was removed */
export const MAPLED_SLOT_TEXT = 'Added level requirement removed with Maple Leaves';

/**
 * The read-only lines of a slot's flags: the transform (worn as another kind, or marked transformed) and Maple Leaves
 * (when the item is one a Maple Leaf recipe takes, or while the lookups load). A planned item's card notes its own
 * transform (`rolledAs`), so it gets the Maple Leaves line only.
 */
export function slotFlagLines(
  slot: PickerSlot,
  ref: ItemRef | null | undefined,
  flags: SlotFlags | undefined,
  lookups: CraftLookups | undefined
): string[] {
  if (ref === null || ref === undefined) return [];
  const placed = transformedPlacementText(slot, ref);
  const transform = placed ?? (canMarkTransformed(slot, ref) && flags?.transformed === true ? TRANSFORMED_BACK_TEXT : undefined);
  const mapled =
    flags?.mapled === true && (lookups === undefined || mapleLeafStep(itemEnhancementTarget(slot, ref, lookups)) !== undefined)
      ? MAPLED_SLOT_TEXT
      : undefined;
  return [transform, mapled].filter((line) => line !== undefined);
}

/**
 * Why a unique or set item worn as another kind cannot be (after an ESR update): its base is in bases.json but has no
 * counterpart of the slot's kind for its quality ("Sash cannot be transformed into boots in the current game data.", "… into a belt …");
 * undefined when it can, when its base is unknown (the unique-only bases: cubemain has their rows, bases.json not their
 * counterparts) and for every other item.
 */
export function transformPlacementProblem(
  slot: PickerSlot,
  ref: ItemRef | null | undefined,
  lookups: CraftLookups | undefined
): string | undefined {
  const slotKind = slotTransformKind(slot);
  if (lookups === undefined || slotKind === undefined || !isTransformedPlacement(slot, ref)) return undefined;
  const own = itemBase(ref, lookups);
  if (own === undefined) return undefined;
  const quality = ref?.type === 'set' ? 'set' : 'uni';
  const kindType = TRANSFORM_KIND_TYPES[slotKind];
  const fits = (own.transforms ?? []).some(
    (entry) => entry.qualities.includes(quality) && lookups.baseByCode.get(entry.to)?.ancestors.includes(kindType) === true
  );
  return fits ? undefined : `${own.name} cannot be transformed into ${KIND_NOUNS[slotKind]} in the current game data.`;
}

/** Said of a planned jewel in a gear slot (only hand-edited build JSON gets one there: the picker never offers it) */
export const JEWEL_IN_SLOT = 'A jewel cannot be worn in this slot.';

/**
 * What is wrong with the slot's item where it is, shown on the build page and in the editor: a planned item on a jewel
 * base (JEWEL_IN_SLOT; the validator keeps it so no data is dropped, its enhancements then go by the slot), else a
 * unique or set item worn as a kind its base has no counterpart of (transformPlacementProblem); undefined otherwise.
 */
export function slotItemProblem(slot: PickerSlot, ref: ItemRef | null | undefined, lookups: CraftLookups | undefined): string | undefined {
  if (ref?.type === 'planned' && isJewelCode(ref.item.base)) return JEWEL_IN_SLOT;
  return transformPlacementProblem(slot, ref, lookups);
}
