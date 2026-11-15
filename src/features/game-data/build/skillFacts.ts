/**
 * "From the game files": what skills.txt says about a skill that its tooltip does not (owner 2026-11-14: every skill
 * gets the facts, field labels and values from the files, never prose of ours).
 *
 * - Fixed facts (`buildStaticSkillFacts`, skilldetails.json `facts`): the speed stat of the animation (`anim`,
 *   `seqtrans`; not `UseAttackRate`, which only says the attack speed is updated after the skill), the weapon
 *   (`itypea1-3`, `etypea1-2`, `itypeb1-3`) and `range`, `InTown`, the shapeshift rule (`restrict`, `State1-3`, states.txt
 *   `restrict`), the mouse buttons (`leftskill`, `rightskill`), `interrupt`, `alwayshit`, `TargetCorpse`, `TargetAlly`,
 *   `enhanceable`, the item proc target (`ItemTarget`) and the summoned monster (`summon` → monstats.txt NameStr).
 * - Per-level facts (`factCandidates`, skillcalc.json `facts`): cooldown (`localdelay`), effect duration and radius
 *   (`auralencalc`, `aurarangecalc`; not for srvdofunc 124, whose state lifetime and range are no effect, nor the
 *   radius of the chain lightnings, srvdofunc 26, a search range), an aura's pulse (`perdelay`), the summon limit
 *   (`petmax`), the stats the skill sets (`aurastat1-6`, `passivestat1-14`, rendered with itemstatcost descfunc; control
 *   stats left out), the summon's skills (`sumskill1-5` at `sumsk1-5calc`), the damage of a skill without tooltip lines
 *   (approximate) and the weapon damage (`SrcDam`). bundleSkillCalc.ts classifies them like the lines (stat-dependent,
 *   unsupported and always-0 ones are left out) and drops the ones whose values the tooltip already shows.
 *
 * See docs/features/SKILLS.md ("Facts from the game files").
 */
import type {
  SkillCalcFact,
  SkillCalcFactStat,
  SkillDetail,
  SkillDetailsBundle,
  SkillFacts,
  SkillForms,
  SkillGrantHow,
  SkillSpeed,
} from '../engine/schema.ts';
import { ELEMENT_LABELS } from './bundleSkillDetails.ts';
import type { SkillFactPlugin } from './esrSources.ts';
import { parseToml } from './toml.ts';
import type { TsvRow, TsvTable } from './tsv.ts';

/**
 * What ESR's loader plugins change about the skills.txt columns the facts read (d2rloader/config, esrSources.ts
 * SKILL_FACT_PLUGIN_FILES); a missing file or `enabled = false` is the stock behaviour
 */
export interface SkillFactPlugins {
  /** skill-srcdam-calc: the calc column (1-10) whose formula, when above 0, is the skill's SrcDam (clamped to 255) */
  srcDamColumn: number | null;
  /** dynamic-etype: the calc column whose formula can change the skill's element per cast (tooltips keep EType) */
  etypeColumn: number | null;
  /** restrict-state-block: restrict 4 = not while one of the State1-3 states is on */
  restrictBlock: boolean;
  /** weapon-block-rules: the plugin decides which weapons let passive_weaponblock roll (claw pairs, swords) */
  weaponBlockRules: boolean;
}

export const STOCK_SKILL_FACT_PLUGINS: SkillFactPlugins = {
  srcDamColumn: null,
  etypeColumn: null,
  restrictBlock: false,
  weaponBlockRules: false,
};

export function readSkillFactPlugins(texts: Readonly<Record<SkillFactPlugin, string | null>>): SkillFactPlugins {
  const read = (text: string | null) =>
    new Map([...(text === null ? [] : parseToml(text).entries.values())].map((entry) => [entry.path, entry.value]));
  const column = (text: string | null, section: string) => {
    const values = read(text);
    const value = values.get(`${section}.calc_column`);
    return text !== null && values.get(`${section}.enabled`) !== false && typeof value === 'number' && value >= 1 && value <= 10
      ? value
      : null;
  };
  const on = (text: string | null, path: string) => text !== null && read(text).get(path) !== false;
  return {
    srcDamColumn: column(texts.srcDamCalc, 'srcdam'),
    etypeColumn: column(texts.dynamicEtype, 'dynamic_etype'),
    restrictBlock: on(texts.restrictStateBlock, 'restrict_state_block.enabled'),
    weaponBlockRules: on(texts.weaponBlockRules, 'enabled'),
  };
}

