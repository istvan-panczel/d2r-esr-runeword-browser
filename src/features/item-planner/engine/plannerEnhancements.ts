/**
 * The planner's enhancements by kind, on top of the builds' craft logic (builds/utils/crafts.ts): one block per kind in
 * a fixed order (Corruption, Anointment, Forging, D-stoning, Gem melding), each with the item's entries of that kind and
 * that kind's picker options (`craftPickerGroups`, filtered per kind). The build editor's own chip row
 * (`CraftsEditor`) and display (`CraftsDisplay`) do not use this.
 */
import type { CraftAnnotation, CraftAnnotationKind } from '@/features/builds/buildData';
import { craftPickerGroups, type CraftLookups, type CraftPickerGroup } from '@/features/builds/utils/crafts';
import type { PickerSlot } from '@/features/builds/utils/slotFit';
import type { BaseItem } from '@/features/game-data/engine/schema';

/** The blocks' order */
export const ENHANCEMENT_KINDS: readonly CraftAnnotationKind[] = ['corruption', 'anointment', 'forge', 'dstone', 'meld'];

export const ENHANCEMENT_LABELS: Readonly<Record<CraftAnnotationKind, string>> = {
  corruption: 'Corruption',
  anointment: 'Anointment',
  forge: 'Forging',
  dstone: 'D-stoning (Dragon Stones)',
  meld: 'Gem melding',
};

/** D-stoning and gem melds stack (several entries, − / + uses); the other kinds hold one choice that a pick replaces */
export function isStackingKind(kind: CraftAnnotationKind): boolean {
  return kind === 'dstone' || kind === 'meld';
}

/** renderCraft's title prefixes that repeat the kind (its block heading says it already) */
const KIND_TITLE_PREFIXES: readonly string[] = ['Corruption', 'Anointment', 'D-stoning', 'Gem melding'];

/**
 * An entry's title under its kind's heading: renderCraft's title without the kind ("D-stoning · Spider's Silk ×2" →
 * "Spider's Silk ×2"); null when nothing is left ("Corruption": its lines say it). Forging keeps its title ("Skill
 * Forging · Amazon": the forging kind is part of the choice).
 */
export function entryTitle(title: string): string | null {
  for (const prefix of KIND_TITLE_PREFIXES) {
    if (title === prefix) return null;
    if (title.startsWith(`${prefix} · `)) return title.slice(prefix.length + 3);
  }
  return title;
}

export interface EnhancementEntry {
  readonly craft: CraftAnnotation;
  /** Index in the item's `crafts` (for removeCraft / setCraftUses) */
  readonly index: number;
}

export interface EnhancementGroup {
  readonly kind: CraftAnnotationKind;
  readonly label: string;
  readonly entries: readonly EnhancementEntry[];
}

/** The item's enhancements grouped by kind in the fixed order; kinds without an entry are left out. */
export function groupEnhancements(crafts: readonly CraftAnnotation[]): EnhancementGroup[] {
  return ENHANCEMENT_KINDS.flatMap((kind) => {
    const entries = crafts.flatMap((craft, index) => (craft.kind === kind ? [{ craft, index }] : []));
    return entries.length === 0 ? [] : [{ kind, label: ENHANCEMENT_LABELS[kind], entries }];
  });
}

export interface EnhancementBlock extends EnhancementGroup {
  /** The picker of this kind: `craftPickerGroups` limited to it (an anointment's item-type step included) */
  readonly picker: readonly CraftPickerGroup[];
}

/** The kind a picker group offers: its options' annotation kind (an anointment item-type step has none but a pool) */
function groupKind(group: CraftPickerGroup): CraftAnnotationKind | undefined {
  const first = group.options.at(0);
  if (first === undefined) return undefined;
  return first.craft?.kind ?? (first.pool !== undefined ? 'anointment' : undefined);
}

/**
 * The editor's blocks for an item: per kind in the fixed order, its entries and its picker. The pickers list every
 * option of the kind (a pick of a one-choice kind replaces the current one: builds' `addCraft`). A kind that offers
 * nothing for the base and has no entry is left out.
 */
export function enhancementBlocks(
  slot: PickerSlot,
  lookups: CraftLookups,
  crafts: readonly CraftAnnotation[],
  base: BaseItem | undefined,
  chosenPool?: string
): EnhancementBlock[] {
  const groups = craftPickerGroups(slot, lookups, [], base, chosenPool);
  const entriesByKind = new Map(groupEnhancements(crafts).map((group) => [group.kind, group.entries]));
  return ENHANCEMENT_KINDS.flatMap((kind) => {
    const picker = groups.filter((group) => groupKind(group) === kind);
    const entries = entriesByKind.get(kind) ?? [];
    if (picker.length === 0 && entries.length === 0) return [];
    return [{ kind, label: ENHANCEMENT_LABELS[kind], entries, picker }];
  });
}
