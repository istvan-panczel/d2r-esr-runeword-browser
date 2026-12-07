import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameDataFile, TxtRuneword } from '@/features/game-data/engine/schema';
import {
  diffPlannedRef,
  loadPlannerTextData,
  plannedFillerIssues,
  plannedItemIssues,
  plannedItemName,
  plannerTextDataOf,
  refreshPlannedRef,
} from './plannedItems';
import type { PlannedJewel } from '@/features/item-planner/model/plannedItem';
import {
  JEWEL_BASE,
  MAGIC_BLADE,
  MAGIC_BLADE_NAME,
  magicRef,
  OUTDATED_AFFIX,
  RARE_BLADE,
  RARE_JEWEL,
  rareRef,
  TEXT_DATA,
} from './plannedItems.mock';

const { loadGameDataFile } = vi.hoisted(() => ({ loadGameDataFile: vi.fn<(file: GameDataFile) => Promise<unknown>>() }));
vi.mock('@/features/game-data/engine/browser/loadGameData', () => ({ loadGameDataFile }));

// A magic runeword's stats come from runewords.json; the text mock has none, so the loader's list is an empty one here
const RUNEWORDS: never[] = [];
/** stash.json `stats`: Save Bits, Save Add (one stat is enough to see it passed on) */
const STAT_SAVE = [[9, 11, 0]];
const LOADED = {
  ...TEXT_DATA,
  runewords: RUNEWORDS,
  typeByCode: new Map(TEXT_DATA.types.map((type) => [type.code, type])),
  statSave: STAT_SAVE,
};

const BUNDLES: Partial<Record<GameDataFile, unknown>> = {
  affixes: { affixes: TEXT_DATA.affixes },
  bases: { bases: TEXT_DATA.bases },
  types: { types: TEXT_DATA.types },
  itemtext: TEXT_DATA.itemText,
  materials: { items: TEXT_DATA.materials },
  runewords: { runewords: RUNEWORDS },
  stash: { stats: STAT_SAVE },
};

