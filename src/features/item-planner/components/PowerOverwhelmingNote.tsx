import { TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';

/**
 * The perk's link and name, as the guide and the builds name it. The link opens a new tab: the note is shown inside the
 * crafter, also in the build editor's dialog, where leaving the page would drop the item being edited. `missing` (a
 * build variant whose specialization lacks the perk): a warning, "…Power Overwhelming; this variant's specialization
 * does not have it."
 */
export function PowerOverwhelmingNote({ missing = false, className }: { readonly missing?: boolean; readonly className?: string }) {
  return (
    <p
      className={cn('text-xs', missing ? 'flex items-start gap-1 text-amber-700 dark:text-amber-400' : 'text-muted-foreground', className)}
    >
      {missing && <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />}
      <span>
        Making a runeword in a magic item needs the Archaeologist perk{' '}
        <Link
          to={specializationHref('Archaeologist', 'Power Overwhelming')}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Power Overwhelming
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>
        {missing ? "; this variant's specialization does not have it." : '.'}
      </span>
    </p>
  );
}
