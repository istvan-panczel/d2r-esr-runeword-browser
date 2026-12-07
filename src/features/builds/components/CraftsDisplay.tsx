import { SkillRefText } from '@/features/skills/components/SkillRefText';
import { cn } from '@/lib/utils';
import type { CraftAnnotation } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import { SecondAnointmentPerk } from './SecondAnointmentPerk';
import { SanctificationPerk } from './SanctificationPerk';
import { craftIdentity, renderCrafts, type EnhancementTarget } from '../utils/crafts';

interface CraftsDisplayProps {
  /**
   * What the slot's item takes with the slot's flags (`slotItemTarget(slot, item, craftData.lookups, flags)`): an
   * anointment the item cannot roll reads as outdated, an annotation it cannot take says why
   */
  readonly target: EnhancementTarget;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
}

/** Read-only crafting annotations under an item card: each title with its bonus lines from the current bundles. */
export function CraftsDisplay({ target, crafts, craftData }: CraftsDisplayProps) {
  if (crafts.length === 0) return null;
  // In the slot's order: a D-stoning or meld starts from the caps / meld count the earlier ones left
  const renderedList = renderCrafts(crafts, target, craftData.lookups);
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
              <span
                className={cn(
                  ((rendered.stale && craftData.status === 'ready') || rendered.unfit !== undefined) && 'text-muted-foreground'
                )}
              >
                {rendered.title}
              </span>
              {rendered.unfit !== undefined && <span className="block text-xs text-muted-foreground italic">{rendered.unfit}</span>}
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
              {rendered.perk !== undefined ? (
                <SecondAnointmentPerk perk={rendered.perk} />
              ) : rendered.sanctifyPerk !== undefined ? (
                <SanctificationPerk perk={rendered.sanctifyPerk} />
              ) : (
                rendered.note !== undefined && <span className="block text-[11px] text-muted-foreground/80">{rendered.note}</span>
              )}
              {rendered.unused !== undefined && <span className="block text-[11px] text-muted-foreground italic">{rendered.unused}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
