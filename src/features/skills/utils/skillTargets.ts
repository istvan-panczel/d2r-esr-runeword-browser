/**
 * The hand-written `skill:` link scheme of the guide notes and content/modifiers/*.md (`[Teleport](skill:Teleport)`):
 * the target is a skilldetails.json id (skills.txt `skill`) or a skill name only one skill carries (case-insensitive).
 * An id that is also a name several skills share ("Lower Resist": the curse's id, also the name of Lower Resist Aura)
 * resolves with a warning unless written as an id (`skill:id:Lower Resist`), so an author who meant the other skill sees it.
 * Shared by the guide generator, the game-data script (manifest warnings), the Modifiers page and the tests, so no
 * imports. See docs/features/SKILLS.md ("Skill peek on item lines").
 */

export const SKILL_LINK_SCHEME = 'skill';

export interface SkillTargetSkill {
  readonly id: string;
  readonly name: string;
}

/** The prefix of a target that is an id only (`skill:id:Lower Resist`): no name lookup, no shared-name warning */
export const SKILL_ID_PREFIX = 'id:';

/** A resolved target (`warning`: it resolved, but is worth a look) or why it does not resolve */
export type SkillTargetResult = { readonly id: string; readonly warning?: string } | { readonly error: string };

/** Resolves `skill:` targets against a skill list (skilldetails.json `skills`) */
export function createSkillTargets(skills: readonly SkillTargetSkill[]): (target: string) => SkillTargetResult {
  const ids = new Set(skills.map((skill) => skill.id));
  const byName = new Map<string, string[]>();
  for (const skill of skills) {
    const key = skill.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), skill.id]);
  }
  return (raw) => {
    const target = raw.trim();
    if (target.startsWith(SKILL_ID_PREFIX)) {
      const id = target.slice(SKILL_ID_PREFIX.length).trim();
      return ids.has(id) ? { id } : { error: `skill: "${target}" names no skill id of skilldetails.json` };
    }
    const named = byName.get(target.toLowerCase()) ?? [];
    if (ids.has(target)) {
      if (named.length < 2) return { id: target };
      return {
        id: target,
        warning: `skill: "${target}" is an id and the name of several skills (${named.join(', ')}); write skill:${SKILL_ID_PREFIX}${target} to mean the id`,
      };
    }
    if (named.length === 1) return { id: named[0] };
    if (named.length > 1)
      return { error: `skill: "${target}" is the name of several skills (${named.join(', ')}); use skill:${SKILL_ID_PREFIX}<id>` };
    return { error: `skill: "${target}" is no skill id or name of skilldetails.json` };
  };
}

/**
 * Every `](skill:<target>)` / `](<skill:<target>>)` link target of a markdown text, in order (a target may hold spaces:
 * the guide's markdown needs the angle brackets then, modifiers.md does not)
 */
export function skillLinkTargets(markdown: string): string[] {
  return [...markdown.matchAll(/\]\(<?skill:([^)>]+)>?\)/g)].map((match) => match[1].trim());
}

/** "skill: …" problems (unresolved targets and warnings) of a markdown text (`where` names the file in the message) */
export function skillLinkProblems(markdown: string, resolve: (target: string) => SkillTargetResult, where: string): string[] {
  return skillLinkTargets(markdown).flatMap((target) => {
    const result = resolve(target);
    if ('error' in result) return [`${where}: ${result.error}`];
    return result.warning === undefined ? [] : [`${where}: ${result.warning}`];
  });
}
