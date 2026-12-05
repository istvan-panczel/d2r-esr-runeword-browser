import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { GearTile, type GearTileItem } from './GearTile';

/** The doll's grid areas: the in-game equipment screen's slots (the save file's names). */
export type GearArea = 'head' | 'neck' | 'torso' | 'rightHand' | 'leftHand' | 'rightRing' | 'leftRing' | 'belt' | 'gloves' | 'feet';

/** One tile of the doll. */
export interface GearDollSlot {
  /** Where on the doll it goes */
  readonly area: GearArea;
  /** The selection key (unique within the doll) */
  readonly key: string;
  readonly label: string;
  /** null: an empty slot */
  readonly item: GearTileItem | null;
  /** Markers over the tile's corner (see GearTile) */
  readonly badges?: ReactNode;
  /** Whether the tile can be selected; default: filled tiles only. A tile that cannot, filled or empty, is a plain box */
  readonly selectable?: boolean;
}

/**
 * The in-game equipment screen's arrangement: helm and amulet on top, the hands beside the body armor, the rings beside
 * the belt, gloves and boots at the bottom. CSS grid areas, so every slot keeps its place even when others are hidden.
 */
const AREAS = `". head neck" "rightHand torso leftHand" "rightRing belt leftRing" "gloves . feet"`;

const TALL_AREAS: ReadonlySet<GearArea> = new Set(['rightHand', 'leftHand', 'torso']);

interface GearDollProps {
  readonly slots: readonly GearDollSlot[];
  /** The selected slot's key, or null */
  readonly selected: string | null;
  readonly onSelect: (key: string) => void;
  /** Fill the parent's width instead of the default `max-w-md` (28rem): the tiles grow and shrink with a resizable column */
  readonly fill?: boolean;
}

/** A paperdoll of item tiles; each selectable tile is a button that selects its slot (the caller shows the item's card). */
export function GearDoll({ slots, selected, onSelect, fill = false }: GearDollProps) {
  return (
    <div className={cn('grid grid-cols-3 gap-2', fill ? 'w-full' : 'max-w-md')} style={{ gridTemplateAreas: AREAS }}>
      {slots.map((slot) => (
        <GearTile
          key={slot.key}
          label={slot.label}
          item={slot.item}
          badges={slot.badges}
          selected={selected === slot.key}
          onSelect={
            (slot.selectable ?? slot.item !== null)
              ? () => {
                  onSelect(slot.key);
                }
              : undefined
          }
          style={{ gridArea: slot.area }}
          className={TALL_AREAS.has(slot.area) ? 'min-h-28' : undefined}
        />
      ))}
    </div>
  );
}
