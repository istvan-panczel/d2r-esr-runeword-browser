/**
 * skilldetails.json: the Skills page's details of every class skill and of every other skill a player can get.
 *
 * - Skills: skills.txt rows with a class `charclass` and a skilldesc row on page 1..3 (the skills.json trees), plus
 *   every class-less row a source grants visibly (not only through a hidden property or a random skill range): item
 *   skills, set-wide bonuses, affixes, cube outputs, ascendancy tiers, the mercenaries' own copies (`origin:
 *   'mercenary'`), every character's basic skills (`origin: 'basic'`), the archaeology plugin's perk and scrolls. A row
 *   without a skilldesc name string is named by its skills.txt id (`internalName`).
 * - Text: skilldesc `str name` / `str long` through the strings (`str short` is identical in ESR and not stored).
 *   `lines`: descline1..6 / dsc2line1..5 whose values are constants or skill params (`par8`); any line that needs
 *   a calc formula, a second text (`textb`) or an unresolved string is left out (the calculator evaluates those). In
 *   tooltip order: the dsc2 block bottom-up, then the desc block bottom-up (as engine/skillCalc `tooltipOrder`).
 *   `synergies`: dsc3 lines after the `Sksyn` header whose textb is a skill name (and the old 63 / 67 / 25 layouts,
 *   texta = the skill name, and the "A, B, C: bonus" lists); `comboBonuses`: the "If both A and B have 20 levels:"
 *   texts; other dsc3 texts are `notes`. `itemText`: the granting item's official text (skillItemTexts.ts) when the
 *   skill has no description.
 * - Mana: (mana | lvlmana) × 2^manashift / 256, the cost at level 1 and per extra level.
 * - Icon: `<first two letters of the class code>-<IconCel>` (the class sheet hd/global/ui/spells/<class>/<xx>skillicon),
 *   `gen-<IconCel>` for class-less skills (the shared hd/global/ui/spells/submenu/skillicon sheet, where Attack, Kick,
 *   Throw and Unsummon live). scripts/generate-skill-icons.ts crops the cels.
 * - grantedBy: the skill properties (GRANT_PROPERTIES, and their `-hidden` variants as `hidden: true`) of every source
 *   (readGrantSources + skillGrantSources.ts), propertygroups.txt codes resolved (always-on entries as plain grants, pick
 *   entries with their `pool` chance). Random skill properties (`skill-rand`) are `randomGrants`, one per source.
 * - powers / modifiedBy: the rows only hidden properties grant are item powers, not entries; the ones other skills'
 *   formulas read (`skill('X'.lvl)`, also through a missile's `Skill`) are listed on those skills with the granting
 *   items' mythicaldesc texts. Pure plumbing (counters, controls, the Kill Ledger tracker, Tyrael's Might's stat swaps) is
 *   left out.
 * See docs/features/SKILLS.md.
 */
import type {
  ClassCode,
  SkillComboBonus,
  SkillComboSkill,
  SkillDetail,
  SkillDetailsBundle,
  SkillGrant,
  SkillGrantHow,
  SkillGrantItem,
  SkillGrantItemKind,
  SkillItemPower,
  SkillItemText,
  SkillPropertyHow,
  SkillRandomGrant,
  SkillSynergy,
} from '../engine/schema.ts';
import { resolveName } from './itemNames.ts';
import { readMods, type PropertyMod, type RuneRecipeRow } from './model.ts';
import { sprintf, type SprintfArg } from '../engine/stats/sprintf.ts';
import type { TsvRow, TsvTable } from './tsv.ts';
import { bottomUp } from '../engine/skillCalc/text.ts';
import { entryParams } from './stats/propertyGroups.ts';
import type { PropertyGroupDef } from './stats/tables.ts';
import { BASIC_CODE, grantSourceKey, MERCENARY_CODE, SCROLL_CODE, type GrantSource } from './skillGrantSources.ts';
import { ITEM_NOTES_PAGE, ITEM_TEXT_NOTES, ITEM_TEXT_STRINGS, notesAbout } from './skillItemTexts.ts';

export { bottomUp };
export type { GrantSource };

/** A unique, set item or runes.txt recipe (readGrantSources) */
export type ItemGrantSource = GrantSource & { kind: 'unique' | 'set' | 'runeword' | 'gemword' };

/** The item properties that grant a skill */
export const GRANT_PROPERTIES: readonly SkillPropertyHow[] = [
  'oskill',
  'skill',
  'aura',
  'charged',
  'hit-skill',
  'att-skill',
  'rangedatt-skill',
  'gethit-skill',
  'kill-skill',
  'death-skill',
  'levelup-skill',
  'cast-skill',
  'takedmg-skill',
];
/** Every SkillGrant.how in display order: the properties, then the grants that are not item properties */
const GRANT_ORDER: readonly SkillGrantHow[] = [...GRANT_PROPERTIES, 'mercenary', 'basic', 'scroll'];
const PSEUDO_CODES: Readonly<Partial<Record<string, SkillGrantHow>>> = {
  [MERCENARY_CODE]: 'mercenary',
  [BASIC_CODE]: 'basic',
  [SCROLL_CODE]: 'scroll',
};
const HIDDEN_SUFFIX = '-hidden';
const RANDOM_PROPERTIES: Readonly<Partial<Record<string, SkillRandomGrant['how']>>> = { 'skill-rand': 'skill', 'oskill-rand': 'oskill' };
const EVENT_PROPERTIES = new Set<SkillGrantHow>([
  'hit-skill',
  'att-skill',
  'rangedatt-skill',
  'gethit-skill',
  'kill-skill',
  'death-skill',
  'levelup-skill',
  'cast-skill',
  'takedmg-skill',
]);
const ITEM_KIND_ORDER: readonly SkillGrantItemKind[] = [
  'unique',
  'set',
  'runeword',
  'gemword',
  'setBonus',
  'affix',
  'cube',
  'ascendancy',
  'mercenary',
  'perk',
  'scroll',
  'basic',
];

/**
 * Hidden item powers that are bookkeeping, not an effect: stack counters, control rows, the Kill Ledger's kill tracker
 * and damage augments, Tyrael's Might's stat swaps (its cube row's own text explains the swap)
 */
const PLUMBING_POWER = /(?: Counter| Control)$|^Kill Tracker|^DamageAugment|^Tyrael Might Aura /;
/**
 * Sources whose hidden properties are bookkeeping: the Kill Ledger (its tracker auras; its kill bonuses are on the Kill
 * Ledger page, and its own text only says how to transmute it)
 */
const PLUMBING_SOURCES: ReadonlySet<string> = new Set(['Kill Ledger']);
/** A skills.txt row ESR retired (its name says so) */
const DEFUNCT_ROW = /defunct/i;
/** The ascendancy plugin's tier aura rows ("Battlemage Ascendancy Tier 3") */
const ASCENDANCY_TIER_ROW = /Ascendancy Tier \d+$/;
/** Formula references to another skill (`skill('Name'.lvl)`, `sklvl('Name'…`) */
const SKILL_REFERENCE = /(?:skill|sklvl)\('([^']+)'\./g;

/**
 * charstats.txt skills every character has that are no skill choice: the scroll and tome skills (cast by using the
 * item) and Move Only (a movement mode). Kick, Throw and Unsummon are listed (`origin: 'basic'`).
 */
