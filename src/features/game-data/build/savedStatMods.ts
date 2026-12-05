/**
 * Property mods → the stats a save stores for them, with their roll ranges (`[stat id, param, min, max]`), or the text
 * of what is no saved stat. One reader for every bundle that carries saved-stat ranges per mod: affixes.json
 * (`AffixMod`), runewords.json (`TxtRunewordRow.mods`), enhance.json (corruption and anointment `EnhanceMod`s) and
 * crafting.json (forging `statsBySlot`, the stacking crafts' `stackingRows`). The core is itemTextBases.ts
 * `savedStatRanges`; this adds the param-0 rule of the paramless damage stats, the propertygroups.txt expansion and the
 * "range does not follow its mod" warning. See docs/features/GAME-DATA.md "Affixes" → "Saved-stat ranges per mod".
 */
import type { SavedStatsOfMod } from '../engine/schema.ts';
import { savedStatRanges, type SavedStatRange } from './itemTextBases.ts';
import type { ExpandContext } from './stats/expandProperty.ts';
import { resolveGroups } from './stats/propertyGroups.ts';
import type { PropertyGroupDef } from './stats/tables.ts';

/**
 * Min / max damage stats a save stores without a param (no Save Param Bits in itemstatcost.txt) although their
 * properties (`dmg-cold`, `dmg-pois`, `dmg-bleed`) give them the damage length as the param: the saved stats get
 * param 0 for them, what a save stores. itemtext.json's socketables and the character sheet keep the reader's output.
 */
export const PARAMLESS_DAMAGE_STATS: readonly string[] = [
  'coldmindam',
  'coldmaxdam',
  'poisonmindam',
  'poisonmaxdam',
  'bleedmindam',
  'bleedmaxdam',
];

/** A property as the bundles write it (`code` / `prop`, a null or empty param for none) */
export interface SavedModInput {
  code: string;
  param: string | null;
  min: number;
  max: number;
}

/** One mod → its saved stats (`stats`) and / or the text of what is no saved stat (`text`, several joined by ", ") */
export type SavedModReader = (mod: SavedModInput, where: string) => SavedStatsOfMod;

export interface SavedModTables {
  /** itemstatcost `Stat` → row id (the Expansion marker rows kept, so ids are the game's) */
  statIds: ReadonlyMap<string, number>;
  expand: ExpandContext;
  /** propertygroups.txt: a PickMode 0 group's entries all apply (read as their own mods); a random pool is text */
  groups?: ReadonlyMap<string, PropertyGroupDef>;
}

/**
 * The shared mod reader. `warn` gets the problems as "<where>: …" (the caller adds its bundle prefix): unknown stats and
 * skills, expansion warnings, a saved range that is not the mod's own `min`–`max`, a random property group pool.
 */
export function createSavedModReader(tables: SavedModTables, warn: (warning: string) => void): SavedModReader {
  const ranges = savedStatRanges(tables.statIds, tables.expand, warn);
  const paramless = new Set(PARAMLESS_DAMAGE_STATS.flatMap((name) => tables.statIds.get(name) ?? []));
  for (const name of PARAMLESS_DAMAGE_STATS) if (!tables.statIds.has(name)) warn(`unknown paramless damage stat "${name}"`);

  const readOne = (mod: SavedModInput, where: string): { stats: SavedStatRange[]; text: string[] } => {
    const read = ranges(mod.code, mod.param ?? '', mod.min, mod.max, where);
    const stats = read.stats.map(([statId, param, min, max]): SavedStatRange => [statId, paramless.has(statId) ? 0 : param, min, max]);
    for (const [, , min, max] of stats) {
      if (min < max && (min !== mod.min || max !== mod.max)) {
        warn(`${where}: "${mod.code}" saves a ${String(min)}-${String(max)} range, the mod rolls ${String(mod.min)}-${String(mod.max)}`);
      }
    }
    return { stats, text: read.text };
  };

  return (mod, where) => {
    const stats: SavedStatRange[] = [];
    const text: string[] = [];
    const group = tables.groups?.get(mod.code);
    if (group === undefined) {
      const read = readOne(mod, where);
      stats.push(...read.stats);
      text.push(...read.text);
    } else {
      const resolved = resolveGroups([mod], tables.groups ?? new Map());
      for (const warning of resolved.warnings) warn(`${where}: ${warning}`);
      for (const entry of resolved.mods) {
        const read = readOne(entry, where);
        stats.push(...read.stats);
        text.push(...read.text);
      }
      if (resolved.pools.length > 0) {
        warn(`${where}: property group "${mod.code}" rolls a random pool, kept as text`);
        text.push(`${mod.code} (random pool)`);
      }
    }
    return {
      ...(stats.length === 0 ? {} : { stats }),
      ...(text.length === 0 ? {} : { text: text.join(', ') }),
    };
  };
}
