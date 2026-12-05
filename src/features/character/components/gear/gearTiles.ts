import type { GearDollSlot } from '@/components/gear/GearDoll';
import type { GearTileItem } from '@/components/gear/GearTile';
import { itemNameClass } from '@/features/stash/components/items/itemClasses';
import type { ItemRow } from '@/features/stash/engine/items/allItems';
import type { GearSlot } from '../../engine/characterItems';

/** A save item as a gear tile: its name, quality colour and art. */
export function rowTileItem(row: ItemRow): GearTileItem {
  return { name: row.name, nameClass: itemNameClass(row), icon: row.info.icon };
}

/** A character's (or mercenary's) gear slots as doll tiles, keyed by `keyOf`. */
export function rowDollSlots(slots: readonly GearSlot[], keyOf: (slot: GearSlot) => string): GearDollSlot[] {
  return slots.map((slot) => ({
    area: slot.key,
    key: keyOf(slot),
    label: slot.label,
    item: slot.row === null ? null : rowTileItem(slot.row),
  }));
}
