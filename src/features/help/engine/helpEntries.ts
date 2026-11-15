/**
 * One shape for every item the Help with the app page shows (hand-written, generated from the skill bundles, or the
 * modifier open questions), so the cards and the search treat them alike. Pure.
 */
import type { SkillNotesBundle, SkillQuestionsBundle, SkillTextNote } from '@/features/game-data/engine/schema';
import type { OpenQuestion } from '@/features/modifiers/utils/modifierContent';
import { parseSearchTerms } from '@/core/utils/searchTerms';
import type { HelpContent, HelpStatus } from './helpContent';

export interface HelpEntryField {
  readonly label: string;
  /** Inline markup (modifier content syntax) */
  readonly text: string;
}

export interface HelpEntry {
  readonly id: string;
  readonly title: string;
  readonly status: HelpStatus;
  /** A short note next to the status ("Not shown in the app") */
  readonly statusNote?: string;
  /** Inline markup with `skill:` links (hand-written items) */
  readonly skillsLine?: string;
  /** skilldetails.json ids (generated items) */
  readonly skillIds?: readonly string[];
  readonly fields: readonly HelpEntryField[];
  /** For data folks (collapsed): inline markup lines */
  readonly details: readonly string[];
  /** Lower-case text the search matches */
  readonly searchText: string;
}

export interface HelpEntryGroup {
  readonly title: string;
  readonly intro: readonly string[];
  readonly entries: readonly HelpEntry[];
}

export interface HelpTabView {
  readonly intro: readonly string[];
  readonly groups: readonly HelpEntryGroup[];
}

/** A skill's display name (skilldetails.json), the id while the names load */
export type SkillNameOf = (id: string) => string;

/** The markup reduced to words (link targets and code ticks out), for the search */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .toLowerCase();
}

function searchTextOf(parts: readonly (string | undefined)[]): string {
  return parts
    .filter((part): part is string => part !== undefined)
    .map(plain)
    .join(' ')
    .replace(/\s+/g, ' ');
}

function entry(base: Omit<HelpEntry, 'searchText'>, extra: readonly string[] = []): HelpEntry {
  return {
    ...base,
    searchText: searchTextOf([
      base.title,
      base.statusNote,
      base.skillsLine,
      ...(base.skillIds ?? []),
      ...base.fields.flatMap((field) => [field.label, field.text]),
      ...base.details,
      ...extra,
    ]),
  };
}

// --- hand-written content -------------------------------------------------------------------------------------------

const CONTENT_FIELDS = [
  ['setup', 'Setup'],
  ['look', 'What to look for'],
  ['question', 'Question'],
  ['app', 'The app shows'],
  ['known', 'Known so far'],
] as const;

export function contentTabView(content: HelpContent): HelpTabView {
  return {
    intro: content.intro,
    groups: content.sections.map((section) => ({
      title: section.title,
      intro: section.intro,
      entries: section.items.map((item) =>
        entry({
          id: item.id,
          title: item.title,
          status: item.status,
          ...(item.skills === undefined ? {} : { skillsLine: item.skills }),
          fields: CONTENT_FIELDS.flatMap(([key, label]) => {
            const text = item[key];
            return text === undefined ? [] : [{ label, text }];
          }),
          details: item.details,
        })
      ),
    })),
  };
}

// --- modifier open questions (content/modifiers/open-questions.md) ---------------------------------------------------

/** "life-leech" → "life leech", "ias" → "IAS" */
export function modifierKeyLabel(key: string): string {
  return key.length <= 3 ? key.toUpperCase() : key.replace(/-/g, ' ');
}

export function mechanicsTabView(questions: readonly OpenQuestion[]): HelpTabView {
  const tests = questions.filter((question) => /test/i.test(question.how));
  const asks = questions.filter((question) => !/test/i.test(question.how));
  const toEntry = (question: OpenQuestion): HelpEntry => {
    const fields: HelpEntryField[] = [];
    const background: string[] = [];
    for (const line of question.lines) {
      const test = /^Test:\s*(.*)$/.exec(line);
      const ask = /^Ask:\s*(.*)$/.exec(line);
      if (test !== null) fields.push({ label: 'What to look for', text: test[1] });
      else if (ask !== null) fields.push({ label: 'Question', text: ask[1] });
      else background.push(line);
    }
    if (background.length > 0) fields.unshift({ label: 'Background', text: background.join(' ') });
    if (question.keys.length > 0)
      fields.push({
        label: 'Explained on',
        text: question.keys.map((key) => `[${modifierKeyLabel(key)}](/modifiers?kind=${encodeURIComponent(key)})`).join(', '),
      });
    return entry({
      id: `mechanics-${String(question.number)}`,
      title: question.title,
      status: 'open',
      statusNote: question.how === '' ? undefined : /test/i.test(question.how) ? 'In-game test' : 'Question',
      fields,
      details: [],
    });
  };
  return {
    intro: [
      'The [Modifiers](/modifiers) page explains what item modifiers do in ESR. Each card marks what is not confirmed; these are the open points behind those marks, from the same file the page reads.',
    ],
    groups: [
      { title: 'Test in game', intro: [], entries: tests.map(toEntry) },
      { title: 'Questions', intro: [], entries: asks.map(toEntry) },
    ].filter((group) => group.entries.length > 0),
  };
}

