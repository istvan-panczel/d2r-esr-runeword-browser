import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { Gem } from '@/core/db/models';
import { wrappableCategoryLabel } from '@/core/utils/itemCategoryMapping';
import { groupEqualColumns } from '@/core/utils/columnAffixes';

interface GemTooltipProps {
  readonly gem: Gem | undefined;
  readonly children: ReactNode;
}

export function GemTooltip({ gem, children }: GemTooltipProps) {
  if (!gem) {
    return <>{children}</>;
  }

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-80">
        <div className="font-medium mb-2">{gem.name}</div>
        <p className="text-sm text-muted-foreground mb-3">
          {gem.quality} {gem.type} &middot; Req Level: {gem.reqLevel}
        </p>

        <div className="space-y-2 text-xs">
          {groupEqualColumns(gem.bonuses).map((group) => (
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
