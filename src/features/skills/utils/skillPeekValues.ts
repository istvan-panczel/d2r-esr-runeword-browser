/** The skill peek's values (SkillPeekCard), kept apart from the card so the tests can pin them */
import { defaultContext, evaluateSkill, skillTable, type SkillCalcIndex } from '@/features/game-data/engine/skillCalc';
import type { SkillCalcSkill } from '@/features/game-data/engine/schema';
import { headlineEntries, headlineKeys, QUICK_LEVELS, type HeadlineEntry } from './skillLevels';

/**
 * The first one or two per-level lines that vary (mana left out) at a level, as the Skills page's "Granted by" shows
 * them; `hardPoints` as `skillRefHardPoints` gives them (undefined: the calculator's default, the level up to the cap)
 */
export function peekHeadlines(
  record: SkillCalcSkill,
  index: SkillCalcIndex,
  level: number,
  hardPoints: number | undefined
): HeadlineEntry[] {
  const options = hardPoints === undefined ? {} : { hardPoints };
  const keys = headlineKeys(skillTable(record, index, QUICK_LEVELS, options));
  if (keys.length === 0) return [];
  return headlineEntries(evaluateSkill(record, index, defaultContext(record, { ...options, level })), keys);
}
