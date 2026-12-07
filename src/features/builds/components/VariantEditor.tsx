import { useSelector } from 'react-redux';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { selectGearView } from '@/features/settings';
import type { CraftAnnotation, EquipmentSlot, ItemRef, SlotFlags, WeaponSwapSlot } from '../buildData';
import { SKILLS_MAX_LENGTH, type CharacterClass } from '../constants';
import type { CraftDataState } from '../hooks/useCraftData';
import { PlannedItemContext, type PlannedItemDataState } from '../hooks/usePlannedItemData';
import { hasPowerOverwhelming } from '../utils/powerOverwhelming';
import { hasSanctimonious } from '../utils/sanctimonious';
import { hasHallowedAccessories } from '../utils/hallowedAccessories';
import { gearSlotTitle, type GearSelection } from '../utils/gearEditorSelection';
import type { SlotTarget, VariantDraftAction } from '../utils/variantDrafts';
import { AscendancyPicker } from './AscendancyPicker';
import { slotAnchorId, type GearSection, type SectionDraft, type VariantDraft } from './buildFormModel';
import { CharmsEditor } from './CharmsEditor';
import { CompactGearEditor } from './CompactGearEditor';
import { EquipmentGrid } from './EquipmentGrid';
import { GearViewSwitch } from './GearViewSwitch';
import { SkillTreeEditor } from './SkillTreeEditor';
import { SlotAlternativesEditor } from './SlotAlternativesEditor';
import { SpecializationEditor } from './SpecializationEditor';
import { StatsEditor } from './StatsEditor';
import { WeaponSwapGrid } from './WeaponSwapGrid';

interface VariantEditorProps {
  readonly draft: VariantDraft;
  /** The draft's position, which every dispatched action targets. */
  readonly index: number;
  readonly characterClass: CharacterClass | '';
  readonly craftData: CraftDataState;
  /** The planner bundles (usePlannedItemData), for the planned items' cards */
  readonly plannedData: PlannedItemDataState;
  /** Offer "Fill from a save file" in the stats card (the form was not started from a save) */
  readonly disabled: boolean;
  readonly dispatch: (action: VariantDraftAction) => void;
  /** The Compact gear view's selected slot and shown weapon set (kept by the form across variants, for "Go to slot"). */
  readonly gearSelection: GearSelection;
  readonly onGearSelectionChange: (selection: GearSelection) => void;
}