export const BASIC_PLUMBING: ReadonlySet<string> = new Set([
  'Scroll of Identify',
  'Book of Identify',
  'Scroll of Townportal',
  'Book of Townportal',
  'Move Only',
]);

/** Manifest counts of the grant kinds (per SkillGrant over the listed skills, `randomGrants` once per source) */
export function skillGrantCounts(bundle: SkillDetailsBundle): Record<string, number> {
  const grants = bundle.skills.flatMap((skill) => skill.grantedBy ?? []);
  const ofKind = (kind: SkillGrantItemKind) => grants.filter((grant) => bundle.items[grant.item]?.kind === kind).length;
  const isAnointment = (grant: SkillGrant) => {
    const item = bundle.items.at(grant.item);
    return item?.kind === 'cube' && item.name === 'Anointment';
  };
  return {
    skillGrantsSetBonus: ofKind('setBonus'),
    skillGrantsAffix: ofKind('affix'),
    skillGrantsCube: ofKind('cube'),
    skillGrantsAscendancy: ofKind('ascendancy'),
    skillGrantsMercenary: ofKind('mercenary'),
    skillGrantsPool: grants.filter((grant) => grant.pool !== undefined).length,
    skillGrantsAnointment: grants.filter((grant) => isAnointment(grant)).length,
    skillGrantsAnointmentNoSlot: grants.filter((grant) => isAnointment(grant) && grant.slots === undefined).length,
    skillDetailsWithAnointments: bundle.skills.filter((skill) => (skill.grantedBy ?? []).some(isAnointment)).length,
    skillGrantsRandom: bundle.randomGrants?.length ?? 0,
    skillItemPowersRead: bundle.powers?.length ?? 0,
  };
}

/** skills.txt EType → label (unknown codes are kept as written) */
export const ELEMENT_LABELS: Readonly<Record<string, string>> = {
  fire: 'Fire',
  ltng: 'Lightning',
  cold: 'Cold',
  pois: 'Poison',
  mag: 'Magic',
  phys: 'Physical',
  stun: 'Stun',
  burn: 'Fire (burning)',
  frze: 'Freeze',
  life: 'Life drain',
  mana: 'Mana drain',
  stam: 'Stamina drain',
  div: 'Holy',
};

const SYNERGY_HEADER = 'Sksyn';
const DESC_LINES = 6;
const DSC2_LINES = 5;
const DSC3_LINES = 7;
const PAGES = [1, 2, 3];

export interface SkillDetailsInput {
  skills: TsvTable;
  skilldesc: TsvTable;
  classes: readonly { code: string }[];
  strings: ReadonlyMap<string, string>;
  items: readonly GrantSource[];
  /** propertygroups.txt: group codes in the sources' properties are resolved (omitted: group codes are ignored) */
  groups?: ReadonlyMap<string, PropertyGroupDef>;
  /** missiles.txt: a missile's formulas count as reads of its `Skill` (omitted: only skills.txt formulas) */
  missiles?: TsvTable;
  /** mythicaldesc param (monstats `*hcIdx`) → the NameStr string key that holds the text; omitted: no item texts */
  mythicalKey?: (param: string) => string | null;
  /** docs/unique_mythicals.htm notes by item name (skillItemTexts readItemNotes); omitted: no docs texts */
  itemNotes?: ReadonlyMap<string, readonly string[]>;
}

export interface SkillDetailsBuildResult {
  bundle: SkillDetailsBundle;
  counts: {
    /** Class-less entries without a skilldesc name (named by the skills.txt id) */
    skillDetailsInternalNames: number;
    /** Hidden grants on the listed skills */
    skillGrantsHidden: number;
    /** Hidden item powers (rows only hidden properties grant, plumbing left out) */
    skillItemPowers: number;
    /** Hidden item powers whose sources have no official text (no mythicaldesc, no panel text) */
    skillItemPowersUnexplained: number;
  };
  /** The unexplained item powers (skills.txt ids), for the docs and the mod-author questions */
  unexplainedPowers: string[];
  warnings: string[];
}

interface SkillRowInfo {
  row: TsvRow;
  id: string;
  cls: string;
}

/** Skill name prop param → skills.txt row: exact name, then case-insensitive, then a numeric row id. */
function createSkillResolver(rows: readonly SkillRowInfo[]) {
  const byName = new Map<string, SkillRowInfo>();
  const byLower = new Map<string, SkillRowInfo>();
  for (const info of rows) {
    if (!byName.has(info.id)) byName.set(info.id, info);
    const lower = info.id.toLowerCase();
    if (!byLower.has(lower)) byLower.set(lower, info);
  }
  return (param: string): SkillRowInfo | undefined =>
    byName.get(param) ?? byLower.get(param.toLowerCase()) ?? (/^\d+$/.test(param) ? rows[Number(param)] : undefined);
}

/**
 * A calc that is a constant or uses only skill params: integers, `parN`, + - * / and parentheses. Anything else
 * (`clc4`, `ln12`, `usmc`, skill references) → null.
 */
export function evalSimpleCalc(calc: string, params: (n: number) => number): number | null {
  const text = calc.replace(/^"|"$/g, '').trim();
  if (text === '' || !/^[\d\s+\-*/()par]+$/.test(text)) return null;
  const tokens = text.match(/par\d+|\d+|[+\-*/()]/g);
  if (tokens === null || tokens.join('') !== text.replace(/\s+/g, '')) return null;
  let pos = 0;
  const peek = () => tokens[pos];
  const primary = (): number | null => {
    const token = tokens.at(pos++);
    if (token === undefined) return null;
    if (token === '(') {
      const value = sum();
      if (tokens[pos++] !== ')') return null;
      return value;
    }
    if (token === '-') {
      const value = primary();
      return value === null ? null : -value;
    }
    if (token.startsWith('par')) return params(Number(token.slice(3)));
    return /^\d+$/.test(token) ? Number(token) : null;
  };
  const product = (): number | null => {
    let value = primary();
    while (value !== null && (peek() === '*' || peek() === '/')) {
      const op = tokens[pos++];
      const right = primary();
      if (right === null || (op === '/' && right === 0)) return null;
      value = op === '*' ? value * right : Math.trunc(value / right);
    }
    return value;
  };
  const sum = (): number | null => {
    let value = product();
    while (value !== null && (peek() === '+' || peek() === '-')) {
      const op = tokens[pos++];
      const right = product();
      if (right === null) return null;
      value = op === '+' ? value + right : value - right;
    }
    return value;
  };
  const value = sum();
  return pos === tokens.length ? value : null;
}

const PLACEHOLDER = /%(\+d|d|i|s|[0-9])/g;

function placeholderCount(format: string): number {
  return (format.match(PLACEHOLDER) ?? []).length;
}

/** Rounds a mana value to 1/1000 (manashift gives fractions like 0.625) */
function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** A grant before its item is indexed */
interface PendingGrant {
  item: SkillGrantItem;
  grant: Omit<SkillGrant, 'item'>;
  merge: boolean;
}

/** The item a source's grants point at, one per kind, name and detail */
function itemOf(source: GrantSource, items: Map<string, SkillGrantItem>): SkillGrantItem {
  const key = grantSourceKey(source);
  let item = items.get(key);
  if (item === undefined) {
    item = { kind: source.kind, name: source.name, ...(source.detail === undefined ? {} : { detail: source.detail }) };
    items.set(key, item);
  }
  if (item.href === undefined && source.href !== undefined) item.href = source.href;
  return item;
}

