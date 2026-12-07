import { describe, expect, it } from 'vitest';
import { capList, groupsCapText, listCapText } from './listCap';

describe('capList', () => {
  it('keeps a short list whole', () => {
    const items = ['a', 'b'];
    expect(capList(items, 5)).toEqual({ shown: ['a', 'b'], total: 2 });
  });

  it('keeps a list of exactly the cap whole', () => {
    expect(capList([1, 2, 3], 3)).toEqual({ shown: [1, 2, 3], total: 3 });
  });

  it('cuts a long list and keeps the full count', () => {
    expect(capList([1, 2, 3, 4, 5], 2)).toEqual({ shown: [1, 2], total: 5 });
  });

  it('handles an empty list', () => {
    expect(capList([], 10)).toEqual({ shown: [], total: 0 });
  });
});

describe('listCapText', () => {
  it('says how many are shown when the list was cut', () => {
    expect(listCapText(100, 638)).toBe('Showing 100 of 638: type to narrow.');
  });

  it('is null when everything is shown', () => {
    expect(listCapText(12, 12)).toBeNull();
    expect(listCapText(0, 0)).toBeNull();
  });
});

describe('groupsCapText', () => {
  it('sums what the cut groups leave out, null when all are whole', () => {
    expect(
      groupsCapText([
        { shown: 8, total: 8 },
        { shown: 0, total: 0 },
      ])
    ).toBeNull();
    expect(groupsCapText([{ shown: 8, total: 9 }])).toBe('1 more match is not listed: type to narrow.');
    expect(
      groupsCapText([
        { shown: 8, total: 20 },
        { shown: 8, total: 11 },
        { shown: 2, total: 2 },
      ])
    ).toBe('15 more matches are not listed: type to narrow.');
  });
});
