import { isClassCode, type Affix, type AffixesBundle, type AffixMod, type ClassCode, type TypesBundle } from '../engine/schema.ts';
import { createAffixStatResolver, type StatIndex } from './affixStats.ts';
import type { PropertyLayerResolver } from './bundleLootFilterSkills.ts';
import type { ModsRenderer } from './bundleRunewords.ts';
import { savedStatRanges } from './itemTextBases.ts';
import type { SkillLookup } from './stats/skills.ts';
import type { PropertyDef } from './stats/tables.ts';
import type { AffixRow } from './model.ts';

export interface AffixesBuildResult {
  bundle: AffixesBundle;
  warnings: string[];
  /** Rows with `spawnable != 1` */
  dropped: number;
  /** automagic placeholder rows named "null" without any visible stat (e.g. only `tinkerflag2`) */
  droppedPlaceholders: number;
  /** Other rows that render no text (no mods, or only `randomize`) */
  droppedNoText: number;
  /**
   * The bundle's affixes plus the `droppedNoText` rows, in file order: the property lists the game data puts on items
   * (modifiers.json usage counts, the layered-param scan), where a row without text still writes its stats
   */
  withNoText: Affix[];
}

/** What `Affix.stats` resolves through: properties.txt and itemstatcost (by name). */
export interface AffixStatTables {
  properties: ReadonlyMap<string, PropertyDef>;
  stats: StatIndex;
  /** Fills `Affix.layers`; without it no affix has layers */
  layers?: PropertyLayerResolver;
  /** Skill params of the mods' saved stats (`AffixMod.stats`) */
  skills: SkillLookup;
}

/**
 * Min / max damage stats a save stores without a param (no Save Param Bits in itemstatcost.txt) although their
 * properties (`dmg-cold`, `dmg-pois`, `dmg-bleed`) give them the damage length as the param: `AffixMod.stats` gets
 * param 0 for them, what a save stores. itemtext.json's socketables and the character sheet keep the reader's output.
 */
const PARAMLESS_DAMAGE_STATS: readonly string[] = [
  'coldmindam',
  'coldmaxdam',
  'poisonmindam',
  'poisonmaxdam',
  'bleedmindam',
  'bleedmaxdam',
];

/** automagic.txt uses "null" as the name of nameless automods; automods never show a name in game. */
const PLACEHOLDER_NAME = 'null';

/**
 * Builds `affixes.json` from magicprefix (p), magicsuffix (s) and automagic (a) rows, in that order.
 * `id` = 0-based row index within its file (stable across regenerations as long as ESR only appends rows;
 * unique together with `kind`). Names resolve through strings, falling back to the raw `Name`. Rows that render no
 * text are left out (ESR's nameless `randomize` suffix, an empty dummy prefix). Each mod carries its saved stats with
 * their roll ranges (`AffixMod.stats`, via itemTextBases.ts `savedStatRanges`, param 0 for the damage stats a save stores
 * without a param: see PARAMLESS_DAMAGE_STATS) or its text when it is no saved stat.
 */
export function buildAffixesBundle(
  rows: readonly AffixRow[],
  typesBundle: TypesBundle,
  strings: ReadonlyMap<string, string>,
  renderMods: ModsRenderer,
  statTables: AffixStatTables
): AffixesBuildResult {
  const warnings = new Set<string>();
  const statResolver = createAffixStatResolver(statTables.properties, statTables.stats, strings, statTables.layers);
  const statIds = new Map([...statTables.stats].map(([name, stat]) => [name, stat.id]));
  const savedStats = savedStatRanges(statIds, { properties: statTables.properties, strings, skills: statTables.skills }, (warning) =>
    warnings.add(`affixes: ${warning}`)
  );
  const paramless = new Set(PARAMLESS_DAMAGE_STATS.flatMap((name) => statIds.get(name) ?? []));
  for (const name of PARAMLESS_DAMAGE_STATS) if (!statIds.has(name)) warnings.add(`affixes: unknown paramless damage stat "${name}"`);
  const typeCodes = new Set(typesBundle.types.map((type) => type.code));
  const nextId = { p: 0, s: 0, a: 0 };
  const affixes: Affix[] = [];
  const withNoText: Affix[] = [];
  let dropped = 0;
  let droppedPlaceholders = 0;
  let droppedNoText = 0;

  const classOf = (value: string, column: string, label: string): ClassCode | null => {
    if (value === '') return null;
    if (isClassCode(value)) return value;
    warnings.add(`affixes: ${label} has unknown ${column} "${value}"`);
    return null;
  };

  for (const row of rows) {
    const id = nextId[row.kind]++;
    if (row.spawnable !== 1) {
      dropped++;
      continue;
    }
    const label = `${row.kind}${String(id)} "${row.name}"`;
    const rendered = renderMods(row.mods);
    for (const warning of rendered.warnings) warnings.add(`affixes: ${warning}`);

    const placeholder = row.name.toLowerCase() === PLACEHOLDER_NAME && !strings.has(row.name);
    if (placeholder && rendered.lines.length === 0) {
      droppedPlaceholders++;
      continue;
    }
    for (const code of [...row.itypes, ...row.etypes]) {
      if (!typeCodes.has(code)) warnings.add(`affixes: ${label} references unknown item type "${code}"`);
    }

    const mods = row.mods.map((mod) => ({ prop: mod.code, param: mod.param, min: mod.min, max: mod.max }));
    const layers = statResolver.layersOf(mods);
    const modsWithStats = mods.map((mod): AffixMod => {
      const read = savedStats(mod.prop, mod.param ?? '', mod.min, mod.max, label);
      const stats = read.stats.map(([statId, param, min, max]): (typeof read.stats)[number] => [
        statId,
        paramless.has(statId) ? 0 : param,
        min,
        max,
      ]);
      for (const [, , min, max] of stats) {
        if (min < max && (min !== mod.min || max !== mod.max)) {
          warnings.add(
            `affixes: ${label}: "${mod.prop}" saves a ${String(min)}-${String(max)} range, the mod rolls ${String(mod.min)}-${String(mod.max)}`
          );
        }
      }
      return {
        ...mod,
        ...(stats.length === 0 ? {} : { stats }),
        ...(read.text.length === 0 ? {} : { text: read.text.join(', ') }),
      };
    });
    const affix: Affix = {
      id,
      kind: row.kind,
      name: placeholder ? '' : (strings.get(row.name)?.trim() ?? row.name),
      lvl: row.level,
      maxLvl: row.maxlevel,
      reqLvl: row.levelreq,
      cls: classOf(row.classspecific, 'classspecific', label),
      reqCls: classOf(row.cls, 'class', label),
      clsReqLvl: row.classlevelreq,
      freq: row.frequency,
      group: row.group,
      rare: row.rare === 1,
      itypes: row.itypes,
      etypes: row.etypes,
      mods: modsWithStats,
      stats: statResolver.statsOf(mods),
      ...(layers.length === 0 ? {} : { layers }),
      text: rendered.lines,
    };
    withNoText.push(affix);
    if (rendered.lines.length === 0) droppedNoText++;
    else affixes.push(affix);
  }

  for (const warning of statResolver.warnings()) warnings.add(warning);
  return {
    bundle: { affixes, stats: statResolver.listed() },
    warnings: [...warnings],
    dropped,
    droppedPlaceholders,
    droppedNoText,
    withNoText,
  };
}
