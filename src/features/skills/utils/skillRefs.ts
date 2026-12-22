/**
 * Skill names inside item property lines ("+3 to Fire Ball (Sorceress Only)", "Level 15 Fanaticism Aura When
 * Equipped", "10% Chance to Cast Level 5 Frost Nova on Striking", "Level 3 Teleport (20/20 Charges)"): which known
 * template a line matches, which skill it names and the level it gives. Only whole lines of these templates are read,
 * never skill names in other prose. See docs/features/SKILLS.md ("Skill peek on item lines").
 */
import type {
  ClassCode,
  SkillDetail,
  SkillDetailsBundle,
  SkillGrant,
  SkillGrantHow,
  SkillGrantItemKind,
  SkillHint,
} from '@/features/game-data/engine/schema';
import { normaliseItemName } from '@/core/utils/itemName';
import { GAME_LEVEL_CAP } from '@/features/game-data/constants/levelCap';
import type { SkillRef, SkillRefKind } from './skillRefData';

export type { SkillRef, SkillRefKind } from './skillRefData';

// Copies of skills.ts / skillLevels.ts values (skillRefs.test.ts checks they match): importing those modules would
// pull the skill calculator into every item page's chunk, and the lines need none of it.
/** skills.ts SKILLS_ROUTE */
export const ROUTE = 'skills';
/** skills.ts SKILLS_URL_PARAMS.SKILL / .LEVEL */
export const SKILL_PARAM = 'skill';
export const LEVEL_PARAM = 'lvl';
/** skillLevels.ts DEFAULT_SKILL_LEVEL / MAX_LEVEL (the game's level cap, a constants module of its own) */
export const PAGE_DEFAULT_LEVEL = 20;
export const LEVEL_CAP = GAME_LEVEL_CAP;

function clampLevel(level: number): number {
  return Math.min(LEVEL_CAP, Math.max(1, Math.trunc(level)));
}

export const CLASS_NAMES: Readonly<Record<ClassCode, string>> = {
  ama: 'Amazon',
  sor: 'Sorceress',
  nec: 'Necromancer',
  pal: 'Paladin',
  bar: 'Barbarian',
  dru: 'Druid',
  ass: 'Assassin',
  war: 'Warlock',
};

const CLASS_BY_NAME: ReadonlyMap<string, ClassCode> = new Map(
  Object.entries(CLASS_NAMES).map(([code, name]) => [name.toLowerCase(), code as ClassCode])
);

/** The chance-to-cast events as the item lines word them (lower case) → the property that grants them */
const EVENTS: Readonly<Partial<Record<string, SkillGrantHow>>> = {
  'on striking': 'hit-skill',
  'on melee attack': 'att-skill',
  'on attack': 'att-skill',
  'on ranged attack': 'rangedatt-skill',
  'when struck': 'gethit-skill',
  'when you kill an enemy': 'kill-skill',
  'when you die': 'death-skill',
  'on casting a skill': 'cast-skill',
  'when taking damage': 'takedmg-skill',
  'when you level up': 'levelup-skill',
  'when you level-up': 'levelup-skill',
};

const PLUS_HOWS: ReadonlySet<SkillGrantHow> = new Set(['skill', 'oskill']);

/** A level or a rolled range: "15", "(10 to 20)" */
const LEVEL = String.raw`(\d+|\(\d+ to \d+\))`;
/** Footnote marks some HTM lines end with ("…on Striking***") */
const MARKS = String.raw`\**`;
const EVENT_PATTERN = Object.keys(EVENTS).join('|');