/** Everything one variant owns: skills, character stats, the three gear sections (with alternatives), charms, ascendancy and specialization. */
export function VariantEditor({
  draft,
  index,
  characterClass,
  craftData,
  plannedData,
  disabled,
  dispatch,
  gearSelection,
  onGearSelectionChange,
}: VariantEditorProps) {
  const gearView = useSelector(selectGearView);
  const target = (section: GearSection, slot: EquipmentSlot | WeaponSwapSlot): SlotTarget => ({ variant: index, section, slot });

  // Props shared by the three grids: main item, note, crafts and flags of a slot, and its alternatives footer.
  // `sectionItems` (player / merc) lets a set alternative's preview count its set pieces.
  const gridProps = <K extends EquipmentSlot | WeaponSwapSlot>(
    section: GearSection,
    maps: SectionDraft<K>,
    sectionItems?: Partial<Record<EquipmentSlot, ItemRef | null>>
  ) => ({
    items: maps.items,
    notes: maps.notes,
    crafts: maps.crafts,
    flags: maps.flags,
    craftData,
    disabled,
    slotAnchorId: (slot: K) => slotAnchorId(section, slot),
    slotName: (slot: K) => gearSlotTitle(section, slot),
    onChange: (slot: K, ref: ItemRef | null) => {
      dispatch({ ...target(section, slot), type: 'setSlot', ref });
    },
    onNoteChange: (slot: K, text: string) => {
      dispatch({ ...target(section, slot), type: 'setSlotNote', text });
    },
    onCraftsChange: (slot: K, crafts: readonly CraftAnnotation[]) => {
      dispatch({ ...target(section, slot), type: 'setSlotCrafts', crafts });
    },
    onFlagsChange: (slot: K, flags: SlotFlags | undefined) => {
      dispatch({ ...target(section, slot), type: 'setSlotFlags', flags });
    },
    renderSlotFooter: (slot: K) => (
      <SlotAlternativesEditor
        target={target(section, slot)}
        mainItem={maps.items[slot] ?? null}
        alternatives={maps.alternatives[slot] ?? []}
        sectionItems={sectionItems}
        craftData={craftData}
        disabled={disabled}
        dispatch={dispatch}
      />
    ),
  });

  const plannedContext = {
    data: plannedData,
    powerOverwhelming: hasPowerOverwhelming({ specialization: draft.specialization ?? undefined }),
    sanctimonious: hasSanctimonious({ specialization: draft.specialization ?? undefined }),
    hallowedAccessories: hasHallowedAccessories({ specialization: draft.specialization ?? undefined }),
    craftLookups: craftData.lookups,
    craftStatus: craftData.status,
  };

  return (
    <PlannedItemContext value={plannedContext}>
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <Label htmlFor="build-skills">Skills (optional)</Label>
          <Textarea
            id="build-skills"
            value={draft.skills}
            maxLength={SKILLS_MAX_LENGTH}
            rows={4}
            placeholder="e.g. 20 Blessed Hammer, 20 Vigor, 20 Concentration, 1pt Holy Shield..."
            disabled={disabled}
            onChange={(event) => {
              dispatch({ type: 'setSkills', variant: index, skills: event.target.value });
            }}
          />
          <p className="text-xs text-muted-foreground">
            {draft.skills.length}/{SKILLS_MAX_LENGTH}
          </p>
          <SkillTreeEditor
            characterClass={characterClass}
            levelText={draft.levelText}
            skillPoints={draft.skillPoints}
            disabled={disabled}
            onLevelTextChange={(levelText) => {
              dispatch({ type: 'setLevelText', variant: index, levelText });
            }}
            onSkillPointsChange={(skillPoints) => {
              dispatch({ type: 'setSkillPoints', variant: index, skillPoints });
            }}
          />
        </section>

        <StatsEditor stats={draft.stats} index={index} variantKey={draft.key} disabled={disabled} dispatch={dispatch} />

        {gearView === 'compact' ? (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Gear</h2>
              <GearViewSwitch />
            </div>
            <p className="text-sm text-muted-foreground">
              Select a slot, then search uniques, mythicals, set items, runewords and gemwords, type a custom name, craft a magic or rare
              item, or paste an item code from the Item Planner. Each slot can list alternative items.
            </p>
            <CompactGearEditor
              draft={draft}
              index={index}
              craftData={craftData}
              disabled={disabled}
              dispatch={dispatch}
              selection={gearSelection}
              onSelectionChange={onGearSelectionChange}
            />
          </section>
        ) : (
          <>
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Player Gear</h2>
                <GearViewSwitch />
              </div>
              <p className="text-sm text-muted-foreground">
                Search uniques, mythicals, set items, runewords and gemwords, type a custom name, craft a magic or rare item, or paste an
                item code from the Item Planner. Each slot can list alternative items.
              </p>
              <EquipmentGrid {...gridProps('player', draft.player, draft.player.items)} />
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Weapon Swap</h2>
              <WeaponSwapGrid {...gridProps('swap', draft.swap)} />
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Mercenary Gear</h2>
              <EquipmentGrid {...gridProps('merc', draft.merc, draft.merc.items)} />
            </section>
          </>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Charms</h2>
          <CharmsEditor
            value={draft.charms}
            disabled={disabled}
            onChange={(charms) => {
              dispatch({ type: 'setCharms', variant: index, charms });
            }}
          />
        </section>

        <section className="flex flex-col gap-2">
          <Label>Ascendancy (optional)</Label>
          <AscendancyPicker
            value={draft.ascendancy}
            disabled={disabled}
            onChange={(ascendancy) => {
              dispatch({ type: 'setAscendancy', variant: index, ascendancy });
            }}
          />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Specialization</h2>
          <p className="text-sm text-muted-foreground">Optional: one tree, then one perk per row.</p>
          <SpecializationEditor
            value={draft.specialization}
            levelText={draft.levelText}
            disabled={disabled}
            onChange={(specialization) => {
              dispatch({ type: 'setSpecialization', variant: index, specialization });
            }}
          />
        </section>
      </div>
    </PlannedItemContext>
  );
}
