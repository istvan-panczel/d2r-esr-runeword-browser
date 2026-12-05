import type { ItemStatsViewMode } from '@/features/settings';
import type { PlannedItem } from '../model/plannedItem';
import type { PlannerData } from '../hooks/usePlannerData';
import { PlannedItemTooltip } from './PlannedItemTooltip';

interface PlannedItemPreviewProps {
  readonly item: PlannedItem;
  readonly data: PlannerData;
  /** Removes `item.affixes[index]` (the outdated affixes' buttons); without it they have none */
  readonly onRemoveAffix?: (index: number) => void;
  /** The stats view; omitted: the remembered By source / Added up setting, with its switch */
  readonly statsView?: ItemStatsViewMode;
  readonly className?: string;
}

/**
 * The planned item as the game's tooltip shows it (PlannedItemTooltip) with the planner's full data, so the
 * enhancements count in the numbers (By source: one block per kind at the card's foot; Added up: in the one stat list).
 */
export function PlannedItemPreview({ item, data, onRemoveAffix, statsView, className }: PlannedItemPreviewProps) {
  return <PlannedItemTooltip item={item} data={data} onRemoveAffix={onRemoveAffix} statsView={statsView} className={className} />;
}
