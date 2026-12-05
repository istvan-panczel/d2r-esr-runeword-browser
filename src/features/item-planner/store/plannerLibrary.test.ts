import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PersistentStorage } from '@/core/hooks/usePersistentState';
import type { PlannedItem } from '../model/plannedItem';
import {
  addEntry,
  asPlannerLibrary,
  deleteEntry,
  EMPTY_PLANNER_LIBRARY,
  PLANNER_LIBRARY_BACKUP_STORAGE_KEY,
  PLANNER_LIBRARY_MAX_ENTRIES,
  PLANNER_LIBRARY_STORAGE_KEY,
  readPlannerLibrary,
  renameEntry,
  updateEntry,
  writePlannerLibrary,
  type PlannerLibrary,
} from './plannerLibrary';

const ITEM: PlannedItem = { v: 1, base: 'swd', q: 'rare', ilvl: 99, affixes: [] };

function memoryStorage(initial: Record<string, string> = {}): PersistentStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const withOne = () => addEntry(EMPTY_PLANNER_LIBRARY, { id: 'a', label: ' Sword ', item: ITEM }, 1000);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('plannerLibrary', () => {
  it('adds entries at the top with trimmed labels and timestamps', () => {
    const library = addEntry(withOne(), { id: 'b', label: 'Ring', item: { ...ITEM, base: 'rin' } }, 2000);
    expect(library.entries.map((entry) => entry.id)).toEqual(['b', 'a']);
    expect(library.entries[1]).toEqual({ id: 'a', label: 'Sword', createdAt: 1000, updatedAt: 1000, item: ITEM });
    expect(addEntry(library, { id: 'a', label: 'dup', item: ITEM }, 3000)).toBe(library);
  });

  it('updates, renames and deletes', () => {
    const library = withOne();
    const updated = updateEntry(library, 'a', { ...ITEM, ilvl: 50 }, 2000);
    expect(updated.entries[0]).toMatchObject({ createdAt: 1000, updatedAt: 2000, item: { ilvl: 50 } });
    expect(renameEntry(library, 'a', 'Blade', 3000).entries[0]).toMatchObject({ label: 'Blade', updatedAt: 3000 });
    expect(renameEntry(library, 'a', 'x'.repeat(200), 3000).entries[0]?.label).toHaveLength(80);
    expect(deleteEntry(library, 'a').entries).toEqual([]);
    expect(updateEntry(library, 'zz', ITEM, 1)).toBe(library);
    expect(renameEntry(library, 'zz', 'x', 1)).toBe(library);
    expect(deleteEntry(library, 'zz')).toBe(library);
  });

  it('stops adding at the cap', () => {
    let library: PlannerLibrary = EMPTY_PLANNER_LIBRARY;
    for (let i = 0; i < PLANNER_LIBRARY_MAX_ENTRIES + 5; i++) library = addEntry(library, { id: String(i), label: '', item: ITEM }, i);
    expect(library.entries).toHaveLength(PLANNER_LIBRARY_MAX_ENTRIES);
  });

  it('validates a stored library', () => {
    const stored = JSON.parse(JSON.stringify(withOne())) as unknown;
    expect(asPlannerLibrary(stored)).toEqual(withOne());
    expect(asPlannerLibrary({ version: 2, entries: [] })).toBeUndefined();
    expect(asPlannerLibrary({ version: 1, entries: {} })).toBeUndefined();
    const entry = withOne().entries[0];
    expect(asPlannerLibrary({ version: 1, entries: [entry, entry] })).toBeUndefined();
    expect(asPlannerLibrary({ version: 1, entries: [{ ...entry, item: { ...ITEM, v: 2 } }] })).toBeUndefined();
    expect(asPlannerLibrary({ version: 1, entries: [{ ...entry, createdAt: 'x' }] })).toBeUndefined();
  });

  it('writes and reads back', () => {
    const storage = memoryStorage();
    expect(writePlannerLibrary(storage, withOne())).toBe(true);
    expect(readPlannerLibrary(storage)).toEqual(withOne());
    expect(readPlannerLibrary(memoryStorage())).toEqual(EMPTY_PLANNER_LIBRARY);
    expect(readPlannerLibrary(null)).toEqual(EMPTY_PLANNER_LIBRARY);
    expect(writePlannerLibrary(null, withOne())).toBe(false);
  });

  it.each([
    ['not JSON', '{oops'],
    ['a newer version', JSON.stringify({ version: 2, entries: [] })],
    ['a malformed entry', JSON.stringify({ version: 1, entries: [{ id: 'a' }] })],
  ])('backs up an unreadable library (%s) and starts empty', (_, raw) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage = memoryStorage({ [PLANNER_LIBRARY_STORAGE_KEY]: raw });
    expect(readPlannerLibrary(storage)).toEqual(EMPTY_PLANNER_LIBRARY);
    expect(storage.data[PLANNER_LIBRARY_BACKUP_STORAGE_KEY]).toBe(raw);
  });

  it('survives storage that throws', () => {
    const storage: PersistentStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(readPlannerLibrary(storage)).toEqual(EMPTY_PLANNER_LIBRARY);
    expect(writePlannerLibrary(storage, withOne())).toBe(false);
  });
});