/** The calc code of a calc column (calc10 is `clc0`) */
const calcCode = (column: number) => `clc${String(column % 10)}`;

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Grants that only cast the skill through an item event: the animation, town and button rules do not apply */
const PROC_HOWS: ReadonlySet<SkillGrantHow> = new Set([
  'hit-skill',
  'att-skill',
  'gethit-skill',
  'kill-skill',
  'death-skill',
  'levelup-skill',
  'cast-skill',
  'takedmg-skill',
]);

/** A class-less skill that only item events cast (no usable-skill, charge, aura, scroll or basic grant) */
export function isProcOnly(detail: Pick<SkillDetail, 'cls' | 'origin' | 'grantedBy'>): boolean {
  if (detail.cls !== null || detail.origin !== undefined) return false;
  const grants = detail.grantedBy ?? [];
  return grants.length > 0 && grants.every((grant) => PROC_HOWS.has(grant.how));
}

const set = (row: TsvRow, column: string) => row.has(column) && row.str(column) === '1';
const text = (row: TsvRow, column: string) => (row.has(column) ? row.str(column) : '');

/** anim (and seqtrans for a sequence) → the speed stat */
function speedOf(anim: string, seqtrans: string): SkillSpeed | null {
  if (anim === 'SC') return 'cast';
  if (anim === 'A1' || anim === 'A2') return 'attack';
  if (anim === 'TH') return 'throw';
  if (anim === 'KK') return 'kick';
  if (/^S[1-4]$/.test(anim)) return 'special';
  if (anim === 'SQ') {
    if (seqtrans === 'SC') return 'sequence-cast';
    if (seqtrans === 'A1' || seqtrans === 'A2') return 'sequence-attack';
    return 'sequence';
  }
  return null;
}

const RANGES: Readonly<Partial<Record<string, SkillFacts['range']>>> = { h2h: 'melee', rng: 'ranged', both: 'both' };

export interface StaticFactsInput {
  skills: TsvTable;
  /** states.txt: the restricted states (`restrict` = 1) */
  states: TsvTable;
  monstats: TsvTable;
  strings: ReadonlyMap<string, string>;
  details: SkillDetailsBundle;
  /** An itemtypes.txt code's name (types.json) */
  typeName: (code: string) => string;
  plugins?: SkillFactPlugins;
}

export interface StaticFactsResult {
  /** By skills.txt id, every skill of `details` */
  facts: Map<string, SkillFacts>;
  /** SkillDetailsBundle.restrictedForms */
  restrictedForms: string[];
  warnings: string[];
}

/** Colour codes (ÿc@, ÿc4) of a monster name string */
const stripColours = (name: string) => name.replace(/ÿc./g, '').trim();

