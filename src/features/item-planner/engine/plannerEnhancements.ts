/**
 * The planner's enhancements by kind, on top of the builds' craft logic (builds/utils/crafts.ts): one block per kind in
 * a fixed order (Corruption, Anointment, Forging, D-stoning, Gem melding), each with the item's entries of that kind and
 * that kind's picker options (`craftPickerGroups`, filtered per kind). The build editor's own chip row
 * (`CraftsEditor`) and display (`CraftsDisplay`) do not use this.
 */
import type { CraftAnnotation, CraftAnnotationKind } from '@/features/builds/buildData';
import {
  craftPickerGroups,
  isFittingAnointment,
  isSecondAnointment,
  removeCraft,
  secondAnointmentGroups,
  type CraftLookups,
  type CraftPickerGroup,
  type EnhancementTarget,
} from '@/features/builds/utils/crafts';
import type { EnhanceMod } from '@/features/game-data/engine/schema';
import { defaultOutcomeRolls } from './plannerEnhancementStats';
import { clampRoll } from './plannerStats';

/** The blocks' order (Sanctification last: a jewel's only kind, a ring's or amulet's with the Jeweler perk) */
export const ENHANCEMENT_KINDS: readonly CraftAnnotationKind[] = ['corruption', 'anointment', 'forge', 'dstone', 'meld', 'sanctification'];

export const ENHANCEMENT_LABELS: Readonly<Record<CraftAnnotationKind, string>> = {
  corruption: 'Corruption',
  anointment: 'Anointment',
  forge: 'Forging',
  dstone: 'D-stoning (Dragon Stones)',
  meld: 'Gem melding',
  sanctification: 'Sanctification',
};

/** D-stoning and gem melds stack (several entries, − / + uses); the other kinds hold one choice that a pick replaces */
export function isStackingKind(kind: CraftAnnotationKind): boolean {
  return kind === 'dstone' || kind === 'meld';
}

/** renderCraft's title prefixes that repeat the kind (its block heading says it already) */
const KIND_TITLE_PREFIXES: readonly string[] = ['Corruption', 'Anointment', 'D-stoning', 'Gem melding', 'Sanctification'];

/**
 * An entry's title under its kind's heading: renderCraft's title without the kind ("D-stoning · Spider's Silk ×2" →
 * "Spider's Silk ×2"); null when nothing is left ("Corruption": its lines say it). Forging keeps its title ("Skill
 * Forging · Amazon": the forging kind is part of the choice).
 */
