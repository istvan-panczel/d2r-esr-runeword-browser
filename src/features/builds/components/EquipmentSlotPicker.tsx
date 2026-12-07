import { useRef, useState } from 'react';
import { AlertTriangle, ChevronsUpDown, ClipboardPaste, Hammer, Pencil, Plus, X } from 'lucide-react';
import { ListCapNote } from '@/components/ListCapNote';
import { groupsCapText } from '@/lib/listCap';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { usePlannerLibrary } from '@/features/item-planner/hooks/usePlannerLibrary';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import type { CraftAnnotation, ItemRef } from '../buildData';
import { useEquipmentPickerData, useEquipmentPickerDataQuery, type EquipmentPickerData } from '../hooks/useEquipmentPickerData';
import {
  freetextRef,
  gemwordToRef,
  itemRefName,
  mythicalToRef,
  plannedRef,
  runewordToRef,
  setItemToRef,
  uniqueToRef,
} from '../utils/buildSnapshot';
import { loadPlannerTextData } from '../utils/plannedItems';
import {
  libraryMatches,
  looksLikeItemCode,
  pastedOffer,
  plannedPlacement,
  quickPlannedName,
  type PlannedSlotData,
} from '../utils/plannedPicker';
import { fitsSlotTransformed, itemFitsSlot, slotTransformKind, type PickerSlot } from '../utils/slotFit';
import { PlannedItemDialog } from './PlannedItemDialog';
import { mythicalVariantHints, uniqueVariantHints } from '../utils/variantHints';
import { wordVariantDetails } from '../utils/wordVariantLabels';

/** Search results per group; a cut group ends with a "type to narrow" row */
const MAX_PER_GROUP = 8;

/** The transformed group's heading per slot: what the unique and set items of the other two kinds are worn as */
const TRANSFORMED_HEADINGS = {
  gloves: 'gloves: unique and set belts and boots',
  belt: 'a belt: unique and set gloves and boots',
  boots: 'boots: unique and set gloves and belts',
} as const;

interface EquipmentSlotPickerProps {
  readonly label: string;
  /** The slot's name for the picker button's accessible name ("Mercenary · Weapon slot"); default `label` */
  readonly name?: string;
  /** The slot being filled; results are filtered to items that fit it unless "Show all items" is on. */
  readonly slot: PickerSlot;
  readonly value: ItemRef | null;
  /**
   * The picked item. `crafts` is set when the slot's crafts should become these (a planned item that carries its own
   * enhancements), `mapled` then the slot's Maple Leaves flag (the item's `mapled`); undefined: the slot keeps its own.
   */
  readonly onChange: (ref: ItemRef | null, crafts?: readonly CraftAnnotation[], mapled?: boolean) => void;
  readonly disabled?: boolean;
}

/**
 * Inline autocomplete for one equipment slot. Searches the local item DB
 * (uniques, mythical uniques, runewords, gemwords) and the sets.json game-data
 * bundle (set items, matched by item or set name) grouped by type, with a
 * freetext fallback for items not in the database. Results are limited to items
 * that fit the slot (see utils/slotFit); "Show all items" lifts the limit. Planned items (Item Planner, utils/plannedPicker):
 * "Craft an item" opens the crafter in a dialog, "My items" lists the browser's saved items that fit, and a pasted item
 * code is offered as an item; a planned item in the slot gets an "Edit item" button.
 */
export function EquipmentSlotPicker(props: EquipmentSlotPickerProps) {
  // The build form provides the data once for all its pickers; without a provider the picker loads its own.
  const shared = useEquipmentPickerData();
  if (shared !== null) return <SlotPicker {...props} data={shared} />;
  return <OwnDataSlotPicker {...props} />;
}

function OwnDataSlotPicker(props: EquipmentSlotPickerProps) {
  const data = useEquipmentPickerDataQuery();
  return <SlotPicker {...props} data={data} />;
}

interface SlotPickerProps extends EquipmentSlotPickerProps {
  readonly data: EquipmentPickerData;
}

