/**
 * Picker options of the crafter: the bases the planner covers (optionally only those of one gear slot) and the socket
 * fillers itemtext.json has stats for, named through materials.json.
 */
import type { ComboOption } from '@/features/game-data/components/ComboPicker';
import type { BaseItem, ItemTextBundle, ItemTypeInfo, MaterialItem } from '@/features/game-data/engine/schema';
import { baseOptions } from '@/features/game-data/utils/baseOptions';
import { baseSlot, slotGroup, type PickerSlot } from '@/features/builds/utils/slotFit';
import { isPlannerBase } from './plannerLegality';

/** The types.json fields the options read */
export type PlannerOptionType = Pick<ItemTypeInfo, 'code' | 'name' | 'ancestors' | 'cls' | 'thresholds' | 'magic' | 'rare' | 'normal'>;

/** The bases the planner covers (isPlannerBase); with `slot`, only those whose gear slot (baseSlot) is in its slot group. */
export function plannerBases(bases: readonly BaseItem[], types: readonly PlannerOptionType[], slot?: PickerSlot): BaseItem[] {
  const typeByCode = new Map(types.map((type) => [type.code, type]));
  const group = slot === undefined ? undefined : slotGroup(slot);
  return bases.filter((base) => {
    if (!isPlannerBase(base, types)) return false;
    if (group === undefined) return true;
    const own = baseSlot(base, typeByCode);
    return own !== undefined && slotGroup(own) === group;
  });
}

/** The base picker's options (see plannerBases), by name. */
export function plannerBaseOptions(bases: readonly BaseItem[], types: readonly PlannerOptionType[], slot?: PickerSlot): ComboOption[] {
  return baseOptions(plannerBases(bases, types, slot), new Map(types.map((type) => [type.code, type.name])));
}

const BLOCK_LABELS: Readonly<Record<string, string>> = { rune: 'Rune', gem: 'Gem' };

/**
 * One option per socket filler itemtext.json knows (`socketables`, in its order: gems, then runes …), named through
 * materials.json (the code when it has no row).
 */
export function fillerOptions(
  itemText: Pick<ItemTextBundle, 'socketables'>,
  materials: readonly Pick<MaterialItem, 'code' | 'name' | 'block'>[]
): ComboOption[] {
  const byCode = new Map(materials.map((material) => [material.code, material]));
  return Object.keys(itemText.socketables).map((code) => {
    const material = byCode.get(code);
    const name = material?.name ?? code;
    const kind = material === undefined ? 'Socket filler' : (BLOCK_LABELS[material.block] ?? 'Socket filler');
    return { id: code, label: name, detail: `${kind} · ${code}`, search: `${name} ${kind} ${code}`.toLowerCase() };
  });
}

/** The display name of a socket filler code */
export function fillerName(code: string, options: readonly ComboOption[]): string {
  return options.find((option) => option.id === code)?.label ?? code;
}
