import { TriangleAlert } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { PlannedLines } from '@/features/item-planner/components/PlannedItemTooltip';
import { renderPlannedItem } from '@/features/item-planner/engine/plannerItemText';
import { outdatedAffixes } from '@/features/item-planner/engine/plannerPreview';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { KIND_NAME_CLASS, STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { POWER_OVERWHELMING_MISSING, POWER_OVERWHELMING_NOTE } from '../utils/powerOverwhelming';

/**
 * Under a runeword made in a planned magic item (`RunewordItemRef.magicBase`): the magic item's own stat lines
 * (renderPlannedItem `stats` and `textMods`), the perk it needs (a warning when the variant's specialization lacks it)
 * and that the runeword card's base numbers leave the magic modifiers out (they are not recomputed).
 */
export function MagicModifiersBlock({ magicBase }: { readonly magicBase: PlannedItem }) {
  const { data, powerOverwhelming } = usePlannedItemContext();
  const view = data.status === 'ready' ? renderPlannedItem(magicBase, data.data) : null;
  const outdated = data.status === 'ready' ? outdatedAffixes(magicBase, data.data.affixes) : [];

  return (
    <section aria-label="Magic modifiers" className="space-y-1.5 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      <h4 className="text-xs font-semibold text-muted-foreground">
        Magic modifiers
        {view !== null && <span className={cn('ml-1.5 font-medium', KIND_NAME_CLASS.magic)}>{view.name}</span>}
      </h4>
      {data.status === 'loading' && (
        <div className="space-y-1.5" aria-label="Loading the magic modifiers">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      )}
      {(data.status === 'error' || data.status === 'idle') && <p className="text-xs text-muted-foreground">Item details unavailable</p>}
      {view !== null && (
        <>
          {view.stats.length + view.textMods.length === 0 && <p className="text-xs text-muted-foreground">No magic modifiers</p>}
          <PlannedLines lines={view.stats} className={STAT_LINE_CLASS} />
          <PlannedLines lines={view.textMods} className={STAT_LINE_CLASS} />
          {outdated.map((entry) => (
            <p key={entry.index} className="text-xs text-amber-700 dark:text-amber-400">
              Outdated affix: {entry.name}
            </p>
          ))}
        </>
      )}
      {powerOverwhelming ? (
        <p className="text-xs text-muted-foreground">{POWER_OVERWHELMING_NOTE}</p>
      ) : (
        <p className="flex items-start gap-1 text-xs text-amber-700 dark:text-amber-400">
          <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
          {POWER_OVERWHELMING_MISSING}
        </p>
      )}
      <p className="text-xs text-muted-foreground">The base numbers above do not include the magic modifiers.</p>
    </section>
  );
}