/** The crafter dialog: a new item, or the planned item in the slot */
type DialogState = { readonly initial: PlannedItem | null } | null;

function SlotPicker({ label, name = label, slot, value, onChange, disabled, data }: SlotPickerProps) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [placing, setPlacing] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
  };

  const select = (ref: ItemRef | null) => {
    onChange(ref);
    setOpen(false);
  };

  // A saved or pasted planned item: placed once the planner's text bundles are in (its name is rendered from them)
  const place = (item: PlannedItem, fallbackName: string) => {
    setOpen(false);
    setPlacing(true);
    void loadPlannerTextData().then((text) => {
      const placed = plannedPlacement(item, text, fallbackName);
      setPlacing(false);
      onChange(placed.ref, placed.crafts, placed.mapled);
    });
  };

  const openCrafter = (initial: PlannedItem | null) => {
    setOpen(false);
    setDialog({ initial });
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {value?.type === 'planned' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-1.5 text-xs"
            disabled={disabled}
            ref={editRef}
            aria-label={`Edit item: ${value.name}`}
            onClick={() => {
              openCrafter(value.item);
            }}
          >
            <Pencil className="size-3" />
            Edit item
          </Button>
        )}
      </div>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            ref={triggerRef}
            variant="outline"
            disabled={disabled === true || placing}
            className="w-full justify-between font-normal"
            aria-label={`${name} slot`}
          >
            <span className={cn('truncate', value === null && 'text-muted-foreground')}>
              {placing ? 'Adding the item…' : value !== null ? itemRefName(value) : 'Empty'}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
          {/* Mounted only while open: the search text resets and the planner's small bundles load on first open */}
          <SlotPickerBody
            slot={slot}
            value={value}
            data={data}
            showAll={showAll}
            onShowAllChange={setShowAll}
            onSelect={select}
            onPlace={place}
            onCraft={() => {
              openCrafter(null);
            }}
          />
        </PopoverContent>
      </Popover>
      {dialog !== null && (
        <PlannedItemDialog
          slot={slot}
          initial={dialog.initial}
          onConfirm={(item, name) => {
            onChange(plannedRef(item, name));
          }}
          onClose={() => {
            setDialog(null);
          }}
          // Back to "Edit item" when the slot holds a planned item (after Add to build too), else the slot's button
          returnFocus={() => editRef.current ?? triggerRef.current}
        />
      )}
    </div>
  );
}

const PLANNED_SLOT_FILES = ['bases', 'types'] as const;
const NO_SLOT_DATA: PlannedSlotData = { baseByCode: new Map(), typeByCode: new Map() };

/** bases.json + types.json (cached per file) for the planned items' slot check; null while loading or after an error */
function usePlannedSlotData(): PlannedSlotData | null {
  const game = useGameData(PLANNED_SLOT_FILES);
  if (game.status !== 'ready') return null;
  return {
    baseByCode: new Map(game.data.bases.bases.map((base) => [base.code, base])),
    typeByCode: new Map(game.data.types.types.map((type) => [type.code, type])),
  };
}

interface SlotPickerBodyProps {
  readonly slot: PickerSlot;
  readonly value: ItemRef | null;
  readonly data: EquipmentPickerData;
  readonly showAll: boolean;
  readonly onShowAllChange: (showAll: boolean) => void;
  readonly onSelect: (ref: ItemRef | null) => void;
  /** A saved or pasted planned item, with the name to use if the planner bundles fail to load */
  readonly onPlace: (item: PlannedItem, fallbackName: string) => void;
  /** "Craft an item" */
  readonly onCraft: () => void;
}

