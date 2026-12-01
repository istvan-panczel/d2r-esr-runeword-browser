import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { LINK_CLASS } from '@/features/ascendancies/components/styles';
import { specializationHref } from '@/features/game-data/engine/specializationLinks';
import { PerkIcon } from '@/features/specializations/components/PerkIcon';
import type { BuildSpecialization } from '../buildData';
import type { SpecializationsState } from '../hooks/useSpecializations';
import { resolveSpecialization, specializationRows } from '../utils/specialization';

interface SpecializationDisplayProps {
  readonly specialization: BuildSpecialization;
  readonly data: SpecializationsState;
}

/**
 * The Specialization tab of a build: the whole tree in its rows from the viewer's game data, the picked perks
 * highlighted and the others dimmed (so the reader sees what was passed over). Titles link to the Specializations page.
 */
export function SpecializationDisplay({ specialization, data }: SpecializationDisplayProps) {
  if (data.status === 'error') return <p className="text-sm text-muted-foreground">Specializations unavailable</p>;
  if (data.status !== 'ready') return <Skeleton className="h-40 w-full" />;

  const { tree, perks } = resolveSpecialization(specialization, data.bundle.trees);
  if (tree === null) {
    return <p className="text-sm text-muted-foreground">This specialization is not in the current game data.</p>;
  }
  const picked = new Set(perks);
  const rows = specializationRows(tree);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <PerkIcon icon={tree.perks.at(0)?.icon} size={32} />
        <p className="text-base font-semibold">
          <Link to={specializationHref(tree.slug)} className={LINK_CLASS}>
            {tree.name}
          </Link>
        </p>
        <p className="text-sm text-muted-foreground">
          {tree.summary !== undefined && `${tree.summary} `}
          {picked.size} of {rows.length} perks.
        </p>
      </div>

      {rows.map((row) => (
        <section key={row} aria-label={`Row ${String(row)}`} className="flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Row {row}</h3>
          <ul className="grid gap-3 md:grid-cols-3">
            {tree.perks
              .filter((perk) => perk.row === row)
              .map((perk) => {
                const isPicked = picked.has(perk);
                return (
                  <li
                    key={perk.statName}
                    className={cn(
                      'flex items-start gap-3 rounded-xl border bg-card p-3 shadow-sm',
                      isPicked ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'opacity-50'
                    )}
                  >
                    <PerkIcon icon={perk.icon} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        <Link to={specializationHref(tree.slug, perk.slug)} className="hover:underline">
                          {perk.title}
                        </Link>
                        {!isPicked && <span className="sr-only"> (not picked)</span>}
                      </p>
                      {/* On a phone the tree is one column: the perks passed over keep only their titles there */}
                      <p className={cn('text-sm text-muted-foreground', !isPicked && 'hidden md:block')}>{perk.description}</p>
                    </div>
                    {isPicked && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                        <Check className="size-4" aria-hidden />
                        Picked
                      </span>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