/** The mod's grant fields: level (a range when min ≠ max), chance for event skills, charges */
function grantFields(how: SkillGrantHow, mod: PropertyMod): Omit<SkillGrant, 'item' | 'how'> {
  if (how === 'charged') return { charges: mod.min, level: mod.max };
  if (EVENT_PROPERTIES.has(how)) return { chance: mod.min, level: mod.max };
  return { level: mod.min === mod.max ? mod.min : [mod.min, mod.max] };
}

const levelMax = (level: SkillGrant['level']) => (typeof level === 'number' ? level : level[1]);
const levelMin = (level: SkillGrant['level']) => (typeof level === 'number' ? level : level[0]);

export function buildSkillDetailsBundle(input: SkillDetailsInput): SkillDetailsBuildResult {
  const warnings: string[] = [];
  const { strings } = input;
  const descs = new Map<string, TsvRow>();
  for (const row of input.skilldesc.rows) {
    const id = row.str('skilldesc');
    if (id !== '' && !descs.has(id)) descs.set(id, row);
  }
  const classCodes = input.classes.map((cls) => cls.code);
  const rows: SkillRowInfo[] = input.skills.rows.map((row) => ({ row, id: row.str('skill'), cls: row.str('charclass') }));
  const resolveSkill = createSkillResolver(rows);
  const isClassTreeSkill = (info: SkillRowInfo) => {
    const desc = descs.get(info.row.str('skilldesc'));
    return classCodes.includes(info.cls) && desc !== undefined && PAGES.includes(desc.num('SkillPage'));
  };

  // --- grants --------------------------------------------------------------------------------------------------------
  const itemKeys = new Map<string, SkillGrantItem>();
  const grantsBySkill = new Map<string, PendingGrant[]>();
  /** The sources of each skill's hidden grants (item powers and hidden grants of listed skills) */
  const hiddenSources = new Map<string, GrantSource[]>();
  const randomPending: { source: GrantSource; how: SkillRandomGrant['how']; level: number; from: number; to: number }[] = [];
  const unknownSkills = new Set<string>();
  const defunct = new Set<string>();
  const addGrant = (source: GrantSource, mod: PropertyMod, partial: boolean, pool: number | null) => {
    const random = RANDOM_PROPERTIES[mod.code];
    if (random !== undefined) {
      if (mod.param !== null && /^\d+$/.test(mod.param))
        randomPending.push({ source, how: random, level: Number(mod.param), from: mod.min, to: mod.max });
      return;
    }
    const hidden = mod.code.endsWith(HIDDEN_SUFFIX);
    const code = hidden ? mod.code.slice(0, -HIDDEN_SUFFIX.length) : mod.code;
    const how = PSEUDO_CODES[code] ?? GRANT_PROPERTIES.find((entry) => entry === code);
    if (how === undefined || mod.param === null) return;
    const skill = resolveSkill(mod.param);
    if (skill === undefined) {
      unknownSkills.add(`${mod.code} "${mod.param}" (${source.kind} ${source.name})`);
      return;
    }
    const grant: Omit<SkillGrant, 'item'> = { how, ...grantFields(how, mod), ...source.extra };
    // Removal recipes ("Remove Aura Forging") write negative levels: they take a skill away
    if (levelMax(grant.level) <= 0) return;
    if (DEFUNCT_ROW.test(skill.id)) defunct.add(`${skill.id} (${source.kind} ${source.name})`);
    if (partial) grant.partial = true;
    if (hidden) {
      if (PLUMBING_SOURCES.has(source.name)) return;
      grant.hidden = true;
      const list = hiddenSources.get(skill.id) ?? [];
      if (!list.includes(source)) list.push(source);
      hiddenSources.set(skill.id, list);
    }
    if (pool !== null) grant.pool = Math.round(pool * 1000) / 10;
    const item = itemOf(source, itemKeys);
    grantsBySkill.set(skill.id, [...(grantsBySkill.get(skill.id) ?? []), { item, grant, merge: source.merge === true }]);
  };
  const addMods = (source: GrantSource, mods: readonly PropertyMod[], partial: boolean) => {
    for (const { mod, chance } of expandGroups(mods, input.groups ?? new Map(), warnings)) addGrant(source, mod, partial, chance);
  };
  for (const source of input.items) {
    addMods(source, source.mods, false);
    addMods(source, source.partialMods ?? [], true);
  }
  for (const entry of [...unknownSkills].sort()) warnings.push(`skilldetails: unknown skill in ${entry}`);
  for (const entry of [...defunct].sort()) warnings.push(`skilldetails: grant of a DEFUNCT skills.txt row: ${entry}`);

  // --- which skills ----------------------------------------------------------------------------------------------------
  const nameOf = (key: string, fallback: string, what: string): string => {
    if (key !== '' && !strings.has(key)) warnings.push(`skilldetails: ${what} string "${key}" not in the strings`);
    return resolveName(strings, key, fallback);
  };
  // Display name → skill ids, for the synergy links (filled before the synergies are read)
  const idsByName = new Map<string, SkillRowInfo[]>();
  const classSkillByDesc = new Map<string, string>();
  for (const info of rows)
    if (isClassTreeSkill(info) && !classSkillByDesc.has(info.row.str('skilldesc')))
      classSkillByDesc.set(info.row.str('skilldesc'), info.id);

  interface Pending {
    info: SkillRowInfo;
    desc: TsvRow | undefined;
    detail: SkillDetail;
    order: number[];
  }
  const pending: Pending[] = [];
  const listed = new Set<string>();
  for (const info of rows) {
    if (info.id === '') continue;
    const desc = descs.get(info.row.str('skilldesc'));
    const classIndex = classCodes.indexOf(info.cls);
    const visible = (grantsBySkill.get(info.id) ?? []).filter((entry) => entry.grant.hidden !== true);
    if (classIndex === -1) {
      if (info.cls !== '' || visible.length === 0 || DEFUNCT_ROW.test(info.id)) continue;
    } else if (desc === undefined || !PAGES.includes(desc.num('SkillPage'))) continue;
    if (listed.has(info.id)) {
      warnings.push(`skilldetails: duplicate skills.txt id "${info.id}" (first row kept)`);
      continue;
    }
    listed.add(info.id);
    const nameKey = desc?.str('str name') ?? '';
    const name = nameKey === '' ? info.id : nameOf(nameKey, info.id, `skill "${info.id}" name`);
    const cls = classIndex === -1 ? null : (info.cls as ClassCode);
    const detail = readDetail(info, desc, name, cls, strings, warnings);
    if (cls === null) {
      if (nameKey === '' || !strings.has(nameKey)) detail.internalName = true;
      const hows = new Set(visible.map((entry) => entry.grant.how));
      if (hows.size === 1 && hows.has('mercenary')) detail.origin = 'mercenary';
      else if (hows.size === 1 && hows.has('basic')) detail.origin = 'basic';
      const variant = desc === undefined ? undefined : classSkillByDesc.get(info.row.str('skilldesc'));
      if (variant !== undefined && variant !== info.id) detail.variantOf = variant;
    }
    const order =
      classIndex === -1
        ? [classCodes.length]
        : [classIndex, desc?.num('SkillPage') ?? 0, desc?.num('SkillRow') ?? 0, desc?.num('SkillColumn') ?? 0];
    pending.push({ info, desc, detail, order });
    idsByName.set(name.toLowerCase(), [...(idsByName.get(name.toLowerCase()) ?? []), info]);
  }
  const listedInfo = new Map(pending.map((entry) => [entry.info.id, entry]));

  // --- item powers (hidden-only rows) and the formulas that read them -----------------------------------------------
  const readers = formulaReaders(input.skills, input.missiles, (id) => listedInfo.has(id));
  const paragraphsOf = (source: GrantSource): string[][] => {
    if (source.text !== undefined) return source.text;
    // Also the texts inside propertygroups (Opalvein's `opalvein-ed` / `opalvein-spell` carry their mythicaldesc)
    const mods = expandGroups([...source.mods, ...(source.partialMods ?? [])], input.groups ?? new Map(), []).map(({ mod }) => mod);
    const keys = mods.flatMap((mod) =>
      mod.code === 'mythicaldesc' && mod.param !== null && mod.max > 0 ? [input.mythicalKey?.(mod.param) ?? null] : []
    );
    return keys.flatMap((key) => {
      const text = key === null ? undefined : strings.get(key);
      return text === undefined ? [] : [textLines(text)];
    });
  };
  /** Item powers some listed skill reads: the sources' item keys and texts, indexed once the items are known */
  const powerSources = new Map<string, { key: string; text: string[][] }[]>();
  const unexplainedPowers: string[] = [];
  let itemPowers = 0;
  for (const [id, sources] of hiddenSources) {
    if (listed.has(id) || PLUMBING_POWER.test(id)) continue;
    itemPowers++;
    const texts = sources.map((source) => ({ key: grantSourceKey(source), text: paragraphsOf(source) }));
    if (texts.every((entry) => entry.text.length === 0)) unexplainedPowers.push(id);
    const readBy = [...(readers.get(id.toLowerCase()) ?? [])].filter((reader) => reader !== id);
    if (readBy.length === 0) continue;
    powerSources.set(id, texts);
    for (const reader of readBy) {
      const entry = listedInfo.get(reader);
      if (entry !== undefined) entry.detail.modifiedBy = [...(entry.detail.modifiedBy ?? []), id];
    }
  }
  unexplainedPowers.sort();
  if (unexplainedPowers.length > 0)
    warnings.push(
      `skilldetails: hidden item powers without an official text (no mythicaldesc, no panel text): ${unexplainedPowers.join(', ')}`
    );

  // --- items ---------------------------------------------------------------------------------------------------------
  // Only items with a grant on a listed skill, a random grant or an item power source
  const usedItems = new Set<SkillGrantItem>();
  for (const id of listed) for (const entry of grantsBySkill.get(id) ?? []) usedItems.add(entry.item);
  const randomGrants = readRandomGrants(randomPending, rows, classCodes, isClassTreeSkill, warnings);
  for (const entry of randomGrants) usedItems.add(itemOf(entry.source, itemKeys));
  for (const sources of powerSources.values())
    for (const source of sources) {
      const item = itemKeys.get(source.key);
      if (item !== undefined) usedItems.add(item);
    }
  const items = [...usedItems].sort(
    (a, b) =>
      ITEM_KIND_ORDER.indexOf(a.kind) - ITEM_KIND_ORDER.indexOf(b.kind) ||
      a.name.localeCompare(b.name, 'en') ||
      a.kind.localeCompare(b.kind)
  );
  const itemIndex = new Map(items.map((item, i) => [item, i]));
  const indexOfKey = (key: string) => {
    const item = itemKeys.get(key);
    return item === undefined ? -1 : (itemIndex.get(item) ?? -1);
  };
  const powers: SkillItemPower[] = [...powerSources]
    .map(([id, sources]): SkillItemPower => {
      const merged = new Map<number, string[][]>();
      for (const source of sources) {
        const index = indexOfKey(source.key);
        const known = merged.get(index) ?? [];
        for (const paragraph of source.text) if (!known.some((entry) => entry.join('\n') === paragraph.join('\n'))) known.push(paragraph);
        merged.set(index, known);
      }
      return { id, sources: [...merged].sort(([a], [b]) => a - b).map(([item, text]) => ({ item, text })) };
    })
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));

  // --- details -------------------------------------------------------------------------------------------------------
  let hiddenGrants = 0;
  for (const entry of pending) {
    if (entry.desc !== undefined) {
      const { synergies, comboBonuses, notes } = readSynergies(entry.desc, entry.info, strings, idsByName, warnings);
      if (synergies.length > 0) entry.detail.synergies = synergies;
      if (comboBonuses.length > 0) entry.detail.comboBonuses = comboBonuses;
      if (notes.length > 0) entry.detail.notes = notes;
    }
    const grants = mergeGrants(grantsBySkill.get(entry.info.id) ?? [], itemIndex);
    hiddenGrants += grants.filter((grant) => grant.hidden === true).length;
    if (grants.length > 0) entry.detail.grantedBy = grants;
    if (entry.detail.modifiedBy !== undefined) entry.detail.modifiedBy = [...new Set(entry.detail.modifiedBy)].sort();
  }

  // --- official item texts of skills without a description -----------------------------------------------------------
  for (const entry of pending) {
    const { detail } = entry;
    const texts: SkillItemText[] = [];
    const sources = input.items.filter((source) =>
      (grantsBySkill.get(detail.id) ?? []).some((grant) => grant.item === itemKeys.get(grantSourceKey(source)))
    );
    for (const { key, label, skillTooltip } of ITEM_TEXT_STRINGS[detail.id] ?? []) {
      const text = strings.get(key);
      const source =
        sources.find((candidate) =>
          [...candidate.mods, ...(candidate.partialMods ?? [])].some(
            (mod) => mod.code === 'mythicaldesc' && mod.param !== null && input.mythicalKey?.(mod.param) === key
          )
        ) ?? sources.find((candidate) => candidate.name === label);
      const name = source?.name ?? label;
      if (text === undefined || name === undefined) {
        warnings.push(
          `skilldetails: item text "${key}" of "${detail.id}": ${text === undefined ? 'no such string' : 'no granting item shows it'}`
        );
        continue;
      }
      const item = source === undefined ? -1 : indexOfKey(grantSourceKey(source));
      texts.push({
        name,
        ...(item === -1 ? {} : { item }),
        source: skillTooltip === true ? 'skill' : 'string',
        text: textLines(text, skillTooltip === true),
      });
    }
    // A skill scroll's own description (misc.txt spelldescstr): what using it does
    for (const source of sources) {
      const text = source.kind === 'scroll' && source.descKey !== undefined ? strings.get(source.descKey) : undefined;
      if (text !== undefined)
        texts.push({ name: source.name, item: indexOfKey(grantSourceKey(source)), source: 'string', text: textLines(text) });
    }
    const noteItem = ITEM_TEXT_NOTES[detail.id];
    if (noteItem !== undefined && input.itemNotes !== undefined) {
      const note = input.itemNotes.get(noteItem);
      const source = sources.find((candidate) => candidate.kind === 'unique' && candidate.name === noteItem);
      if (note === undefined || source === undefined)
        warnings.push(
          `skilldetails: item text of "${detail.id}": ${note === undefined ? `${ITEM_NOTES_PAGE} has no note for` : 'not granted by'} "${noteItem}"`
        );
      else
        texts.push({
          name: noteItem,
          item: indexOfKey(grantSourceKey(source)),
          source: 'docs',
          page: ITEM_NOTES_PAGE,
          text: notesAbout(note, detail.name),
        });
    }
    if (texts.length > 0) {
      if (detail.description.length > 0) warnings.push(`skilldetails: "${detail.id}" has a description now: its item text is not needed`);
      else detail.itemText = texts;
    }
  }

  // Ascendancy tier rows the toml does not grant (ESR 3.3.04: Stance Dancer Ascendancy Tier 4)
  const ascendancyGranted = new Set(
    [...grantsBySkill].filter(([, grants]) => grants.some((entry) => entry.item.kind === 'ascendancy')).map(([id]) => id)
  );
  if (input.items.some((source) => source.kind === 'ascendancy'))
    for (const info of rows)
      if (ASCENDANCY_TIER_ROW.test(info.id) && !ascendancyGranted.has(info.id))
        warnings.push(`skilldetails: ascendancy tier row "${info.id}" is not granted by any ascendancy tier`);

  const compare = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const diff = (a[i] ?? 0) - (b[i] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };
  const skills = pending
    .sort((a, b) => compare(a.order, b.order) || a.detail.name.localeCompare(b.detail.name, 'en') || a.info.id.localeCompare(b.info.id))
    .map((entry) => entry.detail);

  return {
    bundle: {
      items,
      skills,
      randomGrants: randomGrants.map(({ source, grant }) => ({ item: indexOfKey(grantSourceKey(source)), ...grant })),
      powers,
    },
    counts: {
      skillDetailsInternalNames: skills.filter((skill) => skill.internalName === true).length,
      skillGrantsHidden: hiddenGrants,
      skillItemPowers: itemPowers,
      skillItemPowersUnexplained: unexplainedPowers.length,
    },
    unexplainedPowers,
    warnings,
  };
}