export function entryTitle(title: string): string | null {
  for (const prefix of KIND_TITLE_PREFIXES) {
    if (title === prefix) return null;
    if (title.startsWith(`${prefix} · `)) {
      const rest = title.slice(prefix.length + 3);
      // a transformed item's corruption has only its type left ("Corruption · as Belt"): "Corruption as Belt"
      return rest.startsWith('as ') ? `${prefix} ${rest}` : rest;
    }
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
  /**
   * Anointment: the second anointment's picker (builds `secondAnointmentGroups`, the Blacksmith perk Sanctimonious) when
   * the item has one anointment that fits and its pool has a second one; [] otherwise and for the other kinds
   */
  readonly second: readonly CraftPickerGroup[];
}

/** The kind a picker group offers: its options' annotation kind (an anointment item-type step has none but a pool) */
function groupKind(group: CraftPickerGroup): CraftAnnotationKind | undefined {
  const first = group.options.at(0);
  if (first === undefined) return undefined;
  return first.craft?.kind ?? (first.pool !== undefined ? 'anointment' : undefined);
}

/**
 * The editor's blocks for an item (its enhancement target): per kind in the fixed order, its entries and its picker.
 * The pickers list every option of the kind (a pick of a one-choice kind replaces the current one: builds'
 * `addCraft`). A kind that offers nothing for the target and has no entry is left out (a quiver: Corruption only).
 */
export function enhancementBlocks(
  target: EnhancementTarget,
  lookups: CraftLookups,
  crafts: readonly CraftAnnotation[],
  chosenPool?: string
): EnhancementBlock[] {
  const groups = craftPickerGroups(target, lookups, [], chosenPool);
  const entriesByKind = new Map(groupEnhancements(crafts).map((group) => [group.kind, group.entries]));
  return ENHANCEMENT_KINDS.flatMap((kind) => {
    const picker = groups.filter((group) => groupKind(group) === kind);
    const entries = entriesByKind.get(kind) ?? [];
    if (picker.length === 0 && entries.length === 0) return [];
    const second = kind === 'anointment' ? secondAnointmentGroups(target, lookups, crafts) : [];
    return [{ kind, label: ENHANCEMENT_LABELS[kind], entries, picker, second }];
  });
}

/**
 * The picker that replaces the anointment at `index`: the first anointment's (the block's `picker`, every pool of the
 * item), the second's (secondAnointmentGroups with the other anointment, as when it was added); [] for a third one
 */
export function anointmentReplacePicker(
  block: EnhancementBlock,
  target: EnhancementTarget,
  lookups: CraftLookups,
  crafts: readonly CraftAnnotation[],
  index: number
): readonly CraftPickerGroup[] {
  // an anointment that does not fit the item (and so is no first or second one) is replaced from the first's picker;
  // only fitting ones count before it (isFittingAnointment, as isSecondAnointment counts them)
  const craft = crafts.at(index);
  if (craft?.kind === 'anointment' && !isFittingAnointment(craft, target)) return block.picker;
  const before = crafts.slice(0, index).filter((entry) => isFittingAnointment(entry, target)).length;
  if (before === 0) return block.picker;
  return isSecondAnointment(crafts, index, target) ? secondAnointmentGroups(target, lookups, removeCraft(crafts, index)) : [];
}

type OutcomeMod = Pick<EnhanceMod, 'min' | 'max' | 'stats' | 'chance'>;

/**
 * The crafts with the roll entries of the corruption / anointment / sanctification at `index` changed by `update` (all entries written,
 * aligned with `mods`: a missing one at its default, `defaultOutcomeRolls`). Other entries and kinds are unchanged; an
 * ESR 3.2 anointment has no rolls.
 */
function withOutcomeRolls(
  crafts: readonly CraftAnnotation[],
  index: number,
  mods: readonly OutcomeMod[],
  update: (rolls: number[]) => void
): readonly CraftAnnotation[] {
  return crafts.map((craft, position) => {
    if (position !== index || craft.kind === 'forge' || craft.kind === 'dstone' || craft.kind === 'meld' || 'pool' in craft) return craft;
    const defaults = defaultOutcomeRolls(mods);
    const rolls = mods.map((_, m) => craft.rolls?.at(m) ?? defaults.at(m) ?? 0);
    update(rolls);
    return { ...craft, rolls };
  });
}

/** Sets the roll of a ranged outcome mod (clamped to its range, like an affix roll) */
export function setOutcomeRoll(
  crafts: readonly CraftAnnotation[],
  index: number,
  mods: readonly OutcomeMod[],
  modIndex: number,
  value: number
): readonly CraftAnnotation[] {
  const mod = mods.at(modIndex);
  if (mod === undefined) return crafts;
  return withOutcomeRolls(crafts, index, mods, (rolls) => {
    rolls[modIndex] = clampRoll(mod, value);
  });
}

/** Marks a chance outcome mod as rolled (at its best roll) or not (0) */
export function setOutcomeChance(
  crafts: readonly CraftAnnotation[],
  index: number,
  mods: readonly OutcomeMod[],
  modIndex: number,
  rolled: boolean
): readonly CraftAnnotation[] {
  const mod = mods.at(modIndex);
  if (mod?.chance === undefined) return crafts;
  return withOutcomeRolls(crafts, index, mods, (rolls) => {
    rolls[modIndex] = rolled ? mod.max : 0;
  });
}
