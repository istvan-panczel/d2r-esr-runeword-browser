import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SkillDetailsBundle } from '../../src/features/game-data/engine/schema.ts';
import { REPO_ROOT } from './esrClone.ts';
import { skillLinksByFile, skillLinkWarnings } from './skillLinkContent.ts';

const skills = (JSON.parse(readFileSync(join(REPO_ROOT, 'public', 'game-data', 'skilldetails.json'), 'utf8')) as SkillDetailsBundle).skills;

describe('the content files’ skill: links', () => {
  it('all name one skill of the committed skilldetails.json', () => {
    expect(skillLinkWarnings(skills)).toEqual([]);
  });

  it('are the reviewed ones (a new link is a deliberate edit: update the counts)', () => {
    // The help lists (content/help) link many skills by id; helpContent.test.ts checks them
    const counts = Object.fromEntries(
      [...skillLinksByFile()].filter(([file]) => !file.startsWith('content/help/')).map(([file, targets]) => [file, targets.length])
    );
    expect(counts).toEqual({
      'content/modifiers/modifiers.md': 14,
      'content/guide/notes/enhancement-order.md': 1,
      'content/guide/notes/hell-survival.md': 3,
      'content/guide/notes/mercenaries-oskills.md': 1,
    });
  });
});
