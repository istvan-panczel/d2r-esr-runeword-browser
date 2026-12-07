/**
 * The builds gear as paperdoll tiles (the Compact gear view of the build page and the editor): where each builds slot
 * sits on the doll, what a tile shows of an item ref, the small markers of a slot and the selection keys. No React.
 */
import type { GearArea } from '@/components/gear/GearDoll';
import type { ItemIconRef } from '@/features/game-data/hooks/useItemIcons';
import { UNIQUE_NAME_CLASS } from '@/features/stash/components/shared/classes';
import { GEMWORD_NAME_CLASS, KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import type { CraftAnnotation, EquipmentSlot, ItemRef, WeaponSwapSlot } from '../buildData';
import type { GearSection } from '../components/buildFormModel';
import { itemRefName } from './buildSnapshot';
import { socketFillerCount } from './itemChoices';
import type { ItemDiff } from './itemDiff';

/** Any builds gear slot: the main / mercenary slots and the weapon swap's two. */
export type BuildGearSlot = EquipmentSlot | WeaponSwapSlot;

/** The slot names shown on the gear cards and tiles (the swap's two read "Weapon" / "Shield" like the main hands). */
export const GEAR_SLOT_LABELS: Readonly<Record<BuildGearSlot, string>> = {
  helmet: 'Helmet',
  weapon: 'Weapon',
  armor: 'Armor',
  shield: 'Shield',
  gloves: 'Gloves',
  belt: 'Belt',
  boots: 'Boots',
  ring1: 'Ring 1',
  amulet: 'Amulet',
  ring2: 'Ring 2',
  weapon2: 'Weapon',
  shield2: 'Shield',
};

/** Where each slot sits on the doll (the save import's mapping: weapon = right hand, ring 1 = right ring …). */
export const GEAR_SLOT_AREAS: Readonly<Record<BuildGearSlot, GearArea>> = {
  helmet: 'head',
  amulet: 'neck',
  armor: 'torso',
  weapon: 'rightHand',
  shield: 'leftHand',
  ring1: 'rightRing',
  ring2: 'leftRing',
  belt: 'belt',
  gloves: 'gloves',
  boots: 'feet',
  weapon2: 'rightHand',
  shield2: 'leftHand',
};

/** The ten main (and mercenary) slots in doll reading order: top row, middle rows, bottom row. */
export const DOLL_EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'helmet',
  'amulet',
  'weapon',
  'armor',
  'shield',
  'ring1',
  'belt',
  'ring2',
  'gloves',
  'boots',
];

/** The weapon swap's slots (Set II's hands). */
export const WEAPON_SWAP_SLOTS: readonly WeaponSwapSlot[] = ['weapon2', 'shield2'];

/** Set II's slot in the same hand as a Set I hand slot, and back. */
export const SWAP_SLOT_OF: Readonly<Record<Hand, WeaponSwapSlot>> = { weapon: 'weapon2', shield: 'shield2' };

/**
 * Generic art for slots whose item type has its own icon in icons.json `types`: only rings (`ring`) and amulets (`amul`).
 * Helm, body armor, shield, gloves, boots, belt and weapon types have none.
 */
const SLOT_TYPE_ICON: Partial<Readonly<Record<BuildGearSlot, ItemIconRef>>> = {
  ring1: { kind: 'type', code: 'ring' },
  ring2: { kind: 'type', code: 'ring' },
  amulet: { kind: 'type', code: 'amul' },
};

/** The generic icon of a slot (ring / amulet art), or undefined for the slots without one. */
export function slotTypeIcon(slot: BuildGearSlot): ItemIconRef | undefined {
  return SLOT_TYPE_ICON[slot];
}

/**
 * The name colour of a ref: unique and mythical amber, set green, runeword gold, gemword sky, custom text plain, a
 * planned item by its quality (magic blue, rare yellow: the stash's and the planner preview's colours).
 */
export function itemRefNameClass(ref: ItemRef): string {
  switch (ref.type) {
    case 'unique':
    case 'mythical':
      return UNIQUE_NAME_CLASS;
    case 'set':
      return KIND_NAME_CLASS.set;
    case 'runeword':
      return KIND_NAME_CLASS.runeword;
    case 'gemword':
      return GEMWORD_NAME_CLASS;
    case 'freetext':
      return 'text-foreground';
    case 'planned':
      return KIND_NAME_CLASS[ref.item.q];
  }
}

/** What a gear tile shows of a ref (GearTileItem without the placeholder node; the view draws it from `placeholderKind`). */
export interface ItemRefTile {
  readonly name: string;
  readonly nameClass: string;
  /** The item's own art (unique / set item / runeword or planned item base), else the slot's generic ring / amulet art, else none */
  readonly icon?: ItemIconRef;
  /** The ref's type: what to draw when there is no art (also when icons.json lacks the named art) */
  readonly placeholderKind: ItemRef['type'];
}

