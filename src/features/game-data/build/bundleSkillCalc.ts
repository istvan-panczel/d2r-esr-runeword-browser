/**
 * skillcalc.json: the formulas and columns the skill-level calculator (engine/skillCalc) needs to evaluate the tooltip
 * lines of every skilldetails.json skill at any level, plus the line definitions with resolved texts.
 *
 * Every line (skilldesc descline1..6, dsc2line1..5, dsc3line1..7) is evaluated at skill levels 1..110 with no synergies,
 * with every listed synergy at its cap and with every class-tree skill it reads at its cap (not ascendancy / item
 * passives, `*Control` rows or item skills). A line is left out (and counted) when
 * - its function needs the engine (31, 34 summon damage, 56 quantity; 13 summon life without a `noRatio` monstats.txt
 *   row for the skill's `summon`) or is unknown;
 * - a text does not resolve (strings-legacy is the fallback), or the text has more placeholders than the function fills;
 * - a formula it reaches does not parse or uses an unknown / ambiguous code, function, skill or missile;
 * - it rolls a random number (`rand(a, b)` with a < b);
 * - its value depends on the character's stats: it changes when the never-zero character stats (CHARACTER_STATS) are
 *   set to the probe values. Stats used as 0/1 toggles or gear counters stay 0 (no items, no ascendancy);
 * - every number in it is 0 at every level in every state (ESR's ascendancy / item gates: a 0-second cooldown).
 * Kept lines get `ulvl` / `blvl` when their value changes with the character level / the own hard points, and `check`
 * (a short reason) when their semantics need an in-game check: summon life, a text from strings-legacy, a formula that
 * reads an unknown skill or stat name (the game reads row / stat 0). Same-class
 * skills the kept lines read without the tooltip listing them become the record's `unlistedSynergies` when their points
 * alone (at the cap, the others at 0) change a kept line at a sample level.
 *
 * Warnings also cover the bundle's formula cells where the game's compiler ignores part of a formula and `stat()`
 * names missing from itemstatcost.txt (`statNames`).
 *
 * The rows are cut to the columns the kept lines can reach on any branch (`collectFormulaRefs`); a self-check evaluates
 * the kept lines again from the cut rows (at the sample levels) and warns on any difference. See docs/features/SKILLS.md ("Skill levels").
 */
import type {
  SkillCalcBundle,
  SkillCalcFact,
  SkillCalcFactStat,
  SkillCalcLine,
  SkillCalcRow,
  SkillCalcSkill,
  SkillDetailsBundle,
} from '../engine/schema.ts';
import {
  CalcRun,
  createSource,
  defaultContext,
  emptyReads,
  ENGINE_LINE_TYPES,
  evaluateFact,
  evaluateLine,
  factKey,
  LINE_TYPES,
  maxSynergyPoints,
  synergyInputs,
  MAX_LEVEL,
  UNKNOWN_SKILL_ROW,
  UNKNOWN_STAT,
  type CalcReads,
  type SkillCalcContext,
  type SkillCalcSource,
} from '../engine/skillCalc/index.ts';
import { collectFormulaRefs, MISSILE_FORMULA_COLUMNS, SKILL_FORMULA_COLUMNS, type FormulaRefs } from '../engine/skillCalc/evaluate.ts';
import { compileCalc, type CalcNode } from '../engine/skillCalc/parse.ts';
import { placeholderCount } from '../engine/skillCalc/text.ts';
import type { TsvRow, TsvTable } from './tsv.ts';
import { factCandidates, isInternalStat, isProcOnly, shownByLine, type FactCandidate, type LineSeries } from './skillFacts.ts';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const numbered = (prefix: string, from: number, to: number) => range(from, to).map((n) => `${prefix}${String(n)}`);

/** skills.txt numeric columns the evaluator reads */
const SKILL_NUMBER_COLUMNS = [
  ...numbered('Param', 1, 20),
  'ToHit',
  'LevToHit',
  'HitShift',
  'MinDam',
  ...numbered('MinLevDam', 1, 5),
  'MaxDam',
  ...numbered('MaxLevDam', 1, 5),
  'EMin',
  ...numbered('EMinLev', 1, 5),
  'EMax',
  ...numbered('EMaxLev', 1, 5),
  'ELen',
  ...numbered('ELevLen', 1, 3),
  'mana',
  'lvlmana',
  'manashift',
  'maxlvl',
  'Kick',
];
const MISSILE_NUMBER_COLUMNS = [
  ...numbered('Param', 1, 5),
  ...numbered('CltParam', 1, 5),
  ...numbered('sHitPar', 1, 3),
  ...numbered('cHitPar', 1, 3),
  'dParam1',
  'dParam2',
  'HitShift',
  'MinDamage',
  ...numbered('MinLevDam', 1, 5),
  'MaxDamage',
  ...numbered('MaxLevDam', 1, 5),
  'EMin',
  ...numbered('MinELev', 1, 5),
  'EMax',
  ...numbered('MaxELev', 1, 5),
  'ELen',
  ...numbered('ELevLen', 1, 3),
];

/**
 * Stats no real character has at 0 (attributes, life / mana / stamina pools, level, experience, defense, attack rating):
 * a line whose value moves when they are set is about the character, not the skill. Pools are in 256ths and probed full.
 */
