/**
 * Planned items (Item Planner) in a build: the `planned` ref kind and a runeword's `magicBase`. The planner bundles
 * (affixes, bases, types, itemtext, materials, runewords, stash: about 2.2 MB before gzip) load only for a build that
 * has one; the ref itself carries the whole item and a display name, so nothing here is needed to list or save a build.
 */
import { loadGameDataFile, type GameDataBundles } from '@/features/game-data/engine/browser/loadGameData';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { renderPlannedItem, type PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { runewordState } from '@/features/item-planner/engine/plannerRuneword';
import { resolvePlannedAffix } from '@/features/item-planner/engine/plannerStats';
import { outcomeDataProblems } from '@/features/item-planner/engine/plannerEnhancementStats';
import { ENHANCEMENT_LABELS } from '@/features/item-planner/engine/plannerEnhancements';
import { isJewelCode } from '@/features/item-planner/engine/plannerJewels';
import { isPlannedJewelFiller, type CraftAnnotation, type PlannedItemRef, type SocketFiller } from '../buildData';
import { craftLookups as buildCraftLookups, type CraftLookups } from './crafts';
import type { ItemDiff } from './itemDiff';

/**
 * The bundles a planned item's text needs: usePlannerData's list (without the enhancement bundles, which the screens
 * load as their craft data): runewords for a magic runeword's stats, stash for the storage limits (stash.json `stats`).
 */
export const PLANNED_ITEM_FILES = ['affixes', 'bases', 'types', 'itemtext', 'materials', 'runewords', 'stash'] as const;
export type PlannedItemFile = (typeof PLANNED_ITEM_FILES)[number];

/**
 * The loaded bundles as the planner's text data: the same numbers as the Item Planner's (usePlannerData), the storage
 * limits and the types by code (the slot family the enhancements need) included. Add the craft lookups
 * (`craftLookups`) for the enhancements to count.
 */
export function plannerTextDataOf(bundles: Pick<GameDataBundles, PlannedItemFile>): PlannerTextData {
  return {
    bases: bundles.bases.bases,
    affixes: bundles.affixes.affixes,
    types: bundles.types.types,
    itemText: bundles.itemtext,
    materials: bundles.materials.items,
    runewords: bundles.runewords.runewords,
    typeByCode: new Map(bundles.types.types.map((type) => [type.code, type])),
    statSave: bundles.stash.stats,
  };
}

/**
 * What a build's planned item card renders (PlannedItemBuildCard): the item with its slot's crafts as its enhancements
 * and the slot's Maple Leaves flag as its `mapled` (a build stores both on the slot, not in the item), and the planner
 * data with the screen's craft lookups. The same item, crafts and flag give the same numbers as on the Item Planner
 * (plannedItems.data.test.ts).
 */
export function plannedCardView(
  item: PlannedItem,
  crafts: readonly CraftAnnotation[],
  data: PlannerTextData,
  craftLookups: CraftLookups | undefined,
  mapled = false
): { item: PlannedItem; data: PlannerTextData } {
  return {
    item:
      crafts.length === 0 && !mapled
        ? item
        : { ...item, ...(crafts.length > 0 ? { crafts } : {}), ...(mapled ? { mapled: true as const } : {}) },
    data: craftLookups === undefined ? data : { ...data, craftLookups },
  };
}

/**
 * Loads the planner bundles (cached per file by loadGameDataFile) for the snapshot refresh and the version diff;
 * null when a file fails to load (offline, deploy in progress): callers then keep the stored ref as it is.
 */
export async function loadPlannerTextData(): Promise<PlannerTextData | null> {
  try {
    const [affixes, bases, types, itemtext, materials, runewords, stash] = await Promise.all([
      loadGameDataFile('affixes'),
      loadGameDataFile('bases'),
      loadGameDataFile('types'),
      loadGameDataFile('itemtext'),
      loadGameDataFile('materials'),
      loadGameDataFile('runewords'),
      loadGameDataFile('stash'),
    ]);
    const data = plannerTextDataOf({ affixes, bases, types, itemtext, materials, runewords, stash });
    // the planned jewels' own enhancements (a sanctification) are checked against the current outcomes too; without
    // those bundles (failed) they are not checked, the rest still is
    const lookups = await Promise.all([loadGameDataFile('crafting'), loadGameDataFile('enhance')]).then(
      ([crafting, enhance]) => buildCraftLookups(crafting, enhance, bases.bases),
      (error: unknown) => {
        console.error("Failed to load the enhancement bundles; the planned jewels' enhancements are not checked:", error);
        return undefined;
      }
    );
    return lookups === undefined ? data : { ...data, craftLookups: lookups };
  } catch (error) {
    console.error('Failed to load the planner bundles; keeping the saved planned items:', error);
    return null;
  }
}

/**
 * What of a planned item the current game data no longer has: its base, or affixes (their stored names), its own or a
 * planned jewel's in its sockets (a jewel no longer in bases.json counts as one of its affixes: its stats are not what
 * was saved, while the item itself still exists). With the craft lookups in `data`, a planned jewel's own enhancement
 * (its sanctification) whose outcome or rolls the current data no longer matches (outcomeDataProblems) counts the same
 * way, by its kind's name ("Sanctification").
 */
export interface PlannedItemIssues {
  readonly unknownBase: boolean;
  readonly outdatedAffixes: readonly string[];
}

export function plannedItemIssues(
  item: PlannedItem,
  data: Pick<PlannerTextData, 'bases' | 'affixes'> & Partial<Pick<PlannerTextData, 'craftLookups'>>
): PlannedItemIssues {
  const lookups = data.craftLookups;
  const staleCrafts = (jewel: Pick<PlannedItem, 'crafts' | 'q'>) =>
    lookups === undefined
      ? []
      : (jewel.crafts ?? [])
          .filter((craft) => outcomeDataProblems(craft, jewel.q, lookups).length > 0)
          .map((craft) => ENHANCEMENT_LABELS[craft.kind]);
  const outdated = (affixes: PlannedItem['affixes']) =>
    affixes.filter((affix) => resolvePlannedAffix(affix, data.affixes) === undefined).map((affix) => affix.name);
  const jewels = (item.socketed ?? []).filter((entry) => typeof entry !== 'string');
  return {
    unknownBase: !data.bases.some((base) => base.code === item.base),
    outdatedAffixes: [
      ...outdated(item.affixes),
      // a jewel's own enhancement (a socket filler jewel checked on its own: plannedFillerIssues); a build strips a
      // planned slot item's crafts, they are the slot's
      ...(isJewelCode(item.base) ? staleCrafts(item) : []),
      ...jewels.flatMap((jewel) =>
        data.bases.some((base) => base.code === jewel.base) ? [...outdated(jewel.affixes), ...staleCrafts(jewel)] : [jewel.base]
      ),
    ],
  };
}

const hasIssues = (issues: PlannedItemIssues) => issues.unknownBase || issues.outdatedAffixes.length > 0;

/**
 * What of the planned jewels among a unique, mythical, set or runeword ref's socket fillers the current data no longer
 * has: their outdated affixes (stored names), or the base of a jewel no longer in bases.json; [] when all resolve. The
 * same rule as a planned item's own jewels (plannedItemIssues).
 */
export function plannedFillerIssues(
  fillers: readonly SocketFiller[] | undefined,
  data: Pick<PlannerTextData, 'bases' | 'affixes'> & Partial<Pick<PlannerTextData, 'craftLookups'>>
): string[] {
  return (fillers ?? []).flatMap((filler) => {
    if (!isPlannedJewelFiller(filler)) return [];
    const issues = plannedItemIssues(filler, data);
    return issues.unknownBase ? [filler.base] : issues.outdatedAffixes;
  });
}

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
 * Whether the item's own runeword (`item.rw`, Power Overwhelming) no longer resolves or no longer fits the item (its
 * stats are then left out); false without one or without the runeword data.
 */
