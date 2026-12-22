/**
 * "From the game files": what skills.txt says about a skill that its tooltip does not (owner 2026-11-14: every skill
 * gets the facts, field labels and values from the files, never prose of ours).
 *
 * - Fixed facts (`buildStaticSkillFacts`, skilldetails.json `facts`): the speed stat of the animation (`anim`,
 *   `seqtrans`; not `UseAttackRate`, which only says the attack speed is updated after the skill), the weapon
 *   (`itypea1-3`, `etypea1-2`, `itypeb1-3`), `InTown`, the shapeshift rule (`restrict`, `State1-3`, states.txt
 *   `restrict`), the mouse buttons (`leftskill`, `rightskill`), `interrupt`, `alwayshit`, `TargetCorpse`, `TargetAlly`,
 *   `enhanceable`, the item proc target (`ItemTarget`) and the summoned monster (`summon` → monstats.txt NameStr).
 * - Per-level facts (`factCandidates`, skillcalc.json `facts`): cooldown (`localdelay`), an active aura's pulse
 *   (`perdelay`), the summon limit (`petmax`), the stats the skill sets on the caster (`aurastat1-6`, `passivestat1-14`,
 *   rendered with itemstatcost descfunc; control stats left out) and the summon's skills (`sumskill1-5` at
 *   `sumsk1-5calc`). bundleSkillCalc.ts classifies them like the lines (stat-dependent, unsupported and always-0 ones
 *   are left out) and drops the ones whose values the tooltip already shows. Only facts whose meaning is certain (owner
 *   rule 2026-11-15): durations, radii, weapon damage, damage, `range` and the stats of summons / targets were removed.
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
import { GAME_LEVEL_CAP } from '../constants/levelCap.ts';
import type { SkillFactPlugin } from './esrSources.ts';
import { parseToml } from './toml.ts';
import type { TsvRow, TsvTable } from './tsv.ts';

/**
 * What ESR's loader plugins change about the skills.txt columns the facts read (d2rloader/config, esrSources.ts
 * SKILL_FACT_PLUGIN_FILES); a missing file or `enabled = false` is the stock behaviour
 */
export interface SkillFactPlugins {
  /** restrict-state-block: restrict 4 = not while one of the State1-3 states is on */
  restrictBlock: boolean;
  /** weapon-block-rules: the plugin decides which weapons let passive_weaponblock roll (claw pairs, swords) */
  weaponBlockRules: boolean;
  /**
   * cast-on-cast (`enabled` and `cast_trigger`): a finished cast fires the doactive item event ("on Casting a Skill")
   * when "the caster is in the cast animation (mode 10)", "the skill is not an aura" and "it is a real cast that pays
   * its cost"
   */
  castOnCast: boolean;
}

export const STOCK_SKILL_FACT_PLUGINS: SkillFactPlugins = {
  restrictBlock: false,
  weaponBlockRules: false,
  castOnCast: false,
};

