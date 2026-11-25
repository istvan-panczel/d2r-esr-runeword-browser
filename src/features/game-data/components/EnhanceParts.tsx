import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { SearchHelpButton } from '@/components/SearchHelpButton';
import { cn } from '@/lib/utils';
import type { EnhancePageDiff } from '../engine/schema';
import { SkillRefText } from '@/features/skills/components/SkillRefText';
import type { SkillRefHints, SkillRefItem } from '@/features/skills/utils/skillRefs';

export interface PillOption {
  readonly value: string;
  readonly label: string;
  /** Shown after the label, e.g. the outcome count */
  readonly count?: number;
}

interface PillsProps {
  readonly options: readonly PillOption[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
}

/** A row of pill buttons (one selected), wrapping on narrow screens */
export function Pills({ options, value, onChange, label }: PillsProps) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => {
              onChange(option.value);
            }}
            className={cn(
              'rounded-full border px-3 py-1 text-sm transition-colors',
              active ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn('ml-1.5 text-xs', active ? 'opacity-80' : 'opacity-70')}>{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface EnhanceSearchProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onClear: () => void;
  readonly placeholder: string;
  /** Text before the exact-phrase hint (default "Search the bonus text;") */
  readonly hint?: string;
  /** Input id, for a page with more than one search box (default `enhance-search`) */
  readonly id?: string;
  /** Screen-reader label of the input (default "Search") */
  readonly label?: string;
  /** The help popover's examples and extra sections (default: the generic search help) */
  readonly help?: { readonly examples?: readonly { readonly query: string; readonly description: string }[]; readonly notes?: ReactNode };
}

export function EnhanceSearch({
  value,
  onChange,
  onClear,
  placeholder,
  hint = 'Search the bonus text;',
  id = 'enhance-search',
  label = 'Search',
  help,
}: EnhanceSearchProps) {
  return (
    <div className="w-full max-w-md space-y-1">
      <div className="flex items-center gap-1">
        <p className="text-xs text-muted-foreground">
          {hint} <code className="rounded bg-muted px-1">"exact phrases"</code>
        </p>
        <SearchHelpButton examples={help?.examples}>{help?.notes}</SearchHelpButton>
      </div>
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <InputGroup>
        <InputGroupInput
          id={id}
          type="text"
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {value && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton variant="ghost" size="icon-xs" onClick={onClear} aria-label={`Clear ${label.toLowerCase()}`}>
              <X className="size-4" />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    </div>
  );
}

/** Rendered stat lines in the item-text colour */
interface BonusLinesProps {
  readonly lines: readonly string[];
  readonly className?: string;
  /** The item the lines belong to (its skill lines link to the skill it grants); omit when unknown */
  readonly skillItem?: SkillRefItem;
  /** The exact skills the lines' properties name (an enhance outcome's mods, `enhanceSkillHints`); omit when unknown */
  readonly hints?: SkillRefHints;
}

/** Item bonus lines; skill names in them peek at the skill (SkillRefText) */
export function BonusLines({ lines, className, skillItem, hints }: BonusLinesProps) {
  return (
    <ul className={cn('space-y-0.5 text-blue-700 dark:text-blue-400', className)}>
      {lines.map((line, index) => (
        // Lines can repeat; the index keeps keys unique
        <li key={`${String(index)}-${line}`}>
          <SkillRefText line={line} item={skillItem} hints={hints} />
        </li>
      ))}
    </ul>
  );
}

/** "computed from the recipe rows" rate with a dotted underline */
export function ComputedRate({ children }: { readonly children: React.ReactNode }) {
  return (
    <span title="Computed from the recipe rows" className="cursor-help underline decoration-dotted underline-offset-2">
      {children}
    </span>
  );
}

export function NoMatches() {
  return <p className="py-6 text-center text-sm text-muted-foreground">Nothing matches the search.</p>;
}

const PAGE_DIFF_NOTE = 'rounded-md border border-amber-600/40 bg-amber-500/10 px-2 py-1 text-xs';

/** On a row: where the official page reads differently (the row shows the game files) */
export function RowPageDiffs({ diffs }: { readonly diffs: readonly EnhancePageDiff[] }) {
  return diffs.map((diff) => (
    <p key={diff.subject} className={PAGE_DIFF_NOTE}>
      The official page reads differently: &ldquo;{diff.page}&rdquo;. The game files: &ldquo;{diff.files}&rdquo;.
    </p>
  ));
}

/** Under a tab: every place where its official page reads differently */
export function PageDiffList({ diffs }: { readonly diffs: readonly EnhancePageDiff[] }) {
  if (diffs.length === 0) return null;
  return (
    <section aria-labelledby="enhance-page-diffs" className="space-y-2 text-sm">
      <h2 id="enhance-page-diffs" className="font-semibold">
        Official page differs
      </h2>
      <p className="text-muted-foreground">Where the official page reads differently, this page follows the game files.</p>
      <ul className="list-disc space-y-1 pl-5">
        {diffs.map((diff) => (
          <li key={diff.subject}>
            {diff.subject}: the files say &ldquo;{diff.files}&rdquo;, the page &ldquo;{diff.page}&rdquo;.
          </li>
        ))}
      </ul>
    </section>
  );
}
