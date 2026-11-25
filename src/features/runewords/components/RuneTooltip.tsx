import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { ResolvedRune } from '@/core/utils/socketableLookup';
import { wrappableCategoryLabel } from '@/core/utils/itemCategoryMapping';
import { groupEqualColumns } from '@/core/utils/columnAffixes';

interface RuneTooltipProps {
  readonly rune: ResolvedRune | null;
  readonly children: ReactNode;
}

export function RuneTooltip({ rune, children }: RuneTooltipProps) {
  if (!rune) {
    return <>{children}</>;
  }

  const runeData = rune.rune;

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-80">
        {/* Rune name */}
        <div className="font-medium mb-2">{runeData.name}</div>
        <p className="text-sm text-muted-foreground mb-3">Req Level: {runeData.reqLevel}</p>

        {/* Bonuses */}
        <div className="space-y-2 text-xs">
          {groupEqualColumns(runeData.bonuses).map((group) => (
            <div key={group.categories.join()}>
              <p className="font-medium text-muted-foreground">{wrappableCategoryLabel(group.categories)}:</p>
              <ul className="mt-0.5 space-y-0.5">
                {group.affixes.map((a) => (
                  <li key={a.rawText}>{a.rawText}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
