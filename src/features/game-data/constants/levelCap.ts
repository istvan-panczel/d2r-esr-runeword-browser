/**
 * ESR's level cap: experience.txt `MaxLvl` (110 in ESR, 99 in vanilla), carried by skills.json as `maxLevel`.
 *
 * It is both the character level cap and the game's skill level cap: the engine clamps a skill's effective level (hard
 * points + every +skills bonus) to the same `MaxLvl` (D2MOO `SKILLS_GetSkillLevel` → `DATATBLS_GetMaxLevel`), so
 * higher totals count as this level. Runtime code needs it synchronously (URL parsing, stored-state validation, the
 * steppers), so it is a constant; runtimeConstants.test.ts checks it against the committed bundles.
 */
export const GAME_LEVEL_CAP = 110;

/** The cap as a short explanation (tooltips, notes) */
export const SKILL_LEVEL_CAP_TEXT = `${String(GAME_LEVEL_CAP)} is the game's skill level cap (the same as the character level cap); higher totals count as ${String(GAME_LEVEL_CAP)}`;
