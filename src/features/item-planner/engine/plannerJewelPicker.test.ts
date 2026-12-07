import { describe, expect, it } from 'vitest';
import type { PlannedItem } from '../model/plannedItem';
import type { PlannerLibraryEntry } from '../store/plannerLibrary';
import { encodePlannedItem } from './plannerCode';
import { jewelKindsText, jewelLibraryMatches, pastedJewel } from './plannerJewelPicker';
import { codeErrorText } from './plannerPreview';

const JEWEL: PlannedItem = { v: 1, base: 'jew', q: 'rare', ilvl: 90, affixes: [], name: 'Gloom Eye' };
const MYTHIC: PlannedItem = { v: 1, base: 'mjw', q: 'magic', ilvl: 99, affixes: [] };
const SWORD: PlannedItem = { v: 1, base: 'crs', q: 'magic', ilvl: 99, affixes: [] };
const entry = (id: string, label: string, item: PlannedItem): PlannerLibraryEntry => ({ id, label, createdAt: 0, updatedAt: 0, item });
const LIBRARY = [entry('a', 'My gloom', JEWEL), entry('b', 'Big one', MYTHIC), entry('c', 'Sword', SWORD)];
const nameOf = (item: PlannedItem) => item.name ?? item.base;
const BASE_NAMES: Record<string, string> = { crs: 'Crystal Sword', jew: 'Jewel', mjw: 'Mythical Jewel' };
const baseName = (code: string) => BASE_NAMES[code];

describe('the socket jewel picker', () => {
  it('says which jewels a socket takes', () => {
    expect(jewelKindsText(['jew', 'mjw'])).toBe('a Jewel or a Mythical Jewel');
    expect(jewelKindsText(['mjw'])).toBe('a Mythical Jewel');
  });

  it('lists the saved jewels of the allowed bases, searched by label and name, never gear', () => {
    const ids = (query: string, codes: readonly string[]) => jewelLibraryMatches(LIBRARY, query, codes, nameOf).entries.map((e) => e.id);
    expect(ids('', ['jew', 'mjw'])).toEqual(['a', 'b']);
    expect(ids('gloom', ['jew', 'mjw'])).toEqual(['a']);
    expect(ids('GLOOM EYE', ['jew'])).toEqual(['a']);
    expect(ids('sword', ['jew', 'mjw'])).toEqual([]);
    // the other kind is counted, not listed
    expect(jewelLibraryMatches(LIBRARY, '', ['mjw'], nameOf)).toMatchObject({ entries: [LIBRARY[1]], otherKind: 1 });
  });

  it('offers a pasted jewel code or link of an allowed base; says why it does not otherwise', () => {
    const code = encodePlannedItem(JEWEL);
    expect(pastedJewel('gloom', ['jew'], baseName)).toEqual({ kind: 'none' });
    expect(pastedJewel(code, ['jew', 'mjw'], baseName)).toEqual({ kind: 'jewel', jewel: JEWEL });
    expect(pastedJewel(`https://example.org/item-planner?item=${code}`, ['jew'], baseName)).toEqual({ kind: 'jewel', jewel: JEWEL });
    expect(pastedJewel(code, ['mjw'], baseName)).toEqual({
      kind: 'error',
      text: 'This code holds a Jewel; this socket takes a Mythical Jewel.',
    });
    expect(pastedJewel(encodePlannedItem(SWORD), ['jew'], baseName)).toEqual({
      kind: 'error',
      text: 'This code holds a planned Crystal Sword, not a jewel: only a jewel goes in this socket.',
    });
    // without base names (the build editor's filler search) and with both jewel kinds by default
    expect(pastedJewel(encodePlannedItem(SWORD))).toEqual({
      kind: 'error',
      text: 'This code holds a planned item, not a jewel: only a jewel goes in this socket.',
    });
    expect(pastedJewel(encodePlannedItem(MYTHIC))).toEqual({ kind: 'jewel', jewel: MYTHIC });
    expect(pastedJewel('ESRI1-!!!', ['jew'], baseName)).toEqual({ kind: 'error', text: codeErrorText('damaged') });
    expect(pastedJewel('ESRI2-abc', ['jew'], baseName)).toEqual({ kind: 'error', text: codeErrorText('newer') });
  });
});
