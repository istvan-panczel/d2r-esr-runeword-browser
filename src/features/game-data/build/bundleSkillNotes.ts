/**
 * skillnotes.json: where a skill's tooltip text (or description, info page, item page) and the game data disagree, a
 * note "the tooltip says X; the game files give Y" with the cells it rests on and the mod-author question it belongs
 * to. Two layers:
 *
 * - automatic notes (build/skillTextChecks.ts), recomputed from the files at every generation;
 * - curated notes (build/skillTextNotes.ts), whose cells and quoted text are checked against the files: a note whose
 *   cells or quote changed is left out with a warning (the ESR update re-checks it). Notes with `card` false (not
 *   proven from the files: an engine reading, a plugin, an unclear unit) only feed the mod-author questions.
 *
 * An automatic note without a question (not reviewed yet) is left out with a warning; AUTO_QUESTION_ONLY_KINDS /
 * AUTO_NOTE_QUESTION_ONLY keep reviewed automatic notes off the card (owner rule 2026-11-15: only what the files prove).
 *
 * Every note needs a question (AUTO_NOTE_QUESTIONS for the automatic ones); a new automatic note without one, an unused
 * question or exclusion, and an unknown skill are warnings too. See docs/features/SKILLS.md ("Tooltip vs game files").
 */
import type { SkillNoteKind, SkillNotesBundle, SkillTextNote } from '../engine/schema.ts';
import { runSkillTextChecks, type SkillTextCheckInput } from './skillTextChecks.ts';
import {
  AUTO_NOTE_EXCLUDED,
  AUTO_NOTE_QUESTION_ONLY,
  AUTO_NOTE_QUESTIONS,
  AUTO_QUESTION_ONLY_KINDS,
  CURATED_SKILL_NOTES,
  NO_OP_MEANINGS,
  SKILL_NOTE_QUESTIONS,
  type CuratedSkillNote,
} from './skillTextNotes.ts';
import type { TsvRow, TsvTable } from './tsv.ts';

export interface SkillNotesInput extends SkillTextCheckInput {
  /** The tables curated cells may name, by file name (`states.txt`, …) besides skills / skilldesc / missiles / monstats */
  tables?: Readonly<Record<string, TsvTable>>;
}

export interface SkillNotesBuildResult {
  bundle: SkillNotesBundle;
  /** Reviewed notes kept off the card (question only): for the mod-author list, not in the bundle */
  questionOnly: { skill: string; note: SkillTextNote }[];
  counts: Record<string, number>;
  warnings: string[];
}

/** The key column of each table a cell can name */
export const NOTE_FILE_KEYS: Readonly<Partial<Record<string, string>>> = {
  'skills.txt': 'skill',
  'skilldesc.txt': 'skilldesc',
  'missiles.txt': 'Missile',
  'monstats.txt': 'Id',
  'states.txt': 'state',
  'itemtypes.txt': 'Code',
};

const TEXT_COLUMNS = /^(str long|desctext|dsc2text|dsc3text)/;

/** Whitespace collapsed (the quotes and the texts they are found in) */
export const normalizeText = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * The lines a curated note's quote is looked for in: the skill's skilldesc strings (description, line and synergy
 * texts; multi-line strings split into lines) and its skill information page text
 */
export function skillTextLines(id: string, input: Pick<SkillTextCheckInput, 'skills' | 'skilldesc' | 'strings' | 'details'>): string[] {
  const row = input.skills.rows.find((candidate) => candidate.str('skill') === id);
  const descKey = row?.str('skilldesc') ?? '';
  const desc = descKey === '' ? undefined : input.skilldesc.rows.find((candidate) => candidate.str('skilldesc') === descKey);
  const lines: string[] = [];
  for (const column of input.skilldesc.columns.filter((name) => TEXT_COLUMNS.test(name))) {
    const key = desc?.str(column) ?? '';
    const text = key === '' ? undefined : input.strings.get(key);
    if (text !== undefined) lines.push(...text.split('\n').map(normalizeText));
  }
  const detail = input.details.skills.find((skill) => skill.id === id);
  lines.push(...(detail?.infoPage?.text ?? []).map(normalizeText));
  return lines;
}

/** What is wrong with a curated note against the files (empty: it still holds); the quote file is the test's job */
export function curatedNoteProblems(
  note: CuratedSkillNote,
  rowOf: (file: string, key: string) => TsvRow | undefined,
  lines: readonly string[]
): string[] {
  const problems: string[] = [];
  for (const cell of note.cells) {
    const row = rowOf(cell.file, cell.row);
    if (row === undefined) problems.push(`${cell.file} has no row "${cell.row}"`);
    else if (!row.has(cell.column)) problems.push(`${cell.file} has no column ${cell.column}`);
    else if (row.str(cell.column) !== cell.value)
      problems.push(`${cell.file} ${cell.row}.${cell.column} is now "${row.str(cell.column)}" (the note pins "${cell.value}")`);
  }
  if (note.quote !== undefined && note.quoteFile === undefined && !lines.some((line) => line.includes(normalizeText(note.quote ?? ''))))
    problems.push(`the quoted text "${note.quote}" is not in the skill's strings any more`);
  return problems;
}

const AUTO_KINDS: readonly SkillNoteKind[] = ['dead-synergy', 'unit', 'synergy-value', 'display-formula', 'combo-chance', 'no-op'];
const countKey = (kind: string) => `skillNotesAuto${kind.replace(/(^|-)([a-z])/g, (_, __, letter: string) => letter.toUpperCase())}`;

