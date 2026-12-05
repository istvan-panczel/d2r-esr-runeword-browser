import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PlannedItemTooltip } from '@/features/item-planner/components/PlannedItemTooltip';
import type { PlannedItemRef } from '../buildData';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { PlannedRefSummary } from './ItemRefDisplay';

/**
 * A planned magic / rare item in a build slot: the Item Planner's tooltip (no editing, no enhancements block: the slot's
 * CraftsDisplay shows the build's enhancements). While the planner bundles load: the stored name and a skeleton; when
 * they failed or are not provided: the stored name and "Item details unavailable".
 */
export function PlannedItemBuildCard({ item }: { readonly item: PlannedItemRef }) {
  const { data } = usePlannedItemContext();
  if (data.status === 'ready') return <PlannedItemTooltip item={item.item} data={data.data} />;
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
