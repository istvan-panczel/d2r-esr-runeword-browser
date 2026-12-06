import { useId, useRef, type ReactNode } from 'react';
import { GearDoll } from '@/components/gear/GearDoll';
import { PaneSplitter } from '@/components/PaneSplitter';
import { useStoredPaneWidth } from '@/components/useStoredPaneWidth';
import { paneWidthStyle, type PaneLimits } from '@/lib/paneWidth';
import type { AlternativesMap, EquipmentSlot, ItemAlternative, ItemRef, WeaponSwapSlot } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import type { DisplayedSection } from '../utils/displayedSection';
import {
  compactSlotLabel,
  dollMainSlots,
  mercDollKeys,
  playerDollKeys,
  selectableKeys,
  selectionAfterSetSwitch,
  shownDollSelection,
  shownWeaponSet,
  type CompactGearState,
} from '../utils/gearSelection';
import { WEAPON_SWAP_SLOTS, parseGearSlotKey, type BuildGearSlot } from '../utils/gearTiles';
import { setPieceCounts } from '../utils/setBonuses';
import { alternativeEntries } from '../utils/slotAlternatives';
import { COMPACT_GEAR_ATTRIBUTE, revealStackedPanel } from './compactGearScroll';
import { gearDollSlots } from './gearDollSlots';
import { AlternativeEntryList } from './SlotAlternativesView';
import { SlotCell } from './SlotCell';
import { WeaponSetSwitch } from './WeaponSetSwitch';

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
 * gap and at least 22.5rem of panel: the Standard page width at 1280 px with the aside). The doll column is
 * `--build-doll-width` (24rem by default; its splitter moves it, kept between 16rem and the smaller of 32rem and half
 * the row) and the panel takes the rest up to 78.5rem minus the doll, so a narrower doll gives the panel what it loses
 * and the pair never passes 80rem (a card never stretches across a wide page). The pair only reaches that cap in a
 * gear column wider than the default 69.5rem (a custom Stats width on the Player tab); otherwise the column holds it
 * to 24rem + 44rem. Narrower, everything is one flex column (no splitter, the variable unused): the doll column's
 * wrapper is `display: contents` so its children join that column, and flex `order` puts the one panel node under the
 * doll and above the set bonuses. A container query on the section itself: the screen's `page` container exists only
 * for the Wide and Full page widths.
 */
const LAYOUT_CLASS =
  'flex flex-col gap-4 [--build-doll-width:24rem] @3xl/gear:grid @3xl/gear:grid-cols-[clamp(16rem,var(--build-doll-width),min(32rem,50%))_minmax(0,calc(78.5rem_-_var(--build-doll-width)))] @3xl/gear:gap-6';
const DOLL_COLUMN_CLASS =
  'contents @3xl/gear:sticky @3xl/gear:top-4 @3xl/gear:flex @3xl/gear:min-w-0 @3xl/gear:flex-col @3xl/gear:gap-4 @3xl/gear:self-start';

/** localStorage key of the build page's doll column width (rem), shared by the Player and Mercenary dolls; none: 24rem. */
const DOLL_WIDTH_STORAGE_KEY = 'buildPageDollWidth';
/** The doll column's limits (the `clamp()` above holds the same): under 16rem the tile names get unreadable. */
const DOLL_WIDTH_LIMITS: PaneLimits = { minRem: 16, maxRem: 32, maxFraction: 0.5 };
const DOLL_WIDTH_VAR = '--build-doll-width';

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
        flags={shown.flags?.[slot]}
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
 * panel with the selected slot's card, item list and annotations. Clicking a tile selects it (and, with the panel under
 * the doll, scrolls the panel up when it sits low on the screen); the weapon is selected first. With a weapon swap, a
 * `Set I | Set II` switch swaps the doll's two hands.
 */