export const CHARACTER_STATS = [
  'strength',
  'dexterity',
  'vitality',
  'energy',
  'hitpoints',
  'maxhp',
  'mana',
  'maxmana',
  'stamina',
  'maxstamina',
  'level',
  'experience',
  'armorclass',
  'tohit',
] as const;
type CharacterStat = (typeof CHARACTER_STATS)[number];
const PROBES: readonly Readonly<Record<CharacterStat, number>>[] = [
  {
    strength: 150,
    dexterity: 120,
    vitality: 200,
    energy: 90,
    hitpoints: 1500 * 256,
    maxhp: 1500 * 256,
    mana: 600 * 256,
    maxmana: 600 * 256,
    stamina: 400 * 256,
    maxstamina: 400 * 256,
    level: 90,
    experience: 1_000_000_000,
    armorclass: 2500,
    tohit: 3000,
  },
  {
    strength: 31,
    dexterity: 47,
    vitality: 59,
    energy: 23,
    hitpoints: 333 * 256,
    maxhp: 333 * 256,
    mana: 211 * 256,
    maxmana: 211 * 256,
    stamina: 97 * 256,
    maxstamina: 97 * 256,
    level: 7,
    experience: 12_345,
    armorclass: 77,
    tohit: 111,
  },
];
/** Levels of the probe / flag checks (the gate check uses every level) */
const SAMPLE_LEVELS = [1, 2, 5, 9, 17, 20, 23, 29, 30, 40, 50, 60, 80, 110];
const LEVELS = range(1, MAX_LEVEL);
/** skilldesc line slots: key prefix, line column prefix, text / calc prefix, count */
const SLOTS = [
  { key: 'desc', line: 'descline', text: 'desc', count: 6 },
  { key: 'dsc2-', line: 'dsc2line', text: 'dsc2', count: 5 },
  { key: 'dsc3-', line: 'dsc3line', text: 'dsc3', count: 7 },
] as const;
/** Arguments each formatted line function fills (a text with more placeholders would print blanks) */
const FILLED_ARGS: Readonly<Partial<Record<number, number>>> = { 74: 1, 75: 2, 76: 2, 77: 3, 79: 2, 36: 1, 40: 1, 78: 1, 18: 0, 13: 1 };
/** monstats.txt life columns of Normal / Nightmare / Hell */
const HP_COLUMNS = [
  ['minHP', 'maxHP'],
  ['MinHP(N)', 'MaxHP(N)'],
  ['MinHP(H)', 'MaxHP(H)'],
] as const;

export type HiddenReason = 'engine' | 'type' | 'string' | 'format' | 'parse' | 'unsupported' | 'random' | 'stat' | 'gated' | 'uncertain';

export interface SkillCalcInput {
  skills: TsvTable;
  skilldesc: TsvTable;
  missiles: TsvTable;
  strings: ReadonlyMap<string, string>;
  /** The skills to cover, their class and synergies */
  details: SkillDetailsBundle;
  /** itemstatcost.txt `Stat` names: a `stat('x'.accr)` naming another stat gets a warning and reads stat 0 (strength) */
  statNames?: ReadonlySet<string>;
  /** monstats.txt: the life of the skills' summons (line function 13); without it those lines are hidden */
  monstats?: TsvTable;
  /** strings-legacy: the fallback for a line text missing from `strings` (the line gets a `check`) */
  legacyStrings?: ReadonlyMap<string, string>;
  /**
   * itemstatcost.txt: with it the records get their per-level `facts` (build/skillFacts.ts: the values the tooltip
   * does not show; the stat facts render with its descfunc columns); without it none
   */
  itemstatcost?: TsvTable;
  /**
   * Keep the lines whose value is uncertain, with their `check` reason: summon life (line function 13: whether the
   * tooltip shows monstats minHP or maxHP is unknown), a text only in strings-legacy (the game may show the key), a
   * formula that reads an unknown skill or stat name (the game reads row / stat 0). Default false: they are hidden
   * (`uncertain`, owner rule 2026-11-15); the fixture tests keep them to test the machinery
   */
  keepUncertain?: boolean;
}

/** Why a fact candidate is left out: a line's reason, or `shown` (the tooltip has its values) / `empty` (no text) */
export type HiddenFactReason = HiddenReason | 'shown' | 'empty' | 'inputs' | 'internal';

export interface SkillCalcBuildResult {
  bundle: SkillCalcBundle;
  hidden: Record<HiddenReason, number>;
  /** Kept lines whose text came from strings-legacy */
  legacyStrings: number;
  /** Every line left out, with the reason (not stored; for reviews and tests) */
  hiddenLines: { skill: string; key: string; reason: HiddenReason }[];
  /** Fact candidates left out, by reason */
  hiddenFacts: Partial<Record<HiddenFactReason, number>>;
  /** The lines hidden as `uncertain`, with why (for the owner's checks and the reviews) */
  uncertainLines: { skill: string; key: string; text?: string; reason: string }[];
  warnings: string[];
}