export function buildStaticSkillFacts(input: StaticFactsInput): StaticFactsResult {
  const warnings: string[] = [];
  const rows = new Map<string, TsvRow>();
  for (const row of input.skills.rows) if (row.str('skill') !== '' && !rows.has(row.str('skill'))) rows.set(row.str('skill'), row);
  const names = new Map(input.details.skills.map((skill) => [skill.id, skill.name]));
  // A state's form: the skill whose aurastate it is (wolf → Werewolf)
  const formOf = new Map<string, string>();
  for (const row of input.skills.rows) {
    const state = text(row, 'aurastate');
    if (state !== '' && !formOf.has(state)) formOf.set(state, names.get(row.str('skill')) ?? row.str('skill'));
  }
  const formName = (state: string) => formOf.get(state) ?? state;
  const restricted = input.states.rows.filter((row) => set(row, 'restrict')).map((row) => formName(row.str('state')));
  const monsters = new Map<string, TsvRow>();
  for (const row of input.monstats.rows) if (row.str('Id') !== '' && !monsters.has(row.str('Id'))) monsters.set(row.str('Id'), row);
  const types = (row: TsvRow, columns: readonly string[]) =>
    columns.map((column) => text(row, column)).flatMap((code) => (code === '' ? [] : [input.typeName(code)]));

  const plugins = input.plugins ?? STOCK_SKILL_FACT_PLUGINS;
  const facts = new Map<string, SkillFacts>();
  for (const detail of input.details.skills) {
    const row = rows.get(detail.id);
    if (row === undefined) {
      warnings.push(`skillfacts: skill "${detail.id}" not in skills.txt`);
      continue;
    }
    const passive = set(row, 'passive');
    const aura = set(row, 'aura') && !passive;
    const active = !passive && !aura;
    const procOnly = isProcOnly(detail);
    const out: SkillFacts = {};
    const speed = passive || aura || procOnly ? null : speedOf(text(row, 'anim'), text(row, 'seqtrans'));
    if (speed !== null) out.speed = speed;
    const allowed = types(row, ['itypea1', 'itypea2', 'itypea3']);
    const excluded = types(row, ['etypea1', 'etypea2']);
    const other = types(row, ['itypeb1', 'itypeb2', 'itypeb3']);
    // weapon-block-rules decides the weapons of passive_weaponblock (claw pairs or swords, any class): not the columns
    const weaponBlock =
      plugins.weaponBlockRules && range(1, 14).some((n) => text(row, `passivestat${String(n)}`) === 'passive_weaponblock');
    if ((allowed.length > 0 || excluded.length > 0) && !weaponBlock)
      out.weapon = { allowed, ...(excluded.length > 0 ? { excluded } : {}), ...(other.length > 0 ? { other } : {}) };
    // A passive makes no attack of its own: its range column says nothing
    const weaponRange = RANGES[text(row, 'range')];
    if (weaponRange !== undefined && !passive) out.range = weaponRange;
    if (!passive && !procOnly) out.inTown = set(row, 'InTown');
    // Item procs follow the shapeshift rule only with ItemUseRestrict 1 (Data Guide; restrict-state-block.toml)
    if (!passive && (!procOnly || set(row, 'ItemUseRestrict')))
      out.forms = formsOf(
        text(row, 'restrict'),
        [1, 2, 3].map((n) => text(row, `State${String(n)}`)),
        formName,
        plugins.restrictBlock
      );
    if (active && !procOnly) {
      const left = set(row, 'leftskill');
      const right = set(row, 'rightskill');
      if (!left && right) out.button = 'right';
      else if (left && !right) out.button = 'left';
      if (!set(row, 'interrupt')) out.notInterruptible = true;
    }
    if (set(row, 'alwayshit')) out.alwaysHits = true;
    const targets = [...(set(row, 'TargetCorpse') ? ['corpse' as const] : []), ...(set(row, 'TargetAlly') ? ['ally' as const] : [])];
    if (targets.length > 0) out.targets = targets;
    if (row.has('enhanceable') && !set(row, 'enhanceable')) out.notAllSkills = true;
    const itemEffect = text(row, 'ItemEffect');
    if ((itemEffect !== '' && itemEffect !== '0') || (detail.grantedBy ?? []).some((grant) => PROC_HOWS.has(grant.how))) {
      const target = Number(text(row, 'ItemTarget') || '0');
      if (target === 0 || target === 1 || target === 2 || target === 3 || target === 4) out.procTarget = target;
      else warnings.push(`skillfacts: ${detail.id} ItemTarget ${String(target)} is not a known code`);
    }
    const summon = text(row, 'summon');
    if (summon !== '') {
      const monster = monsters.get(summon);
      const key = monster === undefined ? '' : monster.str('NameStr');
      const name = input.strings.get(key);
      if (name === undefined) warnings.push(`skillfacts: ${detail.id} summons "${summon}" without a name string (left out)`);
      else out.summon = stripColours(name);
    }
    facts.set(detail.id, out);
  }
  return { facts, restrictedForms: restricted, warnings };
}

function formsOf(restrict: string, states: readonly string[], formName: (state: string) => string, restrictBlock: boolean): SkillForms {
  if (restrict === '1') return 'any';
  if (restrict === '2') return { only: states.filter((state) => state !== '').map(formName) };
  if (restrict === '3') return 'ends';
  if (restrict === '4' && restrictBlock) return { notWhile: states.filter((state) => state !== '').map(formName) };
  return 'human';
}

// --- per-level facts ---------------------------------------------------------------------------------------------

/**
 * Stats that are no effect of their own: ESR's control and bookkeeping stats (some borrow another stat's string:
 * whirlwindcontrol shows "Total Poison Resist"), the exclusive / progressive charge counters, the generic multiplier
 */
