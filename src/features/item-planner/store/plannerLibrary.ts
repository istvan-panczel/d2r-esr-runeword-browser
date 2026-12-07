/**
 * The local library of planned items (`localStorage['item-planner/library']`): a versioned envelope of entries, at
 * most {@link PLANNER_LIBRARY_MAX_ENTRIES}. Pure functions over the envelope plus thin read/write wrappers. Another
 * tab can write the library at any time, so every change is applied to the stored library as it is right then
 * ({@link changePlannerLibrary}), never to an older in-memory copy.
 */
import { readPersistentJson, writePersistentJson, type PersistentStorage } from '@/core/hooks/usePersistentState';
import { asPlannedItem, type PlannedItem } from '../model/plannedItem';

export const PLANNER_LIBRARY_STORAGE_KEY = 'item-planner/library';
/** Where an unreadable stored library is copied once before the app starts writing a fresh one. */
export const PLANNER_LIBRARY_BACKUP_STORAGE_KEY = 'item-planner/library.unreadable';
export const PLANNER_LIBRARY_VERSION = 1;
export const PLANNER_LIBRARY_MAX_ENTRIES = 200;
export const PLANNER_LABEL_MAX_LENGTH = 80;

export interface PlannerLibraryEntry {
  readonly id: string;
  /** The entry's own name in the library (the item's `name` is for rare items only) */
  readonly label: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly item: PlannedItem;
}

export interface PlannerLibrary {
  readonly version: typeof PLANNER_LIBRARY_VERSION;
  readonly entries: readonly PlannerLibraryEntry[];
}

export const EMPTY_PLANNER_LIBRARY: PlannerLibrary = { version: PLANNER_LIBRARY_VERSION, entries: [] };

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** A label trimmed and cut to the maximum length. */
export function cleanLabel(label: string): string {
  return label.trim().slice(0, PLANNER_LABEL_MAX_LENGTH);
}

function asEntry(value: unknown): PlannerLibraryEntry | undefined {
  if (!isRecord(value)) return undefined;
  const { id, label, createdAt, updatedAt } = value;
  if (typeof id !== 'string' || id === '' || typeof label !== 'string' || !isTime(createdAt) || !isTime(updatedAt)) return undefined;
  const item = asPlannedItem(value.item);
  return item === undefined ? undefined : { id, label: cleanLabel(label), createdAt, updatedAt, item };
}

/**
 * The stored library rebuilt, or undefined when it is not one: wrong version, not an object, duplicate ids or any
 * malformed entry (for example an item a newer app version wrote). Not dropping single entries keeps a save from
 * destroying them: the reader backs the whole value up instead.
 */
export function asPlannerLibrary(value: unknown): PlannerLibrary | undefined {
  if (!isRecord(value) || value.version !== PLANNER_LIBRARY_VERSION || !Array.isArray(value.entries)) return undefined;
  const ids = new Set<string>();
  const entries: PlannerLibraryEntry[] = [];
  for (const raw of value.entries as readonly unknown[]) {
    const entry = asEntry(raw);
    if (entry === undefined || ids.has(entry.id)) return undefined;
    ids.add(entry.id);
    entries.push(entry);
  }
  return { version: PLANNER_LIBRARY_VERSION, entries };
}

export function isFull(library: PlannerLibrary): boolean {
  return library.entries.length >= PLANNER_LIBRARY_MAX_ENTRIES;
}

/** Adds an entry at the top; the same library when it is full. */
export function addEntry(library: PlannerLibrary, entry: { id: string; label: string; item: PlannedItem }, now: number): PlannerLibrary {
  if (isFull(library) || library.entries.some((existing) => existing.id === entry.id)) return library;
  const added: PlannerLibraryEntry = { id: entry.id, label: cleanLabel(entry.label), createdAt: now, updatedAt: now, item: entry.item };
  return { ...library, entries: [added, ...library.entries] };
}

function patchEntry(library: PlannerLibrary, id: string, patch: (entry: PlannerLibraryEntry) => PlannerLibraryEntry): PlannerLibrary {
  if (!library.entries.some((entry) => entry.id === id)) return library;
  return { ...library, entries: library.entries.map((entry) => (entry.id === id ? patch(entry) : entry)) };
}

