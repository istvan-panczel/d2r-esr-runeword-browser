import { useSyncExternalStore } from 'react';
import { loadGameDataFile } from '@/features/game-data/engine/browser/loadGameData';
import type { SkillNotesBundle } from '@/features/game-data/engine/schema';

/*
 * One shared store for skillnotes.json ("tooltip vs game files"): loaded the first time a skill card is shown and kept
 * for the page's lifetime. Nothing is shown while it loads or after a failed load (the next card retries).
 */
let bundle: SkillNotesBundle | null = null;
let loading = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (bundle === null && !loading) {
    loading = true;
    loadGameDataFile('skillnotes').then(
      (loaded) => {
        loading = false;
        bundle = loaded;
        for (const notify of listeners) notify();
      },
      (error: unknown) => {
        loading = false;
        console.warn('Skill text notes unavailable:', error);
      }
    );
  }
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): SkillNotesBundle | null => bundle;

/** skillnotes.json; null while it loads (or after a failed load) */
export function useSkillNotes(): SkillNotesBundle | null {
  return useSyncExternalStore(subscribe, getSnapshot);
}