const CONTROL_STAT = /control|^exclusiveskill|^progressive_|^generictotalmultiplier$|^randomgenerator$|^skill_concentration$/i;
/** Poison and bleed damage stats are per frame in 256ths (the item text converts them with their length): left out */
const PER_FRAME_STAT = /^(poison|bleed)(min|max)dam$|^(poison|bleed)length$/;
/** descfuncs a stat fact can render without a param (skills, classes, monsters) */
const PARAMLESS_DESCFUNCS: ReadonlySet<number> = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 19, 20, 21]);
const PER_LEVEL_OPS: ReadonlySet<number> = new Set([2, 4, 5]);
/** srvdofunc whose auralencalc / aurarangecalc are a state's lifetime and a search range, not an effect (Wild Airs) */
const STATE_LIFETIME_FUNC = '124';
/** srvdofunc of the chain lightnings: aurarangecalc is the range to find the next target */
const CHAIN_FUNC = '26';
/** srvstfunc whose state lasts calc2 frames (Data Guide: "Use calc2 to control the duration for how long the caster unit has the state") */
const BERSERK_START_FUNC = '39';
/** Aura srvdofuncs that put their aurastat stats on the targets (celestialrayone.aura-zero-results.toml: 66 and 81) */
const TARGET_AURA_FUNCS: ReadonlySet<string> = new Set(['66', '81']);
/** srvdofunc of auras and curses: aurarangecalc is the effect's radius */
const RADIUS_FUNCS: ReadonlySet<string> = new Set(['30', '65', '66']);
/** The missile columns whose missile the skill fires (the first one with a `Skill` decides the damage row) */
const MISSILE_COLUMNS = ['srvmissile', 'srvmissilea', 'srvmissileb', 'srvmissilec'];

export interface FactCandidateInput {
  row: TsvRow;
  /** The skill has tooltip lines (the calculator shows some): no damage fact then */
  hasLines: boolean;
  /** itemstatcost.txt by Stat */
  stats: ReadonlyMap<string, TsvRow>;
  strings: ReadonlyMap<string, string>;
  /** missiles.txt by Missile */
  missiles: ReadonlyMap<string, TsvRow>;
  /** skills.txt ids */
  skillIds: ReadonlySet<string>;
  /** A skills.txt row's display name (its skilldesc name string), null when it has none */
  skillName: (id: string) => string | null;
  plugins?: SkillFactPlugins;
}

export interface FactCandidate {
  fact: SkillCalcFact;
  /** `stat` facts: the stat to render (bundleSkillCalc.ts stores it once in factStats) */
  stat?: SkillCalcFactStat;
}

const formulaOf = (row: TsvRow, column: string) => text(row, column).trim();

/** The stat as a stat fact renders it; null when it shows no effect of its own */
export function factStat(name: string, stats: ReadonlyMap<string, TsvRow>, strings: ReadonlyMap<string, string>): SkillCalcFactStat | null {
  if (CONTROL_STAT.test(name) || PER_FRAME_STAT.test(name)) return null;
  const row = stats.get(name);
  if (row === undefined) return null;
  const number = (column: string) => (row.has(column) && row.str(column) !== '' ? Number(row.str(column)) : 0);
  const descfunc = number('descfunc');
  if (!PARAMLESS_DESCFUNCS.has(descfunc)) return null;
  const resolve = (column: string) => {
    const key = text(row, column);
    return key === '' ? '' : (strings.get(key) ?? '');
  };
  const pos = resolve('descstrpos');
  if (pos === '') return null;
  const out: SkillCalcFactStat = { stat: name, descfunc, pos };
  const descval = number('descval');
  if (descval !== 0) out.descval = descval;
  const neg = resolve('descstrneg');
  if (neg !== '') out.neg = neg;
  const str2 = resolve('descstr2');
  if (str2 !== '') out.str2 = str2;
  const op = number('op');
  if (PER_LEVEL_OPS.has(op)) {
    out.op = op;
    out.opParam = number('op param');
  }
  const shift = number('ValShift');
  if (shift !== 0) out.shift = shift;
  return out;
}

/** skills.txt `range` of a skill that hits with the weapon: its SrcDam is a weapon damage share */
const WEAPON_RANGES: ReadonlySet<string> = new Set(['h2h', 'rng', 'both']);