export function readSkillFactPlugins(texts: Readonly<Record<SkillFactPlugin, string | null>>): SkillFactPlugins {
  const read = (text: string | null) =>
    new Map([...(text === null ? [] : parseToml(text).entries.values())].map((entry) => [entry.path, entry.value]));
  const on = (text: string | null, path: string) => text !== null && read(text).get(path) !== false;
  return {
    restrictBlock: on(texts.restrictStateBlock, 'restrict_state_block.enabled'),
    weaponBlockRules: on(texts.weaponBlockRules, 'enabled'),
    castOnCast:
      on(texts.castOnCast, 'celestialrayone.cast-on-cast.enabled') && on(texts.castOnCast, 'celestialrayone.cast-on-cast.cast_trigger'),
  };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Grants that only cast the skill through an item event: the animation, town and button rules do not apply */
const PROC_HOWS: ReadonlySet<SkillGrantHow> = new Set([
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

/** A class-less skill that only item events cast (no usable-skill, charge, aura, scroll or basic grant) */
export function isProcOnly(detail: Pick<SkillDetail, 'cls' | 'origin' | 'grantedBy'>): boolean {
  if (detail.cls !== null || detail.origin !== undefined) return false;
  const grants = detail.grantedBy ?? [];
  return grants.length > 0 && grants.every((grant) => PROC_HOWS.has(grant.how));
}

/**
 * A class-less skill that items only give as an aura ("Level N … Aura When Equipped"): the item keeps it on and nothing
 * casts it, so the facts of a cast (speed, button, interruption, shapeshift forms, cast-on-cast) say nothing about it,
 * whatever its row's animation and mana columns hold (ESR 3.4: Fade Aura, Venom Aura, … are copies of class skills
 * without `aura` 1)
 */
export function isItemAuraOnly(detail: Pick<SkillDetail, 'cls' | 'origin' | 'grantedBy'>): boolean {
  if (detail.cls !== null || detail.origin !== undefined) return false;
  const grants = detail.grantedBy ?? [];
  return grants.length > 0 && grants.every((grant) => grant.how === 'aura');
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

/** skills.txt mana / lvlmana: the cost is above 0 at every skill level (in 256ths; minmana is not read) */
function costsMana(row: TsvRow): boolean {
  const number = (column: string) => Number(text(row, column) || '0');
  const mana = number('mana');
  const perLevel = number('lvlmana');
  return mana > 0 && mana + (GAME_LEVEL_CAP - 1) * Math.min(0, perLevel) > 0;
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
    // An item aura without the `aura` column: kept on by the item, so not a cast either (and not called an aura row)
    const itemAura = !passive && !aura && isItemAuraOnly(detail);
    const active = !passive && !aura && !itemAura;
    const procOnly = isProcOnly(detail);
    // A hireling's own copy: monsters play monanim, and town / shapeshift rules are the player's
    const hireling = detail.origin === 'mercenary';
    const out: SkillFacts = {};
    const speed = passive || aura || itemAura || procOnly || hireling ? null : speedOf(text(row, 'anim'), text(row, 'seqtrans'));
    if (speed !== null) out.speed = speed;
    const allowed = types(row, ['itypea1', 'itypea2', 'itypea3']);
    const excluded = types(row, ['etypea1', 'etypea2']);
    const other = types(row, ['itypeb1', 'itypeb2', 'itypeb3']);
    // weapon-block-rules decides the weapons of passive_weaponblock (claw pairs or swords, any class): not the columns
    const weaponBlock =
      plugins.weaponBlockRules && range(1, 14).some((n) => text(row, `passivestat${String(n)}`) === 'passive_weaponblock');
    // Whether an item-triggered cast checks the weapon columns is not known: none for skills only procs cast
    if ((allowed.length > 0 || excluded.length > 0) && !weaponBlock && !procOnly)
      out.weapon = { allowed, ...(excluded.length > 0 ? { excluded } : {}), ...(other.length > 0 ? { other } : {}) };
    // skills.txt `range` is not shown: traps, Conduit, Kick and the wereform attacks show it does not mean "needs a
    // melee / ranged weapon" in game (review 2026-11-15)
    if (!passive && !procOnly && !hireling) out.inTown = set(row, 'InTown');
    // Auras and passives are never blocked (restrict-state-block.toml: the game classifies them before it reads
    // restrict); item procs follow restrict only with ItemUseRestrict 1 (Data Guide)
    if (!passive && !aura && !itemAura && !hireling && (!procOnly || set(row, 'ItemUseRestrict'))) {
      const states = [1, 2, 3].map((n) => text(row, `State${String(n)}`));
      // A state no skill sets has no name a player knows (ESR 3.4: Fanatic Swing restrict 4 in `dragonstaff`, which
      // only monstats.txt names): the rule is left out rather than shown with the internal state id
      const unnamed = ['2', '4'].includes(text(row, 'restrict')) ? states.filter((state) => state !== '' && !formOf.has(state)) : [];
      if (unnamed.length > 0)
        warnings.push(
          `skillfacts: ${detail.id} restrict ${text(row, 'restrict')} names the state ${unnamed.join(', ')}, which no skill sets (form rule left out)`
        );
      else out.forms = formsOf(text(row, 'restrict'), states, formName, plugins.restrictBlock);
    }
    if (active && !procOnly && !hireling) {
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
    // ItemTarget 0 / 4 ("the attacker") read as yourself for an on-striking proc: only the unambiguous codes 1-3
    if ((itemEffect !== '' && itemEffect !== '0') || (detail.grantedBy ?? []).some((grant) => PROC_HOWS.has(grant.how))) {
      const target = Number(text(row, 'ItemTarget') || '0');
      if (target === 1 || target === 2 || target === 3) out.procTarget = target;
      else if (target !== 0 && target !== 4) warnings.push(`skillfacts: ${detail.id} ItemTarget ${String(target)} is not a known code`);
    }
    // pettype none: a placeholder monster (Bone Wall's "an evil force"), no summon
    const summon = text(row, 'pettype') === 'none' ? '' : text(row, 'summon');
    if (summon !== '') {
      const monster = monsters.get(summon);
      const key = monster === undefined ? '' : monster.str('NameStr');
      const name = input.strings.get(key);
      if (name === undefined) warnings.push(`skillfacts: ${detail.id} summons "${summon}" without a name string (left out)`);
      else out.summon = stripColours(name);
    }
    // cast-on-cast.toml: yes for a cast in the cast animation (anim SC = mode 10) that costs mana at every level; no for
    // an aura. Left out where the files do not settle it: a 0-mana cast (whether it "pays its cost"), a cost that drops
    // to 0 (Teleport), sequences (anim SQ), attacks, passives, skills only item procs cast (procs never trigger it) and
    // hireling copies
    if (plugins.castOnCast && !procOnly && !hireling) {
      if (aura) out.castOnCast = false;
      else if (active && text(row, 'anim') === 'SC' && costsMana(row)) out.castOnCast = true;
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
/** srvstfunc of the charge / stack skills (Maul, Feral Rage): the aurastatcalc is not the value a stack gives */
const STACK_START_FUNC = '56';
/** Aura srvdofuncs that put their aurastat stats on the targets (celestialrayone.aura-zero-results.toml: 66 and 81) */
const TARGET_AURA_FUNCS: ReadonlySet<string> = new Set(['66', '81']);
/** ESR's short-lived bookkeeping states on the caster (srvstfunc 39 calc2 lifetimes): their stats read as permanent */
const BOOKKEEPING_STATES: ReadonlySet<string> = new Set(['pierce', 'skilldamagestate']);
/** SorDoHydra: creates its pets without reading petmax (the tooltip's "Max Hydras" is the limit) */
const HYDRA_FUNC = '144';
/**
 * Facts left out after the 2026-11-15 review (owner rule: uncertain facts are not shown): per skill the kinds and why.
 * The skill's other facts stay.
 */
const UNCERTAIN: Readonly<Record<string, { kinds: readonly SkillCalcFact['kind'][]; reason: string }>> = {
  'Warm Up': { kinds: ['stat'], reason: 'the buff stacks per cast; the aurastatcalc is one stack' },
  Cleansing: { kinds: ['stat'], reason: 'the tooltip prints 100 minus the stat (Poison Duration Reduced by: +34% where the stat is 66)' },
  'Bloodraven Charge Raven': { kinds: ['summons'], reason: "petmax 250 is a technical cap of the proc's raven swarm" },
  'Cyclone Armor': { kinds: ['stat'], reason: "the +1% mana regen comes from the formula's non-enhanced branch: a stand-in" },
  Consume: { kinds: ['pulse'], reason: 'a Warlock skill function the Data Guide does not describe: what perdelay drives is unknown' },
  'Eldritch Blast': {
    kinds: ['pulse'],
    reason: 'a Warlock skill function the Data Guide does not describe: what perdelay drives is unknown',
  },
};
const uncertain = (skill: string, kind: SkillCalcFact['kind']) => (skill in UNCERTAIN ? UNCERTAIN[skill].kinds.includes(kind) : false);

export interface FactCandidateInput {
  row: TsvRow;
  /** itemstatcost.txt by Stat */
  stats: ReadonlyMap<string, TsvRow>;
  strings: ReadonlyMap<string, string>;
  /** A skills.txt row's display name (its skilldesc name string), null when it has none */
  skillName: (id: string) => string | null;
  /** Only item procs cast the skill (isProcOnly) */
  procOnly?: boolean;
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

/** A stat with no item text: ESR's control, attunement and ramp counters (a fact reading one is left out) */
export function isInternalStat(name: string, stats: ReadonlyMap<string, TsvRow>): boolean {
  const row = stats.get(name);
  if (row === undefined) return true;
  const descfunc = row.has('descfunc') ? row.str('descfunc') : '';
  return CONTROL_STAT.test(name) || descfunc === '' || descfunc === '0';
}

/**
 * A skill's per-level fact candidates in display order (bundleSkillCalc.ts classifies and deduplicates them). Only
 * facts whose meaning is certain (owner 2026-11-15): no durations, radii, weapon damage or damage, no stats set on a
 * summon or a target, none of a stack skill or a bookkeeping state.
 */
export function factCandidates(input: FactCandidateInput): FactCandidate[] {
  const { row } = input;
  const out: FactCandidate[] = [];
  const doFunc = text(row, 'srvdofunc');
  const aura = set(row, 'aura');
  const summons = text(row, 'summon') !== '' || text(row, 'pettype') !== '';
  // Stats it sets on the caster: not a summon's (a summon skill's stats are its pet's; Bind Demon's passivestats go to
  // the bound demon, bound-demon-scaling.toml), not a target's (a skill with a target state; an offensive aura's
  // aurastats), not a stack skill's, not a bookkeeping state's, not a reviewed uncertain one
  const statsUncertain =
    summons ||
    text(row, 'srvstfunc') === STACK_START_FUNC ||
    BOOKKEEPING_STATES.has(text(row, 'aurastate')) ||
    uncertain(row.str('skill'), 'stat');
  const auraStatsOnTargets = aura ? TARGET_AURA_FUNCS.has(doFunc) : text(row, 'auratargetstate') !== '';
  const statSlots = [
    ...range(1, 6).map((n) => ({ stat: `aurastat${String(n)}`, code: `ast${String(n)}`, aura: true })),
    ...range(1, 14).map((n) => ({ stat: `passivestat${String(n)}`, code: n < 10 ? `pst${String(n)}` : `ps${String(n)}`, aura: false })),
  ];
  for (const slot of statSlots) {
    if (statsUncertain || (slot.aura && auraStatsOnTargets)) break;
    const name = text(row, slot.stat);
    if (name === '') continue;
    const calc = slot.aura ? `aurastatcalc${slot.stat.slice(8)}` : `passivecalc${slot.stat.slice(11)}`;
    if (formulaOf(row, calc) === '') continue;
    const stat = factStat(name, input.stats, input.strings);
    if (stat === null) continue;
    out.push({ fact: { kind: 'stat', ca: slot.code }, stat });
  }
  if (formulaOf(row, 'localdelay') !== '') out.push({ fact: { kind: 'cooldown', ca: formulaOf(row, 'localdelay') } });
  // A passive aura's perdelay (Wild Airs, Wyrm Wrap: srvdofunc 124) drives something unclear: left out
  if (formulaOf(row, 'perdelay') !== '' && (aura || set(row, 'periodic')) && !set(row, 'passive') && !uncertain(row.str('skill'), 'pulse'))
    out.push({ fact: { kind: 'pulse', ca: formulaOf(row, 'perdelay') } });
  // Not the hydras' (SorDoHydra reads no petmax) nor a proc's (Bloodraven's 250 is a technical cap)
  if (formulaOf(row, 'petmax') !== '' && doFunc !== HYDRA_FUNC && input.procOnly !== true && !uncertain(row.str('skill'), 'summons'))
    out.push({ fact: { kind: 'summons', ca: 'pets' } });
  // The summon's skills: only on a skill that summons (Consume, Hex Purge, … cast subskills), by display name
  for (const n of range(1, 5)) {
    if (text(row, 'summon') === '') break;
    const skill = text(row, `sumskill${String(n)}`);
    const calc = formulaOf(row, `sumsk${String(n)}calc`);
    const name = skill === '' ? null : input.skillName(skill);
    if (name === null || calc === '') continue;
    out.push({ fact: { kind: 'sumskill', ca: calc, name } });
  }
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
