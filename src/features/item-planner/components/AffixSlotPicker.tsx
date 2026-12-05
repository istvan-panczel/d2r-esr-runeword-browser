import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Affix } from '@/features/game-data/engine/schema';
import { formatAffixLevel } from '@/features/game-data/utils/filterAffixes';
import { CLASS_NAMES } from '@/features/skills/utils/skillRefs';
import { STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import { affixBlockText } from '../engine/plannerLegality';
import {
  AFFIX_PICKER_PAGE_SIZE,
  affixPickerList,
  affixTitle,
  type AffixPickerEntry,
  type AffixPickerSource,
} from '../engine/plannerAffixList';

const ADD_TITLES: Readonly<Record<Affix['kind'], string>> = { p: 'Add a prefix', s: 'Add a suffix', a: 'Pick the automatic modifier' };

interface AffixSlotPickerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly kind: Affix['kind'];
  /** The name of the affix being replaced; undefined when adding */
  readonly replacing?: string;
  readonly source: AffixPickerSource;
  readonly onPick: (id: number) => void;
  /** Where focus goes when the dialog closes (Radix `onCloseAutoFocus`; preventDefault to place it yourself) */
  readonly onCloseAutoFocus?: (event: Event) => void;
}

/**
 * The affix list of one slot in a dialog: search, the affixes that can roll first, blocked ones greyed out with their
 * reasons, the affixes for other item types behind a toggle, a capped list with "Show more".
 */
export function AffixSlotPicker({ open, onOpenChange, kind, replacing, source, onPick, onCloseAutoFocus }: AffixSlotPickerProps) {
  const replaceTitle = kind === 'a' ? 'Replace the automatic modifier' : `Replace ${replacing ?? ''}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 sm:max-w-2xl" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{replacing === undefined ? ADD_TITLES[kind] : replaceTitle}</DialogTitle>
          <DialogDescription>
            Affix level {source.alvl}. Ranges show what each affix can roll; you set the roll after picking.
          </DialogDescription>
        </DialogHeader>
        {/* Re-mounted per opening: the search and the page start fresh */}
        {open && <PickerBody kind={kind} source={source} onPick={onPick} />}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({ kind, source, onPick }: Pick<AffixSlotPickerProps, 'kind' | 'source' | 'onPick'>) {
  const [query, setQuery] = useState('');
  const [showOtherTypes, setShowOtherTypes] = useState(false);
  const [visible, setVisible] = useState(AFFIX_PICKER_PAGE_SIZE);
  const list = affixPickerList(source.entries, { query, showOtherTypes });
  const shown = list.entries.slice(0, visible);
  const otherTypesLabel = kind === 'a' ? "Show other bases' automatic modifiers" : 'Show affixes for other item types';

  return (
    <>
      <div className="space-y-2">
        <Input
          autoFocus
          type="search"
          placeholder="Search name or stat…"
          aria-label="Search affixes"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setVisible(AFFIX_PICKER_PAGE_SIZE);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {list.selectableCount} can roll here
            {list.entries.length > list.selectableCount && `, ${String(list.entries.length - list.selectableCount)} cannot`}
          </span>
          <label className="flex cursor-pointer items-center gap-1.5">
            <Checkbox
              checked={showOtherTypes}
              onCheckedChange={(checked) => {
                setShowOtherTypes(checked === true);
              }}
            />
            <span>
              {otherTypesLabel}
              {!showOtherTypes && list.hiddenOtherTypes > 0 && ` (${String(list.hiddenOtherTypes)})`}
            </span>
          </label>
        </div>
      </div>
      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No affixes match.</p>
        ) : (
          <ul className="space-y-1.5">
            {shown.map((entry) => (
              <li key={entry.status.affix.id}>
                <PickerRow
                  entry={entry}
                  alvl={source.alvl}
                  onPick={() => {
                    onPick(entry.status.affix.id);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        {visible < list.entries.length && (
          <div className="mt-3 flex justify-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setVisible((count) => count + AFFIX_PICKER_PAGE_SIZE);
              }}
            >
              Show more ({list.entries.length - visible} remaining)
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function PickerRow({ entry, alvl, onPick }: { readonly entry: AffixPickerEntry; readonly alvl: number; readonly onPick: () => void }) {
  const { affix, reasons } = entry.status;
  const facts = [
    formatAffixLevel(affix),
    `required level ${String(affix.reqLvl)}`,
    affix.cls !== null && `${CLASS_NAMES[affix.cls]} items only`,
  ].filter(Boolean);
  return (
    // Blocked rows stay focusable (aria-disabled, no action) so keyboard and screen reader users reach their reasons
    <button
      type="button"
      aria-disabled={!entry.selectable}
      onClick={() => {
        if (entry.selectable) onPick();
      }}
      className={cn(
        'w-full rounded-md border px-3 py-2 text-left text-sm transition-colors',
        entry.selectable ? 'hover:border-primary/60 hover:bg-accent' : 'cursor-not-allowed bg-muted/30',
        entry.current && 'border-primary/60'
      )}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className={cn('font-medium', !entry.selectable && !entry.current && 'text-muted-foreground')}>
          {affixTitle(affix)}
          {entry.current && <span className="ml-2 text-xs font-normal text-muted-foreground">current</span>}
          {entry.onItem && <span className="ml-2 text-xs font-normal text-muted-foreground">already on the item</span>}
        </span>
        <span className="text-xs text-muted-foreground">{facts.join(' · ')}</span>
      </span>
      <span className={cn('mt-0.5 block', entry.selectable || entry.current ? STAT_LINE_CLASS : 'text-muted-foreground')}>
        {affix.text.map((line, index) => (
          <span key={`${String(index)}:${line}`} className="block">
            {line}
          </span>
        ))}
      </span>
      {reasons.length > 0 && (
        <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
          {reasons.map((reason) => affixBlockText(reason, { kind: affix.kind, affix, alvl })).join(' · ')}
        </span>
      )}
    </button>
  );
}
