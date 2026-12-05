import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameDataFile } from '@/features/game-data/engine/schema';
import {
  diffPlannedRef,
  loadPlannerTextData,
  plannedItemIssues,
  plannedItemName,
  plannerTextDataOf,
  refreshPlannedRef,
} from './plannedItems';
import { MAGIC_BLADE, MAGIC_BLADE_NAME, magicRef, OUTDATED_AFFIX, RARE_BLADE, rareRef, TEXT_DATA } from './plannedItems.mock';

const { loadGameDataFile } = vi.hoisted(() => ({ loadGameDataFile: vi.fn<(file: GameDataFile) => Promise<unknown>>() }));
vi.mock('@/features/game-data/engine/browser/loadGameData', () => ({ loadGameDataFile }));

// A magic runeword's stats come from runewords.json; the text mock has none, so the loader's list is an empty one here
const RUNEWORDS: never[] = [];
const LOADED = { ...TEXT_DATA, runewords: RUNEWORDS };

const BUNDLES: Partial<Record<GameDataFile, unknown>> = {
  affixes: { affixes: TEXT_DATA.affixes },
  bases: { bases: TEXT_DATA.bases },
  types: { types: TEXT_DATA.types },
  itemtext: TEXT_DATA.itemText,
  materials: { items: TEXT_DATA.materials },
  runewords: { runewords: RUNEWORDS },
};

beforeEach(() => {
  loadGameDataFile.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('plannerTextDataOf / loadPlannerTextData', () => {
  it('assembles the planner text data from the six bundles', async () => {
    loadGameDataFile.mockImplementation((file) => Promise.resolve(BUNDLES[file]));
    expect(await loadPlannerTextData()).toEqual(LOADED);
    expect(loadGameDataFile.mock.calls.map(([file]) => file).sort()).toEqual([
      'affixes',
      'bases',
      'itemtext',
      'materials',
      'runewords',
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
});
