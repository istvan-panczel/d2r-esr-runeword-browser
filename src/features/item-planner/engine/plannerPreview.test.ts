import { describe, expect, it } from 'vitest';
import { baseLinesWithEnhancements, codeErrorText, outdatedAffixes } from './plannerPreview';
import { AFFIXES, P_SHARP, pick, planned, S_MIGHT } from './plannerRules.mock';

describe('baseLinesWithEnhancements', () => {
  const lines = ['Defense: 120', 'Required Level: 45', 'Required Strength: 100'];

  it('marks the required level only when the item has enhancements', () => {
    expect(baseLinesWithEnhancements(lines, false)).toEqual(lines);
    expect(baseLinesWithEnhancements(lines, true)).toEqual([
      'Defense: 120',
      'Required Level: 45 (before enhancements)',
      'Required Strength: 100',
    ]);
  });
});

describe('outdatedAffixes', () => {
  it('lists the affixes that no longer resolve with their index', () => {
    const item = planned({ affixes: [pick(P_SHARP), { k: 's', id: 400, name: 'of Gone', rolls: [1] }, pick(S_MIGHT)] });
    expect(outdatedAffixes(item, AFFIXES)).toEqual([{ index: 1, name: 'of Gone' }]);
    expect(outdatedAffixes(planned({ affixes: [pick(P_SHARP)] }), AFFIXES)).toEqual([]);
  });
});

describe('codeErrorText', () => {
  it('has a plain sentence for every reason', () => {
    for (const reason of ['format', 'newer', 'invalid'] as const) expect(codeErrorText(reason)).toMatch(/^[A-Z].*\.$/);
  });
});
