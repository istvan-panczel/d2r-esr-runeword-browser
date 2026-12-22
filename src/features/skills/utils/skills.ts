/**
 * Pure helpers of the Skills page: the view model (skills.json trees + skilldetails.json), the URL state, search,
 * the "Granted by" texts and the item page links. See docs/features/SKILLS.md.
 */
import type {
  SkillDetail,
  SkillDetailsBundle,
  SkillGrant,
  SkillGrantItem,
  SkillItemPower,
  SkillMercenary,
  SkillRandomGrant,
  SkillsBundle,
} from '@/features/game-data/engine/schema';
import { mercenaryHref } from '@/features/game-data/engine/mercenaryLinks';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';
import { FILTER_URL_PARAM_KEYS } from '@/core/utils/filterUrlParams';
import { normaliseItemName } from '@/core/utils/itemName';
import { parseSearchTerms } from '@/core/utils/searchTerms';
import { DEFAULT_CHAR_LEVEL, DEFAULT_SKILL_LEVEL, formatSynergyParam, parseLevelParam, parseSynergyParam } from './skillLevels';

export const SKILLS_ROUTE = 'skills';
/** `class` value of the item skills view */
export const ITEM_SKILLS = 'items';
export const SKILL_ROWS = 6;
export const SKILL_COLUMNS = 3;

export const SKILLS_URL_PARAMS = {
  CLASS: 'class',
  TAB: 'tab',
  SKILL: 'skill',
  SEARCH: FILTER_URL_PARAM_KEYS.SEARCH,
  LEVEL: 'lvl',
  CHAR_LEVEL: 'clvl',
  SYNERGY: 'syn',
} as const;

export interface SkillsState {
  /** Class code or ITEM_SKILLS */
  readonly view: string;
  /** Skill tab (1..3) shown on narrow screens */
  readonly tab: number;
  /** Selected skill id, null when none */
  readonly skill: string | null;
  readonly search: string;
  /** The calculator's skill level (1..110, default 20) */
  readonly level: number;
  /** The calculator's character level (1..110, default 110) */
  readonly charLevel: number;
  /** Synergy hard points: 'max', or points per synergy of the selected skill in its listed order */
  readonly synergy: 'max' | readonly number[];
}

/** The calculator part of SkillsState at its defaults (omitted from the URL) */
export const DEFAULT_LEVEL_STATE = { level: DEFAULT_SKILL_LEVEL, charLevel: DEFAULT_CHAR_LEVEL, synergy: [] } as const satisfies Pick<
  SkillsState,
  'level' | 'charLevel' | 'synergy'
>;

export interface SkillCell {
  readonly detail: SkillDetail;
  readonly row: number;
  readonly col: number;
}

export interface SkillTabView {
  readonly page: number;
  readonly name: string;
  readonly cells: readonly SkillCell[];
}

export interface SkillClassView {
  readonly code: string;
  readonly name: string;
  readonly tabs: readonly SkillTabView[];
}

export interface SkillsView {
  readonly classes: readonly SkillClassView[];
  /** Class-less skills items (and the other grant sources) give, by name */
  readonly itemSkills: readonly SkillDetail[];
  /** Skills every character has (Kick, Throw, Unsummon), by name */
  readonly basicSkills: readonly SkillDetail[];
  /** The hirelings' own copies of class skills, by name */
  readonly mercenarySkills: readonly SkillDetail[];
  /** The skills ESR's skill information page describes (`infoPage`), in the page's order (`infoPageOrder`) */
  readonly infoPageSkills: readonly SkillDetail[];
  /** Random skill properties (one skill of a class tree) */
  readonly randomGrants: readonly SkillRandomGrant[];
  /** Hidden item powers by id (SkillDetail.modifiedBy) */
  readonly powers: ReadonlyMap<string, SkillItemPower>;
  /** The forms a "human" skill is not usable in (SkillDetailsBundle.restrictedForms) */
  readonly restrictedForms: readonly string[];
  readonly byId: ReadonlyMap<string, SkillDetail>;
  readonly items: readonly SkillGrantItem[];
  /** Class code → display name */
  readonly classNames: ReadonlyMap<string, string>;
}

