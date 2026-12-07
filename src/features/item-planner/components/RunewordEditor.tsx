import { useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { BaseItem } from '@/features/game-data/engine/schema';
import { STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedItem } from '../model/plannedItem';
import type { PlannedItemView } from '../engine/plannerItemText';
import { runewordBlockText } from '../engine/plannerRuneword';
import { isQuiverBase, plannerSocketCapByLevel } from '../engine/plannerSockets';
import {
  RUNEWORD_PICKER_PAGE_SIZE,
  runeRecipe,
  runewordPickerList,
  runewordPickerSource,
  type RunewordPickerEntry,
  type RunewordPickerSource,
} from '../engine/plannerRunewordList';
import type { PlannerData } from '../hooks/usePlannerData';
import { AffixRollInputs } from './AffixRollInputs';
import { POWER_OVERWHELMING, PERK_LEADS } from '@/features/builds/utils/crafts';
import { PerkNote } from './PerkNote';

interface RunewordEditorProps {
  readonly item: PlannedItem;
  readonly base: BaseItem;
  readonly data: PlannerData;
  readonly view: PlannedItemView;
  readonly onPick: (key: string, row: number) => void;
  readonly onRemove: () => void;
  readonly onRoll: (mod: number, value: number) => void;
  /** The crafter's element id prefix (ItemCrafter `idPrefix`) */
  readonly idPrefix?: string;
}

/**
 * The Runeword section of a magic item (Power Overwhelming): what it is, the perk, the picked runeword with a roll
 * input per rollable mod, Replace and Remove, and the picker dialog.
 */
export function RunewordEditor({ item, base, data, view, onPick, onRemove, onRoll, idPrefix = 'planner' }: RunewordEditorProps) {
  const [open, setOpen] = useState(false);
  const pickRef = useRef<HTMLButtonElement>(null);
  const replaceRef = useRef<HTMLButtonElement>(null);
  /** Remove was pressed: focus "Pick a runeword" once it is back (the pressed button is gone) */
  const focusPick = useRef(false);
  const runeword = view.runeword;
  useEffect(() => {
    if (!focusPick.current || pickRef.current === null) return;
    focusPick.current = false;
    pickRef.current.focus();
  });
  const source = open ? runewordPickerSource(item, base, data) : null;
  const jewels = runeword?.jewels ?? 0;

  return (
    <>
      <p className="text-xs text-muted-foreground">
        A runeword can be made in a magic item: the item keeps its own modifiers and gains the runeword&apos;s. Picking one sets the sockets
        and fills them with its runes. Gem recipes (gemwords) cannot be made this way.
      </p>
      <PerkNote lead={PERK_LEADS.powerOverwhelming} perk={POWER_OVERWHELMING} className="text-xs" />
      {isQuiverBase(base) && (
        <p className="text-xs text-muted-foreground">
          Whether a magic quiver can hold a runeword this way is not verified: the perk lets you create runewords in magic items, but its
          socketing line names magic weapons and armor, and a quiver&apos;s socket comes from the cube.
        </p>
      )}
      {runeword === null ? (
        <Button
          ref={pickRef}
          variant="outline"
          size="sm"
          className="w-full justify-start border-dashed text-muted-foreground"
          onClick={() => {
            setOpen(true);
          }}
        >
          <Plus className="size-4" />
          Pick a runeword
        </Button>
      ) : (
        <div className={cn('space-y-2 rounded-md border px-3 py-2 text-sm', runeword.status !== 'ok' && 'border-amber-500/50')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="font-medium">{runeword.name}</span>
              {runeword.status === 'ok' && (
                <span className="ml-2 text-xs text-muted-foreground">
                  {runeRecipe(runeword.runeNames)} · {view.sockets} sockets
                </span>
              )}
            </span>
            <span className="flex items-center gap-1">
              <Button
                ref={replaceRef}
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  setOpen(true);
                }}
              >
                <RefreshCw className="size-3.5" />
                Replace
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`Remove the runeword ${runeword.name}`}
                onClick={() => {
                  focusPick.current = true;
                  onRemove();
                }}
              >
                <X className="size-4" />
              </Button>
            </span>
          </div>
          {runeword.status === 'ok' ? (
            <AffixRollInputs
              mods={runeword.mods}
              rolls={runeword.rolls}
              itemText={data.itemText}
              idPrefix={`${idPrefix}-runeword-${item.base}`}
              onRoll={onRoll}
            />
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {runeword.status === 'outdated'
                ? 'Outdated runeword: no longer in the game data. Its stats are left out.'
                : 'No recipe of this runeword fits the item as it is now. Its stats are left out.'}
            </p>
          )}
          {jewels > 0 && (
            <p className="text-xs text-muted-foreground">
              Its recipe takes {jewels === 1 ? 'a jewel' : `${String(jewels)} jewels`} too: add {jewels === 1 ? 'it' : 'them'} in the
              Sockets section above.
            </p>
          )}
        </div>
      )}
      {source !== null && (
        <RunewordPicker
          open={open}
          onOpenChange={setOpen}
          replacing={runeword?.name}
          source={source}
          base={base}
          ilvl={item.ilvl}
          onPick={(key, row) => {
            onPick(key, row);
            setOpen(false);
          }}
          // The button that opened it may be gone ("Pick a runeword" becomes the picked one's Replace)
          returnFocus={() => replaceRef.current ?? pickRef.current}
        />
      )}
    </>
  );
}

