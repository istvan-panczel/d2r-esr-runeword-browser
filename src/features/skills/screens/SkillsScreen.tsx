import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { ExternalLink } from '@/components/ExternalLink';
import { FilterPanel } from '@/components/FilterPanel';
import { PageShell } from '@/components/PageShell';
import { useDebouncedFilterValue } from '@/core/hooks/useDebouncedFilterValue';
import { FRAME_TABLE_URL } from '@/core/navigation/navConfig';
import { buildShareUrl } from '@/core/utils/filterUrlParams';
import { EnhanceSearch, Pills } from '@/features/game-data/components/EnhanceParts';
import { GameDataError } from '@/features/game-data/components/GameDataError';
import { GameDataLoading } from '@/features/game-data/components/GameDataLoading';
import type { SkillDetail } from '@/features/game-data/engine/schema';
import { synergyInputs } from '@/features/game-data/engine/skillCalc';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { SkillClassTrees } from '../components/SkillClassTrees';
import { SkillDetailCard } from '../components/SkillDetailCard';
import type { SkillLevelsConfig } from '../components/SkillLevelValues';
import { SkillTile } from '../components/SkillTile';
import { SkillTreesLayout } from '../components/SkillTreesLayout';
import { useDetailScroll } from '../hooks/useDetailScroll';
import { useMythicalNames } from '../hooks/useMythicalNames';
import { loadedSkillCalc } from '../hooks/useSkillCalc';
import { foldSynergyPlan, formatSynergyParam, planSynergyList, type SynergyInput, type SynergyPlan } from '../utils/skillLevels';
import {
  buildSkillsView,
  classLessSkills,
  DEFAULT_LEVEL_STATE,
  disambiguation,
  duplicateNames,
  encodeSkillsState,
  ITEM_SKILLS,
  readSkillsState,
  searchSkills,
  selectionMarks,
  skillContext,
  SKILLS_ROUTE,
  type SkillsState,
  type SkillsView,
  type SkillTileMark,
} from '../utils/skills';

/** The item skill and search result tiles: as many ~5.5rem tiles as the trees' column holds (it no longer spans the page) */
const TILE_GRID_CLASS = 'grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1';

const SKILL_FILES = ['skills', 'skilldetails'] as const;
const SEARCH_DEBOUNCE_MS = 250;

export function SkillsScreen() {
  const gameData = useGameData(SKILL_FILES);
  return (
    <PageShell title="Skills">
      {gameData.status === 'loading' && <GameDataLoading />}
      {gameData.status === 'error' && <GameDataError error={gameData.error} onRetry={gameData.retry} />}
      {gameData.status === 'ready' && <SkillsBrowser view={buildSkillsView(gameData.data.skills, gameData.data.skilldetails)} />}
    </PageShell>
  );
}