export function buildSkillNotesBundle(input: SkillNotesInput): SkillNotesBuildResult {
  const { notes: autoNotes, warnings } = runSkillTextChecks(input);
  const tables: Record<string, TsvTable | undefined> = {
    'skills.txt': input.skills,
    'skilldesc.txt': input.skilldesc,
    'missiles.txt': input.missiles,
    'monstats.txt': input.monstats,
    ...input.tables,
  };
  const indexes = new Map<string, Map<string, TsvRow>>();
  const rowOf = (file: string, key: string) => {
    let index = indexes.get(file);
    if (index === undefined) {
      index = new Map();
      const column = NOTE_FILE_KEYS[file];
      for (const row of tables[file]?.rows ?? []) {
        const value = column === undefined ? '' : row.str(column);
        if (value !== '' && !index.has(value)) index.set(value, row);
      }
      indexes.set(file, index);
    }
    return index.get(key);
  };
  const bySkill = new Map<string, SkillTextNote[]>();
  const push = (skill: string, note: SkillTextNote) => {
    bySkill.set(skill, [...(bySkill.get(skill) ?? []), note]);
  };
  const usedQuestions = new Set<string>();
  const usedExclusions = new Set<string>();
  const known = new Set(input.details.skills.map((skill) => skill.id));
  let auto = 0;
  const autoKinds: Record<string, number> = Object.fromEntries(AUTO_KINDS.map((kind) => [countKey(kind), 0]));

  const questionOnly: SkillNotesBuildResult['questionOnly'] = [];
  const seen = new Set<string>();
  for (const { skill, ref, ...note } of autoNotes) {
    const key = `${skill}|${ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (key in AUTO_NOTE_EXCLUDED) {
      usedExclusions.add(key);
      continue;
    }
    const question = AUTO_NOTE_QUESTIONS[key];
    // An automatic note nobody has reviewed yet stays off the card (a wrong note is worse than none)
    if (question === undefined) {
      warnings.push(`skillnotes: automatic note "${key}" has no mod-author question (build/skillTextNotes.ts): left out until reviewed`);
      continue;
    }
    usedQuestions.add(question);
    if (AUTO_QUESTION_ONLY_KINDS.includes(note.kind) || AUTO_NOTE_QUESTION_ONLY.includes(key)) {
      questionOnly.push({ skill, note: { ...note, question } });
      continue;
    }
    const meaning = NO_OP_MEANINGS[key];
    if (note.kind === 'no-op' && meaning === undefined) {
      warnings.push(`skillnotes: no-op note "${key}" has no player meaning (NO_OP_MEANINGS): left out until reviewed`);
      continue;
    }
    push(skill, { ...note, question, ...(meaning === undefined ? {} : { gives: `${note.gives}, ${meaning}` }) });
    auto++;
    autoKinds[countKey(note.kind)] = (autoKinds[countKey(note.kind)] ?? 0) + 1;
  }
  for (const key of Object.keys(AUTO_NOTE_QUESTIONS))
    if (!seen.has(key)) warnings.push(`skillnotes: the mod-author question map names "${key}", which no automatic note is any more`);
  for (const key of Object.keys(AUTO_NOTE_EXCLUDED))
    if (!usedExclusions.has(key)) warnings.push(`skillnotes: the exclusion "${key}" matches no automatic note any more`);

  let curated = 0;
  for (const note of CURATED_SKILL_NOTES) {
    const where = `curated note ${note.skill} (${note.kind}, ${note.question})`;
    if (!known.has(note.skill)) {
      warnings.push(`skillnotes: ${where}: no such skill in skilldetails.json`);
      continue;
    }
    const problems = curatedNoteProblems(note, rowOf, skillTextLines(note.skill, input));
    if (problems.length > 0) {
      warnings.push(`skillnotes: ${where} left out, re-check it: ${problems.join('; ')}`);
      continue;
    }
    usedQuestions.add(note.question);
    // Not proven from the files: only on the mod-author question list
    const entry: SkillTextNote = {
      kind: note.kind,
      source: 'curated',
      says: note.says,
      gives: note.gives,
      evidence: note.cells,
      question: note.question,
    };
    if (note.card === false) {
      questionOnly.push({ skill: note.skill, note: entry });
      continue;
    }
    push(note.skill, entry);
    curated++;
  }
  for (const id of new Set([...usedQuestions].filter((question) => !(question in SKILL_NOTE_QUESTIONS))))
    warnings.push(`skillnotes: question ${id} is not in SKILL_NOTE_QUESTIONS`);
  for (const id of Object.keys(SKILL_NOTE_QUESTIONS))
    if (!usedQuestions.has(id)) warnings.push(`skillnotes: question ${id} belongs to no note any more`);

  // Skills in skilldetails.json order, automatic notes before the curated ones
  const skills: Record<string, SkillTextNote[]> = {};
  for (const skill of input.details.skills) {
    const notes = bySkill.get(skill.id);
    if (notes !== undefined) skills[skill.id] = notes;
  }
  return {
    bundle: { skills },
    questionOnly,
    counts: {
      skillNotes: auto + curated,
      skillNotesAuto: auto,
      ...autoKinds,
      skillNotesCurated: curated,
      skillNotesQuestionOnly: questionOnly.length,
      skillNotesSkills: Object.keys(skills).length,
      skillNoteQuestions: usedQuestions.size,
    },
    warnings,
  };
}
