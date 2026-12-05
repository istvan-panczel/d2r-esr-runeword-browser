import { describe, expect, it } from 'vitest';
import {
  compactSlotLabel,
  defaultDollSelection,
  dollMainSlots,
  initialWeaponSet,
  mercDollKeys,
  playerDollKeys,
  selectableKeys,
  selectionAfterSetSwitch,
  shownDollSelection,
  shownWeaponSet,
} from './gearSelection';

const keys = (...list: string[]): ReadonlySet<string> => new Set(list);

describe('doll keys', () => {
  it('shows the main hands on Set I and the weapon swap on Set II, in doll order', () => {
    expect(playerDollKeys('I')).toEqual([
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
    const set2 = playerDollKeys('II');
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
    expect(defaultDollSelection(playerDollKeys('I'), keys('player:helmet', 'player:weapon'))).toBe('player:weapon');
    expect(defaultDollSelection(playerDollKeys('II'), keys('player:helmet', 'swap:weapon2'))).toBe('swap:weapon2');
    expect(defaultDollSelection(mercDollKeys(), keys('merc:armor', 'merc:weapon'))).toBe('merc:weapon');
  });

  it('falls back to the first filled slot in doll order', () => {
    expect(defaultDollSelection(playerDollKeys('I'), keys('player:boots', 'player:amulet'))).toBe('player:amulet');
  });

  it('ignores slots the doll does not show', () => {
    expect(defaultDollSelection(playerDollKeys('I'), keys('swap:weapon2', 'player:belt'))).toBe('player:belt');
  });

  it('is null when nothing can be selected', () => {
    expect(defaultDollSelection(playerDollKeys('I'), keys())).toBeNull();
  });
});

describe('initialWeaponSet', () => {
  it('starts on Set I', () => {
    expect(initialWeaponSet(keys('player:helmet', 'swap:weapon2'))).toBe('I');
    expect(initialWeaponSet(keys())).toBe('I');
  });

  it('starts on Set II when only the weapon swap has gear', () => {
    expect(initialWeaponSet(keys('swap:shield2'))).toBe('II');
  });
});

describe('selectionAfterSetSwitch', () => {
  const all = keys('player:helmet', 'player:weapon', 'player:shield', 'swap:weapon2', 'swap:shield2');

  it('moves a selected hand to the same hand of the other set', () => {
    expect(selectionAfterSetSwitch('player:weapon', 'II', all)).toBe('swap:weapon2');
    expect(selectionAfterSetSwitch('player:shield', 'II', all)).toBe('swap:shield2');
    expect(selectionAfterSetSwitch('swap:shield2', 'I', all)).toBe('player:shield');
  });

  it("falls back to the new doll's first selection when that hand is empty", () => {
    expect(selectionAfterSetSwitch('player:shield', 'II', keys('player:helmet', 'player:shield', 'swap:weapon2'))).toBe('swap:weapon2');
    expect(selectionAfterSetSwitch('player:weapon', 'II', keys('player:helmet', 'player:weapon'))).toBe('player:helmet');
  });

  it('keeps any other selection', () => {
    expect(selectionAfterSetSwitch('player:helmet', 'II', all)).toBe('player:helmet');
    expect(selectionAfterSetSwitch(null, 'II', all)).toBeNull();
  });
});

describe('shownDollSelection', () => {
  const selectable = keys('player:helmet', 'player:weapon', 'swap:weapon2');

  it('keeps a pick the doll shows', () => {
    expect(shownDollSelection('player:helmet', playerDollKeys('I'), selectable)).toBe('player:helmet');
  });

  it('uses the default without a pick, for a slot not on the doll, or one no longer selectable', () => {
    expect(shownDollSelection(null, playerDollKeys('I'), selectable)).toBe('player:weapon');
    expect(shownDollSelection('swap:weapon2', playerDollKeys('I'), selectable)).toBe('player:weapon');
    expect(shownDollSelection('player:boots', playerDollKeys('I'), selectable)).toBe('player:weapon');
  });
});

describe('shownWeaponSet', () => {
  it('is Set I without a weapon swap, whatever was switched to', () => {
    expect(shownWeaponSet(false, 'II', keys('swap:weapon2'))).toBe('I');
  });

  it('keeps the set switched to, else starts on the initial set', () => {
    expect(shownWeaponSet(true, 'I', keys('swap:weapon2'))).toBe('I');
    expect(shownWeaponSet(true, null, keys('swap:weapon2'))).toBe('II');
    expect(shownWeaponSet(true, null, keys('player:helmet'))).toBe('I');
  });
});

describe('dollMainSlots', () => {
  it('draws all ten main slots on Set I and leaves the hands to the swap on Set II', () => {
    expect(dollMainSlots('I')).toHaveLength(10);
    expect(dollMainSlots('II')).toEqual(['helmet', 'amulet', 'armor', 'ring1', 'belt', 'ring2', 'gloves', 'boots']);
  });
});

describe('compactSlotLabel', () => {
  it('names the weapon set on a hand when the build has a weapon swap', () => {
    expect(compactSlotLabel('weapon', 'I', true)).toBe('Weapon (Set I)');
    expect(compactSlotLabel('shield2', 'II', true)).toBe('Shield (Set II)');
  });

  it('is the plain slot name otherwise', () => {
    expect(compactSlotLabel('weapon', 'I', false)).toBe('Weapon');
    expect(compactSlotLabel('helmet', 'II', true)).toBe('Helmet');
  });
});
