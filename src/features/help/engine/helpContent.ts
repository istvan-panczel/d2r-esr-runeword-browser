/**
 * The hand-written lists of the Help with the app page (content/help/*.md, docs/features/HELP-WITH-THE-APP.md
 * "Content"): one file per tab. Pure; the page imports the files as text (`?raw`) and the tests read them from disk.
 *
 * File format:
 *
 *   # <Tab title>
 *   <intro paragraph, optional>
 *
 *   ## <Section title>
 *   <section intro, optional>
 *
 *   ### <Item title>
 *   id: <unique slug>
 *   status: open | partly answered
 *   skills: <the skills it is about, as `[Name](skill:id:<id>)` links>
 *   setup: <the character, items and levels to test with>
 *   look: <what to look for in game>
 *   question: <an open question about the game data>
 *   app: <what the app currently shows or predicts>
 *   known: <what is already known (a partly answered question)>
 *   details: <game file references, for data folks; may repeat>
 *
 * Every field is one line; `details` may repeat. An item needs an id, a status and a `look` or a `question`. The text
 * uses the inline markup of the modifier content (`code`, **bold**, [links](/path), `skill:` links).
 */

export const HELP_STATUSES = ['open', 'partly answered'] as const;
export type HelpStatus = (typeof HELP_STATUSES)[number];

export const HELP_FIELDS = ['id', 'status', 'skills', 'setup', 'look', 'question', 'app', 'known', 'details'] as const;
export type HelpField = (typeof HELP_FIELDS)[number];

export interface HelpItem {
  readonly id: string;
  readonly title: string;
  readonly status: HelpStatus;
  readonly skills?: string;
  readonly setup?: string;
  readonly look?: string;
  readonly question?: string;
  readonly app?: string;
  readonly known?: string;
  readonly details: readonly string[];
}

export interface HelpSection {
  readonly title: string;
  readonly intro: readonly string[];
  readonly items: readonly HelpItem[];
}

export interface HelpContent {
  readonly title: string;
  readonly intro: readonly string[];
  readonly sections: readonly HelpSection[];
}

export interface HelpParseResult {
  readonly content: HelpContent;
  /** What does not follow the format ("line 12: …"); the content test fails on any */
  readonly errors: readonly string[];
}

const FIELD_LINE = /^([a-z]+):\s*(.*)$/;

function isField(name: string): name is HelpField {
  return (HELP_FIELDS as readonly string[]).includes(name);
}

function isStatus(value: string): value is HelpStatus {
  return (HELP_STATUSES as readonly string[]).includes(value);
}

interface DraftItem {
  title: string;
  line: number;
  fields: Partial<Record<Exclude<HelpField, 'details'>, string>>;
  details: string[];
}

interface DraftSection {
  title: string;
  intro: string[];
  items: DraftItem[];
}

export function parseHelpContent(text: string): HelpParseResult {
  const errors: string[] = [];
  let title = '';
  const intro: string[] = [];
  const sections: DraftSection[] = [];
  let section: DraftSection | null = null;
  let item: DraftItem | null = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const where = `line ${String(index + 1)}`;
    if (line === '') return;
    if (line.startsWith('### ')) {
      if (section === null) {
        errors.push(`${where}: an item before the first section`);
        return;
      }
      item = { title: line.slice(4).trim(), line: index + 1, fields: {}, details: [] };
      section.items.push(item);
      return;
    }
    if (line.startsWith('## ')) {
      section = { title: line.slice(3).trim(), intro: [], items: [] };
      sections.push(section);
      item = null;
      return;
    }
    if (line.startsWith('# ')) {
      if (title !== '' || sections.length > 0) errors.push(`${where}: a second title`);
      title = line.slice(2).trim();
      return;
    }
    if (item === null) {
      if (line.startsWith('<!--')) errors.push(`${where}: no HTML comments (the file ships as it is)`);
      else if (section === null) intro.push(line);
      else section.intro.push(line);
      return;
    }
    const field = FIELD_LINE.exec(line);
    const name = field?.at(1) ?? '';
    const value = field?.at(2)?.trim() ?? '';
    if (field === null || !isField(name)) {
      errors.push(`${where}: "${line.slice(0, 40)}" is not a field (${HELP_FIELDS.join(', ')})`);
      return;
    }
    if (value === '') {
      errors.push(`${where}: ${name} is empty`);
      return;
    }
    const current: DraftItem = item;
    if (name === 'details') current.details.push(value);
    else if (current.fields[name] !== undefined) errors.push(`${where}: ${name} twice in "${current.title}"`);
    else current.fields[name] = value;
  });

  if (title === '') errors.push('no "# " title');
  const content: HelpContent = {
    title,
    intro,
    sections: sections.map((draft) => ({
      title: draft.title,
      intro: draft.intro,
      items: draft.items.flatMap((entry): HelpItem[] => {
        const where = `line ${String(entry.line)} ("${entry.title}")`;
        const { id, status, skills, setup, look, question, app, known } = entry.fields;
        if (id === undefined || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
          errors.push(`${where}: needs an id (lowercase words joined by "-")`);
          return [];
        }
        if (status === undefined || !isStatus(status)) {
          errors.push(`${where}: status must be one of ${HELP_STATUSES.join(', ')}`);
          return [];
        }
        if (look === undefined && question === undefined) errors.push(`${where}: needs "look" or "question"`);
        if (status === 'partly answered' && known === undefined) errors.push(`${where}: a partly answered item needs "known"`);
        return [
          {
            id,
            title: entry.title,
            status,
            ...(skills === undefined ? {} : { skills }),
            ...(setup === undefined ? {} : { setup }),
            ...(look === undefined ? {} : { look }),
            ...(question === undefined ? {} : { question }),
            ...(app === undefined ? {} : { app }),
            ...(known === undefined ? {} : { known }),
            details: entry.details,
          },
        ];
      }),
    })),
  };
  for (const draft of sections) if (draft.items.length === 0) errors.push(`section "${draft.title}" has no items`);
  return { content, errors };
}

/** Every item of a content file, in order */
export function helpItems(content: HelpContent): HelpItem[] {
  return content.sections.flatMap((section) => section.items);
}
