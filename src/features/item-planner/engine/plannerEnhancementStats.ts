/**
 * The saved stats a planned item's enhancements (`crafts`: the builds' craft annotations) add to it, the way the cube
 * writes them into the item, so the stash text engine can add them up with the affixes' (plannerItemText.ts):
 *
 * - **Corruption / anointment**: the outcome's mods (enhance.json `stats`) at the annotation's `rolls` (buildData.ts
 *   `CraftAnnotation`): a ranged mod at its roll (absent: the data's max, as affixes), a mod with a `chance` only when
 *   its roll entry is not 0. A corruption outcome with quality `variants` uses the variant of the item's quality
 *   (magic `mag`, rare `rar`; ESR 3.3.04: the variants are Superior / Normal / Low Quality only, so a planned item
 *   always gets the main outcome, the one renderCraft shows).
 * - **Forging**: the bonus on the item (builds `forgingBonus`: a wand / staff / orb / Mythical Arcane Staff subtype row
 *   of a known base, else `statsBySlot` of the item's family, or of the type it was made as on a transformed item, its
 *   `as`; its enhancement target; fixed values).
 * - **D-stoning / gem melding**: `stackingCraftStats` with the item's type ancestors and tier, in the item's craft
 *   order, each craft starting from the cap / counter state the earlier ones left (shared caps, the one meld counter:
 *   a transformed item's melds of the three types count together); a meld made as another type uses that type's rows.
 *   On a target whose added level requirement was removed with Maple Leaves (`mapled`) their `item_levelreq` is left
 *   out (and said in `notAdded`).
 * - **Sanctification** (a jewel's; a ring's or amulet's with the Jeweler perk Hallowed Accessories): the outcome's mods
 *   (enhance.json `sanctificationOutcomes` `stats`) at the annotation's `rolls`, like a corruption; a second one adds
 *   nothing (builds `sanctificationOrderReason`).
 * - A second anointment (the Blacksmith perk Sanctimonious) adds like the first; a third one, or a second one an item
 *   cannot have (builds `anointmentOrderReason`), adds nothing.
 *
 * Per craft it also says what was not added and why (`notAdded`): text-only mods (extra sockets), a chance bonus that
 * did not roll, uses past the point where no cube row applies, an annotation the data or the item does not take.
 */
import type { CraftAnnotation } from '@/features/builds/buildData';
import {
  anointmentFits,
  anointmentOutcomeOf,
  corruptionOutcomeOf,
  craftFamilyOf,
  craftMadeAs,
  craftUnfitReasonAt,
  FORGING_KIND_LABELS,
  forgingBonus,
  forgingOf,
  isSecondAnointment,
  LEVEL_REQ_STAT,
  MAPLED_TEXT,
  renderCrafts,
  sanctificationOutcomeOf,
  stackingItemOf,
  stackingOf,
  TRANSFORM_FAMILY_LABELS,
  unusedUsesText,
  type CraftLookups,
  type EnhancementTarget,
} from '@/features/builds/utils/crafts';
import type { EnhanceBonus, EnhanceMod, EnhanceQuality } from '@/features/game-data/engine/schema';
import { stackingCraftStats, type StackingCaps } from '@/features/game-data/engine/stackingCraft';
import type { StashStat } from '@/features/stash/parser/types';
import type { PlannedQuality } from '../model/plannedItem';
import { modStats } from './plannerStats';

