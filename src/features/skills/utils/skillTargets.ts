/**
 * The hand-written `skill:` link scheme of the guide notes and content/modifiers/*.md (`[Teleport](skill:Teleport)`):
 * the target is a skilldetails.json id (skills.txt `skill`) or a skill name only one skill carries (case-insensitive).
 * Shared by the guide generator, the game-data script (manifest warnings), the Modifiers page and the tests, so no
 * imports. See docs/features/SKILLS.md ("Skill peek on item lines").
 */

export const SKILL_LINK_SCHEME = 'skill';

export interface SkillTargetSkill {
  readonly id: string;
  readonly name: string;
}

export type SkillTargetResult = { readonly id: string } | { readonly error: string };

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
    if (ids.has(target)) return { id: target };
    const named = byName.get(target.toLowerCase()) ?? [];
    if (named.length === 1) return { id: named[0] };
    if (named.length > 1) return { error: `skill: "${target}" is the name of several skills (${named.join(', ')}); use the id` };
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

/** "skill: …" problems of a markdown text (`where` names the file in the message) */
export function skillLinkProblems(markdown: string, resolve: (target: string) => SkillTargetResult, where: string): string[] {
  return skillLinkTargets(markdown).flatMap((target) => {
    const result = resolve(target);
    return 'error' in result ? [`${where}: ${result.error}`] : [];
  });
}
