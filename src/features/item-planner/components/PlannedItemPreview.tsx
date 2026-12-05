import { cn } from '@/lib/utils';
import type { CraftAnnotation } from '@/features/builds/buildData';
import type { CraftDataState } from '@/features/builds/hooks/useCraftData';
import { renderCraft } from '@/features/builds/utils/crafts';
import { baseSlot, slotGroup, type PickerSlot } from '@/features/builds/utils/slotFit';
import type { BaseItem } from '@/features/game-data/engine/schema';
import { SkillRefText } from '@/features/skills/components/SkillRefText';
import { STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedItem } from '../model/plannedItem';
import { entryTitle, groupEnhancements } from '../engine/plannerEnhancements';
import type { PlannerData } from '../hooks/usePlannerData';
import { PlannedItemTooltip } from './PlannedItemTooltip';

interface PlannedItemPreviewProps {
  readonly item: PlannedItem;
  readonly data: PlannerData;
  /** Removes `item.affixes[index]` (the outdated affixes' buttons); without it they have none */
  readonly onRemoveAffix?: (index: number) => void;
  readonly className?: string;
}

/**
 * The planned item as the game's tooltip shows it (PlannedItemTooltip), with the enhancements at the card's foot (by
 * kind, under a divider).
 */
export function PlannedItemPreview({ item, data, onRemoveAffix, className }: PlannedItemPreviewProps) {
  const base = data.bases.find((entry) => entry.code === item.base);
  const crafts = item.crafts ?? [];
  const slot = base === undefined ? undefined : baseSlot(base, data.typeByCode);

  return (
    <PlannedItemTooltip
      item={item}
      data={data}
      onRemoveAffix={onRemoveAffix}
      hasEnhancements={crafts.length > 0}
      enhancements={
        crafts.length > 0 && slot !== undefined && <EnhancementLines slot={slot} base={base} crafts={crafts} craftData={data.craftData} />
      }
      className={className}
    />
  );
}

/** The item's enhancements at the foot of the card: one heading, then a small sub-heading per kind (fixed order). */
function EnhancementLines({
  slot,
  base,
  crafts,
  craftData,
}: {
  readonly slot: PickerSlot;
  readonly base: BaseItem | undefined;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
}) {
  const family = slotGroup(slot);
  return (
    <section aria-labelledby="planner-preview-enhancements" className="space-y-1.5 border-t pt-2 text-left">
      <h3 id="planner-preview-enhancements" className="text-center text-xs font-semibold text-muted-foreground">
        Enhancements{craftData.status === 'error' && <span className="ml-1 font-normal">(game data unavailable)</span>}
      </h3>
      {groupEnhancements(crafts).map((group) => (
        <div key={group.kind} className="space-y-0.5">
          <h4 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{group.label}</h4>
          <ul className="space-y-1">
            {group.entries.map(({ craft, index }) => {
              const rendered = renderCraft(craft, family, craftData.lookups, { base });
              const stale = rendered.stale && craftData.status === 'ready';
              const title = entryTitle(rendered.title);
              return (
                <li key={index}>
                  {title !== null && <span className={cn('block', stale && 'text-muted-foreground')}>{title}</span>}
                  {stale && <span className="block text-xs text-muted-foreground italic">Not in the current game data</span>}
                  {rendered.lines.map((line, lineIndex) => (
                    <span key={`${String(lineIndex)}:${line}`} className={cn('block text-xs', STAT_LINE_CLASS)}>
                      <SkillRefText line={line} hints={rendered.hints} />
                    </span>
                  ))}
                  {rendered.note !== undefined && <span className="block text-[11px] text-muted-foreground/80">{rendered.note}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
