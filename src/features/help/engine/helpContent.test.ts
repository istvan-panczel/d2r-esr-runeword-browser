import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SkillDetailsBundle, SkillQuestionsBundle } from '@/features/game-data/engine/schema';
import { createSkillTargets, skillLinkTargets } from '@/features/skills/utils/skillTargets';
import { helpItems, parseHelpContent } from './helpContent';
import { HELP_TABS } from './helpTabs';

const ROOT = resolve(import.meta.dirname, '../../../..');
const HELP_DIR = resolve(ROOT, 'content/help');
const files = readdirSync(HELP_DIR)
  .filter((file) => file.endsWith('.md'))
  .sort();
const texts = new Map(files.map((file) => [file, readFileSync(resolve(HELP_DIR, file), 'utf8')]));
const skills = (JSON.parse(readFileSync(resolve(ROOT, 'public/game-data/skilldetails.json'), 'utf8')) as SkillDetailsBundle).skills;
const generated = readFileSync(resolve(ROOT, 'public/game-data/skillquestions.json'), 'utf8');
const openQuestions = readFileSync(resolve(ROOT, 'content/modifiers/open-questions.md'), 'utf8');

/**
 * What must never reach the public page: private notes and their paths, save file names, personal names and handles
 * (the mod author is "CelestialRay"), contact details and internal wording
 */
const PRIVATE_MARKERS: readonly (string | RegExp)[] = [
  'owner-notes',
  'owner decision',
  'owner rule',
  'ask the owner',
  'the owner',
  '.d2s',
  '.d2rl',
  'Bogdan',
  '@',
  '/Users/',
  'scratchpad',
  'Claude',
  /\b(SpinToWin|Javazon|ZealoProcadin|PhysMagicBowazo|EleBowazon|Dudu|Trapsin|Wawa|Soso|Mefi)\b/,
  /\bSully\b/,
  /https?:\/\/(?!discord\.com\/invite\/)/,
];

function markersIn(text: string): string[] {
  return PRIVATE_MARKERS.filter((marker) => (typeof marker === 'string' ? text.includes(marker) : marker.test(text))).map(String);
}

describe('content/help', () => {
  it('has one file per content tab and nothing else', () => {
    const contentTabs = HELP_TABS.filter((tab) => tab.kind === 'content').map((tab) => `${tab.id}.md`);
    expect(files).toEqual([...contentTabs].sort());
  });

  it.each(files)('%s parses without errors, with sections and items', (file) => {
    const { content, errors } = parseHelpContent(texts.get(file) ?? '');
    expect(errors).toEqual([]);
    expect(content.title).not.toBe('');
    expect(content.sections.length).toBeGreaterThan(0);
  });

  it('uses each item id once across all files', () => {
    const ids = [...texts.values()].flatMap((text) => helpItems(parseHelpContent(text).content).map((item) => item.id));
    expect(ids.length).toBeGreaterThan(100);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it('links only skills of the committed skilldetails.json, by id', () => {
    const resolveTarget = createSkillTargets(skills);
    for (const [file, text] of texts) {
      for (const target of skillLinkTargets(text)) {
        expect(target, `${file}: write skill links as skill:id:<id>`).toMatch(/^id:/);
        expect(resolveTarget(target), `${file}: ${target}`).not.toHaveProperty('error');
      }
    }
  });

  it.each([...files, 'skillquestions.json', 'open-questions.md'])('%s holds nothing private', (file) => {
    const text = file === 'skillquestions.json' ? generated : file === 'open-questions.md' ? openQuestions : (texts.get(file) ?? '');
    expect(markersIn(text)).toEqual([]);
  });

  it('catches the private markers (sanity check of the scrub test)', () => {
    expect(markersIn('see owner-notes/x.md')).not.toEqual([]);
    expect(markersIn('upload Javazon.d2s')).not.toEqual([]);
    expect(markersIn('thanks @someone')).not.toEqual([]);
    expect(markersIn('per the owner decision')).not.toEqual([]);
    expect(markersIn('ask Bogdan')).not.toEqual([]);
    expect(markersIn('An Amazon with Call to Arms on weapon set II')).toEqual([]);
  });

  it('names only skills the generated bundle knows', () => {
    const bundle = JSON.parse(generated) as SkillQuestionsBundle;
    const ids = new Set(skills.map((skill) => skill.id));
    expect([...bundle.questionOnly, ...bundle.hiddenLines].every((entry) => ids.has(entry.skill))).toBe(true);
  });
});
