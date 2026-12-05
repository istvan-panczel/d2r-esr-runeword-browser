import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';

/**
 * The perk's link and name, as the guide and the builds name it. The link opens a new tab: the note is shown inside the
 * crafter, also in the build editor's dialog, where leaving the page would drop the item being edited.
 */
export function PowerOverwhelmingNote({ className }: { readonly className?: string }) {
  return (
    <p className={cn('text-xs text-muted-foreground', className)}>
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
      .
    </p>
  );
}