export function CompactGear({ kind, main, swap, state, onStateChange, craftData, below }: CompactGearProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const dollColumnRef = useRef<HTMLDivElement>(null);
  const dollColumnId = useId();
  // The doll column's width (rem) once its splitter has moved, remembered per browser; null = the 24rem default.
  const [dollWidth, setDollWidth] = useStoredPaneWidth(DOLL_WIDTH_STORAGE_KEY, DOLL_WIDTH_LIMITS);
  const selectable = new Set([
    ...selectableKeys(kind, main.shown.items, main.alternatives),
    ...(swap === undefined ? [] : selectableKeys('swap', swap.shown.items, swap.alternatives)),
  ]);
  const set = shownWeaponSet(swap !== undefined, state.set, selectable);
  const keys = kind === 'merc' ? mercDollKeys() : playerDollKeys(set);
  const selected = shownDollSelection(state.picked, keys, selectable);

  const markersOf =
    <K extends BuildGearSlot>(section: CompactSection<K>) =>
    (slot: K) => ({
      alternatives: section.alternatives?.[slot],
      crafts: section.shown.crafts?.[slot],
      note: section.shown.notes?.[slot],
      diff: section.shown.diffs?.[slot],
    });
  const slots = [
    ...gearDollSlots({ section: kind, slots: dollMainSlots(set), items: main.shown.items, markersOf: markersOf(main) }),
    ...(set === 'II' && swap !== undefined
      ? gearDollSlots({ section: 'swap', slots: WEAPON_SWAP_SLOTS, items: swap.shown.items, markersOf: markersOf(swap) })
      : []),
  ].map((slot) => ({ ...slot, selectable: selectable.has(slot.key) }));

  // `below` is often `cond && <Block />`: a false one gets no wrapper (an empty wrapper would add a gap).
  const hasBelow = below !== undefined && below !== null && below !== false;
  const ref = selected === null ? null : parseGearSlotKey(selected);
  const label = (slot: BuildGearSlot) => compactSlotLabel(slot, set, swap !== undefined);
  let panel: ReactNode;
  if (ref === null) {
    panel = <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">No item to show.</p>;
  } else if (ref.section === 'swap') {
    panel =
      swap === undefined ? null : (
        <SelectedSlot key={selected} slot={ref.slot} label={label(ref.slot)} section={swap} countSetPieces={false} craftData={craftData} />
      );
  } else {
    panel = <SelectedSlot key={selected} slot={ref.slot} label={label(ref.slot)} section={main} countSetPieces craftData={craftData} />;
  }

  return (
    <div className="@container/gear">
      <div ref={rowRef} {...{ [COMPACT_GEAR_ATTRIBUTE]: '' }} className={LAYOUT_CLASS} style={paneWidthStyle(DOLL_WIDTH_VAR, dollWidth)}>
        <div ref={dollColumnRef} id={dollColumnId} className={DOLL_COLUMN_CLASS}>
          {swap !== undefined && (
            <div className="flex">
              <WeaponSetSwitch
                value={set}
                onChange={(next) => {
                  onStateChange({ set: next, picked: selectionAfterSetSwitch(selected, next, selectable) });
                }}
              />
            </div>
          )}
          {/* Stacked, the doll keeps its 28rem cap; side by side it fills the (resizable) column. */}
          <div data-compact-doll className="max-w-md min-w-0 @3xl/gear:max-w-none">
            <GearDoll
              slots={slots}
              selected={selected}
              onSelect={(key) => {
                onStateChange({ set, picked: key });
                if (panelRef.current !== null) revealStackedPanel(panelRef.current);
              }}
              fill
            />
          </div>
          {hasBelow && <div className="order-2 min-w-0 @3xl/gear:order-none">{below}</div>}
          {/* Last in the doll column (tab order: doll, splitter, panel); only side by side, where the column is sticky. */}
          <PaneSplitter
            rowRef={rowRef}
            paneRef={dollColumnRef}
            paneId={dollColumnId}
            side="start"
            cssVar={DOLL_WIDTH_VAR}
            limits={DOLL_WIDTH_LIMITS}
            label="Resize the gear doll"
            title="Drag to resize the gear doll; double-click to reset"
            onResize={setDollWidth}
            className="hidden @3xl/gear:flex"
            gapRem={1.5}
          />
        </div>
        {/* The one panel: under the doll (order 1, before the set bonuses) when narrow, the second column when wide. */}
        <div ref={panelRef} data-compact-panel className="order-1 min-w-0 scroll-mt-4 @3xl/gear:order-none">
          {panel}
        </div>
      </div>
    </div>
  );
}