beforeEach(() => {
  loadGameDataFile.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('plannerTextDataOf / loadPlannerTextData', () => {
  it('assembles the planner text data from the seven bundles, storage limits and types by code included', async () => {
    // the enhancement bundles failing leaves only the planned jewels' enhancements unchecked
    loadGameDataFile.mockImplementation((file) =>
      file === 'crafting' || file === 'enhance' ? Promise.reject(new Error('offline')) : Promise.resolve(BUNDLES[file])
    );
    expect(await loadPlannerTextData()).toEqual(LOADED);
    // crafting and enhance: the planned jewels' enhancements (not in this test's bundles: left out of the data)
    expect(loadGameDataFile.mock.calls.map(([file]) => file).sort()).toEqual([
      'affixes',
      'bases',
      'crafting',
      'enhance',
      'itemtext',
      'materials',
      'runewords',
      'stash',
      'types',
    ]);
    expect(plannerTextDataOf(BUNDLES as Parameters<typeof plannerTextDataOf>[0])).toEqual(LOADED);
  });

  it('is null when a file fails to load', async () => {
    loadGameDataFile.mockImplementation((file) =>
      file === 'itemtext' ? Promise.reject(new Error('offline')) : Promise.resolve(BUNDLES[file])
    );
    expect(await loadPlannerTextData()).toBeNull();
  });
});

describe('plannedItemName', () => {
  it('names a magic item prefix + base + suffix and a rare one by its own name', () => {
    expect(plannedItemName(MAGIC_BLADE, TEXT_DATA)).toBe(MAGIC_BLADE_NAME);
    expect(plannedItemName(RARE_BLADE, TEXT_DATA)).toBe('Doom Edge');
  });
});

describe('plannedItemIssues', () => {
  it('reports nothing for an item that resolves', () => {
    expect(plannedItemIssues(MAGIC_BLADE, TEXT_DATA)).toEqual({ unknownBase: false, outdatedAffixes: [] });
  });

  it('reports an unknown base and the outdated affixes by their stored names', () => {
    expect(plannedItemIssues({ ...MAGIC_BLADE, base: 'zzz' }, TEXT_DATA).unknownBase).toBe(true);
    expect(plannedItemIssues({ ...MAGIC_BLADE, affixes: [OUTDATED_AFFIX] }, TEXT_DATA).outdatedAffixes).toEqual(['of Might']);
  });

  it("counts a planned jewel's outdated affixes in the sockets, and a jewel base no longer in the data", () => {
    const data = { ...TEXT_DATA, bases: [...TEXT_DATA.bases, JEWEL_BASE] };
    const withJewel = (jewel: PlannedJewel) => ({ ...MAGIC_BLADE, sockets: 2, socketed: ['r01', jewel] });
    expect(plannedItemIssues(withJewel(RARE_JEWEL), data)).toEqual({ unknownBase: false, outdatedAffixes: [] });
    expect(plannedItemIssues(withJewel({ ...RARE_JEWEL, affixes: [OUTDATED_AFFIX] }), data).outdatedAffixes).toEqual(['of Might']);
    expect(plannedItemIssues(withJewel(RARE_JEWEL), TEXT_DATA)).toEqual({ unknownBase: false, outdatedAffixes: ['jew'] });
    expect(diffPlannedRef({ ...rareRef, item: withJewel({ ...RARE_JEWEL, affixes: [OUTDATED_AFFIX] }) }, data).status).toBe('changed');
  });
});

describe('refreshPlannedRef', () => {
  it('re-renders a stale name from the data', () => {
    expect(refreshPlannedRef({ ...magicRef, name: 'Old name' }, TEXT_DATA)).toEqual(magicRef);
  });

  it('returns the same ref when the name is current', () => {
    expect(refreshPlannedRef(rareRef, TEXT_DATA)).toBe(rareRef);
  });

  it('keeps the stored ref without data, with an unknown base or with an outdated affix', () => {
    const stale = { ...magicRef, name: 'Old name' };
    expect(refreshPlannedRef(stale, null)).toBe(stale);
    const unknown = { ...stale, item: { ...MAGIC_BLADE, base: 'zzz' } };
    expect(refreshPlannedRef(unknown, TEXT_DATA)).toBe(unknown);
    const outdated = { ...stale, item: { ...MAGIC_BLADE, affixes: [OUTDATED_AFFIX] } };
    expect(refreshPlannedRef(outdated, TEXT_DATA)).toBe(outdated);
  });
});

describe('diffPlannedRef', () => {
  it('is unchanged when everything resolves, with the name refreshed in current', () => {
    const stale = { ...magicRef, name: 'Old name' };
    expect(diffPlannedRef(stale, TEXT_DATA)).toEqual({ stored: stale, current: magicRef, status: 'unchanged' });
  });

  it('is unchanged without data (nothing to compare with)', () => {
    expect(diffPlannedRef(magicRef, null)).toEqual({ stored: magicRef, current: magicRef, status: 'unchanged' });
  });

  it('is missing when the base is no longer in bases.json', () => {
    const ref = { ...magicRef, item: { ...MAGIC_BLADE, base: 'zzz' } };
    expect(diffPlannedRef(ref, TEXT_DATA)).toEqual({ stored: ref, current: null, status: 'missing' });
  });

  it('is changed when an affix no longer resolves', () => {
    const ref = { ...magicRef, item: { ...MAGIC_BLADE, affixes: [...MAGIC_BLADE.affixes, OUTDATED_AFFIX] } };
    expect(diffPlannedRef(ref, TEXT_DATA)).toEqual({ stored: ref, current: ref, status: 'changed' });
  });

  describe('with its own runeword (item.rw)', () => {
    /** Edge: two El runes in a sword */
    const edge = (sockets: number): TxtRuneword => ({
      key: 'Runeword10',
      name: 'Edge',
      rows: [
        {
          ingredients: ['El Rune', 'El Rune'],
          codes: ['r01', 'r01'],
          jewels: 0,
          sockets,
          itypes: ['swor'],
          etypes: [],
          reqLvl: 11,
          text: [],
        },
      ],
    });
    const ref = {
      ...magicRef,
      item: { ...MAGIC_BLADE, sockets: 2, socketed: ['r01', 'r01'], rw: { key: 'Runeword10', name: 'Edge', rolls: [] } },
    };

    it('is unchanged while it resolves and fits', () => {
      expect(diffPlannedRef(ref, { ...TEXT_DATA, runewords: [edge(2)] }).status).toBe('unchanged');
    });

    it('is changed when it no longer resolves or no longer fits, like an outdated affix', () => {
      expect(diffPlannedRef(ref, { ...TEXT_DATA, runewords: [] })).toEqual({ stored: ref, current: ref, status: 'changed' });
      expect(diffPlannedRef(ref, { ...TEXT_DATA, runewords: [edge(3)] }).status).toBe('changed');
    });
  });
});

describe('plannedFillerIssues', () => {
  it("names a socket filler jewel's outdated affixes and a jewel base no longer in the data; names are not checked", () => {
    const data = { ...TEXT_DATA, bases: [...TEXT_DATA.bases, JEWEL_BASE] };
    expect(plannedFillerIssues(['Ko Rune', RARE_JEWEL], data)).toEqual([]);
    expect(plannedFillerIssues(undefined, data)).toEqual([]);
    expect(plannedFillerIssues(['Ko Rune', { ...RARE_JEWEL, affixes: [OUTDATED_AFFIX] }, { ...RARE_JEWEL, base: 'zzz' }], data)).toEqual([
      OUTDATED_AFFIX.name,
      'zzz',
    ]);
  });
});