/**
 * Joins the trees (layout) with the details. A tree skill without a detail row is left out (the bundles are generated
 * together, so this only happens with a stale cache).
 */
export function buildSkillsView(trees: SkillsBundle, details: SkillDetailsBundle): SkillsView {
  const byId = new Map(details.skills.map((skill) => [skill.id, skill]));
  const classes = trees.classes.map((cls): SkillClassView => ({
    code: cls.code,
    name: cls.name,
    tabs: cls.tabs.map((tab) => ({
      page: tab.page,
      name: tab.name,
      cells: tab.skills.flatMap((skill) => {
        const detail = byId.get(skill.id);
        return detail === undefined ? [] : [{ detail, row: skill.row, col: skill.col }];
      }),
    })),
  }));
  const classLess = (origin: SkillDetail['origin']) =>
    details.skills
      .filter((skill) => skill.cls === null && skill.origin === origin)
      .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'));
  return {
    classes,
    itemSkills: classLess(undefined),
    basicSkills: classLess('basic'),
    mercenarySkills: classLess('mercenary'),
    infoPageSkills: (details.infoPageOrder ?? []).flatMap((id) => {
      const skill = byId.get(id);
      return skill?.infoPage === undefined ? [] : [skill];
    }),
    randomGrants: details.randomGrants ?? [],
    powers: new Map((details.powers ?? []).map((power) => [power.id, power])),
    restrictedForms: details.restrictedForms ?? [],
    byId,
    items: details.items,
    classNames: new Map(trees.classes.map((cls) => [cls.code, cls.name])),
  };
}

/** Every class-less skill of the view (item, basic and mercenary skills) */
export function classLessSkills(view: SkillsView): SkillDetail[] {
  return [...view.itemSkills, ...view.basicSkills, ...view.mercenarySkills];
}

/** The random skill properties that can roll this skill: a class skill's class, or any class */
export function randomGrantsOf(view: SkillsView, detail: Pick<SkillDetail, 'cls'>): SkillRandomGrant[] {
  if (detail.cls === null) return [];
  return view.randomGrants.filter((grant) => grant.cls === 'any' || grant.cls === detail.cls);
}

export function readSkillsState(params: URLSearchParams, view: SkillsView): SkillsState {
  const skillParam = params.get(SKILLS_URL_PARAMS.SKILL);
  const skill = skillParam !== null && view.byId.has(skillParam) ? skillParam : null;
  const detail = skill === null ? undefined : view.byId.get(skill);
  const classParam = params.get(SKILLS_URL_PARAMS.CLASS);
  const known = classParam === ITEM_SKILLS || view.classes.some((cls) => cls.code === classParam);
  // A skill link without a class opens the skill's own class (or the item skills)
  const fallback = detail === undefined ? (view.classes[0]?.code ?? ITEM_SKILLS) : (detail.cls ?? ITEM_SKILLS);
  const tabParam = Number(params.get(SKILLS_URL_PARAMS.TAB));
  const tab = Number.isInteger(tabParam) && tabParam >= 1 && tabParam <= 3 ? tabParam : (detail?.page ?? 1);
  return {
    view: known && classParam !== null ? classParam : fallback,
    tab,
    skill,
    search: params.get(SKILLS_URL_PARAMS.SEARCH) ?? '',
    level: parseLevelParam(params.get(SKILLS_URL_PARAMS.LEVEL), DEFAULT_SKILL_LEVEL),
    charLevel: parseLevelParam(params.get(SKILLS_URL_PARAMS.CHAR_LEVEL), DEFAULT_CHAR_LEVEL),
    synergy: parseSynergyParam(params.get(SKILLS_URL_PARAMS.SYNERGY)),
  };
}

