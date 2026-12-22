/**
 * The sources of `npm run esr:changes` reduced to `Thing`s (esrChanges.ts): the official docs pages as the app's runtime
 * parsers return them, and the game-data bundles (public/game-data/*.json). Pure: the command reads the files and runs
 * the parsers. Only what a player reads is taken: no ids, icons, save-file stats or row numbers.
 */
import { lineTemplate, type ChangeRules, type ChangeSection, type SectionDiff, type Thing, type ThingPart } from './esrChanges.ts';

// ---------------------------------------------------------------------------------------------------------------------
// Sections and rules

export const CHANGE_SECTIONS: readonly ChangeSection[] = [
  { id: 'unique-weapons', label: 'Unique weapons' },
  { id: 'unique-armors', label: 'Unique armors' },
  { id: 'unique-others', label: 'Unique jewelry, charms and jewels' },
  { id: 'mythicals', label: 'Mythical uniques' },
  { id: 'sets', label: 'Set items' },
  { id: 'runewords', label: 'Runewords' },
  { id: 'gemwords', label: 'Gemwords' },
  { id: 'socketables', label: 'Gems, runes and crystals' },
  { id: 'ascendancies', label: 'Ascendancies' },
  { id: 'class-skills', label: 'Class skills' },
  { id: 'item-skills', label: 'Item, mercenary and other skills' },
  { id: 'affixes', label: 'Magic prefixes and suffixes' },
  { id: 'cube', label: 'Cube recipes' },
  { id: 'specializations', label: 'Specialization perks' },
  { id: 'mercenaries', label: 'Mercenaries' },
  { id: 'enhance', label: 'Corruption, anointment, sanctification and the Vessel of Souls' },
  { id: 'crafting', label: 'Forging, D-Stoning and Maple Leaves' },
  { id: 'areas', label: 'Areas and map bosses' },
  { id: 'elixirs', label: 'Elixirs' },
];

/** The sections read from the docs pages; the others come from the bundles */
export const PAGE_SECTIONS: readonly string[] = [
  'unique-weapons',
  'unique-armors',
  'unique-others',
  'mythicals',
  'runewords',
  'gemwords',
  'socketables',
  'ascendancies',
];

/**
 * The collapsing rules. Add a wording rule when a release rewords a stat everywhere (a line pair that differs only by
 * it is no change), a group rule when one real change hits many items the same way. `--init` prints the substitutions
 * that explain many changed lines, as candidates.
 */
export const CHANGE_RULES: ChangeRules = {
  wording: [
    // ESR 3.4
    { id: 'physical-resist', from: 'Physical Damage Resist', to: 'Physical Resist' },
    { id: 'melee-swings', from: 'Melee Attacks and Base Smite Damage', to: 'Melee Swings and Base Smite Damage' },
    { id: 'melee-swings', from: 'melee attacks and base smite damage', to: 'melee swings and base smite damage' },
  ],
  groups: [
    // ESR 3.4: the new "on ranged attack" item event
    { id: 'ranged-attack', from: / on Striking$/, to: ' on Ranged Attack', title: 'Proc moved from “on Striking” to “on Ranged Attack”' },
  ],
  // Gemword rows are one per gem tier and socket count: a tier-step change touches hundreds of them
  scaled: ['gemwords'],
};

/** Skill levels of the compact per-level comparison */
export const SKILL_LEVELS: readonly number[] = [1, 10, 20, 30];
export const SKILL_LEVELS_LABEL = `Values at skill level ${SKILL_LEVELS.join(' | ')}`;

function part(label: string, lines: readonly (string | null | undefined)[]): ThingPart[] {
  const kept = lines.filter((line): line is string => typeof line === 'string' && line.trim() !== '');
  return kept.length === 0 ? [] : [{ label, lines: kept }];
}

function fact(label: string, value: unknown): [string, string][] {
  if (value === undefined || value === null || value === '') return [];
  return [[label, typeof value === 'string' ? value : JSON.stringify(value)]];
}

// ---------------------------------------------------------------------------------------------------------------------
// Docs pages

interface PageAffix {
  rawText: string;
}

interface PagePool {
  label: string;
  affixes: PageAffix[];
}

interface PageRecipe {
  name: string;
  variant: number;
  sockets: number;
  reqLevel: number;
  ingredients?: string[];
  gems?: string[];
  allowedItems?: string[];
  excludedItems?: string[];
  affixes: PageAffix[];
  columnAffixes?: Record<string, PageAffix[]>;
  columnBonusPools?: Record<string, PagePool[]>;
}

interface PageUnique {
  name: string;
  baseItem: string;
  baseItemCode?: string;
  category?: string;
  itemLevel: number;
  reqLevel: number;
  properties: string[];
  specialProperties?: string[];
  notes?: string | string[];
  isAncientCoupon?: boolean;
}

interface PageSocketable {
  name: string;
  reqLevel: number;
  bonuses: Record<string, PageAffix[]>;
}

