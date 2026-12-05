/**
 * Planned items (Item Planner) in a build: the `planned` ref kind and a runeword's `magicBase`. The planner bundles
 * (affixes, bases, types, itemtext, materials: about 1.5 MB before gzip) load only for a build that has one; the ref
 * itself carries the whole item and a display name, so nothing here is needed to list or save a build.
 */
import { loadGameDataFile, type GameDataBundles } from '@/features/game-data/engine/browser/loadGameData';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { renderPlannedItem, type PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { resolvePlannedAffix } from '@/features/item-planner/engine/plannerStats';
import type { PlannedItemRef } from '../buildData';
import type { ItemDiff } from './itemDiff';

/** The bundles a planned item's text needs (usePlannerData's list, without the enhancement bundles); runewords for a magic runeword's stats. */
export const PLANNED_ITEM_FILES = ['affixes', 'bases', 'types', 'itemtext', 'materials', 'runewords'] as const;
export type PlannedItemFile = (typeof PLANNED_ITEM_FILES)[number];

/** The loaded bundles as the planner's text data. */
export function plannerTextDataOf(bundles: Pick<GameDataBundles, PlannedItemFile>): PlannerTextData {
  return {
    bases: bundles.bases.bases,
    affixes: bundles.affixes.affixes,
    types: bundles.types.types,
    itemText: bundles.itemtext,
    materials: bundles.materials.items,
    runewords: bundles.runewords.runewords,
  };
}

/**
 * Loads the planner bundles (cached per file by loadGameDataFile) for the snapshot refresh and the version diff;
 * null when a file fails to load (offline, deploy in progress): callers then keep the stored ref as it is.
 */
export async function loadPlannerTextData(): Promise<PlannerTextData | null> {
  try {
    const [affixes, bases, types, itemtext, materials, runewords] = await Promise.all([
      loadGameDataFile('affixes'),
      loadGameDataFile('bases'),
      loadGameDataFile('types'),
      loadGameDataFile('itemtext'),
      loadGameDataFile('materials'),
      loadGameDataFile('runewords'),
    ]);
    return plannerTextDataOf({ affixes, bases, types, itemtext, materials, runewords });
  } catch (error) {
    console.error('Failed to load the planner bundles; keeping the saved planned items:', error);
    return null;
  }
}

/** What of a planned item the current game data no longer has: its base, or affixes (their stored names). */
export interface PlannedItemIssues {
  readonly unknownBase: boolean;
  readonly outdatedAffixes: readonly string[];
}

export function plannedItemIssues(item: PlannedItem, data: Pick<PlannerTextData, 'bases' | 'affixes'>): PlannedItemIssues {
  return {
    unknownBase: !data.bases.some((base) => base.code === item.base),
    outdatedAffixes: item.affixes.filter((affix) => resolvePlannedAffix(affix, data.affixes) === undefined).map((affix) => affix.name),
  };
}

const hasIssues = (issues: PlannedItemIssues) => issues.unknownBase || issues.outdatedAffixes.length > 0;

/** The display name of a planned item (magic: prefix + base + suffix; rare: its own name, else the base name). */
export function plannedItemName(item: PlannedItem, data: PlannerTextData): string {
  return renderPlannedItem(item, data).name;
}

/**
 * A planned ref against the current data: the same ref with its `name` re-rendered when everything resolves. Kept as
 * stored without data, or when its base or an affix no longer resolves (the rendered name would then be wrong).
 */
export function refreshPlannedRef(ref: PlannedItemRef, data: PlannerTextData | null): PlannedItemRef {
  if (data === null || hasIssues(plannedItemIssues(ref.item, data))) return ref;
  const name = plannedItemName(ref.item, data);
  return name === ref.name ? ref : { ...ref, name };
}

/**
 * The version diff of a planned ref, in the existing statuses: `missing` when its base is no longer in bases.json (the
 * item cannot exist), `changed` when an affix no longer resolves (its stats are not what was saved), else `unchanged`
 * (also without data: nothing to compare with). `current` is the ref with its name refreshed (refreshPlannedRef), or
 * null when missing.
 */
export function diffPlannedRef(ref: PlannedItemRef, data: PlannerTextData | null): ItemDiff {
  if (data === null) return { stored: ref, current: ref, status: 'unchanged' };
  const issues = plannedItemIssues(ref.item, data);
  if (issues.unknownBase) return { stored: ref, current: null, status: 'missing' };
  if (issues.outdatedAffixes.length > 0) return { stored: ref, current: ref, status: 'changed' };
  return { stored: ref, current: refreshPlannedRef(ref, data), status: 'unchanged' };
}
