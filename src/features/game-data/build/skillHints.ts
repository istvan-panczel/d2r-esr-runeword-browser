/**
 * The exact skills of item property lists for the skill peek (docs/features/SKILLS.md "Skill peek on item lines"): a
 * rendered line names a skill by its display name, which several skills may share (Amplify Damage / Amplify Damage
 * Aura, Lower Resist / Lower Resist Aura); the property's param names the one skill. Bundles carry these ids next to
 * their lines where the renderer has no other way to tell same-name skills apart.
 */
import type { SkillHint, SkillPropertyHow } from '../engine/schema.ts';
import { GRANT_PROPERTIES } from './bundleSkillDetails.ts';

const SKILL_PROPERTIES: ReadonlySet<string> = new Set(GRANT_PROPERTIES);

/** A property that grants or casts a skill (its param names the skill) */
export function isSkillProperty(code: string): code is SkillPropertyHow {
  return SKILL_PROPERTIES.has(code);
}

/** skills.txt row or `skill` name (a property param) → the `skill` id; null when unknown */
export type SkillIdOf = (param: string) => string | null;

interface ModLike {
  readonly code: string;
  readonly param: string | null;
}

/** The properties a property group code stands for (propertygroups.txt entries); undefined for a plain property */
export type GroupMods = (code: string) => readonly ModLike[] | undefined;

/** Property groups nest at most this deep (propertyStatIds uses the same limit) */
const MAX_GROUP_DEPTH = 5;

/**
 * The skills a property list names, once each (property order). With `groupMods`, a property group's entries count
 * too (every entry of a random pool: a hint only picks among skills of the same name, so a candidate is enough).
 */
export function skillHintsOf(mods: readonly ModLike[], skillIdOf: SkillIdOf, groupMods?: GroupMods): SkillHint[] {
  const hints: SkillHint[] = [];
  const visit = (list: readonly ModLike[], depth: number) => {
    for (const mod of list) {
      const group = depth < MAX_GROUP_DEPTH ? groupMods?.(mod.code) : undefined;
      if (group !== undefined) {
        visit(group, depth + 1);
        continue;
      }
      if (!isSkillProperty(mod.code) || mod.param === null) continue;
      const id = skillIdOf(mod.param);
      if (id === null || hints.some((hint) => hint.id === id && hint.how === mod.code)) continue;
      hints.push({ id, how: mod.code });
    }
  };
  visit(mods, 0);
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