function ownIcon(ref: ItemRef): ItemIconRef | undefined {
  switch (ref.type) {
    case 'unique':
    case 'mythical':
      return { kind: 'unique', name: ref.snapshot.name };
    case 'set':
      return { kind: 'set', name: ref.name };
    case 'runeword':
      return ref.base === undefined ? undefined : { kind: 'base', code: ref.base.code };
    case 'planned':
      return { kind: 'base', code: ref.item.base };
    case 'gemword':
    case 'freetext':
      return undefined;
  }
}

/** A ref as a tile: name, its name colour (itemRefNameClass) and its art (own art first, then the slot's generic art). */
export function itemRefTile(ref: ItemRef, slot: BuildGearSlot): ItemRefTile {
  const icon = ownIcon(ref) ?? slotTypeIcon(slot);
  return {
    name: itemRefName(ref),
    nameClass: itemRefNameClass(ref),
    ...(icon === undefined ? {} : { icon }),
    placeholderKind: ref.type,
  };
}

/** The small markers of a slot's tile (see GearSlotBadges). */
export interface SlotMarkers {
  /** Alternative items listed for the slot */
  readonly alternatives: number;
  /** Crafting / corruption annotations on the main item */
  readonly crafts: number;
  /** Whether the slot has a non-blank note */
  readonly hasNote: boolean;
  /** Socket fillers chosen for the main item */
  readonly socketed: number;
  /** The main item's version diff, when it is not unchanged */
  readonly diff: 'changed' | 'missing' | undefined;
}

/** What a slot's markers are worked out from; everything optional (an empty slot has no ref). */
export interface SlotMarkerInput {
  readonly ref?: ItemRef | null;
  readonly alternatives?: readonly unknown[];
  readonly crafts?: readonly CraftAnnotation[];
  readonly note?: string;
  readonly diff?: Pick<ItemDiff, 'status'>;
}

/** The markers of one slot from its main ref, alternatives, crafts, note and version diff. */
export function slotMarkers({ ref, alternatives, crafts, note, diff }: SlotMarkerInput): SlotMarkers {
  const status = diff?.status;
  return {
    alternatives: alternatives?.length ?? 0,
    crafts: crafts?.length ?? 0,
    hasNote: note !== undefined && note.trim() !== '',
    socketed: ref === undefined || ref === null ? 0 : socketFillerCount(ref),
    diff: status === 'changed' || status === 'missing' ? status : undefined,
  };
}

/** Whether any marker would show. */
export function hasSlotMarkers(markers: SlotMarkers): boolean {
  return markers.alternatives > 0 || markers.crafts > 0 || markers.hasNote || markers.socketed > 0 || markers.diff !== undefined;
}

/** A section and one of its slots: the main and mercenary sections hold equipment slots, the swap its two hands. */
export type GearSlotRef =
  { readonly section: 'player' | 'merc'; readonly slot: EquipmentSlot } | { readonly section: 'swap'; readonly slot: WeaponSwapSlot };

const EQUIPMENT_SLOT_SET: ReadonlySet<string> = new Set<string>(DOLL_EQUIPMENT_SLOTS);
const SWAP_SLOT_SET: ReadonlySet<string> = new Set<string>(WEAPON_SWAP_SLOTS);

/** The doll selection key of a slot: `player:helmet`, `swap:weapon2`, `merc:armor`. */
export function gearSlotKey(section: GearSection, slot: BuildGearSlot): string {
  return `${section}:${slot}`;
}

/** The section and slot of a selection key, or null when it is not one (or names a slot the section has not). */
export function parseGearSlotKey(key: string): GearSlotRef | null {
  const separator = key.indexOf(':');
  if (separator < 0) return null;
  const section = key.slice(0, separator);
  const slot = key.slice(separator + 1);
  if ((section === 'player' || section === 'merc') && EQUIPMENT_SLOT_SET.has(slot)) {
    return { section, slot: slot as EquipmentSlot };
  }
  if (section === 'swap' && SWAP_SLOT_SET.has(slot)) return { section, slot: slot as WeaponSwapSlot };
  return null;
}

/** The Player doll's weapon set (the build page's and the editor's switch): Set I = the main hands, Set II = the weapon swap. */
export type WeaponSet = 'I' | 'II';

/** A hand slot of Set I; Set II's are its weapon swap slots (`SWAP_SLOT_OF`). */
export type Hand = 'weapon' | 'shield';

/** Set I's hand in the same hand as a weapon swap slot. */
export const MAIN_HAND_OF: Readonly<Record<WeaponSwapSlot, Hand>> = { weapon2: 'weapon', shield2: 'shield' };

export function isHand(slot: BuildGearSlot): slot is Hand {
  return slot === 'weapon' || slot === 'shield';
}

/** The hand a slot is in (the weapon swap's two read as the same hand of Set I), or null for any other slot. */
export function handOf(slot: BuildGearSlot): Hand | null {
  if (slot === 'weapon2' || slot === 'shield2') return MAIN_HAND_OF[slot];
  return isHand(slot) ? slot : null;
}

/** A hand's player slot on a weapon set: Set I's main hand, Set II's weapon swap slot. */
export function handRef(hand: Hand, set: WeaponSet): GearSlotRef {
  return set === 'II' ? { section: 'swap', slot: SWAP_SLOT_OF[hand] } : { section: 'player', slot: hand };
}
