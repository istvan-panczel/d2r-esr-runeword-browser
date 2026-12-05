import { useState } from 'react';
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SectionHeader } from '@/components/SectionHeader';
import { charmChips, type CharmChip } from '../utils/charms';

const TOGGLE_CLASS =
  'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none';
const CHIP_CLASS = 'max-w-full whitespace-normal break-words text-left';

/** Every charm as a name line plus a stats line (a name-only charm stays a badge): the Full gear view's list. */
function CharmList({ chips }: { readonly chips: readonly CharmChip[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) =>
        chip.stats === null ? (
          <Badge key={chip.key} variant="secondary">
            {chip.line}
          </Badge>
        ) : (
          <div key={chip.key} className="w-full min-w-0 text-sm">
            <div className="font-medium break-words">{chip.name}</div>
            <div className="text-muted-foreground break-words">{chip.stats}</div>
          </div>
        )
      )}
    </div>
  );
}

/** A charm with stats as a chip button that opens them in a popover. */
function CharmChipButton({ chip, stats }: { readonly chip: CharmChip; readonly stats: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Badge asChild variant="outline" className={`${CHIP_CLASS} cursor-pointer hover:bg-accent data-[state=open]:bg-accent`}>
          <button type="button" title={chip.line}>
            {chip.name}
          </button>
        </Badge>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3 text-sm">
        <p className="font-medium break-words">{chip.name}</p>
        <p className="text-muted-foreground break-words">{stats}</p>
      </PopoverContent>
    </Popover>
  );
}

interface BuildCharmsProps {
  /** The variant's charm lines (free text, "Name: stats") */
  readonly charms: readonly string[];
  /** Compact gear view: name chips that open their stats, with a toggle to list every charm's stats */
  readonly compact: boolean;
}

/**
 * The Charms section of the build page's Player tab. Full gear view: each charm as a name line plus a stats line.
 * Compact gear view: a wrap of name chips (a chip with stats opens them; a name-only charm is a plain badge) and a
 * "Show all stats" toggle that expands to the full list.
 */
export function BuildCharms({ charms, compact }: BuildCharmsProps) {
  const [expanded, setExpanded] = useState(false);
  const chips = charmChips(charms);
  const withStats = chips.some((chip) => chip.stats !== null);
  const showList = !compact || expanded;
  return (
    <section>
      <SectionHeader
        title="Charms"
        count={compact ? chips.length : undefined}
        action={
          compact && withStats ? (
            <button
              type="button"
              aria-expanded={expanded}
              className={TOGGLE_CLASS}
              onClick={() => {
                setExpanded((value) => !value);
              }}
            >
              {expanded ? <ChevronsDownUp className="size-3" aria-hidden /> : <ChevronsUpDown className="size-3" aria-hidden />}
              {expanded ? 'Hide stats' : 'Show all stats'}
            </button>
          ) : undefined
        }
      />
      {showList ? (
        <CharmList chips={chips} />
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label="Charms">
          {chips.map((chip) => (
            <li key={chip.key} className="flex max-w-full">
              {chip.stats === null ? (
                <Badge variant="secondary" className={CHIP_CLASS}>
                  {chip.line}
                </Badge>
              ) : (
                <CharmChipButton chip={chip} stats={chip.stats} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
