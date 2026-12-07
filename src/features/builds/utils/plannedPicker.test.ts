import { describe, expect, it } from 'vitest';
import { encodePlannedItem } from '@/features/item-planner/engine/plannerCode';
import { codeErrorText } from '@/features/item-planner/engine/plannerPreview';
import type { PlannerLibraryEntry } from '@/features/item-planner/store/plannerLibrary';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import type { CraftAnnotation } from '../buildData';
import {
  libraryMatches,
  looksLikeItemCode,
  pastedOffer,
  plannedFitsSlot,
  JEWEL_CODE_TEXT,
  plannedPlacement,
  quickPlannedName,
  type PlannedSlotData,
} from './plannedPicker';
import { MAGIC_BLADE, MAGIC_BLADE_NAME, RARE_BLADE, TEXT_DATA } from './plannedItems.mock';
import type { SlotTypeInfo } from './slotFit';

const type = (name: string, ancestors: string[]): SlotTypeInfo => ({ name, ancestors, cls: null });

const DATA: PlannedSlotData = {
  baseByCode: new Map([
    ['bld', { type: 'swor', name: 'Blade' }],
    ['plt', { type: 'tors', name: 'Plate Mail' }],
    ['rin', { type: 'ring', name: 'Ring' }],
    // a base whose type maps to no slot: fits everywhere
    ['odd', { type: 'oddt', name: 'Oddity' }],
  ]),
  typeByCode: new Map([
    ['swor', type('Sword', ['swor', 'mele', 'weap'])],
    ['mele', type('Melee Weapon', ['mele', 'weap'])],
    ['weap', type('Weapon', ['weap'])],
    ['tors', type('Armor', ['tors', 'armo'])],
    ['armo', type('Any Armor', ['armo'])],
    ['ring', type('Ring', ['ring', 'misc'])],
    ['misc', type('Miscellaneous', ['misc'])],
    ['oddt', type('Oddity', ['oddt'])],
  ]),
};

const PLATE: PlannedItem = { v: 1, base: 'plt', q: 'rare', ilvl: 80, affixes: [], name: 'Grim Shell' };
const RING: PlannedItem = { v: 1, base: 'rin', q: 'magic', ilvl: 50, affixes: [] };
const JEWEL: PlannedItem = { v: 1, base: 'jew', q: 'rare', ilvl: 50, affixes: [], name: 'Gloom Eye' };

const entry = (id: string, label: string, item: PlannedItem): PlannerLibraryEntry => ({ id, label, createdAt: 1, updatedAt: 1, item });
const LIBRARY = [entry('a', 'My sword', MAGIC_BLADE), entry('b', 'Chest piece', PLATE), entry('c', 'Spare ring', RING)];

const DSTONE: CraftAnnotation = { kind: 'dstone', material: 'ds1', uses: 3 };

describe('plannedFitsSlot', () => {
  it('fits by the base type slot groups; a one-handed sword also fits the off hand', () => {
    expect(plannedFitsSlot(MAGIC_BLADE, 'weapon', DATA)).toBe(true);
    expect(plannedFitsSlot(MAGIC_BLADE, 'shield2', DATA)).toBe(true);
    expect(plannedFitsSlot(MAGIC_BLADE, 'armor', DATA)).toBe(false);
    expect(plannedFitsSlot(RING, 'ring2', DATA)).toBe(true);
    expect(plannedFitsSlot(RING, 'amulet', DATA)).toBe(false);
  });

  it('never fits a planned jewel: it goes in a socket', () => {
    expect(plannedFitsSlot(JEWEL, 'ring1', DATA)).toBe(false);
    expect(plannedFitsSlot({ base: 'mjw' }, 'weapon', DATA)).toBe(false);
  });

  it('an unknown base or a type without slots fits everywhere', () => {
    expect(plannedFitsSlot({ base: 'zzz' }, 'boots', DATA)).toBe(true);
    expect(plannedFitsSlot({ base: 'odd' }, 'boots', DATA)).toBe(true);
  });
});

describe('quickPlannedName', () => {
  it('magic: the stored prefix and suffix around the base name', () => {
    expect(quickPlannedName(MAGIC_BLADE, 'Blade')).toBe(MAGIC_BLADE_NAME);
    expect(quickPlannedName(RING, 'Ring')).toBe('Ring');
  });

  it('rare: its own name, else the base name; the code without a base name', () => {
    expect(quickPlannedName(RARE_BLADE, 'Blade')).toBe('Doom Edge');
    expect(quickPlannedName({ ...PLATE, name: undefined }, 'Plate Mail')).toBe('Plate Mail');
    expect(quickPlannedName({ ...PLATE, name: undefined }, undefined)).toBe('plt');
  });
});

