/**
 * The Mechanics tab's items: the open questions of the Modifiers page (content/modifiers/open-questions.md), read as text
 * with the Modifiers page's own parser, so the two pages always list the same questions.
 */
import questionsText from '../../../content/modifiers/open-questions.md?raw';
import { parseOpenQuestions } from '@/features/modifiers/utils/modifierContent';

export const MECHANICS_QUESTIONS = parseOpenQuestions(questionsText);
