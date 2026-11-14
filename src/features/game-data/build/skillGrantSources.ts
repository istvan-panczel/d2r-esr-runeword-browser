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
  /** SkillGrantItem.detail (the first source of an item that has one sets it) */
  detail?: string;
  /** SkillGrantItem.href */
  href?: string;
  /** Fields every grant from this source carries */
  extra?: Pick<SkillGrant, 'pieces' | 'full' | 'tier' | 'merc'>;
  /** Grants of one skill (same how / chance / charges) from all sources of this item merge into one level range */
  merge?: true;
  /**
   * The source's own official text (ascendancy tiers: the panel text), the explanation of its hidden grants; item
   * sources get theirs from their `mythicaldesc` properties instead
   */
  text?: string[][];
}

/** Pseudo property codes of the sources that are not item properties (SkillGrant.how) */
export const MERCENARY_CODE = 'mercenary';
export const BASIC_CODE = 'basic';
export const SCROLL_CODE = 'scroll';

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
    for (const pieces of [2, 3, 4, 5]) {
      const mods = ['a', 'b'].flatMap((part) => {
        const n = `${String(pieces)}${part}`;
        return mod(row, `PCode${n}`, `PParam${n}`, `PMin${n}`, `PMax${n}`);
      });
      if (mods.length > 0) sources.push({ kind: 'setBonus', name, mods, extra: { pieces } });
    }
    const full = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => {
      const n = String(i);
      return mod(row, `FCode${n}`, `FParam${n}`, `FMin${n}`, `FMax${n}`);
    });
    if (full.length > 0) sources.push({ kind: 'setBonus', name, mods: full, extra: { full: true } });
  }
  return sources;
}

/** More item types than this are counted, not listed ("of Skill Master": 25) */
const AFFIX_TYPES_LISTED = 4;
const AFFIX_KINDS: Readonly<Record<Affix['kind'], string>> = { p: 'prefix', s: 'suffix', a: 'automagic' };

/**
 * The spawnable affixes of affixes.json (the bundle keeps only `spawnable` rows) on at least one item type a base can
 * have (`realTypes`: ESR's Monster Ring and Morph Charm affixes have no item that drops). One source per row, named as
 * the affix; `detail` = the affix kind and its item types ("Magic suffix · Amulet, Charm").
 */
export function readAffixSources(
  affixes: readonly Affix[],
  typeName: (code: string) => string,
  realTypes: ReadonlySet<string>
): GrantSource[] {
  const types = new Map<string, Set<string>>();
  const kept = affixes.filter((affix) => affix.itypes.some((code) => realTypes.has(code)));
  for (const affix of kept) {
    const key = affixKey(affix);
    const set = types.get(key) ?? new Set<string>();
    for (const code of affix.itypes) if (realTypes.has(code)) set.add(typeName(code));
    types.set(key, set);
  }
  return kept.map((affix) => {
    const kind = AFFIX_KINDS[affix.kind];
    const label = affix.kind === 'a' ? 'Automagic' : `${affix.rare ? 'Magic / rare' : 'Magic'} ${kind}`;
    const typeList = [...(types.get(affixKey(affix)) ?? [])].sort((a, b) => a.localeCompare(b, 'en'));
    return {
      kind: 'affix',
      name: affix.name,
      mods: affix.mods.map((mod) => ({ code: mod.prop, param: mod.param, min: mod.min, max: mod.max })),
      detail: [label, typeList.length > AFFIX_TYPES_LISTED ? `${String(typeList.length)} item types` : typeList.join(', ')]
        .filter((part) => part !== '')
        .join(' · '),
      merge: true,
    };
  });
}

function affixKey(affix: Pick<Affix, 'kind' | 'name'>): string {
  return `${affix.kind}\t${affix.name}`;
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

/** The family of a cube row: an enhance tab by description, else the cube page family (`family`); null = not shown */
export function cubeFamilyOf(description: string, family: { id: string; label: string } | undefined): CubeFamilyRef | null {
  const enhance = ENHANCE_FAMILIES.find((entry) => entry.match.test(description));
  if (enhance !== undefined) return { name: enhance.name, href: `/enhance?tab=${enhance.tab}` };
  if (family === undefined) return null;
  return { name: family.label, href: `/cube-recipes?family=${encodeURIComponent(family.id)}` };
}

/** cubemain.txt outputs (enabled rows) as merge sources named after their family */
export function readCubeSources(
  rows: readonly {
    description: string;
    outputs: readonly { mods: readonly { mod: string; param: string; min: number; max: number }[] }[];
  }[],
  familyOf: (row: number) => CubeFamilyRef | null
): GrantSource[] {
  return rows.flatMap((row, i) => {
    const family = familyOf(i);
    if (family === null) return [];
    const mods = row.outputs.flatMap((output) =>
      output.mods.map((mod) => ({ code: mod.mod, param: mod.param === '' ? null : mod.param, min: mod.min, max: mod.max }))
    );
    return mods.length === 0 ? [] : [{ kind: 'cube' as const, name: family.name, href: family.href, mods, merge: true as const }];
  });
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
    const mods = [1, 2, 3, 4, 5, 6].flatMap((slot) => {
      if (!row.has(`Skill${String(slot)}`)) return [];
      const skill = row.str(`Skill${String(slot)}`);
      const level = row.num(`Level${String(slot)}`);
      return skill === '' ? [] : [{ code: MERCENARY_CODE, param: skill, min: level, max: level }];
    });
    const merc: SkillGrantMercenary = { type, difficulty };
    return mods.length === 0
      ? []
      : [{ kind: 'mercenary' as const, name: hirelingDisplayName(row.str('Hireling')), mods, extra: { merc }, merge: true as const }];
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
  itemName: (code: string) => string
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
      sources.push({
        kind: 'scroll',
        name: itemName(code),
        mods: [{ code: SCROLL_CODE, param: id, min: scrollLevel, max: scrollLevel }],
      });
    }
  }
  return sources;
}