function SlotPickerBody({ slot, value, data, showAll, onShowAllChange, onSelect, onPlace, onCraft }: SlotPickerBodyProps) {
  const [query, setQuery] = useState('');
  const plannedData = usePlannedSlotData();
  const { library } = usePlannerLibrary();
  const items = data.items;
  // Loaded separately from the local DB; until it arrives (or if it fails) the group is just empty.
  const setItems = data.setItems ?? [];

  const q = query.trim().toLowerCase();
  const codeAttempt = looksLikeItemCode(query);
  const showResults = q.length > 0 && items !== undefined && !codeAttempt;
  const nameMatches = (name: string) => name.toLowerCase().includes(q);

  // Name matches per group, before the slot filter (to count what the filter hides).
  const uniqueMatches = showResults ? items.uniques.filter((i) => nameMatches(i.name)) : [];
  const mythicalMatches = showResults ? items.mythicals.filter((i) => nameMatches(i.name)) : [];
  const runewordMatches = showResults ? items.runewords.filter((i) => nameMatches(i.name)) : [];
  const gemwordMatches = showResults ? items.gemwords.filter((i) => nameMatches(i.name)) : [];
  const setMatches = showResults ? setItems.filter((entry) => nameMatches(entry.item.name) || nameMatches(entry.set.name)) : [];

  // The saved planner items (searched by label and name; all of them while the search is empty) and a pasted code
  const saved =
    plannedData === null || codeAttempt ? { entries: [], hidden: 0 } : libraryMatches(library.entries, query, slot, showAll, plannedData);
  const pasted = pastedOffer(query, slot, plannedData ?? NO_SLOT_DATA);
  const pastedShown = pasted.kind === 'item' && (showAll || pasted.fits);
  const baseName = (item: PlannedItem) => plannedData?.baseByCode.get(item.base)?.name;

  // Only rows that can be picked (uniqueToRef / mythicalToRef need an id), so the cap note counts what is listed
  const fitUniques = uniqueMatches.filter(
    (i) => uniqueToRef(i) !== null && (showAll || itemFitsSlot(slot, { type: 'unique', category: i.category }))
  );
  const fitMythicals = mythicalMatches.filter(
    (i) => mythicalToRef(i) !== null && (showAll || itemFitsSlot(slot, { type: 'mythical', category: i.category, baseItem: i.baseItem }))
  );
  const fitSetItems = setMatches.filter((entry) => showAll || itemFitsSlot(slot, { type: 'set', category: entry.item.category }));
  const fitRunewords = runewordMatches.filter((i) => showAll || itemFitsSlot(slot, { type: 'runeword', allowedItems: i.allowedItems }));
  const fitGemwords = gemwordMatches.filter((i) => showAll || itemFitsSlot(slot, { type: 'gemword', allowedItems: i.allowedItems }));
  // Unique and set gloves, belts and boots of the other two kinds, worn transformed (the Ancient Scrolls 31–36): their
  // own group after the slot's own items (with "Show all items" they are in the groups above)
  const transformedUniques = showAll
    ? []
    : uniqueMatches.filter((i) => uniqueToRef(i) !== null && fitsSlotTransformed(slot, { type: 'unique', category: i.category }));
  const transformedSets = showAll
    ? []
    : setMatches.filter((entry) => fitsSlotTransformed(slot, { type: 'set', category: entry.item.category }));
  const hiddenCount =
    uniqueMatches.length +
    mythicalMatches.length +
    setMatches.length +
    runewordMatches.length +
    gemwordMatches.length -
    (fitUniques.length + fitMythicals.length + fitSetItems.length + fitRunewords.length + fitGemwords.length) -
    (transformedUniques.length + transformedSets.length) +
    saved.hidden +
    (pasted.kind === 'item' && !pastedShown ? 1 : 0);

  const uniques = fitUniques.slice(0, MAX_PER_GROUP);
  const mythicals = fitMythicals.slice(0, MAX_PER_GROUP);
  const setItemResults = fitSetItems.slice(0, MAX_PER_GROUP);
  const runewords = fitRunewords.slice(0, MAX_PER_GROUP);
  const gemwords = fitGemwords.slice(0, MAX_PER_GROUP);
  const savedItems = saved.entries.slice(0, MAX_PER_GROUP);
  const transformedTotal = transformedUniques.length + transformedSets.length;
  const transformedRows = [
    ...transformedUniques.map((item) => ({ kind: 'unique' as const, item })),
    ...transformedSets.map((entry) => ({ kind: 'set' as const, entry })),
  ].slice(0, MAX_PER_GROUP);
  const slotKind = slotTransformKind(slot);

  // Names with more than one variant get their allowed items appended, plus sockets / recipe / jewels where rows still match
  const runewordDetails = wordVariantDetails(fitRunewords, items?.runewords ?? []);
  const gemwordDetails = wordVariantDetails(fitGemwords, items?.gemwords ?? []);

  // Same-name uniques/mythicals that look identical by base item (+ coupon flag) get their
  // distinguishing property lines. Computed over the full lists so sliced results stay consistent.
  const uniqueHints = items !== undefined ? uniqueVariantHints(items.uniques) : undefined;
  const mythicalHints = items !== undefined ? mythicalVariantHints(items.mythicals) : undefined;

  return (
    <Command shouldFilter={false} label="Search items">
      <CommandInput placeholder="Search items or paste an item code..." value={query} onValueChange={setQuery} />
      <label className="flex cursor-pointer items-center gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
        <Checkbox
          checked={showAll}
          onCheckedChange={(checked) => {
            onShowAllChange(checked === true);
          }}
        />
        Show all items
        {!showAll && hiddenCount > 0 && <span className="ml-auto">{hiddenCount} for other slots hidden</span>}
      </label>
      <CommandList>
        {value !== null && (
          <CommandGroup>
            <CommandItem
              value="__clear__"
              onSelect={() => {
                onSelect(null);
              }}
            >
              <X className="size-4" />
              Clear slot
            </CommandItem>
          </CommandGroup>
        )}

        {items === undefined && <div className="py-6 text-center text-sm text-muted-foreground">Loading items…</div>}

        {items !== undefined && q.length === 0 && (
          <div className="py-4 text-center text-sm text-muted-foreground">Type to search items.</div>
        )}

        {pasted.kind !== 'none' && (
          <CommandGroup heading="Pasted item code">
            {pasted.kind === 'error' && (
              <div role="alert" className="flex items-start gap-1.5 px-2 py-1.5 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {pasted.text}
              </div>
            )}
            {pasted.kind === 'item' && pastedShown && (
              <CommandItem
                value="__pasted__"
                onSelect={() => {
                  onPlace(pasted.item, quickPlannedName(pasted.item, baseName(pasted.item)));
                }}
              >
                <ClipboardPaste className="size-4" />
                <span className="min-w-0 flex-1 truncate">
                  Add the pasted item:{' '}
                  <span className={KIND_NAME_CLASS[pasted.item.q]}>{quickPlannedName(pasted.item, baseName(pasted.item))}</span>
                </span>
              </CommandItem>
            )}
            {pasted.kind === 'item' && !pastedShown && (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">
                The pasted item ({quickPlannedName(pasted.item, baseName(pasted.item))}) is for another slot. Tick “Show all items” to add
                it anyway.
              </div>
            )}
          </CommandGroup>
        )}

        {savedItems.length > 0 && (
          <CommandGroup heading="My items">
            {savedItems.map((entry) => {
              const name = quickPlannedName(entry.item, baseName(entry.item));
              return (
                <CommandItem
                  key={`p-${entry.id}`}
                  value={`p-${entry.id}`}
                  onSelect={() => {
                    onPlace(entry.item, name);
                  }}
                >
                  <SavedItemLabel label={entry.label} item={entry.item} name={name} baseName={baseName(entry.item)} />
                </CommandItem>
              );
            })}
            <ListCapNote shown={savedItems.length} total={saved.entries.length} live={false} />
          </CommandGroup>
        )}

        {uniques.length > 0 && (
          <CommandGroup heading="Unique Items">
            {uniques.map((item) => {
              const ref = uniqueToRef(item);
              return ref === null ? null : (
                <CommandItem
                  key={`u-${String(item.id)}`}
                  value={`u-${String(item.id)}`}
                  onSelect={() => {
                    onSelect(ref);
                  }}
                >
                  <ItemOptionLabel
                    name={item.name}
                    baseItem={item.baseItem}
                    isAncientCoupon={item.isAncientCoupon}
                    hints={uniqueHints?.get(item)}
                  />
                </CommandItem>
              );
            })}
            <ListCapNote shown={uniques.length} total={fitUniques.length} live={false} />
          </CommandGroup>
        )}

        {mythicals.length > 0 && (
          <CommandGroup heading="Mythical Uniques">
            {mythicals.map((item) => {
              const ref = mythicalToRef(item);
              return ref === null ? null : (
                <CommandItem
                  key={`m-${String(item.id)}`}
                  value={`m-${String(item.id)}`}
                  onSelect={() => {
                    onSelect(ref);
                  }}
                >
                  <ItemOptionLabel name={item.name} baseItem={item.baseItem} hints={mythicalHints?.get(item)} />
                </CommandItem>
              );
            })}
            <ListCapNote shown={mythicals.length} total={fitMythicals.length} live={false} />
          </CommandGroup>
        )}

        {setItemResults.length > 0 && (
          <CommandGroup heading="Set Items">
            {setItemResults.map(({ item, set }) => (
              <CommandItem
                key={`s-${item.name}`}
                value={`s-${item.name}`}
                onSelect={() => {
                  onSelect(setItemToRef(item, set));
                }}
              >
                <SetItemOptionLabel name={item.name} setName={set.name} baseItem={item.baseName} />
              </CommandItem>
            ))}
            <ListCapNote shown={setItemResults.length} total={fitSetItems.length} live={false} />
          </CommandGroup>
        )}

        {runewords.length > 0 && (
          <CommandGroup heading="Runewords">
            {runewords.map((rw) => (
              <CommandItem
                key={`r-${rw.name}-${String(rw.variant)}`}
                value={`r-${rw.name}-${String(rw.variant)}`}
                onSelect={() => {
                  onSelect(runewordToRef(rw));
                }}
              >
                <WordOptionLabel name={rw.name} detail={runewordDetails.get(rw)} />
              </CommandItem>
            ))}
            <ListCapNote shown={runewords.length} total={fitRunewords.length} live={false} />
          </CommandGroup>
        )}

        {gemwords.length > 0 && (
          <CommandGroup heading="Gemwords">
            {gemwords.map((gw) => (
              <CommandItem
                key={`g-${gw.name}-${String(gw.variant)}`}
                value={`g-${gw.name}-${String(gw.variant)}`}
                onSelect={() => {
                  onSelect(gemwordToRef(gw));
                }}
              >
                <WordOptionLabel name={gw.name} detail={gemwordDetails.get(gw)} />
              </CommandItem>
            ))}
            <ListCapNote shown={gemwords.length} total={fitGemwords.length} live={false} />
          </CommandGroup>
        )}

        {transformedRows.length > 0 && slotKind !== undefined && (
          <CommandGroup heading={`Transformed into ${TRANSFORMED_HEADINGS[slotKind]}`}>
            {transformedRows.map((row) => {
              if (row.kind === 'set') {
                const { item, set } = row.entry;
                return (
                  <CommandItem
                    key={`ts-${item.name}`}
                    value={`ts-${item.name}`}
                    onSelect={() => {
                      onSelect(setItemToRef(item, set));
                    }}
                  >
                    <SetItemOptionLabel name={item.name} setName={set.name} baseItem={`${item.baseName} · ${item.category}`} />
                  </CommandItem>
                );
              }
              const ref = uniqueToRef(row.item);
              return ref === null ? null : (
                <CommandItem
                  key={`tu-${String(row.item.id)}`}
                  value={`tu-${String(row.item.id)}`}
                  onSelect={() => {
                    onSelect(ref);
                  }}
                >
                  <ItemOptionLabel
                    name={row.item.name}
                    baseItem={`${row.item.baseItem} · ${row.item.category}`}
                    isAncientCoupon={row.item.isAncientCoupon}
                    hints={uniqueHints?.get(row.item)}
                  />
                </CommandItem>
              );
            })}
            <ListCapNote shown={transformedRows.length} total={transformedTotal} live={false} />
          </CommandGroup>
        )}

        {showResults && (
          <CommandGroup heading="Custom">
            <CommandItem
              value="__freetext__"
              onSelect={() => {
                onSelect(freetextRef(query));
              }}
            >
              <Plus className="size-4" />
              Use “{query.trim()}” as a custom item
            </CommandItem>
          </CommandGroup>
        )}

        <CommandGroup heading="Item Planner">
          <CommandItem value="__craft__" onSelect={onCraft}>
            <Hammer className="size-4" />
            Craft an item…
          </CommandItem>
        </CommandGroup>
      </CommandList>
      {/* one live region for the cut groups (their notes are plain rows), outside the list */}
      <p role="status" className="sr-only">
        {groupsCapText([
          { shown: savedItems.length, total: saved.entries.length },
          { shown: uniques.length, total: fitUniques.length },
          { shown: mythicals.length, total: fitMythicals.length },
          { shown: setItemResults.length, total: fitSetItems.length },
          { shown: runewords.length, total: fitRunewords.length },
          { shown: gemwords.length, total: fitGemwords.length },
          { shown: transformedRows.length, total: transformedTotal },
        ]) ?? ''}
      </p>
    </Command>
  );
}

