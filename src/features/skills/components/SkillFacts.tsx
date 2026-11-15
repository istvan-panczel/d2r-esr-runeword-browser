import { useId } from 'react';
import { ExternalLink } from '@/components/ExternalLink';
import { FRAME_TABLE_URL } from '@/core/navigation/navConfig';
import type { SkillDetail } from '@/features/game-data/engine/schema';
import { factRows, PROC_TARGETS } from '../utils/skillFacts';

const LINK = 'inline-flex items-center gap-0.5 text-primary hover:underline';

/**
 * The About tab's "From the game files" list: the fixed facts skills.txt gives and the tooltip does not show (speed,
 * weapon, town, forms, flags); the speed links the official Frame Table for the breakpoints
 */
export function SkillFacts({ skill, restrictedForms }: { readonly skill: SkillDetail; readonly restrictedForms: readonly string[] }) {
  const id = useId();
  const rows = factRows(skill, restrictedForms);
  return (
    <section aria-labelledby={id} className="space-y-1">
      <h3 id={id} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        From the game files
      </h3>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No other fixed facts in skills.txt.</p>
      ) : (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="min-w-0">
                {row.value}
                {row.speed === true && (
                  <>
                    {' · '}
                    <ExternalLink href={FRAME_TABLE_URL} className={LINK} iconClassName="size-3">
                      Frame Table
                    </ExternalLink>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** The Items tab's line under the proc note: whom an item-triggered cast targets (skills.txt ItemTarget) */
export function ProcTargetNote({ skill }: { readonly skill: SkillDetail }) {
  const target = skill.facts?.procTarget;
  if (target === undefined) return null;
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-medium text-foreground">Item procs target:</span> {PROC_TARGETS[target]} (skills.txt ItemTarget).
    </p>
  );
}
