/**
 * rolledAsFromSave and plannedFromSave's transformed items on the committed game data. The affixes are real rows of
 * affixes.json chosen for the item types they roll on (gloves, belts, boots); the saved items are synthetic.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plannerTextDataOf } from '@/features/builds/utils/plannedItems';
import type {
  Affix,
  AffixesBundle,
  BaseItem,
  BasesBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  TxtRunewordsBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import { toPlannedAffix } from '@/features/item-planner/engine/plannerLegality';
import type { PlannedItem, PlannedQuality } from '@/features/item-planner/model/plannedItem';
import { makeItem } from '@/features/stash/testing/stashMocks.mock';
import { plannedFromSave } from './plannedFromSave';
import { rolledAsFromSave } from './rolledAsFromSave';

const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;

describe('rolledAsFromSave on the committed game data', () => {
  const data = plannerTextDataOf({
    affixes: json<AffixesBundle>('affixes.json'),
    bases: json<BasesBundle>('bases.json'),
    types: json<TypesBundle>('types.json'),
    itemtext: json<ItemTextBundle>('itemtext.json'),
    materials: json<MaterialsBundle>('materials.json'),
    runewords: json<TxtRunewordsBundle>('runewords.json'),
    stash: json<StashBundle>('stash.json'),
  });
  const affix = (key: string): Affix => {
    const found = data.affixes.find((entry) => `${entry.kind}${String(entry.id)}` === key);
    if (found === undefined) throw new Error(`no affix ${key}`);
    return found;
  };
  const baseOf = (code: string): BaseItem => {
    const found = data.bases.find((entry) => entry.code === code);
    if (found === undefined) throw new Error(`no base ${code}`);
    return found;
  };
  const itemOf = (base: string, ilvl: number, keys: string[], q: PlannedQuality = 'rare'): PlannedItem => ({
    v: 1,
    base,
    q,
    ilvl,
    affixes: keys.map((key) => toPlannedAffix(affix(key), data.affixes)),
  });
  const infer = (base: string, ilvl: number, keys: string[], q?: PlannedQuality) =>
    rolledAsFromSave(itemOf(base, ilvl, keys, q), baseOf(base), data);

  // Belt only: "of Shielding" (s588: helm, tors, shld, belt …); gloves only: "of Alacrity" (s69, IAS); boots only:
  // "of Speed" (s372, Faster Run/Walk); gloves and belts, not boots: "Fletcher's" (p597, Dexterity)
  it('the chosen affixes roll on the item types the cases need', () => {
    expect(affix('s588')).toMatchObject({ name: 'of Shielding', itypes: expect.arrayContaining(['belt']) as unknown });
    expect(affix('s588').itypes).not.toContain('armo');
    expect(affix('s69').name).toBe('of Alacrity');
    expect(affix('s372').name).toBe('of Speed');
    expect(affix('p597').name).toBe("Fletcher's");
    expect(affix('a40')).toMatchObject({ name: 'Mighty', group: 307 });
    expect([baseOf('irg').autoGroup, baseOf('msb').autoGroup, baseOf('dbt').autoGroup]).toEqual([320, 307, 320]);
  });

  it('reads rare boots with a belt-only suffix as rolled on the belt counterpart, with the note', () => {
    expect(infer('ytb', 85, ['s588'])).toEqual({
      rolledAs: 'atb',
      note: "Read as a transformed item: its affixes are a belt's (Military Belt). The save does not record this; it is inferred from the affixes.",
    });
  });

  it('reads a rare belt with an IAS suffix as gloves', () => {
    expect(infer('atb', 99, ['s69'])).toEqual({
      rolledAs: 'ytg',
      note: "Read as a transformed item: its affixes are gloves' (Gladiator Gauntlets). The save does not record this; it is inferred from the affixes.",
    });
  });

  it('reads Iron Guards with the Muscle Wrap Strength automod (pool 307, the gloves and boots have 320) as the wrap', () => {
    expect(infer('irg', 40, ['a40']).rolledAs).toBe('msb');
  });

  it('names the counterparts when several fit, and sets none', () => {
    expect(infer('lbt', 25, ['p597'])).toEqual({
      note: 'Its affixes would fit a transformed item rolled as gloves (Leather Gloves) or a belt (Sash); the save does not record which, so it is judged on its own base',
    });
  });

  it('infers nothing when no counterpart fits every affix, or the own base does', () => {
    expect(infer('ytb', 99, ['s590', 's69'])).toEqual({});
    expect(infer('ytb', 99, ['s372'])).toEqual({});
  });

  it('never infers a magic item or a base that is no glove, belt or boot', () => {
    expect(infer('ytb', 85, ['s588'], 'magic')).toEqual({});
    expect(infer('cap', 99, ['s69'])).toEqual({});
  });

  describe('plannedFromSave', () => {
    // Gladiator Boots with "of Shielding" (s588): All Resists +20, max resists +2
    const shieldingBoots = (fields: Parameters<typeof makeItem>[1] = {}) =>
      makeItem('ytb', {
        quality: 'rare',
        level: 85,
        prefixIds: [0],
        suffixIds: [589],
        stats: [39, 41, 43, 45]
          .map((id) => ({ id, param: 0, value: 20 }))
          .concat([38, 40, 42, 44, 46].map((id) => ({ id, param: 0, value: 2 }))),
        ...fields,
      });

    it('imports rare boots with belt-only affixes as transformed, judged on the belt', () => {
      const result = plannedFromSave(shieldingBoots(), data);
      expect(result?.item).toMatchObject({ base: 'ytb', q: 'rare', rolledAs: 'atb' });
      expect(result?.notes).toContain(
        "Read as a transformed item: its affixes are a belt's (Military Belt). The save does not record this; it is inferred from the affixes."
      );
      expect(result?.notes.filter((note) => note.includes('Cannot roll'))).toEqual([]);
    });

    it('keeps the corrupted note on a transformed item', () => {
      const corrupted = data.itemText.stats.findIndex((stat) => stat?.stat === 'item_corrupted');
      expect(corrupted).toBeGreaterThan(0);
      const base = shieldingBoots();
      const result = plannedFromSave({ ...base, stats: [...base.stats, { id: corrupted, param: 0, value: 1 }] }, data);
      expect(result?.item.rolledAs).toBe('atb');
      expect(result?.estimated).toBe(true);
      expect(result?.notes.some((note) => note.startsWith('This item is corrupted: a rolled value may already include'))).toBe(true);
    });

    it('imports rare boots with a socketed jewel and belt-only affixes with both: the jewel in place, rolled as the belt', () => {
      // a magic jewel "Titan's" (prefix row 581, save id 582: Strength 31-40)
      const jewel = makeItem('jew', {
        quality: 'magic',
        level: 99,
        prefixIds: [582],
        suffixIds: [0],
        stats: [{ id: 0, param: 0, value: 35 }],
      });
      const result = plannedFromSave(shieldingBoots({ sockets: 2, socketed: [jewel] }), data);
      expect(result?.item).toMatchObject({
        base: 'ytb',
        rolledAs: 'atb',
        sockets: 2,
        socketed: [{ v: 1, base: 'jew', q: 'magic', ilvl: 99, affixes: [expect.objectContaining({ k: 'p', id: 581, rolls: [35] })] }],
      });
      // the transform note and no problem: the jewel is judged on its own base, the boots on the belt
      expect(result?.notes).toEqual([
        "Read as a transformed item: its affixes are a belt's (Military Belt). The save does not record this; it is inferred from the affixes.",
      ]);
    });

    it('keeps the type problem when no counterpart fits', () => {
      const result = plannedFromSave(shieldingBoots({ suffixIds: [591, 70], stats: [] }), data);
      expect(result?.item.rolledAs).toBeUndefined();
      expect(result?.notes).toContain('Suffix "of Alacrity": Cannot roll on this item type');
    });
  });
});
