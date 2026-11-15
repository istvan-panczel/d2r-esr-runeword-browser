import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import type { SkillCalcBundle, SkillDetailsBundle, SkillNotesBundle } from '../engine/schema.ts';
import { buildSkillNotesBundle, curatedNoteProblems, NOTE_FILE_KEYS, normalizeText, skillTextLines } from './bundleSkillNotes.ts';
import { readEsrSources } from './esrSources.ts';
import {
  AUTO_NOTE_EXCLUDED,
  AUTO_NOTE_QUESTIONS,
  CURATED_SKILL_NOTES,
  PLUGIN_MENTIONS_REVIEWED,
  SKILL_NOTE_QUESTIONS,
  type CuratedSkillNote,
} from './skillTextNotes.ts';
import { runSkillTextChecks } from './skillTextChecks.ts';
import { buildStringTable } from './strings.ts';
import { parseTsv, type TsvRow } from './tsv.ts';

const ESR_DIR = resolve(__dirname, '../../../../', process.env.ESR_SOURCE_DIR ?? '../Eastern_Sun_Resurrected');
const OUTPUT_DIR = resolve(__dirname, '../../../../public/game-data');

const tsv = (text: string) => parseTsv(text, 'test.txt');

describe('curatedNoteProblems', () => {
  const table = tsv("skill\tParam9\tcalc3\nMirrored Blades\t\tln34+skill('Blade Warp'.blvl)*par9");
  const rowOf = (file: string, key: string): TsvRow | undefined =>
    file === 'skills.txt' ? table.rows.find((row) => row.str('skill') === key) : undefined;
  const note: CuratedSkillNote = {
    skill: 'Mirrored Blades',
    kind: 'dead-synergy',
    quote: 'Attack Speed per Level',
    says: 'Blade Warp: +15% Attack Speed per Level',
    gives: '+0',
    cells: [{ file: 'skills.txt', row: 'Mirrored Blades', column: 'Param9', value: '' }],
    question: 'Q03',
  };

  it('accepts a note whose cells and quote still hold', () => {
    expect(curatedNoteProblems(note, rowOf, ['%s: %+d%% Attack Speed per Level'])).toEqual([]);
  });

  it('reports a changed cell, a missing row or column and a quote that is gone', () => {
    const changed = { ...note, cells: [{ ...note.cells[0], value: '15' } as CuratedSkillNote['cells'][number]] };
    expect(curatedNoteProblems(changed, rowOf, ['Attack Speed per Level'])).toEqual([
      'skills.txt Mirrored Blades.Param9 is now "" (the note pins "15")',
    ]);
    const missing = {
      ...note,
      cells: [
        { file: 'skills.txt', row: 'Cleave', column: 'Param9', value: '' },
        { file: 'skills.txt', row: 'Mirrored Blades', column: 'Param10', value: '' },
      ],
    };
    expect(curatedNoteProblems(missing, rowOf, [])).toEqual([
      'skills.txt has no row "Cleave"',
      'skills.txt has no column Param10',
      'the quoted text "Attack Speed per Level" is not in the skill\'s strings any more',
    ]);
  });

  it('does not check a quote from another file (the clone test below does)', () => {
    expect(curatedNoteProblems({ ...note, quoteFile: 'patchnotes/3.3.md' }, rowOf, [])).toEqual([]);
  });
});

describe('the curated notes and questions', () => {
  it('name known files, kinds and questions; every question belongs to a note', () => {
    const used = new Set([
      ...CURATED_SKILL_NOTES.map((note) => note.question),
      ...Object.values(AUTO_NOTE_QUESTIONS).flatMap((id) => (id === undefined ? [] : [id])),
    ]);
    for (const note of CURATED_SKILL_NOTES) {
      expect(SKILL_NOTE_QUESTIONS[note.question], `${note.skill}: ${note.question}`).toBeDefined();
      for (const cell of note.cells) expect(NOTE_FILE_KEYS[cell.file], cell.file).toBeDefined();
    }
    expect(Object.keys(SKILL_NOTE_QUESTIONS).filter((id) => !used.has(id))).toEqual([]);
    expect([...used].filter((id) => !(id in SKILL_NOTE_QUESTIONS))).toEqual([]);
  });
});

