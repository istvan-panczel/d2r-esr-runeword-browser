/**
 * The saved stats a planned item's enhancements (`crafts`: the builds' craft annotations) add to it, the way the cube
 * writes them into the item, so the stash text engine can add them up with the affixes' (plannerItemText.ts):
 *
 * - **Corruption / anointment**: the outcome's mods (enhance.json `stats`) at the annotation's `rolls` (buildData.ts
 *   `CraftAnnotation`): a ranged mod at its roll (absent: the data's max, as affixes), a mod with a `chance` only when
 *   its roll entry is not 0. A corruption outcome with quality `variants` uses the variant of the item's quality
 *   (magic `mag`, rare `rar`; ESR 3.3.04: the variants are Superior / Normal / Low Quality only, so a planned item
 *   always gets the main outcome, the one renderCraft shows).
 * - **Forging**: the option's `statsBySlot` for the item's slot family (fixed values).
 * - **D-stoning / gem melding**: `stackingCraftStats` with the item's type ancestors and tier, in the item's craft
 *   order, each craft starting from the cap / counter state the earlier ones left (shared caps, the one meld counter).
 *
 * Per craft it also says what was not added and why (`notAdded`): text-only mods (extra sockets), a chance bonus that
 * did not roll, uses past the point where no cube row applies, an annotation the data or the item does not take.
 */
import type { CraftAnnotation } from '@/features/builds/buildData';
import {
  anointmentFits,
  anointmentOutcomeOf,
  corruptionOutcomeOf,
  ENHANCE_SLOT_BY_FAMILY,
  FORGING_KIND_LABELS,
  forgingOf,
  renderCraft,
  stackingOf,
  type CraftLookups,
} from '@/features/builds/utils/crafts';
import type { BaseItem, CraftingSlot, EnhanceBonus, EnhanceMod, EnhanceQuality } from '@/features/game-data/engine/schema';
import { stackingCraftStats, type StackingCaps } from '@/features/game-data/engine/stackingCraft';
import type { StashStat } from '@/features/stash/parser/types';
import type { PlannedQuality } from '../model/plannedItem';
import { modStats } from './plannerStats';

/** The item the enhancements are applied to */
export interface EnhancementItem {
  /** The base's slot family (builds `slotGroup(baseSlot(base))`) */
  readonly family: CraftingSlot;
  readonly base: BaseItem | undefined;
  readonly quality: PlannedQuality;
}

/** One enhancement of the item and what it adds */
export interface EnhancementSource {
  /** Index in the item's `crafts` */
  readonly index: number;
  readonly craft: CraftAnnotation;
  /** A short name for the sources line: "Corruption", "Anointment of Fury", "Rune Forging: Ri Rune", "Forging Hammer ×6" */
  readonly name: string;
  /** The saved stats it adds (`item_levelreq` included) */
  readonly stats: readonly StashStat[];
  /** The text of bonuses that are no saved stat (left out of the numbers) */
  readonly text: readonly string[];
  /** What it does not add and why, in plain sentences */
  readonly notAdded: readonly string[];
  /** Corruption / anointment: the outcome's mods the rolls align with (the item quality's variant); else [] */
  readonly mods: readonly EnhanceMod[];
}

/** enhance.json quality qualifier of a planned item's quality */
const QUALITY_CODE: Readonly<Record<PlannedQuality, EnhanceQuality>> = { magic: 'mag', rare: 'rar' };

/** The bonus of a corruption outcome for an item quality: its variant for that quality, else the outcome itself */
export function corruptionBonusFor(
  outcome: EnhanceBonus & { variants?: (EnhanceBonus & { qualities: EnhanceQuality[] })[] },
  quality: PlannedQuality
): EnhanceBonus {
  return outcome.variants?.find((variant) => variant.qualities.includes(QUALITY_CODE[quality])) ?? outcome;
}

/** Whether a corruption / anointment mod counts at its roll entry: a chance mod only when the entry is set and not 0 */
export function chanceRolled(mod: Pick<EnhanceMod, 'chance'>, entry: number | undefined): boolean {
  return mod.chance === undefined || (entry !== undefined && entry !== 0);
}

/** The roll entries an outcome starts with: a chance mod not rolled (0), every other mod at the data's max */
export function defaultOutcomeRolls(mods: readonly Pick<EnhanceMod, 'chance' | 'max'>[]): number[] {
  return mods.map((mod) => (mod.chance === undefined ? mod.max : 0));
}

/** "+(2 to 3) to All Skills (25% chance)": the outcome line of the n-th chance mod with this chance, else a generic text */
function chanceLine(bonus: EnhanceBonus, mod: EnhanceMod): string {
  const suffix = `(${String(mod.chance)}% chance)`;
  const position = bonus.mods.filter((other) => other.chance === mod.chance).indexOf(mod);
  return bonus.lines.filter((line) => line.endsWith(suffix)).at(position) ?? `A bonus with a ${String(mod.chance)}% chance`;
}

const NOTHING = { stats: [], text: [], mods: [] } as const;

