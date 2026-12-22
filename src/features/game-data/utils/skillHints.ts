/**
 * The exact skills a rendered line's properties name, for the skill peek (`SkillRefText` `hints`, docs/features/SKILLS.md
 * "Skill peek on item lines"): a same-name line ("3% Chance to Cast Level 50 Lower Resist on Striking", two skills
 * named Lower Resist) links the skill its property's param names. Affix params are skills.txt `skill` ids; cube params
 * (enhance outcomes and recipes) are skills.txt rows, mapped by enhance.json `skills`.
 */
import type { AffixMod, EnhanceBundle, EnhanceMod, SkillHint, SkillPropertyHow } from '../engine/schema';

/** The properties that grant or cast a skill (bundleSkillDetails GRANT_PROPERTIES; the type keeps the two in step) */
const SKILL_PROPERTIES: Readonly<Record<SkillPropertyHow, true>> = {
  skill: true,
  oskill: true,
  aura: true,
  charged: true,
  'hit-skill': true,
  'att-skill': true,
  'rangedatt-skill': true,
  'gethit-skill': true,
  'kill-skill': true,
  'death-skill': true,
  'levelup-skill': true,
  'cast-skill': true,
  'takedmg-skill': true,
};

function isSkillProperty(code: string): code is SkillPropertyHow {
  return Object.hasOwn(SKILL_PROPERTIES, code);
}

function hintsOf(mods: readonly { readonly code: string; readonly id: string | null | undefined }[]): SkillHint[] {
  const hints: SkillHint[] = [];
  for (const { code, id } of mods) {
    if (!isSkillProperty(code) || id === null || id === undefined) continue;
    if (!hints.some((hint) => hint.id === id && hint.how === code)) hints.push({ id, how: code });
  }
  return hints;
}

/** An affix's skill properties (param = the skill id; a numeric param is a row and is left out) */
export function affixSkillHints(mods: readonly AffixMod[]): SkillHint[] {
  return hintsOf(mods.map((mod) => ({ code: mod.prop, id: mod.param === null || /^\d+$/.test(mod.param) ? null : mod.param })));
}

/** An enhance outcome's or recipe's skill properties (param = a skills.txt row, enhance.json `skills` maps it) */
export function enhanceSkillHints(mods: readonly EnhanceMod[], skills: EnhanceBundle['skills']): SkillHint[] {
  if (skills === undefined) return [];
  // An own key only: a param is any cell text ("constructor" must not reach the prototype)
  return hintsOf(
    mods.map((mod) => ({ code: mod.code, id: mod.param !== null && Object.hasOwn(skills, mod.param) ? skills[mod.param] : null }))
  );
}
