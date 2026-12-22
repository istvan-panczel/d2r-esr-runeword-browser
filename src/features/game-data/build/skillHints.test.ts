import { describe, expect, it } from 'vitest';
import { splitSkillBonus } from './bundleCube.ts';
import { skillHintsOf, skillRowIds } from './skillHints.ts';

const rows: Readonly<Record<string, string>> = { '520': 'Lower Resist', '7': 'Conduit Proc', '112': 'Blessed Hammer' };
const skillIdOf = (param: string) => rows[param] ?? (/^\d+$/.test(param) ? null : param);

describe('skill hints of property lists', () => {
  it('names the skill of every skill property once, rows mapped to ids', () => {
    expect(
      skillHintsOf(
        [
          { code: 'hit-skill', param: '520' },
          { code: 'hit-skill', param: '520' },
          { code: 'oskill', param: 'Teleport' },
          { code: 'res-all', param: null },
          { code: 'aura', param: '999' },
        ],
        skillIdOf
      )
    ).toEqual([
      { id: 'Lower Resist', how: 'hit-skill' },
      { id: 'Teleport', how: 'oskill' },
    ]);
  });

  it('reads property groups (Darien’s Glory names its procs through one)', () => {
    const groups: Readonly<Record<string, { code: string; param: string | null }[]>> = {
      'darien-full-set': [
        { code: 'gethit-skill', param: 'Holy Bolt' },
        { code: 'gethit-skill', param: '112' },
      ],
    };
    expect(skillHintsOf([{ code: 'darien-full-set', param: null }], skillIdOf, (code) => groups[code])).toEqual([
      { id: 'Holy Bolt', how: 'gethit-skill' },
      { id: 'Blessed Hammer', how: 'gethit-skill' },
    ]);
  });

  it('maps every skill param as written, rows first (cubemain names skills by name since ESR 3.4)', () => {
    expect(
      skillRowIds(
        [
          { code: 'hit-skill', param: '520' },
          { code: 'hit-skill', param: '7' },
          { code: 'oskill', param: 'Teleport' },
          { code: 'aura', param: 'Axe Swarm' },
          { code: 'aura', param: '999' },
          { code: 'res-fire', param: '5' },
        ],
        skillIdOf
      )
    ).toEqual({ '7': 'Conduit Proc', '520': 'Lower Resist', 'Axe Swarm': 'Axe Swarm', Teleport: 'Teleport' });
  });
});

describe('splitSkillBonus (cube outputs)', () => {
  const skills = new Set(['blessed aim', 'fade', 'molten focus', 'glacial focus', 'spell mastery']);

  it('moves the skill lines out of the parentheses', () => {
    expect(splitSkillBonus('The same item (Level 10 Blessed Aim Aura When Equipped)', skills)).toEqual({
      output: 'The same item',
      bonus: ['Level 10 Blessed Aim Aura When Equipped'],
    });
    expect(splitSkillBonus('Magic item of the same type (2 sockets, 20% Chance to Cast Level 6 Fade when Struck)', skills)).toEqual({
      output: 'Magic item of the same type (2 sockets)',
      bonus: ['20% Chance to Cast Level 6 Fade when Struck'],
    });
    expect(splitSkillBonus('The same item (mercenary only, +10 to Molten Focus, +10 to Glacial Focus)', skills)).toEqual({
      output: 'The same item (mercenary only)',
      bonus: ['+10 to Molten Focus', '+10 to Glacial Focus'],
    });
  });

  it('leaves other outputs alone: no skill line, skill tabs, alternatives', () => {
    expect(splitSkillBonus('The same item (+5 to Life)', skills)).toBeNull();
    expect(splitSkillBonus('Magic item of the same type (1-2 sockets, +(1 to 2) to Traps (Assassin Only))', skills)).toBeNull();
    expect(splitSkillBonus('The same item (+1 to Spell Mastery) / The same item (+2 to Spell Mastery)', skills)).toBeNull();
    expect(splitSkillBonus('The same item', skills)).toBeNull();
  });
});