describe('libraryMatches', () => {
  it('never lists a jewel, not even with show all', () => {
    const withJewel = [...LIBRARY, entry('j', 'My jewel', JEWEL)];
    expect(libraryMatches(withJewel, '', 'ring1', true, DATA).entries.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(libraryMatches(withJewel, 'jewel', 'ring1', false, DATA)).toEqual({ entries: [], hidden: 0 });
  });

  it('says a pasted jewel code goes in a socket', () => {
    expect(pastedOffer(encodePlannedItem(JEWEL), 'ring1', DATA)).toEqual({ kind: 'error', text: JEWEL_CODE_TEXT });
  });

  it('lists the entries that fit the slot and counts the hidden ones (empty query: all)', () => {
    const result = libraryMatches(LIBRARY, '', 'armor', false, DATA);
    expect(result.entries.map((e) => e.id)).toEqual(['b']);
    expect(result.hidden).toBe(2);
  });

  it('show all lists every match and hides nothing', () => {
    const result = libraryMatches(LIBRARY, '', 'armor', true, DATA);
    expect(result.entries.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(result.hidden).toBe(0);
  });

  it('searches the label and the item name, case ignored', () => {
    expect(libraryMatches(LIBRARY, 'SWORD', 'weapon', false, DATA).entries.map((e) => e.id)).toEqual(['a']);
    expect(libraryMatches(LIBRARY, 'of might', 'weapon', false, DATA).entries.map((e) => e.id)).toEqual(['a']);
    expect(libraryMatches(LIBRARY, 'grim', 'weapon', false, DATA)).toEqual({ entries: [], hidden: 1 });
  });
});

describe('looksLikeItemCode / pastedOffer', () => {
  const code = encodePlannedItem(MAGIC_BLADE);

  it('reads the code prefix or an item link as a code attempt', () => {
    expect(looksLikeItemCode(` ${code} `)).toBe(true);
    expect(looksLikeItemCode(`https://example.org/item-planner?item=${code}`)).toBe(true);
    expect(looksLikeItemCode('ESRI1-')).toBe(true);
    expect(looksLikeItemCode('Shako')).toBe(false);
    expect(looksLikeItemCode('esri')).toBe(false);
  });

  it('offers nothing for ordinary search text', () => {
    expect(pastedOffer('Harlequin', 'helmet', DATA)).toEqual({ kind: 'none' });
  });

  it('offers a decoded item, with whether it fits the slot', () => {
    expect(pastedOffer(code, 'weapon', DATA)).toEqual({ kind: 'item', item: MAGIC_BLADE, fits: true });
    expect(pastedOffer(`/item-planner?item=${code}`, 'helmet', DATA)).toEqual({ kind: 'item', item: MAGIC_BLADE, fits: false });
  });

  it('gives the decode error for a broken or newer code', () => {
    expect(pastedOffer('ESRI1-@@@', 'weapon', DATA)).toEqual({ kind: 'error', text: codeErrorText('damaged') });
    expect(pastedOffer('ESRI2-abc', 'weapon', DATA)).toEqual({ kind: 'error', text: codeErrorText('newer') });
    expect(pastedOffer(encodePlannedItem({ ...MAGIC_BLADE, ilvl: 500 } as PlannedItem), 'weapon', DATA).kind).toBe('error');
  });
});

describe('plannedPlacement', () => {
  it('renders the name with the text data and keeps the slot crafts when the item has none', () => {
    const placed = plannedPlacement(MAGIC_BLADE, TEXT_DATA, 'fallback');
    expect(placed.ref).toEqual({ type: 'planned', name: MAGIC_BLADE_NAME, item: MAGIC_BLADE });
    expect(placed.crafts).toBeUndefined();
  });

  it("moves the item's own enhancements to the slot's crafts and out of the ref", () => {
    const placed = plannedPlacement({ ...MAGIC_BLADE, crafts: [DSTONE] }, TEXT_DATA, 'fallback');
    expect(placed.crafts).toEqual([DSTONE]);
    expect(placed.ref.item.crafts).toBeUndefined();
    expect(placed.mapled).toBe(false);
  });

  it("moves the item's mapled to the slot's flag with its enhancements; without enhancements the slot keeps its own", () => {
    const placed = plannedPlacement({ ...MAGIC_BLADE, crafts: [DSTONE], mapled: true }, TEXT_DATA, 'fallback');
    expect(placed.mapled).toBe(true);
    expect(placed.ref.item).not.toHaveProperty('mapled');
    expect(plannedPlacement(MAGIC_BLADE, TEXT_DATA, 'fallback').mapled).toBeUndefined();
  });

  it('makes stored affix ids current (an ESR update moved the row)', () => {
    const moved: PlannedItem = { ...MAGIC_BLADE, affixes: MAGIC_BLADE.affixes.map((a) => (a.k === 's' ? { ...a, id: 77 } : a)) };
    expect(plannedPlacement(moved, TEXT_DATA, 'fallback').ref.item).toEqual(MAGIC_BLADE);
  });

  it('without data: the item as it is, under the fallback name', () => {
    const placed = plannedPlacement({ ...RARE_BLADE, crafts: [DSTONE] }, null, ' Doom Edge ');
    expect(placed.ref.name).toBe('Doom Edge');
    expect(placed.ref.item).toEqual(RARE_BLADE);
    expect(placed.crafts).toEqual([DSTONE]);
  });
});