interface PageAscendancy {
  name: string;
  tiers: { tier: number; bonuses: string[] }[];
  footnotes?: string[];
}

/** What the runtime parsers return for the docs pages of one release (the shape of an `--old-pages-json` dump) */
export interface PagesDump {
  runewords: PageRecipe[];
  gemwords: PageRecipe[];
  uniqueWeapons: PageUnique[];
  uniqueArmors: PageUnique[];
  uniqueOthers: PageUnique[];
  mythicals: PageUnique[];
  gems: PageSocketable[];
  esrRunes: PageSocketable[];
  lodRunes: PageSocketable[];
  kanjiRunes: PageSocketable[];
  crystals: PageSocketable[];
  ascendancies: {
    ascendancies: PageAscendancy[];
    challenges?: { tier: number; description: string[] }[];
    sections?: { title: string; description: string[] }[];
  };
}

/** Rows the parsers found in a dump: 0 means the parsers do not read that release's page markup */
export function pageRowCount(dump: PagesDump): number {
  return dump.runewords.length + dump.gemwords.length + dump.uniqueWeapons.length + dump.uniqueArmors.length + dump.mythicals.length;
}

const COLUMN_LABELS: Readonly<Record<string, string>> = {
  weaponsGloves: 'Weapons / Gloves',
  helmsBoots: 'Helms / Boots',
  armorShieldsBelts: 'Armor / Shields / Belts',
};

function uniqueThings(items: readonly PageUnique[]): Thing[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = item.baseItemCode ?? item.baseItem;
    let key = `${item.name}|${base}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count > 0) key = `${key}|${String(count + 1)}`;
    const notes = typeof item.notes === 'string' ? [item.notes] : (item.notes ?? []);
    return {
      key,
      name: item.name,
      sub: item.isAncientCoupon === true ? `${item.baseItem} · Ancient Coupon Unique` : item.baseItem,
      renameKey: base,
      facts: [...fact('Item level', String(item.itemLevel)), ...fact('Required level', String(item.reqLevel))],
      parts: [...part('', item.properties), ...part('Special', item.specialProperties ?? []), ...part('Notes', notes)],
    };
  });
}

const SOCKETS_FACT = 'Sockets';

function recipeSignature(recipe: PageRecipe): string {
  return [
    (recipe.ingredients ?? recipe.gems ?? []).join('+'),
    String(recipe.sockets),
    (recipe.allowedItems ?? []).join(','),
    (recipe.excludedItems ?? []).join(','),
  ].join('|');
}

function recipeThings(recipes: readonly PageRecipe[], scaleGroups: boolean): Thing[] {
  const seen = new Map<string, number>();
  return recipes.map((recipe) => {
    const signature = recipeSignature(recipe);
    let key = `${recipe.name}|${signature}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count > 0) key = `${key}|${String(count + 1)}`;
    const main = recipe.affixes.map((affix) => affix.rawText);
    const columns = Object.entries(recipe.columnAffixes ?? {}).filter(([, affixes]) => affixes.length > 0);
    // The page prints one affix list per item column; they are separate parts only when a column reads differently
    const perColumn = columns.some(([, affixes]) => JSON.stringify(affixes.map((affix) => affix.rawText)) !== JSON.stringify(main));
    const ingredients = recipe.ingredients ?? recipe.gems ?? [];
    const items = (recipe.allowedItems ?? []).join(', ');
    return {
      key,
      name: recipe.name,
      sub: `${ingredients.join(' + ')} · ${items}${String(recipe.sockets) === String(ingredients.length) ? '' : ` · ${String(recipe.sockets)} sockets`}`,
      renameKey: signature,
      facts: [
        ...fact(SOCKETS_FACT, String(recipe.sockets)),
        ...fact('Required level', String(recipe.reqLevel)),
        ...fact('Item types', items),
        ...fact('Excluded item types', (recipe.excludedItems ?? []).join(', ')),
      ],
      parts: [
        ...(perColumn
          ? columns.flatMap(([column, affixes]) =>
              part(
                COLUMN_LABELS[column] ?? column,
                affixes.map((affix) => affix.rawText)
              )
            )
          : part('', main)),
        ...Object.entries(recipe.columnBonusPools ?? {}).flatMap(([column, pools]) =>
          pools.flatMap((pool, index) =>
            part(
              `Random bonuses, ${COLUMN_LABELS[column] ?? column}, pool ${String(index + 1)} (${pool.label.replace(/:$/, '')})`,
              pool.affixes.map((affix) => affix.rawText)
            )
          )
        ),
      ],
      ...(scaleGroups ? { scaleGroup: `${String(ingredients.length)} ${ingredients.length === 1 ? 'gem' : 'gems'}` } : {}),
    };
  });
}