export function plannedRunewordIssue(item: PlannedItem, data: Pick<PlannerTextData, 'bases' | 'runewords'>): boolean {
  if (item.rw === undefined || data.runewords === undefined) return false;
  const base = data.bases.find((entry) => entry.code === item.base);
  return runewordState(item, base, data.runewords).status !== 'ok';
}

/**
 * The version diff of a planned ref, in the existing statuses: `missing` when its base is no longer in bases.json (the
 * item cannot exist), `changed` when an affix no longer resolves or its own runeword no longer resolves or fits (its
 * stats are not what was saved), else `unchanged` (also without data: nothing to compare with). `current` is the ref
 * with its name refreshed (refreshPlannedRef), or null when missing.
 */
export function diffPlannedRef(ref: PlannedItemRef, data: PlannerTextData | null): ItemDiff {
  if (data === null) return { stored: ref, current: ref, status: 'unchanged' };
  const issues = plannedItemIssues(ref.item, data);
  if (issues.unknownBase) return { stored: ref, current: null, status: 'missing' };
  if (issues.outdatedAffixes.length > 0 || plannedRunewordIssue(ref.item, data)) return { stored: ref, current: ref, status: 'changed' };
  return { stored: ref, current: refreshPlannedRef(ref, data), status: 'unchanged' };
}