/** The page state (class, tab, skill, search) lives in the URL, so links and the back button keep it. */
function SkillsBrowser({ view }: { readonly view: SkillsView }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const state = readSkillsState(searchParams, view);
  const update = (patch: Partial<SkillsState>, replace = false) => {
    setSearchParams(encodeSkillsState({ ...state, ...patch }), { replace });
  };
  const [search, setSearch, commitSearch] = useDebouncedFilterValue(
    state.search,
    (value) => {
      update({ search: value }, true);
    },
    SEARCH_DEBOUNCE_MS
  );
  const mythicals = useMythicalNames();

  const selected = state.skill === null ? undefined : view.byId.get(state.skill);
  const markOf = selectionMarks(view, state.skill);
  const { ref: detailRef, requestScroll } = useDetailScroll(state.skill);
  // The synergy point plan: points by skill id, kept across skills for the visit (the URL carries only the shown
  // skill's points, which win over the plan: a shared link, the back button)
  const [plan, setPlan] = useState<SynergyPlan>({});
  // A skill's synergy inputs; undefined while no card has loaded the calculator (event handlers only, see loadedSkillCalc)
  const inputsOf = (id: string | null): readonly SynergyInput[] | undefined => {
    const index = loadedSkillCalc();
    if (id === null || index === undefined) return undefined;
    const record = index.record(id);
    return record === undefined ? [] : synergyInputs(record, index);
  };
  /** Saves the shown skill's points into the plan; returns the new plan */
  const savePlan = (): SynergyPlan => {
    const inputs = inputsOf(state.skill);
    const next = inputs === undefined ? plan : foldSynergyPlan(plan, inputs, state.synergy);
    setPlan(next);
    return next;
  };
  const planned = (id: string | null, from: SynergyPlan): readonly number[] => {
    const inputs = inputsOf(id);
    return inputs === undefined ? DEFAULT_LEVEL_STATE.synergy : planSynergyList(from, inputs);
  };
  // The level stays when the skill changes (compare skills at the same level); Max all stays on, else the next skill
  // opens with its points from the plan
  const leaveFor = (id: string | null) => {
    const next = savePlan();
    return state.synergy === 'max' ? 'max' : planned(id, next);
  };
  const select = (id: string) => {
    const detail = view.byId.get(id);
    if (detail === undefined) return;
    requestScroll();
    commitSearch('');
    update({ skill: id, view: detail.cls ?? ITEM_SKILLS, tab: detail.page ?? state.tab, search: '', synergy: leaveFor(id) });
  };
  const hasPlan = Object.keys(plan).length > 0 || formatSynergyParam(state.synergy) !== null;
  const levels: SkillLevelsConfig = {
    state,
    onChange: (patch) => {
      // Max all off (`null`) returns to the plan's points
      const synergy = patch.synergy === undefined ? undefined : (patch.synergy ?? planned(state.skill, savePlan()));
      if (patch.synergy === 'max') savePlan();
      update(
        {
          ...(patch.level === undefined ? {} : { level: patch.level }),
          ...(patch.charLevel === undefined ? {} : { charLevel: patch.charLevel }),
          ...(synergy === undefined ? {} : { synergy }),
        },
        true
      );
    },
    synergyAction: hasPlan ? (
      <button
        type="button"
        title="Every synergy back to 0 points, on every skill"
        className="text-xs font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        onClick={() => {
          setPlan({});
          update({ synergy: DEFAULT_LEVEL_STATE.synergy }, true);
        }}
      >
        Reset
      </button>
    ) : undefined,
  };

  const cls = view.classes.find((entry) => entry.code === state.view);
  const results = search.trim() === '' ? null : searchSkills(view, search);
  const classOptions = [
    ...view.classes.map((entry) => ({ value: entry.code, label: entry.name })),
    { value: ITEM_SKILLS, label: 'Item skills', count: classLessSkills(view).length },
  ];
  const getShareUrl = () => buildShareUrl(SKILLS_ROUTE, encodeSkillsState({ ...state, search }));

  const detailCard =
    selected === undefined ? null : (
      <div ref={detailRef} className="scroll-mt-20">
        <SkillDetailCard
          key={selected.id}
          view={view}
          skill={selected}
          mythicals={mythicals}
          onSelect={select}
          onClose={() => {
            update({ skill: null, synergy: leaveFor(null) });
          }}
          levels={levels}
        />
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Every class skill tree from the ESR game files, plus the skills only items grant. Pick a skill for its description, mana cost,
        synergies, its values at any skill level (with synergies) and the uniques, set items and runewords that grant it. The values are
        evaluated from the formulas in the game files for a character without items. For attack and cast speed breakpoints see the official{' '}
        <ExternalLink
          href={FRAME_TABLE_URL}
          className="inline-flex items-center gap-0.5 text-primary hover:underline"
          iconClassName="size-3"
        >
          Frame Table
        </ExternalLink>
        .
      </p>

      <FilterPanel>
        <div className="flex flex-wrap items-end gap-4">
          <EnhanceSearch
            value={search}
            onChange={setSearch}
            onClear={() => {
              commitSearch('');
            }}
            placeholder="Search skills by name..."
            hint="Search every class and item skill by name;"
          />
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Share this view.</p>
            <CopyLinkButton getShareUrl={getShareUrl} />
          </div>
        </div>

        <Pills
          label="Class"
          options={classOptions}
          value={state.view}
          onChange={(value) => {
            update({ view: value, skill: null, tab: 1, synergy: leaveFor(null) });
          }}
        />
      </FilterPanel>

      <SkillTreesLayout aside={detailCard} placeholder="Pick a skill to see its details and the items that grant it.">
        {results !== null ? (
          <SearchResults view={view} results={results} onSelect={select} />
        ) : cls !== undefined ? (
          <SkillClassTrees
            cls={cls}
            tab={state.tab}
            onTabChange={(tab) => {
              update({ tab }, true);
            }}
            markOf={markOf}
            onSelect={select}
          />
        ) : (
          <ItemSkills view={view} markOf={markOf} onSelect={select} />
        )}
      </SkillTreesLayout>
    </div>
  );
}

