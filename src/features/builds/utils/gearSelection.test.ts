import { describe, expect, it } from 'vitest';
import {
  defaultDollSelection,
  initialWeaponSet,
  mercDollKeys,
  playerDollKeys,
  selectableKeys,
  selectionAfterSetSwitch,
  shownDollSelection,
} from './gearSelection';

const keys = (...list: string[]): ReadonlySet<string> => new Set(list);

describe('doll keys', () => {
  it('shows the main hands on Set I and the weapon swap on Set II, in doll order', () => {
    expect(playerDollKeys(0)).toEqual([
      'player:helmet',
      'player:amulet',
      'player:weapon',
      'player:armor',
      'player:shield',
      'player:ring1',
      'player:belt',
      'player:ring2',
      'player:gloves',
      'player:boots',
    ]);
    const set2 = playerDollKeys(1);
    expect(set2[2]).toBe('swap:weapon2');
    expect(set2[4]).toBe('swap:shield2');
    expect(set2.filter((key) => key.startsWith('player:'))).toHaveLength(8);
  });

  it('gives the mercenary its own keys', () => {
    expect(mercDollKeys()[0]).toBe('merc:helmet');
    expect(mercDollKeys()).toHaveLength(10);
  });
});

describe('selectableKeys', () => {
  it('takes filled slots and slots with alternatives, not empty ones', () => {
    const selectable = selectableKeys(
      'player',
      { helmet: { type: 'freetext', name: 'Shako' }, armor: null, boots: undefined },
      { armor: [{}], gloves: [] }
    );
    expect([...selectable].sort()).toEqual(['player:armor', 'player:helmet']);
  });

  it('is empty for an empty section', () => {
    expect(selectableKeys('merc', {}, undefined).size).toBe(0);
  });
});

describe('defaultDollSelection', () => {
  it('prefers the weapon', () => {
    expect(defaultDollSelection(playerDollKeys(0), keys('player:helmet', 'player:weapon'))).toBe('player:weapon');
    expect(defaultDollSelection(playerDollKeys(1), keys('player:helmet', 'swap:weapon2'))).toBe('swap:weapon2');
    expect(defaultDollSelection(mercDollKeys(), keys('merc:armor', 'merc:weapon'))).toBe('merc:weapon');
  });

  it('falls back to the first filled slot in doll order', () => {
    expect(defaultDollSelection(playerDollKeys(0), keys('player:boots', 'player:amulet'))).toBe('player:amulet');
  });

  it('ignores slots the doll does not show', () => {
    expect(defaultDollSelection(playerDollKeys(0), keys('swap:weapon2', 'player:belt'))).toBe('player:belt');
  });

  it('is null when nothing can be selected', () => {
    expect(defaultDollSelection(playerDollKeys(0), keys())).toBeNull();
  });
});

describe('initialWeaponSet', () => {
  it('starts on Set I', () => {
    expect(initialWeaponSet(keys('player:helmet', 'swap:weapon2'))).toBe(0);
    expect(initialWeaponSet(keys())).toBe(0);
  });

  it('starts on Set II when only the weapon swap has gear', () => {
    expect(initialWeaponSet(keys('swap:shield2'))).toBe(1);
  });
});

describe('selectionAfterSetSwitch', () => {
  const all = keys('player:helmet', 'player:weapon', 'player:shield', 'swap:weapon2', 'swap:shield2');

  it('moves a selected hand to the same hand of the other set', () => {
    expect(selectionAfterSetSwitch('player:weapon', 1, all)).toBe('swap:weapon2');
    expect(selectionAfterSetSwitch('player:shield', 1, all)).toBe('swap:shield2');
    expect(selectionAfterSetSwitch('swap:shield2', 0, all)).toBe('player:shield');
  });

  it("falls back to the new doll's first selection when that hand is empty", () => {
    expect(selectionAfterSetSwitch('player:shield', 1, keys('player:helmet', 'player:shield', 'swap:weapon2'))).toBe('swap:weapon2');
    expect(selectionAfterSetSwitch('player:weapon', 1, keys('player:helmet', 'player:weapon'))).toBe('player:helmet');
  });

  it('keeps any other selection', () => {
    expect(selectionAfterSetSwitch('player:helmet', 1, all)).toBe('player:helmet');
    expect(selectionAfterSetSwitch(null, 1, all)).toBeNull();
  });
});

describe('shownDollSelection', () => {
  const selectable = keys('player:helmet', 'player:weapon', 'swap:weapon2');

  it('keeps a pick the doll shows', () => {
    expect(shownDollSelection('player:helmet', playerDollKeys(0), selectable)).toBe('player:helmet');
  });

  it('uses the default without a pick, for a slot not on the doll, or one no longer selectable', () => {
    expect(shownDollSelection(null, playerDollKeys(0), selectable)).toBe('player:weapon');
    expect(shownDollSelection('swap:weapon2', playerDollKeys(0), selectable)).toBe('player:weapon');
    expect(shownDollSelection('player:boots', playerDollKeys(0), selectable)).toBe('player:weapon');
  });
});
