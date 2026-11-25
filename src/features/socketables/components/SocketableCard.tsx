import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { CategoryBadge } from './CategoryBadge';
import { getSocketableColorClass } from '../utils/socketableColors';
import type { UnifiedSocketable } from '../types';
import { socketableIconRef } from '../utils/socketableIcon';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { ItemSourceLine } from '@/features/game-data/components/ItemSourceLine';
import type { SourceIndex } from '@/features/game-data/engine/sourceLookup';
import { SkillRefText } from '@/features/skills/components/SkillRefText';
import { wrappableCategoryLabel } from '@/core/utils/itemCategoryMapping';
import { groupEqualColumns } from '@/core/utils/columnAffixes';
import type { RuneCubeRecipe } from '../utils/runeCubeRecipes';

interface SocketableCardProps {
  readonly socketable: UnifiedSocketable;
  /** Name index of the game-data sources bundle (from `useItemSources()`); omitted → no source line */
  readonly sourceIndex?: SourceIndex | null;
  /** Cube recipes that make this rune (from `useRuneCubeRecipes()`); omitted or empty → no cube line */
  readonly cubeRecipes?: readonly RuneCubeRecipe[];
}

export function SocketableCard({ socketable, sourceIndex, cubeRecipes = [] }: SocketableCardProps) {
  const { name, category, color, reqLevel, bonuses, points } = socketable;

  // Get theme-aware color class for the name
  const colorClass = getSocketableColorClass(color, category);

  return (
    <Card className="h-full">
      <CardHeader className="pb-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <ItemIcon item={socketableIconRef(socketable)} size={44} className="rounded-md bg-muted/50" />
            <div className="min-w-0 space-y-1">
              <CardTitle className={cn('break-words text-base', colorClass)}>
                {name}
                {points !== undefined && <span className="text-muted-foreground font-normal"> ({points} pts)</span>}
              </CardTitle>
              <p className="text-sm text-muted-foreground">Req Level: {reqLevel}</p>
            </div>
          </div>
          <CategoryBadge category={category} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {/* One block per group of equal columns ("All items" when all three give the same lines) */}
        {groupEqualColumns(bonuses).map((group) => (
          <div key={group.categories.join()}>
            <p className="font-medium text-muted-foreground mb-1">{wrappableCategoryLabel(group.categories)}:</p>
            <ul className="space-y-0.5 text-[#8080E6]">
              {group.affixes.map((affix) => (
                <li key={affix.rawText}>
                  <SkillRefText line={affix.rawText} />
                </li>
              ))}
            </ul>
          </div>
        ))}

        {cubeRecipes.map((recipe) => (
          <p key={recipe.inputs.join('+')} className="text-xs text-muted-foreground">
            Cube:{' '}
            <Link to={recipe.href} className="text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary">
              {recipe.inputs.join(' + ')}
            </Link>
          </p>
        ))}
        <ItemSourceLine index={sourceIndex} name={name} kind="misc" />
      </CardContent>
    </Card>
  );
}