export function encodeSkillsState(state: SkillsState): URLSearchParams {
  const params = new URLSearchParams();
  params.set(SKILLS_URL_PARAMS.CLASS, state.view);
  if (state.tab !== 1) params.set(SKILLS_URL_PARAMS.TAB, String(state.tab));
  if (state.skill !== null) params.set(SKILLS_URL_PARAMS.SKILL, state.skill);
  if (state.search !== '') params.set(SKILLS_URL_PARAMS.SEARCH, state.search);
  if (state.level !== DEFAULT_SKILL_LEVEL) params.set(SKILLS_URL_PARAMS.LEVEL, String(state.level));
  if (state.charLevel !== DEFAULT_CHAR_LEVEL) params.set(SKILLS_URL_PARAMS.CHAR_LEVEL, String(state.charLevel));
  const synergy = formatSynergyParam(state.synergy);
  if (synergy !== null) params.set(SKILLS_URL_PARAMS.SYNERGY, synergy);
  return params;
}

/** The page focused on one skill (class and tab follow from the skill) */
export function skillPageUrl(detail: Pick<SkillDetail, 'id' | 'cls' | 'page'>): string {
  const params = encodeSkillsState({
    view: detail.cls ?? ITEM_SKILLS,
    tab: detail.page ?? 1,
    skill: detail.id,
    search: '',
    ...DEFAULT_LEVEL_STATE,
  });
  return `/${SKILLS_ROUTE}?${params.toString()}`;
}

/** Name search over every class skill and item skill (every word or "quoted phrase" must occur, case-insensitive) */
export function searchSkills(view: SkillsView, search: string): SkillDetail[] {
  const words = parseSearchTerms(search).map(normaliseItemName);
  if (words.length === 0) return [];
  const all = [...view.classes.flatMap((cls) => cls.tabs.flatMap((tab) => tab.cells.map((cell) => cell.detail))), ...classLessSkills(view)];
  return all.filter((skill) => {
    const name = normaliseItemName(skill.name);
    return words.every((word) => name.includes(word));
  });
}

/** How a tile is drawn against the selection: the skill itself, one of its prerequisites, or a skill it unlocks */
export type SkillTileMark = 'selected' | 'prerequisite' | 'dependent' | null;

/**
 * The tile marks of a selection: the selected skill, its prerequisite chain (amber in the UI) and the skills it unlocks
 * directly (sky blue); every tile is unmarked while nothing is selected.
 */
export function selectionMarks(view: SkillsView, selected: string | null): (id: string) => SkillTileMark {
  if (selected === null) return () => null;
  const chain = prerequisiteChain(view, selected);
  return (id) => {
    if (id === selected) return 'selected';
    if (chain.has(id)) return 'prerequisite';
    if (view.byId.get(id)?.reqSkills?.includes(selected) === true) return 'dependent';
    return null;
  };
}

/** The prerequisites of a skill, transitively (the in-game arrows), as ids */
export function prerequisiteChain(view: SkillsView, id: string): Set<string> {
  const chain = new Set<string>();
  const visit = (skillId: string) => {
    for (const req of view.byId.get(skillId)?.reqSkills ?? []) {
      if (chain.has(req)) continue;
      chain.add(req);
      visit(req);
    }
  };
  visit(id);
  return chain;
}

