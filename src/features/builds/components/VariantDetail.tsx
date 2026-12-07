import { useId, useRef, useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { PaneSplitter } from '@/components/PaneSplitter';
import { useStoredPaneWidth } from '@/components/useStoredPaneWidth';
import { paneWidthStyle, type PaneLimits } from '@/lib/paneWidth';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SectionHeader } from '@/components/SectionHeader';
import { selectGearView } from '@/features/settings';
import type { AlternativesMap, EquipmentSlot, ItemAlternative, ItemRef, VariantData, WeaponSwapSlot } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import { PlannedItemContext, type PlannedItemDataState } from '../hooks/usePlannedItemData';
import type { SkillTreeState } from '../hooks/useSkillTree';
import type { SpecializationsState } from '../hooks/useSpecializations';
import { compactItems } from '../utils/buildSnapshot';
import { variantHasStats } from '../utils/buildVariants';
import { ascendancyTabLabel, availableDetailTabs, hasDescriptionText, shownDetailTab, type DetailTab } from '../utils/detailTabs';
import {
  displayedSection,
  sectionHasAlternatives,
  setPiecesIfWorn,
  type DisplayedSection,
  type SlotPicks,
} from '../utils/displayedSection';
import { INITIAL_COMPACT_GEAR_STATE, type CompactGearState } from '../utils/gearSelection';
import type { ItemDiff, VariantItemDiffs } from '../utils/itemDiff';
import { hasPowerOverwhelming } from '../utils/powerOverwhelming';
import { hasSanctimonious } from '../utils/sanctimonious';
import { hasHallowedAccessories } from '../utils/hallowedAccessories';
import { hasSetItems } from '../utils/setBonuses';
import { hasSkillPoints } from '../utils/skillTree';
import { AscendancyDisplay } from './AscendancyDisplay';
import { BuildCharms } from './BuildCharms';
import { CompactGear } from './CompactGear';
import { EquipmentGrid } from './EquipmentGrid';
import { GearViewSwitch } from './GearViewSwitch';
import { SetBonusesBlock } from './SetBonusesBlock';
import { SkillTreeDisplay } from './SkillTreeDisplay';
import { SlotAlternativeLabel, SlotAlternativesView } from './SlotAlternativesView';
import { SpecializationDisplay } from './SpecializationDisplay';
import { StatsDisplay } from './StatsDisplay';
import { WeaponSwapGrid } from './WeaponSwapGrid';

export type { DetailTab } from '../utils/detailTabs';

const hasText = (value: string | null | undefined): boolean => value !== null && value !== undefined && value.trim().length > 0;

/*
 * The Player tab is a two-track grid from `lg`: the gear column (Equipment, then Charms) and the Stats column; below
 * `lg` one column, Stats last. Without stats it is a single column.
 *
 * The Stats track reads `--build-stats-width`, set only once its splitter has moved (a width the viewer chose, between
 * 16rem and half the row); the gear column then takes the rest of the row. Unset, the `var()` fallback is each view's
 * default, so the default tracks are the ones below. Stats is never wider than half the row, chosen or default (on
 * rows past 142rem / 243rem the default would be), so the splitter's bounds and the rendered width always agree:
 *
 * - Compact gear view: the gear column grows up to the compact view's own width (69.5rem: the doll's 24rem, the gap
 *   and the panel's 44rem) and Stats takes whatever is left, never less than 24rem, so on wide pages its groups wrap
 *   into 2 or 3 columns; when the row is narrower than both, the gear column gives way first. That is
 *   `minmax(0,69.5rem) minmax(24rem,1fr)`, written as `minmax(0,1fr)` + Stats at `max(24rem, 100% - 71rem)`.
 * - Full gear view: Stats stays 24rem. On pages of 2400 px and up (Wide and Full page widths; the `page` container is
 *   set by the screen only for them) with player gear and a weapon swap, the swap sits beside the gear, so five equal
 *   slot columns use the width. Without one of them the three paperdoll columns would stretch across an ultrawide
 *   window, so the gear column stops at 120rem and Stats takes the rest (`minmax(0,120rem) minmax(24rem,1fr)`, written
 *   as `minmax(0,1fr)` + Stats at `max(24rem, 100% - 121.5rem)`).
 */
