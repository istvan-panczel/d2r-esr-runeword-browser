/**
 * The current data that public user data (builds, favourites, loot filters) references, as lookup sets: the game-data
 * bundles in public/game-data/ and the names parsed from the official HTM pages (the clone's docs/). Pure: the caller
 * reads the files and parses the pages.
 */
import type {
  Affix,
  AffixesBundle,
  BaseItem,
  BasesBundle,
  CraftingBundle,
  EnhanceBundle,
  LootFilterDataBundle,
  SetsBundle,
  SkillsBundle,
  SpecializationsBundle,
  TxtRuneword,
  TxtRunewordsBundle,
  TypesBundle,
} from '../../../src/features/game-data/engine/schema.ts';
import { buildLootFilterReference } from '../../../src/features/loot-filter/engine/reference.ts';
import type { LootFilterReference } from '../../../src/features/loot-filter/engine/types.ts';

/** A runeword or gemword row of the HTM pages: `variant` is its 1-based place among the rows with that name. */
export interface HtmRecipe {
  readonly name: string;
  readonly variant: number;
  readonly sockets?: number;
  /** The parsers' socket range (runewords); with `ingredients` and the item types, what matches a variant to its rows */
  readonly socketsMax?: number;
  readonly runes?: readonly string[];
  readonly gems: readonly string[];
  readonly ingredients?: readonly string[];
  readonly allowedItems?: readonly string[];
  readonly excludedItems?: readonly string[];
}

/** What the HTM parsers yield, reduced to the fields user data references. */
export interface HtmNames {
  readonly runewords: readonly HtmRecipe[];
  readonly gemwords: readonly HtmRecipe[];
  readonly uniques: readonly { readonly name: string; readonly baseItemCode: string }[];
  readonly mythicals: readonly { readonly name: string }[];
  readonly ascendancies: readonly string[];
}

export interface GameDataBundles {
  readonly bases: Pick<BasesBundle, 'bases'>;
  readonly sets: SetsBundle;
  readonly skills: Pick<SkillsBundle, 'classes'>;
  readonly crafting: Pick<CraftingBundle, 'forgings' | 'stacking'>;
  /** The outcomes' `mods` (and a corruption's quality `variants`) give the roll counts a craft's `rolls` may have */
  readonly enhance: Pick<EnhanceBundle, 'corruptionOutcomes' | 'anointmentOutcomes'> &
    Partial<Pick<EnhanceBundle, 'sanctificationOutcomes'>>;
  readonly lootfilter: LootFilterDataBundle;
  readonly types: TypesBundle;
  readonly specializations: { readonly trees: readonly Pick<SpecializationsBundle['trees'][number], 'slug' | 'perks'>[] };
  /** itemtext.json `skills`: the skills items carry (lootfilter.json lists the class trees and the skill pickers' ids) */
  readonly itemTextSkills: readonly { readonly id: number }[];
  /** affixes.json: the planned items' affixes (absent: they are counted as unchecked) */
  readonly affixes?: Pick<AffixesBundle, 'affixes'>;
  /** runewords.json: the runewords of planned magic items (`item.rw`; absent: they are counted as unchecked) */
  readonly runewords?: Pick<TxtRunewordsBundle, 'runewords'>;
  /** itemtext.json `socketables` codes: a planned item's socket fillers (absent: they are counted as unchecked) */
  readonly socketables?: readonly string[];
}

export interface HtmLookups {
  /** `name:variant` → the recipe */
  readonly runewords: ReadonlyMap<string, HtmRecipe>;
  readonly gemwords: ReadonlyMap<string, HtmRecipe>;
  /** name → number of variants */
  readonly runewordVariants: ReadonlyMap<string, number>;
  readonly gemwordVariants: ReadonlyMap<string, number>;
  /** unique name → its base item codes */
  readonly uniques: ReadonlyMap<string, ReadonlySet<string>>;
  readonly mythicals: ReadonlySet<string>;
  readonly ascendancies: ReadonlySet<string>;
}