function readRow(row: TsvRow, id: string, numbers: readonly string[], formulas: ReadonlySet<string>): SkillCalcRow {
  const out: SkillCalcRow = { id };
  for (const column of numbers) {
    if (!row.has(column)) continue;
    const text = row.str(column);
    if (text === '') continue;
    // Text in a numeric column (missiles.txt sHitPar2 "NU") stays text: the evaluator refuses to read it as a number
    const value = Number(text);
    if (Number.isNaN(value)) out[column] = text;
    else if (value !== 0) out[column] = value;
  }
  for (const column of formulas) {
    if (!row.has(column)) continue;
    const text = row.str(column);
    if (text !== '') out[column] = text;
  }
  return out;
}

/** ESR's ascendancy / item passives and skill control rows: no player puts points into them */
function isPassiveOrControl(id: string): boolean {
  return /(Passive|Control)$/.test(id);
}

/** Hard-point cap of a class skill without maxlvl (as `synergyInputs`) */
const DEFAULT_SYNERGY_POINTS = 20;

function firstById<T extends { id: string }>(rows: readonly T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) if (row.id !== '' && !map.has(row.id)) map.set(row.id, row);
  return map;
}

interface Classified {
  line: SkillCalcLine;
  hidden: HiddenReason | null;
  /** Unsupported tokens / parse messages for the warnings */
  problems: string[];
  /** Class skills (with a hard-point cap) the line read, kept lines only */
  readSkills?: string[];
  /** Unknown link names the line read (`skill:X`, `stat:x`), kept lines only */
  unknown?: string[];
  /** The value differs with 0 hard points but is not lower in every number there (no `noHardPoints`: a warning) */
  zeroHardPointsOther?: true;
}

function union(into: CalcReads, from: CalcReads): void {
  for (const stat of from.stats) into.stats.add(stat);
  for (const skill of from.skills) into.skills.add(skill);
  for (const what of from.unsupported) into.unsupported.add(what);
  for (const name of from.unknown) into.unknown.add(name);
  into.charLevel ||= from.charLevel;
  into.ownHardPoints ||= from.ownHardPoints;
  into.random ||= from.random;
}

/** Rounds of the "every read skill at its cap" state (each round adds the skills the previous one newly read) */
const READ_ROUNDS = 4;

/**
 * Evaluates a line's formulas over the states and decides whether it is shown. States: no synergies, every listed
 * synergy at its cap, and every class skill the line reads (`cap` gives its hard-point cap, null for skills a player
 * cannot put points into: ascendancy / item passives, `*Control` rows, item skills) at its cap.
 */
function classify(
  line: SkillCalcLine,
  skill: SkillCalcSkill,
  source: SkillCalcSource,
  synergies: Readonly<Record<string, number>>,
  cap: (id: string) => number | null
): Classified {
  const evaluate = (ctx: SkillCalcContext) => evaluateLine(line, new CalcRun(source, skill.id, ctx));
  const reads: CalcReads = emptyReads();
  /** Some state shows a number / a non-zero number */
  const seen = { numbers: false, nonZero: false };
  const baseline = new Map<number, string>();
  const evaluateState = (synergyPoints: Readonly<Record<string, number>>) => {
    for (const level of LEVELS) {
      const { result, reads: lineReads, raw } = evaluate(defaultContext(skill, { level, synergyPoints }));
      union(reads, lineReads);
      if (result.values.length > 0) seen.numbers = true;
      if (result.values.some((value) => value !== 0)) seen.nonZero = true;
      if (Object.keys(synergyPoints).length === 0 && !baseline.has(level)) baseline.set(level, JSON.stringify(raw));
    }
  };
  evaluateState({});
  evaluateState(synergies);
  const everyRead: Record<string, number> = { ...synergies };
  for (let round = 0; round < READ_ROUNDS; round++) {
    let grew = false;
    for (const id of reads.skills) {
      const max = cap(id);
      if (max !== null && !(id in everyRead)) {
        everyRead[id] = max;
        grew = true;
      }
    }
    if (!grew) break;
    evaluateState(everyRead);
  }
  const problems = [...reads.unsupported].sort();
  if (problems.some((problem) => problem.startsWith('parse:'))) return { line, hidden: 'parse', problems };
  if (problems.length > 0) return { line, hidden: 'unsupported', problems };
  if (reads.random) return { line, hidden: 'random', problems: [] };
  const differs = (level: number, ctx: SkillCalcContext) => JSON.stringify(evaluate(ctx).raw) !== baseline.get(level);
  const contextAt = (level: number) => defaultContext(skill, { level });
  for (const probe of PROBES)
    if (SAMPLE_LEVELS.some((level) => differs(level, { ...contextAt(level), stats: { ...contextAt(level).stats, ...probe } })))
      return { line, hidden: 'stat', problems: [] };
  if (seen.numbers && !seen.nonZero) return { line, hidden: 'gated', problems: [] };
  const out: SkillCalcLine = { ...line };
  const readSkills = [...reads.skills].filter((id) => cap(id) !== null);
  if (reads.charLevel && SAMPLE_LEVELS.some((level) => [1, 55].some((charLevel) => differs(level, { ...contextAt(level), charLevel }))))
    out.ulvl = true;
  if (
    reads.ownHardPoints &&
    skill.maxHardPoints > 0 &&
    SAMPLE_LEVELS.some((level) => level > 1 && differs(level, { ...contextAt(level), hardPoints: 1 }))
  )
    out.blvl = true;
  // A step at the first hard point (`(blvl<1)?(750+500*lvl):(3000+500*lvl)`): the value with 0 hard points (levels only
  // from items or an oskill) differs from 1 or more. Flagged only when every number is lower there
  let zeroHardPointsOther: true | undefined;
  if (reads.ownHardPoints && skill.maxHardPoints > 0 && out.blvl !== true) {
    const levels = SAMPLE_LEVELS.filter((level) => differs(level, { ...contextAt(level), hardPoints: 0 }));
    const lower = levels.every((level) => {
      const without = evaluate({ ...contextAt(level), hardPoints: 0 }).result.values;
      const withPoints = evaluate(contextAt(level)).result.values;
      return without.length === withPoints.length && without.every((value, i) => Math.abs(value) <= Math.abs(withPoints[i] ?? 0));
    });
    const cost = /mana cost|cooldown|delay/i.test(line.a === undefined ? '' : (source.text(line.a) ?? ''));
    if (levels.length > 0 && lower && !cost) out.noHardPoints = true;
    else if (levels.length > 0) zeroHardPointsOther = true;
  }
  return {
    line: out,
    hidden: null,
    problems: [],
    readSkills,
    unknown: [...reads.unknown].sort(),
    ...(zeroHardPointsOther === undefined ? {} : { zeroHardPointsOther }),
  };
}

