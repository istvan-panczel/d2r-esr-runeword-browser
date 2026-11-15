import { Badge } from '@/components/ui/badge';
import { SkillNameLink } from '@/features/skills/components/SkillLink';
import { useSkillRefIndex } from '@/features/skills/hooks/useSkillRefIndex';
import { cn } from '@/lib/utils';
import type { HelpEntry } from '../engine/helpEntries';
import { HelpRichText } from './HelpRichText';

const STATUS_CLASS = {
  open: 'border-amber-500/50 text-amber-700 dark:text-amber-300',
  'partly answered': 'border-sky-500/50 text-sky-700 dark:text-sky-300',
} as const;

/** One open item: title, status, the skills it is about, its fields and the details for data folks (folded) */
export function HelpEntryCard({ entry }: { readonly entry: HelpEntry }) {
  const skillIndex = useSkillRefIndex();
  return (
    <article id={entry.id} className="scroll-mt-20 space-y-2 rounded-lg border bg-card p-3 text-sm shadow-sm sm:p-4">
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="min-w-0 font-semibold break-words">{entry.title}</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {entry.statusNote !== undefined && <span className="text-xs text-muted-foreground">{entry.statusNote}</span>}
          <Badge variant="outline" className={cn('capitalize', STATUS_CLASS[entry.status])}>
            {entry.status}
          </Badge>
        </div>
      </header>
      {(entry.skillsLine !== undefined || (entry.skillIds?.length ?? 0) > 0) && (
        <p className="text-xs">
          <span className="text-muted-foreground">Skills: </span>
          {entry.skillsLine !== undefined ? (
            <HelpRichText text={entry.skillsLine} />
          ) : (
            (entry.skillIds ?? []).map((id, index) => (
              <span key={id}>
                {index > 0 && ', '}
                <SkillNameLink id={id} focusable>
                  {skillIndex?.byId.get(id)?.name ?? id}
                </SkillNameLink>
              </span>
            ))
          )}
        </p>
      )}
      <dl className="space-y-1.5">
        {entry.fields.map((field) => (
          <div key={field.label}>
            <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
            <dd className="break-words">
              <HelpRichText text={field.text} />
            </dd>
          </div>
        ))}
      </dl>
      {entry.details.length > 0 && (
        <details className="group text-xs">
          <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Details for data folks</summary>
          <ul className="mt-1.5 space-y-1 border-l pl-3">
            {entry.details.map((line) => (
              <li key={line} className="break-words">
                <HelpRichText text={line} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
