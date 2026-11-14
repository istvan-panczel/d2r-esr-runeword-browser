/**
 * Skill levels and the skill stat columns (passive, item aura, buff), evaluated with the game-data formula evaluator.
 *
 * - Effective level, as D2MOO SKILLS_GetBonusSkillLevel / SKILLS_GetSkillLevel add it up: a class skill the character
 *   has (hard points, a +single-skill bonus or an oskill) gets hard + all skills + class skills + tab + element skills
 *   (item_elemskill of its EType) + single skill + oskills, the oskills counting at most +3 on the character's own class
 *   (OWN_CLASS_OSKILL_CAP; ESR's items add "oskill 3 + skill N" for more). Another class's skill or an item skill
 *   (oskills only) gets oskills + all skills + element skills + single skill. The total is clamped to 0..GAME_LEVEL_CAP
 *   (110, experience.txt MaxLvl). Which skills are in the list: D2MOO D2Game ITEMS/ItemMode.cpp, the stat callback
 *   that adds an item's skill (SKILLS_AddSkill) for any item_nonclassskill and for an item_singleskill of the wearer's
 *   own class. Hard points + all / class / tab / single are VERIFIED on the three ground-truth saves (skill-dependent
 *   numbers match), +all skills on another class's oskill on SpinToWin 2026-11-08 (Weapon Mastery 19, Frenzy attack
 *   rating 67,831 as in game). The oskill cap, element skills, the clamp and an own-class skill without hard points
 *   follow D2MOO (INFERRED, no ground truth has them; `levelIsInferred` marks such rows). Element skills read the
 *   skills.txt EType, as the in-game skill tree does: ESR's celestialrayone.dynamic-etype.toml changes some Warlock
 *   skills' element per cast (Void Blade mastery), which the sheet does not follow. The skill shrine's +2 (ESR: +2 /
 *   +4 / +6 by difficulty, shrine-rework.toml) is not counted: the sheet has no shrines.
 * - A passive skill (`passive` 1) gives its passivestat columns at its level only when it has a `passivestate`: Wisdom
 *   of Athulua has none and gives nothing (VERIFIED on Javazon).
 * - An item aura (item_aura, level = the stat's value) gives its aurastat columns evaluated on the current totals; its
 *   passivestat columns (ESR hides mechanics there: the Kill Ledger's row 827) are evaluated on the BASE (gf) attributes
 *   and the skills' HARD points (mechanism INFERRED, the numbers VERIFIED on Javazon). Enemy-only auras (aurafilter
 *   0x8000) give the owner nothing (skillEffects.ts).
 * - A buff (a selected own skill or proc) gives its aurastat and passivestat columns at its level, evaluated like an
 *   aura's aurastat columns. INFERRED, no buffed ground truth.
 */
import type { CharacterFile } from '../../parser/types';
import { BASE_SKILLS, CalcRun } from '@/features/game-data/engine/skillCalc/evaluate';
import { GAME_LEVEL_CAP } from '@/features/game-data/constants/levelCap';
import type { CharSheetSkill } from '@/features/game-data/engine/schema';
import { addStat, getStat, mergeInto, sumStat, type StatMap } from './statMap';
import type { SheetData } from './sheetData';

export interface SkillState {
  id: number;
  hard: number;
  level: number;
  bonus: { all?: number; cls?: number; tab?: number; elem?: number; single?: number; oskill?: number };
  /** What a game cap cut: the oskills before the own-class +3, the level before GAME_LEVEL_CAP; absent when none did */
  uncapped?: { oskill?: number; level?: number };
}

export interface SkillLevels {
  byId: Map<number, SkillState>;
  /** skills.txt names → hard points / levels, for the formulas */
  hardByName: Record<string, number>;
  levelByName: Record<string, number>;
}

/** The most item_nonclassskill adds to a skill of the character's own class (D2MOO SKILLS_GetBonusSkillLevel) */
export const OWN_CLASS_OSKILL_CAP = 3;

const nonZero = (parts: SkillState['bonus']): SkillState['bonus'] =>
  Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== 0));

