import { useRef } from 'react';
import { GearDoll } from '@/components/gear/GearDoll';
import { SegmentedControl, type SegmentedOption } from '@/features/loot-filter/components/rules/conditions/SegmentedControl';
import type { CraftAnnotation, EquipmentSlot, ItemRef } from '../buildData';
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
  type WeaponSet,
} from '../utils/gearEditorSelection';
import type { BuildGearSlot } from '../utils/gearTiles';
import { setPieceCounts } from '../utils/setBonuses';
import type { VariantDraftAction } from '../utils/variantDrafts';
import { slotAnchorId, type GearSection, type SectionDraft, type VariantDraft } from './buildFormModel';
import { COMPACT_GEAR_ATTRIBUTE, revealStackedPanel } from './compactGearScroll';
import { gearDollSlots } from './gearDollSlots';
import { SlotAlternativesEditor } from './SlotAlternativesEditor';
import { SlotCell } from './SlotCell';

const SIDE_OPTIONS: readonly SegmentedOption<GearSide>[] = [
  { value: 'player', label: 'Player' },
  { value: 'merc', label: 'Mercenary' },
];

const SET_OPTIONS: readonly SegmentedOption<WeaponSet>[] = [
  { value: 'I', label: 'Set I', title: 'The main weapon and shield' },
  { value: 'II', label: 'Set II', title: 'The weapon swap' },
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
  const panelRef = useRef<HTMLDivElement>(null);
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
    <div {...{ [COMPACT_GEAR_ATTRIBUTE]: '' }} className="grid scroll-mt-4 items-start gap-4 @5xl/page:grid-cols-[28rem_minmax(0,44rem)]">
      <div data-compact-doll className="flex min-w-0 flex-col gap-3 @5xl/page:sticky @5xl/page:top-4">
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
            <SegmentedControl
              aria-label="Weapon set shown"
              className="h-8"
              value={selection.weaponSet}
              options={SET_OPTIONS}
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
        />
      </div>

      <div
        ref={panelRef}
        id={slotAnchorId(section, slot)}
        data-compact-panel
        aria-label={`Editing ${gearSelectionTitle(selection)}`}
        role="region"
        className="flex w-full max-w-176 min-w-0 scroll-mt-4 flex-col gap-3 rounded-xl border p-3 sm:p-4"
      >
        <h3 className="font-semibold">{gearSelectionTitle(selection)}</h3>
        {/* Keyed by the slot: the cell's and the alternatives' local state (expanded row, saved-snapshot toggle) reset per slot. */}
        <SlotCell
          key={selection.key}
          label="Main item"
          slot={slot}
          item={item}
          setPieces={setPieces}
          disabled={disabled}
          note={maps.notes[slot]}
          crafts={maps.crafts[slot]}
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
          footer={
            <SlotAlternativesEditor
              key={selection.key}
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