// `d`: group indices place the anchor on the name. Every pattern matches the whole line.
const CHANCE = new RegExp(String.raw`^(\d+)% chance to cast level (\d+) (.+?) (${EVENT_PATTERN})${MARKS}$`, 'id');
const AURA = new RegExp(String.raw`^level ${LEVEL} (.+?) aura when equipped${MARKS}$`, 'id');
const CHARGES = new RegExp(String.raw`^level (\d+) (.+?) \((\d+)/(\d+) charges\)${MARKS}$`, 'id');
const PLUS = new RegExp(String.raw`^\+${LEVEL} to (.+?)(?: \((?:all classes|([a-z]+) only)\))?${MARKS}$`, 'id');

/** Lines too long to be one of the templates are skipped without running the patterns */
const MAX_LINE_LENGTH = 160;

/**
 * The chance a cube property is added with, as the enhance bundle appends it to its own line ("… on Striking (25%
 * chance)"): matched without it, kept in the text after the name
 */
const ADDED_CHANCE = /^(.+) \(\d+% chance\)$/i;

/** A stat value: "+20", "-3", "(10 to 20)" */
const STAT_VALUE = String.raw`[+-]?(?:\d+|\(\d+ to \d+\))`;

/**
 * Skill-specific stat lines (itemtext.json strings and the HTM pages' item strings) that name one skill: whole lines,
 * the name in the one group, linked to that exact skill id (`mention`, no level). A short curated list, never prose
 * matching (skillRefs.test.ts checks every id and name against skilldetails.json); docs/features/SKILLS.md.
 */
export const STAT_MENTIONS: readonly { readonly id: string; readonly pattern: RegExp }[] = (
  [
    { id: 'Twister', text: String.raw`increase (twister) count by ${STAT_VALUE}%` },
    { id: 'Blade Nova', text: String.raw`increase the bonuses granted by (blade nova) by ${STAT_VALUE}%` },
    { id: 'Hatchet Flurry', text: String.raw`${STAT_VALUE} (hatchet flurry) axes` },
    // ESR 3.4 wording (string ModStr5b; "Melee Attacks and Base Smite Damage" before)
    { id: 'Smite', text: String.raw`melee swings and base (smite) damage ${STAT_VALUE}` },
    { id: 'Raise Skeletal Mage', text: String.raw`increase the (raise skeletal mage)'s spell level by ${STAT_VALUE}` },
    { id: 'Cataclysm', text: String.raw`increase (cataclysm)'s total damage and cooldown by ${STAT_VALUE}%` },
    // ESR 3.4 wording ("additional minimum and maximum targets" before)
    { id: 'Strafe', text: String.raw`adds ${STAT_VALUE} additional targets to (strafe)` },
    { id: 'Strafe', text: String.raw`converts ${STAT_VALUE}% of the physical damage dealt by (strafe) to magic damage` },
    { id: 'Bone Armor', text: String.raw`bonuses are based on your current (bone armor) level` },
    { id: 'Shout of the Ancients', text: String.raw`bonuses are based on your current (shout of the ancients) level` },
  ] as const
).map(({ id, text }) => ({ id, pattern: new RegExp(String.raw`^${text}${MARKS}$`, 'id') }));

export interface SkillRefIndex {
  /** Lower-case skill name → every skill with that name (several for "Amplify Damage", "Empowered Enchant", …) */
  readonly byName: ReadonlyMap<string, readonly SkillDetail[]>;
  readonly byId: ReadonlyMap<string, SkillDetail>;
  /** `<kind>:<normalised name>` → the SkillDetailsBundle.items indexes of that item */
  readonly items: ReadonlyMap<string, ReadonlySet<number>>;
  /** Names more than one skill carries (the peek shows the id suffix then) */
  readonly duplicates: ReadonlySet<string>;
}

/**
 * The exact skills the line's item properties name (`SkillHint`: id + property), when the renderer knows them (an
 * affix's mods, an enhance outcome's mods, a set's set-wide bonuses): a same-name line links the hinted skill
 */
export type SkillRefHints = readonly SkillHint[];

/** The item a line belongs to, when the renderer knows it: picks between same-name skills by what the item grants */
export interface SkillRefItem {
  readonly kind: SkillGrantItemKind;
  readonly name: string;
}