/** The item the enhancements are applied to */
export interface EnhancementItem {
  /** What the base takes (builds `baseEnhancementTarget`): its corruption table, crafting family, anointment pools */
  readonly target: EnhancementTarget;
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

const anointmentName = (label: string | undefined, second: boolean) => {
  const name = second ? 'Second anointment' : 'Anointment';
  return label === undefined ? name : label.startsWith('of ') ? `${name} ${label}` : `${name} (${label})`;
};

/**
 * What each of the item's enhancements adds, in the item's craft order (see the header). Never throws: an annotation
 * the data does not know adds nothing and says so.
 */
export function enhancementSources(crafts: readonly CraftAnnotation[], item: EnhancementItem, lookups: CraftLookups): EnhancementSource[] {
  let caps: StackingCaps = {};
  const { target } = item;
  const rendered = renderCrafts(crafts, target, lookups);
  return crafts.map((craft, index): EnhancementSource => {
    const unknown = (reason: string): EnhancementSource => ({
      index,
      craft,
      name: rendered[index]?.title ?? craft.kind,
      ...NOTHING,
      notAdded: [reason],
    });
    // a corruption for another kind of item, a kind the item cannot take, a third anointment (renderCrafts says the same)
    const unfit = craftUnfitReasonAt(crafts, index, target, lookups);
    if (unfit !== undefined) return unknown(unfit);
    // " as Belt": made as another type of a transformed item (Includes and the notes name it, so melds of one gem made
    // as two types stay two sources)
    const madeAs = craftMadeAs(craft, target);
    const as = madeAs === undefined ? '' : ` as ${TRANSFORM_FAMILY_LABELS[madeAs]}`;
    switch (craft.kind) {
      case 'corruption': {
        const outcome = corruptionOutcomeOf(craft, lookups);
        if (outcome === undefined) return unknown('Not in the current game data, so nothing is added.');
        return { index, craft, name: `Corruption${as}`, ...outcomeStats(corruptionBonusFor(outcome, item.quality), craft.rolls) };
      }
      case 'anointment': {
        const outcome = anointmentOutcomeOf(craft, lookups);
        if (!anointmentFits(craft, target)) return unknown('Outdated for this item (pick it again), so nothing is added.');
        if (outcome === undefined) return unknown('Not in the current game data, so nothing is added.');
        return {
          index,
          craft,
          name: `${anointmentName(outcome.label, isSecondAnointment(crafts, index, target))}${as}`,
          ...outcomeStats(outcome, 'rolls' in craft ? craft.rolls : undefined),
        };
      }
      case 'sanctification': {
        const outcome = sanctificationOutcomeOf(craft, lookups);
        if (outcome === undefined) return unknown('Not in the current game data, so nothing is added.');
        return { index, craft, name: 'Sanctification', ...outcomeStats(outcome, craft.rolls) };
      }
      case 'forge': {
        const option = forgingOf(craft, lookups);
        const bonus = option === undefined ? undefined : forgingBonus(option, target, craft.as);
        if (option === undefined || bonus === undefined) return unknown('Not in the current game data for this item, so nothing is added.');
        const stats = bonus.stats;
        const text = [...bonus.text];
        return {
          index,
          craft,
          name: `${FORGING_KIND_LABELS[option.kind]}: ${option.label}${as}`,
          stats: (stats ?? []).map(([id, param, , max]) => ({ id, param, value: max })),
          text,
          notAdded: text.map((line) => `${line}: not added to the numbers.`),
          mods: [],
        };
      }
      case 'dstone':
      case 'meld': {
        const option = stackingOf(craft, lookups);
        // a meld made as another type of a transformed item uses that type's rows; the caps and the meld counter are the item's
        const family = craftFamilyOf(craft, target);
        const step = family === undefined ? undefined : option?.bySlot[family];
        if (option === undefined || step === undefined) return unknown('Not in the current game data for this item, so nothing is added.');
        const stackingItem = stackingItemOf(target, family, lookups);
        const total = stackingCraftStats(step, lookups.stackingRows, craft.uses, {
          ...(stackingItem === undefined ? {} : { item: stackingItem }),
          caps,
        });
        caps = total.caps;
        const switchLabel = option.switchItem === undefined ? '' : ` + ${option.switchItem.label}`;
        const unused = unusedUsesText(total.applied, craft.uses);
        // Maple Leaves took the added level requirement off again: left out, and said
        const levelReq = total.stats.filter(([id]) => id === LEVEL_REQ_STAT).reduce((sum, [, , value]) => sum + value, 0);
        const mapled = target.mapled === true && levelReq !== 0;
        const notAdded = [
          ...(unused === undefined ? [] : [unused]),
          ...total.text.map((line) => `${line}: not added to the numbers.`),
          ...(mapled ? [`+${String(levelReq)} Level Required: ${MAPLED_TEXT}.`] : []),
        ];
        return {
          index,
          craft,
          name: `${option.material.label}${switchLabel} ×${String(craft.uses)}${as}`,
          stats: total.stats.filter(([id]) => !mapled || id !== LEVEL_REQ_STAT).map(([id, param, value]) => ({ id, param, value })),
          text: total.text,
          notAdded,
          mods: [],
        };
      }
    }
  });
}

/**
 * The mods a corruption / anointment / sanctification's rolls align with (the crafter's roll inputs): the outcome's, a corruption's
 * variant for the item's quality; [] for the other kinds or an outcome the data does not have.
 */
export function outcomeMods(craft: CraftAnnotation, quality: PlannedQuality, lookups: CraftLookups): readonly EnhanceMod[] {
  if (craft.kind === 'corruption') {
    const outcome = corruptionOutcomeOf(craft, lookups);
    return outcome === undefined ? [] : corruptionBonusFor(outcome, quality).mods;
  }
  if (craft.kind === 'anointment') return anointmentOutcomeOf(craft, lookups)?.mods ?? [];
  if (craft.kind === 'sanctification') return sanctificationOutcomeOf(craft, lookups)?.mods ?? [];
  return [];
}

/** Said of a corruption, anointment or sanctification whose outcome the current game data does not have */
export const OUTCOME_NOT_IN_DATA = 'Not in the current game data, so nothing is added.';

/**
 * What of a corruption / anointment / sanctification annotation the current data no longer matches (after an ESR update
 * removed or reshaped an outcome), in plain sentences: an outcome it does not have (OUTCOME_NOT_IN_DATA), a stored
 * `rolls` list of another length than the outcome's mods (the item quality's variant for a corruption), a ranged mod's
 * roll outside its range (the numbers clamp it, like an affix roll; a chance mod's 0 = not rolled is no roll). [] for
 * the other kinds, an ESR 3.2 anointment (outdated anyway) and an annotation that matches.
 */
export function outcomeDataProblems(craft: CraftAnnotation, quality: PlannedQuality, lookups: CraftLookups): string[] {
  let found: boolean;
  if (craft.kind === 'corruption') found = corruptionOutcomeOf(craft, lookups) !== undefined;
  else if (craft.kind === 'anointment' && 'itemType' in craft) found = anointmentOutcomeOf(craft, lookups) !== undefined;
  else if (craft.kind === 'sanctification') found = sanctificationOutcomeOf(craft, lookups) !== undefined;
  else return [];
  if (!found) return [OUTCOME_NOT_IN_DATA];
  const rolls = 'rolls' in craft ? craft.rolls : undefined;
  if (rolls === undefined) return [];
  const mods = outcomeMods(craft, quality, lookups);
  if (rolls.length !== mods.length) return [`${String(rolls.length)} rolls stored, the outcome has ${String(mods.length)} mods`];
  return mods.flatMap((mod, i) => {
    const entry = rolls.at(i);
    if (entry === undefined || mod.min === mod.max || (mod.chance !== undefined && entry === 0)) return [];
    return entry < mod.min || entry > mod.max
      ? [`roll ${String(entry)} is outside its range (${String(mod.min)} to ${String(mod.max)})`]
      : [];
  });
}

/**
 * The level requirement the item's enhancements add (`item_levelreq`: D-stonings and gem melds, as summed by
 * enhancementSources), counted as if it had not been removed with Maple Leaves: what the Maple Leaves switch removes
 */
export function enhancementLevelReq(crafts: readonly CraftAnnotation[], item: EnhancementItem, lookups: CraftLookups): number {
  const target: EnhancementTarget = { ...item.target, mapled: undefined };
  return enhancementSources(crafts, { ...item, target }, lookups)
    .flatMap((source) => source.stats)
    .filter((stat) => stat.id === LEVEL_REQ_STAT)
    .reduce((sum, stat) => sum + stat.value, 0);
}
