/**
 * The editor's Compact gear view selection: which slot the one panel edits, which doll is shown (Player / Mercenary) and
 * which weapon set the Player doll's two hand tiles show (Set I / Set II). Pure transitions, no React.
 */
import type { EquipmentSlot, WeaponSwapSlot } from '../buildData';
import type { GearSection } from '../components/buildFormModel';
import {
  DOLL_EQUIPMENT_SLOTS,
  GEAR_SLOT_LABELS,
  SWAP_SLOT_OF,
  WEAPON_SWAP_SLOTS,
  gearSlotKey,
  parseGearSlotKey,
  type GearSlotRef,
} from './gearTiles';

/** The doll shown: the player's (with the weapon swap) or the mercenary's. */
export type GearSide = 'player' | 'merc';

/** The Player doll's weapon set: Set I = the main hands, Set II = the weapon swap. */
export type WeaponSet = 'I' | 'II';

export interface GearSelection {
  /** The selected slot's key (`gearSlotKey`), always a valid one */
  readonly key: string;
  /** The weapon set the Player doll shows; kept while the mercenary doll is shown */
  readonly weaponSet: WeaponSet;
}

export const DEFAULT_GEAR_SELECTION: GearSelection = { key: gearSlotKey('player', 'weapon'), weaponSet: 'I' };

const DEFAULT_REF: GearSlotRef = { section: 'player', slot: 'weapon' };

/** The section and slot of the selection (the default weapon for a key that is not one). */
export function selectedSlotOf(selection: GearSelection): GearSlotRef {
  return parseGearSlotKey(selection.key) ?? DEFAULT_REF;
}

/** The doll the selection is on. */
export function gearSideOf(selection: GearSelection): GearSide {
  return selectedSlotOf(selection).section === 'merc' ? 'merc' : 'player';
}

const MAIN_HAND_OF: Readonly<Record<WeaponSwapSlot, 'weapon' | 'shield'>> = { weapon2: 'weapon', shield2: 'shield' };

function isHand(slot: EquipmentSlot): slot is 'weapon' | 'shield' {
  return slot === 'weapon' || slot === 'shield';
}

/** The equipment slot a selection names, with a Set II hand read as the same hand of Set I. */
function equipmentSlotOf(ref: GearSlotRef): EquipmentSlot {
  return ref.section === 'swap' ? MAIN_HAND_OF[ref.slot] : ref.slot;
}

/** The player's slot for an equipment slot on the given set: Set II's hands are the swap's. */
function playerRef(slot: EquipmentSlot, weaponSet: WeaponSet): GearSlotRef {
  return weaponSet === 'II' && isHand(slot) ? { section: 'swap', slot: SWAP_SLOT_OF[slot] } : { section: 'player', slot };
}

/** Select a tile: a Set II hand shows Set II, a Set I hand Set I; any other slot keeps the shown set. */
export function selectGearSlot(selection: GearSelection, key: string): GearSelection {
  const ref = parseGearSlotKey(key);
  if (ref === null) return selection;
  if (ref.section === 'swap') return { key, weaponSet: 'II' };
  if (ref.section === 'player' && isHand(ref.slot)) return { key, weaponSet: 'I' };
  return { key, weaponSet: selection.weaponSet };
}

/**
 * Show the other doll, keeping the slot: a Set II hand becomes the mercenary's same hand, and back to the Player doll a
 * hand lands on the shown weapon set.
 */
export function selectGearSide(selection: GearSelection, side: GearSide): GearSelection {
  if (gearSideOf(selection) === side) return selection;
  const slot = equipmentSlotOf(selectedSlotOf(selection));
  const ref: GearSlotRef = side === 'merc' ? { section: 'merc', slot } : playerRef(slot, selection.weaponSet);
  return { key: gearSlotKey(ref.section, ref.slot), weaponSet: selection.weaponSet };
}

/** Show the other weapon set: a selected player hand moves to the same hand of that set; any other selection stays. */
export function selectWeaponSet(selection: GearSelection, weaponSet: WeaponSet): GearSelection {
  if (selection.weaponSet === weaponSet) return selection;
  const ref = selectedSlotOf(selection);
  if (ref.section === 'merc') return { key: selection.key, weaponSet };
  const slot = equipmentSlotOf(ref);
  if (!isHand(slot)) return { key: selection.key, weaponSet };
  const next = playerRef(slot, weaponSet);
  return { key: gearSlotKey(next.section, next.slot), weaponSet };
}

/** One section's part of the shown doll. */
export interface DollPart {
  readonly section: GearSection;
  readonly slots: readonly (EquipmentSlot | WeaponSwapSlot)[];
}

const WORN_SLOTS: readonly EquipmentSlot[] = DOLL_EQUIPMENT_SLOTS.filter((slot) => !isHand(slot));

/** The tiles of the shown doll by section: the mercenary's ten, the player's ten, or the player's eight plus the swap's two hands. */
export function dollPartsOf(selection: GearSelection): readonly DollPart[] {
  if (gearSideOf(selection) === 'merc') return [{ section: 'merc', slots: DOLL_EQUIPMENT_SLOTS }];
  if (selection.weaponSet === 'I') return [{ section: 'player', slots: DOLL_EQUIPMENT_SLOTS }];
  return [
    { section: 'player', slots: WORN_SLOTS },
    { section: 'swap', slots: WEAPON_SWAP_SLOTS },
  ];
}

/** The panel heading of the selected slot: "Helmet", "Weapon · Set II", "Mercenary · Shield". */
export function gearSelectionTitle(selection: GearSelection): string {
  const ref = selectedSlotOf(selection);
  const label = GEAR_SLOT_LABELS[ref.slot];
  if (ref.section === 'merc') return `Mercenary · ${label}`;
  if (ref.section === 'swap') return `${label} · Set II`;
  return isHand(ref.slot) ? `${label} · Set I` : label;
}
