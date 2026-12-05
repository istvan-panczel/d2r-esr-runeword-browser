import type { GearDollSlot } from '@/components/gear/GearDoll';
import type { ItemRef } from '../buildData';
import {
  GEAR_SLOT_AREAS,
  GEAR_SLOT_LABELS,
  gearSlotKey,
  itemRefTile,
  slotMarkers,
  type BuildGearSlot,
  type SlotMarkerInput,
} from '../utils/gearTiles';
import type { GearSection } from './buildFormModel';
import { GearSlotBadges, GearTilePlaceholder } from './GearSlotBadges';

interface GearDollSlotsInput<K extends BuildGearSlot> {
  readonly section: GearSection;
  /** The slots to draw, e.g. the ten equipment slots, or the eight worn ones plus the shown weapon set's two hands */
  readonly slots: readonly K[];
  /** The item each tile shows (on the build page: with the picked alternatives applied) */
  readonly items: Partial<Record<K, ItemRef | null>>;
  /** What a slot's markers come from besides its item: its alternatives, crafts, note and version diff */
  readonly markersOf?: (slot: K) => Omit<SlotMarkerInput, 'ref'>;
  /** Empty slots can be selected too (the editor picks one to fill it); default only filled slots */
  readonly emptySelectable?: boolean;
}

/**
 * One gear section as paperdoll slots (GearDoll `slots`): each slot's tile, markers and selection key
 * (`gearSlotKey(section, slot)`). The Compact gear view of the build page and of the editor both draw their dolls from it.
 */
export function gearDollSlots<K extends BuildGearSlot>({
  section,
  slots,
  items,
  markersOf,
  emptySelectable = false,
}: GearDollSlotsInput<K>): GearDollSlot[] {
  return slots.map((slot) => {
    // Indexing a generic Partial record drops `| undefined` from the type, so it is spelled out.
    const stored: ItemRef | null | undefined = items[slot];
    const ref = stored ?? null;
    const tile = ref === null ? null : itemRefTile(ref, slot);
    return {
      area: GEAR_SLOT_AREAS[slot],
      key: gearSlotKey(section, slot),
      label: GEAR_SLOT_LABELS[slot],
      item:
        tile === null
          ? null
          : {
              name: tile.name,
              nameClass: tile.nameClass,
              ...(tile.icon === undefined ? {} : { icon: tile.icon }),
              placeholder: <GearTilePlaceholder kind={tile.placeholderKind} />,
            },
      badges: <GearSlotBadges markers={slotMarkers({ ref, ...markersOf?.(slot) })} />,
      selectable: emptySelectable || ref !== null,
    };
  });
}