/** A skill's per-level fact candidates in display order (bundleSkillCalc.ts classifies and deduplicates them) */
export function factCandidates(input: FactCandidateInput): FactCandidate[] {
  const { row } = input;
  const out: FactCandidate[] = [];
  const doFunc = text(row, 'srvdofunc');
  // Damage of a skill without tooltip lines: its own row, or the row its missile's Skill column names
  if (!input.hasLines) out.push(...damageCandidates(input));
  // Weapon damage of a skill that attacks with the weapon (Werewolf's SrcDam 128 is no hit of its own)
  // skill-srcdam-calc: a formula in its calc column, when above 0, replaces SrcDam (clamped to 255)
  const plugins = input.plugins ?? STOCK_SKILL_FACT_PLUGINS;
  const srcDam = Number(text(row, 'SrcDam') || '0');
  const srcDamCalc = plugins.srcDamColumn === null ? '' : formulaOf(row, `calc${String(plugins.srcDamColumn)}`);
  if (WEAPON_RANGES.has(text(row, 'range')) && (srcDam > 0 || srcDamCalc !== '')) {
    if (srcDamCalc === '' || plugins.srcDamColumn === null) out.push({ fact: { kind: 'weapon', ca: String(srcDam) } });
    else {
      const code = calcCode(plugins.srcDamColumn);
      out.push({
        fact: {
          kind: 'weapon',
          ca: `(${code}>0)?min(${code},255):${String(srcDam)}`,
          check: `ESR's skill-srcdam-calc plugin: calc${String(plugins.srcDamColumn)}, when above 0, replaces SrcDam (at most 255)`,
        },
      });
    }
  }
  // Stats it sets
  // Whose the aura stats are: a summon's; a target's when the skill (no aura) puts its only state on the targets, or the
  // same state on both (Fire Claws, Judgement, the curses); else the caster's (an aura's: the units in its radius)
  const targetState = text(row, 'auratargetstate');
  const ownState = text(row, 'aurastate');
  const on: SkillCalcFact['on'] =
    text(row, 'summon') !== ''
      ? 'summon'
      : (!set(row, 'aura') && targetState !== '' && (ownState === '' || ownState === targetState)) ||
          (set(row, 'aura') && TARGET_AURA_FUNCS.has(doFunc))
        ? 'target'
        : undefined;
  const statSlots = [
    ...range(1, 6).map((n) => ({ stat: `aurastat${String(n)}`, code: `ast${String(n)}`, aura: true })),
    ...range(1, 14).map((n) => ({ stat: `passivestat${String(n)}`, code: n < 10 ? `pst${String(n)}` : `ps${String(n)}`, aura: false })),
  ];
  for (const slot of statSlots) {
    const name = text(row, slot.stat);
    if (name === '') continue;
    const calc = slot.aura ? `aurastatcalc${slot.stat.slice(8)}` : `passivecalc${slot.stat.slice(11)}`;
    if (formulaOf(row, calc) === '') continue;
    const stat = factStat(name, input.stats, input.strings);
    if (stat === null) continue;
    const target = slot.aura ? on : on === 'summon' ? 'summon' : undefined;
    out.push({ fact: { kind: 'stat', ca: slot.code, ...(target === undefined ? {} : { on: target }) }, stat });
  }
  if (formulaOf(row, 'localdelay') !== '') out.push({ fact: { kind: 'cooldown', ca: formulaOf(row, 'localdelay') } });
  // srvstfunc 39 (BarStartBerserk in the Data Guide): calc2 is how long the caster has the state, not auralencalc
  if (text(row, 'srvstfunc') === BERSERK_START_FUNC) {
    if (formulaOf(row, 'calc2') !== '' && ownState !== '') out.push({ fact: { kind: 'duration', ca: 'clc2', from: 'calc2' } });
  } else if (formulaOf(row, 'auralencalc') !== '' && doFunc !== STATE_LIFETIME_FUNC) out.push({ fact: { kind: 'duration', ca: 'len' } });
  if (formulaOf(row, 'aurarangecalc') !== '' && doFunc !== STATE_LIFETIME_FUNC && doFunc !== CHAIN_FUNC)
    out.push({ fact: { kind: 'radius', ca: 'rng', ...(RADIUS_FUNCS.has(doFunc) ? {} : { approx: true as const }) } });
  if (formulaOf(row, 'perdelay') !== '' && (set(row, 'aura') || set(row, 'periodic')))
    out.push({ fact: { kind: 'pulse', ca: formulaOf(row, 'perdelay') } });
  if (formulaOf(row, 'petmax') !== '') out.push({ fact: { kind: 'summons', ca: 'pets' } });
  for (const n of range(1, 5)) {
    const skill = text(row, `sumskill${String(n)}`);
    const calc = formulaOf(row, `sumsk${String(n)}calc`);
    if (skill === '' || calc === '') continue;
    out.push({ fact: { kind: 'sumskill', ca: calc, name: input.skillName(skill) ?? skill } });
  }
  return out;
}

