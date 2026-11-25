/**
 * The skill grant sources skilldetails.json reads besides uniques, set items and runes.txt recipes (those are
 * bundleSkillDetails `readGrantSources`): sets.txt set-wide bonuses, magic / rare affixes, cube recipe outputs, the
 * ascendancy plugin's tiers, hireling.txt, charstats.txt (every character's skills) and the archaeology plugin (the Mass
 * Dig perk, the skill scrolls). Each becomes a GrantSource: a name, its properties and what every grant from it shares
 * (set pieces, ascendancy tier, a mercenary row). Sources that only exist as properties of something else (the tiers of
 * an affix, a cube family) are `merge` sources: their grants of one skill are merged into one level range.
 * See docs/features/SKILLS.md ("grantedBy").
 */
import type { Affix, SkillGrant, SkillGrantItemKind, SkillGrantMercenary } from '../engine/schema.ts';
import { parseAscendancyMod } from './bundleCharSheet.ts';
import { hirelingDisplayName } from './bundleMercenaries.ts';
import { resolveName } from './itemNames.ts';
import type { PropertyMod } from './model.ts';
import { parseToml, type TomlValue } from './toml.ts';
import type { TsvRow, TsvTable } from './tsv.ts';
import { bottomUp } from '../engine/skillCalc/text.ts';

/** One source whose properties may grant skills */
export interface GrantSource {
  kind: SkillGrantItemKind;
  name: string;
  mods: readonly PropertyMod[];
  /** Set items: partial bonuses (aprop*) */
  partialMods?: readonly PropertyMod[];
  /**
   * SkillGrantItem.detail. Sources of one name with another detail are other items (`grantSourceKey`): the hireling
   * sets per difficulty, the affix rows per item type list, the five Alien Artefacts
   */
  detail?: string;
  /** SkillGrantItem.href */
  href?: string;
  /** Fields every grant from this source carries */
  extra?: Pick<SkillGrant, 'pieces' | 'full' | 'tier' | 'merc' | 'slots'>;
  /** Grants of one skill (same how / chance / charges) from all sources of this item merge into one level range */
  merge?: true;
  /**
   * The source's own official text (ascendancy tiers: the panel text), the explanation of its hidden grants; item
   * sources get theirs from their `mythicaldesc` properties instead
   */
  text?: string[][];
  /** The source's own description string (misc.txt `spelldescstr` of a skill scroll): the skill's item text */
  descKey?: string;
}

/** The item a source belongs to: kind, name and detail */
export function grantSourceKey(source: Pick<GrantSource, 'kind' | 'name' | 'detail'>): string {
  return `${source.kind}\t${source.name}\t${source.detail ?? ''}`;
}

/** Pseudo property codes of the sources that are not item properties (SkillGrant.how) */
export const MERCENARY_CODE = 'mercenary';
export const BASIC_CODE = 'basic';
export const SCROLL_CODE = 'scroll';

/** sets.txt index suffixes of the hireling sets' difficulty rows */
const SET_DIFFICULTIES: readonly [string, string][] = [
  ['-NM', 'Nightmare'],
  ['-N', 'Normal'],
  ['-H', 'Hell'],
];
/** sets.txt rows of the old sets (`<index>_old`): not obtainable */
const OLD_SET_SUFFIX = '_old';

