import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { parseHtmUniqueItems } from '@/features/data-sync/parsers/htmUniqueItemsParser';
import { parseMythicalUniques } from '@/features/data-sync/parsers/mythicalUniquesParser';
import type { BasesBundle, CraftingBundle, EnhanceBundle, SetsBundle } from '@/features/game-data/engine/schema';
import type { CraftAnnotation, ItemRef } from '../buildData';
import { craftLookups, craftPickerGroups, itemEnhancementTarget, renderCrafts, transformedBase } from './crafts';
import {
  canMarkTransformed,
  MAPLED_SLOT_TEXT,
  slotFlagLines,
  slotFlagsAfterItemChange,
  slotItemTarget,
  slotTargetOptions,
  TRANSFORMED_BACK_TEXT,
  transformedPlacementText,
  slotItemProblem,
  JEWEL_IN_SLOT,
  transformPlacementProblem,
} from './slotFlags';
import { fitsSlotTransformed, isTransformedPlacement, itemFitsSlot, mythicalSlots, transformKindOfCategory } from './slotFit';

const gameData = <T>(file: string): T => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;
const fixture = (file: string) => readFileSync(resolve(__dirname, '../../../../test-fixtures', file), 'utf-8');
const bases = gameData<BasesBundle>('bases.json').bases;
const lookups = craftLookups(gameData<CraftingBundle>('crafting.json'), gameData<EnhanceBundle>('enhance.json'), bases);
const sets = gameData<SetsBundle>('sets.json').sets;

const uniqueRef = (name: string, baseItem: string, category: string): ItemRef =>
  ({ type: 'unique', id: 1, snapshot: { name, baseItem, category, reqLevel: 1, properties: [] } }) as ItemRef;
const ARACHNID = uniqueRef('Arachnid Mesh', 'Spiderweb Sash', 'Belt');
const GOLDWRAP = uniqueRef('Goldwrap', 'Heavy Belt', 'Belt');
const MAGEFIST = uniqueRef('Magefist', 'Light Gauntlets', 'Gloves');
const SHAKO = uniqueRef('Harlequin Crest', 'Shako', 'Helm');
const RUNEWORD = { type: 'runeword', name: 'X', variant: 1, snapshot: {}, base: { code: 'tbl', name: 'Heavy Belt' } } as unknown as ItemRef;
const MELD_AS_BELT: CraftAnnotation = { kind: 'meld', material: 'grb', uses: 1, as: 'belt' };