const sumParts = (parts: SkillState['bonus']): number => Object.values(parts).reduce((total, value) => total + value, 0);

/** A skill's state from its hard points and bonus parts: the level clamped to 0..GAME_LEVEL_CAP, the caps recorded */
function skillState(id: number, hard: number, parts: SkillState['bonus'], rawOskill: number): SkillState {
  const total = hard + sumParts(parts);
  const level = Math.min(GAME_LEVEL_CAP, Math.max(0, total));
  const uncapped = {
    ...(rawOskill !== (parts.oskill ?? 0) ? { oskill: rawOskill } : {}),
    ...(total > GAME_LEVEL_CAP ? { level: total } : {}),
  };
  return { id, hard, level, bonus: nonZero(parts), ...(Object.keys(uncapped).length > 0 ? { uncapped } : {}) };
}

/**
 * Whether a level rests on a rule no ground truth checks yet: element skills, the own-class oskill cap, the 110 clamp,
 * or an own-class skill without hard points that an oskill or a single-skill bonus put in the list (D2MOO, INFERRED).
 * Hard points + all / class / tab / single and +all skills on another class's oskill are VERIFIED.
 */
export function levelIsInferred(state: SkillState, ownClassSkill: boolean): boolean {
  if (state.bonus.elem !== undefined || state.uncapped !== undefined) return true;
  return ownClassSkill && state.hard === 0 && Object.keys(state.bonus).length > 0;
}

/** Effective skill levels from the summed stats (items, sets, auras, passives, buffs) */
export function skillLevels(character: CharacterFile, data: SheetData, sum: StatMap): SkillLevels {
  const { stat } = data;
  const all = sumStat(sum, stat.item_allskills);
  const cls = getStat(sum, stat.item_addclassskills, character.classId);
  const elemOf = (skill: CharSheetSkill | undefined) => (skill?.elem === undefined ? 0 : getStat(sum, stat.item_elemskill, skill.elem));
  const hardById = new Map(character.skills.map((skill) => [skill.skillId, skill.points]));
  const byId = new Map<number, SkillState>();
  for (const skill of data.classSkills(character.classId)) {
    const hard = hardById.get(skill.n) ?? 0;
    const single = getStat(sum, stat.item_singleskill, skill.n);
    const rawOskill = getStat(sum, stat.item_nonclassskill, skill.n);
    const oskill = Math.min(OWN_CLASS_OSKILL_CAP, rawOskill);
    const tab = skill.tab === undefined ? 0 : getStat(sum, stat.item_addskill_tab, (character.classId << 3) | (skill.tab - 1));
    // In the character's skill list: learned, or added by an item's oskill or own-class single skill (D2MOO ItemMode.cpp)
    const known = hard > 0 || single > 0 || rawOskill > 0;
    const parts = known ? { all, cls, tab, elem: elemOf(skill), single, oskill } : {};
    byId.set(skill.n, skillState(skill.n, hard, parts, known ? rawOskill : 0));
  }
  // The skills every character has (Attack, Kick, Throw …): level 1
  for (const skill of data.bundle.skills)
    if (skill.cls === undefined && BASE_SKILLS.has(skill.row.id)) byId.set(skill.n, { id: skill.n, hard: 0, level: 1, bonus: {} });
  // Oskills of other classes and item skills: no class or tab bonus, no oskill cap
  for (const [id, value] of sum.get(stat.item_nonclassskill) ?? []) {
    if (byId.has(id) || value <= 0) continue;
    const parts = { all, elem: elemOf(data.skill(id)), single: getStat(sum, stat.item_singleskill, id), oskill: value };
    byId.set(id, skillState(id, 0, parts, value));
  }
  const hardByName: Record<string, number> = {};
  const levelByName: Record<string, number> = {};
  for (const state of byId.values()) {
    const name = data.skill(state.id)?.row.id;
    if (name === undefined) continue;
    if (state.hard > 0) hardByName[name] = state.hard;
    if (state.level > 0) levelByName[name] = state.level;
  }
  return { byId, hardByName, levelByName };
}

