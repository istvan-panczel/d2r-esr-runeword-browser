import { TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AnointmentPerk } from '@/features/builds/utils/crafts';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';

/**
 * "Sanctifying a ring or amulet needs the Jeweler perk Hallowed Accessories." with the perk linked (enhance.json
 * `sanctification.perkItems`). The link opens a new tab, like SecondAnointmentNote: the note is shown inside editors
 * whose work a page change would drop. `missing` (a build variant whose specialization lacks the perk): a warning,
 * "…Hallowed Accessories; this variant's specialization does not have it."
 */
export function SanctificationPerkNote({
  perk,
  missing = false,
  className,
}: {
  readonly perk: AnointmentPerk;
  readonly missing?: boolean;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        'block text-[11px]',
        missing ? 'flex items-start gap-1 text-amber-700 dark:text-amber-400' : 'text-muted-foreground',
        className
      )}
    >
      {missing && <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />}
      <span>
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
        {missing ? "; this variant's specialization does not have it." : '.'}
      </span>
    </span>
  );
}
