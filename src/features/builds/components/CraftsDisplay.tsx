import { SkillRefText } from '@/features/skills/components/SkillRefText';
import type { BaseItem } from '@/features/game-data/engine/schema';
import { cn } from '@/lib/utils';
import type { CraftAnnotation, EquipmentSlot, WeaponSwapSlot } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import { craftIdentity, renderCrafts } from '../utils/crafts';
import { slotGroup } from '../utils/slotFit';

interface CraftsDisplayProps {
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  /**
   * The item's base (a build item: `itemBase(item, craftData.lookups)`; undefined when unknown): an anointment the
   * item cannot roll reads as outdated
   */
  readonly base: BaseItem | undefined;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
}

/** Read-only crafting annotations under an item card: each title with its bonus lines from the current bundles. */
export function CraftsDisplay({ slot, base, crafts, craftData }: CraftsDisplayProps) {
  if (crafts.length === 0) return null;
  const family = slotGroup(slot);
  // In the slot's order: a D-stoning or meld starts from the caps / meld count the earlier ones left
  const renderedList = renderCrafts(crafts, family, craftData.lookups, { base });
  return (
    <div className="space-y-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      <p className="text-xs font-medium text-muted-foreground">
        Crafting:
        {craftData.status === 'error' && <span className="ml-1 font-normal">(game data unavailable)</span>}
      </p>
      <ul className="space-y-0.5">
        {crafts.map((craft, index) => {
          const rendered = renderedList[index];
          return (
            <li key={`${String(index)}:${craftIdentity(craft)}`}>
              <span className={cn(rendered.stale && craftData.status === 'ready' && 'text-muted-foreground')}>{rendered.title}</span>
              {rendered.stale && craftData.status === 'ready' && (
                <span className="block text-xs text-muted-foreground italic">Not in the current game data</span>
              )}
              {rendered.lines.length > 0 && (
                // One item line each, so a skill name links and peeks (the exact skill from the outcome's mods)
                <span className="block text-xs text-muted-foreground">
                  {rendered.lines.map((line, lineIndex) => (
                    <span key={`${String(lineIndex)}:${line}`} className="block">
                      <SkillRefText line={line} hints={rendered.hints} />
                    </span>
                  ))}
                </span>
              )}
              {rendered.note !== undefined && <span className="block text-[11px] text-muted-foreground/80">{rendered.note}</span>}
              {rendered.unused !== undefined && <span className="block text-[11px] text-muted-foreground italic">{rendered.unused}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
