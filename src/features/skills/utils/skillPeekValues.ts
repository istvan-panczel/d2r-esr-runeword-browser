/** The skill peek's values and texts (SkillPeekCard), kept apart from the card so the tests can pin them */
import {
  defaultContext,
  evaluateSkill,
  factResults,
  factTable,
  skillTable,
  type SkillCalcIndex,
} from '@/features/game-data/engine/skillCalc';
import type { SkillCalcSkill, SkillDetail } from '@/features/game-data/engine/schema';
import { headlineEntries, headlineKeys, QUICK_LEVELS, type HeadlineEntry } from './skillLevels';
import type { PeekMana } from './skillFacts';
import { descriptionParagraphs, firstSentence } from './skills';

/** Headline values the peek shows at most (owner 2026-11-14: "richer but compact") */
export const PEEK_VALUES = 4;

/**
 * The first per-level lines that vary (up to PEEK_VALUES, mana left out, damage lines first) at a level, as the Skills
 * page's "Granted by" picks them; `hardPoints` as `skillRefHardPoints` gives them (undefined: the calculator's default,
 * the level up to the cap). A skill whose tooltip has no such line (Fire Mastery, the surges) shows its per-level facts
 * instead (values from the game files the tooltip does not show).
 */
export function peekHeadlines(
  record: SkillCalcSkill,
  index: SkillCalcIndex,
  level: number,
  hardPoints: number | undefined
): HeadlineEntry[] {
  const options = hardPoints === undefined ? {} : { hardPoints };
  // Valkyrie's tooltip has its Defense line twice: one headline per text
  const unique = (entries: readonly HeadlineEntry[]) =>
    entries.filter((entry, i) => entries.findIndex((other) => other.text === entry.text) === i);
  const keys = headlineKeys(skillTable(record, index, QUICK_LEVELS, options), PEEK_VALUES * 2);
  if (keys.length > 0)
    return unique(headlineEntries(evaluateSkill(record, index, defaultContext(record, { ...options, level })), keys)).slice(0, PEEK_VALUES);
  const factKeys = headlineKeys(factTable(record, index, QUICK_LEVELS, options), PEEK_VALUES * 2);
  return factKeys.length === 0
    ? []
    : unique(headlineEntries(factResults(record, index, { ...options, level }), factKeys)).slice(0, PEEK_VALUES);
}

/**
 * The calculator's "Mana Cost" value at a level (it applies calc-modified costs; "per second" kept for a channelled
 * skill); null when the tooltip has none
 */
export function peekMana(record: SkillCalcSkill, index: SkillCalcIndex, level: number, hardPoints: number | undefined): PeekMana | null {
  const results = evaluateSkill(record, index, defaultContext(record, { level, ...(hardPoints === undefined ? {} : { hardPoints }) }));
  const mana = results.find((result) => result.block !== 'synergy' && /^mana cost\b/i.test(result.before.trim()));
  const value = mana === undefined || mana.unavailable === true ? undefined : mana.values.at(0);
  return mana === undefined || value === undefined ? null : { value, perSecond: /per second/i.test(mana.after) };
}

/** A paragraph that is only a heading ("Charge-up Skill", "Finishing Move"): no sentence end, a few words */
function isHeading(paragraph: string): boolean {
  return !/[.!?]\s*$/.test(paragraph) && paragraph.trim().split(/\s+/).length <= 3;
}

/**
 * The peek's sentence: the first sentence of the official description, else of ESR's skill information page, else of
 * the granting item's text (skilldetails.json `itemText`); null when there is none
 */
export function peekSentence(skill: Pick<SkillDetail, 'description' | 'infoPage' | 'itemText'>): string | null {
  // The charge-up and finisher descriptions open with their kind as a heading line: the sentence is the next one
  const paragraphs = descriptionParagraphs(skill.description);
  const description = paragraphs.length > 1 && isHeading(paragraphs.at(0) ?? '') ? paragraphs.at(1) : paragraphs.at(0);
  if (description !== undefined) return firstSentence(description);
  const info = skill.infoPage?.text.at(0);
  if (info !== undefined) return firstSentence(info);
  const item = itemTextParagraphs(skill.itemText?.at(0)?.text ?? [])
    .at(0)
    ?.trim();
  return item === undefined || item === '' ? null : firstSentence(item);
}

/**
 * An item text's lines as paragraphs: a line continues onto the next when the next starts in lower case, or when it
 * ends in a number or % without a sentence end ("Each Stack of Underworld Empowerment grants 5%" / "Poison, Magic and
 * Physical Spell Damage …"); any other line starts a new paragraph, so lines without full stops ("… when you pick them
 * up" / "This effect stacks …") do not run together
 */
export function itemTextParagraphs(lines: readonly string[]): string[] {
  const paragraphs: string[] = [];
  let open = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (line === '') continue;
    const last = paragraphs.length - 1;
    if (last >= 0 && (open || /^[a-z]/.test(line))) paragraphs[last] = `${paragraphs[last] ?? ''} ${line}`;
    else paragraphs.push(line);
    open = /[\d%]$/.test(line);
  }
  return paragraphs;
}
