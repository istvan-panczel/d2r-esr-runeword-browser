/**
 * The exact skills of item property lists for the skill peek (docs/features/SKILLS.md "Skill peek on item lines"): a
 * rendered line names a skill by its display name, which several skills may share (Amplify Damage / Amplify Damage
 * Aura, Lower Resist / Lower Resist Aura); the property's param names the one skill. Bundles carry these ids next to
 * their lines where the renderer has no other way to tell same-name skills apart.
 */
import type { SkillHint, SkillGrantHow } from '../engine/schema.ts';
import { GRANT_PROPERTIES } from './bundleSkillDetails.ts';

const SKILL_PROPERTIES: ReadonlySet<string> = new Set(GRANT_PROPERTIES);

/** A property that grants or casts a skill (its param names the skill) */
export function isSkillProperty(code: string): code is SkillGrantHow {
  return SKILL_PROPERTIES.has(code);
}

/** skills.txt row or `skill` name (a property param) → the `skill` id; null when unknown */
export type SkillIdOf = (param: string) => string | null;

interface ModLike {
  readonly code: string;
  readonly param: string | null;
}

/** The skills a property list names, once each (property order) */
export function skillHintsOf(mods: readonly ModLike[], skillIdOf: SkillIdOf): SkillHint[] {
  const hints: SkillHint[] = [];
  for (const mod of mods) {
    if (!isSkillProperty(mod.code) || mod.param === null) continue;
    const id = skillIdOf(mod.param);
    if (id === null || hints.some((hint) => hint.id === id && hint.how === mod.code)) continue;
    hints.push({ id, how: mod.code });
  }
  return hints;
}

/** skills.txt row (as written in a numeric param) → `skill` id for every numeric skill param of the lists, by row */
export function skillRowIds(mods: Iterable<ModLike>, skillIdOf: SkillIdOf): Record<string, string> {
  const rows = new Map<number, string>();
  for (const mod of mods) {
    if (!isSkillProperty(mod.code) || mod.param === null || !/^\d+$/.test(mod.param)) continue;
    const id = skillIdOf(mod.param);
    if (id !== null) rows.set(Number(mod.param), id);
  }
  return Object.fromEntries([...rows].sort(([a], [b]) => a - b).map(([row, id]) => [String(row), id]));
}
