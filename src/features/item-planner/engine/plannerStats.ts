/**
 * The saved stats of a planned item: what a save would store for its affixes at the chosen rolls, in the stash
 * engine's `StashStat` form (`{ id, param, value }`), so the stash text engine renders them like a real item's.
 *
 * THE roll rule (docs/features/GAME-DATA.md "Saved-stat ranges per mod"): each `AffixMod.stats` entry is
 * `[statId, param, min, max]`. A RANGED entry (min ≠ max) takes the mod's roll, clamped to the entry's range; a FIXED
 * entry (min = max: the halves of a pair such as `dmg-fire`, per-level stats, event skills, charges) takes its value.
 * A mod is ROLLABLE when it has a ranged entry ({@link isRollableMod}); only rollable mods get a roll input, and the
 * stored roll of any other mod is ignored. Five ESR mods write their range high-to-low (`dmg-ac` on s34–36,
 * `dmg-demon` / `dmg-undead` on s716): they are an ordinary range between the two values.
 *
 * The entries are what a save stores: the generator writes param 0 for the min / max damage stats a save stores
 * without a param (cold, poison and bleed damage: no Save Param Bits), so two affixes' cold damage add up into one
 * line (docs/features/GAME-DATA.md).
 *
 * Affix resolution lives here too (the numbers need it, the legality rules import it from here).
 */
import type { Affix, AffixMod } from '@/features/game-data/engine/schema';
import type { StashStat } from '@/features/stash/parser/types';
import type { PlannedAffix, PlannedItem } from '../model/plannedItem';

type ModStats = Pick<AffixMod, 'stats'>;
type ModRoll = Pick<AffixMod, 'min' | 'max' | 'stats'>;
const isRangedEntry = ([, , min, max]: readonly [number, number, number, number]) => min !== max;

/** Whether the mod has a roll the user picks: at least one saved-stat entry with a range (min ≠ max). */
export function isRollableMod(mod: ModStats): boolean {
  return (mod.stats ?? []).some(isRangedEntry);
}

/**
 * The input range of a rollable mod's roll, low to high (a reversed range such as `dmg-ac` −25 to −50 gives
 * [−50, −25]); null for a mod that is not rollable. The generator checks that every ranged entry of a mod has the
 * mod's own range, so the mod's `min` / `max` are the range.
 */
export function modRange(mod: ModRoll): [number, number] | null {
  if (!isRollableMod(mod)) return null;
  return mod.min <= mod.max ? [mod.min, mod.max] : [mod.max, mod.min];
}

/**
 * A roll clamped to the mod's range and rounded to an integer; a non-finite value gives `mod.max`. For a mod that is
 * not rollable: `mod.max` (its roll is ignored; stored as is so the item's JSON keeps one roll per mod).
 */
export function clampRoll(mod: ModRoll, value: number): number {
  const range = modRange(mod);
  if (range === null) return mod.max;
  const [low, high] = range;
  const rounded = Number.isFinite(value) ? Math.round(value) : mod.max;
  return Math.min(high, Math.max(low, rounded));
}

/** Default rolls of an affix: `mod.max` for every mod (the data's max column; ignored for mods that are not rollable). */
export function defaultRolls(affix: Pick<Affix, 'mods'>): number[] {
  return affix.mods.map((mod) => mod.max);
}

/**
 * The affix's short signature, stored with a picked affix (`PlannedAffix.sig`): its level and its mods' property
 * codes with their params, e.g. `"48:ac%"` or `"1:dmg-cold,res-fire"`. Same-name rows of different stats or tiers
 * (`of Sentence`: fire / cold / lightning / poison pierce; `Puncturing` p63–p69) have different signatures.
 */
export function affixSignature(affix: Pick<Affix, 'lvl' | 'mods'>): string {
  const mods = affix.mods.map((mod) => (mod.param === null || mod.param === '' ? mod.prop : `${mod.prop}=${mod.param}`));
  return `${String(affix.lvl)}:${mods.join(',')}`;
}

const sameAffix = (planned: PlannedAffix, affix: Affix) =>
  affix.kind === planned.k && affix.name === planned.name && affixSignature(affix) === planned.sig;

/**
 * The game-data affix a stored one refers to: the same kind and id with the same name and signature; otherwise the
 * only affix of that kind with that name and signature (an ESR update moved the row); otherwise undefined (outdated).
 */
export function resolvePlannedAffix(planned: PlannedAffix, affixes: readonly Affix[]): Affix | undefined {
  const same = affixes.find((affix) => affix.kind === planned.k && affix.id === planned.id);
  if (same !== undefined && sameAffix(planned, same)) return same;
  const moved = affixes.filter((affix) => sameAffix(planned, affix));
  return moved.length === 1 ? moved[0] : undefined;
}

/** The saved stats one mod gives at a roll (see the header); [] for a text-only mod. */
export function modStats(mod: ModRoll, roll: number | undefined): StashStat[] {
  return (mod.stats ?? []).map(([id, param, min, max]) => {
    if (min === max) return { id, param, value: min };
    const low = Math.min(min, max);
    const high = Math.max(min, max);
    const value = roll === undefined || !Number.isFinite(roll) ? mod.max : Math.round(roll);
    return { id, param, value: Math.min(high, Math.max(low, value)) };
  });
}

/** The saved stats of one resolved affix at its planned rolls (`rolls[i]` for `mods[i]`). */
export function affixStats(affix: Pick<Affix, 'mods'>, rolls: readonly number[]): StashStat[] {
  return affix.mods.flatMap((mod, i) => modStats(mod, rolls[i]));
}

/**
 * The item's own saved stats: every resolved affix's stats at its rolls, sorted by stat id and param like a save
 * stores them (every item of the fixture saves is; the renderer keeps that order for lines of equal priority, so it
 * decides the order of e.g. two single-skill lines). Equal stats stay separate entries: the renderer adds them up.
 * Affixes that do not resolve (outdated) contribute nothing.
 */
export function plannedStats(item: Pick<PlannedItem, 'affixes'>, affixes: readonly Affix[]): StashStat[] {
  const stats = item.affixes.flatMap((planned) => {
    const affix = resolvePlannedAffix(planned, affixes);
    return affix === undefined ? [] : affixStats(affix, planned.rolls);
  });
  return stats.sort((a, b) => a.id - b.id || a.param - b.param);
}