/** Picker row for a saved planner item: its icon, the label, then the item name in its quality colour and the base. */
function SavedItemLabel({
  label,
  item,
  name,
  baseName,
}: {
  readonly label: string;
  readonly item: PlannedItem;
  readonly name: string;
  readonly baseName: string | undefined;
}) {
  const quality = item.q === 'magic' ? 'Magic' : 'Rare';
  const hint = [quality, baseName ?? item.base].join(' · ');
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <ItemIcon item={{ kind: 'base', code: item.base }} size={24} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate" title={label}>
          {label}
        </span>
        <span className="truncate text-xs" title={`${name} — ${hint}`}>
          {name !== label && <span className={cn('mr-1', KIND_NAME_CLASS[item.q])}>{name}</span>}
          <span className="text-muted-foreground">{hint}</span>
        </span>
      </div>
    </div>
  );
}

interface ItemOptionLabelProps {
  readonly name: string;
  readonly baseItem: string;
  readonly isAncientCoupon?: boolean;
  readonly hints?: readonly string[];
}

/** Picker row for a unique/mythical: name + muted base item (+ coupon marker), optional second line of distinguishing stats. */
function ItemOptionLabel({ name, baseItem, isAncientCoupon = false, hints }: ItemOptionLabelProps) {
  const hintText = hints !== undefined && hints.length > 0 ? hints.join(' · ') : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <span className="truncate" title={[name, baseItem, isAncientCoupon ? 'Ancient Coupon' : ''].filter(Boolean).join(' — ')}>
        {name}
        {baseItem !== '' && <span className="ml-1 text-xs text-muted-foreground">{baseItem}</span>}
        {isAncientCoupon && <span className="ml-1 text-xs font-medium text-purple-600 dark:text-purple-400">Ancient Coupon</span>}
      </span>
      {hintText !== null && (
        <span className="truncate text-xs text-muted-foreground" title={hintText}>
          {hintText}
        </span>
      )}
    </div>
  );
}

/** Picker row for a runeword or gemword: the name, then what tells its variants apart (muted, truncated) */
function WordOptionLabel({ name, detail }: { readonly name: string; readonly detail: string | undefined }) {
  return (
    <span className="min-w-0 flex-1 truncate" title={detail === undefined ? name : `${name} (${detail})`}>
      {name}
      {detail !== undefined && <span className="ml-1 text-xs text-muted-foreground">({detail})</span>}
    </span>
  );
}

/** Picker row for a set item: green name + muted base, then the set name. */
function SetItemOptionLabel({ name, setName, baseItem }: { readonly name: string; readonly setName: string; readonly baseItem: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <span className="truncate" title={`${name} — ${baseItem}`}>
        <span className="text-green-700 dark:text-green-400">{name}</span>
        {baseItem !== '' && <span className="ml-1 text-xs text-muted-foreground">{baseItem}</span>}
      </span>
      <span className="truncate text-xs text-muted-foreground" title={setName}>
        {setName}
      </span>
    </div>
  );
}
