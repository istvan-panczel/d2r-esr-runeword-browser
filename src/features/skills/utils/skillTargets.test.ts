import { describe, expect, it } from 'vitest';
import { createSkillTargets, skillLinkProblems, skillLinkTargets } from './skillTargets';

const resolve = createSkillTargets([
  { id: 'Teleport', name: 'Teleport' },
  { id: 'Lower Resist', name: 'Lower Resist' },
  { id: 'Lower Resist Aura', name: 'Lower Resist' },
  { id: 'Amplify Damage Aura', name: 'Amplify Damage' },
  { id: 'Curse A', name: 'Same' },
  { id: 'Curse B', name: 'Same' },
]);

describe('skill: link targets', () => {
  it('resolve an id first, then a name only one skill carries (case-insensitive)', () => {
    expect(resolve('Teleport')).toEqual({ id: 'Teleport' });
    expect(resolve(' teleport ')).toEqual({ id: 'Teleport' });
    expect(resolve('Lower Resist')).toEqual({ id: 'Lower Resist' });
    expect(resolve('Amplify Damage')).toEqual({ id: 'Amplify Damage Aura' });
    expect(resolve('Same')).toEqual({ error: 'skill: "Same" is the name of several skills (Curse A, Curse B); use the id' });
    expect(resolve('Telport')).toEqual({ error: 'skill: "Telport" is no skill id or name of skilldetails.json' });
  });

  it('are read from markdown with or without angle brackets', () => {
    const markdown = 'A [Conviction](skill:Conviction) aura, [Lower Resist](<skill:Lower Resist>) charges and [x](skill:Telport).';
    expect(skillLinkTargets(markdown)).toEqual(['Conviction', 'Lower Resist', 'Telport']);
    expect(skillLinkProblems('[x](skill:Teleport) [y](skill:Telport)', resolve, 'a.md')).toEqual([
      'a.md: skill: "Telport" is no skill id or name of skilldetails.json',
    ]);
  });
});