export interface SkillRefSegment {
  readonly text: string;
  /** Set on the skill name of a matched line */
  readonly ref?: SkillRef;
}

function itemKey(kind: SkillGrantItemKind, name: string): string {
  return `${kind}:${normaliseItemName(name)}`;
}

export function buildSkillRefIndex(bundle: SkillDetailsBundle): SkillRefIndex {
  const byName = new Map<string, SkillDetail[]>();
  for (const skill of bundle.skills) {
    const key = skill.name.toLowerCase();
    const list = byName.get(key);
    if (list === undefined) byName.set(key, [skill]);
    else list.push(skill);
  }
  const items = new Map<string, Set<number>>();
  bundle.items.forEach((item, i) => {
    const key = itemKey(item.kind, item.name);
    const set = items.get(key);
    if (set === undefined) items.set(key, new Set([i]));
    else set.add(i);
  });
  return {
    byName,
    byId: new Map(bundle.skills.map((skill) => [skill.id, skill])),
    items,
    duplicates: new Set([...byName.values()].filter((list) => list.length > 1).flatMap((list) => list.map((skill) => skill.name))),
  };
}

function parseLevel(text: string): [number, number] {
  const range = /^\((\d+) to (\d+)\)$/.exec(text);
  if (range === null) return [Number(text), Number(text)];
  return [Number(range[1]), Number(range[2])];
}

function grantLevelRange(grant: SkillGrant): readonly [number, number] {
  return typeof grant.level === 'number' ? [grant.level, grant.level] : grant.level;
}

interface Template {
  readonly kind: SkillRefKind;
  /** The name's position in the line */
  readonly start: number;
  readonly end: number;
  readonly name: string;
  readonly level: [number, number];
  readonly hows: ReadonlySet<SkillGrantHow>;
  readonly chance?: number;
  readonly charges?: number;
  readonly event?: string;
  /** plus: the class of "(Sorceress Only)"; undefined for "(All Classes)" or no class */
  readonly classHint?: ClassCode | null;
}

function nameAt(match: RegExpExecArray, group: number): { name: string; start: number; end: number } | null {
  // Every pattern has the `d` flag; a group that did not take part has no position
  const position: [number, number] | undefined = match.indices?.[group];
  if (position === undefined) return null;
  return { name: match[group], start: position[0], end: position[1] };
}

/** An optional group's text: undefined when it did not take part (the array type does not say so) */
function optionalGroup(match: RegExpExecArray, group: number): string | undefined {
  return match.indices?.[group] === undefined ? undefined : match[group];
}

/** The template a line matches, or null */
function matchTemplate(line: string): Template | null {
  const chance = CHANCE.exec(line);
  if (chance !== null) {
    const name = nameAt(chance, 3);
    const event = chance[4].toLowerCase();
    const how = EVENTS[event];
    if (name === null || how === undefined) return null;
    const level = Number(chance[2]);
    return { kind: 'chance', ...name, level: [level, level], hows: new Set([how]), chance: Number(chance[1]), event };
  }
  const aura = AURA.exec(line);
  if (aura !== null) {
    const name = nameAt(aura, 2);
    return name === null ? null : { kind: 'aura', ...name, level: parseLevel(aura[1]), hows: new Set(['aura']) };
  }
  const charges = CHARGES.exec(line);
  if (charges !== null) {
    const name = nameAt(charges, 2);
    const level = Number(charges[1]);
    return name === null
      ? null
      : { kind: 'charges', ...name, level: [level, level], hows: new Set(['charged']), charges: Number(charges[4]) };
  }
  const plus = PLUS.exec(line);
  if (plus !== null) {
    const name = nameAt(plus, 2);
    const hint = optionalGroup(plus, 3)?.toLowerCase();
    // "(Class Specific Only)" and other non-class words make the hint unknown: no link
    const classHint = hint === undefined ? undefined : (CLASS_BY_NAME.get(hint) ?? null);
    return name === null ? null : { kind: 'plus', ...name, level: parseLevel(plus[1]), hows: PLUS_HOWS, classHint };
  }
  return null;
}

