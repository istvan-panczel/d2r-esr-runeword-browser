/**
 * plannedFromSave on the committed game data: a socketed quiver. The fixture saves hold no socketed quiver, so the
 * saved item is synthetic: a magic "Magic Arrows (soc)" (aq0) with Toxic (prefix row 609) and an El Rune.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plannerTextDataOf } from '@/features/builds/utils/plannedItems';
import type {
  AffixesBundle,
  BasesBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  TxtRunewordsBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import { makeItem } from '@/features/stash/testing/stashMocks.mock';
import { plannedFromSave } from './plannedFromSave';

const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;

describe('plannedFromSave on the committed game data', () => {
  const data = plannerTextDataOf({
    affixes: json<AffixesBundle>('affixes.json'),
    bases: json<BasesBundle>('bases.json'),
    types: json<TypesBundle>('types.json'),
    itemtext: json<ItemTextBundle>('itemtext.json'),
    materials: json<MaterialsBundle>('materials.json'),
    runewords: json<TxtRunewordsBundle>('runewords.json'),
    stash: json<StashBundle>('stash.json'),
  });
  const toxic = data.affixes.find((affix) => affix.kind === 'p' && affix.id === 609);

  it('plans a socketed quiver (aq0 / cq0, not in bases.json) on Arrows / Bolts with its one socket and filler', () => {
    expect(toxic?.name).toBe('Toxic');
    expect(data.bases.some((base) => base.code === 'aq0')).toBe(false);
    for (const [saved, planned] of [
      ['aq0', 'aq2'],
      ['cq0', 'cq2'],
    ] as const) {
      const item = makeItem(saved, {
        quality: 'magic',
        level: 30,
        prefixIds: [610],
        suffixIds: [0],
        stats: [
          { id: 57, param: 0, value: 613 },
          { id: 58, param: 0, value: 1920 },
          { id: 59, param: 0, value: 50 },
        ],
        sockets: 1,
        socketed: [makeItem('r01', { compact: true })],
      });
      const result = plannedFromSave(item, data);
      expect(result?.item, saved).toMatchObject({ base: planned, q: 'magic', sockets: 1, socketed: ['r01'] });
      expect(result?.item.affixes).toEqual([expect.objectContaining({ k: 'p', id: 609, name: 'Toxic' })]);
      expect(result?.notes, saved).toEqual([]);
    }
  });
});
