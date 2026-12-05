import type { BuildStats } from '../buildStats';
import { statedGroups, statGroupTitle, statsNote, statsProvenance } from '../utils/statLabels';

/*
 * The groups flow into as many columns as the block's own width holds (CSS multi-column, each column at least 15rem,
 * so one column at 24rem and two from about 31.5rem); a group never breaks across columns. Bottom padding instead of
 * a margin between groups, so a column never starts with a gap.
 */
const GROUPS_CLASS = 'columns-[15rem] gap-x-6';

/** The read-only character stats of a variant: only the stated numbers, grouped, with where they came from. */
export function StatsDisplay({ stats }: { readonly stats: BuildStats }) {
  const groups = statedGroups(stats.values);
  return (
    <div>
      <div className={GROUPS_CLASS}>
        {groups.map(({ group, stats: rows }) => (
          <div key={group.id} className="min-w-0 break-inside-avoid pb-3">
            <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {statGroupTitle(group, stats.difficulty)}
            </h3>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-sm">
              {rows.map(({ stat, text }) => (
                <div key={stat.key} className="contents">
                  <dt className="min-w-0 text-muted-foreground">
                    <span className="block truncate">{stat.label}</span>
                    {stat.key === 'ar' && stats.arSkill !== undefined && (
                      <span className="block truncate text-xs">with {stats.arSkill}, main hand</span>
                    )}
                  </dt>
                  <dd className="text-right font-medium tabular-nums">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <div className="space-y-1 border-t pt-2 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{statsProvenance(stats)}</p>
        <p>{statsNote(stats)}</p>
      </div>
    </div>
  );
}