describe.skipIf(!existsSync(ESR_DIR))('the notes against the ESR clone', () => {
  const sources = readEsrSources(ESR_DIR);
  const table = (name: keyof typeof sources.tables) => parseTsv(sources.tables[name], `${name}.txt`);
  const { strings } = buildStringTable(sources.strings);
  const details = JSON.parse(readFileSync(resolve(OUTPUT_DIR, 'skilldetails.json'), 'utf8')) as SkillDetailsBundle;
  const calc = JSON.parse(readFileSync(resolve(OUTPUT_DIR, 'skillcalc.json'), 'utf8')) as SkillCalcBundle;
  const input = {
    skills: table('skills'),
    skilldesc: table('skilldesc'),
    missiles: table('missiles'),
    monstats: table('monstats'),
    strings,
    details,
    calc,
  };
  const tables = { ...input, states: table('states'), itemtypes: table('itemtypes') };
  const byFile: Record<string, (typeof tables)['skills']> = {
    'skills.txt': tables.skills,
    'skilldesc.txt': tables.skilldesc,
    'missiles.txt': tables.missiles,
    'monstats.txt': tables.monstats,
    'states.txt': tables.states,
    'itemtypes.txt': tables.itemtypes,
  };
  const rowOf = (file: string, key: string) => {
    const column = NOTE_FILE_KEYS[file];
    return column === undefined ? undefined : byFile[file]?.rows.find((row) => row.str(column) === key);
  };

  it('every curated note still holds: its cells as pinned, its quote in the skill strings (re-check the note if not)', () => {
    const problems = CURATED_SKILL_NOTES.flatMap((note) =>
      curatedNoteProblems(note, rowOf, skillTextLines(note.skill, input)).map((problem) => `${note.skill} (${note.question}): ${problem}`)
    );
    expect(problems).toEqual([]);
  });

  it('every quote from another file of the clone (patch notes, item pages) is still there', () => {
    const text = new Map<string, string>();
    const missing = CURATED_SKILL_NOTES.filter((note) => note.quoteFile !== undefined).filter((note) => {
      const file = note.quoteFile ?? '';
      let content = text.get(file);
      if (content === undefined) {
        content = normalizeText(readFileSync(resolve(ESR_DIR, file), 'utf8').replace(/<[^>]*>/g, ' '));
        text.set(file, content);
      }
      return !content.includes(normalizeText(note.quote ?? ''));
    });
    expect(missing.map((note) => `${note.skill}: ${note.quoteFile ?? ''}`)).toEqual([]);
  });

  it('every automatic note has a question, every map entry and exclusion a note', () => {
    const keys = new Set(runSkillTextChecks(input).notes.map((note) => `${note.skill}|${note.ref}`));
    expect([...keys].filter((key) => !(key in AUTO_NOTE_QUESTIONS) && !(key in AUTO_NOTE_EXCLUDED))).toEqual([]);
    expect([...Object.keys(AUTO_NOTE_QUESTIONS), ...Object.keys(AUTO_NOTE_EXCLUDED)].filter((key) => !keys.has(key))).toEqual([]);
  });

  it('names every plugin config that mentions a skill with card notes in the reviewed list (a new one: re-check the notes)', () => {
    const notes = JSON.parse(readFileSync(resolve(OUTPUT_DIR, 'skillnotes.json'), 'utf8')) as SkillNotesBundle;
    const dir = resolve(ESR_DIR, 'd2rloader/config');
    const configs = readdirSync(dir)
      .filter((file) => file.endsWith('.toml'))
      .sort()
      .map((file) => [file, readFileSync(resolve(dir, file), 'utf8').toLowerCase()] as const);
    const mentions: Record<string, string[]> = {};
    for (const id of Object.keys(notes.skills)) {
      const names = [...new Set([id, details.skills.find((skill) => skill.id === id)?.name ?? id].map((name) => name.toLowerCase()))];
      const files = configs
        .filter(([, text]) =>
          names.some((name) => new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\']/g, '\\$&')}([^a-z]|$)`).test(text))
        )
        .map(([file]) => file);
      if (files.length > 0) mentions[id] = files;
    }
    expect(mentions).toEqual(PLUGIN_MENTIONS_REVIEWED);
  });

  it('builds without warnings', () => {
    const { warnings } = buildSkillNotesBundle({ ...input, tables: { 'states.txt': tables.states, 'itemtypes.txt': tables.itemtypes } });
    expect(warnings).toEqual([]);
  });
});