/** The stats of a corruption / anointment bonus at the annotation's rolls */
function outcomeStats(bonus: EnhanceBonus, rolls: readonly number[] | undefined) {
  const stats: StashStat[] = [];
  const text: string[] = [];
  const notAdded: string[] = [];
  bonus.mods.forEach((mod, i) => {
    const entry = rolls?.[i];
    if (!chanceRolled(mod, entry)) {
      notAdded.push(`${chanceLine(bonus, mod)}: not rolled, so not added.`);
      return;
    }
    if (mod.stats === undefined) {
      if (mod.text !== undefined) {
        text.push(mod.text);
        notAdded.push(`${mod.text}: not added to the numbers.`);
      }
      return;
    }
    stats.push(...modStats(mod, entry));
  });
  return { stats, text, notAdded, mods: bonus.mods };
}

const anointmentName = (label: string | undefined) =>
  label === undefined ? 'Anointment' : label.startsWith('of ') ? `Anointment ${label}` : `Anointment (${label})`;

/**
 * What each of the item's enhancements adds, in the item's craft order (see the header). Never throws: an annotation
 * the data does not know adds nothing and says so.
 */
export function enhancementSources(crafts: readonly CraftAnnotation[], item: EnhancementItem, lookups: CraftLookups): EnhancementSource[] {
  let caps: StackingCaps = {};
  const stackingItem = item.base === undefined ? undefined : { ancestors: item.base.ancestors, tier: item.base.tier };
  return crafts.map((craft, index): EnhancementSource => {
    const unknown = (reason: string): EnhancementSource => ({
      index,
      craft,
      name: renderCraft(craft, item.family, lookups, { base: item.base }).title,
      ...NOTHING,
      notAdded: [reason],
    });
    switch (craft.kind) {
      case 'corruption': {
        const outcome = corruptionOutcomeOf(craft, lookups);
        if (outcome === undefined) return unknown('Not in the current game data, so nothing is added.');
        if (craft.slot !== ENHANCE_SLOT_BY_FAMILY[item.family]) return unknown('Made for another kind of item, so nothing is added.');
        return { index, craft, name: 'Corruption', ...outcomeStats(corruptionBonusFor(outcome, item.quality), craft.rolls) };
      }
      case 'anointment': {
        const outcome = anointmentOutcomeOf(craft, lookups);
        if (!anointmentFits(craft, item.base, item.family, lookups))
          return unknown('Outdated for this item (pick it again), so nothing is added.');
        if (outcome === undefined) return unknown('Not in the current game data, so nothing is added.');
        return { index, craft, name: anointmentName(outcome.label), ...outcomeStats(outcome, 'rolls' in craft ? craft.rolls : undefined) };
      }
      case 'forge': {
        const option = forgingOf(craft, lookups);
        const stats = option?.statsBySlot?.[item.family];
        if (option === undefined || option.bySlot[item.family] === undefined)
          return unknown('Not in the current game data for this item, so nothing is added.');
        const text = option.textBySlot?.[item.family] ?? [];
        return {
          index,
          craft,
          name: `${FORGING_KIND_LABELS[option.kind]}: ${option.label}`,
          stats: (stats ?? []).map(([id, param, , max]) => ({ id, param, value: max })),
          text,
          notAdded: text.map((line) => `${line}: not added to the numbers.`),
          mods: [],
        };
      }
      case 'dstone':
      case 'meld': {
        const option = stackingOf(craft, lookups);
        const step = option?.bySlot[item.family];
        if (option === undefined || step === undefined) return unknown('Not in the current game data for this item, so nothing is added.');
        const total = stackingCraftStats(step, lookups.stackingRows, craft.uses, {
          ...(stackingItem === undefined ? {} : { item: stackingItem }),
          caps,
        });
        caps = total.caps;
        const switchLabel = option.switchItem === undefined ? '' : ` + ${option.switchItem.label}`;
        const notAdded = [
          ...(total.applied < craft.uses
            ? [
                total.applied === 0
                  ? `None of the ${String(craft.uses)} uses adds anything: no cube recipe applies to this item any more.`
                  : `Only ${String(total.applied)} of the ${String(craft.uses)} uses add anything: after that no cube recipe applies to this item.`,
              ]
            : []),
          ...total.text.map((line) => `${line}: not added to the numbers.`),
        ];
        return {
          index,
          craft,
          name: `${option.material.label}${switchLabel} ×${String(craft.uses)}`,
          stats: total.stats.map(([id, param, value]) => ({ id, param, value })),
          text: total.text,
          notAdded,
          mods: [],
        };
      }
    }
  });
}

/**
 * The mods a corruption / anointment's rolls align with (the crafter's roll inputs): the outcome's, a corruption's
 * variant for the item's quality; [] for the other kinds or an outcome the data does not have.
 */
export function outcomeMods(craft: CraftAnnotation, quality: PlannedQuality, lookups: CraftLookups): readonly EnhanceMod[] {
  if (craft.kind === 'corruption') {
    const outcome = corruptionOutcomeOf(craft, lookups);
    return outcome === undefined ? [] : corruptionBonusFor(outcome, quality).mods;
  }
  if (craft.kind === 'anointment') return anointmentOutcomeOf(craft, lookups)?.mods ?? [];
  return [];
}
