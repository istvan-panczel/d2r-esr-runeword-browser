import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ChevronsUpDown, Gem, Pencil, Plus, Sparkles, X } from 'lucide-react';
import { ListCapNote } from '@/components/ListCapNote';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { BaseItem, TxtRunewordRow } from '@/features/game-data/engine/schema';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GameDataError } from '@/features/game-data/components/GameDataError';
import { GameDataLoading } from '@/features/game-data/components/GameDataLoading';
import { PlannedJewelDialog } from '@/features/item-planner/components/PlannedJewelDialog';
import { JEWEL_BASE_CODES } from '@/features/item-planner/engine/plannerJewels';
import { pastedJewel } from '@/features/item-planner/engine/plannerJewelPicker';
import { usePlannerData } from '@/features/item-planner/hooks/usePlannerData';
import type { PlannedJewel } from '@/features/item-planner/model/plannedItem';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import { capList } from '@/lib/listCap';
import { cn } from '@/lib/utils';
import {
  ITEM_CHOICE_MAX_LENGTH,
  isPlannedJewelFiller,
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
import { currentJewel, fillerQueryOffers, jewelQuickName, runewordJewelBases, runewordJewelProblem } from '../utils/socketJewels';
import { slotSocketCap } from '../utils/sockets';
import { PlannedItemDialog } from './PlannedItemDialog';
import { PlannedJewelFiller } from './PlannedJewelFiller';

/** Nothing is virtualised: a long base list shows its first 60 matches and a last "type to narrow" row */
const MAX_BASE_RESULTS = 60;

interface ItemChoicesEditorProps {
  readonly item: ItemRef;
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  /** The slot's name for accessible names ("Mercenary · Weapon") */
  readonly slotName: string;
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
export function ItemChoicesEditor({ item, slot, slotName, base, onChange, disabled }: ItemChoicesEditorProps) {
  if (item.type === 'runeword')
    return <RunewordChoicesEditor item={item} slot={slot} slotName={slotName} onChange={onChange} disabled={disabled} />;
  if (!supportsSocketed(item)) return null;
  return <SocketedEditor item={item} cap={slotSocketCap(slot, base)} slotName={slotName} onChange={onChange} disabled={disabled} />;
}

function RunewordChoicesEditor({
  item,
  slot,
  slotName,
  onChange,
  disabled,
}: {
  readonly item: RunewordItemRef;
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  readonly slotName: string;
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
        <SocketedEditor
          item={item}
          cap={state.jewelSockets}
          label="Jewel sockets"
          slotName={slotName}
          onChange={onChange}
          disabled={disabled}
          jewelRows={state.status === 'ready' ? (baseRows.length > 0 ? baseRows : state.rows) : []}
        />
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
          <Command shouldFilter={false} label="Search bases">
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
  /** The slot's name for the Add… button's accessible name */
  readonly slotName: string;
  readonly onChange: (ref: ItemRef) => void;
  readonly disabled?: boolean;
  /**
   * A runeword's recipe rows (narrowed to the chosen base; [] when unknown): its jewel sockets then take the jewel base
   * each row names (runewordJewelBases) and planned jewels no row takes are reported. Absent for uniques, mythicals and
   * set items: both jewel bases.
   */
  readonly jewelRows?: readonly TxtRunewordRow[];
}

/**
 * What the jewel dialog is opened with: the socket, the jewel to edit (none: a new one) and the jewel bases the socket
 * takes. The pick is applied to the item as it is then (the draft may have been refreshed while the dialog was open).
 */
interface JewelDialogRequest {
  readonly initial?: PlannedJewel;
  readonly baseCodes: readonly string[];
  /** The socket it is for (past the fillers: a new jewel in the next free socket); focus returns to its Edit button once it holds a jewel, else to Add… */
  readonly index: number;
}

/**
 * "Sockets (n/N)": chips for the named fillers, a row per planned jewel ("Socket 2" / a runeword's "Jewel socket 2",
 * name in its quality colour with the quality in words, stat lines, problems, Edit and Remove), and an "Add…" picker
 * while there is room (names, "Add a jewel…" and a pasted jewel code).
 */
function SocketedEditor({ item, cap, label = 'Sockets', slotName, onChange, disabled, jewelRows }: SocketedEditorProps) {
  const { data } = usePlannedItemContext();
  const [jewelDialog, setJewelDialog] = useState<JewelDialogRequest | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const fillers = item.socketed ?? [];
  if (cap <= 0 && fillers.length === 0) return null;

  const plannerData = data.status === 'ready' ? data.data : null;
  /** The jewel bases socket `index` takes (a runeword's rows), both jewel bases otherwise */
  const jewelBasesAt = (index: number) => (jewelRows === undefined ? JEWEL_BASE_CODES : runewordJewelBases(jewelRows, fillers, index));
  const jewelProblem = item.type === 'runeword' && jewelRows !== undefined ? runewordJewelProblem(item.name, jewelRows, fillers) : null;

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
  /** A planned jewel into the next free socket */
  const addSocketJewel = (jewel: PlannedJewel) => {
    if (fillers.length >= cap) return;
    onChange(withSocketed(item, [...fillers, currentJewel(jewel, plannerData)]));
  };
  /** A planned jewel in place of the filler at `index` (Edit jewel) */
  const replaceSocketJewel = (index: number, jewel: PlannedJewel) => {
    if (index >= fillers.length) return;
    onChange(
      withSocketed(
        item,
        fillers.map((filler, position) => (position === index ? currentJewel(jewel, plannerData) : filler))
      )
    );
  };
  /** The dialog for socket `index` (past the fillers: a new jewel in the next free socket), editing `initial` */
  const jewelRequest = (index: number, initial?: PlannedJewel): JewelDialogRequest => ({
    index,
    ...(initial === undefined ? {} : { initial }),
    baseCodes: jewelBasesAt(index),
  });
  /** The dialog's pick, against the item of this render (the current one, not the one the dialog was opened on) */
  const pickJewel = (index: number, jewel: PlannedJewel) => {
    if (index < fillers.length) replaceSocketJewel(index, jewel);
    else addSocketJewel(jewel);
  };
  /** "Socket 2", or in a runeword (its fillers are its jewel sockets, in the recipe's jewel order) "Jewel socket 2" */
  const place = (index: number) => `${item.type === 'runeword' ? 'jewel socket' : 'socket'} ${String(index + 1)}`;
  const openJewelDialog = (request: JewelDialogRequest) => {
    setJewelDialog(request);
  };
  /** The socket's Edit jewel button (it holds a jewel now), else the Add… button */
  const jewelFocusTarget = (index: number) =>
    rootRef.current?.querySelector<HTMLElement>(`[data-jewel-socket="${String(index)}"]`) ??
    rootRef.current?.querySelector<HTMLElement>('[data-filler-add]') ??
    null;

  const named = fillers.flatMap((filler, index) => (isPlannedJewelFiller(filler) ? [] : [{ filler, index }]));
  const jewels = fillers.flatMap((filler, index) => (isPlannedJewelFiller(filler) ? [{ jewel: filler, index }] : []));

  return (
    <div ref={rootRef} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          {label} ({fillers.length}/{cap})
        </span>
        {named.map(({ filler, index }) => (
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
        {fillers.length < cap && (
          <FillerPicker
            disabled={disabled}
            ariaLabel={`Add to ${label.toLowerCase()}: ${slotName}`}
            jewelsOnly={item.type === 'runeword'}
            onSelect={add}
            jewelBases={jewelBasesAt(fillers.length)}
            onJewel={addSocketJewel}
            onAddJewel={() => {
              openJewelDialog(jewelRequest(fillers.length));
            }}
          />
        )}
      </div>
      {jewels.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {jewels.map(({ jewel, index }) => (
            <li key={`${String(index)}:jewel`} className="rounded-md border px-2 py-1.5">
              <PlannedJewelFiller
                jewel={jewel}
                place={place(index)}
                actions={
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-1.5 text-xs"
                      disabled={disabled}
                      aria-label={`Edit the jewel in ${place(index)}`}
                      data-jewel-socket={index}
                      onClick={() => {
                        openJewelDialog(jewelRequest(index, jewel));
                      }}
                    >
                      <Pencil className="size-3" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      disabled={disabled}
                      aria-label={`Remove ${jewelQuickName(jewel)} from ${place(index)}`}
                      onClick={() => {
                        remove(index);
                      }}
                    >
                      <X className="size-3" />
                    </Button>
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {jewelProblem !== null && <p className="text-xs text-amber-700 dark:text-amber-400">{jewelProblem}</p>}
      {jewelDialog !== null && (
        <JewelDialogHost
          request={jewelDialog}
          runewordSocket={item.type === 'runeword'}
          onPick={(jewel) => {
            pickJewel(jewelDialog.index, jewel);
          }}
          onClose={() => {
            setJewelDialog(null);
          }}
          returnFocus={() => jewelFocusTarget(jewelDialog.index)}
        />
      )}
    </div>
  );
}

/**
 * The Item Planner's jewel dialog for a socket (craft a jewel, My items, a pasted code), mounted only while a request is
 * open: the planner bundles load then (as PlannedItemDialog does), with a small dialog while they load or failed.
 */
function JewelDialogHost({
  request,
  runewordSocket,
  onPick,
  onClose,
  returnFocus,
}: {
  readonly request: JewelDialogRequest;
  readonly runewordSocket: boolean;
  readonly onPick: (jewel: PlannedJewel) => void;
  readonly onClose: () => void;
  readonly returnFocus: () => HTMLElement | null;
}) {
  const planner = usePlannerData();
  if (planner.data === null)
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            const target = returnFocus();
            if (target === null) return;
            event.preventDefault();
            target.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{request.initial === undefined ? 'Add a jewel' : 'Edit jewel'}</DialogTitle>
            <DialogDescription>
              {planner.status === 'error' ? "The Item Planner's data could not be loaded." : "The Item Planner's data is loading."}
            </DialogDescription>
          </DialogHeader>
          {planner.status === 'error' ? <GameDataError error={planner.error} onRetry={planner.retry} /> : <GameDataLoading />}
        </DialogContent>
      </Dialog>
    );
  return (
    <PlannedJewelDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onPick={onPick}
      {...(request.initial === undefined ? {} : { initial: request.initial })}
      baseCodes={request.baseCodes}
      runewordSocket={runewordSocket}
      data={planner.data}
      returnFocus={returnFocus}
    />
  );
}

interface FillerOption {
  readonly key: string;
  readonly name: string;
}

interface FillerPickerProps {
  readonly disabled?: boolean;
  /** The Add… button's accessible name ("Add to jewel sockets: Weapon · Set I") */
  readonly ariaLabel: string;
  /** A runeword's jewel sockets: only jewels (the unique jewels, the planned jewel entries, a custom name), no runes or gems */
  readonly jewelsOnly: boolean;
  readonly onSelect: (name: string) => void;
  /** The jewel bases the socket takes: a pasted jewel code of another base is refused */
  readonly jewelBases: readonly string[];
  /** A pasted jewel code's planned jewel */
  readonly onJewel: (jewel: PlannedJewel) => void;
  /** "Add a jewel…": the jewel dialog */
  readonly onAddJewel: () => void;
}

function FillerPicker({ disabled, ariaLabel, jewelsOnly, onSelect, jewelBases, onJewel, onAddJewel }: FillerPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const catalog = useSocketFillerCatalog();
  const q = query.trim().toLowerCase();

  const uniqueJewels = {
    heading: 'Unique Jewels',
    options: (catalog?.uniqueJewels ?? []).map((jewel) => ({ key: `jewel:${String(jewel.id)}:${jewel.name}`, name: jewel.name })),
  };
  const groups: readonly { readonly heading: string; readonly options: readonly FillerOption[] }[] =
    catalog === undefined
      ? []
      : jewelsOnly
        ? [uniqueJewels]
        : [
            { heading: 'ESR Runes', options: catalog.esrRunes.map((rune) => ({ key: `esr:${rune.name}`, name: rune.name })) },
            { heading: 'LoD Runes', options: catalog.lodRunes.map((rune) => ({ key: `lod:${rune.name}`, name: rune.name })) },
            { heading: 'Kanji Runes', options: catalog.kanjiRunes.map((rune) => ({ key: `kanji:${rune.name}`, name: rune.name })) },
            { heading: 'Gems', options: catalog.gems.map((gem) => ({ key: `gem:${gem.name}`, name: gem.name })) },
            { heading: 'Crystals', options: catalog.crystals.map((crystal) => ({ key: `crystal:${crystal.name}`, name: crystal.name })) },
            uniqueJewels,
          ];
  // A pasted jewel code or Item Planner link: offered as a planned jewel, never as a name
  const pasted = pastedJewel(query, jewelBases);
  const offers = fillerQueryOffers(query);
  const visible =
    pasted.kind !== 'none'
      ? []
      : groups
          .map((group) => ({ ...group, options: group.options.filter((option) => q === '' || option.name.toLowerCase().includes(q)) }))
          .filter((group) => group.options.length > 0);

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const select = (name: string) => {
    onSelect(name);
    close();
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
        <Button variant="outline" size="sm" disabled={disabled} className="h-6 gap-1 px-2 text-xs" aria-label={ariaLabel} data-filler-add>
          <Plus className="size-3" />
          Add…
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command shouldFilter={false} label={jewelsOnly ? 'Search jewels' : 'Search socket fillers'}>
          {/* no maxLength: a pasted jewel code is longer than a name (a custom name is cut to ITEM_CHOICE_MAX_LENGTH) */}
          <CommandInput
            placeholder={jewelsOnly ? 'Jewel, or paste a jewel code...' : 'Rune, gem, jewel, or paste a jewel code...'}
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            {pasted.kind === 'error' && (
              <p role="alert" className="px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
                {pasted.text}
              </p>
            )}
            {pasted.kind === 'jewel' && (
              <CommandGroup heading="Pasted code">
                <CommandItem
                  value="__pasted_jewel__"
                  onSelect={() => {
                    onJewel(pasted.jewel);
                    close();
                  }}
                >
                  <Gem className="size-4" />
                  <span className={KIND_NAME_CLASS[pasted.jewel.q]}>{jewelQuickName(pasted.jewel)}</span>
                </CommandItem>
              </CommandGroup>
            )}
            {pasted.kind === 'none' && offers.addJewel && (
              <CommandGroup heading="Planned jewel">
                <CommandItem
                  value="__add_jewel__"
                  onSelect={() => {
                    close();
                    onAddJewel();
                  }}
                >
                  <Sparkles className="size-4" />
                  Add a jewel…
                </CommandItem>
              </CommandGroup>
            )}
            {catalog === undefined && pasted.kind === 'none' && (
              <div className="py-6 text-center text-sm text-muted-foreground">Loading…</div>
            )}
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
            {offers.custom && pasted.kind === 'none' && (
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