/** A prerequisite line of a skill tab, in grid cell units (cell (col, row) spans col-1..col × row-1..row) */
export interface SkillTreeLink {
  /** `<required skill id>><skill id>` */
  readonly key: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * The tab's prerequisite lines: from the centre of each required skill's cell to the centre of the skill that needs
 * it. A prerequisite outside the tab gets no line (none in ESR 3.3: every prerequisite is in its skill's own tab).
 */
export function prerequisiteLinks(tab: SkillTabView): SkillTreeLink[] {
  const cellOf = new Map(tab.cells.map((cell) => [cell.detail.id, cell]));
  return tab.cells.flatMap((cell) =>
    (cell.detail.reqSkills ?? []).flatMap((req) => {
      const from = cellOf.get(req);
      if (from === undefined) return [];
      return [{ key: `${req}>${cell.detail.id}`, x1: from.col - 0.5, y1: from.row - 0.5, x2: cell.col - 0.5, y2: cell.row - 0.5 }];
    })
  );
}

/** The skills whose prerequisites include this one (directly) */
export function dependents(view: SkillsView, id: string): SkillDetail[] {
  const cls = view.byId.get(id)?.cls ?? null;
  if (cls === null) return [];
  const tree = view.classes.find((entry) => entry.code === cls);
  return (tree?.tabs.flatMap((tab) => tab.cells.map((cell) => cell.detail)) ?? []).filter(
    (skill) => skill.reqSkills?.includes(id) === true
  );
}

export function formatMana(mana: readonly [number, number]): string {
  const [base, perLevel] = mana;
  if (perLevel === 0) return String(base);
  return `${String(base)} (${perLevel > 0 ? '+' : ''}${String(perLevel)} per level)`;
}

function levelText(level: SkillGrant['level']): string {
  return typeof level === 'number' ? String(level) : `${String(level[0])}-${String(level[1])}`;
}

const EVENT_TEXT: Readonly<Partial<Record<SkillGrant['how'], string>>> = {
  'hit-skill': 'on striking',
  'att-skill': 'on attack',
  'rangedatt-skill': 'on ranged attack',
  'gethit-skill': 'when struck',
  'kill-skill': 'when you kill an enemy',
  'death-skill': 'when you die',
  'levelup-skill': 'when you level up',
  'cast-skill': 'when you cast a skill',
  'takedmg-skill': 'when you take damage',
};

const DIFFICULTY_LABELS: Readonly<Record<NonNullable<SkillGrant['merc']>['difficulty'], string>> = {
  normal: 'Normal',
  nightmare: 'Nightmare',
  hell: 'Hell',
};

/** What a grant needs besides the item: set pieces, the full set, an ascendancy tier, a random pool roll */
function grantCondition(grant: SkillGrant): string {
  const parts: string[] = [];
  if (grant.partial === true) parts.push('partial set bonus');
  if (grant.pieces !== undefined) parts.push(`${String(grant.pieces)} set pieces`);
  if (grant.full === true) parts.push('full set');
  if (grant.tier !== undefined) parts.push(`tier ${String(grant.tier)}`);
  if (grant.pool !== undefined) parts.push(`${String(grant.pool)}% of the random pool rolls`);
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

/** How the source grants the skill, in the words of the item tooltips */
export function grantText(grant: SkillGrant): string {
  const level = levelText(grant.level);
  const levels = grant.level === 1 ? 'level' : 'levels';
  const condition = grantCondition(grant);
  switch (grant.how) {
    case 'oskill':
      return `+${level} ${levels} (any class)${condition}`;
    case 'skill':
      return `+${level} ${levels} (class only)${condition}`;
    case 'aura':
      return `Level ${level} aura when equipped${condition}`;
    case 'charged':
      return `Level ${level}, ${String(grant.charges ?? 0)} charges${condition}`;
    case 'mercenary': {
      if (grant.merc === undefined) return `Level ${level}`;
      const { type, difficulty, perLevel } = grant.merc;
      // hireling.txt LvlPerLvl is in 32nds of a level per hireling level
      const growth = perLevel === undefined ? '' : ` · +${String(Math.round((perLevel / 32) * 100) / 100)} per merc level`;
      return `Level ${level} · ${type}, ${DIFFICULTY_LABELS[difficulty]}${growth}`;
    }
    case 'basic':
      return 'Every character has this skill';
    case 'scroll':
      return `Using the item casts level ${level}`;
    default:
      return `${String(grant.chance ?? 0)}% chance to cast level ${level} ${EVENT_TEXT[grant.how] ?? ''}`.replace(/\s+$/, '') + condition;
  }
}

/** A random skill property ("+5 to a random Amazon skill (class only)") */
export function randomGrantText(view: SkillsView, grant: SkillRandomGrant): string {
  const cls = grant.cls === 'any' ? 'class' : (view.classNames.get(grant.cls) ?? grant.cls);
  return `+${levelText(grant.level)} to a random ${cls} skill${grant.how === 'skill' ? ' (class only)' : ''}`;
}

/** Groups of the "Granted by" list, in display order */
export const GRANT_GROUPS = [
  { key: 'use', label: 'Usable skill', hows: ['oskill'] },
  { key: 'levels', label: '+Skill levels', hows: ['skill'] },
  { key: 'aura', label: 'Aura when equipped', hows: ['aura'] },
  { key: 'charges', label: 'Charges', hows: ['charged'] },
  {
    key: 'chance',
    label: 'Chance to cast',
    hows: [
      'hit-skill',
      'att-skill',
      'rangedatt-skill',
      'gethit-skill',
      'kill-skill',
      'death-skill',
      'levelup-skill',
      'cast-skill',
      'takedmg-skill',
    ],
  },
  { key: 'scroll', label: 'Skill scrolls', hows: ['scroll'] },
  { key: 'mercenary', label: 'Mercenaries', hows: ['mercenary'] },
  { key: 'basic', label: 'Every character', hows: ['basic'] },
] as const satisfies readonly { key: string; label: string; hows: readonly SkillGrant['how'][] }[];

export const ITEM_KIND_LABELS: Readonly<Record<SkillGrantItem['kind'], string>> = {
  unique: 'Unique',
  set: 'Set item',
  runeword: 'Runeword',
  gemword: 'Gemword',
  setBonus: 'Set bonus',
  affix: 'Affix',
  cube: 'Cube recipe',
  ascendancy: 'Ascendancy',
  mercenary: 'Mercenary',
  perk: 'Specialization perk',
  scroll: 'Skill scroll',
  basic: 'Basic skill',
};

/**
 * The page of a grant source, focused on its name (`?name=`), or null when no page shows it (basic skills, scrolls).
 * Uniques the HTM mythicals list knows open the Mythicals page (`mythicals` holds normalised names; empty while the
 * HTM data loads, then the Uniques page is used). Cube families link their cube page family or enhance tab.
 */
export function itemPageUrl(item: SkillGrantItem, mythicals: ReadonlySet<string>): string | null {
  const query = new URLSearchParams({ [FILTER_URL_PARAM_KEYS.NAME]: item.name }).toString();
  const search = (path: string, text: string) => `${path}?${new URLSearchParams({ [FILTER_URL_PARAM_KEYS.SEARCH]: text }).toString()}`;
  switch (item.kind) {
    case 'unique':
      return `${mythicals.has(normaliseItemName(item.name)) ? '/mythicals' : '/uniques'}?${query}`;
    case 'set':
    case 'setBonus':
      return `/sets?${query}`;
    case 'runeword':
      return `/runewords?${query}`;
    case 'gemword':
      return `/gemwords?${query}`;
    case 'affix':
      return search('/affixes', `"${item.name}"`);
    case 'cube':
      return item.href ?? null;
    case 'ascendancy':
      return search('/ascendancies', item.name);
    case 'mercenary':
      return mercenaryHref(item.name);
    case 'perk':
      return item.detail === undefined ? null : specializationHref(item.detail, item.name);
    case 'scroll':
    case 'basic':
      return null;
  }
}

/**
 * The class skill whose description a copy shows (`variantOf`: a hireling or item copy shares its skilldesc row, so the
 * text is the class skill's and may not fit the copy: Conduit Hireling's fixed 5 bolts vs "Number of bolts increase with
 * cast rate"); undefined for a skill with its own description.
 */
export function sharedDescriptionSource(view: SkillsView, detail: SkillDetail): SkillDetail | undefined {
  if (detail.variantOf === undefined || detail.description.length === 0) return undefined;
  const source = view.byId.get(detail.variantOf);
  return source !== undefined && source.description.join('\n') === detail.description.join('\n') ? source : undefined;
}

/** Tab name with the class ("Fire (Sorceress)"), or what a class-less skill is ("Item skill", "Mercenary skill") */
export function skillContext(view: SkillsView, detail: SkillDetail): string {
  if (detail.cls === null)
    return detail.origin === 'mercenary' ? 'Mercenary skill' : detail.origin === 'basic' ? 'Every character' : 'Item skill';
  const cls = view.classes.find((entry) => entry.code === detail.cls);
  const tab = cls?.tabs.find((entry) => entry.page === detail.page);
  return [cls?.name, tab === undefined ? undefined : `${tab.name} tab`].filter((part) => part !== undefined).join(' · ');
}

/** Stable React keys for text lists that may repeat a line: the text, plus `#n` from its second occurrence on */
export function keyed<T>(values: readonly T[], keyOf: (value: T) => string): { key: string; value: T }[] {
  const seen = new Map<string, number>();
  return values.map((value) => {
    const base = keyOf(value);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { key: count === 0 ? base : `${base}#${String(count)}`, value };
  });
}

/**
 * The long description as paragraphs: `str long` breaks lines by hand, so a line that starts in lower case continues
 * the sentence above ("…unleash a devastating" / "flurry of arrows…").
 */
export function descriptionParagraphs(lines: readonly string[]): string[] {
  const paragraphs: string[] = [];
  for (const line of lines) {
    const last = paragraphs.length - 1;
    if (last >= 0 && /^[a-z]/.test(line)) paragraphs[last] = `${paragraphs[last] ?? ''} ${line}`;
    else paragraphs.push(line);
  }
  return paragraphs;
}

/**
 * The paragraphs of an item power's text that name the skill (case-insensitive), else all of them: an item with two
 * powers (Faith) explains each in its own paragraph.
 */
export function paragraphsAbout(paragraphs: readonly (readonly string[])[], skillName: string): (readonly string[])[] {
  const name = skillName.toLowerCase();
  const named = paragraphs.filter((paragraph) => paragraph.some((line) => line.toLowerCase().includes(name)));
  return named.length > 0 ? named : [...paragraphs];
}

/** Abbreviations whose full stop does not end a sentence */
const ABBREVIATIONS = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|approx)$/i;

/**
 * The first sentence of a text: up to the first `.`, `!` or `?` outside parentheses that is followed by a space and a
 * capital letter (not after "e.g." and the like); the whole text when there is no such stop.
 */
export function firstSentence(text: string): string {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '(') depth++;
    else if (char === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (char === '.' || char === '!' || char === '?') && /^\s+[A-Z]/.test(text.slice(i + 1))) {
      if (char === '.' && ABBREVIATIONS.test(text.slice(0, i))) continue;
      return text.slice(0, i + 1);
    }
  }
  return text;
}

