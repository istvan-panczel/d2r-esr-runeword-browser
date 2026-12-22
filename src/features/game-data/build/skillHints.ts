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

/**
 * A skill param as the lists write it → `skill` id, for every skill property param of the lists: a skills.txt row
 * number (cubemain before ESR 3.4) or a skill name (ESR 3.4, the skill-name-params plugin; in whatever case the cell
 * has). Rows first by number, then names by text.
 */
export function skillRowIds(mods: Iterable<ModLike>, skillIdOf: SkillIdOf): Record<string, string> {
  const params = new Map<string, string>();
  for (const mod of mods) {
    if (!isSkillProperty(mod.code) || mod.param === null || mod.param === '') continue;
    const id = skillIdOf(mod.param);
    if (id !== null) params.set(mod.param, id);
  }
  const isRow = (param: string) => /^\d+$/.test(param);
  return Object.fromEntries(
    [...params].sort(([a], [b]) => {
      if (isRow(a) !== isRow(b)) return isRow(a) ? -1 : 1;
      return isRow(a) ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0;
    })
  );
}
