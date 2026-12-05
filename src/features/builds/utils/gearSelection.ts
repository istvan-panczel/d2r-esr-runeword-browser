/**
 * The selection of the build page's Compact gear view: which doll keys a weapon set shows, the slot selected first,
 * and where the selection goes when the `Set I | Set II` switch swaps the hands. Keys are `gearSlotKey` keys
 * (`player:helmet`, `swap:weapon2`, `merc:armor`). No React.
 */
import { DOLL_EQUIPMENT_SLOTS, SWAP_SLOT_OF, gearSlotKey, parseGearSlotKey } from './gearTiles';

/** The weapon set the player doll shows: 0 = Set I (weapon / shield), 1 = Set II (the weapon swap). */
export type WeaponSet = 0 | 1;

/** The doll's view state: the weapon set shown (null: not switched yet) and the picked slot (null: the default). */
export interface CompactGearState {
  readonly set: WeaponSet | null;
  readonly picked: string | null;
}

export const INITIAL_COMPACT_GEAR_STATE: CompactGearState = { set: null, picked: null };

/** The player doll's keys in doll reading order; Set II swaps the two hands for the weapon swap's. */
export function playerDollKeys(set: WeaponSet): string[] {
  return DOLL_EQUIPMENT_SLOTS.map((slot) =>
    set === 1 && (slot === 'weapon' || slot === 'shield') ? gearSlotKey('swap', SWAP_SLOT_OF[slot]) : gearSlotKey('player', slot)
  );
}

/** The mercenary doll's keys in doll reading order. */
export function mercDollKeys(): string[] {
  return DOLL_EQUIPMENT_SLOTS.map((slot) => gearSlotKey('merc', slot));
}

/** The hand a key names (`weapon` / `shield`, the swap's two included), or null for any other slot. */
function handOf(key: string): 'weapon' | 'shield' | null {
  const ref = parseGearSlotKey(key);
  if (ref === null) return null;
  if (ref.slot === 'weapon' || ref.slot === 'weapon2') return 'weapon';
  if (ref.slot === 'shield' || ref.slot === 'shield2') return 'shield';
  return null;
}

/** The key of a hand on a weapon set. */
function handKey(hand: 'weapon' | 'shield', set: WeaponSet): string {
  return set === 0 ? gearSlotKey('player', hand) : gearSlotKey('swap', SWAP_SLOT_OF[hand]);
}

/**
 * The slot selected first on a doll: its weapon when that can be selected, else the first selectable slot in doll
 * order, else null (nothing to show).
 */
export function defaultDollSelection(keys: readonly string[], selectable: ReadonlySet<string>): string | null {
  const weapon = keys.find((key) => handOf(key) === 'weapon' && selectable.has(key));
  return weapon ?? keys.find((key) => selectable.has(key)) ?? null;
}

/** The weapon set shown first: Set I, unless only Set II's doll has anything to select. */
export function initialWeaponSet(selectable: ReadonlySet<string>): WeaponSet {
  const hasAny = (set: WeaponSet) => playerDollKeys(set).some((key) => selectable.has(key));
  return !hasAny(0) && hasAny(1) ? 1 : 0;
}

/**
 * The selection after the doll switched to `next`: a selected hand moves to the same hand of the new set when that can
 * be selected, else to the new doll's first selection; any other slot stays selected.
 */
export function selectionAfterSetSwitch(selected: string | null, next: WeaponSet, selectable: ReadonlySet<string>): string | null {
  const hand = selected === null ? null : handOf(selected);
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