/** Nested propertygroups deeper than this are a data loop */
const MAX_GROUP_DEPTH = 6;

/**
 * Properties with their propertygroups.txt codes resolved: PickMode 0 groups add every entry, PickMode 1 / 2 pick one
 * (weighted by `Chance`), and an entry with a numeric ParMin < ParMax picks one param of that range (Guardian Angel's
 * `random-resist-shrine`, aura 1577–1580, also inside a PickMode 0 group; stats/propertyGroups.ts `entryParams`).
 * `chance` is the probability one roll gives the property (null when it always applies).
 */
export function expandGroups(
  mods: readonly PropertyMod[],
  groups: ReadonlyMap<string, PropertyGroupDef>,
  warnings: string[]
): { mod: PropertyMod; chance: number | null }[] {
  const out: { mod: PropertyMod; chance: number | null }[] = [];
  const visit = (mod: PropertyMod, chance: number | null, depth: number) => {
    const group = groups.get(mod.code);
    if (group === undefined) {
      out.push({ mod, chance });
      return;
    }
    if (depth >= MAX_GROUP_DEPTH) {
      warnings.push(`skilldetails: propertygroup "${mod.code}" nested too deeply`);
      return;
    }
    const pick = group.pickMode !== 0;
    const weights = group.entries.map((entry) => Math.max(entry.chance, 0));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    group.entries.forEach((entry, i) => {
      const share = pick ? (total > 0 ? (weights[i] ?? 0) / total : 1 / group.entries.length) : 1;
      const params = entryParams(entry.parMin, entry.parMax);
      for (const param of params) {
        const odds = (pick || params.length > 1 ? share / params.length : 1) * (chance ?? 1);
        const next = pick || params.length > 1 || chance !== null ? odds : null;
        visit({ code: entry.prop, param: param === '' ? null : param, min: entry.modMin, max: entry.modMax }, next, depth + 1);
      }
    });
  };
  for (const mod of mods) visit(mod, null, 0);
  return out;
}

