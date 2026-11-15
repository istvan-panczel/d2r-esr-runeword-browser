import type { ReactNode } from 'react';

interface SkillTreesLayoutProps {
  /** The trees (`SkillClassTrees`), or what replaces them (the Skills page's search results and item skills) */
  readonly children: ReactNode;
  /** The skill detail card: a sticky right column from `lg`, under the trees below that; null while nothing is selected */
  readonly aside: ReactNode | null;
  /** Shown in the right column at `lg` while nothing is selected */
  readonly placeholder: string;
}

/**
 * The two-column skill tree layout shared by the Skills page, the builds pages and My Character. The trees keep about
 * their natural width (three 3 × 6 tab grids: at most 51rem, 56rem on pages from 1536 px; between `lg` and a 1280 px
 * page they shrink first, down to the card's 22rem minimum) and the detail card takes the rest of the row, so it grows
 * with the Page width setting (Standard / Wide / Full). The card lays its content out in columns when it is wide
 * (`@…/skillcard` container queries, see `SkillDetailCard`). Below `lg` the card follows the trees.
 */
export function SkillTreesLayout({ children, aside, placeholder }: SkillTreesLayoutProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,51rem)_minmax(22rem,1fr)] lg:items-start @8xl/page:grid-cols-[minmax(0,56rem)_minmax(22rem,1fr)]">
      <div className="min-w-0 space-y-4">{children}</div>
      <aside className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
        {aside ?? <p className="hidden rounded-lg border border-dashed p-4 text-sm text-muted-foreground lg:block">{placeholder}</p>}
      </aside>
    </div>
  );
}
