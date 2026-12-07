import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GEAR_SELECTION,
  dollPartsOf,
  gearSelectionTitle,
  gearSlotTitle,
  gearSideOf,
  selectGearSide,
  selectGearSlot,
  selectWeaponSet,
  selectedSlotOf,
  type GearSelection,
} from './gearEditorSelection';

const at = (key: string, weaponSet: GearSelection['weaponSet'] = 'I'): GearSelection => ({ key, weaponSet });

describe('DEFAULT_GEAR_SELECTION', () => {
  it('is the player weapon on Set I', () => {
    expect(DEFAULT_GEAR_SELECTION).toEqual({ key: 'player:weapon', weaponSet: 'I' });
    expect(gearSideOf(DEFAULT_GEAR_SELECTION)).toBe('player');
  });
});

describe('selectedSlotOf', () => {
  it('parses the key', () => {
    expect(selectedSlotOf(at('merc:armor'))).toEqual({ section: 'merc', slot: 'armor' });
    expect(selectedSlotOf(at('swap:shield2', 'II'))).toEqual({ section: 'swap', slot: 'shield2' });
  });

  it('falls back to the player weapon for a key that is not one', () => {
    expect(selectedSlotOf(at('merc:weapon2'))).toEqual({ section: 'player', slot: 'weapon' });
  });
});

describe('selectGearSlot', () => {
  it('shows Set II for a swap hand and Set I for a main hand', () => {
    expect(selectGearSlot(at('player:helmet'), 'swap:weapon2')).toEqual(at('swap:weapon2', 'II'));
    expect(selectGearSlot(at('swap:weapon2', 'II'), 'player:shield')).toEqual(at('player:shield', 'I'));
  });

  it('keeps the shown set for other slots, the mercenary too', () => {
    expect(selectGearSlot(at('swap:weapon2', 'II'), 'player:boots')).toEqual(at('player:boots', 'II'));
    expect(selectGearSlot(at('player:boots', 'II'), 'merc:weapon')).toEqual(at('merc:weapon', 'II'));
  });

  it('ignores a key that is not one', () => {
    const selection = at('player:helmet');
    expect(selectGearSlot(selection, 'swap:helmet')).toBe(selection);
  });
});

describe('selectGearSide', () => {
  it('keeps the slot name going to the mercenary', () => {
    expect(selectGearSide(at('player:helmet'), 'merc')).toEqual(at('merc:helmet'));
    expect(selectGearSide(at('player:ring2'), 'merc')).toEqual(at('merc:ring2'));
  });

  it('maps a Set II hand to the mercenary hand and keeps the set', () => {
    expect(selectGearSide(at('swap:weapon2', 'II'), 'merc')).toEqual(at('merc:weapon', 'II'));
    expect(selectGearSide(at('swap:shield2', 'II'), 'merc')).toEqual(at('merc:shield', 'II'));
  });

  it('lands a hand on the shown weapon set going back to the player', () => {
    expect(selectGearSide(at('merc:weapon', 'II'), 'player')).toEqual(at('swap:weapon2', 'II'));
    expect(selectGearSide(at('merc:shield', 'I'), 'player')).toEqual(at('player:shield', 'I'));
    expect(selectGearSide(at('merc:belt', 'II'), 'player')).toEqual(at('player:belt', 'II'));
  });

  it('does nothing for the side already shown', () => {
    const selection = at('player:gloves');
    expect(selectGearSide(selection, 'player')).toBe(selection);
  });
});

describe('selectWeaponSet', () => {
  it('moves a selected hand to the same hand of the other set', () => {
    expect(selectWeaponSet(at('player:weapon'), 'II')).toEqual(at('swap:weapon2', 'II'));
    expect(selectWeaponSet(at('swap:shield2', 'II'), 'I')).toEqual(at('player:shield', 'I'));
  });

  it('keeps any other selection and only changes the set', () => {
    expect(selectWeaponSet(at('player:amulet'), 'II')).toEqual(at('player:amulet', 'II'));
    expect(selectWeaponSet(at('merc:weapon', 'I'), 'II')).toEqual(at('merc:weapon', 'II'));
  });

  it('does nothing for the set already shown', () => {
    const selection = at('swap:weapon2', 'II');
    expect(selectWeaponSet(selection, 'II')).toBe(selection);
  });
});

describe('dollPartsOf', () => {
  it('draws the ten player slots on Set I', () => {
    expect(dollPartsOf(at('player:helmet'))).toEqual([
      { section: 'player', slots: ['helmet', 'amulet', 'weapon', 'armor', 'shield', 'ring1', 'belt', 'ring2', 'gloves', 'boots'] },
    ]);
  });

  it('swaps the two hands for the weapon swap on Set II', () => {
    expect(dollPartsOf(at('player:helmet', 'II'))).toEqual([
      { section: 'player', slots: ['helmet', 'amulet', 'armor', 'ring1', 'belt', 'ring2', 'gloves', 'boots'] },
      { section: 'swap', slots: ['weapon2', 'shield2'] },
    ]);
  });

  it('draws the ten mercenary slots whatever the set', () => {
    const parts = dollPartsOf(at('merc:armor', 'II'));
    expect(parts).toHaveLength(1);
    expect(parts[0].section).toBe('merc');
    expect(parts[0].slots).toHaveLength(10);
  });
});

describe('gearSelectionTitle', () => {
  it('names the slot, the set of a hand and the mercenary', () => {
    expect(gearSelectionTitle(at('player:helmet'))).toBe('Helmet');
    expect(gearSelectionTitle(at('player:weapon'))).toBe('Weapon · Set I');
    expect(gearSelectionTitle(at('swap:shield2', 'II'))).toBe('Shield · Set II');
    expect(gearSelectionTitle(at('merc:ring1'))).toBe('Mercenary · Ring 1');
    // the Full view's three grids: the same names, so the player's, the swap's and the mercenary's weapon differ
    expect(gearSlotTitle('player', 'weapon')).toBe('Weapon · Set I');
    expect(gearSlotTitle('swap', 'weapon2')).toBe('Weapon · Set II');
    expect(gearSlotTitle('merc', 'weapon')).toBe('Mercenary · Weapon');
  });
});
