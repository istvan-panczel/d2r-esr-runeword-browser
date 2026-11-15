/**
 * The hand-written `skill:` links of the content files (content/modifiers/*.md, content/guide/notes/*.md,
 * content/help/*.md; see
 * src/features/skills/utils/skillTargets.ts): every target must name a skilldetails.json skill. generate-game-data.ts
 * stores the problems as manifest warnings (an ESR release that renames a skill shows up there); the guide generator
 * fails on them; skillLinkContent.test.ts checks the committed files.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  createSkillTargets,
  skillLinkProblems,
  skillLinkTargets,
  type SkillTargetSkill,
} from '../../src/features/skills/utils/skillTargets.ts';
import { REPO_ROOT } from './esrClone.ts';

/** The content files that may hold `skill:` links, relative to the repository */
export function skillLinkFiles(root: string = REPO_ROOT): string[] {
  const notes = join(root, 'content', 'guide', 'notes');
  const help = join(root, 'content', 'help');
  const markdownIn = (dir: string) =>
    readdirSync(dir)
      .filter((file) => file.endsWith('.md'))
      .sort()
      .map((file) => join(dir, file));
  return [
    join(root, 'content', 'modifiers', 'modifiers.md'),
    join(root, 'content', 'modifiers', 'open-questions.md'),
    ...markdownIn(notes),
    ...markdownIn(help),
  ].map((file) => relative(root, file));
}

/** Every `skill:` target per content file (files without one left out) */
export function skillLinksByFile(root: string = REPO_ROOT): Map<string, string[]> {
  const links = new Map<string, string[]>();
  for (const file of skillLinkFiles(root)) {
    const targets = skillLinkTargets(readFileSync(join(root, file), 'utf8'));
    if (targets.length > 0) links.set(file, targets);
  }
  return links;
}

/** "content/…: skill: …" for every target that names no skill or several */
export function skillLinkWarnings(skills: readonly SkillTargetSkill[], root: string = REPO_ROOT): string[] {
  const resolve = createSkillTargets(skills);
  return skillLinkFiles(root).flatMap((file) => skillLinkProblems(readFileSync(join(root, file), 'utf8'), resolve, file));
}
