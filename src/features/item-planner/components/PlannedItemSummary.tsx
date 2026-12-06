import { AlertTriangle, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { BaseLineText } from '@/features/stash/components/items/BaseLines';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedItem } from '../model/plannedItem';
import { itemProblems } from '../engine/plannerLegality';
import { renderPlannedItem } from '../engine/plannerItemText';
import type { PlannerData } from '../hooks/usePlannerData';

interface PlannedItemSummaryProps {
  readonly item: PlannedItem;
  readonly data: PlannerData;
  /** Scrolls to the full preview */
  readonly onShow: () => void;
  /** Problems besides the planner's own, counted too (the build editor's magic base socket check) */
  readonly extraProblems?: number;
  readonly className?: string;
}

/**
 * A one-line summary of the item for narrow pages, where the preview sits below the whole crafter: the name in its
 * quality colour, the headline base lines (defence, damage) and the required level; tapping it scrolls to the preview.
 */
export function PlannedItemSummary({ item, data, onShow, extraProblems = 0, className }: PlannedItemSummaryProps) {
  const view = renderPlannedItem(item, data);
  const base = data.bases.find((entry) => entry.code === item.base);
  const problems = itemProblems(item, base, data.affixes, data.types, data.runewords, data).length + extraProblems;
  const headline = view.base
    .map((line, index) => ({ line, modified: view.baseModified.includes(index) }))
    .filter(({ line }) => line.startsWith('Defense:') || line.includes('Damage:'))
    .slice(0, 2);
  const facts = [...headline, { line: `Required Level: ${String(view.requiredLevel)}`, modified: false }];
  return (
    <button
      type="button"
      onClick={onShow}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl border bg-card/95 px-3 py-1.5 text-left shadow-md backdrop-blur supports-[backdrop-filter]:bg-card/85',
        className
      )}
    >
      <ItemIcon item={{ kind: 'base', code: item.base }} size={28} />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm font-semibold', KIND_NAME_CLASS[view.quality])}>{view.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {facts.map((fact, index) => (
            <span key={fact.line}>
              {index > 0 && ' · '}
              <BaseLineText line={fact.line} modified={fact.modified} />
            </span>
          ))}
        </span>
      </span>
      {problems > 0 && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="size-3.5" />
          {problems}
          <span className="sr-only">{problems === 1 ? 'problem' : 'problems'}</span>
        </span>
      )}
      <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground">
        Preview
        <ArrowDown className="size-3.5" />
      </span>
    </button>
  );
}