/** The `check` reason of a line that reads unknown link names */
function unknownNameCheck(names: readonly string[]): string {
  return names
    .map((name) =>
      name.startsWith('skill:')
        ? `reads skill '${name.slice(6)}', which skills.txt does not have: the game reads row 0 (${UNKNOWN_SKILL_ROW}) instead`
        : `reads stat '${name.slice(5)}', which itemstatcost.txt does not have: the game reads stat 0 (${UNKNOWN_STAT}) instead`
    )
    .join('; ');
}

interface SummonLife {
  hp: [number, number, number];
  check: string;
}

/**
 * A summon's life for line function 13: monstats.txt minHP per difficulty, only for a `noRatio` row (its life is used
 * as written, without a monster level); null when the row is missing, has a level ratio or no life
 */
function summonLifeOf(row: TsvRow | undefined): SummonLife | null {
  if (row?.str('noRatio') !== '1') return null;
  const value = (column: string) => (row.has(column) ? row.num(column) : 0);
  const [normal = 0, nightmare = 0, hell = 0] = HP_COLUMNS.map(([min]) => value(min));
  if (Math.min(normal, nightmare, hell) <= 0) return null;
  const parts = ["life from monstats.txt with the skill's bonus as a life % (Data Guide, line function 13)"];
  if (normal !== hell || nightmare !== hell)
    parts.push(`Hell value: the base life is ${String(normal)} / ${String(nightmare)} / ${String(hell)} in Normal / Nightmare / Hell`);
  if (HP_COLUMNS.some(([min, max]) => value(max) > value(min))) parts.push('monstats.txt gives a life range: shown with its minimum');
  return { hp: [normal, nightmare, hell], check: parts.join('; ') };
}

/** Some shown line reads differently at a sample level with these synergy points than with none */
function changesLines(record: SkillCalcSkill, source: SkillCalcSource, synergyPoints: Readonly<Record<string, number>>): boolean {
  return SAMPLE_LEVELS.some((level) => {
    const without = new CalcRun(source, record.id, defaultContext(record, { level }));
    const withPoints = new CalcRun(source, record.id, defaultContext(record, { level, synergyPoints }));
    return record.lines.some((line) => evaluateLine(line, without).result.text !== evaluateLine(line, withPoints).result.text);
  });
}

