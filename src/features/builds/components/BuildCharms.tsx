import { SectionHeader } from '@/components/SectionHeader';
import { charmRows } from '../utils/charms';

/*
 * Columns follow the Charms block's own width (a container query, so it works under the gear in any page width): one
 * column on a phone, then 2, 3 and 4 columns of at least about 15rem each. CSS multi-column rather than a grid, so a
 * short charm does not leave a gap beside a long one; a charm never breaks across columns, and bottom padding instead
 * of a margin keeps a column from starting with a gap.
 */
const COLUMNS_CLASS = 'columns-1 gap-x-6 text-sm @lg/charms:columns-2 @3xl/charms:columns-3 @5xl/charms:columns-4';

/**
 * The Charms section of the build page's Player tab, under the gear: every charm's name with its stats line under it
 * (a name-only charm is just its name), always visible, in 1 to 4 columns.
 */
export function BuildCharms({ charms }: { readonly charms: readonly string[] }) {
  const rows = charmRows(charms);
  return (
    <section aria-labelledby="variant-charms-title" className="@container/charms">
      <SectionHeader id="variant-charms-title" title="Charms" count={rows.length} />
      <ul className={COLUMNS_CLASS}>
        {rows.map((row) => (
          <li key={row.key} className="min-w-0 break-inside-avoid pb-3">
            <div className="font-medium break-words">{row.name}</div>
            {row.stats !== null && <div className="text-muted-foreground break-words">{row.stats}</div>}
          </li>
        ))}
      </ul>
    </section>
  );
}
