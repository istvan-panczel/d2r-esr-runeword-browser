import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PlannedItemTooltip } from '@/features/item-planner/components/PlannedItemTooltip';
import type { CraftAnnotation, PlannedItemRef } from '../buildData';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { plannedCardView } from '../utils/plannedItems';
import { PlannedRefSummary } from './ItemRefDisplay';

const NO_CRAFTS: readonly CraftAnnotation[] = [];

/**
 * A planned magic / rare item in a build slot: the Item Planner's tooltip (no editing) with the slot's crafts (and its
 * Maple Leaves flag) as its
 * enhancements, so damage, defence, required level and both views (By source | Added up) are the planner's numbers
 * for the same item (the card lists the enhancements: the slot does not repeat them). While the planner bundles load:
 * the stored name and a skeleton; when they failed or are not provided: the stored name and "Item details unavailable".
 */
export function PlannedItemBuildCard({
  item,
  crafts = NO_CRAFTS,
  mapled = false,
  omitMeldHint = false,
}: {
  readonly item: PlannedItemRef;
  /** The slot's (or the alternative's) crafts: the item's enhancements in a build */
  readonly crafts?: readonly CraftAnnotation[];
  /** The slot's (or the alternative's) Maple Leaves flag: the item's `mapled` in a build */
  readonly mapled?: boolean;
  /** The build editor: its Maple Leaves box shows the meld hint, so the card's notes leave it out */
  readonly omitMeldHint?: boolean;
}) {
  const { data, craftLookups, powerOverwhelming, sanctimonious, hallowedAccessories } = usePlannedItemContext();
  if (data.status === 'ready') {
    const view = plannedCardView(item.item, crafts, data.data, craftLookups, mapled);
    // the perk notes as the slot box shows them: a warning when the variant's specialization lacks the perk (none without one)
    const missingPerks = {
      powerOverwhelming: powerOverwhelming === false,
      sanctimonious: sanctimonious === false,
      hallowedAccessories: hallowedAccessories === false,
    };
    return <PlannedItemTooltip item={view.item} data={view.data} missingPerks={missingPerks} omitMeldHint={omitMeldHint} />;
  }
  return (
    <Card className="h-full gap-2 p-3">
      <PlannedRefSummary item={item} />
      {data.status === 'loading' ? (
        <div className="space-y-1.5" aria-label="Loading the item details">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3.5 w-1/2" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Item details unavailable</p>
      )}
    </Card>
  );
}