/** sets.txt: one source per partial bonus level (PCode2..5 a/b, `pieces`) and one for the full set (FCode1..8) */
export function readSetBonusSources(sets: TsvTable, strings: ReadonlyMap<string, string>): GrantSource[] {
  const sources: GrantSource[] = [];
  const mod = (row: TsvRow, code: string, param: string, min: string, max: string): PropertyMod[] => {
    const prop = row.has(code) ? row.str(code) : '';
    if (prop === '') return [];
    const value = row.str(param);
    return [{ code: prop, param: value === '' ? null : value, min: row.num(min), max: row.num(max) }];
  };
  for (const row of sets.rows) {
    const index = row.str('index');
    if (index === '' || index.endsWith(OLD_SET_SUFFIX)) continue;
    const name = resolveName(strings, row.str('name'), index);
    // The hireling sets have one row per difficulty ("Asheara's Iron Wolf Division-NM"), all with the same display name
    const difficulty = SET_DIFFICULTIES.find(([suffix]) => index.endsWith(suffix))?.[1];
    const named = difficulty === undefined ? {} : { detail: difficulty };
    for (const pieces of [2, 3, 4, 5]) {
      const mods = ['a', 'b'].flatMap((part) => {
        const n = `${String(pieces)}${part}`;
        return mod(row, `PCode${n}`, `PParam${n}`, `PMin${n}`, `PMax${n}`);
      });
      if (mods.length > 0) sources.push({ kind: 'setBonus', name, ...named, mods, extra: { pieces } });
    }
    const full = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => {
      const n = String(i);
      return mod(row, `FCode${n}`, `FParam${n}`, `FMin${n}`, `FMax${n}`);
    });
    if (full.length > 0) sources.push({ kind: 'setBonus', name, ...named, mods: full, extra: { full: true } });
  }
  return sources;
}

/** More item types than this are counted, not listed ("of Skill Master": 25) */
const AFFIX_TYPES_LISTED = 4;
const AFFIX_KINDS: Readonly<Record<Affix['kind'], string>> = { p: 'prefix', s: 'suffix', a: 'automagic' };

/**
 * The spawnable affixes of affixes.json (the bundle keeps only `spawnable` rows), one source per row, named as the affix.
 * A magic prefix / suffix counts on the item types a base can have (`realTypes`: ESR's Monster Ring and Morph Charm
 * affixes have no item that drops); `detail` = the kind and the row's own types ("Magic suffix · Amulet, Charm"), so
 * rows of one name on other types are other items. An automagic row reaches an item only through a base's `auto
 * prefix` group (`autoBases`: group → the obtainable bases using it), never through its itype: it counts when such a
 * base exists, its detail names the bases, and a nameless row is named after them (the Commander's Medallion groups
 * 322 / 323 have no obtainable base and are left out).
 */
export function readAffixSources(
  affixes: readonly Affix[],
  typeName: (code: string) => string,
  realTypes: ReadonlySet<string>,
  autoBases: ReadonlyMap<number, readonly string[]>
): GrantSource[] {
  const listed = (names: readonly string[], what: string) =>
    names.length > AFFIX_TYPES_LISTED ? `${String(names.length)} ${what}` : names.join(', ');
  return affixes.flatMap((affix): GrantSource[] => {
    const mods = affix.mods.map((mod) => ({ code: mod.prop, param: mod.param, min: mod.min, max: mod.max }));
    if (affix.kind === 'a') {
      const bases = [...new Set(autoBases.get(affix.group) ?? [])].sort((a, b) => a.localeCompare(b, 'en'));
      if (bases.length === 0) return [];
      const name = affix.name === '' ? bases.join(' / ') : affix.name;
      return [{ kind: 'affix', name, mods, detail: `Automagic · ${listed(bases, 'bases')}`, merge: true }];
    }
    const types = [...new Set(affix.itypes.filter((code) => realTypes.has(code)).map(typeName))].sort((a, b) => a.localeCompare(b, 'en'));
    if (types.length === 0 || affix.name === '') return [];
    const label = `${affix.rare ? 'Magic / rare' : 'Magic'} ${AFFIX_KINDS[affix.kind]}`;
    return [{ kind: 'affix', name: affix.name, mods, detail: `${label} · ${listed(types, 'item types')}`, merge: true }];
  });
}

/** A cube row's family as the Skills page links it: its label and page */
export interface CubeFamilyRef {
  name: string;
  href: string;
}

/** The enhance.json rows (hidden on the cube page): by description, as cube/cubeCatalog ENHANCE_ROW */
const ENHANCE_FAMILIES: readonly { match: RegExp; name: string; tab: string }[] = [
  { match: /^Anointment - /, name: 'Anointment', tab: 'anointment' },
  { match: /^Vessel of Souls /, name: 'Vessel of Souls', tab: 'vessel' },
  { match: /Corruption/, name: 'Corruption', tab: 'corruption' },
];

