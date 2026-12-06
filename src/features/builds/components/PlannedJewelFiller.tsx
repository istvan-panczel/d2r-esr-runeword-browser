import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { PlannedLines } from '@/features/item-planner/components/PlannedItemTooltip';
import { renderPlannedItem } from '@/features/item-planner/engine/plannerItemText';
import { itemProblems } from '@/features/item-planner/engine/plannerLegality';
import { jewelKindLabel } from '@/features/item-planner/engine/plannerJewels';
import type { PlannedJewel } from '@/features/item-planner/model/plannedItem';
import { KIND_NAME_CLASS, STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { jewelQuickName } from '../utils/socketJewels';

interface PlannedJewelFillerProps {
  readonly jewel: PlannedJewel;
  /** More problems than the jewel's own (a runeword socket that takes another jewel base) */
  readonly extraProblems?: readonly string[];
  /** Buttons after the name (the editor's Edit / Remove) */
  readonly actions?: ReactNode;
  /** The socket it is in, before the name ("socket 2", a runeword's "jewel socket 1") */
  readonly place?: string;
}

/**
 * A planned jewel among a slot's socket fillers: its socket when given, its name in its quality colour (magic blue, rare
 * yellow) with the quality and kind in words ("Rare · Jewel"), its own stat
 * lines (renderPlannedItem `stats` and `textMods`, listed, not added into the item: unique, set and runeword cards have
 * no totals) and its problems (itemProblems: outdated affixes after an ESR update, rules it breaks). Drawn with the
 * screen's planner data (PlannedItemContext); while it loads the quick name and a skeleton, when it failed the quick name
 * and "Jewel details unavailable".
 */
export function PlannedJewelFiller({ jewel, extraProblems = [], actions, place }: PlannedJewelFillerProps) {
  const { data } = usePlannedItemContext();
  const view = data.status === 'ready' ? renderPlannedItem(jewel, data.data) : null;
  const problems =
    data.status === 'ready'
      ? itemProblems(
          jewel,
          data.data.bases.find((base) => base.code === jewel.base),
          data.data.affixes,
          data.data.types,
          data.data.runewords,
          data.data
        )
      : [];
  const allProblems = [...problems, ...extraProblems];

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1">
        {place !== undefined && (
          <span className="mr-1 text-xs text-muted-foreground">{place.charAt(0).toUpperCase() + place.slice(1)}</span>
        )}
        <span className={cn('min-w-0 font-medium break-words', KIND_NAME_CLASS[jewel.q])}>{view?.name ?? jewelQuickName(jewel)}</span>
        {/* the quality in words, not by colour only */}
        <span className="text-xs text-muted-foreground">{jewelKindLabel(jewel)}</span>
        {actions}
      </div>
      {data.status === 'loading' && (
        <div className="mt-1 space-y-1" aria-label="Loading the jewel">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      )}
      {(data.status === 'error' || data.status === 'idle') && <p className="text-xs text-muted-foreground">Jewel details unavailable</p>}
      {view !== null && (
        <div className="text-xs">
          {view.stats.length + view.textMods.length === 0 && <p className="text-muted-foreground">No modifiers</p>}
          <PlannedLines lines={view.stats} className={STAT_LINE_CLASS} />
          <PlannedLines lines={view.textMods} className={STAT_LINE_CLASS} />
        </div>
      )}
      {allProblems.map((problem) => (
        <p key={problem} className="text-xs text-amber-700 dark:text-amber-400">
          {problem}
        </p>
      ))}
    </div>
  );
}
