import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { changePlannerLibrary, PLANNER_LIBRARY_STORAGE_KEY, readPlannerLibrary, type PlannerLibrary } from '../store/plannerLibrary';

const storage = () => (typeof window === 'undefined' ? null : window.localStorage);

export interface PlannerLibraryState {
  readonly library: PlannerLibrary;
  /**
   * Applies `change` to the library as stored right now (another tab may have written it) and shows the result; false
   * when the change did nothing (e.g. the library is full). A refused write is reported with a toast.
   */
  readonly change: (change: (library: PlannerLibrary) => PlannerLibrary) => boolean;
}

/**
 * "My items" in this browser. Every change re-reads the stored library first, and a write from another tab (the
 * `storage` event) refreshes the list, so two open tabs never overwrite each other's saved items.
 */
export function usePlannerLibrary(): PlannerLibraryState {
  const [library, setLibrary] = useState<PlannerLibrary>(() => readPlannerLibrary(storage()));

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PLANNER_LIBRARY_STORAGE_KEY || event.key === null) setLibrary(readPlannerLibrary(storage()));
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const change = (apply: (library: PlannerLibrary) => PlannerLibrary) => {
    const result = changePlannerLibrary(storage(), apply);
    setLibrary(result.library);
    if (!result.written) toast.error('Could not save to this browser: its storage is full or blocked');
    return result.changed;
  };

  return { library, change };
}
