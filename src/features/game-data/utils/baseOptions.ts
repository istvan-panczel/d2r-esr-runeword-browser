import type { ComboOption } from '../components/ComboPicker';
import type { BaseItem } from '../engine/schema';

/** Base picker options, by name: "Sacred Armor" with "Body Armor · uar · qlvl 85", searchable by name, type and code. */
export function baseOptions(bases: readonly BaseItem[], typeNames: ReadonlyMap<string, string>): ComboOption[] {
  return [...bases]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((base) => {
      const typeName = typeNames.get(base.type) ?? base.type;
      return {
        id: base.code,
        label: base.name,
        detail: `${typeName} · ${base.code} · qlvl ${String(base.qlvl)}`,
        search: `${base.name} ${typeName} ${base.code}`.toLowerCase(),
      };
    });
}