// --- skill text vs game files (skillnotes.json + skillquestions.json) ------------------------------------------------

const CELL_LIMIT = 160;

function cellLine(cell: SkillTextNote['evidence'][number]): string {
  const value = cell.value === '' ? '(blank)' : cell.value.length > CELL_LIMIT ? `${cell.value.slice(0, CELL_LIMIT)}…` : cell.value;
  // Backticks inside a value would end the code span
  return `${cell.file} · ${cell.row} · ${cell.column}: \`${value.replace(/`/g, "'")}\``;
}

function noteEntry(
  skill: string,
  note: SkillTextNote,
  index: number,
  onCard: boolean,
  questions: Readonly<Record<string, string>>,
  nameOf: SkillNameOf
): HelpEntry {
  const question = note.question === undefined ? undefined : questions[note.question];
  const fields: HelpEntryField[] =
    note.kind === 'no-op'
      ? [
          { label: 'In the game files', text: `\`${note.says.replace(/`/g, "'")}\`` },
          { label: 'This gives', text: note.gives },
          { label: 'What to look for', text: 'Does the effect behave like that in game?' },
        ]
      : [
          { label: 'The tooltip says', text: `“${note.says}”` },
          { label: onCard ? 'The game files give' : 'A reading of the game files', text: note.gives },
          { label: 'What to look for', text: 'Which one is right in game?' },
        ];
  return entry({
    id: `skill-text-${onCard ? 'card' : 'question'}-${skill.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(index + 1)}`,
    title: nameOf(skill),
    status: 'open',
    statusNote: onCard ? 'Shown on the skill card' : 'Not shown in the app',
    skillIds: [skill],
    fields,
    details: [
      ...(question === undefined || note.question === undefined ? [] : [`Question ${note.question}: ${question}`]),
      ...note.evidence.map(cellLine),
      note.source === 'auto' ? 'Found by a check of the game files.' : 'Hand-checked note.',
    ],
  });
}

export function skillTextTabView(notes: SkillNotesBundle, questions: SkillQuestionsBundle, nameOf: SkillNameOf): HelpTabView {
  const card = Object.entries(notes.skills).flatMap(([skill, list]) =>
    list.map((note, index) => noteEntry(skill, note, index, true, questions.questions, nameOf))
  );
  const counters = new Map<string, number>();
  const questionOnly = questions.questionOnly.map(({ skill, note }) => {
    const index = counters.get(skill) ?? 0;
    counters.set(skill, index + 1);
    return noteEntry(skill, note, index, false, questions.questions, nameOf);
  });
  return {
    intro: [
      'Where a skill\'s tooltip (or its description) and the game data disagree. The notes the files prove are shown on the skill cards as "Tooltip vs game files"; the others are not shown in the app until someone confirms them. Both lists are rebuilt from the game files at every ESR release.',
    ],
    groups: [
      {
        title: 'Shown on the skill cards',
        intro: ['The game files prove these disagreements; which side the game follows is not checked yet.'],
        entries: card,
      },
      {
        title: 'Not shown in the app',
        intro: [
          'These rest on a reading of the files that may be wrong (a unit, how a line prints, an engine rule). A screenshot settles them.',
        ],
        entries: questionOnly,
      },
    ],
  };
}

/** The hidden calculator lines (skillquestions.json `hiddenLines`) as one group of the Skill tooltips tab */
export function hiddenLinesGroup(questions: SkillQuestionsBundle, nameOf: SkillNameOf): HelpEntryGroup {
  return {
    title: 'Every hidden tooltip line',
    intro: ['Rebuilt from the game files at every ESR release. The checks above cover these lines.'],
    entries: questions.hiddenLines.map((line) => {
      const text = (line.text ?? '')
        .replace(/%[+-]?\d*d%?/g, 'N')
        .replace(/%%/g, '%')
        .trim();
      return entry({
        id: `hidden-line-${line.skill.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${line.key}`,
        title: text === '' ? nameOf(line.skill) : `${nameOf(line.skill)}: ${text}`,
        status: 'open',
        statusNote: 'Hidden on the Skills page',
        skillIds: [line.skill],
        fields: [{ label: 'Why it is hidden', text: line.reason }],
        details: [],
      });
    }),
  };
}

// --- search -----------------------------------------------------------------------------------------------------------

/** Every word or "quoted phrase" occurs in the entry */
export function matchesHelpSearch(entryToMatch: Pick<HelpEntry, 'searchText'>, search: string): boolean {
  const terms = parseSearchTerms(search);
  return terms.every((term) => entryToMatch.searchText.includes(term));
}

/** The view with only the matching entries (empty groups dropped); the whole view for an empty search */
export function filterHelpView(view: HelpTabView, search: string): HelpTabView {
  if (search.trim() === '') return view;
  return {
    intro: view.intro,
    groups: view.groups
      .map((group) => ({ ...group, entries: group.entries.filter((item) => matchesHelpSearch(item, search)) }))
      .filter((group) => group.entries.length > 0),
  };
}

export function countHelpEntries(view: HelpTabView): number {
  return view.groups.reduce((sum, group) => sum + group.entries.length, 0);
}
