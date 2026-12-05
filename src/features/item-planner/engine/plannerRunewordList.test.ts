import { describe, expect, it } from 'vitest';
import { runeRecipe, runewordPickerList, runewordPickerSource } from './plannerRunewordList';
import { ARMOR, P_MECHANIC, pick, planned, RULES } from './plannerRules.mock';

const names = (entries: readonly { runeword: { name: string }; row: { sockets: number } }[]) =>
  entries.map((entry) => `${entry.runeword.name} ${String(entry.row.sockets)}`);

describe('runewordPickerSource', () => {
  it('lists one entry per recipe variant without gem recipes, sorted by name, with their reasons', () => {
    const source = runewordPickerSource(planned({ q: 'magic', ilvl: 30 }), RULES.bases[0], RULES); // sword, 3 sockets
    expect(source).toMatchObject({ cap: 3, fromAffix: null });
    expect(names(source.entries)).toEqual(['Four 4', 'Jeweled 3', 'Rows 2', 'Steel 2', 'Steel 2']);
    expect(source.entries.map((entry) => entry.reasons)).toEqual([['sockets'], [], [], [], ['type']]);
    // the jewel kinds (jew / mjw) are one variant; the variant's row is the first that fits
    expect(source.entries[1]?.rowIndex).toBe(0);
    expect(source.entries[2]?.rowIndex).toBe(0);
  });

  it('marks the current runeword and blocks counts a Socketed affix does not set', () => {
    const item = planned({
      q: 'magic',
      affixes: [pick(P_MECHANIC)],
      sockets: 3,
      socketed: ['r07', 'r08'],
      rw: { key: 'Runeword3', name: 'Jeweled', rolls: [] },
    });
    const source = runewordPickerSource(item, RULES.bases[0], RULES);
    const jeweled = source.entries.find((entry) => entry.runeword.key === 'Runeword3');
    expect(jeweled).toMatchObject({ current: true, selectable: false, reasons: [] });
    expect(source.entries.find((entry) => entry.runeword.key === 'Runeword1')?.reasons).toEqual(['socketed-affix']);
  });
});

describe('runewordPickerList', () => {
  const source = runewordPickerSource(planned({ base: 'arm', q: 'magic' }), ARMOR, RULES);

  it('hides other item types behind the toggle, pickable entries first', () => {
    const list = runewordPickerList(source.entries, { query: '', showOtherTypes: false });
    expect(names(list.entries)).toEqual(['Steel 2', 'Steel 2']);
    expect(list).toMatchObject({ selectableCount: 2, hiddenOtherTypes: 3 });
    expect(names(runewordPickerList(source.entries, { query: '', showOtherTypes: true }).entries)).toHaveLength(5);
  });

  it('searches the name, the runes and the stat text', () => {
    expect(names(runewordPickerList(source.entries, { query: 'r09', showOtherTypes: true }).entries)).toEqual(['Steel 2']);
    expect(names(runewordPickerList(source.entries, { query: 'jewel', showOtherTypes: true }).entries)).toEqual(['Jeweled 3']);
  });

  it('writes a recipe without "Rune"', () => {
    expect(runeRecipe(['Ma Rune', 'Sa Rune'])).toBe('Ma + Sa');
  });
});
