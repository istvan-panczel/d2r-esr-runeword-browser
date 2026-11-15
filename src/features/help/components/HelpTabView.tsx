import { useId } from 'react';
import { SectionHeader } from '@/components/SectionHeader';
import type { HelpEntryGroup, HelpTabView as HelpTabViewModel } from '../engine/helpEntries';
import { HelpEntryCard } from './HelpEntryCard';
import { HelpRichText } from './HelpRichText';

function HelpGroup({ group }: { readonly group: HelpEntryGroup }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <SectionHeader id={headingId} title={group.title} count={group.entries.length} className="mb-0" />
      {group.intro.map((line) => (
        <p key={line} className="text-sm text-muted-foreground">
          <HelpRichText text={line} />
        </p>
      ))}
      <div className="grid gap-3 lg:grid-cols-2 @8xl/page:grid-cols-3">
        {group.entries.map((entry) => (
          <HelpEntryCard key={entry.id} entry={entry} />
        ))}
      </div>
    </section>
  );
}

/** A tab's intro and its groups of items; a note when the search matches nothing here */
export function HelpTabView({ view, searching }: { readonly view: HelpTabViewModel; readonly searching: boolean }) {
  return (
    <div className="space-y-6">
      {view.intro.map((line) => (
        <p key={line} className="max-w-4xl text-sm">
          <HelpRichText text={line} />
        </p>
      ))}
      {view.groups.length === 0 && (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {searching ? 'Nothing on this tab matches the search.' : 'Nothing open here right now.'}
        </p>
      )}
      {view.groups.map((group) => (
        <HelpGroup key={group.title} group={group} />
      ))}
    </div>
  );
}
