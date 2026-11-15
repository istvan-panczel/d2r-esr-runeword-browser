/**
 * skillquestions.json: what the skill data leaves open, for the Help with the app page (docs/features/HELP-WITH-THE-APP.md).
 * Built from the same build results as skillnotes.json and skillcalc.json, so it follows every ESR release:
 *
 * - `questions`: the texts of the questions about the game data (build/skillTextNotes.ts SKILL_NOTE_QUESTIONS) that a
 *   card note or a question-only note uses;
 * - `questionOnly`: the reviewed notes kept off the skill cards (not proven from the files);
 * - `hiddenLines`: the calculator lines hidden until checked in game (bundleSkillCalc's `uncertain` reason).
 */
import type { SkillDetailsBundle, SkillNotesBundle, SkillQuestionsBundle, SkillTextNote } from '../engine/schema.ts';
import type { SkillCalcBuildResult } from './bundleSkillCalc.ts';

export interface SkillQuestionsInput {
  notes: SkillNotesBundle;
  questionOnly: readonly { skill: string; note: SkillTextNote }[];
  questionTexts: Readonly<Record<string, string>>;
  uncertainLines: SkillCalcBuildResult['uncertainLines'];
  details: SkillDetailsBundle;
}

export function buildSkillQuestionsBundle(input: SkillQuestionsInput): { bundle: SkillQuestionsBundle; counts: Record<string, number> } {
  const order = new Map(input.details.skills.map((skill, index) => [skill.id, index]));
  const position = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
  const used = new Set<string>();
  for (const note of Object.values(input.notes.skills).flat()) if (note.question !== undefined) used.add(note.question);
  for (const { note } of input.questionOnly) if (note.question !== undefined) used.add(note.question);
  const questions: Record<string, string> = {};
  for (const id of [...used].sort()) {
    if (Object.hasOwn(input.questionTexts, id)) questions[id] = input.questionTexts[id];
  }
  // A stable sort keeps each skill's notes (and lines) in their build order
  const questionOnly = [...input.questionOnly].sort((a, b) => position(a.skill) - position(b.skill));
  const hiddenLines = [...input.uncertainLines]
    .sort((a, b) => position(a.skill) - position(b.skill))
    .map(({ skill, key, text, reason }) => ({ skill, key, ...(text === undefined ? {} : { text }), reason }));
  return {
    bundle: { questions, questionOnly, hiddenLines },
    counts: {
      skillQuestions: Object.keys(questions).length,
      skillQuestionsQuestionOnly: questionOnly.length,
      skillQuestionsHiddenLines: hiddenLines.length,
    },
  };
}