const GEAR_SIDE_BY_SIDE_CLASS =
  'flex flex-col gap-6 @10xl/page:grid @10xl/page:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @10xl/page:items-start';
const FULL_STATS_TRACKS = 'lg:grid-cols-[minmax(0,1fr)_clamp(16rem,var(--build-stats-width,24rem),50%)]';
const PLAYER_TAB_CLASS = {
  stats: {
    fill: `grid grid-cols-1 gap-6 ${FULL_STATS_TRACKS}`,
    capped: `grid grid-cols-1 gap-6 ${FULL_STATS_TRACKS} @10xl/page:grid-cols-[minmax(0,1fr)_clamp(16rem,var(--build-stats-width,max(24rem,100%_-_121.5rem)),50%)]`,
  },
  noStats: { fill: 'flex flex-col gap-6', capped: 'flex flex-col gap-6 @10xl/page:max-w-[120rem]' },
} as const;
/*
 * Stats beside the gear stays in view while the gear and charms scroll (sticky); when it is taller than the window it
 * scrolls on its own instead of hiding its lower groups until the end of the page. The sticky wrapper holds the
 * splitter (outside the scrolling aside, so it is neither clipped nor scrolled away) and the scrolling aside.
 */
const STATS_COLUMN_CLASS = 'relative min-w-0 lg:sticky lg:top-4 lg:self-start';
const STATS_SCROLL_CLASS =
  'min-w-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto';
/** localStorage key of the Stats column's chosen width (rem), shared by both gear views; none: the view's default. */
const STATS_WIDTH_STORAGE_KEY = 'buildPageStatsWidth';
/** The Stats column's limits (the tracks' `clamp()` holds the same): under 16rem the stat lines get unreadable. */
const STATS_WIDTH_LIMITS: PaneLimits = { minRem: 16, maxFraction: 0.5 };
const STATS_WIDTH_VAR = '--build-stats-width';
/** The Compact gear view's width (the doll's 24rem, the gap and the panel's 44rem), for capping the column it sits in. */
const COMPACT_GEAR_MAX_CLASS = 'max-w-[69.5rem]';
const COMPACT_PLAYER_TAB_CLASS = {
  stats: 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_clamp(16rem,var(--build-stats-width,max(24rem,100%_-_71rem)),50%)]',
  noStats: `flex flex-col gap-6 ${COMPACT_GEAR_MAX_CLASS}`,
} as const;

type SectionId = 'items' | 'weaponSwap' | 'mercenary';
type SectionPicks = Readonly<Record<SectionId, SlotPicks<string>>>;
const NO_PICKS: SectionPicks = { items: {}, weaponSwap: {}, mercenary: {} };

interface SlotRenderers<K extends string> {
  readonly renderSlotFooter?: (slot: K) => ReactNode;
  readonly renderSlotLabelExtra?: (slot: K) => ReactNode;
}

interface VariantDetailProps {
  readonly variant: VariantData;
  /** The build has more than one variant (the empty-gear message then speaks of "this variant"). */
  readonly multiVariant: boolean;
  readonly characterClass: string;
  /** The active variant's version diffs; undefined until they (and the local data) are ready. */
  readonly diffs: VariantItemDiffs | undefined;
  readonly craftData: CraftDataState;
  /** The planner bundles (usePlannedItemData), for the planned items' cards */
  readonly plannedData: PlannedItemDataState;
  readonly skillData: SkillTreeState;
  readonly specializationData: SpecializationsState;
  /** The build's description (shared by every variant); a non-blank one gets the last tab. */
  readonly description: string | null;
  /** The tab choice lives in the screen so it survives a variant switch; unavailable tabs fall back to Player. */
  readonly tab: DetailTab;
  readonly onTabChange: (tab: DetailTab) => void;
}