export interface MercenaryGroup {
  hireling: string;
  /** The hireling on the Mercenaries page */
  href: string;
  subtypes: { label: string; href: string }[];
}

/**
 * A skill's mercenaries grouped by hireling, in page order: "Desert Mercenary" → "Comb – Normal", "Def – Normal"
 * (the page's " - " shown as an en dash), each with its link to the Mercenaries page.
 */
export function mercenaryGroups(mercenaries: readonly SkillMercenary[]): MercenaryGroup[] {
  const groups: MercenaryGroup[] = [];
  for (const { hireling, subtype } of mercenaries) {
    let group = groups.find((entry) => entry.hireling === hireling);
    if (group === undefined) {
      group = { hireling, href: mercenaryHref(hireling), subtypes: [] };
      groups.push(group);
    }
    if (subtype !== '') group.subtypes.push({ label: subtype.replace(/ - /g, ' – '), href: mercenaryHref(hireling, subtype) });
  }
  return groups;
}

/**
 * What tells same-name skills apart ("Empowered Enchant" × 6): the skills.txt id without the shared name at its start
 * or end ("Cold", "Proc", Stormshield Chain Lightning → "Stormshield"), else the whole id; null when the name is unique
 * in the list or equals the id.
 */
export function disambiguation(skill: Pick<SkillDetail, 'id' | 'name'>, duplicateNames: ReadonlySet<string>): string | null {
  if (!duplicateNames.has(skill.name) || skill.id === skill.name) return null;
  const rest = skill.id.startsWith(`${skill.name} `)
    ? skill.id.slice(skill.name.length + 1)
    : skill.id.endsWith(` ${skill.name}`)
      ? skill.id.slice(0, -(skill.name.length + 1))
      : skill.id;
  return rest === '' ? null : rest;
}

/** Names that more than one of the skills carries */
export function duplicateNames(skills: readonly Pick<SkillDetail, 'name'>[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const skill of skills) {
    if (seen.has(skill.name)) duplicates.add(skill.name);
    seen.add(skill.name);
  }
  return duplicates;
}
