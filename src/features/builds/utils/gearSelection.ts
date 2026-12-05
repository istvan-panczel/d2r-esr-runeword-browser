/**
 * The selection of the build page's Compact gear view: which doll keys a weapon set shows, the slot selected first,
 * and where the selection goes when the `Set I | Set II` switch swaps the hands. Keys are `gearSlotKey` keys
 * (`player:helmet`, `swap:weapon2`, `merc:armor`). No React.
 */
import type { EquipmentSlot } from '../buildData';
import {
  DOLL_EQUIPMENT_SLOTS,
  GEAR_SLOT_LABELS,
  gearSlotKey,
  handOf,
  handRef,
  isHand,
  parseGearSlotKey,
  type BuildGearSlot,
  type GearSlotRef,
  type Hand,
  type WeaponSet,
} from './gearTiles';

/** The doll's view state: the weapon set shown (null: not switched yet) and the picked slot (null: the default). */
export interface CompactGearState {
  readonly set: WeaponSet | null;
  readonly picked: string | null;
}

export const INITIAL_COMPACT_GEAR_STATE: CompactGearState = { set: null, picked: null };

/** The key of a hand on a weapon set. */
function handKey(hand: Hand, set: WeaponSet): string {
  const ref = handRef(hand, set);
  return gearSlotKey(ref.section, ref.slot);
}

/** The player doll's keys in doll reading order; Set II swaps the two hands for the weapon swap's. */
export function playerDollKeys(set: WeaponSet): string[] {
  return DOLL_EQUIPMENT_SLOTS.map((slot) => (isHand(slot) ? handKey(slot, set) : gearSlotKey('player', slot)));
}

/** The mercenary doll's keys in doll reading order. */
export function mercDollKeys(): string[] {
  return DOLL_EQUIPMENT_SLOTS.map((slot) => gearSlotKey('merc', slot));
}

/** The player (or mercenary) section's slots the doll draws: all ten, or on Set II all but the hands (the swap's two show there). */
export function dollMainSlots(set: WeaponSet): readonly EquipmentSlot[] {
  return set === 'II' ? DOLL_EQUIPMENT_SLOTS.filter((slot) => !isHand(slot)) : DOLL_EQUIPMENT_SLOTS;
}

/** The hand a key names (`weapon` / `shield`, the swap's two included), or null for any other slot. */
function handOfKey(key: string): Hand | null {
  const ref: GearSlotRef | null = parseGearSlotKey(key);
  return ref === null ? null : handOf(ref.slot);
}

/**
 * The slot selected first on a doll: its weapon when that can be selected, else the first selectable slot in doll
 * order, else null (nothing to show).
 */
export function defaultDollSelection(keys: readonly string[], selectable: ReadonlySet<string>): string | null {
  const weapon = keys.find((key) => handOfKey(key) === 'weapon' && selectable.has(key));
  return weapon ?? keys.find((key) => selectable.has(key)) ?? null;
}

/** The weapon set shown first: Set I, unless only Set II's doll has anything to select. */
export function initialWeaponSet(selectable: ReadonlySet<string>): WeaponSet {
  const hasAny = (set: WeaponSet) => playerDollKeys(set).some((key) => selectable.has(key));
  return !hasAny('I') && hasAny('II') ? 'II' : 'I';
}

/** The weapon set the player doll shows: Set I without a weapon swap, else the one switched to or the initial one. */
export function shownWeaponSet(hasSwap: boolean, chosen: WeaponSet | null, selectable: ReadonlySet<string>): WeaponSet {
  if (!hasSwap) return 'I';
  return chosen ?? initialWeaponSet(selectable);
}

/** The selected slot's panel label: a hand names its weapon set ("Weapon (Set II)") when the build has a weapon swap. */
export function compactSlotLabel(slot: BuildGearSlot, set: WeaponSet, hasSwap: boolean): string {
  const label = GEAR_SLOT_LABELS[slot];
  return hasSwap && handOf(slot) !== null ? `${label} (Set ${set})` : label;
}

/**
 * The selection after the doll switched to `next`: a selected hand moves to the same hand of the new set when that can
 * be selected, else to the new doll's first selection; any other slot stays selected.
 */
export function selectionAfterSetSwitch(selected: string | null, next: WeaponSet, selectable: ReadonlySet<string>): string | null {
  const hand = selected === null ? null : handOfKey(selected);
  if (hand === null) return selected;
  const same = handKey(hand, next);
  return selectable.has(same) ? same : defaultDollSelection(playerDollKeys(next), selectable);
}

/** The selection a doll shows: the picked key while the doll holds it and it can be selected, else the doll's default. */
export function shownDollSelection(picked: string | null, keys: readonly string[], selectable: ReadonlySet<string>): string | null {
  return picked !== null && keys.includes(picked) && selectable.has(picked) ? picked : defaultDollSelection(keys, selectable);
}

/**
 * The selectable keys of a gear section: slots showing an item, and slots with alternatives (an empty main slot can
 * still list alternatives to pick from).
 */
export function selectableKeys<K extends string>(
  section: 'player' | 'swap' | 'merc',
  items: Partial<Record<K, unknown>>,
  alternatives: Partial<Record<K, readonly unknown[]>> | undefined
): Set<string> {
  const keys = new Set<string>();
  const slots = new Set<string>([...Object.keys(items), ...Object.keys(alternatives ?? {})]);
  for (const slot of slots as Set<K>) {
    const filled = items[slot] !== undefined && items[slot] !== null;
    const listed: readonly unknown[] | undefined = alternatives?.[slot];
    if (filled || (listed?.length ?? 0) > 0) keys.add(`${section}:${slot}`);
  }
  return keys;
}