function socketableThings(kind: string, items: readonly PageSocketable[]): Thing[] {
  return items.map((item) => ({
    key: `${kind}|${item.name}`,
    name: item.name,
    sub: kind,
    facts: fact('Required level', String(item.reqLevel)),
    parts: Object.entries(item.bonuses).flatMap(([column, affixes]) =>
      part(
        COLUMN_LABELS[column] ?? column,
        affixes.map((affix) => affix.rawText)
      )
    ),
  }));
}

function ascendancyThings(page: PagesDump['ascendancies']): Thing[] {
  return [
    ...page.ascendancies.map((ascendancy): Thing => ({
      key: ascendancy.name,
      name: ascendancy.name,
      sub: 'Ascendancy',
      parts: [
        ...ascendancy.tiers.flatMap((tier) => part(`Tier ${String(tier.tier)}`, tier.bonuses)),
        ...part('Footnotes', ascendancy.footnotes ?? []),
      ],
    })),
    ...(page.challenges ?? []).map((challenge): Thing => ({
      key: `challenge|${String(challenge.tier)}`,
      name: `Tier ${String(challenge.tier)} challenge`,
      sub: 'How the tier is unlocked',
      parts: part('', challenge.description),
    })),
    ...(page.sections ?? []).map((section): Thing => ({
      key: `section|${section.title}`,
      name: section.title,
      sub: 'Ascendancy page',
      parts: part('', section.description),
    })),
  ];
}