/**
 * Everything the detail page shows for one variant: the Player / Skills / ascendancy / Mercenary / Specialization / Description tabs. Keyed by the variant
 * index in the screen, so the swapped-in alternatives and "Show all" toggles reset on a variant switch.
 */
export function VariantDetail({
  variant,
  multiVariant,
  characterClass,
  diffs,
  craftData,
  plannedData,
  skillData,
  specializationData,
  description,
  tab,
  onTabChange,
}: VariantDetailProps) {
  // View-only alternative picks per section and slot (never saved), and the slots showing every alternative.
  const [picks, setPicks] = useState<SectionPicks>(NO_PICKS);
  const [showAll, setShowAll] = useState<ReadonlySet<string>>(() => new Set());
  // The Compact gear view's shown weapon set and selected slot, per doll (kept across tab and view switches).
  const [playerDoll, setPlayerDoll] = useState<CompactGearState>(INITIAL_COMPACT_GEAR_STATE);
  const [mercDoll, setMercDoll] = useState<CompactGearState>(INITIAL_COMPACT_GEAR_STATE);
  const compact = useSelector(selectGearView) === 'compact';
  // The Stats column's width (rem) once its splitter has moved, remembered per browser; null = the view's default.
  const [statsWidth, setStatsWidth] = useStoredPaneWidth(STATS_WIDTH_STORAGE_KEY, STATS_WIDTH_LIMITS);
  const playerRowRef = useRef<HTMLDivElement>(null);
  const statsColumnRef = useRef<HTMLDivElement>(null);
  const statsColumnId = useId();

  const pick = (section: SectionId, slot: string, index: number) => {
    setPicks((previous) => ({ ...previous, [section]: { ...previous[section], [slot]: index } }));
  };
  const toggleShowAll = (section: SectionId, slot: string) => {
    const key = `${section}.${slot}`;
    const on = !showAll.has(key);
    setShowAll((previous) => {
      const next = new Set(previous);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
    // "Show all" lists the main item first, so the slot goes back to showing it.
    if (on) pick(section, slot, -1);
  };

  /** The footer and label tag of the slots with alternatives; none for a section without any (it renders as before). */
  const slotRenderers = <K extends EquipmentSlot | WeaponSwapSlot>(
    section: SectionId,
    main: { readonly items: Partial<Record<K, ItemRef | null>>; readonly notes: Partial<Record<K, string>> | undefined },
    alternatives: AlternativesMap<K> | undefined,
    alternativeDiffs: Partial<Record<K, readonly ItemDiff[]>> | undefined,
    shown: DisplayedSection<K>,
    setPiecesFor?: (slot: K, ref: ItemRef) => number | undefined
  ): SlotRenderers<K> => {
    if (!sectionHasAlternatives(alternatives)) return {};
    return {
      renderSlotFooter: (slot) => {
        const list = alternatives?.[slot] ?? [];
        if (list.length === 0) return null;
        return (
          <SlotAlternativesView
            slot={slot}
            mainItem={main.items[slot] ?? null}
            mainNote={main.notes?.[slot]}
            alternatives={list}
            alternativeDiffs={alternativeDiffs?.[slot]}
            shownIndex={shown.shownIndex[slot] ?? -1}
            onPick={(index) => {
              pick(section, slot, index);
            }}
            showAll={showAll.has(`${section}.${slot}`)}
            onToggleShowAll={() => {
              toggleShowAll(section, slot);
            }}
            craftData={craftData}
            setPiecesFor={
              setPiecesFor === undefined
                ? undefined
                : (ref) => {
                    return setPiecesFor(slot, ref);
                  }
            }
          />
        );
      },
      renderSlotLabelExtra: (slot) => {
        const list: readonly ItemAlternative[] = alternatives?.[slot] ?? [];
        const count = list.length;
        if (count === 0) return null;
        return (
          <SlotAlternativeLabel
            shownIndex={shown.shownIndex[slot] ?? -1}
            count={count}
            showAll={showAll.has(`${section}.${slot}`)}
            onBackToMain={() => {
              pick(section, slot, -1);
            }}
          />
        );
      },
    };
  };

  const playerMain = { items: variant.items ?? {}, notes: variant.itemNotes };
  const swapMain = { items: variant.weaponSwap ?? {}, notes: variant.weaponSwapNotes };
  const mercMain = { items: variant.mercenary ?? {}, notes: variant.mercenaryNotes };
  // What each section shows with the picks applied: it feeds the grids and the set bonuses alike.
  const player = displayedSection<EquipmentSlot>({
    ...playerMain,
    crafts: variant.itemCrafts,
    flags: variant.itemFlags,
    diffs: diffs?.items,
    alternatives: variant.itemAlternatives,
    alternativeDiffs: diffs?.alternatives.items,
    picks: picks.items,
  });
  const swap = displayedSection<WeaponSwapSlot>({
    ...swapMain,
    crafts: variant.weaponSwapCrafts,
    flags: variant.weaponSwapFlags,
    diffs: diffs?.weaponSwap,
    alternatives: variant.weaponSwapAlternatives,
    alternativeDiffs: diffs?.alternatives.weaponSwap,
    picks: picks.weaponSwap,
  });
  const merc = displayedSection<EquipmentSlot>({
    ...mercMain,
    crafts: variant.mercenaryCrafts,
    flags: variant.mercenaryFlags,
    diffs: diffs?.mercenary,
    alternatives: variant.mercenaryAlternatives,
    alternativeDiffs: diffs?.alternatives.mercenary,
    picks: picks.mercenary,
  });

  const hasPlayerGear = Object.keys(compactItems(playerMain.items)).length > 0 || sectionHasAlternatives(variant.itemAlternatives);
  const hasSwap = Object.keys(compactItems(swapMain.items)).length > 0 || sectionHasAlternatives(variant.weaponSwapAlternatives);
  const hasMercGear = Object.keys(compactItems(mercMain.items)).length > 0;
  const hasMercItems = hasMercGear || sectionHasAlternatives(variant.mercenaryAlternatives);
  const charms = variant.charms ?? [];
  const ascendancyName = variant.ascendancy ?? null;
  const skills = variant.skills ?? null;
  const level = variant.level ?? null;
  const skillPoints = variant.skillPoints;
  const hasSkillText = hasText(skills);
  const { specialization } = variant;
  // Stats sit beside the gear and charms on wide screens (below them on narrow ones).
  const hasStats = variantHasStats(variant);
  const gearSideBySide = hasPlayerGear && hasSwap;
  const availableTabs = availableDetailTabs(variant, description);
  const hasSkills = availableTabs.includes('skills');
  const hasMercTab = availableTabs.includes('mercenary');
  const activeTab = shownDetailTab(tab, availableTabs);
  const plannedContext = {
    data: plannedData,
    powerOverwhelming: hasPowerOverwhelming(variant),
    sanctimonious: hasSanctimonious(variant),
    hallowedAccessories: hasHallowedAccessories(variant),
    craftLookups: craftData.lookups,
    craftStatus: craftData.status,
  };

  return (
    <PlannedItemContext value={plannedContext}>
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          onTabChange(value as DetailTab);
        }}
        className="gap-4"
      >
        {availableTabs.length > 1 && (
          // The row scrolls sideways when the labels don't fit (a phone with every tab and a long ascendancy name).
          <div className="overflow-x-auto">
            <TabsList className="w-max min-w-full sm:min-w-0">
              <TabsTrigger value="player" className="sm:px-4">
                Player
              </TabsTrigger>
              {hasSkills && (
                <TabsTrigger value="skills" className="sm:px-4">
                  Skills
                </TabsTrigger>
              )}
              {ascendancyName !== null && availableTabs.includes('ascendancy') && (
                <TabsTrigger value="ascendancy" className="sm:px-4">
                  {ascendancyTabLabel(ascendancyName)}
                </TabsTrigger>
              )}
              {hasMercTab && (
                <TabsTrigger value="mercenary" className="sm:px-4">
                  Mercenary
                </TabsTrigger>
              )}
              {specialization !== undefined && (
                <TabsTrigger value="specialization" className="sm:px-4">
                  Specialization
                </TabsTrigger>
              )}
              {hasDescriptionText(description) && (
                <TabsTrigger value="description" className="sm:px-4">
                  Description
                </TabsTrigger>
              )}
            </TabsList>
          </div>
        )}

        <TabsContent value="player">
          <div
            className={
              compact
                ? COMPACT_PLAYER_TAB_CLASS[hasStats ? 'stats' : 'noStats']
                : PLAYER_TAB_CLASS[hasStats ? 'stats' : 'noStats'][gearSideBySide ? 'fill' : 'capped']
            }
            ref={playerRowRef}
            style={paneWidthStyle(STATS_WIDTH_VAR, statsWidth)}
          >
            <div className="flex min-w-0 flex-col gap-6">
              <section>
                <SectionHeader title="Equipment" action={hasPlayerGear || hasSwap ? <GearViewSwitch /> : undefined} />
                {hasPlayerGear || hasSwap ? (
                  compact ? (
                    <CompactGear
                      kind="player"
                      main={{
                        shown: player,
                        main: playerMain,
                        alternatives: variant.itemAlternatives,
                        onPick: (slot, index) => {
                          pick('items', slot, index);
                        },
                      }}
                      swap={
                        hasSwap
                          ? {
                              shown: swap,
                              main: swapMain,
                              alternatives: variant.weaponSwapAlternatives,
                              onPick: (slot, index) => {
                                pick('weaponSwap', slot, index);
                              },
                            }
                          : undefined
                      }
                      state={playerDoll}
                      onStateChange={setPlayerDoll}
                      craftData={craftData}
                      below={
                        hasSetItems(player.items) && <SetBonusesBlock items={player.items} columnsClassName="grid-cols-1" className="" />
                      }
                    />
                  ) : (
                    <div className={gearSideBySide ? GEAR_SIDE_BY_SIDE_CLASS : 'flex flex-col gap-6'}>
                      {hasPlayerGear && (
                        <div>
                          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Player Gear</h3>
                          <EquipmentGrid
                            items={player.items}
                            diffs={player.diffs}
                            notes={player.notes}
                            crafts={player.crafts}
                            flags={player.flags}
                            craftData={craftData}
                            {...slotRenderers(
                              'items',
                              playerMain,
                              variant.itemAlternatives,
                              diffs?.alternatives.items,
                              player,
                              (slot, ref) => setPiecesIfWorn(player.items, slot, ref)
                            )}
                          />
                          {hasSetItems(player.items) && <SetBonusesBlock items={player.items} />}
                        </div>
                      )}
                      {hasSwap && (
                        <div>
                          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Weapon Swap</h3>
                          <WeaponSwapGrid
                            items={swap.items}
                            diffs={swap.diffs}
                            notes={swap.notes}
                            crafts={swap.crafts}
                            flags={swap.flags}
                            craftData={craftData}
                            {...slotRenderers('weaponSwap', swapMain, variant.weaponSwapAlternatives, diffs?.alternatives.weaponSwap, swap)}
                          />
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {`No ${hasMercGear ? 'player gear' : 'gear'} has been added to ${multiVariant ? 'this variant' : 'this build'} yet.`}
                  </p>
                )}
              </section>

              {charms.length > 0 && <BuildCharms charms={charms} />}
            </div>

            {variant.stats !== undefined && (
              <div ref={statsColumnRef} id={statsColumnId} className={STATS_COLUMN_CLASS}>
                {/* First in the column (tab order: gear, splitter, stats); in the gap left of it, only beside the gear. */}
                <PaneSplitter
                  rowRef={playerRowRef}
                  paneRef={statsColumnRef}
                  paneId={statsColumnId}
                  side="end"
                  cssVar={STATS_WIDTH_VAR}
                  limits={STATS_WIDTH_LIMITS}
                  label="Resize the stats column"
                  title="Drag to resize the stats column; double-click to reset"
                  onResize={setStatsWidth}
                  className="hidden lg:flex"
                  gapRem={1.5}
                />
                {/* Focusable: the sticky column scrolls on its own on short windows, and Safari gives a scroll box no
                  keyboard focus unless it asks for one */}
                <aside aria-labelledby="variant-stats-title" tabIndex={0} className={STATS_SCROLL_CLASS}>
                  <SectionHeader id="variant-stats-title" title="Stats" />
                  <StatsDisplay stats={variant.stats} />
                </aside>
              </div>
            )}
          </div>
        </TabsContent>

        {ascendancyName !== null && availableTabs.includes('ascendancy') && (
          <TabsContent value="ascendancy">
            <AscendancyDisplay name={ascendancyName} />
          </TabsContent>
        )}

        {hasSkills && (
          <TabsContent value="skills">
            <section className="flex flex-col gap-4">
              <SectionHeader title="Skills" />
              {level !== null && <p className="text-sm font-medium">Level {level}</p>}
              {hasSkillText && <p className="whitespace-pre-wrap text-sm">{skills}</p>}
              {hasSkillPoints(skillPoints) && (
                <SkillTreeDisplay characterClass={characterClass} skillPoints={skillPoints} skillData={skillData} />
              )}
            </section>
          </TabsContent>
        )}

        {hasMercTab && (
          <TabsContent value="mercenary">
            <section className={compact ? COMPACT_GEAR_MAX_CLASS : undefined}>
              <SectionHeader title="Mercenary Gear" action={hasMercItems ? <GearViewSwitch /> : undefined} />
              {compact ? (
                <CompactGear
                  kind="merc"
                  main={{
                    shown: merc,
                    main: mercMain,
                    alternatives: variant.mercenaryAlternatives,
                    onPick: (slot, index) => {
                      pick('mercenary', slot, index);
                    },
                  }}
                  state={mercDoll}
                  onStateChange={setMercDoll}
                  craftData={craftData}
                  below={hasSetItems(merc.items) && <SetBonusesBlock items={merc.items} columnsClassName="grid-cols-1" className="" />}
                />
              ) : (
                <>
                  <EquipmentGrid
                    items={merc.items}
                    diffs={merc.diffs}
                    notes={merc.notes}
                    crafts={merc.crafts}
                    flags={merc.flags}
                    craftData={craftData}
                    {...slotRenderers(
                      'mercenary',
                      mercMain,
                      variant.mercenaryAlternatives,
                      diffs?.alternatives.mercenary,
                      merc,
                      (slot, ref) => setPiecesIfWorn(merc.items, slot, ref)
                    )}
                  />
                  {hasSetItems(merc.items) && <SetBonusesBlock items={merc.items} />}
                </>
              )}
            </section>
          </TabsContent>
        )}

        {specialization !== undefined && (
          <TabsContent value="specialization">
            <section>
              <SectionHeader title="Specialization" />
              <SpecializationDisplay specialization={specialization} data={specializationData} />
            </section>
          </TabsContent>
        )}

        {hasDescriptionText(description) && (
          <TabsContent value="description">
            {/* A readable line length, so the text never stretches across a wide page. */}
            <section className="max-w-prose">
              <SectionHeader title="Description" />
              <p className="whitespace-pre-wrap text-sm">{description}</p>
            </section>
          </TabsContent>
        )}
      </Tabs>
    </PlannedItemContext>
  );
}
