import type { BasesBundle, CraftingBundle, EnhanceBundle, StashNamesBundle, TypesBundle } from '@/features/game-data/engine/schema';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { craftLookups, type CraftLookups } from '../utils/crafts';

/** Crafting annotation data for a screen: `idle` when not needed, `error` when the bundles failed to load. */
export type CraftDataState =
  | { readonly status: 'idle' | 'loading' | 'error'; readonly lookups: undefined }
  | { readonly status: 'ready'; readonly lookups: CraftLookups };

type CraftFile = 'crafting' | 'enhance' | 'bases' | 'stashnames' | 'types';

// bases: an item's base type picks its anointment pool (ESR 3.3: one pool per item type); stashnames + types: the types
// of the unique-only bases bases.json leaves out (Phase Blade, Shako …: CraftLookups.typesByBaseName)
const CRAFT_FILES: readonly CraftFile[] = ['crafting', 'enhance', 'bases', 'stashnames', 'types'];
const NO_FILES: readonly CraftFile[] = [];

/**
 * The crafting + enhance bundles as O(1) lookups, loaded once per screen and passed down to the
 * slot cells (not one hook per slot). `enabled: false` skips the fetch (a build without crafts).
 */
export function useCraftData(enabled: boolean): CraftDataState {
  const game = useGameData<CraftFile>(enabled ? CRAFT_FILES : NO_FILES);
  if (!enabled) return { status: 'idle', lookups: undefined };
  if (game.status !== 'ready') return { status: game.status, lookups: undefined };
  // The state can briefly hold the result of the previous (empty) file list after `enabled` flips on.
  const crafting = game.data.crafting as CraftingBundle | undefined;
  const enhance = game.data.enhance as EnhanceBundle | undefined;
  const bases = game.data.bases as BasesBundle | undefined;
  const names = game.data.stashnames as StashNamesBundle | undefined;
  const types = game.data.types as TypesBundle | undefined;
  if (crafting === undefined || enhance === undefined || bases === undefined || names === undefined || types === undefined)
    return { status: 'loading', lookups: undefined };
  return { status: 'ready', lookups: craftLookups(crafting, enhance, bases.bases, { names: names.bases, types: types.types }) };
}
