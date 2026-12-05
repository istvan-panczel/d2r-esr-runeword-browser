import type { ReactNode } from 'react';
import { GearDoll } from '@/components/gear/GearDoll';
import { cn } from '@/lib/utils';
import type { AlternativesMap, EquipmentSlot, ItemAlternative, ItemRef, WeaponSwapSlot } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import type { DisplayedSection } from '../utils/displayedSection';
import {
  initialWeaponSet,
  mercDollKeys,
  playerDollKeys,
  selectableKeys,
  selectionAfterSetSwitch,
  shownDollSelection,
  type CompactGearState,
  type WeaponSet,
} from '../utils/gearSelection';
import { DOLL_EQUIPMENT_SLOTS, GEAR_SLOT_LABELS, WEAPON_SWAP_SLOTS, parseGearSlotKey, type BuildGearSlot } from '../utils/gearTiles';
import { setPieceCounts } from '../utils/setBonuses';
import { alternativeEntries } from '../utils/slotAlternatives';
import { gearDollSlots } from './gearDollSlots';
import { AlternativeEntryList } from './SlotAlternativesView';
import { SlotCell } from './SlotCell';

/** One gear section as the compact view needs it: what it shows (picks applied), its main items and alternatives. */
export interface CompactSection<K extends BuildGearSlot> {
  /** What each slot shows with the picked alternatives applied */
  readonly shown: DisplayedSection<K>;
  /** The slots' main items and notes (the "Main" entry of the item list) */
  readonly main: { readonly items: Partial<Record<K, ItemRef | null>>; readonly notes: Partial<Record<K, string>> | undefined };
  readonly alternatives: AlternativesMap<K> | undefined;
  /** Shows an alternative (or -1, the main item) in a slot */
  readonly onPick: (slot: K, index: number) => void;
}

/*
 * The doll column and the selected panel sit side by side once the gear section is 48rem wide (the doll's 24rem, the
 * gap and at least 22.5rem of panel: the Standard page width at 1280 px with the aside); the panel is capped at 44rem
 * so a card never stretches across a wide page. Narrower, the panel goes under the doll (above the set bonuses). A
 * container query on the section itself: the screen's `page` container exists only for the Wide and Full page widths.
 */
const LAYOUT_CLASS = 'flex flex-col gap-4 @3xl/gear:grid @3xl/gear:grid-cols-[minmax(0,24rem)_minmax(0,44rem)] @3xl/gear:gap-6';