export interface CurrentData {
  /** null when the HTM pages could not be read: the HTM-derived references are then counted as unchecked */
  readonly htm: HtmLookups | null;
  readonly setItems: ReadonlySet<string>;
  /** skills.json skill ids (builds `skillPoints` keys) */
  readonly skillIds: ReadonlySet<string>;
  /** skills.json class names (builds `class`) */
  readonly classes: ReadonlySet<string>;
  readonly baseCodes: ReadonlySet<string>;
  /**
   * bases.json bases by code, for a planned item's quality and socket checks (bases without `type` / `socketCaps`,
   * as in hand-written test bundles, skip those checks)
   */
  readonly baseByCode: ReadonlyMap<string, Partial<Pick<BaseItem, 'type' | 'ancestors' | 'socketCaps' | 'transforms'>>>;
  /**
   * bases.json codes by lower-cased name (the first base of a name, as the app's `baseByName`): a unique or set item's
   * base (its snapshot `baseItem`) for the transform check; absent in hand-written test data
   */
  readonly baseCodeByName?: ReadonlyMap<string, string>;
  /** types.json type names by code: the runeword match's tie-break by item types (matchRunewords `typeNames`) */
  readonly typeNames: ReadonlyMap<string, string>;
  /** types.json types by code: a base's quality flags and socket thresholds */
  readonly typeByCode: ReadonlyMap<string, Partial<Pick<TypesBundle['types'][number], 'thresholds' | 'rare' | 'normal'>>>;
  /** itemtext.json socket filler codes, null when not read */
  readonly socketables: ReadonlySet<string> | null;
  /** affixes.json `affixes` (planned items' affixes), null when not read */
  readonly affixes: readonly Affix[] | null;
  /** runewords.json `runewords` (a planned item's runeword, `item.rw`), null when not read */
  readonly runewords: readonly TxtRuneword[] | null;
  /** Craft annotation keys, built like the builds' craftLookups (src/features/builds/utils/crafts.ts) */
  readonly forgings: ReadonlySet<string>;
  readonly stacking: ReadonlySet<string>;
  /**
   * forgeKey / stackingKey → the crafting families (`bySlot` keys) the option has rows for: a forging or meld made as
   * another type of a transformed item (`as`) needs one for that type; absent (hand-written test data): unchecked
   */
  readonly craftFamilies?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly corruption: ReadonlySet<string>;
  readonly anointment: ReadonlySet<string>;
  /** The sanctification outcome rolls (a planned jewel's `sanctification`); absent without them (test data): unchecked */
  readonly sanctification?: ReadonlySet<number>;
  /**
   * `corruption:slot:roll` / `anointment:pool:roll` / `sanctification:roll` → the mod counts a craft's optional `rolls` may have (the outcome's,
   * a corruption variant's); absent when the bundle has no mods for it
   */
  readonly outcomeModCounts: ReadonlyMap<string, ReadonlySet<number>>;
  /** specializations.json tree slug → its perk stat names (builds `specialization`) */
  readonly specializationPerks: ReadonlyMap<string, ReadonlySet<string>>;
  /** skills.txt row ids the bundles know (lootfilter.json + itemtext.json skills): the skill layers of filter stat checks */
  readonly lootFilterSkillIds: ReadonlySet<number>;
  readonly lootFilterReference: LootFilterReference;
}

export const recipeKey = (name: string, variant: number): string => `${name}:${String(variant)}`;
export const forgeKey = (kind: string, key: string): string => `${kind}:${key}`;
export const stackingKey = (kind: string, material: string, switchItem: string | undefined): string =>
  `${kind}:${material}:${switchItem ?? ''}`;
export const rollKey = (slot: string, roll: number): string => `${slot}:${String(roll)}`;

function variantCounts(recipes: readonly HtmRecipe[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const recipe of recipes) counts.set(recipe.name, Math.max(counts.get(recipe.name) ?? 0, recipe.variant));
  return counts;
}

export function buildHtmLookups(names: HtmNames): HtmLookups {
  const uniques = new Map<string, Set<string>>();
  for (const unique of names.uniques) {
    const codes = uniques.get(unique.name) ?? new Set<string>();
    codes.add(unique.baseItemCode);
    uniques.set(unique.name, codes);
  }
  return {
    runewords: new Map(names.runewords.map((recipe) => [recipeKey(recipe.name, recipe.variant), recipe])),
    gemwords: new Map(names.gemwords.map((recipe) => [recipeKey(recipe.name, recipe.variant), recipe])),
    runewordVariants: variantCounts(names.runewords),
    gemwordVariants: variantCounts(names.gemwords),
    uniques,
    mythicals: new Set(names.mythicals.map((item) => item.name)),
    ascendancies: new Set(names.ascendancies),
  };
}