/** Does a grant fit the line: the same property; for levels, chance and charges lines also the same numbers */
function grantFits(grant: SkillGrant, template: Template): boolean {
  if (!template.hows.has(grant.how)) return false;
  // "+N to X (All Classes)" lines sum an item's oskill and skill levels, so the level tells nothing
  if (template.kind === 'plus') return true;
  const [min, max] = grantLevelRange(grant);
  if (min !== template.level[0] || max !== template.level[1]) return false;
  if (template.chance !== undefined && grant.chance !== template.chance) return false;
  return true;
}

/**
 * The skill a template names. The name must equal a skill's name (case-insensitive). Same-name skills: a "(Class
 * Only)" hint keeps that class's skill; then the one skill the line's properties name exactly (`hints`, with the
 * line's property); then the one skill the line's item grants that way; then the one skill any item grants that way at
 * that level (and chance). Anything still ambiguous resolves to null (no link).
 */
function resolveSkill(
  template: Template,
  index: SkillRefIndex,
  item: SkillRefItem | undefined,
  hints: SkillRefHints | undefined
): SkillDetail | null {
  let candidates = index.byName.get(template.name.toLowerCase()) ?? [];
  if (template.classHint === null) return null;
  if (template.classHint !== undefined) {
    const hint = template.classHint;
    candidates = candidates.filter((skill) => skill.cls === hint);
  }
  if (candidates.length <= 1) return candidates.at(0) ?? null;
  if (hints !== undefined && hints.length > 0) {
    const hinted = candidates.filter((skill) => hints.some((hint) => hint.id === skill.id && template.hows.has(hint.how)));
    if (hinted.length === 1) return hinted[0] ?? null;
    if (hinted.length > 1) return null;
  }
  const itemIds = item === undefined ? undefined : index.items.get(itemKey(item.kind, item.name));
  if (itemIds !== undefined) {
    const granted = candidates.filter((skill) => skill.grantedBy?.some((grant) => itemIds.has(grant.item) && template.hows.has(grant.how)));
    if (granted.length === 1) return granted[0] ?? null;
    if (granted.length > 1) return null;
  }
  const fitting = candidates.filter((skill) => skill.grantedBy?.some((grant) => grantFits(grant, template)) === true);
  return fitting.length === 1 ? (fitting[0] ?? null) : null;
}

/** The line split around [start, end), the middle segment carrying the reference */
function splitAt(line: string, start: number, end: number, ref: SkillRef): SkillRefSegment[] {
  const segments: SkillRefSegment[] = [];
  if (start > 0) segments.push({ text: line.slice(0, start) });
  segments.push({ text: line.slice(start, end), ref });
  if (end < line.length) segments.push({ text: line.slice(end) });
  return segments;
}

/** A curated skill-specific stat line ("Increase Twister Count by +20%"): its skill name as a mention */
function findStatMention(line: string, index: SkillRefIndex): SkillRefSegment[] | null {
  for (const { id, pattern } of STAT_MENTIONS) {
    const match = pattern.exec(line);
    if (match === null) continue;
    const name = nameAt(match, 1);
    const skill = index.byId.get(id);
    if (name === null || skill?.name.toLowerCase() !== name.name.toLowerCase()) return null;
    return splitAt(line, name.start, name.end, { id, kind: 'mention', level: [1, 1] });
  }
  return null;
}

/**
 * A line split around the skill name it names, or null when it is not a skill property line (or the skill cannot be
 * told apart): ["10% Chance to Cast Level 5 ", { "Frost Nova", ref }, " on Striking"]. `item` is the line's item,
 * `hints` the exact skills its properties name. A curated skill-specific stat line links its skill as a mention.
 */
