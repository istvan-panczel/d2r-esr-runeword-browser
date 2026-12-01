import type { SpecializationsBundle } from '@/features/game-data/engine/schema';
import { useGameData } from '@/features/game-data/hooks/useGameData';

/** specializations.json for a builds screen: `idle` when not needed, `error` when the file failed to load. */
export type SpecializationsState =
  | { readonly status: 'idle' | 'loading' | 'error'; readonly bundle: undefined }
  | { readonly status: 'ready'; readonly bundle: SpecializationsBundle };

const FILES = ['specializations'] as const;
const NO_FILES: readonly (typeof FILES)[number][] = [];

/** Loads specializations.json once per screen; `enabled: false` skips the fetch (no variant has a specialization). */
export function useSpecializations(enabled: boolean): SpecializationsState {
  const game = useGameData(enabled ? FILES : NO_FILES);
  if (!enabled) return { status: 'idle', bundle: undefined };
  if (game.status !== 'ready') return { status: game.status, bundle: undefined };
  // The state can briefly hold the result of the previous (empty) file list after `enabled` flips on.
  const bundle = game.data.specializations as SpecializationsBundle | undefined;
  return bundle === undefined ? { status: 'loading', bundle: undefined } : { status: 'ready', bundle };
}
