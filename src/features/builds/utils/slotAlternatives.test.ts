import { describe, expect, it } from 'vitest';
import type { ItemRef } from '../buildData';
import { alternativeEntries, firstNoteLine } from './slotAlternatives';

const shako: ItemRef = { type: 'freetext', name: 'Shako' };
const rare: ItemRef = { type: 'freetext', name: 'Rare circlet' };
const crown: ItemRef = { type: 'freetext', name: 'Crown of Ages' };

describe('firstNoteLine', () => {
  it('returns the first non-blank line, trimmed', () => {
    expect(firstNoteLine('\n  \n  Early game \nlater: Shako')).toBe('Early game');
  });

  it('is undefined for a missing or blank note', () => {
    expect(firstNoteLine(undefined)).toBeUndefined();
    expect(firstNoteLine(' \n ')).toBeUndefined();
  });
});

describe('alternativeEntries', () => {
  it('lists the main item first, then each alternative with its label and note line', () => {
    expect(alternativeEntries(shako, 'Best in slot', [{ ref: rare, note: 'Budget\nwith FCR' }, { ref: crown }])).toEqual([
      { key: 'main', index: -1, label: 'Main', name: 'Shako', note: 'Best in slot' },
      { key: 'alt-0', index: 0, label: 'Alt 1', name: 'Rare circlet', note: 'Budget' },
      { key: 'alt-1', index: 1, label: 'Alt 2', name: 'Crown of Ages', note: undefined },
    ]);
  });

  it('names an empty main slot with a dash', () => {
    expect(alternativeEntries(null, undefined, [{ ref: rare }])[0]).toEqual({
      key: 'main',
      index: -1,
      label: 'Main',
      name: '—',
      note: undefined,
    });
  });
});
