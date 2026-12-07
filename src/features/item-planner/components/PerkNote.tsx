import { TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AnointmentPerk } from '@/features/builds/utils/crafts';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';

interface PerkNoteProps {
  /** What needs the perk, the sentence's start (crafts.ts `PERK_LEADS`: the plain `note` sentences use the same) */
  readonly lead: string;
  readonly perk: AnointmentPerk;
  /** A build variant whose specialization lacks the perk: a warning */
  readonly missing?: boolean;
  readonly className?: string;
}

/**
 * "<lead> the <tree> perk <title>." with the perk linked: a second anointment (Sanctimonious), a ring's or amulet's
 * sanctification (Hallowed Accessories), a runeword in a magic item (Power Overwhelming). The link opens a new tab: the
 * note is shown inside editors whose work a page change would drop. `missing`: a warning, "…; this variant's
 * specialization does not have it."
 */
export function PerkNote({ lead, perk, missing = false, className }: PerkNoteProps) {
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
        {lead} the {perk.tree} perk{' '}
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
