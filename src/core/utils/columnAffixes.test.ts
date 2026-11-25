import { describe, it, expect } from 'vitest';
import type { Affix, BonusPool, ColumnBonusPools, SocketableBonuses } from '@/core/db/models';
import { firstNonEmptyPools, groupEqualColumns, hasColumnDifferences, hasPoolColumnDifferences } from './columnAffixes';

function affix(rawText: string): Affix {
  return { rawText, pattern: rawText, value: null, valueType: 'none' };
}

function columns(weaponsGloves: string[], helmsBoots: string[], armorShieldsBelts: string[]): SocketableBonuses {
  return {
    weaponsGloves: weaponsGloves.map(affix),
    helmsBoots: helmsBoots.map(affix),
    armorShieldsBelts: armorShieldsBelts.map(affix),
  };
}

describe('hasColumnDifferences', () => {
  it('returns false for zero or one category', () => {
    const cols = columns(['a'], ['b'], ['c']);
    expect(hasColumnDifferences(cols, [])).toBe(false);
    expect(hasColumnDifferences(cols, ['weaponsGloves'])).toBe(false);
  });

  it('returns false when all relevant columns are identical', () => {
    const cols = columns(['a', 'b'], ['a', 'b'], ['x']);
    expect(hasColumnDifferences(cols, ['weaponsGloves', 'helmsBoots'])).toBe(false);
  });

  it('ignores columns outside the given categories', () => {
    const cols = columns(['a'], ['a'], ['different']);
    expect(hasColumnDifferences(cols, ['weaponsGloves', 'helmsBoots'])).toBe(false);
  });

  it('detects differing text', () => {
    const cols = columns(['a', 'b'], ['a', 'c'], []);
    expect(hasColumnDifferences(cols, ['weaponsGloves', 'helmsBoots'])).toBe(true);
  });

  it('detects differing lengths', () => {
    const cols = columns(['a'], [], ['a', 'b']);
    expect(hasColumnDifferences(cols, ['weaponsGloves', 'armorShieldsBelts'])).toBe(true);
  });

  it('detects order differences', () => {
    const cols = columns(['a', 'b'], ['b', 'a'], []);
    expect(hasColumnDifferences(cols, ['weaponsGloves', 'helmsBoots'])).toBe(true);
  });
});

function pool(label: string, lines: string[]): BonusPool {
  return { label, affixes: lines.map(affix) };
}

function poolColumns(weaponsGloves: BonusPool[], helmsBoots: BonusPool[], armorShieldsBelts: BonusPool[]): ColumnBonusPools {
  return { weaponsGloves, helmsBoots, armorShieldsBelts };
}

describe('hasPoolColumnDifferences', () => {
  const a = pool('1-2 of the following:', ['a', 'b']);

  it('returns false for one category or identical columns', () => {
    const cols = poolColumns([a], [a], [pool('x', ['y'])]);
    expect(hasPoolColumnDifferences(cols, ['weaponsGloves'])).toBe(false);
    expect(hasPoolColumnDifferences(cols, ['weaponsGloves', 'helmsBoots'])).toBe(false);
  });

  it('detects differing labels, lines or pool counts', () => {
    const categories = ['weaponsGloves', 'helmsBoots'] as const;
    expect(hasPoolColumnDifferences(poolColumns([a], [pool('2-3 of the following:', ['a', 'b'])], []), categories)).toBe(true);
    expect(hasPoolColumnDifferences(poolColumns([a], [pool(a.label, ['a', 'c'])], []), categories)).toBe(true);
    expect(hasPoolColumnDifferences(poolColumns([a], [a, a], []), categories)).toBe(true);
  });

  it('does not treat lines moved across a pool boundary as equal', () => {
    const cols = poolColumns([pool('h', ['a']), pool('h', ['b'])], [pool('h', ['a', 'b'])], []);
    expect(hasPoolColumnDifferences(cols, ['weaponsGloves', 'helmsBoots'])).toBe(true);
  });
});

describe('firstNonEmptyPools', () => {
  it('returns the first column with pools, or none', () => {
    const a = pool('h', ['a']);
    expect(firstNonEmptyPools(poolColumns([], [a], []))).toEqual([a]);
    expect(firstNonEmptyPools(poolColumns([], [], []))).toEqual([]);
  });
});

describe('groupEqualColumns', () => {
  const texts = (cols: SocketableBonuses) =>
    groupEqualColumns(cols).map((group) => ({ categories: group.categories, lines: group.affixes.map((a) => a.rawText) }));

  it('merges three equal columns into one group (Shi Rune)', () => {
    const cols = columns(['+5 to Mana after each Kill'], ['+5 to Mana after each Kill'], ['+5 to Mana after each Kill']);
    expect(texts(cols)).toEqual([
      { categories: ['weaponsGloves', 'helmsBoots', 'armorShieldsBelts'], lines: ['+5 to Mana after each Kill'] },
    ]);
  });

  it('merges two equal columns and keeps the third apart', () => {
    expect(texts(columns(['a'], ['b'], ['b']))).toEqual([
      { categories: ['weaponsGloves'], lines: ['a'] },
      { categories: ['helmsBoots', 'armorShieldsBelts'], lines: ['b'] },
    ]);
  });

  it('merges the first and third column at the place of the first', () => {
    expect(texts(columns(['a'], ['b'], ['a']))).toEqual([
      { categories: ['weaponsGloves', 'armorShieldsBelts'], lines: ['a'] },
      { categories: ['helmsBoots'], lines: ['b'] },
    ]);
  });

  it('keeps three different columns apart', () => {
    expect(texts(columns(['a'], ['b'], ['c'])).map((group) => group.categories)).toEqual([
      ['weaponsGloves'],
      ['helmsBoots'],
      ['armorShieldsBelts'],
    ]);
  });

  it('needs the same lines in the same order', () => {
    expect(texts(columns(['a', 'b'], ['b', 'a'], ['a'])).map((group) => group.categories)).toEqual([
      ['weaponsGloves'],
      ['helmsBoots'],
      ['armorShieldsBelts'],
    ]);
  });

  it('leaves out empty columns', () => {
    expect(texts(columns(['a'], [], []))).toEqual([{ categories: ['weaponsGloves'], lines: ['a'] }]);
    expect(groupEqualColumns(columns([], [], []))).toEqual([]);
  });
});