function WeaponSetSwitch({ shown, onShow }: { readonly shown: WeaponSet; readonly onShow: (set: WeaponSet) => void }) {
  const sets: readonly WeaponSet[] = [0, 1];
  return (
    <div role="group" aria-label="Weapon set shown" className="inline-flex rounded-md border bg-muted/40 p-0.5">
      {sets.map((set) => (
        <button
          key={set}
          type="button"
          aria-pressed={shown === set}
          className={cn(
            'rounded px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
            shown === set ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
          onClick={() => {
            onShow(set);
          }}
        >
          {set === 0 ? 'Set I' : 'Set II'}
        </button>
      ))}
    </div>
  );
}

interface SelectedSlotProps<K extends BuildGearSlot> {
  readonly slot: K;
  readonly label: string;
  readonly section: CompactSection<K>;
  /** Pieces of a set item's set worn in the section; absent for the weapon swap (as in the Full view) */
  readonly countSetPieces: boolean;
  readonly craftData: CraftDataState;
}

/** The selected slot: its item list (Main, Alt 1 …) when it has alternatives, then the slot's read-only card. */
function SelectedSlot<K extends BuildGearSlot>({ slot, label, section, countSetPieces, craftData }: SelectedSlotProps<K>) {
  const { shown, main, alternatives, onPick } = section;
  // Indexing a generic Partial record drops `| undefined` from the type, so it is spelled out.
  const list: readonly ItemAlternative[] = alternatives?.[slot] ?? [];
  const mainItem: ItemRef | null | undefined = main.items[slot];
  const item: ItemRef | null | undefined = shown.items[slot];
  const ref = item ?? null;
  const setPieces = countSetPieces && ref?.type === 'set' ? setPieceCounts(shown.items).get(ref.snapshot.setId) : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {list.length > 0 && (
        <div className="rounded-lg border bg-card p-1">
          <AlternativeEntryList
            entries={alternativeEntries(mainItem ?? null, main.notes?.[slot], list)}
            shownIndex={shown.shownIndex[slot] ?? -1}
            onPick={(index) => {
              onPick(slot, index);
            }}
          />
        </div>
      )}
      <SlotCell
        label={label}
        slot={slot}
        item={ref}
        diff={shown.diffs?.[slot]}
        note={shown.notes?.[slot]}
        crafts={shown.crafts?.[slot]}
        craftData={craftData}
        setPieces={setPieces}
      />
    </div>
  );
}

interface CompactGearProps {
  /** The player's or the mercenary's ten slots */
  readonly kind: 'player' | 'merc';
  readonly main: CompactSection<EquipmentSlot>;
  /** The weapon swap (player only, when the variant has swap gear): the doll gets a `Set I | Set II` switch */
  readonly swap?: CompactSection<WeaponSwapSlot>;
  readonly state: CompactGearState;
  readonly onStateChange: (state: CompactGearState) => void;
  readonly craftData: CraftDataState;
  /** Under the doll (the set bonuses) */
  readonly below?: ReactNode;
}

/**
 * The Compact gear view of one section on the build page: a paperdoll of the shown items (with their markers) and one
 * panel with the selected slot's card, item list and annotations. Clicking a tile selects it; the weapon is selected
 * first. With a weapon swap, a `Set I | Set II` switch swaps the doll's two hands.
 */
export function CompactGear({ kind, main, swap, state, onStateChange, craftData, below }: CompactGearProps) {
  const selectable = new Set([
    ...selectableKeys(kind, main.shown.items, main.alternatives),
    ...(swap === undefined ? [] : selectableKeys('swap', swap.shown.items, swap.alternatives)),
  ]);
  const set: WeaponSet = swap === undefined ? 0 : (state.set ?? initialWeaponSet(selectable));
  const keys = kind === 'merc' ? mercDollKeys() : playerDollKeys(set);
  const selected = shownDollSelection(state.picked, keys, selectable);

  const mainSlots = set === 1 ? DOLL_EQUIPMENT_SLOTS.filter((slot) => slot !== 'weapon' && slot !== 'shield') : DOLL_EQUIPMENT_SLOTS;
  const markersOf =
    <K extends BuildGearSlot>(section: CompactSection<K>) =>
    (slot: K) => ({
      alternatives: section.alternatives?.[slot],
      crafts: section.shown.crafts?.[slot],
      note: section.shown.notes?.[slot],
      diff: section.shown.diffs?.[slot],
    });
  const slots = [
    ...gearDollSlots({ section: kind, slots: mainSlots, items: main.shown.items, markersOf: markersOf(main) }),
    ...(set === 1 && swap !== undefined
      ? gearDollSlots({ section: 'swap', slots: WEAPON_SWAP_SLOTS, items: swap.shown.items, markersOf: markersOf(swap) })
      : []),
  ].map((slot) => ({ ...slot, selectable: selectable.has(slot.key) }));

  const ref = selected === null ? null : parseGearSlotKey(selected);
  const setLabel = (slot: BuildGearSlot) =>
    swap !== undefined && (slot === 'weapon' || slot === 'shield' || slot === 'weapon2' || slot === 'shield2')
      ? `${GEAR_SLOT_LABELS[slot]} (Set ${set === 0 ? 'I' : 'II'})`
      : GEAR_SLOT_LABELS[slot];
  let panel: ReactNode;
  if (ref === null) {
    panel = <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">No item to show.</p>;
  } else if (ref.section === 'swap') {
    panel =
      swap === undefined ? null : (
        <SelectedSlot
          key={selected}
          slot={ref.slot}
          label={setLabel(ref.slot)}
          section={swap}
          countSetPieces={false}
          craftData={craftData}
        />
      );
  } else {
    panel = <SelectedSlot key={selected} slot={ref.slot} label={setLabel(ref.slot)} section={main} countSetPieces craftData={craftData} />;
  }

  return (
    <div className="@container/gear">
      <div className={LAYOUT_CLASS}>
        <div className="flex min-w-0 flex-col gap-4 @3xl/gear:sticky @3xl/gear:top-4 @3xl/gear:self-start">
          {swap !== undefined && (
            <div className="flex max-w-md justify-center">
              <WeaponSetSwitch
                shown={set}
                onShow={(next) => {
                  onStateChange({ set: next, picked: selectionAfterSetSwitch(selected, next, selectable) });
                }}
              />
            </div>
          )}
          <GearDoll
            slots={slots}
            selected={selected}
            onSelect={(key) => {
              onStateChange({ set, picked: key });
            }}
          />
          {/* Narrow: the panel under the doll (the wide layout shows it in its own column) */}
          <div className="@3xl/gear:hidden">{panel}</div>
          {below}
        </div>
        <div className="hidden min-w-0 @3xl/gear:block">{panel}</div>
      </div>
    </div>
  );
}