/** The roll counts an outcome's `rolls` may have: its mods' and its variants' (none when the bundle has no mods) */
function modCounts(
  key: string,
  outcome: { readonly mods?: readonly unknown[]; readonly variants?: readonly { readonly mods: readonly unknown[] }[] }
): [string, ReadonlySet<number>][] {
  if (outcome.mods === undefined) return [];
  return [[key, new Set([outcome.mods.length, ...(outcome.variants ?? []).map((variant) => variant.mods.length)])]];
}

/** An option's crafting families (its `bySlot` keys) under `key`; none when the bundle has no `bySlot` (test data) */
function familiesOf(key: string, bySlot: unknown): [string, ReadonlySet<string>][] {
  return typeof bySlot === 'object' && bySlot !== null ? [[key, new Set(Object.keys(bySlot))]] : [];
}

export function buildCurrentData(bundles: GameDataBundles, htm: HtmNames | null): CurrentData {
  return {
    htm: htm === null ? null : buildHtmLookups(htm),
    setItems: new Set(bundles.sets.sets.flatMap((set) => set.items.map((item) => item.name))),
    skillIds: new Set(bundles.skills.classes.flatMap((cls) => cls.tabs.flatMap((tab) => tab.skills.map((skill) => skill.id)))),
    classes: new Set(bundles.skills.classes.map((cls) => cls.name)),
    baseCodes: new Set(bundles.bases.bases.map((base) => base.code)),
    baseByCode: new Map(bundles.bases.bases.map((base) => [base.code, base])),
    baseCodeByName: new Map(
      [...bundles.bases.bases]
        .reverse()
        .flatMap((base) => (typeof base.name === 'string' ? [[base.name.toLowerCase(), base.code] as const] : []))
    ),
    typeNames: new Map(bundles.types.types.flatMap((type) => (typeof type.name === 'string' ? [[type.code, type.name] as const] : []))),
    typeByCode: new Map(bundles.types.types.map((type) => [type.code, type])),
    socketables: bundles.socketables === undefined ? null : new Set(bundles.socketables),
    affixes: bundles.affixes?.affixes ?? null,
    runewords: bundles.runewords?.runewords ?? null,
    forgings: new Set(bundles.crafting.forgings.map((option) => forgeKey(option.kind, option.key))),
    stacking: new Set(bundles.crafting.stacking.map((option) => stackingKey(option.kind, option.material.code, option.switchItem?.code))),
    craftFamilies: new Map([
      ...bundles.crafting.forgings.flatMap((option) => familiesOf(forgeKey(option.kind, option.key), option.bySlot)),
      ...bundles.crafting.stacking.flatMap((option) =>
        familiesOf(stackingKey(option.kind, option.material.code, option.switchItem?.code), option.bySlot)
      ),
    ]),
    corruption: new Set(bundles.enhance.corruptionOutcomes.map((outcome) => rollKey(outcome.slot, outcome.roll))),
    anointment: new Set(bundles.enhance.anointmentOutcomes.map((outcome) => rollKey(outcome.pool, outcome.roll))),
    ...(bundles.enhance.sanctificationOutcomes === undefined
      ? {}
      : { sanctification: new Set(bundles.enhance.sanctificationOutcomes.map((outcome) => outcome.roll)) }),
    outcomeModCounts: new Map([
      ...bundles.enhance.corruptionOutcomes.flatMap((outcome) => modCounts(`corruption:${rollKey(outcome.slot, outcome.roll)}`, outcome)),
      ...bundles.enhance.anointmentOutcomes.flatMap((outcome) => modCounts(`anointment:${rollKey(outcome.pool, outcome.roll)}`, outcome)),
      ...(bundles.enhance.sanctificationOutcomes ?? []).flatMap((outcome) => modCounts(`sanctification:${String(outcome.roll)}`, outcome)),
    ]),
    specializationPerks: new Map(
      bundles.specializations.trees.map((tree) => [tree.slug, new Set(tree.perks.map((perk) => perk.statName))])
    ),
    lootFilterSkillIds: new Set([...(bundles.lootfilter.skills ?? []), ...bundles.itemTextSkills].map((skill) => skill.id)),
    lootFilterReference: buildLootFilterReference(bundles.lootfilter, bundles.types),
  };
}
