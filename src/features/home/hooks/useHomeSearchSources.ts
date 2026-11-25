import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { loadGameDataFile } from '@/features/game-data/engine/browser/loadGameData';
import type { ModifierRefsData } from '@/features/modifiers/utils/modifierRefs';
import type { HelpTabView } from '@/features/help/engine/helpEntries';
import { HELP_TABS, type HelpTab } from '@/features/help/engine/helpTabs';
import { loadGuide } from '@/features/guide/engine/browser/loadGuide';
import {
  areaSearchNames,
  guideSearchNames,
  helpSearchNames,
  perkSearchNames,
  skillSearchNames,
  type HomeSearchSources,
} from '../utils/homeSearch';

type ItemSources = Required<Pick<HomeSearchSources, 'runewords' | 'gemwords' | 'uniques' | 'mythicals'>>;

/**
 * Unique runeword, gemword, unique and mythical names from Dexie (the name indexes), read only once `enabled` (the
 * startup sync has finished and the visitor has typed). Undefined until then.
 */
export function useItemNames(enabled: boolean): ItemSources | undefined {
  return useLiveQuery(async (): Promise<ItemSources | undefined> => {
    if (!enabled) return undefined;
    const [runewords, gemwords, uniques, mythicals] = await Promise.all([
      db.runewords.orderBy('name').uniqueKeys(),
      db.gemwords.orderBy('name').uniqueKeys(),
      db.htmUniqueItems.orderBy('name').uniqueKeys(),
      db.mythicalUniques.orderBy('name').uniqueKeys(),
    ]);
    return {
      runewords: runewords.map(String),
      gemwords: gemwords.map(String),
      uniques: uniques.map(String),
      mythicals: mythicals.map(String),
    };
  }, [enabled]);
}

/**
 * The static bundles the search reads, fetched in parallel on the first keystroke (`modifiers`: modifierRefs.json;
 * `guide`: the guide page's guide.json; `help`: the Help page's own content chunk)
 */
const NAMES_BUNDLES = ['bases', 'sets', 'skilldetails', 'specializations', 'modifiers', 'materials', 'areas', 'guide', 'help'] as const;
type NamesBundle = (typeof NAMES_BUNDLES)[number];

/** The search names each static bundle contributes (materials.json also carries the cube family labels and ids) */
const NAME_LOADERS: Record<NamesBundle, () => Promise<HomeSearchSources>> = {
  bases: async () => {
    const bundle = await loadGameDataFile('bases');
    return { bases: bundle.bases.map((base) => base.name) };
  },
  sets: async () => {
    const bundle = await loadGameDataFile('sets');
    return { sets: bundle.sets.map((set) => set.name), setItems: bundle.sets.flatMap((set) => set.items.map((item) => item.name)) };
  },
  skilldetails: async () => {
    const bundle = await loadGameDataFile('skilldetails');
    return { skills: skillSearchNames(bundle.skills) };
  },
  specializations: async () => {
    const bundle = await loadGameDataFile('specializations');
    return { perks: perkSearchNames(bundle.trees) };
  },
  // The modifier peek's small data chunk (~9 KB gzip) has the kind titles; modifiers.json is ~50 KB gzip
  modifiers: async () => {
    const module = await import('@/features/modifiers/data/modifierRefs.json');
    // The JSON's inferred type has plain arrays where the data has tuples
    const { searchNames } = module.default as unknown as ModifierRefsData;
    return { modifiers: searchNames.map(([name, id]) => ({ name, id })) };
  },
  materials: async () => {
    const bundle = await loadGameDataFile('materials');
    return {
      materials: bundle.items.map((item) => item.name),
      cube: bundle.families.map((family) => ({ name: family.label, id: family.id })),
    };
  },
  areas: async () => {
    const bundle = await loadGameDataFile('areas');
    return { areas: areaSearchNames(bundle.areas) };
  },
  guide: async () => {
    const { bundle } = await loadGuide();
    return { guide: guideSearchNames(bundle.notes) };
  },
  // The hand-written tabs and the Mechanics questions; the Skill text tab is generated from skill bundles (titles are skill names)
  help: async () => {
    const [{ HELP_CONTENT }, { MECHANICS_QUESTIONS }, { contentTabView, mechanicsTabView }] = await Promise.all([
      import('@/features/help/content'),
      import('@/features/help/mechanicsContent'),
      import('@/features/help/engine/helpEntries'),
    ]);
    const views = HELP_TABS.flatMap((tab): (readonly [HelpTab, HelpTabView])[] => {
      if (tab.kind === 'content') return [[tab.id, contentTabView(HELP_CONTENT[tab.id])] as const];
      if (tab.kind === 'mechanics') return [[tab.id, mechanicsTabView(MECHANICS_QUESTIONS)] as const];
      return [];
    });
    return { help: helpSearchNames(views) };
  },
};

export interface BundleNamesState {
  /** Names of the bundles loaded so far */
  readonly sources: HomeSearchSources;
  /** True while a bundle is not fetched yet (also before `enabled`) */
  readonly pending: boolean;
}

type Settled = Partial<Record<NamesBundle, HomeSearchSources | 'error'>>;

/**
 * Names from the static game-data bundles (bases, sets, skills, specialization perks, modifier kinds, materials and cube families, areas),
 * the guide note titles and the Help question titles, each fetched once
 * `enabled` (on the first keystroke). A bundle that fails to load is logged and left out; the others still search.
 */
export function useBundleNames(enabled: boolean): BundleNamesState {
  const [settled, setSettled] = useState<Settled>({});

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    for (const file of NAMES_BUNDLES) {
      NAME_LOADERS[file]().then(
        (sources) => {
          if (!cancelled) setSettled((current) => ({ ...current, [file]: sources }));
        },
        (error: unknown) => {
          console.error(`[Home] Failed to load ${file} names for search:`, error);
          if (!cancelled) setSettled((current) => ({ ...current, [file]: 'error' }));
        }
      );
    }
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  let sources: HomeSearchSources = {};
  for (const file of NAMES_BUNDLES) {
    const loaded = settled[file];
    if (loaded !== undefined && loaded !== 'error') sources = { ...sources, ...loaded };
  }
  return { sources, pending: NAMES_BUNDLES.some((file) => settled[file] === undefined) };
}
