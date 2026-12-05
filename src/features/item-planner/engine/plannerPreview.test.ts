import { describe, expect, it } from 'vitest';
import { baseChangeMessage, baseLinesWithEnhancements, codeErrorText, outdatedAffixes } from './plannerPreview';
import { AFFIXES, P_JEWEL, P_SHARP, pick, planned, RULES, S_MIGHT } from './plannerRules.mock';
import { plannerActions, reducePlanner } from './plannerReducer';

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
    const item = planned({ affixes: [pick(P_SHARP), { k: 's', id: 400, name: 'of Gone', sig: '1:x', rolls: [1] }, pick(S_MIGHT)] });
    expect(outdatedAffixes(item, AFFIXES)).toEqual([{ index: 1, name: 'of Gone' }]);
    expect(outdatedAffixes(planned({ affixes: [pick(P_SHARP)] }), AFFIXES)).toEqual([]);
  });
});

describe('codeErrorText', () => {
  it('has a plain sentence for every reason', () => {
    for (const reason of ['format', 'newer', 'invalid'] as const) expect(codeErrorText(reason)).toMatch(/^[A-Z].*\.$/);
  });
});

describe('baseChangeMessage', () => {
  const change = (item: ReturnType<typeof planned>, code: string) => {
    const next = reducePlanner(item, plannerActions.setBase(code), RULES);
    if (next === null) throw new Error('no item');
    return baseChangeMessage(item, next, code.toUpperCase());
  };

  it('says what the base change removed', () => {
    const item = planned({
      affixes: [pick(P_SHARP), pick(S_MIGHT), pick(P_JEWEL)],
      sockets: 3,
      socketed: ['r01', 'r02'],
      crafts: [{ kind: 'meld', material: 'x', uses: 1 }],
    });
    expect(change(item, 'rin')).toBe(
      'Changed the base to RIN: removed 2 affixes that cannot roll on it, 2 sockets past its limit with 1 socket filler and the enhancements (they depend on the item type).'
    );
    expect(change(planned({ affixes: [pick(P_SHARP), pick(P_JEWEL)] }), 'arm')).toBe(
      'Changed the base to ARM: removed 1 affix that cannot roll on it.'
    );
  });

  it('is null when nothing was removed', () => {
    expect(change(planned({ affixes: [pick(P_JEWEL)], sockets: 2 }), 'arm')).toBeNull();
  });
});
