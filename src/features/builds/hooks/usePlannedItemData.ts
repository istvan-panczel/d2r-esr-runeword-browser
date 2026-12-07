import { createContext, use } from 'react';
import type { GameDataBundles } from '@/features/game-data/engine/browser/loadGameData';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import type { CraftLookups } from '../utils/crafts';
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
 * Loads affixes / bases / types / itemtext / materials / runewords / stash once per screen (about 2.2 MB before gzip),
 * only when `enabled` (the shown build or the edited draft has a planned item: buildVariants `variantHasPlannedItems`).
 * Like useCraftData. The data has the storage limits (stash.json `stats`: `statSave`) and the types by code
 * (`typeByCode`, the enhancements' slot family), so a card shows the Item Planner's numbers; the enhancement lookups
 * are the screen's craft data (`PlannedItemContextValue.craftLookups`).
 */
export function usePlannedItemData(enabled: boolean): PlannedItemDataState {
  const game = useGameData<PlannedItemFile>(enabled ? PLANNED_ITEM_FILES : NO_FILES);
  if (!enabled) return IDLE;
  if (game.status !== 'ready') return { status: game.status, data: undefined };
  // The state can briefly hold the result of the previous (empty) file list after `enabled` flips on.
  const bundles = game.data as Partial<Pick<GameDataBundles, PlannedItemFile>>;
  const { affixes, bases, types, itemtext, materials, runewords, stash } = bundles;
  if (
    affixes === undefined ||
    bases === undefined ||
    types === undefined ||
    itemtext === undefined ||
    materials === undefined ||
    runewords === undefined ||
    stash === undefined
  ) {
    return { status: 'loading', data: undefined };
  }
  return { status: 'ready', data: plannerTextDataOf({ affixes, bases, types, itemtext, materials, runewords, stash }) };
}

/** What the planned item cards of one variant need: the screen's planner data, its craft lookups and the variant's perk. */
export interface PlannedItemContextValue {
  readonly data: PlannedItemDataState;
  /**
   * The variant's specialization has Power Overwhelming (powerOverwhelming.ts): a magic runeword base is allowed; a
   * warning when false. Undefined without a specialization (the note only).
   */
  readonly powerOverwhelming: boolean | undefined;
  /**
   * The variant's specialization has Sanctimonious (sanctimonious.ts): a second anointment is allowed; the crafts' second
   * anointment shows a warning when false. Undefined without a variant or a specialization (the note only).
   */
  readonly sanctimonious?: boolean;
  /**
   * The variant's specialization has Hallowed Accessories (hallowedAccessories.ts): a ring or amulet can be sanctified;
   * a slot's sanctification on one shows a warning when false. Undefined without a variant or a specialization (the note only).
   */
  readonly hallowedAccessories?: boolean;
  /** The screen's craft data status (useCraftData): a planned jewel's sanctification shows a loading state while `loading` */
  readonly craftStatus?: 'idle' | 'loading' | 'error' | 'ready';
  /**
   * The screen's craft data (useCraftData, loaded when a slot has crafts): a planned item's card adds its slot's
   * enhancements into its numbers with them; undefined while not loaded (the card then says they are not included)
   */
  readonly craftLookups?: CraftLookups;
}

/**
 * Provided by VariantDetail / VariantEditor around their gear, so the slot cards need no extra props. Without a
 * provider the cards show the stored name only.
 */
export const PlannedItemContext = createContext<PlannedItemContextValue>({ data: IDLE, powerOverwhelming: false });

export function usePlannedItemContext(): PlannedItemContextValue {
  return use(PlannedItemContext);
}
