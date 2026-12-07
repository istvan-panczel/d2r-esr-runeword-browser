import { useId, useRef } from 'react';
import { cn } from '@/lib/utils';
import { GearDoll } from '@/components/gear/GearDoll';
import { PaneSplitter } from '@/components/PaneSplitter';
import { useStoredPaneWidth } from '@/components/useStoredPaneWidth';
import { paneWidthStyle, type PaneLimits } from '@/lib/paneWidth';
import { SegmentedControl, type SegmentedOption } from '@/features/loot-filter/components/rules/conditions/SegmentedControl';
import type { CraftAnnotation, EquipmentSlot, ItemRef, SlotFlags } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import {
  dollPartsOf,
  gearSelectionTitle,
  gearSideOf,
  selectGearSide,
  selectGearSlot,
  selectWeaponSet,
  selectedSlotOf,
  type GearSelection,
  type GearSide,
} from '../utils/gearEditorSelection';
import type { BuildGearSlot } from '../utils/gearTiles';
import { setPieceCounts } from '../utils/setBonuses';
import type { VariantDraftAction } from '../utils/variantDrafts';
import { slotAnchorId, type GearSection, type SectionDraft, type VariantDraft } from './buildFormModel';
import { COMPACT_GEAR_ATTRIBUTE, revealStackedPanel } from './compactGearScroll';
import { gearDollSlots } from './gearDollSlots';
import { SlotAlternativesEditor } from './SlotAlternativesEditor';
import { SlotCell } from './SlotCell';
import { WeaponSetSwitch } from './WeaponSetSwitch';

/** localStorage key of the doll column's chosen width (rem); none: the 28rem default. */
const DOLL_WIDTH_STORAGE_KEY = 'buildEditorDollWidth';
/**
 * The doll column's limits: under 16rem the tiles' names get unreadable, past 36rem (or half the row) the doll only
 * gets emptier. The grid's `clamp()` below holds the same values.
 */
const DOLL_WIDTH_LIMITS: PaneLimits = { minRem: 16, maxRem: 36, maxFraction: 0.5 };
const DOLL_WIDTH_VAR = '--build-editor-doll-width';

const SIDE_OPTIONS: readonly SegmentedOption<GearSide>[] = [
  { value: 'player', label: 'Player' },
  { value: 'merc', label: 'Mercenary' },
];

/** A section's maps with the slot type widened, so one slot of any section can be read and drawn the same way. */
function sectionMaps(draft: VariantDraft, section: GearSection): SectionDraft<BuildGearSlot> {
  return draft[section];
}

/** The player / merc section's main items, so a set item counts its pieces (the weapon swap counts none, as in Full view). */
function setSectionItems(draft: VariantDraft, section: GearSection): Partial<Record<EquipmentSlot, ItemRef | null>> | undefined {
  return section === 'swap' ? undefined : draft[section].items;
}

interface CompactGearEditorProps {
  readonly draft: VariantDraft;
  /** The draft's position, which every dispatched action targets. */
  readonly index: number;
  readonly craftData: CraftDataState;
  readonly disabled: boolean;
  readonly dispatch: (action: VariantDraftAction) => void;
  /** The selected slot and the shown weapon set (kept by the form, so "Go to slot" can select one). */
  readonly selection: GearSelection;
  readonly onSelectionChange: (selection: GearSelection) => void;
}

/**
 * The Compact gear view of the editor: one paperdoll (Player with a Set I / Set II switch, or Mercenary) and ONE panel
 * that edits the selected slot, beside the doll on wide pages and under it on narrow ones. The panel is the Full view's
 * slot cell (picker, base and sockets, item card, crafting, note) with the slot's alternatives editor.
 */
