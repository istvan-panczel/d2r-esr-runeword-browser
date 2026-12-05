import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';

/** The perk's link and name, as the guide and the builds name it */
export function PowerOverwhelmingNote({ className }: { readonly className?: string }) {
  return (
    <p className={cn('text-xs text-muted-foreground', className)}>
      Making a runeword in a magic item needs the Archaeologist perk{' '}
      <Link to={specializationHref('Archaeologist', 'Power Overwhelming')} className="underline underline-offset-2 hover:text-foreground">
        Power Overwhelming
      </Link>
      .
    </p>
  );
}