function damageCandidates(input: FactCandidateInput): FactCandidate[] {
  const { row } = input;
  const own = row.str('skill');
  let from = own;
  for (const column of MISSILE_COLUMNS) {
    const missile = input.missiles.get(text(row, column));
    const skill = missile === undefined ? '' : text(missile, 'Skill');
    if (skill === '') continue;
    if (input.skillIds.has(skill)) from = skill;
    break;
  }
  const code = (name: string) => (from === own ? name : `sklvl('${from}'.lvl.${name})`);
  // dynamic-etype: a formula in its calc column can turn the element into another one per cast
  const plugins = input.plugins ?? STOCK_SKILL_FACT_PLUGINS;
  const dynamic = plugins.etypeColumn !== null && formulaOf(row, `calc${String(plugins.etypeColumn)}`) !== '';
  const extra = {
    ...(from === own ? {} : { from }),
    ...(dynamic ? { check: `ESR's dynamic-etype plugin: calc${String(plugins.etypeColumn)} can change the element per cast` } : {}),
  };
  const element = text(row, 'EType');
  const out: FactCandidate[] = [];
  // Poison needs the per-frame / length conversion of the engine: left out
  if (element !== '' && element !== 'pois')
    out.push({ fact: { kind: 'damage', ca: code('edmn'), cb: code('edmx'), name: ELEMENT_LABELS[element] ?? element, ...extra } });
  out.push({ fact: { kind: 'damage', ca: code('pnma'), cb: code('pxma'), name: 'Physical', ...extra } });
  return out;
}

// --- deduplication -----------------------------------------------------------------------------------------------

/** Words of 4+ letters, lower case (the shared-label test of a constant fact) */
function words(value: string): Set<string> {
  return new Set(value.toLowerCase().match(/[a-z]{4,}/g) ?? []);
}

/** The numbers a shown fact value may appear as in a tooltip line (its display value, truncated, rounded, raw) */
function forms(display: number, raw: number): number[] {
  const value = Math.abs(display);
  return [value, Math.trunc(value), Math.round(value), Math.abs(raw)];
}

export interface FactSeries {
  /** The fact's first shown number per level (null where unavailable) */
  display: (number | null)[];
  /** The fact's ca value per level */
  raw: number[];
  /** The fact's text at the last level, and words a line naming it may use (a summon limit: the skill's name) */
  text: string;
  hints?: string;
}

export interface LineSeries {
  /** The line's shown numbers per level */
  values: number[][];
  text: string;
}

/**
 * The tooltip already shows the fact: some line has, at one position, the fact's value (in one of its forms) at every
 * level. A constant series also needs a shared word with the line ("Cooldown", "Radius"), so a fixed 1 second does not
 * match any line that reads 1.
 */
export function shownByLine(fact: FactSeries, lines: readonly LineSeries[]): boolean {
  const constant = new Set(fact.display).size <= 1;
  const factWords = [...words(`${fact.text} ${fact.hints ?? ''}`)];
  // "valkyrie" names "Valkyries: 1"
  const related = (word: string) => factWords.some((own) => word.startsWith(own) || own.startsWith(word));
  return lines.some((line) => {
    if (constant && ![...words(line.text)].some(related)) return false;
    const positions = Math.max(0, ...line.values.map((values) => values.length));
    return range(0, positions - 1).some((k) =>
      fact.display.every((display, level) => {
        const value = line.values.at(level)?.at(k);
        if (display === null || value === undefined) return false;
        return forms(display, fact.raw.at(level) ?? 0).includes(Math.abs(value));
      })
    );
  });
}
