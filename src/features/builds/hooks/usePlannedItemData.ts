import { createContext, use } from 'react';
import type { GameDataBundles } from '@/features/game-data/engine/browser/loadGameData';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { PLANNED_ITEM_FILES, plannerTextDataOf, type PlannedItemFile } from '../utils/plannedItems';

/**
 * The planner bundles of a builds screen, for drawing planned items (`planned` refs, a runeword's `magicBase`): `idle`
 * when the build has none (nothing is fetched), `error` when a file failed to load.
 */
export type PlannedItemDataState =
  | { readonly status: 'idle' | 'loading' | 'error'; readonly data: undefined }
  | { readonly status: 'ready'; readonly data: PlannerTextData };

const NO_FILES: readonly PlannedItemFile[] = [];
const IDLE: PlannedItemDataState = { status: 'idle', data: undefined };

/**
 * Loads affixes / bases / types / itemtext / materials once per screen (about 1.5 MB before gzip), only when `enabled`
 * (the shown build or the edited draft has a planned item: buildVariants `variantHasPlannedItems`). Like useCraftData.
 */
export function usePlannedItemData(enabled: boolean): PlannedItemDataState {
  const game = useGameData<PlannedItemFile>(enabled ? PLANNED_ITEM_FILES : NO_FILES);
  if (!enabled) return IDLE;
  if (game.status !== 'ready') return { status: game.status, data: undefined };
  // The state can briefly hold the result of the previous (empty) file list after `enabled` flips on.
  const bundles = game.data as Partial<Pick<GameDataBundles, PlannedItemFile>>;
  const { affixes, bases, types, itemtext, materials, runewords } = bundles;
  if (
    affixes === undefined ||
    bases === undefined ||
    types === undefined ||
    itemtext === undefined ||
    materials === undefined ||
    runewords === undefined
  ) {
    return { status: 'loading', data: undefined };
  }
  return { status: 'ready', data: plannerTextDataOf({ affixes, bases, types, itemtext, materials, runewords }) };
}

/** What the planned item cards of one variant need: the screen's planner data and the variant's perk. */
export interface PlannedItemContextValue {
  readonly data: PlannedItemDataState;
  /** The variant's specialization has Power Overwhelming (powerOverwhelming.ts): a magic runeword base is allowed */
  readonly powerOverwhelming: boolean;
}

/**
 * Provided by VariantDetail / VariantEditor around their gear, so the slot cards need no extra props. Without a
 * provider the cards show the stored name only.
 */
export const PlannedItemContext = createContext<PlannedItemContextValue>({ data: IDLE, powerOverwhelming: false });

export function usePlannedItemContext(): PlannedItemContextValue {
  return use(PlannedItemContext);
}