describe('transformed gloves, belts and boots in the slot picker (real data)', () => {
  const uniques = parseHtmUniqueItems(fixture('unique_armors.htm'), 'armors');
  const setItems = sets.flatMap((set) => set.items);
  const count = (list: readonly { readonly category: string }[], kind: string) =>
    list.filter((entry) => transformKindOfCategory(entry.category) === kind).length;

  it('knows the three kinds by category and nothing else', () => {
    expect(['Gloves', 'Belt', 'Boots', 'Helm', 'Any Armor', 'Ring'].map(transformKindOfCategory)).toEqual([
      'gloves',
      'belt',
      'boots',
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('offers the unique and set items of the other two kinds in each slot, never the own kind (ESR 3.3.04 counts)', () => {
    expect([count(uniques, 'gloves'), count(uniques, 'belt'), count(uniques, 'boots')]).toEqual([31, 32, 32]);
    expect([count(setItems, 'gloves'), count(setItems, 'belt'), count(setItems, 'boots')]).toEqual([19, 19, 19]);
    const offered = (slot: 'gloves' | 'belt' | 'boots') => ({
      uniques: uniques.filter((entry) => fitsSlotTransformed(slot, { type: 'unique', category: entry.category })).length,
      sets: setItems.filter((entry) => fitsSlotTransformed(slot, { type: 'set', category: entry.category })).length,
    });
    expect(offered('gloves')).toEqual({ uniques: 64, sets: 38 });
    expect(offered('belt')).toEqual({ uniques: 63, sets: 38 });
    expect(offered('boots')).toEqual({ uniques: 63, sets: 38 });
    // they do not fit the slot as themselves: the transformed group is their only way in without "Show all items"
    expect(itemFitsSlot('boots', { type: 'unique', category: 'Belt' })).toBe(false);
    expect(fitsSlotTransformed('helmet', { type: 'unique', category: 'Belt' })).toBe(false);
    expect(fitsSlotTransformed('boots', { type: 'unique', category: 'Boots' })).toBe(false);
  });

  it('leaves mythicals out: no transform row takes a mythical base (Headhunter on the Mythical Hemp Band)', () => {
    const headhunter = parseMythicalUniques(fixture('unique_mythicals.htm')).find((entry) => entry.name === 'Headhunter');
    expect(headhunter?.baseItem).toBe('Mythical Hemp Band');
    expect(bases.find((base) => base.code === 'm10')?.transforms ?? []).toEqual([]);
    expect(mythicalSlots(headhunter?.category ?? '', headhunter?.baseItem ?? '')).toContain('boots');
    const mythical = { type: 'mythical', id: 1, snapshot: { name: 'Headhunter', baseItem: 'Mythical Hemp Band', category: 'x' } };
    expect(isTransformedPlacement('boots', mythical as unknown as ItemRef)).toBe(false);
  });

  it('every unique and set glove, belt and boot whose base bases.json knows has a counterpart of each other kind', () => {
    const problems = [
      ...uniques.map((entry) => uniqueRef(entry.name, entry.baseItem, entry.category)),
      ...setItems.map(
        (entry) =>
          ({ type: 'set', name: entry.name, snapshot: { baseItem: entry.baseName, category: entry.category } }) as unknown as ItemRef
      ),
    ].flatMap((ref) => (['gloves', 'belt', 'boots'] as const).flatMap((slot) => transformPlacementProblem(slot, ref, lookups) ?? []));
    expect(problems).toEqual([]);
  });

  it('names the slot kind with its article when a base lost its counterparts', () => {
    const stripped = {
      ...lookups,
      baseByName: new Map([...lookups.baseByName].map(([name, base]) => [name, { ...base, transforms: [] }])),
    };
    expect(transformPlacementProblem('belt', MAGEFIST, stripped)).toBe(
      'Light Gauntlets cannot be transformed into a belt in the current game data.'
    );
    expect(transformPlacementProblem('boots', MAGEFIST, stripped)).toBe(
      'Light Gauntlets cannot be transformed into boots in the current game data.'
    );
  });
});

describe('the enhancement target of a transformed slot item (committed bundles)', () => {
  it('a belt in the boots slot is transformed, on the boots counterpart of its base', () => {
    expect(isTransformedPlacement('boots', GOLDWRAP)).toBe(true);
    const target = itemEnhancementTarget('boots', GOLDWRAP, lookups);
    expect(target).toMatchObject({ transformed: true, corruptionSlot: 'boots', families: ['boots', 'gloves', 'belt'] });
    expect(target.base?.name).toBe('Light Plated Boots');
    expect(transformedBase(lookups.baseByCode.get('tbl'), 'gloves', lookups)?.name).toBe('Light Gauntlets');
    // a melds made as a belt counts there
    expect(renderCrafts([MELD_AS_BELT], target, lookups)[0]).toMatchObject({
      title: 'Gem melding · Perfect Ruby ×1 · as Belt',
      stale: false,
    });
    expect(renderCrafts([MELD_AS_BELT], target, lookups)[0]?.unfit).toBeUndefined();
  });

  it('a unique-only base (Spiderweb Sash) is unknown: the slot family, transformed', () => {
    const target = itemEnhancementTarget('gloves', ARACHNID, lookups);
    expect(target).toMatchObject({ base: undefined, transformed: true, corruptionSlot: 'gloves' });
    expect(craftPickerGroups(target, lookups, []).some((group) => group.heading === 'Gem melding: as Belt')).toBe(true);
    expect(transformPlacementProblem('gloves', ARACHNID, lookups)).toBeUndefined();
  });

  it('in its own slot: transformed only with the flag; a planned item by its rolledAs; a runeword never', () => {
    expect(slotTargetOptions('belt', GOLDWRAP, undefined)).toEqual({ transformed: false, mapled: false });
    expect(slotTargetOptions('belt', GOLDWRAP, { transformed: true, mapled: true })).toEqual({ transformed: true, mapled: true });
    expect(slotItemTarget('belt', GOLDWRAP, lookups, { transformed: true }).families).toEqual(['belt', 'gloves', 'boots']);
    // the plain belt says why a belt meld made as gloves adds nothing
    const plain = slotItemTarget('belt', GOLDWRAP, lookups, undefined);
    const asGloves: CraftAnnotation = { ...MELD_AS_BELT, as: 'gloves' };
    expect(renderCrafts([asGloves], plain, lookups)[0]?.unfit).toBe(
      'Made as Gloves, and this item is not transformed, so nothing is added.'
    );
    const planned = {
      type: 'planned',
      name: 'x',
      item: { v: 1, base: 'tbl', q: 'rare', ilvl: 50, affixes: [], rolledAs: 'tgl' },
    } as const satisfies ItemRef;
    expect(slotTargetOptions('belt', planned, { transformed: true })).toEqual({ transformed: true, mapled: false });
    expect(
      slotTargetOptions('belt', { ...planned, item: { ...planned.item, rolledAs: undefined } }, { transformed: true }).transformed
    ).toBe(false);
    expect(slotItemTarget('belt', planned, lookups, undefined).transformed).toBe(true);
    // an invalid rolledAs (a magic item, a base that is no counterpart) leaves the planned item untransformed
    expect(slotItemTarget('belt', { ...planned, item: { ...planned.item, q: 'magic' } }, lookups, undefined).transformed).toBe(false);
    expect(slotItemTarget('belt', { ...planned, item: { ...planned.item, rolledAs: 'crs' } }, lookups, undefined).transformed).toBe(false);
    expect(slotItemTarget('belt', RUNEWORD, lookups, { transformed: true }).transformed).toBe(false);
    expect(canMarkTransformed('belt', RUNEWORD)).toBe(false);
    expect(canMarkTransformed('belt', SHAKO)).toBe(false);
    expect(canMarkTransformed('boots', GOLDWRAP)).toBe(false);
  });
});

describe('slot flags with planned jewels in the sockets', () => {
  const jewel = { v: 1, base: 'jew', q: 'rare', ilvl: 50, affixes: [], name: 'Gloom Eye' } as const;

  it('judges a unique belt with a jewel filler by the belt and its flags; the fillers stay', () => {
    const withJewel = { ...GOLDWRAP, socketed: ['Ber Rune', jewel] } as ItemRef;
    expect(slotItemTarget('belt', withJewel, lookups, { transformed: true, mapled: true })).toMatchObject({
      families: ['belt', 'gloves', 'boots'],
      mapled: true,
    });
    expect(slotFlagsAfterItemChange('belt', withJewel, { transformed: true, mapled: true }, lookups)).toEqual({
      transformed: true,
      mapled: true,
    });
  });

  it("a planned belt rolled as gloves with a jewel in a socket is transformed by its own rolledAs, never the jewel's", () => {
    const planned = {
      type: 'planned',
      name: 'x',
      item: { v: 1, base: 'tbl', q: 'rare', ilvl: 50, affixes: [], rolledAs: 'tgl', sockets: 1, socketed: [jewel] },
    } as const satisfies ItemRef;
    expect(slotTargetOptions('belt', planned, undefined)).toEqual({ transformed: true, mapled: false });
    expect(slotItemTarget('belt', planned, lookups, undefined).families).toEqual(['belt', 'gloves', 'boots']);
  });
});

describe('slot flags when the item changes', () => {
  it('keeps transformed only for a unique or set glove, belt or boot in its own slot', () => {
    expect(slotFlagsAfterItemChange('belt', GOLDWRAP, { transformed: true }, lookups)).toEqual({ transformed: true });
    expect(slotFlagsAfterItemChange('belt', RUNEWORD, { transformed: true, mapled: true }, lookups)).toEqual({ mapled: true });
    expect(slotFlagsAfterItemChange('boots', GOLDWRAP, { transformed: true }, lookups)).toBeUndefined();
    expect(slotFlagsAfterItemChange('belt', null, { mapled: true }, lookups)).toBeUndefined();
  });

  it('drops mapled for an item no Maple Leaf recipe takes (a quiver); a placed item brings its own', () => {
    const arrows = { type: 'planned', name: 'Arrows', item: { v: 1, base: 'aq2', q: 'magic', ilvl: 10, affixes: [] } } as ItemRef;
    expect(slotFlagsAfterItemChange('shield', arrows, { mapled: true }, lookups)).toBeUndefined();
    // without the lookups it is kept (judged later)
    expect(slotFlagsAfterItemChange('shield', arrows, { mapled: true }, undefined)).toEqual({ mapled: true });
    expect(slotFlagsAfterItemChange('belt', GOLDWRAP, { mapled: true }, lookups, false)).toBeUndefined();
    expect(slotFlagsAfterItemChange('belt', GOLDWRAP, undefined, lookups, true)).toEqual({ mapled: true });
  });
});

describe('slot flag lines (read-only)', () => {
  it('says how the item was transformed and that the level requirement was removed', () => {
    expect(transformedPlacementText('boots', GOLDWRAP)).toBe('Transformed item (a belt worn as boots)');
    expect(transformedPlacementText('belt', MAGEFIST)).toBe('Transformed item (gloves worn as a belt)');
    expect(transformedPlacementText('belt', GOLDWRAP)).toBeUndefined();
    expect(slotFlagLines('boots', GOLDWRAP, { mapled: true }, lookups)).toEqual([
      'Transformed item (a belt worn as boots)',
      MAPLED_SLOT_TEXT,
    ]);
    expect(slotFlagLines('belt', GOLDWRAP, { transformed: true }, lookups)).toEqual([TRANSFORMED_BACK_TEXT]);
    expect(slotFlagLines('helmet', SHAKO, { transformed: true }, lookups)).toEqual([]);
    expect(slotFlagLines('helmet', null, { mapled: true }, lookups)).toEqual([]);
  });
});

describe('slotItemProblem', () => {
  it('says a planned jewel cannot be worn in a gear slot (hand-edited JSON), else the transform problem', () => {
    const jewel = { type: 'planned', name: 'Gloom Eye', item: { v: 1, base: 'jew', q: 'rare', ilvl: 80, affixes: [] } } as ItemRef;
    expect(slotItemProblem('ring1', jewel, lookups)).toBe(JEWEL_IN_SLOT);
    expect(slotItemProblem('ring1', jewel, undefined)).toBe(JEWEL_IN_SLOT);
    expect(slotItemProblem('belt', GOLDWRAP, lookups)).toBeUndefined();
    expect(slotItemProblem('helmet', SHAKO, lookups)).toBeUndefined();
  });
});
