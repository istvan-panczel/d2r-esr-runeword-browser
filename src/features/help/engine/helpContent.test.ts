import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SkillDetailsBundle, SkillQuestionsBundle } from '@/features/game-data/engine/schema';
import { createSkillTargets, skillLinkTargets } from '@/features/skills/utils/skillTargets';
import { DISCORD_URL, NAV_ENTRIES } from '@/core/navigation/navConfig';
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
 * (the mod author is "CelestialRay"), contact details and internal wording. Case-insensitive.
 */
const PRIVATE_MARKERS: readonly RegExp[] = [
  /owner-notes/i,
  /\bowner\b/i,
  /\.d2s\b/i,
  /\.d2rl\b/i,
  /\bbogdan\b/i,
  /\b(mefi|istvan|panczel)\b/i,
  /\bsully\b/i,
  // The test characters of the save fixtures
  /\b(spintowin|javazon|zealoprocadin|physmagicbowazo|elebowazon|dudu|trapsin|wawa|soso)\b/i,
  /\bclaude\b/i,
  /\borchestrator\b/i,
  // "agent" as in an AI agent; the Agent of the Light aura and the loot filter agent pack are names
  /\b(sub)?agents?\b(?! of the light| pack)/i,
  // A Discord handle (name#1234)
  /\b[\w.]{2,32}#\d{4}\b/,
  /\/users\//i,
  /scratchpad/i,
];
/** Content may not hold an e-mail or @handle, nor link anywhere but the Discord invite */
const CONTENT_MARKERS: readonly RegExp[] = [...PRIVATE_MARKERS, /@/, /https?:\/\/(?!discord\.com\/invite\/)/i];

function markersIn(text: string, markers: readonly RegExp[] = CONTENT_MARKERS): string[] {
  return markers.filter((marker) => marker.test(text)).map(String);
}

/** The page's own static strings (components, intros, the menu entry), imports left out (`@/` paths) */
const HELP_SOURCES = readdirSync(resolve(ROOT, 'src/features/help'), { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
  .sort();
const sourceText = (file: string) =>
  readFileSync(resolve(ROOT, 'src/features/help', file), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*(import|export \{)/.test(line) && !/^\s*\*?\s*(\/\/|\/\*|\*)/.test(line))
    .join('\n');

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

  it.each(HELP_SOURCES)('the page source %s holds nothing private in its strings', (file) => {
    expect(markersIn(sourceText(file), PRIVATE_MARKERS)).toEqual([]);
  });

  it('holds nothing private in the menu entry', () => {
    const entry = NAV_ENTRIES.find((candidate) => candidate.kind === 'link' && candidate.item.to === '/help');
    expect(entry).toBeDefined();
    expect(markersIn(JSON.stringify(entry))).toEqual([]);
  });

  it('catches the private markers (sanity check of the scrub test)', () => {
    for (const text of [
      'see owner-notes/x.md',
      'upload javazon.d2s',
      'thanks @someone',
      'Owner request',
      'ask bogdan',
      'by MEFI',
      'Istvan said',
      'the orchestrator',
      'a review agent found',
      'ping someone#1234',
      'see https://example.com',
    ])
      expect(markersIn(text), text).not.toEqual([]);
    for (const text of [
      'An Amazon with Call to Arms on weapon set II',
      'Agent of the Light aura',
      'the loot filter agent pack',
      `post in ${DISCORD_URL}`,
    ])
      expect(markersIn(text), text).toEqual([]);
  });

  it('names only skills the generated bundle knows', () => {
    const bundle = JSON.parse(generated) as SkillQuestionsBundle;
    const ids = new Set(skills.map((skill) => skill.id));
    expect([...bundle.questionOnly, ...bundle.hiddenLines].every((entry) => ids.has(entry.skill))).toBe(true);
  });
});