function ItemSkills({
  view,
  markOf,
  onSelect,
}: {
  readonly view: SkillsView;
  readonly markOf: (id: string) => SkillTileMark;
  readonly onSelect: (id: string) => void;
}) {
  const duplicates = duplicateNames(classLessSkills(view));
  const tiles = (skills: readonly SkillDetail[], subtitle: (skill: SkillDetail) => string) => (
    <div className={TILE_GRID_CLASS}>
      {skills.map((skill) => {
        const variant = disambiguation(skill, duplicates);
        return (
          <SkillTile
            key={skill.id}
            skill={skill}
            mark={markOf(skill.id)}
            onSelect={onSelect}
            subtitle={variant === null ? subtitle(skill) : `${variant} · ${subtitle(skill)}`}
          />
        );
      })}
    </div>
  );
  return (
    <div className="space-y-3">
      <section aria-label="Item skills" className="space-y-2 rounded-lg border bg-card p-2">
        <p className="px-1 text-xs text-muted-foreground">
          Skills no class has in its tree, granted by uniques, set items, runewords, set bonuses, affixes, cube recipes, ascendancies, perks
          and scrolls (procs, item-only spells, ESR&apos;s elemental surges and masteries). Many have no description text in the game files.
        </p>
        {tiles(view.itemSkills, (skill) => grantCount(skill.grantedBy?.length ?? 0))}
      </section>
      {view.basicSkills.length > 0 && (
        <section aria-label="Every character" className="space-y-2 rounded-lg border bg-card p-2">
          <p className="px-1 text-xs text-muted-foreground">Every character has these skills (charstats.txt).</p>
          {tiles(view.basicSkills, () => 'Every character')}
        </section>
      )}
      {view.mercenarySkills.length > 0 && (
        <section aria-label="Mercenary skills" className="space-y-2 rounded-lg border bg-card p-2">
          <p className="px-1 text-xs text-muted-foreground">
            The hirelings&apos; own copies of class skills (hireling.txt): same name and tooltip, their own formulas.
          </p>
          {tiles(view.mercenarySkills, () => 'Mercenary')}
        </section>
      )}
    </div>
  );
}

function grantCount(count: number): string {
  return `${String(count)} item${count === 1 ? '' : 's'}`;
}

function SearchResults({
  view,
  results,
  onSelect,
}: {
  readonly view: SkillsView;
  readonly results: readonly SkillDetail[];
  readonly onSelect: (id: string) => void;
}) {
  if (results.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No skill matches.</p>;
  return (
    <section aria-label="Search results" className="space-y-2 rounded-lg border bg-card p-2">
      <p className="px-1 text-xs text-muted-foreground">
        {String(results.length)} skill{results.length === 1 ? '' : 's'} found
      </p>
      <div className={TILE_GRID_CLASS}>
        {results.map((skill) => (
          <SkillTile
            key={skill.id}
            skill={skill}
            mark={null}
            onSelect={onSelect}
            subtitle={skill.cls === null ? skillContext(view, skill) : (view.classNames.get(skill.cls) ?? skill.cls)}
          />
        ))}
      </div>
    </section>
  );
}
