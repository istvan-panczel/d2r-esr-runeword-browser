/**
 * A skill's per-level facts (skillcalc.json `facts`): values from skills.txt the tooltip does not show, evaluated with
 * the same calculator as the tooltip lines and returned as `SkillLineResult`s (key `fact1`, …, block `level`, type 0),
 * so the Skills page draws them like the lines. Built by `build/skillFacts.ts`; see docs/features/SKILLS.md ("Facts from
 * the game files").
 *
 * | kind       | value                                   | shown as                                  |
 * | ---------- | --------------------------------------- | ----------------------------------------- |
 * | `cooldown` | localdelay, frames                      | "Cooldown: 1 s" (25 frames = 1 second)    |
 * | `duration` | auralencalc, frames                     | "Effect duration: 2.2 s"                  |
 * | `radius`   | aurarangecalc, sub-tiles                | "Effect radius: 4 yards" (× 2/3)          |
 * | `pulse`    | perdelay of an aura, frames             | "Pulse interval: 0.4 s"                   |
 * | `summons`  | petmax                                  | "Summon limit: 3"                         |
 * | `stat`     | aurastatcalc / passivecalc              | the stat's item text (itemstatcost descfunc), "Summon: " / "Target: " in front when it is set on them |
 * | `sumskill` | sumsk1-5calc                            | "Summon skill: Dodge, level 4"            |
 * | `damage`   | edmn / edmx or pnma / pxma (ca, cb)      | "Fire Damage: 440-640"                    |
 * | `weapon`   | SrcDam, 128ths                          | "Weapon Damage: 125%"                     |
 */
import type { SkillCalcFact, SkillCalcFactStat, SkillCalcSkill } from '../schema.ts';
import { renderStat, statValue, type DescContext } from '../stats/descfunc.ts';
import { formatSigned, formatValue } from '../stats/sprintf.ts';
import type { StatDef } from '../stats/types.ts';
import { CalcRun, type CalcReads, type SkillCalcContext, type SkillCalcSource } from './evaluate.ts';
import { oneDecimal, type SkillLineResult } from './lines.ts';
import { markNumber, splitMarked } from './text.ts';

/** Frames per second (Data Guide: "25 frames = 1 second") */
export const FRAMES_PER_SECOND = 25;

/** Frames as seconds, one decimal at most */
export function frameSeconds(frames: number): number {
  return oneDecimal(frames / FRAMES_PER_SECOND);
}

/** Sub-tiles as yards (× 2/3, as ESR's radius tooltips print `rng*2/3`), one decimal at most */
export function subtileYards(subtiles: number): number {
  return oneDecimal((subtiles * 2) / 3);
}

/** SrcDam (128ths) as a percent, one decimal at most */
export function srcDamPercent(value: number): number {
  return oneDecimal((value * 100) / 128);
}

/** The stat renderer's context: the bundle's strings are resolved already, so the lookups stay empty */
const STAT_CONTEXT: DescContext = {
  strings: new Map(),
  skills: { skill: () => null, skillId: () => null, classText: () => null, classIndex: () => null },
  monsterNames: [],
  monTypeNames: [],
};

function statDef(stat: SkillCalcFactStat): StatDef {
  return {
    stat: stat.stat,
    op: stat.op ?? 0,
    opParam: stat.opParam ?? 0,
    descpriority: 0,
    descfunc: stat.descfunc,
    descval: stat.descval ?? 0,
    descstrpos: stat.pos,
    descstrneg: stat.neg ?? '',
    descstr2: stat.str2 ?? '',
    dgrp: 0,
    dgrpfunc: 0,
    dgrpval: 0,
    dgrpstrpos: '',
    dgrpstrneg: '',
    dgrpstr2: '',
  };
}

/** The number a stat line shows for a value (descfunc.ts: the per-level divisor, ×100/128, negated) */
function shownStatValue(stat: SkillCalcFactStat, value: number): number {
  const shown = statValue({ min: value, max: value }, { op: stat.op ?? 0, opParam: stat.opParam ?? 0 }).min;
  if (stat.descfunc === 5 || stat.descfunc === 10) return Math.floor((shown * 100) / 128);
  if (stat.descfunc === 20 || stat.descfunc === 21) return -shown;
  return shown;
}

/**
 * A stat's item text for a skill value (stored in 2^shift units), its number marked for `splitMarked`; null when the
 * stat shows nothing (descfunc 0, an empty string)
 */
export function statFactText(stat: SkillCalcFactStat, raw: number): string | null {
  const value = raw / 2 ** (stat.shift ?? 0);
  const lines = renderStat({ stat: stat.stat, param: '', min: value, max: value }, statDef(stat), STAT_CONTEXT);
  const text = lines.join(' ').trim();
  if (text === '') return null;
  const shown = shownStatValue(stat, value);
  for (const [written, signed] of [
    [formatSigned(shown), true],
    [formatValue(shown), false],
  ] as const) {
    const at = text.indexOf(written);
    if (at !== -1) return `${text.slice(0, at)}${markNumber(shown, signed && shown >= 0)}${text.slice(at + written.length)}`;
  }
  return text;
}

const STAT_PREFIX: Readonly<Record<NonNullable<SkillCalcFact['on']>, string>> = { summon: 'Summon: ', target: 'Target: ' };

/** The key of a record's fact by its position: `fact1`, `fact2`, … */
export function factKey(position: number): string {
  return `fact${String(position + 1)}`;
}

