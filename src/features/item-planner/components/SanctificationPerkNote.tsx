import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AnointmentPerk } from '@/features/builds/utils/crafts';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';

/**
 * "Sanctifying a ring or amulet needs the Jeweler perk Hallowed Accessories." with the perk linked (enhance.json
 * `sanctification.perkItems`). The link opens a new tab, like SecondAnointmentNote: the note is shown inside editors
 * whose work a page change would drop.
 */
export function SanctificationPerkNote({ perk, className }: { readonly perk: AnointmentPerk; readonly className?: string }) {
  return (
    <span className={cn('block text-[11px] text-muted-foreground', className)}>
      Sanctifying a ring or amulet needs the {perk.tree} perk{' '}
      <Link
        to={specializationHref(perk.tree, perk.title)}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-foreground"
      >
        {perk.title}
        <span className="sr-only"> (opens in a new tab)</span>
      </Link>
      .
    </span>
  );
}
