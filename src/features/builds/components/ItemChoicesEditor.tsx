import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ChevronsUpDown, Pencil, Plus, Sparkles, X } from 'lucide-react';
import { ListCapNote } from '@/components/ListCapNote';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { BaseItem, TxtRunewordRow } from '@/features/game-data/engine/schema';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import { capList } from '@/lib/listCap';
import { cn } from '@/lib/utils';
import {
  ITEM_CHOICE_MAX_LENGTH,
  supportsSocketed,
  type EquipmentSlot,
  type ItemRef,
  type RunewordBaseChoice,
  type RunewordItemRef,
  type SocketableItemRef,
  type WeaponSwapSlot,
} from '../buildData';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { useRunewordBases } from '../hooks/useRunewordBases';
import { useSocketFillerCatalog } from '../hooks/useSocketFillerCatalog';
import { withBase, withSocketed } from '../utils/itemChoices';
import { magicBaseOffer, magicBaseRemovedMessage, withMagicBase } from '../utils/magicBaseChoice';
import { plannedItemName } from '../utils/plannedItems';
import { baseSummary, rowsForBase } from '../utils/runewordBases';
import { slotSocketCap } from '../utils/sockets';
import { PlannedItemDialog } from './PlannedItemDialog';

/** Nothing is virtualised: a long base list shows its first 60 matches and a last "type to narrow" row */
const MAX_BASE_RESULTS = 60;

interface ItemChoicesEditorProps {
  readonly item: ItemRef;
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  /** The item's base when known (crafts `itemBase`): a quiver carries one socket filler, not the slot family's cap */
  readonly base?: BaseItem;
  readonly onChange: (ref: ItemRef) => void;
  readonly disabled?: boolean;
}

/**
 * The author's choices for an equipped item, under its slot picker: the base of a runeword, the magic item it is made
 * in (`magicBase`, the Archaeologist perk Power Overwhelming) and the socket fillers (runeword jewel sockets, or up to
 * the slot family's cap for uniques / mythicals / set items). Nothing for gemwords and freetext.
 */
export function ItemChoicesEditor({ item, slot, base, onChange, disabled }: ItemChoicesEditorProps) {
  if (item.type === 'runeword') return <RunewordChoicesEditor item={item} slot={slot} onChange={onChange} disabled={disabled} />;
  if (!supportsSocketed(item)) return null;
  return <SocketedEditor item={item} cap={slotSocketCap(slot, base)} onChange={onChange} disabled={disabled} />;
}

function RunewordChoicesEditor({
  item,
  slot,
  onChange,
  disabled,
}: {
  readonly item: RunewordItemRef;
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  readonly onChange: (ref: ItemRef) => void;
  readonly disabled?: boolean;
}) {
  const state = useRunewordBases(item, slot);
  if (state.status === 'loading') return null;

  const setBase = (base: RunewordBaseChoice | undefined) => {
    const next = withBase(item, base);
    onChange(next);
    // A magic base is planned on the base: another base drops it (the validator would anyway)
    const message = magicBaseRemovedMessage(item, next);
    if (message !== null) toast.info(message);
  };
  // The runeword's rows the chosen base can hold (none known: the bundles failed or the recipe is not matched)
  const baseRows = state.status === 'ready' && state.chosenBase !== undefined ? rowsForBase(state.rows, state.chosenBase) : [];
  // The magic base goes with the Base row (hidden for a recipe without bases: charm runewords), or a stored base
  const showMagicBase = item.base !== undefined || (state.status === 'ready' && state.candidates.length > 0);

  return (
    <div className="flex flex-col gap-1.5">
      {state.status === 'unavailable' ? (
        <p className="text-xs text-muted-foreground">Bases unavailable{item.base !== undefined && ` (saved: ${item.base.name})`}</p>
      ) : (
        (state.candidates.length > 0 || item.base !== undefined) && (
          <BasePicker
            candidates={state.candidates}
            typeNames={state.typeNames}
            unmatched={state.unmatched}
            currentLabel={
              item.base === undefined
                ? null
                : state.chosenBase !== undefined
                  ? baseSummary(state.chosenBase, state.typeNames)
                  : item.base.name
            }
            disabled={disabled}
            onSelect={setBase}
          />
        )
      )}
      {showMagicBase && <MagicBaseControl item={item} slot={slot} rows={baseRows} disabled={disabled} onChange={onChange} />}
      {(state.jewelSockets > 0 || (item.socketed?.length ?? 0) > 0) && (
        <SocketedEditor item={item} cap={state.jewelSockets} label="Jewel sockets" onChange={onChange} disabled={disabled} />
      )}
    </div>
  );
}