/**
 * Cube rows named by their own description: the cube page files them under a family whose label says nothing about the
 * skill (Rathma's Eternal Skull upgrade, the only source of Raise Kor'nac, is in "Opening map portals")
 */
const ROW_NAMED: readonly RegExp[] = [/^Rathma's Eternal Skull Uber Challenge/];

/** The family of a cube row: an enhance tab by description, else the cube page family (`family`); null = not shown */
export function cubeFamilyOf(description: string, family: { id: string; label: string } | undefined): CubeFamilyRef | null {
  const enhance = ENHANCE_FAMILIES.find((entry) => entry.match.test(description));
  if (enhance !== undefined) return { name: enhance.name, href: `/enhance?tab=${enhance.tab}` };
  if (family === undefined) return null;
  const name = ROW_NAMED.some((match) => match.test(description)) ? description : family.label;
  return { name, href: `/cube-recipes?family=${encodeURIComponent(family.id)}` };
}

/** The anointment's name in an anointment row's description: "Anointment - Ring 87 (of Skill Master - Venom Veil)" */
const ANOINTMENT_NAME = /\(([^()]+)\)\s*$/;
const ANOINTMENT_FAMILY = 'Anointment';

/**
 * cubemain.txt outputs (enabled rows) as merge sources named after their family. An anointment row is its own item:
 * `detail` = the anointment's name ("of Berserk"), and its grants carry the item type it is on (`slots`: the label of
 * the pool whose outcome rows take that input cell, `poolOf`); a row whose input cell is no pool's has no `slots`
 */
export function readCubeSources(
  rows: readonly {
    description: string;
    inputs?: readonly string[];
    outputs: readonly { mods: readonly { mod: string; param: string; min: number; max: number }[] }[];
  }[],
  familyOf: (row: number) => CubeFamilyRef | null,
  poolOf: (cell: string) => string | undefined = () => undefined
): GrantSource[] {
  return rows.flatMap((row, i): GrantSource[] => {
    const family = familyOf(i);
    if (family === null) return [];
    const mods = row.outputs.flatMap((output) =>
      output.mods.map((mod) => ({ code: mod.mod, param: mod.param === '' ? null : mod.param, min: mod.min, max: mod.max }))
    );
    if (mods.length === 0) return [];
    const source: GrantSource = { kind: 'cube', name: family.name, href: family.href, mods, merge: true };
    if (family.name !== ANOINTMENT_FAMILY) return [source];
    const name = ANOINTMENT_NAME.exec(row.description)?.[1]?.trim();
    const slot = poolOf(row.inputs?.at(0) ?? '');
    return [{ ...source, ...(name === undefined ? {} : { detail: name }), ...(slot === undefined ? {} : { extra: { slots: [slot] } }) }];
  });
}

/** A group of anointment item types (the Enhance page's slot groups: weapon, helm, ring, …) */
export interface SlotGroup {
  /** What a grant on every type of the group says ("all 33 weapon item types") */
  name: string;
  /** The item type labels, in the Enhance page's order */
  slots: readonly string[];
}

/**
 * An anointment grant's item types for display, in group order: a group of more than two types the grant covers
 * whole becomes its name ("all 9 ring item types"), more than half of it the name with the missing ones ("all 33
 * weapon item types (except Bow, Crossbow)"), else the types it covers; types in no group come last
 */
export function compactSlots(slots: readonly string[], groups: readonly SlotGroup[]): string[] {
  const has = new Set(slots);
  const out: string[] = [];
  for (const group of groups) {
    const inGroup = group.slots.filter((slot) => has.has(slot));
    const missing = group.slots.filter((slot) => !has.has(slot));
    if (group.slots.length <= 2 || inGroup.length * 2 <= group.slots.length) out.push(...inGroup);
    else out.push(missing.length === 0 ? group.name : `${group.name} (except ${missing.join(', ')})`);
  }
  const grouped = new Set(groups.flatMap((group) => group.slots));
  return [...out, ...slots.filter((slot) => !grouped.has(slot))];
}

/** The toml's stand-in for the class skill property of the character's own class (no skill) */
const CLASS_SKILLS = 'class-skills';
const TIERS = [1, 2, 3, 4, 5];

function tomlStrings(value: TomlValue | undefined): string[] {
  if (typeof value === 'string') return [value];
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** A panel text entry: "@d2r:Key" (a string; a leading ^ = an item tooltip string, stored bottom-up), else plain text */
function panelText(entry: string, strings: ReadonlyMap<string, string>): string[] {
  const tooltip = entry.startsWith('^');
  const ref = tooltip ? entry.slice(1) : entry;
  const text = ref.startsWith('@d2r:') ? strings.get(ref.slice('@d2r:'.length)) : ref;
  if (text === undefined) return [];
  return (tooltip ? bottomUp(text) : text)
    .split('\n')
    .map((line) =>
      line
        .replace(/ÿc./g, '')
        .replace(/\s*\*+$/, '')
        .trim()
    )
    .filter((line) => line !== '');
}

/**
 * celestialrayone.ascendancies.toml: one source per ascendancy tier (`tier` 1..5, named by the ascendancy's title
 * string) and one for the Lich King bonus, with the tier's panel text (`text<tier>`, one paragraph per entry).
 */
export function readAscendancySources(text: string | null, strings: ReadonlyMap<string, string>): GrantSource[] {
  if (text === null) return [];
  const { entries } = parseToml(text);
  const values = new Map([...entries.values()].map((entry) => [entry.path, entry.value]));
  const sources: GrantSource[] = [];
  const modsOf = (value: TomlValue | undefined, where: string) =>
    tomlStrings(value)
      .map((mod) => parseAscendancyMod(mod, where))
      .filter((mod) => mod.code !== CLASS_SKILLS)
      .map((mod): PropertyMod => ({ code: mod.code, param: mod.param, min: mod.min, max: mod.max }));
  const paragraphs = (value: TomlValue | undefined) =>
    tomlStrings(value)
      .map((entry) => panelText(entry, strings))
      .filter((lines) => lines.length > 0);
  for (let i = 0; values.has(`ascendancy[${String(i)}].name`); i++) {
    const at = (key: string) => values.get(`ascendancy[${String(i)}].${key}`);
    const id = at('name');
    if (typeof id !== 'string') continue;
    const title = tomlStrings(at('title')).at(0);
    const name = title === undefined ? id : (panelText(title, strings).at(0) ?? id);
    for (const tier of TIERS) {
      const mods = modsOf(at(`tier${String(tier)}`), `${id} tier ${String(tier)}`);
      if (mods.length > 0) sources.push({ kind: 'ascendancy', name, mods, extra: { tier }, text: paragraphs(at(`text${String(tier)}`)) });
    }
  }
  const lichKing = modsOf(values.get('ascendancies.lich_king'), 'lich_king');
  if (lichKing.length > 0)
    sources.push({ kind: 'ascendancy', name: 'Lich King', mods: lichKing, text: paragraphs(values.get('ascendancies.lich_king_tip')) });
  return sources;
}

/** hireling.txt HireDesc → the type as the Mercenaries page names it */
const HIRE_TYPES: Readonly<Partial<Record<string, string>>> = {
  farw: 'Elemental',
  carw: 'Physical',
  comb: 'Combat',
  def: 'Defensive',
  off: 'Offensive',
  fire: 'Fire',
  cold: 'Cold',
  ltng: 'Lightning',
};
const DIFFICULTIES: readonly SkillGrantMercenary['difficulty'][] = ['normal', 'nightmare', 'hell'];
/** The ESR rows of hireling.txt (Version 0 is the classic game's copy) */
const HIRELING_VERSION = 100;

/**
 * hireling.txt (Version 100): one source per row (a level band) with its skill slots as `mercenary` grants; the bands of
 * one hireling, type and difficulty merge into one level range
 */
export function readMercenarySources(hireling: TsvTable): GrantSource[] {
  return hireling.rows.flatMap((row) => {
    if (row.num('Version') !== HIRELING_VERSION) return [];
    const level = row.num('Difficulty');
    const difficulty = level >= 1 ? DIFFICULTIES.at(level - 1) : undefined;
    if (difficulty === undefined) return [];
    const type = HIRE_TYPES[row.str('HireDesc')] ?? row.str('HireDesc');
    const name = hirelingDisplayName(row.str('Hireling'));
    return [1, 2, 3, 4, 5, 6].flatMap((slot): GrantSource[] => {
      const n = String(slot);
      if (!row.has(`Skill${n}`) || row.str(`Skill${n}`) === '') return [];
      const level = row.num(`Level${n}`);
      const perLevel = row.has(`LvlPerLvl${n}`) ? row.num(`LvlPerLvl${n}`) : 0;
      const merc: SkillGrantMercenary = { type, difficulty, ...(perLevel === 0 ? {} : { perLevel }) };
      const mods = [{ code: MERCENARY_CODE, param: row.str(`Skill${n}`), min: level, max: level }];
      return [{ kind: 'mercenary', name, mods, extra: { merc }, merge: true }];
    });
  });
}

/**
 * The charstats.txt skills (Skill 1..10) every class row lists: one "Every character" source. `skip` drops the
 * plumbing rows (the scroll and tome skills a scroll item casts, Move Only).
 */
export function readBasicSources(charstats: TsvTable, skip: ReadonlySet<string>): GrantSource[] {
  const classRows = charstats.rows.filter((row) => row.str('class') !== '' && row.str('class') !== 'Expansion');
  const lists = classRows.map(
    (row) =>
      new Set(
        Array.from({ length: 10 }, (_, i) => `Skill ${String(i + 1)}`)
          .filter((column) => row.has(column))
          .map((column) => row.str(column))
          .filter((skill) => skill !== '')
      )
  );
  const first = lists.at(0);
  if (first === undefined) return [];
  const every = [...first].filter((skill) => !skip.has(skill) && lists.every((list) => list.has(skill)));
  return every.length === 0
    ? []
    : [{ kind: 'basic', name: 'Every character', mods: every.map((skill) => ({ code: BASIC_CODE, param: skill, min: 1, max: 1 })) }];
}

/**
 * celestialrayone.archaeology.toml: `[mass_dig]` (the perk `perk_stat` gives the skill `skill_id` as a usable skill)
 * and `[skill_scrolls]` ("item code,skill id,skill level": using the item casts the skill).
 */
export function readArchaeologySources(
  text: string | null,
  perkOf: (stat: number) => { title: string; tree: string } | null,
  itemOf: (code: string) => { name: string; internalName: string; descKey: string } | null
): GrantSource[] {
  if (text === null) return [];
  const { entries } = parseToml(text);
  const values = new Map([...entries.values()].map((entry) => [entry.path, entry.value]));
  if (values.get('archaeology.enabled') === false) return [];
  const sources: GrantSource[] = [];
  const skillId = values.get('mass_dig.skill_id');
  const stat = values.get('mass_dig.perk_stat');
  const level = values.get('mass_dig.skill_level');
  if (values.get('mass_dig.enabled') === true && typeof skillId === 'number' && skillId > 0 && typeof stat === 'number') {
    const perk = perkOf(stat);
    const lvl = typeof level === 'number' ? level : 1;
    sources.push({
      kind: 'perk',
      name: perk?.title ?? `Perk stat ${String(stat)}`,
      ...(perk === null ? {} : { detail: perk.tree }),
      mods: [{ code: 'oskill', param: String(skillId), min: lvl, max: lvl }],
    });
  }
  if (values.get('skill_scrolls.enabled') === true) {
    for (const entry of tomlStrings(values.get('skill_scrolls.scrolls'))) {
      const [code = '', id = '', lvl = ''] = entry.split(',').map((part) => part.trim());
      if (code === '' || !/^\d+$/.test(id)) continue;
      const scrollLevel = /^\d+$/.test(lvl) ? Number(lvl) : 1;
      const item = itemOf(code);
      // ESR's five Alien Artefacts share one display name: the misc.txt name tells them apart
      sources.push({
        kind: 'scroll',
        name: item?.name ?? code,
        ...(item === null || item.internalName === item.name ? {} : { detail: item.internalName }),
        ...(item === null || item.descKey === '' ? {} : { descKey: item.descKey }),
        mods: [{ code: SCROLL_CODE, param: id, min: scrollLevel, max: scrollLevel }],
      });
    }
  }
  return sources;
}