/** The docs-page sections of one release */
export function pageThings(dump: PagesDump): Record<string, Thing[]> {
  return {
    'unique-weapons': uniqueThings(dump.uniqueWeapons),
    'unique-armors': uniqueThings(dump.uniqueArmors),
    'unique-others': uniqueThings(dump.uniqueOthers),
    mythicals: uniqueThings(dump.mythicals),
    runewords: recipeThings(dump.runewords, false),
    gemwords: recipeThings(dump.gemwords, true),
    socketables: [
      ...socketableThings('Gem', dump.gems),
      ...socketableThings('ESR rune', dump.esrRunes),
      ...socketableThings('LoD rune', dump.lodRunes),
      ...socketableThings('Kanji rune', dump.kanjiRunes),
      ...socketableThings('Crystal', dump.crystals),
    ],
    ascendancies: ascendancyThings(dump.ascendancies),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Runeword rows the page stopped printing

interface TxtRunewordRow {
  sockets: number;
  jewels: number;
  text: string[];
}

export interface TxtRunewords {
  runewords: { name: string; rows: TxtRunewordRow[] }[];
}

export interface UnprintedRows {
  /** The removed things that are only no longer printed: the game files still have a row with that socket count */
  unprinted: Thing[];
  /** Of those, the ones whose lines differ from the row the page still prints, as "Name (n sockets)" */
  differing: string[];
}

/**
 * A runeword row missing from the new page is not a removed runeword when the page still prints the runeword and the
 * game files (runewords.json, from runes.txt) still have a row of it with that socket count. A row "differs" when no
 * row of the runeword that the old page printed and the new page kept has the same lines: the page then stopped
 * showing those bonuses.
 */
export function unprintedRunewordRows(
  removed: readonly Thing[],
  oldThings: readonly Thing[],
  newThings: readonly Thing[],
  txt: TxtRunewords | null
): UnprintedRows {
  const unprinted: Thing[] = [];
  const differing: string[] = [];
  if (txt === null) return { unprinted, differing };
  const socketsOf = (thing: Thing) => Number((thing.facts ?? []).find(([label]) => label === SOCKETS_FACT)?.[1]);
  const gone = new Set(removed);
  const linesOf = (candidate: Thing) => JSON.stringify(candidate.parts.flatMap((candidatePart) => candidatePart.lines).sort());
  for (const thing of removed) {
    if (!newThings.some((candidate) => candidate.name === thing.name)) continue;
    const sockets = socketsOf(thing);
    const inFiles = txt.runewords.some((runeword) => runeword.name === thing.name && runeword.rows.some((row) => row.sockets === sockets));
    if (!inFiles) continue;
    unprinted.push(thing);
    const kept = oldThings.filter((candidate) => candidate.name === thing.name && !gone.has(candidate));
    if (!kept.some((candidate) => linesOf(candidate) === linesOf(thing))) differing.push(`${thing.name} (${String(sockets)} sockets)`);
  }
  return { unprinted, differing };
}

/** The runeword section without the rows the page only stopped printing: they become one note */
export function dropUnprintedRunewordRows(
  diff: SectionDiff,
  section: string,
  oldThings: readonly Thing[],
  newThings: readonly Thing[],
  txt: TxtRunewords | null
): SectionDiff {
  const oldById = new Map(oldThings.map((thing) => [`${section}/${thing.key}`, thing]));
  const removed = diff.entries.flatMap((entry) => {
    const thing = entry.status === 'removed' ? oldById.get(entry.id) : undefined;
    return thing === undefined ? [] : [thing];
  });
  const { unprinted, differing } = unprintedRunewordRows(removed, oldThings, newThings, txt);
  if (unprinted.length === 0) return diff;
  const dropped = new Set(unprinted.map((thing) => `${section}/${thing.key}`));
  const names = [...new Set(unprinted.map((thing) => thing.name))];
  return {
    entries: diff.entries.filter((entry) => !dropped.has(entry.id)),
    collapsed: [
      ...diff.collapsed,
      {
        rule: 'unprinted-rows',
        section,
        count: unprinted.length,
        text:
          `${String(unprinted.length)} rows of ${String(names.length)} runewords (${names.join(', ')}) are no longer printed on the official page, which still lists the runeword. ` +
          'The game files (runes.txt) still have a row with that socket count, so they are not listed as removed.' +
          (differing.length === 0 ? '' : ` Rows whose bonuses differed from the row still printed: ${differing.join(', ')}.`),
      },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Bundles

/** A parsed bundle, read field by field (the schema is the app's; only the fields named here are used) */
type Doc = Record<string, unknown>;

const list = (value: unknown): Doc[] => (Array.isArray(value) ? (value as Doc[]) : []);
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const text = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');
const numbers = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : [];
const doc = (value: unknown): Doc => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Doc) : {});

export interface Bundles {
  sets?: Doc | null;
  skills?: Doc | null;
  skilldetails?: Doc | null;
  affixes?: Doc | null;
  cube?: Doc | null;
  specializations?: Doc | null;
  mercenaries?: Doc | null;
  enhance?: Doc | null;
  crafting?: Doc | null;
  areas?: Doc | null;
  elixirs?: Doc | null;
  types?: Doc | null;
}

/** A skill's per-level lines (the command evaluates them with the app's skill calculator); empty when it cannot */
export type SkillLevelLines = (skillId: string) => string[];

function setThings(bundle: Doc): Thing[] {
  return list(bundle['sets']).flatMap((set): Thing[] => {
    const setName = text(set['name']);
    const pieces = (entries: unknown) => list(entries).flatMap((entry) => part(`${text(entry['pieces'])} pieces`, strings(entry['lines'])));
    return [
      {
        key: `set|${text(set['id'])}`,
        name: setName,
        sub: 'Set bonuses',
        parts: [...pieces(set['partial']), ...part('Full set', strings(set['full']))],
      },
      ...list(set['items']).map((item): Thing => ({
        key: `${text(set['id'])}|${text(item['name'])}`,
        name: text(item['name']),
        sub: `${setName} · ${text(item['baseName'])}`,
        renameKey: `${text(set['id'])}|${text(item['code'])}`,
        facts: [...fact('Item level', text(item['level'])), ...fact('Required level', text(item['reqLevel']))],
        parts: [...part('', strings(item['lines'])), ...pieces(item['partial'])],
      })),
    ];
  });
}

const SPEED_LABELS: Readonly<Record<string, string>> = {
  cast: 'cast rate',
  attack: 'attack speed',
  throw: 'throwing speed',
  kick: 'kick speed',
  special: 'a special animation',
  'sequence-cast': 'cast rate (sequence)',
  'sequence-attack': 'attack speed (sequence)',
  sequence: 'a sequence animation',
};

const SPEED_FACT = 'Speed follows';
const FORMS_FACT = 'Shapeshift rule';
const CAST_ON_CAST_FACT = 'Triggers “on Casting a Skill” procs';
/** The bundle leaves these out where the game files do not settle them */
const SOFT_SKILL_FACTS = [SPEED_FACT, FORMS_FACT, CAST_ON_CAST_FACT];

function formsText(forms: unknown): string {
  if (typeof forms === 'string') return { human: 'not while shapeshifted', any: 'any form', ends: 'ends the form' }[forms] ?? forms;
  const rule = doc(forms);
  if (Array.isArray(rule['only'])) return `only as ${strings(rule['only']).join(', ')}`;
  if (Array.isArray(rule['notWhile'])) return `not while ${strings(rule['notWhile']).join(', ')} is active`;
  return '';
}

function skillThings(details: Doc, tree: Doc | null, levelLines: SkillLevelLines): { classSkills: Thing[]; itemSkills: Thing[] } {
  const places = new Map<string, { cls: string; tab: string; row: string; col: string }>();
  for (const cls of list(tree?.['classes']))
    for (const tab of list(cls['tabs']))
      for (const skill of list(tab['skills']))
        places.set(text(skill['id']), { cls: text(cls['name']), tab: text(tab['name']), row: text(skill['row']), col: text(skill['col']) });
  const classSkills: Thing[] = [];
  const itemSkills: Thing[] = [];
  for (const skill of list(details['skills'])) {
    const id = text(skill['id']);
    const place = places.get(id);
    const facts = doc(skill['facts']);
    const mana = numbers(skill['mana']);
    const isClass = typeof skill['cls'] === 'string';
    const origin = text(skill['origin']);
    const name = text(skill['name']);
    const kind = isClass
      ? place === undefined
        ? `Class skill (${text(skill['cls'])})`
        : `${place.cls} · ${place.tab}`
      : origin === 'mercenary'
        ? 'Mercenary skill'
        : origin === 'basic'
          ? 'Every character'
          : 'Item skill';
    const oneLine = (value: string) => value.replace(/\s*\n\s*/g, ' ').trim();
    const textParts: ThingPart[] = [
      ...part('Description', [strings(skill['description']).join(' ')]),
      ...part('Tooltip lines', strings(skill['lines']).map(oneLine)),
      ...part(
        'Receives bonuses from',
        list(skill['synergies']).map((synergy) => `${text(synergy['name'])}: ${text(synergy['text'])}`)
      ),
      ...part(
        'Combo bonuses',
        list(skill['comboBonuses']).map((combo) => `${text(combo['condition'])}: ${strings(combo['text']).join(' ')}`)
      ),
      ...part(
        'Item text',
        list(skill['itemText']).map((item) => strings(item['text']).flat().join(' '))
      ),
      ...part('Modified by item powers', strings(skill['modifiedBy'])),
    ];
    // The calculator's table repeats the fixed tooltip lines and the synergy block: they are listed once, above
    const listed = new Set([
      ...textParts.flatMap((textPart) => textPart.lines),
      ...strings(skill['lines']).flatMap((line) => line.split('\n').map((piece) => piece.trim())),
    ]);
    const thing: Thing = {
      key: id,
      name,
      // Several skills share a display name (a class skill and its item or proc copy): the game files' id tells them apart
      sub: id === name ? kind : `${kind} · ${id}`,
      softFacts: SOFT_SKILL_FACTS,
      facts: [
        ...(isClass ? fact('Required level', text(skill['reqLevel'])) : []),
        ...(place === undefined ? [] : fact('Tree position', `row ${place.row}, column ${place.col}`)),
        ...fact('Requires', strings(skill['reqSkills']).join(', ')),
        ...(isClass ? fact('Maximum hard points', text(skill['maxLevel'])) : []),
        ...fact('Kind', text(skill['type'])),
        ...fact('Element', text(skill['element'])),
        ...(mana.length === 2
          ? fact('Mana cost', `${String(mana[0])} at level 1, ${mana[1] >= 0 ? '+' : ''}${String(mana[1])} per level`)
          : []),
        ...fact(SPEED_FACT, SPEED_LABELS[text(facts['speed'])] ?? text(facts['speed'])),
        ...fact(FORMS_FACT, formsText(facts['forms'])),
        ...(typeof facts['castOnCast'] === 'boolean' ? fact(CAST_ON_CAST_FACT, facts['castOnCast'] ? 'yes' : 'no') : []),
        ...(facts['notAllSkills'] === true ? fact('+All Skills', 'does not raise it') : []),
        ...fact('Summons', text(facts['summon'])),
      ],
      parts: [
        ...textParts,
        ...part(
          SKILL_LEVELS_LABEL,
          levelLines(id).filter((line) => !listed.has(line) && !/ Receives Bonuses From:$/.test(line))
        ),
      ],
    };
    (isClass ? classSkills : itemSkills).push(thing);
  }
  return { classSkills, itemSkills };
}

const AFFIX_KINDS: Readonly<Record<string, string>> = { p: 'Magic prefix', s: 'Magic suffix', a: 'Automatic modifier' };

function affixThings(bundle: Doc, typeNames: ReadonlyMap<string, string>): Thing[] {
  const things = new Map<string, Thing>();
  const names = (codes: unknown) =>
    strings(codes)
      .map((code) => typeNames.get(code) ?? code)
      .join(', ');
  for (const affix of list(bundle['affixes'])) {
    const kind = text(affix['kind']);
    const name = text(affix['name']);
    const key = `${kind}|${name}`;
    const thing = things.get(key) ?? { key, name, sub: AFFIX_KINDS[kind] ?? kind, parts: [{ label: '', lines: [] }] };
    const maxLvl = Number(affix['maxLvl']);
    const excluded = names(affix['etypes']);
    const cls = text(affix['cls']);
    thing.parts[0].lines.push(
      [
        strings(affix['text']).join(', '),
        ` — item level ${text(affix['lvl'])}${maxLvl > 0 ? `–${String(maxLvl)}` : '+'}`,
        `, required level ${text(affix['reqLvl'])}`,
        `, on ${names(affix['itypes'])}${excluded === '' ? '' : ` (not ${excluded})`}`,
        cls === '' ? '' : `, ${cls} items only`,
        `, frequency ${text(affix['freq'])}`,
        affix['rare'] === true ? ', also on rare items' : ', magic items only',
      ].join('')
    );
    things.set(key, thing);
  }
  return [...things.values()];
}

function cubeThings(bundle: Doc): Thing[] {
  const sections = new Map(list(bundle['sections']).map((section) => [text(section['id']), text(section['label'])]));
  const things = new Map<string, Thing>();
  for (const family of list(bundle['families'])) {
    const id = text(family['id']);
    things.set(id, {
      key: id,
      name: text(family['label']),
      sub: sections.get(text(family['section'])) ?? text(family['section']),
      parts: [],
    });
  }
  const push = (family: string, label: string, line: string) => {
    const thing = things.get(family);
    if (thing === undefined) return;
    const existing = thing.parts.find((candidate) => candidate.label === label);
    if (existing === undefined) thing.parts.push({ label, lines: [line] });
    else existing.lines.push(line);
  };
  for (const group of list(bundle['groups'])) {
    const conditions = strings(group['conditions']);
    push(
      text(group['family']),
      'Recipe groups',
      `${text(group['label'])}${conditions.length === 0 ? '' : ` (${conditions.join('; ')})`}: ${text(group['rowCount'])} recipes`
    );
  }
  // The rows, without quantities and once per shape: a family has thousands of rows that differ only in counts
  const shapes = new Map<string, Set<string>>();
  for (const row of list(bundle['rows'])) {
    const inputs = [...new Set(strings(row['inputs']).map((input) => lineTemplate(input).replace(/#× /g, '')))];
    const shape = `${inputs.join(' + ')} → ${lineTemplate(text(row['output']))}`;
    const family = text(row['family']);
    const seen = shapes.get(family) ?? new Set<string>();
    if (!seen.has(shape)) push(family, 'Recipes (quantities left out)', shape);
    shapes.set(family, seen.add(shape));
  }
  return [...things.values()];
}

function specializationThings(bundle: Doc): Thing[] {
  return list(bundle['trees']).flatMap((tree) =>
    list(tree['perks']).map((perk): Thing => ({
      key: `${text(tree['slug'])}|${text(perk['slug'])}`,
      // Typographic apostrophes vary between releases of the page; the name is compared with straight ones
      name: text(perk['title']).replace(/[\u2018\u2019]/g, "'"),
      sub: `${text(tree['name'])} · row ${text(perk['row'])}, column ${text(perk['column'])}`,
      parts: part('', [text(perk['description'])]),
    }))
  );
}

function mercenaryThings(bundle: Doc): Thing[] {
  return list(bundle['hirelings']).flatMap((hireling) =>
    list(hireling['types']).flatMap((type) =>
      list(type['variants']).map((variant): Thing => {
        const difficulty = text(variant['difficulty']);
        return {
          key: `${text(hireling['slug'])}|${text(type['slug'])}|${text(variant['subtype'])}|${difficulty}`,
          name: `${text(hireling['name'])}: ${text(variant['subtype']) || text(type['name'])}`,
          sub: `Act ${text(hireling['act'])} mercenary${difficulty === '' ? '' : ` · ${difficulty}`}`,
          parts: [
            ...part(
              'Hiring',
              list(variant['offers']).map(
                (offer) => `${text(offer['difficulty'])}: ${text(offer['gold'])} gold, levels ${numbers(offer['levels']).join(' / ')}`
              )
            ),
            ...part(
              'Stats by level',
              list(variant['bands']).map((band) => {
                const resists = doc(band['resists']);
                return `Level ${text(band['level'])}: life ${text(band['life'])}, defense ${text(band['defense'])}, strength ${text(band['strength'])}, dexterity ${text(band['dexterity'])}, attack rating ${text(band['attackRating'])}, damage ${numbers(band['damage']).join('-')}, resists ${['fire', 'cold', 'lightning', 'poison'].map((key) => text(resists[key])).join('/')}`;
              })
            ),
            ...part(
              'Skills',
              list(variant['skills']).map((skill) => `${text(skill['name'])}: level ${numbers(skill['levels']).join(' / ')}`)
            ),
          ],
        };
      })
    )
  );
}

function materialsText(materials: unknown): string {
  return list(materials)
    .map((material) => `${Number(material['qty']) > 1 ? `${text(material['qty'])}× ` : ''}${text(material['name'])}`)
    .sort()
    .join(' + ');
}

function enhanceThings(bundle: Doc): Thing[] {
  const things: Thing[] = [];
  const corruptionLabels = new Map(list(bundle['corruptionSlots']).map((slot) => [text(slot['slot']), slot]));
  const bySlot = new Map<string, string[]>();
  for (const outcome of list(bundle['corruptionOutcomes'])) {
    const slot = text(outcome['slot']);
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), `Roll ${text(outcome['roll'])}: ${strings(outcome['lines']).join(', ')}`]);
  }
  for (const [slot, lines] of bySlot) {
    const info = corruptionLabels.get(slot);
    things.push({
      key: `corruption|${slot}`,
      name: `Corruption: ${text(info?.['label']) || slot}`,
      sub: 'Corruption outcomes',
      facts: [
        ...fact('Success rate', info === undefined ? '' : `${String(Math.round(Number(info['successRate']) * 100))}%`),
        ...fact('Outcomes', text(info?.['outcomes'])),
      ],
      parts: part('', lines),
    });
  }
  const anointmentLabels = new Map(list(bundle['anointmentSlots']).map((slot) => [text(slot['slot']), text(slot['label'])]));
  const byPool = new Map<string, string[]>();
  for (const outcome of list(bundle['anointmentOutcomes'])) {
    const pool = text(outcome['pool']);
    byPool.set(pool, [...(byPool.get(pool) ?? []), `${text(outcome['label'])}: ${strings(outcome['lines']).join(', ')}`]);
  }
  for (const [pool, lines] of byPool)
    things.push({
      key: `anointment|${pool}`,
      name: `Anointment: ${anointmentLabels.get(pool) ?? pool}`,
      sub: 'Anointment outcomes',
      parts: part('', lines),
    });
  things.push({
    key: 'sanctification',
    name: 'Sanctification',
    sub: 'Sanctification outcomes',
    parts: part(
      '',
      list(bundle['sanctificationOutcomes']).map((outcome) => `Roll ${text(outcome['roll'])}: ${strings(outcome['lines']).join(', ')}`)
    ),
  });
  const byTier = new Map<string, string[]>();
  for (const recipe of list(bundle['vesselRecipes'])) {
    const tier = text(recipe['tier']);
    byTier.set(tier, [
      ...(byTier.get(tier) ?? []),
      `${materialsText(recipe['materials'])} (${text(recipe['soulCost'])} souls): ${strings(recipe['lines']).join(', ')}`,
    ]);
  }
  for (const [tier, lines] of byTier)
    things.push({ key: `vessel|${tier}`, name: `Vessel of Souls: tier ${tier} recipes`, sub: 'Vessel of Souls', parts: part('', lines) });
  things.push({
    key: 'vessel-transforms',
    name: 'Vessel of Souls: mythical transforms',
    sub: 'Vessel of Souls',
    parts: part(
      '',
      list(bundle['vesselTransforms']).map((transform) => {
        const tinkering = doc(transform['tinkering']);
        return `${text(doc(transform['output'])['name'])}: ${materialsText(transform['materials'])}${transform['keepsMods'] === true ? ', keeps the Vessel’s bonuses' : ''}${tinkering['min'] === undefined ? '' : `, Tinkering Points ${text(tinkering['min'])} to ${text(tinkering['max'])}`}`;
      })
    ),
  });
  things.push({
    key: 'standard-of-heroes',
    name: 'Standard of Heroes',
    sub: 'Charm enhancement',
    parts: part(
      '',
      list(bundle['standardOfHeroesOutcomes']).map(
        (outcome) => `${text(doc(outcome['charm'])['name'])}: ${strings(outcome['lines']).join(', ')}`
      )
    ),
  });
  return things;
}

const FORGING_KINDS: Readonly<Record<string, string>> = {
  rune: 'Rune forging',
  skill: 'Class skill forging',
  aura: 'Aura forging',
  stat: 'Stat forging',
  all: 'All Skills forging',
};
const STACKING_KINDS: Readonly<Record<string, string>> = { dstone: 'D-Stoning', meld: 'Maple Leaves' };

/** "weapon, shield: lines" with the slots that share the same lines on one line */
function bySlotLines(bySlot: Doc, lineOf: (value: unknown) => string): string[] {
  const slots = new Map<string, string[]>();
  for (const [slot, value] of Object.entries(bySlot)) {
    const line = lineOf(value);
    slots.set(line, [...(slots.get(line) ?? []), slot]);
  }
  return [...slots].map(([line, names]) => `${names.join(', ')}: ${line}`);
}

function craftingThings(bundle: Doc): Thing[] {
  return [
    ...list(bundle['forgings']).map((forging): Thing => ({
      key: `forging|${text(forging['kind'])}|${text(forging['key'])}`,
      name: text(forging['label']),
      sub: FORGING_KINDS[text(forging['kind'])] ?? `Forging (${text(forging['kind'])})`,
      parts: part(
        '',
        bySlotLines(doc(forging['bySlot']), (lines) => strings(lines).join(', '))
      ),
    })),
    ...list(bundle['stacking']).map((stacking): Thing => {
      const material = doc(stacking['material']);
      const switchItem = doc(stacking['switchItem']);
      return {
        key: `stacking|${text(stacking['kind'])}|${text(material['code'])}|${text(switchItem['code'])}`,
        name: `${text(material['label'])}${text(switchItem['label']) === '' ? '' : ` (${text(switchItem['label'])})`}`,
        sub: STACKING_KINDS[text(stacking['kind'])] ?? text(stacking['kind']),
        parts: part(
          '',
          bySlotLines(doc(stacking['bySlot']), (value) => {
            const slot = doc(value);
            return `${strings(slot['lines']).join(', ')} per use, required level +${text(slot['levelReq'])}, cap ${strings(slot['capLines']).join(', ')}`;
          })
        ),
      };
    }),
  ];
}

const percent = (chance: number): string => `${String(Math.round(chance * 10000) / 100)}%`;

function areaThings(bundle: Doc): Thing[] {
  const perDifficulty = (value: unknown, format: (item: unknown) => string = text) =>
    Array.isArray(value) ? value.map(format).join(' / ') : '';
  return [
    ...list(bundle['areas']).map((area): Thing => ({
      key: `area|${text(area['id'])}`,
      name: text(area['name']),
      sub: `Act ${String(Number(area['act']) + 1)} area`,
      facts: [
        ...fact('Area level (Normal / Nightmare / Hell)', perDifficulty(area['level'])),
        ...fact('Monster density', perDifficulty(area['density'])),
        ...fact(
          'Unique packs',
          perDifficulty(area['uniques'], (range) => numbers(range).join('–'))
        ),
        ...fact('Waypoint', area['waypoint'] === true ? 'yes' : 'no'),
        ...(area['preventTownPortal'] === true ? fact('Town Portal', 'blocked') : []),
      ],
      parts: [],
    })),
    ...list(bundle['mapBosses']).map((boss): Thing => ({
      key: `boss|${text(boss['id'])}`,
      name: text(boss['name']),
      sub: `Map boss · tier ${text(boss['tier'])}`,
      facts: [...fact('Terror Shards', text(boss['terrorShards']))],
      parts: part(
        'Drops (chance at players 1 / players 8)',
        list(boss['rewards']).map((reward) => {
          const chance = numbers(reward['chance']);
          return `${text(reward['label'])}: ${chance.map(percent).join(' / ')}${text(reward['condition']) === '' ? '' : `, while ${text(reward['condition'])}`}`;
        })
      ),
    })),
  ];
}

function elixirThings(bundle: Doc): Thing[] {
  const drops = doc(bundle['drops']);
  return [
    ...list(bundle['elixirs']).map((elixir): Thing => ({
      key: text(elixir['code']),
      name: text(elixir['name']),
      sub: `Elixir · ${text(elixir['variant'])}`,
      facts: [
        ...fact('Duration', text(elixir['seconds']) === '' ? '' : `${text(elixir['seconds'])} seconds`),
        ...fact('Usable', text(elixir['usageCondition'])),
      ],
      parts: [
        ...part('Tooltip', [text(elixir['tooltip'])]),
        ...part(
          'Effect at character level 1 → cap',
          list(elixir['effects']).flatMap((effect) => {
            const values = numbers(effect['values']);
            return strings(effect['lines']).map((line) => line.replace('{v}', values.join(' → ')));
          })
        ),
      ],
    })),
    {
      key: 'drops',
      name: 'Where elixirs drop',
      sub: 'Elixir drop sources',
      parts: part(
        '',
        list(drops['sources']).map(
          (source) => `${text(source['label'])}: ${text(source['chance'])}%${text(source['perk']) === '' ? '' : ' (with the perk)'}`
        )
      ),
    },
    {
      key: 'recipes',
      name: 'Elixir recipes',
      sub: 'Cube recipes',
      parts: part(
        '',
        list(bundle['recipes']).map((recipe) => {
          const inputs = list(recipe['inputs']).map(
            (input) => `${Number(input['qty']) > 1 ? `${text(input['qty'])}× ` : ''}${text(input['text'])}`
          );
          const conditions = strings(recipe['conditions']);
          return `${inputs.join(' + ')} → ${list(recipe['outputs'])
            .map((output) => text(output['text']))
            .join(' + ')}${conditions.length === 0 ? '' : ` (${conditions.join('; ')})`}`;
        })
      ),
    },
  ];
}

/** The bundle sections of one release; a section whose bundle is missing is left out */
export function bundleThings(bundles: Bundles, levelLines: SkillLevelLines): Partial<Record<string, Thing[]>> {
  const result: Partial<Record<string, Thing[]>> = {};
  const typeNames = new Map(list(bundles.types?.['types']).map((type) => [text(type['code']), text(type['name'])]));
  if (bundles.sets != null) result['sets'] = setThings(bundles.sets);
  if (bundles.skilldetails != null) {
    const skills = skillThings(bundles.skilldetails, bundles.skills ?? null, levelLines);
    result['class-skills'] = skills.classSkills;
    result['item-skills'] = skills.itemSkills;
  }
  if (bundles.affixes != null) result['affixes'] = affixThings(bundles.affixes, typeNames);
  if (bundles.cube != null) result['cube'] = cubeThings(bundles.cube);
  if (bundles.specializations != null) result['specializations'] = specializationThings(bundles.specializations);
  if (bundles.mercenaries != null) result['mercenaries'] = mercenaryThings(bundles.mercenaries);
  if (bundles.enhance != null) result['enhance'] = enhanceThings(bundles.enhance);
  if (bundles.crafting != null) result['crafting'] = craftingThings(bundles.crafting);
  if (bundles.areas != null) result['areas'] = areaThings(bundles.areas);
  if (bundles.elixirs != null) result['elixirs'] = elixirThings(bundles.elixirs);
  return result;
}