/**
 * The magic item the runeword is made in (`magicBase`): "Make it in a magic item…" opens the crafter on the runeword's
 * base (PlannedItemDialog's magic base mode); once set, its name with Edit and Remove. A base must be chosen first, and
 * a recipe whose rows for the base all have a gem cannot be made in a magic item (the perk excludes gems).
 */
function MagicBaseControl({
  item,
  slot,
  rows,
  disabled,
  onChange,
}: {
  readonly item: RunewordItemRef;
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  readonly rows: readonly TxtRunewordRow[];
  readonly disabled?: boolean;
  readonly onChange: (ref: ItemRef) => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const makeRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const { data } = usePlannedItemContext();
  const offer = magicBaseOffer(item, rows);
  const magicBase = item.magicBase;
  const label = <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">Magic base</span>;

  if (magicBase === undefined && offer !== 'ok') {
    return (
      <div className="flex items-start gap-2">
        {label}
        <p className="text-xs text-muted-foreground">
          {offer === 'no-base'
            ? 'Choose a base first to make it in a magic item.'
            : 'Its recipe has a gem: gem recipes cannot be made in a magic item.'}
        </p>
      </div>
    );
  }

  const name =
    magicBase === undefined
      ? null
      : data.status === 'ready'
        ? plannedItemName(magicBase, data.data)
        : `Magic ${item.base?.name ?? magicBase.base}`;

  return (
    <div className="flex items-center gap-2">
      {label}
      {name === null ? (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <Button
            ref={makeRef}
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 text-xs"
            disabled={disabled}
            onClick={() => {
              setDialogOpen(true);
            }}
          >
            <Sparkles className="size-3.5" />
            Make it in a magic item…
          </Button>
          <span className="text-xs text-muted-foreground">Needs Archaeologist: Power Overwhelming</span>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <span className={cn('min-w-0 flex-1 text-xs font-medium break-words', KIND_NAME_CLASS.magic)}>{name}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-1.5 text-xs"
            disabled={disabled}
            ref={editRef}
            aria-label={`Edit the magic item: ${name}`}
            onClick={() => {
              setDialogOpen(true);
            }}
          >
            <Pencil className="size-3" />
            Edit
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-1.5 text-xs"
            disabled={disabled}
            aria-label={`Remove the magic item: ${name}`}
            onClick={() => {
              onChange(withMagicBase(item, undefined));
            }}
          >
            <X className="size-3" />
            Remove
          </Button>
        </div>
      )}
      {dialogOpen && item.base !== undefined && (
        <PlannedItemDialog
          slot={slot}
          initial={magicBase ?? null}
          magicBase={{ runeword: item.name, base: item.base, rows }}
          onConfirm={(planned) => {
            onChange(withMagicBase(item, planned));
          }}
          onClose={() => {
            setDialogOpen(false);
          }}
          returnFocus={() => editRef.current ?? makeRef.current}
        />
      )}
    </div>
  );
}

interface BasePickerProps {
  readonly candidates: readonly BaseItem[];
  readonly typeNames: ReadonlyMap<string, string>;
  readonly unmatched: boolean;
  /** Summary of the chosen base, or null when none is chosen */
  readonly currentLabel: string | null;
  readonly disabled?: boolean;
  readonly onSelect: (base: RunewordBaseChoice | undefined) => void;
}

function BasePicker({ candidates, typeNames, unmatched, currentLabel, disabled, onSelect }: BasePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = candidates.filter(
    (base) => q === '' || base.name.toLowerCase().includes(q) || (typeNames.get(base.type) ?? base.type).toLowerCase().includes(q)
  );
  const { shown, total } = capList(matches, MAX_BASE_RESULTS);

  const select = (base: RunewordBaseChoice | undefined) => {
    onSelect(base);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">Base</span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            className="h-8 min-w-0 flex-1 justify-between font-normal"
            aria-label="Runeword base"
          >
            <span className={cn('truncate text-xs', currentLabel === null && 'text-muted-foreground')}>
              {currentLabel ?? 'Choose base…'}
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(28rem,calc(100vw-2rem))] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Search bases..." value={query} onValueChange={setQuery} />
            {unmatched && (
              <p className="border-b px-3 py-2 text-xs text-muted-foreground">Recipe not matched to the game files: all bases shown.</p>
            )}
            <CommandList>
              {currentLabel !== null && (
                <CommandGroup>
                  <CommandItem
                    value="__no_base__"
                    onSelect={() => {
                      select(undefined);
                    }}
                  >
                    <X className="size-4" />
                    No base
                  </CommandItem>
                </CommandGroup>
              )}
              {shown.length === 0 && <div className="py-6 text-center text-sm text-muted-foreground">No matching base.</div>}
              {shown.length > 0 && (
                <CommandGroup>
                  {shown.map((base) => (
                    <CommandItem
                      key={base.code}
                      value={base.code}
                      onSelect={() => {
                        select({ code: base.code, name: base.name });
                      }}
                    >
                      <span className="truncate text-xs">{baseSummary(base, typeNames)}</span>
                    </CommandItem>
                  ))}
                  <ListCapNote shown={shown.length} total={total} />
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

interface SocketedEditorProps {
  readonly item: SocketableItemRef;
  readonly cap: number;
  readonly label?: string;
  readonly onChange: (ref: ItemRef) => void;
  readonly disabled?: boolean;
}

/** "Sockets (n/N)": chips for the current fillers, and an "Add…" picker while there is room. */
function SocketedEditor({ item, cap, label = 'Sockets', onChange, disabled }: SocketedEditorProps) {
  const fillers = item.socketed ?? [];
  if (cap <= 0 && fillers.length === 0) return null;

  const remove = (index: number) => {
    onChange(
      withSocketed(
        item,
        fillers.filter((_, position) => position !== index)
      )
    );
  };
  const add = (name: string) => {
    const trimmed = name.trim().slice(0, ITEM_CHOICE_MAX_LENGTH);
    if (trimmed === '' || fillers.length >= cap) return;
    onChange(withSocketed(item, [...fillers, trimmed]));
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">
        {label} ({fillers.length}/{cap})
      </span>
      {fillers.map((filler, index) => (
        <Badge key={`${String(index)}:${filler}`} variant="secondary" className="gap-1 pr-1">
          {filler}
          <button
            type="button"
            disabled={disabled}
            className="rounded-full p-0.5 hover:bg-muted-foreground/20"
            aria-label={`Remove ${filler}`}
            onClick={() => {
              remove(index);
            }}
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      {fillers.length < cap && <FillerPicker disabled={disabled} onSelect={add} />}
    </div>
  );
}

interface FillerOption {
  readonly key: string;
  readonly name: string;
}

function FillerPicker({ disabled, onSelect }: { readonly disabled?: boolean; readonly onSelect: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const catalog = useSocketFillerCatalog();
  const q = query.trim().toLowerCase();

  const groups: readonly { readonly heading: string; readonly options: readonly FillerOption[] }[] =
    catalog === undefined
      ? []
      : [
          { heading: 'ESR Runes', options: catalog.esrRunes.map((rune) => ({ key: `esr:${rune.name}`, name: rune.name })) },
          { heading: 'LoD Runes', options: catalog.lodRunes.map((rune) => ({ key: `lod:${rune.name}`, name: rune.name })) },
          { heading: 'Kanji Runes', options: catalog.kanjiRunes.map((rune) => ({ key: `kanji:${rune.name}`, name: rune.name })) },
          { heading: 'Gems', options: catalog.gems.map((gem) => ({ key: `gem:${gem.name}`, name: gem.name })) },
          { heading: 'Crystals', options: catalog.crystals.map((crystal) => ({ key: `crystal:${crystal.name}`, name: crystal.name })) },
          {
            heading: 'Unique Jewels',
            options: catalog.uniqueJewels.map((jewel) => ({ key: `jewel:${String(jewel.id)}:${jewel.name}`, name: jewel.name })),
          },
        ];
  const visible = groups
    .map((group) => ({ ...group, options: group.options.filter((option) => q === '' || option.name.toLowerCase().includes(q)) }))
    .filter((group) => group.options.length > 0);

  const select = (name: string) => {
    onSelect(name);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled} className="h-6 gap-1 px-2 text-xs">
          <Plus className="size-3" />
          Add…
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Rune, gem, crystal, jewel..."
            value={query}
            onValueChange={setQuery}
            maxLength={ITEM_CHOICE_MAX_LENGTH}
          />
          <CommandList>
            {catalog === undefined && <div className="py-6 text-center text-sm text-muted-foreground">Loading…</div>}
            {visible.map((group) => (
              <CommandGroup key={group.heading} heading={group.heading}>
                {group.options.map((option) => (
                  <CommandItem
                    key={option.key}
                    value={option.key}
                    onSelect={() => {
                      select(option.name);
                    }}
                  >
                    {option.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            {q !== '' && (
              <CommandGroup heading="Custom">
                <CommandItem
                  value="__custom__"
                  onSelect={() => {
                    select(query);
                  }}
                >
                  <Plus className="size-4" />
                  Use “{query.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