interface RunewordPickerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly replacing?: string;
  readonly source: RunewordPickerSource;
  readonly base: BaseItem;
  readonly ilvl: number;
  readonly onPick: (key: string, row: number) => void;
  readonly returnFocus: () => HTMLElement | null;
}

/** The runewords a magic item can take, in a dialog (the affix picker's look and rules for blocked entries). */
function RunewordPicker({ open, onOpenChange, replacing, source, base, ilvl, onPick, returnFocus }: RunewordPickerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[90vh] flex-col gap-3 sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          const target = returnFocus();
          if (target === null) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{replacing === undefined ? 'Pick a runeword' : `Replace ${replacing}`}</DialogTitle>
          <DialogDescription>
            {base.name} can have up to {source.cap} socket{source.cap === 1 ? '' : 's'}
            {plannerSocketCapByLevel(base) ? ` at item level ${String(ilvl)}` : ''}. You set the rolls after picking.
          </DialogDescription>
        </DialogHeader>
        {open && <PickerBody source={source} base={base} ilvl={ilvl} onPick={onPick} />}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({ source, base, ilvl, onPick }: Pick<RunewordPickerProps, 'source' | 'base' | 'ilvl' | 'onPick'>) {
  const [query, setQuery] = useState('');
  const [showOtherTypes, setShowOtherTypes] = useState(false);
  const [visible, setVisible] = useState(RUNEWORD_PICKER_PAGE_SIZE);
  const list = runewordPickerList(source.entries, { query, showOtherTypes });
  const shown = list.entries.slice(0, visible);
  return (
    <>
      <div className="space-y-2">
        <Input
          autoFocus
          type="search"
          placeholder="Search name, rune or stat…"
          aria-label="Search runewords"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setVisible(RUNEWORD_PICKER_PAGE_SIZE);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {list.selectableCount} can be made here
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
              Show runewords for other item types
              {!showOtherTypes && list.hiddenOtherTypes > 0 && ` (${String(list.hiddenOtherTypes)})`}
            </span>
          </label>
        </div>
      </div>
      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No runewords match.</p>
        ) : (
          <ul className="space-y-1.5">
            {shown.map((entry) => (
              <li key={`${entry.runeword.key}:${String(entry.rowIndex)}`}>
                <PickerRow
                  entry={entry}
                  reasonText={(reason) =>
                    runewordBlockText(reason, { base, ilvl, row: entry.row, cap: source.cap, fromAffix: source.fromAffix })
                  }
                  onPick={() => {
                    onPick(entry.runeword.key, entry.rowIndex);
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
                setVisible((count) => count + RUNEWORD_PICKER_PAGE_SIZE);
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

function PickerRow({
  entry,
  reasonText,
  onPick,
}: {
  readonly entry: RunewordPickerEntry;
  readonly reasonText: (reason: RunewordPickerEntry['reasons'][number]) => string;
  readonly onPick: () => void;
}) {
  const { row } = entry;
  const facts = [
    `${String(row.sockets)} socket${row.sockets === 1 ? '' : 's'}`,
    row.jewels > 0 && `${String(row.jewels)} jewel${row.jewels === 1 ? '' : 's'}`,
    `required level ${String(row.reqLvl)}`,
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
          {entry.runeword.name}
          <span className="ml-2 text-xs font-normal text-muted-foreground">{runeRecipe(entry.runes)}</span>
          {entry.current && <span className="ml-2 text-xs font-normal text-muted-foreground">current</span>}
        </span>
        <span className="text-xs text-muted-foreground">{facts.join(' · ')}</span>
      </span>
      <span className={cn('mt-0.5 block', entry.selectable || entry.current ? STAT_LINE_CLASS : 'text-muted-foreground')}>
        {row.text.map((line, index) => (
          <span key={`${String(index)}:${line}`} className="block">
            {line}
          </span>
        ))}
      </span>
      {entry.reasons.length > 0 && (
        <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">{entry.reasons.map(reasonText).join(' · ')}</span>
      )}
    </button>
  );
}