const DURATION_CHECK =
  "skills.txt auralencalc: how long the skill's state lasts; whether that is on you or on the target depends on the skill's function";
const CALC2_DURATION_CHECK =
  'skills.txt calc2 of a srvstfunc 39 skill: how long the caster has its state (Data Guide); what the state does depends on the skill';
const RADIUS_CHECK = "skills.txt aurarangecalc: the range of the skill's state; what it covers depends on the skill's function";
const WEAPON_CHECK = 'skills.txt SrcDam: the share of the weapon damage the skill adds; whether its function uses it depends on the skill';
const ON_CHECK: Readonly<Record<NonNullable<SkillCalcFact['on']>, string>> = {
  summon: "A skill that summons: its aura and passive stats are read as the summon's",
  target: "A skill that puts its state on its targets (skills.txt auratargetstate): its aura stats are read as the target's",
};

/** Why a fact is approximate or not checked in game yet (shown as "Not checked in game yet"); undefined when neither */
export function factCheck(fact: SkillCalcFact): string | undefined {
  const reasons: string[] = [];
  if (fact.kind === 'duration') reasons.push(fact.from === 'calc2' ? CALC2_DURATION_CHECK : DURATION_CHECK);
  if (fact.kind === 'radius' && fact.approx === true) reasons.push(RADIUS_CHECK);
  if (fact.kind === 'weapon') reasons.push(WEAPON_CHECK);
  if (fact.kind === 'damage')
    reasons.push(
      `Approximate: ${fact.from === undefined ? "the skill's own skills.txt damage columns" : `the damage columns of skills.txt row "${fact.from}" (its missile's Skill)`}; the missile it fires may scale or replace them`
    );
  if (fact.on !== undefined) reasons.push(ON_CHECK[fact.on]);
  if (fact.check !== undefined) reasons.push(fact.check);
  return reasons.length === 0 ? undefined : reasons.join('; ');
}

/** The marked text of a fact for its values; null when it shows nothing */
function factText(fact: SkillCalcFact, va: number, vb: number | undefined, stats: readonly SkillCalcFactStat[]): string | null {
  const seconds = (label: string) => `${label}: ${markNumber(frameSeconds(va), false)} s`;
  switch (fact.kind) {
    case 'cooldown':
      return seconds('Cooldown');
    case 'duration':
      return seconds('Effect duration');
    case 'pulse':
      return seconds('Pulse interval');
    case 'radius':
      return `Effect radius: ${markNumber(subtileYards(va), false)} yards`;
    case 'summons':
      return `Summon limit: ${markNumber(va, false)}`;
    case 'sumskill':
      return `Summon skill: ${fact.name ?? '?'}, level ${markNumber(va, false)}`;
    case 'weapon':
      return `Weapon Damage: ${markNumber(srcDamPercent(va), false)}%`;
    case 'damage': {
      const max = vb ?? va;
      const value = max === va ? markNumber(va, false) : `${markNumber(va, false)}-${markNumber(max, false)}`;
      return `${fact.name ?? 'Physical'} Damage: ${value}`;
    }
    case 'stat': {
      const stat = fact.stat === undefined ? undefined : stats[fact.stat];
      const text = stat === undefined ? null : statFactText(stat, va);
      return text === null ? null : `${fact.on === undefined ? '' : STAT_PREFIX[fact.on]}${text}`;
    }
  }
}

export interface EvaluatedFact {
  result: SkillLineResult;
  reads: CalcReads;
  /** ca / cb values */
  raw: [number, number | undefined];
}

/** Evaluates one fact (`position` in the record: its key) with a run (shared by the facts of a skill at one context) */
export function evaluateFact(fact: SkillCalcFact, position: number, run: CalcRun, stats: readonly SkillCalcFactStat[]): EvaluatedFact {
  run.resetReads();
  const va = run.formula(fact.ca);
  const vb = fact.cb === undefined ? undefined : run.formula(fact.cb);
  const reads: CalcReads = {
    ...run.reads,
    stats: new Set(run.reads.stats),
    skills: new Set(run.reads.skills),
    unsupported: new Set(run.reads.unsupported),
    unknown: new Set(run.reads.unknown),
  };
  const check = factCheck(fact);
  const base: Omit<SkillLineResult, 'text' | 'values' | 'before' | 'span' | 'after'> = {
    key: factKey(position),
    block: 'level',
    type: 0,
    readsCharLevel: fact.ulvl === true,
    readsHardPoints: fact.blvl === true,
    ...(check === undefined ? {} : { check }),
  };
  const marked = reads.unsupported.size > 0 || reads.random ? null : factText(fact, va, vb, stats);
  if (marked === null)
    return { result: { ...base, text: '', values: [], before: '', span: '', after: '', unavailable: true }, reads, raw: [va, vb] };
  return { result: { ...base, ...splitMarked(marked) }, reads, raw: [va, vb] };
}

/** The skill's facts for one character state, in the record's order */
export function evaluateFacts(
  skill: SkillCalcSkill,
  source: SkillCalcSource,
  ctx: SkillCalcContext,
  stats: readonly SkillCalcFactStat[] = []
): SkillLineResult[] {
  const facts = skill.facts ?? [];
  if (facts.length === 0) return [];
  const run = new CalcRun(source, skill.id, ctx);
  return facts.map((fact, i) => evaluateFact(fact, i, run, stats).result);
}
