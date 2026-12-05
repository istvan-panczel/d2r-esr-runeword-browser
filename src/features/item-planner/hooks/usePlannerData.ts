import type { ComboOption } from '@/features/game-data/components/ComboPicker';
import type { ItemTypeInfo, TxtRuneword } from '@/features/game-data/engine/schema';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { useCraftData, type CraftDataState } from '@/features/builds/hooks/useCraftData';
import type { PlannerTextData } from '../engine/plannerItemText';
import { fillerOptions } from '../engine/plannerOptions';

/**
 * Everything the crafter, the preview and the library need: the planner rules (`bases`, `affixes`, `types`, `runewords`: it is a
 * `PlannerRules`), the text data of the numbers (a `PlannerTextData`: with the storage limits of stash.json and, once
 * loaded, the enhancement lookups), the types by code (gear slots), the socket filler options and the enhancement data
 * (loaded separately: the preview still works while it loads, the enhancements count once it is there).
 */
export interface PlannerData extends PlannerTextData {
  readonly types: readonly ItemTypeInfo[];
  /** Always loaded here (optional in PlannerTextData for the builds' planned items) */
  readonly runewords: readonly TxtRuneword[];
  readonly typeByCode: ReadonlyMap<string, ItemTypeInfo>;
  readonly fillers: readonly ComboOption[];
  readonly craftData: CraftDataState;
}

export type PlannerDataState =
  | { readonly status: 'loading'; readonly data: null; readonly error: null; readonly retry: () => void }
  | { readonly status: 'error'; readonly data: null; readonly error: unknown; readonly retry: () => void }
  | { readonly status: 'ready'; readonly data: PlannerData; readonly error: null; readonly retry: () => void };

const PLANNER_FILES = ['affixes', 'bases', 'types', 'itemtext', 'materials', 'runewords', 'stash'] as const;

/** Loads the planner's game data bundles and assembles {@link PlannerData}. */
export function usePlannerData(): PlannerDataState {
  const game = useGameData(PLANNER_FILES);
  const craftData = useCraftData(true);
  if (game.status !== 'ready') return game;
  const { affixes, bases, types, itemtext, materials, runewords, stash } = game.data;
  const data: PlannerData = {
    bases: bases.bases,
    affixes: affixes.affixes,
    types: types.types,
    itemText: itemtext,
    materials: materials.items,
    runewords: runewords.runewords,
    typeByCode: new Map(types.types.map((type) => [type.code, type])),
    fillers: fillerOptions(itemtext, materials.items),
    craftData,
    craftLookups: craftData.lookups,
    statSave: stash.stats,
  };
  return { status: 'ready', data, error: null, retry: game.retry };
}