export function CompactGearEditor({ draft, index, craftData, disabled, dispatch, selection, onSelectionChange }: CompactGearEditorProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const dollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const dollId = useId();
  // The doll column's width (rem) once its splitter has moved, remembered per browser; null = the 28rem default.
  const [dollWidth, setDollWidth] = useStoredPaneWidth(DOLL_WIDTH_STORAGE_KEY, DOLL_WIDTH_LIMITS);
  const side = gearSideOf(selection);
  const selected = selectedSlotOf(selection);
  const { section, slot } = selected;
  const maps = sectionMaps(draft, section);
  const item = maps.items[slot] ?? null;
  const sectionItems = setSectionItems(draft, section);
  const setPieces = item?.type === 'set' && sectionItems !== undefined ? setPieceCounts(sectionItems).get(item.snapshot.setId) : undefined;
  const target = { variant: index, section, slot };

  const dollSlots = dollPartsOf(selection).flatMap((part) => {
    const partMaps = sectionMaps(draft, part.section);
    return gearDollSlots({
      section: part.section,
      slots: part.slots,
      items: partMaps.items,
      markersOf: (partSlot) => ({
        alternatives: partMaps.alternatives[partSlot],
        crafts: partMaps.crafts[partSlot],
        note: partMaps.notes[partSlot],
      }),
      emptySelectable: true,
    });
  });

  return (
    // Side by side from @5xl/page: the doll column is `--build-editor-doll-width` (28rem by default; the splitter moves it,
    // kept between 16rem and the smaller of 36rem and half the row) and the panel takes the rest up to 72rem minus the
    // doll, so the two keep the default's 73rem together: a narrower doll gives the panel what it loses, and the default
    // look (28rem + 44rem) is unchanged. Stacked below @5xl (no splitter): the doll 28rem at most, the panel 44rem.
    <div
      ref={rowRef}
      {...{ [COMPACT_GEAR_ATTRIBUTE]: '' }}
      className={cn(
        'grid scroll-mt-4 items-start gap-4 [--build-editor-doll-width:28rem]',
        '@5xl/page:grid-cols-[clamp(16rem,var(--build-editor-doll-width),min(36rem,50%))_minmax(0,calc(72rem_-_var(--build-editor-doll-width)))]'
      )}
      style={paneWidthStyle(DOLL_WIDTH_VAR, dollWidth)}
    >
      <div
        ref={dollRef}
        id={dollId}
        data-compact-doll
        className="relative flex w-full max-w-md min-w-0 flex-col gap-3 @5xl/page:sticky @5xl/page:top-4 @5xl/page:max-w-none"
      >
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            aria-label="Gear shown"
            className="h-8"
            value={side}
            options={SIDE_OPTIONS}
            onChange={(next) => {
              onSelectionChange(selectGearSide(selection, next));
            }}
          />
          {side === 'player' && (
            <WeaponSetSwitch
              value={selection.weaponSet}
              onChange={(next) => {
                onSelectionChange(selectWeaponSet(selection, next));
              }}
            />
          )}
        </div>
        <GearDoll
          slots={dollSlots}
          selected={selection.key}
          onSelect={(key) => {
            onSelectionChange(selectGearSlot(selection, key));
            if (panelRef.current !== null) revealStackedPanel(panelRef.current);
          }}
          fill
        />
        {/* Last in the doll column, so the tab order runs doll, splitter, panel. */}
        <PaneSplitter
          rowRef={rowRef}
          paneRef={dollRef}
          paneId={dollId}
          side="start"
          cssVar={DOLL_WIDTH_VAR}
          limits={DOLL_WIDTH_LIMITS}
          label="Resize the gear doll"
          title="Drag to resize the gear doll; double-click to reset"
          onResize={setDollWidth}
          className="hidden @5xl/page:flex"
        />
      </div>

      <div
        ref={panelRef}
        id={slotAnchorId(section, slot)}
        data-compact-panel
        aria-labelledby={titleId}
        role="region"
        className="flex w-full max-w-176 min-w-0 scroll-mt-4 @5xl/page:max-w-none flex-col gap-3 rounded-xl border p-3 sm:p-4"
      >
        <h3 id={titleId} className="font-semibold">
          {gearSelectionTitle(selection)}
        </h3>
        {/* Keyed by the slot: the cell's local state and its footer's (the alternatives' expanded row, saved-snapshot toggle) reset per slot. */}
        <SlotCell
          key={selection.key}
          label="Main item"
          slotName={gearSelectionTitle(selection)}
          slot={slot}
          item={item}
          setPieces={setPieces}
          disabled={disabled}
          note={maps.notes[slot]}
          crafts={maps.crafts[slot]}
          flags={maps.flags[slot]}
          craftData={craftData}
          onChange={(ref: ItemRef | null) => {
            dispatch({ ...target, type: 'setSlot', ref });
          }}
          onNoteChange={(text: string) => {
            dispatch({ ...target, type: 'setSlotNote', text });
          }}
          onCraftsChange={(crafts: readonly CraftAnnotation[]) => {
            dispatch({ ...target, type: 'setSlotCrafts', crafts });
          }}
          onFlagsChange={(flags: SlotFlags | undefined) => {
            dispatch({ ...target, type: 'setSlotFlags', flags });
          }}
          footer={
            <SlotAlternativesEditor
              target={target}
              mainItem={item}
              alternatives={maps.alternatives[slot] ?? []}
              sectionItems={sectionItems}
              craftData={craftData}
              disabled={disabled}
              dispatch={dispatch}
            />
          }
        />
      </div>
    </div>
  );
}
