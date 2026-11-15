import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { SUBTAB_ACTIVE, SUBTAB_BASE, SUBTAB_INACTIVE } from '@/core/components/navTabClasses';
import { tabAfterKey } from '@/features/character/engine/characterTabs';
import { cn } from '@/lib/utils';
import { HELP_TAB_PANEL_ID, HELP_TABS, helpTabId, type HelpTab } from '../engine/helpTabs';

interface HelpTabBarProps {
  readonly tab: HelpTab;
  readonly onChange: (tab: HelpTab) => void;
  /** Items per tab (the matches while searching); a tab without a known count shows none */
  readonly counts: Partial<Record<HelpTab, number>>;
}

/** Room left to scroll before the row's right edge counts as reached (px) */
const END_SLACK = 4;

/**
 * The page's tabs (`role="tablist"`): they wrap from `md` up; on phones one row that scrolls sideways, with a fade on
 * the right edge while more tabs are hidden there. Keyboard: one Tab stop (the selected tab), the arrow keys and Home /
 * End move to and open another tab (roving tabindex), like My Character. Each tab's name says its count ("Skill
 * facts, 43 items").
 */
export function HelpTabBar({ tab, onChange, counts }: HelpTabBarProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [moreRight, setMoreRight] = useState(false);
  const measure = () => {
    const row = rowRef.current;
    if (row !== null) setMoreRight(row.scrollLeft + row.clientWidth < row.scrollWidth - END_SLACK);
  };
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = HELP_TABS.findIndex((item) => item.id === tab);
    const next = tabAfterKey(current, event.key, HELP_TABS.length);
    const target = next === null ? undefined : HELP_TABS.at(next);
    if (target === undefined) return;
    event.preventDefault();
    onChange(target.id);
    document.getElementById(helpTabId(target.id))?.focus();
  };
  return (
    <div className="relative">
      <div
        ref={rowRef}
        role="tablist"
        aria-label="Help topics"
        className="-m-1 flex gap-1 overflow-x-auto p-1 md:flex-wrap md:overflow-visible"
        onKeyDown={onKeyDown}
        onScroll={measure}
      >
        {HELP_TABS.map((item) => {
          const count = counts[item.id];
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              id={helpTabId(item.id)}
              role="tab"
              aria-selected={selected}
              aria-controls={HELP_TAB_PANEL_ID}
              tabIndex={selected ? 0 : -1}
              className={cn(SUBTAB_BASE, 'shrink-0 whitespace-nowrap', selected ? SUBTAB_ACTIVE : SUBTAB_INACTIVE)}
              onClick={() => {
                onChange(item.id);
              }}
            >
              {item.label}
              {count !== undefined && (
                <>
                  <span className="sr-only">, {count === 1 ? '1 item' : `${String(count)} items`}</span>
                  <span aria-hidden className={cn('ml-1.5 text-xs', selected ? 'opacity-80' : 'opacity-70')}>
                    {count}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
      {moreRight && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-card to-transparent md:hidden"
        />
      )}
    </div>
  );
}
