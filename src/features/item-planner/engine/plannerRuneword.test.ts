import { describe, expect, it } from 'vitest';
import {
  isGemRow,
  plannedRunewordFor,
  resolvePlannedRuneword,
  rowRunes,
  runewordBlockText,
  runewordRowFor,
  runewordRowReasons,
  runewordState,
  runewordStats,
} from './plannerRuneword';
import { ARMOR, planned, RUNEWORDS, RW_FOUR, RW_GEM, RW_JEWEL, RW_ROWS, RW_STEEL, RW_STEEL_2, SWORD } from './plannerRules.mock';

const steel = { key: 'Runeword1', name: 'Steel', rolls: [25, 25] };

describe('runeword rows', () => {
  it('lists the runes without the jewels and tells gem recipes apart', () => {
    expect(rowRunes(RW_JEWEL.rows[0])).toEqual(['r07', 'r08']);
    expect(isGemRow(RW_JEWEL.rows[0])).toBe(false);
    expect(isGemRow(RW_GEM.rows[0])).toBe(true);
    expect(isGemRow(RW_STEEL.rows[0])).toBe(false);
  });

  it('picks the first row (file order) that fits the base with these sockets and runes', () => {
    // a sword is melee: the first row; a non-melee weapon would take the second
    expect(runewordRowFor(RW_ROWS, SWORD, 2, ['r11', 'r12'])).toBe(RW_ROWS.rows[0]);
    expect(runewordRowFor(RW_ROWS, { ancestors: ['bow', 'weap'] }, 2, ['r11', 'r12'])).toBe(RW_ROWS.rows[1]);
    expect(runewordRowFor(RW_STEEL, SWORD, 3, ['r01', 'r02'])).toBeUndefined();
    expect(runewordRowFor(RW_STEEL, SWORD, 2, ['r02', 'r01'])).toBeUndefined();
    expect(runewordRowFor(RW_JEWEL, SWORD, 3, ['r07', 'r08'])).toBe(RW_JEWEL.rows[0]);
    expect(runewordRowFor(RW_GEM, SWORD, 2, ['gsw', 'r01'])).toBeUndefined();
  });
});

describe('resolvePlannedRuneword', () => {
  it('finds the key with the same name', () => {
    expect(resolvePlannedRuneword(steel, ['r01', 'r02'], RUNEWORDS)).toBe(RW_STEEL);
  });

  it('follows a moved key to the only runeword of that name with these runes', () => {
    expect(resolvePlannedRuneword({ key: 'Runeword99', name: 'Steel' }, ['r09', 'r10'], RUNEWORDS)).toBe(RW_STEEL_2);
    expect(resolvePlannedRuneword({ key: 'Runeword99', name: 'Steel' }, ['r01', 'r02'], RUNEWORDS)).toBe(RW_STEEL);
  });

  it('is undefined when the key holds another name and no runeword of the name has the runes', () => {
    expect(resolvePlannedRuneword({ key: 'Runeword1', name: 'Gone' }, ['r01', 'r02'], RUNEWORDS)).toBeUndefined();
    expect(resolvePlannedRuneword({ key: 'Runeword99', name: 'Steel' }, ['r30'], RUNEWORDS)).toBeUndefined();
  });
});

describe('runewordState', () => {
  const item = planned({ q: 'magic', sockets: 2, socketed: ['r01', 'r02'], rw: steel });

  it('is ok with the row, outdated or unfit', () => {
    expect(runewordState(planned(), SWORD, RUNEWORDS)).toEqual({ status: 'none' });
    expect(runewordState(item, SWORD, RUNEWORDS)).toMatchObject({ status: 'ok', runeword: RW_STEEL, row: RW_STEEL.rows[0] });
    expect(runewordState({ ...item, rw: { ...steel, key: 'X', name: 'Gone' } }, SWORD, RUNEWORDS).status).toBe('outdated');
    expect(runewordState({ ...item, sockets: 3 }, SWORD, RUNEWORDS).status).toBe('unfit');
    expect(runewordState(item, undefined, RUNEWORDS).status).toBe('unfit');
  });
});

describe('runewordRowReasons', () => {
  it('blocks other item types, more sockets than the base has, and a Socketed affix of another count', () => {
    expect(runewordRowReasons(SWORD, RW_STEEL.rows[0], { cap: 4, fromAffix: null })).toEqual([]);
    expect(runewordRowReasons(ARMOR, RW_FOUR.rows[0], { cap: 3, fromAffix: null })).toEqual(['type', 'sockets']);
    expect(runewordRowReasons(SWORD, RW_FOUR.rows[0], { cap: 4, fromAffix: 3 })).toEqual(['socketed-affix']);
    expect(runewordRowReasons(SWORD, RW_FOUR.rows[0], { cap: 4, fromAffix: 4 })).toEqual([]);
  });

  it('words the reasons', () => {
    const ctx = { base: SWORD, ilvl: 20, row: RW_FOUR.rows[0], cap: 2, fromAffix: 3 };
    expect(runewordBlockText('sockets', ctx)).toBe('Needs 4 sockets: SWD has at most 2 at item level 20');
    expect(runewordBlockText('socketed-affix', ctx)).toBe('Needs 4 sockets: the Socketed affix sets 3');
    expect(runewordBlockText('type', ctx)).toBe('Cannot be made in this item type');
  });
});

describe('runeword rolls and stats', () => {
  it('aligns and clamps stored rolls with the row (max where missing)', () => {
    expect(plannedRunewordFor(RW_STEEL, RW_STEEL.rows[0], [99])).toEqual({ key: 'Runeword1', name: 'Steel', rolls: [30, 25] });
    expect(plannedRunewordFor(RW_STEEL, RW_STEEL.rows[0])).toEqual({ key: 'Runeword1', name: 'Steel', rolls: [30, 25] });
  });

  it('writes the saved stats at the rolls, sorted by id', () => {
    expect(runewordStats(RW_STEEL.rows[0], [22, 25])).toEqual([
      { id: 0, param: 0, value: 22 },
      { id: 93, param: 0, value: 25 },
    ]);
  });
});