/** Replaces an entry's item. */
export function updateEntry(library: PlannerLibrary, id: string, item: PlannedItem, now: number): PlannerLibrary {
  return patchEntry(library, id, (entry) => ({ ...entry, item, updatedAt: now }));
}

export function renameEntry(library: PlannerLibrary, id: string, label: string, now: number): PlannerLibrary {
  return patchEntry(library, id, (entry) => ({ ...entry, label: cleanLabel(label), updatedAt: now }));
}

export function deleteEntry(library: PlannerLibrary, id: string): PlannerLibrary {
  const entries = library.entries.filter((entry) => entry.id !== id);
  return entries.length === library.entries.length ? library : { ...library, entries };
}

const isPlannerLibrary = (value: unknown): value is PlannerLibrary => asPlannerLibrary(value) !== undefined;

/**
 * The stored library; empty when nothing is stored. A stored value that is not a library (corrupt, or written by a
 * newer app version) is copied to {@link PLANNER_LIBRARY_BACKUP_STORAGE_KEY} so the next save cannot destroy it.
 */
export function readPlannerLibrary(storage: PersistentStorage | null): PlannerLibrary {
  const stored = readPersistentJson<PlannerLibrary | null>(storage, PLANNER_LIBRARY_STORAGE_KEY, null, isPlannerLibrary);
  if (stored !== null) return asPlannerLibrary(stored) ?? EMPTY_PLANNER_LIBRARY;
  if (storage === null) return EMPTY_PLANNER_LIBRARY;
  try {
    const raw = storage.getItem(PLANNER_LIBRARY_STORAGE_KEY);
    if (raw !== null) {
      console.warn(`[Item planner] The stored library is unreadable; a copy was kept under "${PLANNER_LIBRARY_BACKUP_STORAGE_KEY}"`);
      storage.setItem(PLANNER_LIBRARY_BACKUP_STORAGE_KEY, raw);
    }
  } catch {
    // Storage blocked or full: nothing more to do.
  }
  return EMPTY_PLANNER_LIBRARY;
}

/** Writes the library; false when the browser refused (quota or blocked storage). */
export function writePlannerLibrary(storage: PersistentStorage | null, library: PlannerLibrary): boolean {
  return writePersistentJson(storage, PLANNER_LIBRARY_STORAGE_KEY, library);
}

export interface LibraryChange {
  /** The library after the change (the stored one when the change did nothing) */
  readonly library: PlannerLibrary;
  /** The change did something (false: e.g. the library is full or the entry is gone) */
  readonly changed: boolean;
  /** The browser stored it (false when it refused: quota or blocked storage) */
  readonly written: boolean;
}

/**
 * Applies `change` to the library as stored right now (another tab may have changed it since this one read it) and
 * writes the result.
 */
export function changePlannerLibrary(
  storage: PersistentStorage | null,
  change: (library: PlannerLibrary) => PlannerLibrary
): LibraryChange {
  const fresh = readPlannerLibrary(storage);
  const next = change(fresh);
  if (next === fresh) return { library: fresh, changed: false, written: true };
  return { library: next, changed: true, written: writePlannerLibrary(storage, next) };
}

/**
 * Nothing worth asking about: no item, or a base with no affixes, sockets (or socketed entries), enhancements, Maple
 * Leaves flag, transform (`rolledAs`) or name yet.
 */
export function isEmptyPlannedItem(item: PlannedItem | null): boolean {
  return (
    item === null ||
    (item.affixes.length === 0 &&
      item.sockets === undefined &&
      item.socketed === undefined &&
      item.crafts === undefined &&
      item.mapled === undefined &&
      item.rolledAs === undefined &&
      item.name === undefined)
  );
}

/**
 * Whether replacing the working item would lose work: it is not empty and either was never saved (`saved` undefined:
 * no library entry, or the entry is gone) or differs from the saved copy.
 */
export function hasUnsavedWork(item: PlannedItem | null, saved: PlannedItem | undefined): boolean {
  if (item === null || isEmptyPlannedItem(item)) return false;
  return saved === undefined || JSON.stringify(asPlannedItem(saved)) !== JSON.stringify(asPlannedItem(item));
}