export function findSkillRefs(line: string, index: SkillRefIndex, item?: SkillRefItem, hints?: SkillRefHints): SkillRefSegment[] | null {
  if (line.length > MAX_LINE_LENGTH) return null;
  const first = line.charAt(0);
  if (first !== '+' && first !== 'L' && first !== 'l' && !(first >= '0' && first <= '9')) return findStatMention(line, index);
  // An enhance line's "(25% chance)" (the property's own chance) is not part of the template
  const template = matchTemplate(ADDED_CHANCE.exec(line)?.[1] ?? line);
  // A level-0 line ("Level 0 aura when equipped") has no level to show values at
  if (template === null) return findStatMention(line, index);
  if (template.level[1] < 1) return null;
  const skill = resolveSkill(template, index, item, hints);
  if (skill === null) return null;
  const ref: SkillRef = {
    id: skill.id,
    kind: template.kind,
    level: template.level,
    ...(template.chance === undefined ? {} : { chance: template.chance }),
    ...(template.charges === undefined ? {} : { charges: template.charges }),
    ...(template.event === undefined ? {} : { event: template.event }),
  };
  return splitAt(line, template.start, template.end, ref);
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/**
 * Text split around the names of the given skills only (a weapon mastery effect sentence and the skills that effect
 * lists): every whole-word, case-sensitive occurrence, the longest name first; the names link as mentions. Nothing
 * else in the text is matched.
 */
export function findSkillMentions(text: string, skills: readonly { readonly id: string; readonly name: string }[]): SkillRefSegment[] {
  const named = skills.filter((skill) => skill.name !== '');
  if (named.length === 0) return [{ text }];
  const idByName = new Map(named.map((skill) => [skill.name, skill.id]));
  const names = [...idByName.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
  const pattern = new RegExp(String.raw`(?<![\p{L}\p{N}'’])(?:${names.join('|')})(?![\p{L}\p{N}])`, 'gu');
  const segments: SkillRefSegment[] = [];
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const id = idByName.get(match[0]);
    if (id === undefined) continue;
    if (match.index > at) segments.push({ text: text.slice(at, match.index) });
    segments.push({ text: match[0], ref: { id, kind: 'mention', level: [1, 1] } });
    at = match.index + match[0].length;
  }
  if (at < text.length) segments.push({ text: text.slice(at) });
  return segments;
}

function levelText([min, max]: readonly [number, number]): string {
  return min === max ? String(min) : `${String(min)}-${String(max)}`;
}

/** What the line gives, in the peek's words: "Level 15 aura when equipped", "+3 skill levels", …; '' for a mention */
export function skillRefText(ref: SkillRef): string {
  const level = levelText(ref.level);
  switch (ref.kind) {
    case 'plus':
      return `+${level} skill ${ref.level[1] === 1 ? 'level' : 'levels'}`;
    case 'aura':
      return `Level ${level} aura when equipped`;
    case 'charges':
      return `Level ${level}, ${String(ref.charges ?? 0)} charges`;
    case 'chance':
      return `${String(ref.chance ?? 0)}% chance to cast level ${level} ${ref.event ?? ''}`.trimEnd();
    case 'level':
      return `Level ${level}`;
    case 'mention':
      return '';
  }
}

export interface SkillRefLevel {
  /** The level the peek evaluates the skill at */
  readonly level: number;
  /** What that level is ("At level 20 (the roll's maximum)") */
  readonly label: string;
  /** The Skills page's `lvl`; null keeps the page default */
  readonly urlLevel: number | null;
}

/**
 * The level the peek shows values at: the item's level (a range's maximum). A +levels line adds to the character's
 * own points, so a class skill is shown at the Skills page default (20) and says so; an item skill (no hard points,
 * no class) at the +levels this item alone gives.
 */
export function skillRefLevel(ref: SkillRef, skill: Pick<SkillDetail, 'cls'>): SkillRefLevel {
  const max = clampLevel(ref.level[1]);
  const ranged = ref.level[0] !== ref.level[1];
  // A skill named in text gives no level: the Skills page default, for reference
  if (ref.kind === 'mention') {
    return { level: PAGE_DEFAULT_LEVEL, label: `At level ${String(PAGE_DEFAULT_LEVEL)} for reference`, urlLevel: null };
  }
  // A level shown on the page (a mercenary's bands, a character's skill): the highest of them
  if (ref.kind === 'level') {
    return { level: max, label: `At level ${String(max)}${ranged ? ' (the highest shown)' : ''}`, urlLevel: max };
  }
  if (ref.kind !== 'plus') {
    return { level: max, label: `At level ${String(max)}${ranged ? ' (the roll’s maximum)' : ''}`, urlLevel: max };
  }
  if (skill.cls === null) {
    return { level: max, label: `At level ${String(max)} (this item alone${ranged ? ', its maximum roll' : ''})`, urlLevel: max };
  }
  return {
    level: PAGE_DEFAULT_LEVEL,
    label: `At level ${String(PAGE_DEFAULT_LEVEL)} for reference (the +levels add to your own points)`,
    urlLevel: null,
  };
}

/** The Skills page focused on the skill (`?skill=<id>`, the page opens its class and tab) at a level */
export function skillRefUrl(skill: Pick<SkillDetail, 'id'>, level: number | null): string {
  const params = new URLSearchParams({ [SKILL_PARAM]: skill.id });
  if (level !== null && level !== PAGE_DEFAULT_LEVEL) params.set(LEVEL_PARAM, String(level));
  return `/${ROUTE}?${params.toString()}`;
}

/**
 * The reference of a skill named by id outside an item line (a mercenary's skill, a character's skill, a buff): at the
 * level shown (`level`: one level or the [min, max] of several, e.g. a mercenary's bands) with the hard points the page
 * counts (`hardPoints`; omitted: the skill's default, the level up to its cap), or a mention without a level
 */
export function namedSkillRef(id: string, level?: number | readonly [number, number], hardPoints?: number): SkillRef {
  if (level === undefined) return { id, kind: 'mention', level: [1, 1] };
  const [min, max] = typeof level === 'number' ? [level, level] : level;
  if (!(max >= 1)) return { id, kind: 'mention', level: [1, 1] };
  const hard = hardPoints === undefined ? {} : { hardPoints: Math.max(0, Math.trunc(hardPoints)) };
  return { id, kind: 'level', level: [clampLevel(Math.max(1, min)), clampLevel(max)], ...hard };
}

/**
 * The hard points the peek evaluates a reference with: item grants (aura, charges, chance to cast) give levels, never
 * hard points (0); a named skill's level uses the hard points it carries (a character's own points; omitted: the
 * default); a +levels line or a mention shows a maxed skill (undefined: the calculator's default, the level up to the
 * skill's hard-point cap)
 */
export function skillRefHardPoints(ref: SkillRef): number | undefined {
  switch (ref.kind) {
    case 'plus':
    case 'mention':
      return undefined;
    case 'level':
      return ref.hardPoints;
    case 'aura':
    case 'charges':
    case 'chance':
      return 0;
  }
}

/**
 * An output text with its details in parentheses ("The same item (Level 10 Blessed Aim Aura When Equipped)", "The
 * same item (mercenary only, +10 to Molten Focus, +10 to Glacial Focus)"): the head and the details, each detail a
 * possible item line; null for any other text (alternatives joined with " / " too)
 */
export function splitOutputDetails(text: string): { readonly head: string; readonly details: readonly string[] } | null {
  if (text.includes(' / ')) return null;
  const match = /^(.+?) \((.+)\)$/.exec(text);
  if (match === null) return null;
  return { head: match[1], details: match[2].split(', ') };
}