export interface EvalContext {
  charLevel: number;
  stats: Readonly<Record<string, number>>;
  hardByName: Readonly<Record<string, number>>;
  levelByName: Readonly<Record<string, number>>;
  unsupported: Set<string>;
}

/** One formula cell of a skill at a level (0 for an empty cell); unsupported reads are recorded */
export function evaluateColumn(
  data: SheetData,
  skill: CharSheetSkill,
  column: string,
  level: number,
  hard: number,
  ctx: EvalContext
): number {
  const row = data.calc.skill(skill.row.id);
  const text = row?.[column];
  if (text === undefined || text === '') return 0;
  if (typeof text === 'number') return text;
  const run = new CalcRun(data.calc, skill.row.id, {
    level,
    hardPoints: hard,
    charLevel: ctx.charLevel,
    skillHardPoints: ctx.hardByName,
    skillLevels: ctx.levelByName,
    stats: ctx.stats,
  });
  const value = run.formula(text);
  for (const what of run.reads.unsupported) ctx.unsupported.add(`${skill.row.id} ${column}: ${what}`);
  return value;
}

const PASSIVE_SLOTS = Array.from({ length: 14 }, (_, i) => i + 1);
const AURA_SLOTS = Array.from({ length: 6 }, (_, i) => i + 1);

function statOf(data: SheetData, skill: CharSheetSkill, column: string, unsupported: Set<string>): number | null {
  const name = skill.row[column];
  if (typeof name !== 'string' || name === '') return null;
  const id = data.statId(name);
  if (id === undefined) unsupported.add(`${skill.row.id} ${column}: unknown stat ${name}`);
  return id ?? null;
}

/** passivestat1-14 at a level */
export function passiveStats(data: SheetData, skill: CharSheetSkill, level: number, hard: number, ctx: EvalContext): StatMap {
  const out: StatMap = new Map();
  for (const k of PASSIVE_SLOTS) {
    const id = statOf(data, skill, `passivestat${String(k)}`, ctx.unsupported);
    if (id !== null) addStat(out, id, 0, evaluateColumn(data, skill, `passivecalc${String(k)}`, level, hard, ctx));
  }
  return out;
}

/** aurastat1-6 at a level */
export function auraStats(data: SheetData, skill: CharSheetSkill, level: number, hard: number, ctx: EvalContext): StatMap {
  const out: StatMap = new Map();
  for (const k of AURA_SLOTS) {
    const id = statOf(data, skill, `aurastat${String(k)}`, ctx.unsupported);
    if (id !== null) addStat(out, id, 0, evaluateColumn(data, skill, `aurastatcalc${String(k)}`, level, hard, ctx));
  }
  return out;
}

/** A selected buff's stats at a level: its aurastat columns, plus the passivestat columns of a non-passive skill */
export function buffStats(data: SheetData, skill: CharSheetSkill, level: number, hard: number, ctx: EvalContext): StatMap {
  const stats = auraStats(data, skill, level, hard, ctx);
  if (skill.row.passive !== 1) mergeInto(stats, passiveStats(data, skill, level, hard, ctx));
  return stats;
}

/** The stat names a skill's aura / passive columns name */
export function statNamesOf(skill: CharSheetSkill): string[] {
  const names = [
    ...AURA_SLOTS.map((k) => skill.row[`aurastat${String(k)}`]),
    ...PASSIVE_SLOTS.map((k) => skill.row[`passivestat${String(k)}`]),
  ];
  return [...new Set(names.filter((name): name is string => typeof name === 'string' && name !== ''))];
}

/** The skill's attack rating % at a level: ToHitCalc, else ToHit + (level − 1) × LevToHit */
export function skillToHit(data: SheetData, skill: CharSheetSkill, level: number, hard: number, ctx: EvalContext): number {
  if (level <= 0) return 0;
  if (skill.row.ToHitCalc !== undefined) return evaluateColumn(data, skill, 'ToHitCalc', level, hard, ctx);
  const num = (value: string | number | undefined) => (typeof value === 'number' ? value : 0);
  return num(skill.row.ToHit) + (level - 1) * num(skill.row.LevToHit);
}
