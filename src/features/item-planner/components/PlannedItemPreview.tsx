import { AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CraftsDisplay } from '@/features/builds/components/CraftsDisplay';
import { baseSlot } from '@/features/builds/utils/slotFit';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { KIND_NAME_CLASS, STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedItem } from '../model/plannedItem';
import { itemProblems } from '../engine/plannerLegality';
import { renderPlannedItem } from '../engine/plannerItemText';
import { baseLinesWithEnhancements, outdatedAffixes } from '../engine/plannerPreview';
import type { PlannerData } from '../hooks/usePlannerData';

interface PlannedItemPreviewProps {
  readonly item: PlannedItem;
  readonly data: PlannerData;
  /** Removes `item.affixes[index]` (the outdated affixes' buttons); without it they have none */
  readonly onRemoveAffix?: (index: number) => void;
  readonly className?: string;
}

/**
 * The planned item as the game's tooltip shows it (renderPlannedItem): what is wrong with it first, then the card in the
 * stash item cards' look, the enhancements apart under their own heading, then what the numbers leave out.
 */
export function PlannedItemPreview({ item, data, onRemoveAffix, className }: PlannedItemPreviewProps) {
  const view = renderPlannedItem(item, data);
  const base = data.bases.find((entry) => entry.code === item.base);
  const problems = itemProblems(item, base, data.affixes, data.types);
  const crafts = item.crafts ?? [];
  const slot = base === undefined ? undefined : baseSlot(base, data.typeByCode);
  const outdated = outdatedAffixes(item, data.affixes);
  const facts = [item.q === 'magic' ? 'Magic' : 'Rare', `Item level ${String(item.ilvl)}`];

  return (
    <div className={cn('space-y-3', className)}>
      {problems.length > 0 && (
        <div role="alert" className="space-y-1 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="size-4" />
            This item cannot roll as planned
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-amber-900 dark:text-amber-200">
            {problems.map((problem, index) => (
              <li key={`${String(index)}:${problem}`}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <article aria-label="Item preview" className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-center text-sm shadow-sm">
        <header className="flex flex-col items-center gap-1">
          <ItemIcon item={{ kind: 'base', code: item.base }} size={64} />
          <span className={cn('text-base font-semibold', KIND_NAME_CLASS[view.quality])}>{view.name}</span>
          {view.quality === 'rare' && view.name !== view.baseName && (
            <span className={cn('text-sm', KIND_NAME_CLASS.rare)}>{view.baseName}</span>
          )}
        </header>
        <Lines lines={baseLinesWithEnhancements(view.base, crafts.length > 0)} />
        <Lines lines={view.stats} className={STAT_LINE_CLASS} />
        <Lines lines={view.textMods} className={STAT_LINE_CLASS} />
        {view.socketed.length > 0 && (
          <div className="space-y-1 border-t pt-2">
            <p className="text-xs text-muted-foreground">Socketed with</p>
            <ul className="space-y-1">
              {view.socketed.map((filler, index) => (
                <li key={`${String(index)}:${filler.code}`}>
                  <span className="font-medium">{filler.name}</span>
                  <Lines lines={filler.lines} className={cn('text-xs', STAT_LINE_CLASS)} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {outdated.length > 0 && (
          <ul className="space-y-1 border-t pt-2">
            {outdated.map((entry) => (
              <li key={entry.index} className="flex items-center justify-center gap-2 text-amber-700 dark:text-amber-400">
                <span>Outdated affix: {entry.name}</span>
                {onRemoveAffix !== undefined && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    aria-label={`Remove the outdated affix ${entry.name}`}
                    onClick={() => {
                      onRemoveAffix(entry.index);
                    }}
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <footer className="mt-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t pt-2 text-xs text-muted-foreground">
          <span>{facts.join(' · ')}</span>
        </footer>
      </article>

      {crafts.length > 0 && slot !== undefined && (
        <section aria-labelledby="planner-preview-enhancements" className="space-y-1.5">
          <h3 id="planner-preview-enhancements" className="text-sm font-semibold">
            Enhancements
          </h3>
          <CraftsDisplay slot={slot} base={base} crafts={crafts} craftData={data.craftData} />
        </section>
      )}

      {view.notes.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {view.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Lines({ lines, className }: { readonly lines: readonly string[]; readonly className?: string }) {
  if (lines.length === 0) return null;
  return (
    <ul className={cn('space-y-0.5', className)}>
      {lines.map((line, index) => (
        // Lines can repeat, so the index is part of the key
        <li key={`${String(index)}:${line}`}>{line}</li>
      ))}
    </ul>
  );
}