/** A string as display lines: bottom-up (item tooltip strings) unless `topDown` (a skill tooltip), colour codes and blank lines dropped */
function textLines(text: string, topDown = false): string[] {
  const plain = text.replace(/ÿc./g, '');
  return (topDown ? plain : bottomUp(plain))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/**
 * The listed skills' grants with their item indexes: exact duplicates dropped; grants from `merge` sources (the
 * tiers of an affix, the rows of a cube family) of one skill with the same how / chance / charges / flags become one
 * level range; an anointment's grants (`slots`) with the same level too, their item types joined. Sorted by item,
 * how, then the grant.
 */
function mergeGrants(entries: readonly PendingGrant[], itemIndex: ReadonlyMap<SkillGrantItem, number>): SkillGrant[] {
  const out = new Map<string, SkillGrant>();
  for (const { item, grant, merge } of entries) {
    const index = itemIndex.get(item) ?? -1;
    const full: SkillGrant = { item: index, ...grant };
    if (!merge) {
      out.set(JSON.stringify(full), full);
      continue;
    }
    // An anointment's rows on other item types with the same grant are one row listing the types (`slots`)
    if (full.slots !== undefined) {
      const { slots, ...same } = full;
      const key = `slots\t${JSON.stringify(same)}`;
      const known = out.get(key);
      if (known === undefined) out.set(key, { ...full, slots: [...slots] });
      else known.slots = [...new Set([...(known.slots ?? []), ...slots])];
      continue;
    }
    const { level, ...rest } = full;
    const key = `merge\t${JSON.stringify(rest)}`;
    const known = out.get(key);
    if (known === undefined) {
      out.set(key, full);
      continue;
    }
    const min = Math.min(levelMin(known.level), levelMin(level));
    const max = Math.max(levelMax(known.level), levelMax(level));
    known.level = min === max ? min : [min, max];
  }
  return [...out.values()].sort(
    (a, b) =>
      a.item - b.item || GRANT_ORDER.indexOf(a.how) - GRANT_ORDER.indexOf(b.how) || JSON.stringify(a).localeCompare(JSON.stringify(b))
  );
}

/**
 * The random skill properties as one grant per source: the row range must be one class tree, every skill of it (else
 * a warning). The same source with the same property, level and class is listed once.
 */
function readRandomGrants(
  pendingGrants: readonly { source: GrantSource; how: SkillRandomGrant['how']; level: number; from: number; to: number }[],
  rows: readonly SkillRowInfo[],
  classCodes: readonly string[],
  isClassTreeSkill: (info: SkillRowInfo) => boolean,
  warnings: string[]
): { source: GrantSource; grant: Omit<SkillRandomGrant, 'item'> }[] {
  const out = new Map<string, { source: GrantSource; grant: Omit<SkillRandomGrant, 'item'> }>();
  for (const { source, how, level, from, to } of pendingGrants) {
    const range = rows.slice(from, to + 1).filter((info) => info.id !== '');
    const classes = [...new Set(range.map((info) => info.cls))];
    const outside = range.filter((info) => !isClassTreeSkill(info));
    const inRange = new Set(range.map((info) => info.id));
    const whole = classes.every((code) => rows.every((info) => info.cls !== code || !isClassTreeSkill(info) || inRange.has(info.id)));
    const one = classes.length === 1 ? classes[0] : undefined;
    const cls =
      classes.length === classCodes.length ? 'any' : one !== undefined && classCodes.includes(one) ? (one as ClassCode) : undefined;
    if (cls === undefined || outside.length > 0 || !whole) {
      const names = (outside.length > 0 ? outside : range).slice(0, 5).map((info) => info.id);
      warnings.push(
        `skilldetails: random skill range ${String(from)}-${String(to)} (${source.kind} ${source.name}) is not whole class trees: ${names.join(', ')}`
      );
      continue;
    }
    const key = JSON.stringify([source.kind, source.name, how, level, cls]);
    if (!out.has(key)) out.set(key, { source, grant: { how, level, cls } });
  }
  return [...out.values()];
}

/**
 * Lower-case skill name → the listed skills whose formulas read it: skills.txt cells (`skill('X'.…)`) and missiles.txt
 * cells of the missiles whose `Skill` is a listed skill.
 */
function formulaReaders(skills: TsvTable, missiles: TsvTable | undefined, isListed: (id: string) => boolean): Map<string, Set<string>> {
  const readers = new Map<string, Set<string>>();
  const scan = (cells: readonly string[], reader: string) => {
    for (const cell of cells)
      for (const match of cell.matchAll(SKILL_REFERENCE)) {
        const target = match[1].toLowerCase();
        const set = readers.get(target) ?? new Set<string>();
        set.add(reader);
        readers.set(target, set);
      }
  };
  // Not the `*` comment columns: a comment never makes a "Modified by"
  const cellsOf = (table: TsvTable, row: TsvRow) =>
    table.columns
      .filter((column) => !column.startsWith('*'))
      .map((column) => row.str(column))
      .filter((cell) => cell.includes("('"));
  for (const row of skills.rows) {
    const id = row.str('skill');
    if (isListed(id)) scan(cellsOf(skills, row), id);
  }
  if (missiles !== undefined && missiles.columns.includes('Skill'))
    for (const row of missiles.rows) {
      const id = row.str('Skill');
      if (id !== '' && isListed(id)) scan(cellsOf(missiles, row), id);
    }
  return readers;
}

/**
 * skills.txt `aura` / `passive`. A row with both flags (Combat Mastery, the periodic item auras) is a passive when only
 * its passive columns are filled (passivestat / passivestate, no aurastat / aurastate): Combat Mastery's passivestat1-2
 * are its damage and attack speed bonus. Otherwise the aura flag wins.
 */
export function skillType(row: TsvRow): 'aura' | 'passive' | null {
  const flag = (column: string) => row.has(column) && row.str(column) === '1';
  const filled = (column: string) => row.has(column) && row.str(column) !== '';
  if (flag('aura') && flag('passive')) {
    const passiveColumns = filled('passivestat1') || filled('passivestate');
    const auraColumns = filled('aurastat1') || filled('aurastate');
    return passiveColumns && !auraColumns ? 'passive' : 'aura';
  }
  if (flag('aura')) return 'aura';
  return flag('passive') ? 'passive' : null;
}

function readDetail(
  info: SkillRowInfo,
  desc: TsvRow | undefined,
  name: string,
  cls: ClassCode | null,
  strings: ReadonlyMap<string, string>,
  warnings: string[]
): SkillDetail {
  const { row } = info;
  const detail: SkillDetail = {
    id: info.id,
    name,
    cls,
    page: cls === null || desc === undefined ? null : desc.num('SkillPage'),
    reqLevel: row.num('reqlevel'),
    maxLevel: row.num('maxlvl'),
    description: [],
  };
  const reqSkills = [row.str('reqskill1'), row.str('reqskill2'), row.str('reqskill3')].filter((req) => req !== '');
  if (reqSkills.length > 0) detail.reqSkills = reqSkills;
  const type = skillType(row);
  if (type !== null) detail.type = type;
  const element = row.str('EType');
  if (element !== '') detail.element = ELEMENT_LABELS[element] ?? element;
  const shift = 2 ** row.num('manashift') / 256;
  const mana = round(row.num('mana') * shift);
  const perLevel = round(row.num('lvlmana') * shift);
  if (mana !== 0 || perLevel !== 0) detail.mana = [mana, perLevel];
  if (desc === undefined) return detail;

  const longKey = desc.str('str long');
  const long = strings.get(longKey);
  if (longKey !== '' && long === undefined)
    warnings.push(`skilldetails: skill "${info.id}" description string "${longKey}" not in the strings`);
  const lines = (long ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  // Stub descriptions repeat the name (ESR's Lightning Flash: str long = the name key)
  detail.description = lines.length === 1 && lines[0] === name ? [] : lines;

  const params = (n: number) => (row.has(`Param${String(n)}`) ? row.num(`Param${String(n)}`) : 0);
  const readLine = (prefix: string, i: number, into: string[]) => {
    const n = String(i);
    const textKey = desc.str(`${prefix}texta${n}`);
    if (textKey === '' || desc.str(`${prefix}textb${n}`) !== '') return;
    const format = strings.get(textKey);
    if (format === undefined) return;
    const calcs = [desc.str(`${prefix}calca${n}`), desc.str(`${prefix}calcb${n}`)].filter((calc) => calc !== '');
    const needed = placeholderCount(format);
    if (needed > calcs.length) return;
    const args: SprintfArg[] = [];
    for (const calc of calcs.slice(0, needed)) {
      const value = evalSimpleCalc(calc, params);
      if (value === null) return;
      args.push(value);
    }
    // Line functions 3-6 print calca outside the string (engine/skillCalc formatLine): "+76 to Strength" is function 6
    // with "to Strength"; textb is not read (3 with a textb returned above)
    const outside = VALUE_OUTSIDE_LINES[desc.num(`${prefix}line${n}`)];
    if (outside !== undefined) {
      const value = calcs.length === 0 ? null : evalSimpleCalc(calcs[0], params);
      if (value === null || needed > 0) return;
      into.push(bottomUp(outside(format.replace(/%%/g, '%'), value)));
      return;
    }
    const line = bottomUp(sprintf(format, args));
    // A label whose value is a formula line of its own ("Attack Rating:") says nothing alone
    if (line !== '' && !line.endsWith(':')) into.push(line);
  };
  const descBlock: string[] = [];
  const dsc2Block: string[] = [];
  for (let i = 1; i <= DESC_LINES; i++) if (desc.has(`desctexta${String(i)}`)) readLine('desc', i, descBlock);
  for (let i = 1; i <= DSC2_LINES; i++) if (desc.has(`dsc2texta${String(i)}`)) readLine('dsc2', i, dsc2Block);
  // Tooltip order, as the calculator shows them: the game adds the desc and dsc2 lines bottom-up and draws the dsc2
  // block above the desc block (engine/skillCalc tooltipOrder)
  const fixed = [...dsc2Block.reverse(), ...descBlock.reverse()];
  if (fixed.length > 0) detail.lines = fixed;

  const cel = desc.str('IconCel');
  if (cel !== '' && /^\d+$/.test(cel)) detail.icon = `${cls === null ? 'gen' : cls.slice(0, 2)}-${cel}`;
  return detail;
}

/** `printf "+%d"`: a literal plus, so a negative value reads "+-5" as in game (engine/skillCalc lines.ts) */
const literalPlus = (value: number) => `+${String(value)}`;

/**
 * The skilldesc line functions that print calca outside the string, as the calculator formats them (engine/skillCalc
 * lines.ts, the Phrozen Keep SkillDesc guide): 3 a + calca (+ b), 4 a + "+" calca, 5 a + calca, 6 "+" calca + a
 */
const VALUE_OUTSIDE_LINES: Readonly<Partial<Record<number, (text: string, value: number) => string>>> = {
  3: (text, value) => `${text}${String(value)}`,
  4: (text, value) => `${text}${literalPlus(value)}`,
  5: (text, value) => `${text}${String(value)}`,
  6: (text, value) => `${literalPlus(value)}${text}`,
};

/** A combo bonus's condition line: "If both A and B have 20 levels:", "If All Elemental Armors have 20 levels:" */
const COMBO_CONDITION = /^(If (?:both )?(.+?) (?:have|has) (\d+) levels?):$/;
/**
 * Group names of a combo condition → the skills its formula reads. Fanatic Swing: `(skill('Fire Armor'.blvl)+
 * skill('Shiver Armor'.blvl)+skill('Shock Armor'.blvl))==60`. "Any Finishing Move" (Blade Nova) is left as written:
 * its formula does not match the text (`(Dragon Tail==20)+(Iaigiri==20)+(Dragon Talon==20)*(Blade Nova==20)>0`).
 */
const COMBO_GROUPS: Readonly<Record<string, readonly string[]>> = {
  'All Elemental Armors': ['Fire Armor', 'Shiver Armor', 'Shock Armor'],
};

/** A combo bonus before its skill names are resolved */
export interface ComboBonusText {
  condition: string;
  names: string[];
  level: number;
  text: string[];
}

/**
 * Splits a dsc3 text (in reading order) into its combo bonuses (a condition line and the lines under it, up to the next
 * condition) and the lines before the first condition. "If both A and B" names two skills; any other wording names one
 * group as written ("All Elemental Armors").
 */
export function splitComboBonuses(text: string): { combos: ComboBonusText[]; rest: string[] } {
  const combos: ComboBonusText[] = [];
  const rest: string[] = [];
  for (const line of text.split('\n').map((entry) => entry.trim())) {
    if (line === '') continue;
    const match = COMBO_CONDITION.exec(line);
    if (match !== null) {
      const [, condition, names, level] = match;
      const pair = condition.startsWith('If both ');
      combos.push({ condition, names: pair ? names.split(' and ') : [names], level: Number(level), text: [] });
      continue;
    }
    const current = combos.at(-1);
    if (current === undefined) rest.push(line);
    else current.text.push(line);
  }
  return { combos, rest };
}

/** "+15% All Damage per Level": a type 63 / 67 synergy value (`?` when the calc is a formula) */
function plusValue(value: number | null): string {
  return value === null ? '+?' : sprintf('%+d', [value]);
}

/** A value as the tooltip prints it: integers as is, fractions with up to two decimals (type 79: calca / calcb) */
function formatNumber(value: number, signed: boolean): string {
  const text = String(Math.round(value * 100) / 100);
  return signed && value >= 0 ? `+${text}` : text;
}

/** A synergy text's placeholders filled: `%s` the name, `%d` / `%+d` the values in order (`?` for a formula) */
function fillSynergyText(format: string, name: string, values: readonly (number | null)[]): string {
  let next = 0;
  return format
    .replace(PLACEHOLDER, (token) => {
      if (token === '%s') return name;
      const value = values.at(next++);
      if (value === null || value === undefined) return token === '%+d' ? '+?' : '?';
      return Number.isInteger(value) ? sprintf(token, [value]) : formatNumber(value, token === '%+d');
    })
    .replace(/%%/g, '%')
    .trim();
}

/**
 * A formula that switches a combo bonus on by exact hard points, as Blade Nova's calc4
 * `((skill('Dragon Tail'.blvl)==20)+(skill('Iaigiri'.blvl)==20)+(skill('Dragon Talon'.blvl)==20)*(skill('Blade Nova'.blvl)==20))>0`:
 * a sum (or) of products (and) of `skill('X'.blvl)==N` tests. Returns the groups, or null for any other shape.
 */
export function readComboFormula(calc: string): { name: string; level: number }[][] | null {
  // Spaces only inside the quoted skill names
  const text = calc.replace(/\s+(?=[^']*(?:'[^']*'[^']*)*$)/g, '');
  const body = /^\((.+)\)>0$/.exec(text)?.[1];
  if (body === undefined) return null;
  const test = /^\(skill\('([^']+)'\.blvl\)==(\d+)\)$/;
  const groups = body.split('+').map((term) =>
    term.split('*').map((factor) => {
      const match = test.exec(factor);
      return match === null ? null : { name: match[1], level: Number(match[2]) };
    })
  );
  if (groups.some((group) => group.some((factor) => factor === null))) return null;
  return groups.map((group) => group.filter((factor) => factor !== null));
}

/** The skills.txt calc cells of a row (calc1..calc6 and the aura / passive calcs) that read a combo by hard points */
function comboFormulas(row: TsvRow): { calc: string; groups: { name: string; level: number }[][] }[] {
  const out: { calc: string; groups: { name: string; level: number }[][] }[] = [];
  for (const column of ['calc1', 'calc2', 'calc3', 'calc4', 'calc5', 'calc6']) {
    if (!row.has(column)) continue;
    const calc = row.str(column);
    const groups = readComboFormula(calc);
    if (groups !== null) out.push({ calc: `${column}: ${calc}`, groups });
  }
  return out;
}

/**
 * "Bone Spear, Spirit, Wave, Prison, Mastery: %+d%% Maximum Damage per Level" (Corpse Explosion), "Zeal, Crucify,
 * Vengeance, Judgement,\nHoly Rain, Trinity: …" (Sanctuary, two lines): the skill names before the colon, a part that is
 * no skill name alone taking the first name's leading words ("Spirit" → "Bone Spirit"). Null unless every part
 * resolves.
 */
export function splitSynergyList(reading: string, resolves: (name: string) => boolean): { names: string[]; text: string } | null {
  const joined = reading.split('\n').join(' ').replace(/\s+/g, ' ').trim();
  const match = /^([^:]+):\s*(.+)$/.exec(joined);
  if (match === null) return null;
  const parts = match[1]
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  const first = parts.at(0);
  if (first === undefined) return null;
  const prefix = first.split(' ').slice(0, -1).join(' ');
  const names: string[] = [];
  for (const part of parts) {
    if (resolves(part)) names.push(part);
    else if (prefix !== '' && resolves(`${prefix} ${part}`)) names.push(`${prefix} ${part}`);
    else return null;
  }
  return { names, text: match[2] };
}

function readSynergies(
  desc: TsvRow,
  info: SkillRowInfo,
  strings: ReadonlyMap<string, string>,
  idsByName: ReadonlyMap<string, SkillRowInfo[]>,
  warnings: string[]
): { synergies: SkillSynergy[]; comboBonuses: SkillComboBonus[]; notes: string[] } {
  const synergies: SkillSynergy[] = [];
  const comboBonuses: SkillComboBonus[] = [];
  const notes: string[] = [];
  const params = (n: number) => (info.row.has(`Param${String(n)}`) ? info.row.num(`Param${String(n)}`) : 0);
  // Synergy and combo names are class skills: an item skill (Fist of the Heavens Weapon Damage) lists "Holy Bolt", the
  // class skill its formulas read, not the item skill of that name (Holy Bolt Weapon Damage); same class first
  const findId = (name: string) => {
    const matches = idsByName.get(name.toLowerCase()) ?? [];
    return (
      matches.find((match) => match.cls === info.cls && match.cls !== '') ??
      matches.find((match) => match.cls !== '') ??
      matches.at(0)
    )?.id;
  };
  const synergy = (name: string, text: string | undefined): SkillSynergy => {
    const entry: SkillSynergy = { name };
    const id = findId(name);
    if (id !== undefined && id !== name) entry.id = id;
    if (text !== undefined && text !== '') entry.text = text;
    return entry;
  };
  const comboSkill = (name: string): SkillComboSkill => {
    const comboId = findId(name);
    return comboId === undefined ? { name } : { name, id: comboId };
  };
  for (let i = 1; i <= DSC3_LINES; i++) {
    const n = String(i);
    if (!desc.has(`dsc3texta${n}`)) break;
    const textKey = desc.str(`dsc3texta${n}`);
    if (textKey === '' || textKey === SYNERGY_HEADER) continue;
    // Line function 0 / blank: the game shows nothing (ESR's Skeleton Mastery keeps an orphan "Magi, Skeleton King")
    const type = desc.has(`dsc3line${n}`) ? Number(desc.str(`dsc3line${n}`)) : null;
    if (type === 0) continue;
    const format = strings.get(textKey);
    if (format === undefined) {
      warnings.push(`skilldetails: skill "${info.id}" dsc3 string "${textKey}" not in the strings`);
      continue;
    }
    const nameKey = desc.str(`dsc3textb${n}`);
    const textB = nameKey === '' ? undefined : strings.get(nameKey);
    // The old synergy layouts: texta is the skill name, textb the bonus ("Fists of Fire: +15% All Damage per Level",
    // "Lycanthropy: +1 Second per Level", "Inner Sight" + ": +0.20 Seconds per Level")
    if (type === 63 || type === 67 || type === 25) {
      const value = evalSimpleCalc(desc.str(`dsc3calca${n}`), params);
      const bonus = (textB ?? '').trim();
      const text =
        type === 25 ? bonus.replace(/^:\s*/, '') : `${plusValue(value)}${type === 63 ? '%' : ''}${bonus === '' ? '' : ` ${bonus}`}`;
      synergies.push(synergy(format.trim(), text));
      continue;
    }
    const calcs = [desc.str(`dsc3calca${n}`), desc.str(`dsc3calcb${n}`)];
    const values = calcs.map((calc) => (calc === '' ? null : evalSimpleCalc(calc, params)));
    // Type 79 prints calca / calcb (Hex: Bane's "Eldritch Blast: Hex Duration +%d seconds per level", par9 / 25 frames)
    const lineValues = (): (number | null)[] => {
      if (type !== 79) return values;
      const [a = null, b = null] = values;
      return [a === null || b === null || b === 0 ? null : a / b];
    };
    if (textB !== undefined && format.includes('%s')) {
      const entry = synergy(textB.trim(), undefined);
      const text = fillSynergyText(format.replace(/^%s:\s*/, ''), entry.name, lineValues());
      if (text !== '') entry.text = text;
      synergies.push(entry);
      continue;
    }
    // A bare skill name (line 18 lists without a bonus) is a synergy too
    const plain = format.trim();
    const id = findId(plain);
    if (id !== undefined && nameKey === '') {
      synergies.push(id === plain ? { name: plain } : { name: plain, id });
      continue;
    }
    // "A, B, C: +N% bonus" lists several synergies with one bonus (Zeal, Corpse Explosion, Sanctuary)
    if (placeholderCount(plain) > 0) {
      const list = splitSynergyList(bottomUp(plain), (name) => findId(name) !== undefined);
      if (list !== null) {
        const text = fillSynergyText(list.text, '', lineValues());
        for (const name of list.names) synergies.push(synergy(name, text));
      }
      continue;
    }
    const reading = bottomUp(plain.replace(/%%/g, '%'));
    // A one-line "Skill: bonus" text is a synergy written out (Dance of Death's "Spearstorm: +0.5% Chance to Deal …")
    const written = /^([^:\n]+): (.+)$/.exec(reading);
    if (written !== null && findId(written[1]) !== undefined) {
      synergies.push(synergy(written[1], written[2]));
      continue;
    }
    const { combos, rest } = splitComboBonuses(reading);
    if (rest.length > 0) notes.push(rest.join('\n'));
    for (const combo of combos) {
      if (combo.text.length === 0) warnings.push(`skilldetails: skill "${info.id}" combo bonus "${combo.condition}" has no text`);
      const bonus: SkillComboBonus = {
        condition: combo.condition,
        skills: combo.names.flatMap((name) => (COMBO_GROUPS[name] ?? [name]).map(comboSkill)),
        level: combo.level,
        text: combo.text,
      };
      // A name that is no skill ("Any Finishing Move"): the formula that tests the own skill by exact hard points says
      // what the game checks
      if (bonus.skills.some((skill) => skill.id === undefined)) {
        const formula = comboFormulas(info.row).find((entry) =>
          entry.groups.some((group) => group.some((factor) => factor.name === info.id))
        );
        if (formula !== undefined)
          bonus.formula = { calc: formula.calc, anyOf: formula.groups.map((group) => group.map((factor) => comboSkill(factor.name))) };
      }
      comboBonuses.push(bonus);
    }
  }
  return { synergies, comboBonuses, notes };
}

/** The items that may grant skills: uniqueitems.txt (prop1..12), setitems.txt (prop1..9, aprop1..5 a/b), runes.txt. */
export function readGrantSources(input: {
  uniqueitems: TsvTable;
  setitems: TsvTable;
  runes: readonly RuneRecipeRow[];
  strings: ReadonlyMap<string, string>;
  /** misc.txt codes of runes: a runes.txt recipe with one is a runeword, other recipes are gemwords */
  isRune: (code: string) => boolean;
}): ItemGrantSource[] {
  const sources: ItemGrantSource[] = [];
  const disabled = (row: TsvRow) => row.has('disabled') && row.str('disabled') === '1';
  const own = { code: 'prop', param: 'par', min: 'min', max: 'max' } as const;
  const partial = { code: 'aprop', param: 'apar', min: 'amin', max: 'amax' } as const;
  for (const row of input.uniqueitems.rows) {
    const index = row.str('index');
    if (index === '' || disabled(row)) continue;
    const mods = readMods(row, 12, (i, part) => `${own[part]}${String(i)}`);
    sources.push({ kind: 'unique', name: resolveName(input.strings, index, index), mods });
  }
  for (const row of input.setitems.rows) {
    const index = row.str('index');
    if (index === '') continue;
    const mods = readMods(row, 9, (i, part) => `${own[part]}${String(i)}`);
    const partialMods = ['a', 'b'].flatMap((side) => readMods(row, 5, (i, part) => `${partial[part]}${String(i)}${side}`));
    sources.push({ kind: 'set', name: resolveName(input.strings, index, index), mods, partialMods });
  }
  for (const recipe of input.runes) {
    if (recipe.key === '') continue;
    const name = resolveName(input.strings, recipe.key, '');
    if (name === '') continue;
    sources.push({ kind: recipe.codes.some((code) => input.isRune(code)) ? 'runeword' : 'gemword', name, mods: recipe.mods });
  }
  return sources;
}