export function buildSkillCalcBundle(input: SkillCalcInput): SkillCalcBuildResult {
  const warnings: string[] = [];
  const { strings } = input;
  const descs = new Map<string, TsvRow>();
  for (const row of input.skilldesc.rows) {
    const id = row.str('skilldesc');
    if (id !== '' && !descs.has(id)) descs.set(id, row);
  }

  // Full rows: every calc-relevant column of every skills.txt / missiles.txt row
  const skillTsv = firstById(input.skills.rows.map((row) => ({ id: row.str('skill'), row })));
  const fullSkills = [...skillTsv.values()].map(({ id, row }) => {
    const out = readRow(row, id, SKILL_NUMBER_COLUMNS, SKILL_FORMULA_COLUMNS);
    const desc = descs.get(row.str('skilldesc'));
    for (const n of [1, 2, 3]) {
      const column = `descmissile${String(n)}`;
      const missile = desc?.has(column) === true ? desc.str(column) : '';
      if (missile !== '') out[column] = missile;
    }
    return out;
  });
  const fullMissiles = [
    ...firstById(
      input.missiles.rows.map((row) => readRow(row, row.str('Missile'), MISSILE_NUMBER_COLUMNS, MISSILE_FORMULA_COLUMNS))
    ).values(),
  ];
  const texts: string[] = [];
  const textIndex = new Map<string, number>();
  const textId = (text: string) => {
    let id = textIndex.get(text);
    if (id === undefined) {
      id = texts.length;
      texts.push(text);
      textIndex.set(text, id);
    }
    return id;
  };
  const { statNames } = input;
  const full: SkillCalcSource = {
    ...createSource(fullSkills, fullMissiles, texts),
    unknownStat: (name) => statNames !== undefined && !statNames.has(name),
  };
  const monsters = new Map<string, TsvRow>();
  for (const row of input.monstats?.rows ?? []) if (row.str('Id') !== '' && !monsters.has(row.str('Id'))) monsters.set(row.str('Id'), row);
  let legacyStrings = 0;

  const uncertainLines: SkillCalcBuildResult['uncertainLines'] = [];
  const hidden: Record<HiddenReason, number> = {
    engine: 0,
    type: 0,
    string: 0,
    format: 0,
    parse: 0,
    unsupported: 0,
    random: 0,
    stat: 0,
    gated: 0,
    uncertain: 0,
  };
  // Skills a player can put hard points into: class tree skills, without ascendancy passives and *Control rows
  const classOf = new Map<string, string>();
  const treeOrder = new Map<string, number>();
  for (const [i, detail] of input.details.skills.entries()) {
    if (detail.cls === null || isPassiveOrControl(detail.id)) continue;
    classOf.set(detail.id, detail.cls);
    treeOrder.set(detail.id, i);
  }
  const classSkillCap = (id: string): number | null => {
    if (!classOf.has(id)) return null;
    const max = full.skill(id)?.maxlvl;
    return typeof max === 'number' && max > 0 ? max : DEFAULT_SYNERGY_POINTS;
  };
  const problemLines = new Map<string, string[]>();
  const hiddenLines: SkillCalcBuildResult['hiddenLines'] = [];
  // Per-level facts (build/skillFacts.ts): only with itemstatcost.txt
  const statRows = input.itemstatcost === undefined ? null : new Map(input.itemstatcost.rows.map((row) => [row.str('Stat'), row] as const));
  const skillName = (id: string): string | null => {
    const desc = descs.get(skillTsv.get(id)?.row.str('skilldesc') ?? '');
    const key = desc?.str('str name') ?? '';
    return key === '' ? null : (strings.get(key) ?? null);
  };
  const factStats: SkillCalcFactStat[] = [];
  const factStatIndex = new Map<string, number>();
  const factStat = (stat: SkillCalcFactStat) => {
    let index = factStatIndex.get(stat.stat);
    if (index === undefined) {
      index = factStats.length;
      factStats.push(stat);
      factStatIndex.set(stat.stat, index);
    }
    return index;
  };
  const hiddenFacts: Partial<Record<HiddenFactReason, number>> = {};
  const records: SkillCalcSkill[] = [];

  for (const detail of input.details.skills) {
    const tsv = skillTsv.get(detail.id);
    if (tsv === undefined) {
      warnings.push(`skillcalc: skill "${detail.id}" not in skills.txt`);
      continue;
    }
    const desc = descs.get(tsv.row.str('skilldesc'));
    const record: SkillCalcSkill = { id: detail.id, maxHardPoints: detail.cls === null ? 0 : tsv.row.num('maxlvl'), lines: [] };
    const synergies = [
      ...new Set(
        (detail.synergies ?? []).flatMap((synergy) => {
          const row = full.skill(synergy.id ?? synergy.name);
          return row === undefined || row.id === detail.id || isPassiveOrControl(row.id) ? [] : [row.id];
        })
      ),
    ];
    if (synergies.length > 0) record.synergies = synergies;
    const unlisted = new Set<string>();
    const itemEffect = tsv.row.has('ItemEffect') ? Number(tsv.row.str('ItemEffect')) : 0;
    if (Number.isFinite(itemEffect) && itemEffect !== 0) record.itemEffect = itemEffect;
    const synergyPoints = maxSynergyPoints(record, full);
    let statLines = 0;
    let otherLines = 0;

    for (const slot of SLOTS) {
      for (let i = 1; i <= slot.count && desc !== undefined; i++) {
        const n = String(i);
        if (!desc.has(`${slot.line}${n}`)) continue;
        const type = Number(desc.str(`${slot.line}${n}`));
        if (!Number.isInteger(type) || type === 0) continue;
        const key = `${slot.key}${n}`;
        const where = `${detail.id} ${key}`;
        const hide = (reason: HiddenReason, warning?: string) => {
          hidden[reason]++;
          hiddenLines.push({ skill: detail.id, key, reason });
          if (reason === 'stat') statLines++;
          else otherLines++;
          if (warning !== undefined) warnings.push(`skillcalc: ${warning} (${where})`);
        };
        const life = type === 13 ? summonLifeOf(monsters.get(tsv.row.has('summon') ? tsv.row.str('summon') : '')) : null;
        if (ENGINE_LINE_TYPES.has(type) || (type === 13 && life === null)) {
          hide('engine');
          continue;
        }
        if (!LINE_TYPES.has(type)) {
          hide('type', `line function ${String(type)} is not supported`);
          continue;
        }
        const line: SkillCalcLine = { key, type };
        if (life !== null) line.summonLife = life.hp;
        let missing: string | null = null;
        let legacy = false;
        const checks: string[] = life === null ? [] : [life.check];
        for (const [part, column] of [
          ['a', `${slot.text}texta${n}`],
          ['b', `${slot.text}textb${n}`],
        ] as const) {
          const textKey = desc.str(column);
          if (textKey === '') continue;
          const text = strings.get(textKey) ?? input.legacyStrings?.get(textKey);
          if (text === undefined) missing = textKey;
          else {
            line[part] = textId(text);
            if (!strings.has(textKey)) {
              legacy = true;
              checks.push(`text "${textKey}" is only in strings-legacy: the game may show the key instead`);
              warnings.push(`skillcalc: string "${textKey}" only in strings-legacy (${where})`);
            }
          }
        }
        if (missing !== null) {
          hide('string', `string "${missing}" not in the strings`);
          continue;
        }
        const ca = desc.str(`${slot.text}calca${n}`);
        const cb = desc.str(`${slot.text}calcb${n}`);
        if (ca !== '') line.ca = ca;
        if (cb !== '') line.cb = cb;
        const filled = FILLED_ARGS[type];
        const formats = (type === 36 ? [line.a, line.b] : [line.a]).map((id) => (id === undefined ? '' : (texts[id] ?? '')));
        if (filled !== undefined && formats.some((format) => placeholderCount(format) > filled)) {
          hide('format', `line function ${String(type)} fills ${String(filled)} placeholders, the text has more`);
          continue;
        }
        const result = classify(line, record, full, synergyPoints, (id) => (id === detail.id ? null : classSkillCap(id)));
        if (result.hidden !== null) {
          hide(result.hidden);
          for (const problem of result.problems) problemLines.set(problem, [...(problemLines.get(problem) ?? []), where]);
          continue;
        }
        if (result.unknown !== undefined && result.unknown.length > 0) checks.push(unknownNameCheck(result.unknown));
        // Owner rule 2026-11-15: a value that may well be wrong is not shown (the reasons go to the owner's checks)
        if (checks.length > 0 && input.keepUncertain !== true) {
          hide('uncertain');
          const text = line.a === undefined ? undefined : texts[line.a];
          uncertainLines.push({ skill: detail.id, key, ...(text === undefined ? {} : { text }), reason: capitalize(checks.join('; ')) });
          continue;
        }
        if (legacy) legacyStrings++;
        if (result.zeroHardPointsOther === true)
          warnings.push(
            `skillcalc: ${where} differs with 0 hard points but is not lower in every number there (no "Weaker without hard points" tag)`
          );
        record.lines.push(checks.length === 0 ? result.line : { ...result.line, check: capitalize(checks.join('; ')) });
        for (const id of result.readSkills ?? []) if (classOf.get(id) === detail.cls && !synergies.includes(id)) unlisted.add(id);
      }
    }
    // An unlisted skill is an input only when its points alone can change a shown line (Fire Ball reads Zap, Conduit, …
    // behind an ascendancy gate that is always 0 here: no input)
    const effective = [...unlisted].filter((id) => changesLines(record, full, { [id]: classSkillCap(id) ?? DEFAULT_SYNERGY_POINTS }));
    if (effective.length > 0) record.unlistedSynergies = effective.sort((a, b) => (treeOrder.get(a) ?? 0) - (treeOrder.get(b) ?? 0));
    if (record.lines.some((line) => line.ulvl === true)) record.scalesWithCharLevel = true;
    if (record.lines.some((line) => line.blvl === true)) record.scalesWithHardPointsOnly = true;
    if (record.lines.some((line) => line.noHardPoints === true)) record.weakerWithoutHardPoints = true;
    if (statLines > 0) record.hiddenStatLines = statLines;
    if (otherLines > 0) record.hiddenOtherLines = otherLines;
    if (statRows !== null) {
      const candidates = factCandidates({ row: tsv.row, stats: statRows, strings, skillName, procOnly: isProcOnly(detail) });
      const facts = keptFacts(candidates, record, full, synergyPoints, (id) => (id === detail.id ? null : classSkillCap(id)), {
        textId,
        factStat,
        hiddenFacts,
        internalStat: (name) => isInternalStat(name, statRows),
      });
      if (facts.length > 0) record.facts = facts;
    }
    records.push(record);
  }
  for (const [problem, lines] of [...problemLines].sort(([a], [b]) => a.localeCompare(b))) {
    const sample = lines.slice(0, 5).join(', ');
    warnings.push(
      `skillcalc: ${problem} in ${String(lines.length)} line${lines.length === 1 ? '' : 's'} (${sample}${lines.length > 5 ? ', …' : ''})`
    );
  }

  // Cut the rows to what the kept lines can reach
  const refs: FormulaRefs = { skills: new Map(), missiles: new Map() };
  for (const record of records) {
    const row = full.skill(record.id);
    if (row === undefined) continue;
    refs.skills.set(row.id, refs.skills.get(row.id) ?? new Set());
    for (const line of record.lines)
      for (const text of [line.ca, line.cb]) if (text !== undefined) collectFormulaRefs(full, row, text, refs);
    for (const fact of record.facts ?? []) collectFormulaRefs(full, row, fact.ca, refs);
    for (const id of [...(record.synergies ?? []), ...(record.unlistedSynergies ?? [])]) {
      const columns = refs.skills.get(id) ?? new Set();
      columns.add('maxlvl');
      refs.skills.set(id, columns);
    }
  }
  const cut = (rows: readonly SkillCalcRow[], wanted: ReadonlyMap<string, ReadonlySet<string>>) =>
    rows.flatMap((row) => {
      const columns = wanted.get(row.id);
      if (columns === undefined) return [];
      const out: SkillCalcRow = { id: row.id };
      for (const column of [...columns].sort()) {
        const value = row[column];
        if (value !== undefined) out[column] = value;
      }
      return [out];
    });
  // Texts of hidden lines are dropped; the kept ones are renumbered in order of use
  const kept: string[] = [];
  const renumber = new Map<number, number>();
  const keep = (id: number | undefined) => {
    if (id === undefined) return undefined;
    let next = renumber.get(id);
    if (next === undefined) {
      next = kept.length;
      kept.push(texts[id] ?? '');
      renumber.set(id, next);
    }
    return next;
  };
  const skills = records.map((record) => ({
    ...record,
    lines: record.lines.map((line) => {
      const out: SkillCalcLine = { ...line };
      const a = keep(line.a);
      const b = keep(line.b);
      if (a !== undefined) out.a = a;
      if (b !== undefined) out.b = b;
      return out;
    }),
  }));
  const bundle: SkillCalcBundle = {
    skills,
    rows: cut(fullSkills, refs.skills),
    missiles: cut(fullMissiles, refs.missiles),
    texts: kept,
  };
  const unknownStats = statNames === undefined ? [] : bundleStats(bundle).filter((name) => !statNames.has(name));
  if (unknownStats.length > 0) bundle.unknownStats = unknownStats;
  if (factStats.length > 0) bundle.factStats = factStats;

  // Self-check: the cut rows and renumbered texts give the same lines as the full ones
  const compact = createSource(bundle.rows, bundle.missiles, bundle.texts, bundle.unknownStats);
  for (const [i, record] of records.entries()) {
    const synergyPoints = maxSynergyPoints(record, full);
    const compactRecord = skills[i] ?? record;
    for (const points of [{}, synergyPoints]) {
      for (const level of SAMPLE_LEVELS) {
        const ctx = defaultContext(record, { level, synergyPoints: points });
        const fullRun = new CalcRun(full, record.id, ctx);
        const compactRun = new CalcRun(compact, record.id, ctx);
        for (const [j, line] of record.lines.entries()) {
          const a = evaluateLine(line, fullRun).result;
          const b = evaluateLine(compactRecord.lines[j] ?? line, compactRun).result;
          if (a.text !== b.text || a.unavailable !== b.unavailable)
            warnings.push(`skillcalc: the cut rows change ${record.id} ${line.key} at level ${String(level)}: "${a.text}" → "${b.text}"`);
        }
        for (const [k, fact] of (record.facts ?? []).entries()) {
          const a = evaluateFact(fact, k, fullRun, factStats).result;
          const b = evaluateFact(fact, k, compactRun, factStats).result;
          if (a.text !== b.text || a.unavailable !== b.unavailable)
            warnings.push(`skillcalc: the cut rows change ${record.id} ${a.key} at level ${String(level)}: "${a.text}" → "${b.text}"`);
        }
      }
    }
  }
  warnings.push(...formulaWarnings(bundle, input.statNames));
  return { bundle, hidden, legacyStrings, hiddenLines, hiddenFacts, uncertainLines, warnings: [...new Set(warnings)] };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The lines a fact is compared with: the per-level and pinned lines (not the synergy block) */
function shownLines(record: SkillCalcSkill): SkillCalcLine[] {
  return record.lines.filter((line) => !line.key.startsWith('dsc3'));
}

/**
 * The fact candidates a record keeps: classified like the lines (`classify` on a stand-in line that prints the values:
 * stat-dependent, unsupported, random and always-0 facts are left out), then left out when a shown line already has
 * their values at every level (`shownByLine`) or an earlier fact has the same text at every level. Keys `fact1`, … in
 * the kept order.
 */
function keptFacts(
  candidates: readonly FactCandidate[],
  record: SkillCalcSkill,
  source: SkillCalcSource,
  synergies: Readonly<Record<string, number>>,
  cap: (id: string) => number | null,
  tools: {
    textId: (text: string) => number;
    factStat: (stat: SkillCalcFactStat) => number;
    hiddenFacts: Partial<Record<HiddenFactReason, number>>;
    /** A stat with no item text (a control / attunement / ramp counter) */
    internalStat: (name: string) => boolean;
  }
): SkillCalcFact[] {
  const skip = (reason: HiddenFactReason) => {
    tools.hiddenFacts[reason] = (tools.hiddenFacts[reason] ?? 0) + 1;
  };
  const runs = LEVELS.map((level) => new CalcRun(source, record.id, defaultContext(record, { level })));
  // The page's synergy inputs at their caps: a fact 0 here and with none is 0 on the page (its other inputs are gates)
  const maxed = LEVELS.map(
    (level) => new CalcRun(source, record.id, defaultContext(record, { level, synergyPoints: maxSynergyPoints(record, source) }))
  );
  const inputs = new Set(synergyInputs(record, source).map((input) => input.id));
  // Words a tooltip line naming the fact may use: "Traps: 3", "Valkyries: 1", "Ticks every 1 second"
  const hints: Partial<Record<SkillCalcFact['kind'], string>> = {
    summons: `${record.id} total maximum traps ballistas`,
    pulse: 'ticks every',
  };
  const lineSeries: LineSeries[] = shownLines(record).map((line) => {
    const results = runs.map((run) => evaluateLine(line, run).result);
    return { values: results.map((result) => result.values), text: results.at(-1)?.text ?? '' };
  });
  const keptTexts: string[] = [];
  const kept: SkillCalcFact[] = [];
  for (const candidate of candidates) {
    const position = kept.length;
    const { fact } = candidate;
    const stand: SkillCalcLine = { key: factKey(position), type: 74, a: tools.textId('%d'), ca: fact.ca };
    const classified = classify(stand, record, source, synergies, cap);
    if (classified.hidden !== null) {
      skip(classified.hidden);
      continue;
    }
    // Another class skill the page offers no input for (Raven's Thunderclaws, Concentrate's Berserk): frozen at 0
    if ((classified.readSkills ?? []).some((id) => !inputs.has(id))) {
      skip('inputs');
      continue;
    }
    const out: SkillCalcFact = { ...fact };
    const stats = candidate.stat === undefined ? [] : [candidate.stat];
    if (candidate.stat !== undefined) out.stat = 0;
    const results = runs.map((run) => evaluateFact(out, position, run, stats));
    if (results.every(({ result }) => result.unavailable === true || result.text === '')) {
      skip('empty');
      continue;
    }
    // A control / attunement / ramp counter (Primal Savagery's skillcontrol4, Djinn Slayer's attunement): the value at 0
    if (fact.kind === 'stat' && results.some(({ reads }) => [...reads.stats].some((name) => tools.internalStat(name)))) {
      skip('internal');
      continue;
    }
    const zero = (run: CalcRun) => evaluateFact(out, position, run, stats).result.values.every((value) => value === 0);
    if (runs.every(zero) && maxed.every(zero)) {
      skip('gated');
      continue;
    }
    const texts = results.map(({ result }) => result.text).join('\n');
    const series = {
      display: results.map(({ result }) => (result.unavailable === true ? null : (result.values[0] ?? null))),
      raw: results.map(({ raw }) => raw),
      text: results.at(-1)?.result.text ?? '',
      ...(hints[fact.kind] === undefined ? {} : { hints: hints[fact.kind] }),
    };
    if (keptTexts.includes(texts) || shownByLine(series, lineSeries)) {
      skip('shown');
      continue;
    }
    keptTexts.push(texts);
    if (candidate.stat !== undefined) out.stat = tools.factStat(candidate.stat);
    if (classified.line.ulvl === true) out.ulvl = true;
    if (classified.line.blvl === true) out.blvl = true;
    // A formula that reads an unknown name (the game reads row / stat 0): uncertain, left out
    if ((classified.unknown ?? []).length > 0) {
      skip('uncertain');
      continue;
    }
    kept.push(out);
  }
  return kept;
}

/** Every formula cell of the bundle with where it is */
function formulaCells(bundle: SkillCalcBundle): [string, string][] {
  const cells: [string, string][] = [];
  for (const row of bundle.rows)
    for (const column of SKILL_FORMULA_COLUMNS) {
      const text = row[column];
      if (typeof text === 'string') cells.push([`${row.id}.${column}`, text]);
    }
  for (const row of bundle.missiles)
    for (const column of MISSILE_FORMULA_COLUMNS) {
      const text = row[column];
      if (typeof text === 'string') cells.push([`missile ${row.id}.${column}`, text]);
    }
  for (const skill of bundle.skills)
    for (const line of [...skill.lines, ...(skill.facts ?? []).map((fact, i) => ({ ...fact, cb: undefined, key: factKey(i) }))])
      for (const text of [line.ca, line.cb]) if (text !== undefined) cells.push([`${skill.id} ${line.key}`, text]);
  return cells;
}

/** The `stat('x')` names the bundle's formulas read, sorted */
function bundleStats(bundle: SkillCalcBundle): string[] {
  const stats = new Set<string>();
  for (const [, text] of formulaCells(bundle)) statLinks(compileCalc(text).node, stats);
  return [...stats].sort();
}

/** The stat names a formula reads (`stat('x'.accr)`) */
function statLinks(node: CalcNode, out: Set<string>): void {
  switch (node.kind) {
    case 'neg':
      statLinks(node.arg, out);
      return;
    case 'bin':
      statLinks(node.left, out);
      statLinks(node.right, out);
      return;
    case 'ternary':
      statLinks(node.cond, out);
      statLinks(node.then, out);
      statLinks(node.else, out);
      return;
    case 'call':
      if (node.name === 'stat' && node.args[0]?.kind === 'link') out.add(node.args[0].link.name);
      for (const arg of node.args) statLinks(arg, out);
      return;
    default:
      return;
  }
}

/**
 * Warnings on the formula cells the bundle holds: where the game's compiler ignores part of a formula (a character it
 * does not know, an unclosed parenthesis, left-over values) and `stat('x')` names that are not in itemstatcost.txt
 * (the game resolves an unknown link name to index 0; the calculator reads such a stat as stat 0, strength)
 */
function formulaWarnings(bundle: SkillCalcBundle, statNames: ReadonlySet<string> | undefined): string[] {
  const warnings: string[] = [];
  for (const [where, text] of formulaCells(bundle)) {
    const { node, notes } = compileCalc(text);
    for (const note of notes) warnings.push(`skillcalc: ${note} in "${text}" (${where})`);
    if (statNames === undefined) continue;
    const stats = new Set<string>();
    statLinks(node, stats);
    for (const stat of stats) if (!statNames.has(stat)) warnings.push(`skillcalc: stat "${stat}" is not in itemstatcost.txt (${where})`);
  }
  return warnings;
}
