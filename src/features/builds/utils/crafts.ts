import type {
  AnointmentOutcome,
  AnointmentSlot,
  BaseItem,
  CorruptionOutcome,
  CorruptionSlot,
  CraftingBundle,
  CraftingSlot,
  EnhanceBundle,
  EnhanceQuality,
  ForgingKind,
  ForgingOption,
  SanctificationOutcome,
  SavedStatRangeTuple,
  SkillHint,
  StackingCraftOption,
  StackingCraftRow,
} from '@/features/game-data/engine/schema';
import { stackingCraftStats, type StackingCaps, type StackingCraftItem } from '@/features/game-data/engine/stackingCraft';
import { enhanceSkillHints } from '@/features/game-data/utils/skillHints';
import { parseSearchTerms } from '@/core/utils/searchTerms';
import {
  CRAFT_USES_MAX,
  CRAFTS_MAX_PER_SLOT,
  isTransformFamily,
  TRANSFORM_FAMILIES,
  type CraftAnnotation,
  type ItemRef,
  type TransformFamily,
} from '../buildData';
import { isTransformedItem } from '@/features/item-planner/engine/plannerTransform';
import { baseSlot, isTransformedPlacement, slotGroup, slotTransformKind, type PickerSlot, type SlotTypeInfo } from './slotFit';

// Structured crafting annotations (BuildData *Crafts): rendering from the game-data bundles,
// the picker's option groups and the list edits the form applies. Everything here is pure.

/** Builds slot family → enhance.json corruption slot id. */
export const ENHANCE_SLOT_BY_FAMILY: Readonly<Record<CraftingSlot, string>> = {
  weapon: 'weapon',
  shield: 'shield',
  helmet: 'helm',
  armor: 'body',
  gloves: 'gloves',
  boots: 'boots',
  belt: 'belt',
  amulet: 'amulet',
  ring: 'ring',
};

/** Builds slot family → enhance.json `AnointmentSlot.group` (the equipment slot of the item type pools) */
const ANOINTMENT_GROUP_BY_FAMILY: Readonly<Record<CraftingSlot, string>> = {
  weapon: 'weapon',
  shield: 'shield',
  helmet: 'helm',
  armor: 'body',
  gloves: 'gloves',
  boots: 'boots',
  belt: 'belt',
  amulet: 'amulet',
  ring: 'ring',
};

export const FORGING_KIND_LABELS: Readonly<Record<ForgingKind, string>> = {
  skill: 'Skill Forging',
  all: 'All Skills Forging',
  stat: 'Stat Forging',
  rune: 'Rune Forging',
  aura: 'Aura Forging',
};

const QUALITY_LABELS: Readonly<Record<EnhanceQuality, string>> = {
  uni: 'Unique',
  set: 'Set',
  rar: 'Rare',
  crf: 'Crafted',
  mag: 'Magic',
  hiq: 'Superior',
  nor: 'Normal',
  low: 'Low Quality',
};

/** O(1) lookups over the crafting / enhance bundles; build once per render pass. */
export interface CraftLookups {
  readonly forgings: ReadonlyMap<string, ForgingOption>;
  readonly stacking: ReadonlyMap<string, StackingCraftOption>;
  readonly corruption: ReadonlyMap<string, CorruptionOutcome>;
  readonly anointment: ReadonlyMap<string, AnointmentOutcome>;
  /** Picker lists: all forging / stacking options in bundle order, outcomes per enhance slot in roll order */
  readonly forgingList: readonly ForgingOption[];
  readonly stackingList: readonly StackingCraftOption[];
  /** crafting.json `stackingRows`: the cube rows of the D-stonings and gem melds (stackingCraftStats) */
  readonly stackingRows: readonly StackingCraftRow[];
  readonly corruptionBySlot: ReadonlyMap<string, readonly CorruptionOutcome[]>;
  readonly anointmentByPool: ReadonlyMap<string, readonly AnointmentOutcome[]>;
  /** enhance.json corruption slots (one per item type it rolls on), in bundle order: an item's is enhancementTarget's */
  readonly corruptionSlots: readonly CorruptionSlot[];
  /** enhance.json anointment pools (one per item type), in bundle order: an item rolls the first its type is */
  readonly anointmentSlots: readonly AnointmentSlot[];
  /** bases.json bases by code and by name (the item's base, which picks its anointment pool) */
  readonly baseByCode: ReadonlyMap<string, BaseItem>;
  readonly baseByName: ReadonlyMap<string, BaseItem>;
  /** enhance.json `skills` (skills.txt row → id): the exact skills of an outcome's lines for the skill peek */
  readonly enhanceSkills: EnhanceBundle['skills'];
  /** enhance.json sanctification outcomes by roll, and in roll order (the picker) */
  readonly sanctification: ReadonlyMap<number, SanctificationOutcome>;
  readonly sanctificationList: readonly SanctificationOutcome[];
  /**
   * enhance.json `sanctification.perkItems`: the item types (`amul`, `ring`) a perk lets the character sanctify too, with
   * the same outcomes, and that perk (Jeweler: Hallowed Accessories); undefined when the data has none
   */
  readonly sanctificationPerk?: { readonly types: readonly string[]; readonly perk: AnointmentPerk };
  /**
   * The item types (types.json `ancestors`, own type first) of the base names bases.json does not have, lower case: the
   * unique-only bases (`spawnable` 0 in weapons.txt / armor.txt, Phase Blade, Shako …: stashnames.json `bases`), so a
   * unique or set item on one still rolls its own type's anointment pool. Empty without those bundles.
   */
  readonly typesByBaseName: ReadonlyMap<string, readonly string[]>;
}

/** The bundles behind CraftLookups.typesByBaseName: stashnames.json `bases` and types.json `types` */
export interface BaseTypeSources {
  readonly names: readonly { readonly name: string; readonly type: string }[];
  readonly types: readonly { readonly code: string; readonly ancestors: readonly string[] }[];
}

/** CraftLookups.typesByBaseName: the names bases.json lacks, each with its type's ancestors (the first name wins) */
function typesByBaseName(bases: readonly BaseItem[], sources: BaseTypeSources | undefined): Map<string, readonly string[]> {
  const result = new Map<string, readonly string[]>();
  if (sources === undefined) return result;
  const known = new Set(bases.map((base) => base.name.toLowerCase()));
  const ancestors = new Map(sources.types.map((type) => [type.code, type.ancestors]));
  for (const entry of sources.names) {
    const name = entry.name.toLowerCase();
    const types = ancestors.get(entry.type);
    if (known.has(name) || result.has(name) || types === undefined) continue;
    result.set(name, types);
  }
  return result;
}

const forgeId = (kind: string, key: string) => `${kind}:${key}`;
const stackingId = (kind: string, material: string, switchItem: string | undefined) => `${kind}:${material}:${switchItem ?? ''}`;
const rollId = (slot: string, roll: number) => `${slot}:${String(roll)}`;

/** The corruption outcome of an annotation; undefined when the bundles do not have it */
export function corruptionOutcomeOf(
  craft: Extract<CraftAnnotation, { kind: 'corruption' }>,
  lookups: CraftLookups
): CorruptionOutcome | undefined {
  return lookups.corruption.get(rollId(craft.slot, craft.roll));
}

/** The anointment outcome of an ESR 3.3 annotation (by item type pool); undefined for an ESR 3.2 one or when unknown */
export function anointmentOutcomeOf(
  craft: Extract<CraftAnnotation, { kind: 'anointment' }>,
  lookups: CraftLookups
): AnointmentOutcome | undefined {
  return 'itemType' in craft ? lookups.anointment.get(rollId(craft.itemType, craft.roll)) : undefined;
}

/** The sanctification outcome of an annotation; undefined when the bundles do not have it */
export function sanctificationOutcomeOf(
  craft: Extract<CraftAnnotation, { kind: 'sanctification' }>,
  lookups: CraftLookups
): SanctificationOutcome | undefined {
  return lookups.sanctification.get(craft.roll);
}

/** The forging option of an annotation; undefined when unknown */
export function forgingOf(craft: Extract<CraftAnnotation, { kind: 'forge' }>, lookups: CraftLookups): ForgingOption | undefined {
  return lookups.forgings.get(forgeId(craft.forge, craft.key));
}

/** The D-stoning / gem meld option of an annotation; undefined when unknown */
export function stackingOf(
  craft: Extract<CraftAnnotation, { kind: 'dstone' | 'meld' }>,
  lookups: CraftLookups
): StackingCraftOption | undefined {
  return lookups.stacking.get(stackingId(craft.kind, craft.material, craft.kind === 'dstone' ? craft.switchItem : undefined));
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const result = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const list = result.get(id);
    if (list === undefined) result.set(id, [item]);
    else list.push(item);
  }
  return result;
}

/** Lookups over whichever bundles are loaded (a missing bundle gives empty maps, so its annotations render stale). */
export function craftLookups(
  crafting: CraftingBundle | undefined,
  enhance: EnhanceBundle | undefined,
  bases: readonly BaseItem[] = [],
  baseTypes?: BaseTypeSources
): CraftLookups {
  const forgingList = crafting?.forgings ?? [];
  const stackingList = crafting?.stacking ?? [];
  const corruptionOutcomes = enhance?.corruptionOutcomes ?? [];
  const anointmentOutcomes = enhance?.anointmentOutcomes ?? [];
  const sanctificationOutcomes = enhance?.sanctificationOutcomes ?? [];
  const perkItems = enhance?.sanctification.perkItems;
  return {
    forgings: new Map(forgingList.map((option) => [forgeId(option.kind, option.key), option])),
    stacking: new Map(stackingList.map((option) => [stackingId(option.kind, option.material.code, option.switchItem?.code), option])),
    corruption: new Map(corruptionOutcomes.map((outcome) => [rollId(outcome.slot, outcome.roll), outcome])),
    anointment: new Map(anointmentOutcomes.map((outcome) => [rollId(outcome.pool, outcome.roll), outcome])),
    forgingList,
    stackingList,
    stackingRows: crafting?.stackingRows ?? [],
    corruptionBySlot: groupBy(corruptionOutcomes, (outcome) => outcome.slot),
    anointmentByPool: groupBy(anointmentOutcomes, (outcome) => outcome.pool),
    corruptionSlots: enhance?.corruptionSlots ?? [],
    anointmentSlots: enhance?.anointmentSlots ?? [],
    baseByCode: new Map(bases.map((base) => [base.code, base])),
    baseByName: new Map([...bases].reverse().map((base) => [base.name.toLowerCase(), base])),
    enhanceSkills: enhance?.skills,
    sanctification: new Map(sanctificationOutcomes.map((outcome) => [outcome.roll, outcome])),
    sanctificationList: sanctificationOutcomes,
    ...(perkItems === undefined ? {} : { sanctificationPerk: { types: perkItems.items.map((item) => item.code), perk: perkItems.perk } }),
    typesByBaseName: typesByBaseName(bases, baseTypes),
  };
}

/**
 * The base of a build item: a runeword's chosen base, a planned item's base by code, a unique / mythical / set item's
 * base by name; else undefined (also while the bundles load: no lookups yet).
 */
export function itemBase(item: ItemRef | null | undefined, lookups: CraftLookups | undefined): BaseItem | undefined {
  if (item === null || item === undefined || lookups === undefined) return undefined;
  switch (item.type) {
    case 'runeword':
      return item.base === undefined ? undefined : lookups.baseByCode.get(item.base.code);
    case 'planned':
      return lookups.baseByCode.get(item.item.base);
    case 'unique':
    case 'mythical':
    case 'set':
      return lookups.baseByName.get(item.snapshot.baseItem.toLowerCase());
    default:
      return undefined;
  }
}

// --- Enhancement target -------------------------------------------------------------------------------------------

/**
 * enhance.json corruption slots that are no enhancement target here: the Unique Charm table (charms are not gear)
 */
const NOT_TARGET_CORRUPTION_SLOTS: ReadonlySet<string> = new Set(['charm']);

/** Item kinds with their own corruption table and no crafting family (the messages' names) */
const OWN_KIND_NAMES: Readonly<Partial<Record<string, { readonly one: string; readonly many: string }>>> = {
  quiver: { one: 'a quiver', many: 'Quivers' },
};

/**
 * What an item's enhancements are chosen and summed by: its corruption table, the crafting families whose forging,
 * D-stoning and gem meld rows apply, and the anointment pools it may roll. From the base when it is known (a quiver
 * in the off-hand slot is a quiver, a sword there a weapon), else from the slot family. Build one with
 * enhancementTarget, slotEnhancementTarget, itemEnhancementTarget (a build slot's item) or baseEnhancementTarget (a
 * planner base).
 */
export interface EnhancementTarget {
  /** The item's base; undefined when unknown (freetext, a gemword, a runeword without a chosen base) */
  readonly base: BaseItem | undefined;
  /** The enhance.json corruption slot whose outcomes the item rolls (`quiver` for Arrows and Bolts) */
  readonly corruptionSlot: string;
  /**
   * The corruption slots a corruption of the item may come from: `[corruptionSlot]`; for a transformed item the three
   * types' (the item's own first)
   */
  readonly corruptionSlots: readonly string[];
  /**
   * The crafting families (crafting.json `bySlot` keys) whose forging, D-stoning and gem meld rows apply: the item's
   * one family, or none (a quiver: no such recipe takes it); for a transformed item gloves, belt and boots, the item's
   * own family first.
   */
  readonly families: readonly CraftingSlot[];
  /**
   * The anointment pools the item may roll: a known base's (the first its type is, none when no pool takes it); for an
   * unknown base every pool of the slot family's equipment group, for the player to choose. A transformed item adds
   * the first pool of each other type's group (own pools first).
   */
  readonly anointmentPools: readonly AnointmentSlot[];
  /**
   * A glove, belt or boot that the Ancient Scrolls 31–36 (cubemain `[SECRET31]`–`[SECRET36]`) turned into another of
   * the three and maybe back: each enhancement may have been made while it was any of the three types, so the lists
   * above hold all three (one corruption and one forging in all, and up to two anointments with Sanctimonious, as on
   * any item). False for every other item.
   */
  readonly transformed: boolean;
  /**
   * The item is a runeword: `normal` (normal, superior or low quality), `magic` (a magic runeword, the Archaeologist perk
   * Power Overwhelming); undefined when it is not one. What cubemain marks `nru` (not a runeword) cannot be applied
   * (craftUnfitReason): any corruption or anointment, and some forgings.
   */
  readonly runeword?: 'normal' | 'magic';
  /**
   * The level requirement the enhancements added (D-stoning, gem melds: `item_levelreq`) was removed with Maple Leaves
   * (cubemain `[SECRET50]` "Lvl Req -1 / -2"): their lines say so and their sums leave it out. Absent otherwise.
   */
  readonly mapled?: true;
  /**
   * The item takes Lucion's Relic of Sanctification (cubemain "Add Sanctification Dummy Stat - Jewel / Amulet / Ring"
   * and the 217 "<type> Sanctification N" outcome rows, the same outcomes for the three): `jewel` for a jewel (no perk;
   * jewelEnhancementTarget), `perk` for a ring or amulet (enhance.json `sanctification.perkItems`: a "Trap … Sanctification
   * - Requires Jewelcrafting 11" void row without the Jeweler perk Hallowed Accessories). Absent: it cannot be sanctified.
   */
  readonly sanctification?: 'jewel' | 'perk';
}

/**
 * What an enhancement target is built with besides the base and the family (enhancementTarget and the slot, item and
 * planner base wrappers)
 */
export interface EnhancementTargetOptions {
  /**
   * A glove, belt or boot that the Ancient Scrolls 31–36 turned into another of the three (a planned item with
   * `rolledAs`; a build slot's item marked transformed): the target holds the three types. Ignored for other items and
   * for a runeword (only rare, set, crafted and unique items can be transformed).
   */
  readonly transformed?: boolean;
  /** The item is a runeword (EnhancementTarget.runeword) */
  readonly runeword?: 'normal' | 'magic';
  /**
   * The added level requirement was removed with Maple Leaves (a planned item with `mapled`; a build slot's item marked
   * so): EnhancementTarget.mapled
   */
  readonly mapled?: boolean;
  /**
   * The item types of a base bases.json does not have (CraftLookups.typesByBaseName: a unique-only base): with no
   * `base`, the target is chosen by these types as for a known base (its corruption slot, family and anointment pool)
   */
  readonly types?: readonly string[];
}

/**
 * The corruption slot of a base: the one whose item type is the base's most specific type (first in its ancestors,
 * the type itself first) among the slots; undefined when none is (or without the enhance data).
 */
function corruptionSlotOf(base: { readonly ancestors: readonly string[] }, lookups: CraftLookups | undefined): CorruptionSlot | undefined {
  let best: CorruptionSlot | undefined;
  let bestIndex = Infinity;
  for (const slot of lookups?.corruptionSlots ?? []) {
    if (NOT_TARGET_CORRUPTION_SLOTS.has(slot.slot)) continue;
    const index = base.ancestors.indexOf(slot.typeCode);
    if (index >= 0 && index < bestIndex) {
      best = slot;
      bestIndex = index;
    }
  }
  return best;
}

/** The crafting family whose corruption slot this is (the inverse of ENHANCE_SLOT_BY_FAMILY); undefined for `quiver` */
function familyOfCorruptionSlot(slot: string): CraftingSlot | undefined {
  return (Object.keys(ENHANCE_SLOT_BY_FAMILY) as CraftingSlot[]).find((family) => ENHANCE_SLOT_BY_FAMILY[family] === slot);
}

/**
 * The enhancement target of an item with this base in a slot of this family. A known base: its corruption slot
 * (corruptionSlotOf; the family's when no slot matches its types), the crafting family of that slot (none for a quiver)
 * and the first anointment pool (bundle order, class types first) its type is or descends from (none when no pool
 * does). An unknown base: the family's corruption slot, the family, and every anointment pool of the family's
 * equipment group (Axe … Hand to Hand 2 for weapons, Helm / Circlet / Pelt / Primal Helm for helmets …).
 */
export function enhancementTarget(
  base: BaseItem | undefined,
  family: CraftingSlot,
  lookups: CraftLookups | undefined,
  options: EnhancementTargetOptions = {}
): EnhancementTarget {
  const anointmentSlots = lookups?.anointmentSlots ?? [];
  // a known base's types, or those of a base only the other bundles know (options.types)
  const typed = base ?? (options.types === undefined ? undefined : { ancestors: options.types });
  let target: EnhancementTarget;
  if (typed === undefined) {
    const corruptionSlot = ENHANCE_SLOT_BY_FAMILY[family];
    target = {
      base,
      corruptionSlot,
      corruptionSlots: [corruptionSlot],
      families: [family],
      anointmentPools: anointmentSlots.filter((slot) => slot.group === ANOINTMENT_GROUP_BY_FAMILY[family]),
      transformed: false,
    };
  } else {
    const corruptionSlot = corruptionSlotOf(typed, lookups)?.slot ?? ENHANCE_SLOT_BY_FAMILY[family];
    const ownFamily = familyOfCorruptionSlot(corruptionSlot);
    const pool = anointmentSlots.find((slot) => typed.ancestors.includes(slot.typeCode));
    target = {
      base,
      corruptionSlot,
      corruptionSlots: [corruptionSlot],
      families: ownFamily === undefined ? [] : [ownFamily],
      anointmentPools: pool === undefined ? [] : [pool],
      transformed: false,
    };
  }
  const { runeword, transformed = false, mapled = false } = options;
  if (mapled) target = { ...target, mapled: true };
  // rings and amulets with the Jeweler perk Hallowed Accessories (the perk item types of enhance.json)
  if (takesPerkSanctification(typed, family, lookups)) target = { ...target, sanctification: 'perk' };
  // a runeword is never transformed (the transform rows take rare, set, crafted and unique items)
  if (runeword !== undefined) return { ...target, runeword };
  return transformed ? transformedTarget(target, anointmentSlots) : target;
}

/**
 * Whether an item with this base (by its types; an unknown base by its slot family's corruption slot type) is of an
 * item type the sanctification perk lets the character sanctify (enhance.json `sanctification.perkItems`: `amul`, `ring`)
 */
function takesPerkSanctification(
  base: { readonly ancestors: readonly string[] } | undefined,
  family: CraftingSlot,
  lookups: CraftLookups | undefined
): boolean {
  const types = lookups?.sanctificationPerk?.types ?? [];
  if (base !== undefined) return types.some((type) => base.ancestors.includes(type));
  const typeCode = lookups?.corruptionSlots.find((slot) => slot.slot === ENHANCE_SLOT_BY_FAMILY[family])?.typeCode;
  return typeCode !== undefined && types.includes(typeCode);
}

/**
 * The enhancement target of a jewel (Jewel, Mythical Jewel): only Sanctification (cubemain "Add Sanctification Dummy
 * Stat - Jewel": `jewl` + Lucion's Relic, any quality); no corruption, anointment, forging, D-stoning or meld row takes
 * a jewel, and no gear slot does (baseEnhancementTarget is undefined for it).
 */
export function jewelEnhancementTarget(base: BaseItem): EnhancementTarget {
  return { base, corruptionSlot: '', corruptionSlots: [], families: [], anointmentPools: [], transformed: false, sanctification: 'jewel' };
}

/**
 * A glove, belt or boot target with the other two types added (own first, then TRANSFORM_FAMILIES order): their
 * corruption slots, crafting families and the first anointment pool of each one's group. Any other target unchanged.
 */
function transformedTarget(target: EnhancementTarget, anointmentSlots: readonly AnointmentSlot[]): EnhancementTarget {
  const own = target.families.at(0);
  if (!isTransformFamily(own)) return target;
  const others = TRANSFORM_FAMILIES.filter((family) => family !== own);
  return {
    ...target,
    corruptionSlots: [target.corruptionSlot, ...others.map((family) => ENHANCE_SLOT_BY_FAMILY[family])],
    families: [own, ...others],
    anointmentPools: [
      ...target.anointmentPools,
      ...others.flatMap((family) => anointmentSlots.find((slot) => slot.group === ANOINTMENT_GROUP_BY_FAMILY[family]) ?? []),
    ],
    transformed: true,
  };
}

/** The enhancement target of an item with this base (undefined when unknown) in a build slot (enhancementTarget) */
export function slotEnhancementTarget(
  slot: PickerSlot,
  base: BaseItem | undefined,
  lookups: CraftLookups | undefined,
  options: EnhancementTargetOptions = {}
): EnhancementTarget {
  return enhancementTarget(base, slotGroup(slot), lookups, options);
}

/** The item type code of each transform kind's bases (bases.json `ancestors`) */
export const TRANSFORM_KIND_TYPES: Readonly<Record<TransformFamily, string>> = { gloves: 'glov', belt: 'belt', boots: 'boot' };

/**
 * The base a glove, belt or boot is worn on once transformed into `kind`: the counterpart of its own base of that kind
 * (bases.json `transforms`: Sash → Leather Gloves / Boots); undefined when the own base is unknown or has none.
 */
export function transformedBase(own: BaseItem | undefined, kind: TransformFamily, lookups: CraftLookups | undefined): BaseItem | undefined {
  if (own === undefined || lookups === undefined) return undefined;
  if (own.ancestors.includes(TRANSFORM_KIND_TYPES[kind])) return own;
  return (own.transforms ?? [])
    .map((entry) => lookups.baseByCode.get(entry.to))
    .find((base) => base?.ancestors.includes(TRANSFORM_KIND_TYPES[kind]) === true);
}

/**
 * The enhancement target of a build slot's item (its base by itemBase; the slot family when that is unknown). The item
 * sets `runeword`: a runeword ref is one (`magic` with a magicBase), a gemword ref a normal one (gemwords are runes.txt
 * runewords: completed rows whose recipe is gems), a planned item with `rw` a magic one; `options` gives `transformed`
 * (which a runeword ignores; a planned item's only with a valid `rolledAs`, plannerTransform isTransformedItem) and
 * `mapled` (the slot's flags, slotTargetOptions). A unique or set glove, belt or boot in another kind's slot
 * (isTransformedPlacement: a belt worn as boots) is transformed, on the counterpart of its base of the slot's kind
 * (transformedBase; the slot family when that is unknown).
 */
export function itemEnhancementTarget(
  slot: PickerSlot,
  item: ItemRef | null | undefined,
  lookups: CraftLookups | undefined,
  options: Pick<EnhancementTargetOptions, 'transformed' | 'mapled'> = {}
): EnhancementTarget {
  const slotKind = slotTransformKind(slot);
  if (slotKind !== undefined && isTransformedPlacement(slot, item)) {
    const base = transformedBase(itemBase(item, lookups), slotKind, lookups);
    return slotEnhancementTarget(slot, base, lookups, { ...options, transformed: true });
  }
  const runeword =
    item?.type === 'runeword'
      ? item.magicBase === undefined
        ? 'normal'
        : 'magic'
      : // a gemword is a runeword (runes.txt), never a magic one
        item?.type === 'gemword'
        ? 'normal'
        : // a planned item with its own runeword (`rw`) is a magic one
          item?.type === 'planned' && item.item.rw !== undefined
          ? 'magic'
          : undefined;
  const base = itemBase(item, lookups);
  // a unique, mythical or set item on a base bases.json lacks (a unique-only base): its type's lists, not the slot's
  const types = base === undefined ? unlistedBaseTypes(item, lookups) : undefined;
  // a planned item's `rolledAs` counts only when it is valid (an invalid one is the item's transform problem)
  const transformed =
    item?.type === 'planned' && base !== undefined
      ? options.transformed === true && isTransformedItem(item.item, base)
      : options.transformed;
  return slotEnhancementTarget(slot, base, lookups, {
    ...options,
    ...(transformed === undefined ? {} : { transformed }),
    ...(runeword === undefined ? {} : { runeword }),
    ...(types === undefined ? {} : { types }),
  });
}

/** The item types of a unique, mythical or set item's base that bases.json does not have (CraftLookups.typesByBaseName) */
function unlistedBaseTypes(item: ItemRef | null | undefined, lookups: CraftLookups | undefined): readonly string[] | undefined {
  if (item?.type !== 'unique' && item?.type !== 'mythical' && item?.type !== 'set') return undefined;
  return lookups?.typesByBaseName.get(item.snapshot.baseItem.toLowerCase());
}

/**
 * The enhancement target of a planner base (a known base: the slot family is only the fallback); undefined for a base
 * no gear slot takes (baseSlot). `options`: `transformed` when the planned item has `rolledAs`, `runeword: 'magic'`
 * when it holds a runeword (`rw`, always a magic one).
 */
export function baseEnhancementTarget(
  base: BaseItem,
  typeByCode: ReadonlyMap<string, SlotTypeInfo>,
  lookups: CraftLookups | undefined,
  options: EnhancementTargetOptions = {}
): EnhancementTarget | undefined {
  const slot = baseSlot(base, typeByCode);
  return slot === undefined ? undefined : slotEnhancementTarget(slot, base, lookups, options);
}

/**
 * The family whose rows a forging, D-stoning or meld uses on the target: the item's own (its first) family, or `as`
 * (the type a transformed item was when a forging or meld was made) when the target has it; undefined when the target
 * has no family or not `as`.
 */
function craftFamily(target: EnhancementTarget, as?: TransformFamily): CraftingSlot | undefined {
  if (as === undefined) return target.families.at(0);
  return target.families.includes(as) ? as : undefined;
}

/** The `as` of a forging or meld (the type it was made as on a transformed item); undefined for the other kinds */
const asOf = (craft: CraftAnnotation): TransformFamily | undefined =>
  craft.kind === 'forge' || craft.kind === 'meld' ? craft.as : undefined;

/** The crafting family of a craft on the target: its `as` or the item's own family (craftFamily) */
export function craftFamilyOf(craft: CraftAnnotation, target: EnhancementTarget): CraftingSlot | undefined {
  return craftFamily(target, asOf(craft));
}

/** "Gloves", "Belt", "Boots": the transform families' names in titles and picker headings */
export const TRANSFORM_FAMILY_LABELS: Readonly<Record<TransformFamily, string>> = { gloves: 'Gloves', belt: 'Belt', boots: 'Boots' };

/**
 * The type a craft on a transformed item was made as, when it is not the item's own: a corruption's table, an
 * anointment's pool, a forging's or meld's `as`; undefined for the item's own type, a D-stoning (the same rows for the
 * three) and on an item that is not transformed.
 */
export function craftMadeAs(craft: CraftAnnotation, target: EnhancementTarget): TransformFamily | undefined {
  if (!target.transformed) return undefined;
  const own = target.families.at(0);
  let family: CraftingSlot | undefined;
  switch (craft.kind) {
    case 'corruption':
      family = familyOfCorruptionSlot(craft.slot);
      break;
    case 'anointment': {
      const group = 'itemType' in craft ? target.anointmentPools.find((pool) => pool.slot === craft.itemType)?.group : undefined;
      family = (Object.keys(ANOINTMENT_GROUP_BY_FAMILY) as CraftingSlot[]).find((entry) => ANOINTMENT_GROUP_BY_FAMILY[entry] === group);
      break;
    }
    case 'forge':
    case 'meld':
      family = craft.as;
      break;
    case 'dstone':
    case 'sanctification':
      family = undefined;
  }
  return isTransformFamily(family) && family !== own ? family : undefined;
}

/** " · as Belt" for a craft made as another type of a transformed item (craftMadeAs); '' otherwise */
function madeAsSuffix(craft: CraftAnnotation, target: EnhancementTarget): string {
  const family = craftMadeAs(craft, target);
  return family === undefined ? '' : ` · as ${TRANSFORM_FAMILY_LABELS[family]}`;
}

/**
 * The item a D-stoning's or meld's cube rows are matched against (stackingCraftStats): the base's type ancestors and
 * tier, the item's own glove / belt / boot type swapped for the type of `family` when the craft was made as another
 * type (a transformed item; the corruption slots name each type's item type code); undefined for an unknown base.
 */
export function stackingItemOf(
  target: EnhancementTarget,
  family: CraftingSlot | undefined,
  lookups: CraftLookups | undefined
): StackingCraftItem | undefined {
  const base = target.base;
  if (base === undefined) return undefined;
  const own = target.families.at(0);
  const typeOf = (entry: CraftingSlot) => lookups?.corruptionSlots.find((slot) => slot.slot === ENHANCE_SLOT_BY_FAMILY[entry])?.typeCode;
  const from = own === undefined ? undefined : typeOf(own);
  const to = family === undefined ? undefined : typeOf(family);
  if (from === undefined || to === undefined || from === to) return { ancestors: base.ancestors, tier: base.tier };
  return { ancestors: base.ancestors.map((code) => (code === from ? to : code)), tier: base.tier };
}

/** What a forging adds to an item (forgingBonus) */
export interface ForgingBonus {
  readonly lines: readonly string[];
  /** The saved stats (crafting.json `statsBySlot` / a subtype's `stats`); undefined when the bundle has none */
  readonly stats: readonly SavedStatRangeTuple[] | undefined;
  /** The bonus text that is no saved stat */
  readonly text: readonly string[];
}

/** Plural names of the forging subtypes' item types for the note on an item whose base is unknown */
const SUBTYPE_NAMES: Readonly<Partial<Record<string, string>>> = { wand: 'wands', staf: 'staves', orb: 'orbs' };

/**
 * A forging's bonus on the target: with a known base the first of the option's `subtypes` (cubemain file order) for
 * the target's family whose item type the base is or whose code it has (a wand's rune forging), else the family's row
 * (`bySlot`); undefined when the forging cannot go on the item. `as`: the type a transformed item was when it was
 * forged (its family's row instead of the item's own). The cube uses the first row that matches the item, so
 * the subtype rows (before the `weap` rows in cubemain) decide for those bases.
 */
export function forgingBonus(option: ForgingOption, target: EnhancementTarget, as?: TransformFamily): ForgingBonus | undefined {
  const family = craftFamily(target, as);
  if (family === undefined) return undefined;
  const base = target.base;
  const subtype =
    base === undefined
      ? undefined
      : option.subtypes?.find(
          (entry) =>
            entry.slot === family &&
            (entry.code !== undefined ? entry.code === base.code : entry.type !== undefined && base.ancestors.includes(entry.type))
        );
  if (subtype !== undefined) return { lines: subtype.lines, stats: subtype.stats, text: subtype.text ?? [] };
  const lines = option.bySlot[family];
  return lines === undefined ? undefined : { lines, stats: option.statsBySlot?.[family], text: option.textBySlot?.[family] ?? [] };
}

/**
 * "Wands, staves and orbs get another bonus (the Mythical Arcane Staff does not).": for a forging on an item whose base
 * is unknown (a custom item) when some items of its family get other lines than the family's row (a base row with the
 * family's lines named as the exception); undefined otherwise
 */
function forgingSubtypeNote(
  option: ForgingOption,
  target: EnhancementTarget,
  lookups: CraftLookups | undefined,
  as?: TransformFamily
): string | undefined {
  const family = craftFamily(target, as);
  if (target.base !== undefined || family === undefined) return undefined;
  const generic = (option.bySlot[family] ?? []).join('\n');
  const names = [
    ...new Set(
      (option.subtypes ?? [])
        .filter((entry) => entry.slot === family && entry.lines.join('\n') !== generic)
        .map((entry) =>
          entry.code !== undefined
            ? (lookups?.baseByCode.get(entry.code)?.name ?? entry.code)
            : (SUBTYPE_NAMES[entry.type ?? ''] ?? entry.type ?? '')
        )
    ),
  ];
  if (names.length === 0) return undefined;
  // A base row with the family's own lines (the Mythical Arcane Staff, a staff, before the staff rows) keeps that bonus
  const same = [
    ...new Set(
      (option.subtypes ?? [])
        .filter((entry) => entry.slot === family && entry.code !== undefined && entry.lines.join('\n') === generic)
        .map((entry) => `the ${lookups?.baseByCode.get(entry.code ?? '')?.name ?? entry.code ?? ''}`)
    ),
  ];
  const list = andList(names);
  const except = same.length === 0 ? '' : ` (${andList(same)} ${same.length === 1 ? 'does' : 'do'} not)`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} get another bonus${except}.`;
}

/** "a, b and c" */
const andList = (names: readonly string[]): string =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;

/** "Quivers can only be corrupted.": for a target with a corruption table and nothing else; undefined otherwise */
export function onlyCorruptionText(target: EnhancementTarget): string | undefined {
  const names = OWN_KIND_NAMES[target.corruptionSlot];
  if (names === undefined || target.families.length > 0 || target.anointmentPools.length > 0) return undefined;
  return `${names.many} can only be corrupted.`;
}

/** Said of a corruption made for another item kind (a shield corruption on a quiver, a weapon one on a helm) */
export const OTHER_KIND_CORRUPTION = 'Made for another kind of item, so nothing is added.';

/** The crafting families' names for "Cannot be applied to a weapon." */
const FAMILY_NAMES: Readonly<Record<CraftingSlot, string>> = {
  weapon: 'a weapon',
  shield: 'a shield',
  helmet: 'a helmet',
  armor: 'body armor',
  gloves: 'gloves',
  boots: 'boots',
  belt: 'a belt',
  amulet: 'an amulet',
  ring: 'a ring',
};

/** Said of an enhancement cubemain does not apply to a runeword (`nru`): a corruption, an anointment, some forgings */
export const RUNEWORD_FORGING = 'Cannot be applied to a runeword.';

/**
 * Whether cubemain keeps a forging kind off a runeword item (`nru` on every row that could take it): every Rune and
 * (class) Skill Forging row for weapons and armour; the All Skills and Stat Forging rows for normal, superior and low
 * quality items. The magic rows of those two have no `nru` (whether they work on a magic runeword is not verified);
 * Aura Forging is for amulets, which no runeword takes.
 */
function forgingBlocksRuneword(kind: ForgingKind, runeword: 'normal' | 'magic'): boolean {
  return kind === 'rune' || kind === 'skill' || ((kind === 'all' || kind === 'stat') && runeword === 'normal');
}

/**
 * Why an annotation does not fit the target, in a plain sentence; undefined when it does (or when the problem is
 * another one: unknown ids are stale, an anointment of another pool is outdated, see anointmentFits). A corruption of
 * another table (OTHER_KIND_CORRUPTION; a transformed item takes the three types' tables); a kind the item cannot take:
 * an anointment on a known base no pool takes, a forging, D-stoning or meld on an item without a crafting family
 * ("Cannot be applied to a quiver."); a forging or meld made as another type (`as`) on an item that is not transformed.
 * With `lookups` also a known forging, D-stoning or meld option that has no row for the family it is made as (the
 * item's own, or its `as` on a transformed item: Holy Symbol + Stamina Potion on a weapon: "Cannot be applied to a
 * weapon."). On a runeword (`target.runeword`) any corruption or anointment and a forging it cannot take
 * (forgingBlocksRuneword): RUNEWORD_FORGING.
 */
export function craftUnfitReason(craft: CraftAnnotation, target: EnhancementTarget, lookups?: CraftLookups): string | undefined {
  const cannot = `Cannot be applied to ${target.sanctification === 'jewel' ? 'a jewel' : (OWN_KIND_NAMES[target.corruptionSlot]?.one ?? 'this item')}.`;
  switch (craft.kind) {
    // jewels; rings and amulets with the Jeweler perk (EnhancementTarget.sanctification)
    case 'sanctification':
      return target.sanctification === undefined ? NOT_SANCTIFIABLE : undefined;
    // cubemain keeps every corruption and anointment off a runeword, magic ones included: every gear row that starts or
    // rolls one has `nru` (the "Add Corruption / Anointment Dummy Stat" rows, the Sanctimonious ones too, and every
    // outcome row). D-stoning and gem melds have no `nru` row, so a runeword takes them.
    case 'corruption':
      if (target.runeword !== undefined) return RUNEWORD_FORGING;
      return target.corruptionSlots.includes(craft.slot) ? undefined : OTHER_KIND_CORRUPTION;
    case 'anointment':
      if (target.runeword !== undefined) return RUNEWORD_FORGING;
      return target.base !== undefined && target.anointmentPools.length === 0 ? cannot : undefined;
    case 'forge':
    case 'dstone':
    case 'meld': {
      if (craftFamily(target) === undefined) return cannot;
      const as = asOf(craft);
      // a forging or meld made as another type on an item that is not transformed (any more)
      if (as !== undefined && craftFamily(target, as) === undefined) return madeAsOtherType(as);
      // the family whose row it uses: its `as` on a transformed item, else the item's own
      const family = craftFamily(target, as);
      if (family === undefined) return cannot;
      const noRow = `Cannot be applied to ${FAMILY_NAMES[family]}.`;
      if (craft.kind === 'forge') {
        if (target.runeword !== undefined && forgingBlocksRuneword(craft.forge, target.runeword)) return RUNEWORD_FORGING;
        const option = lookups === undefined ? undefined : forgingOf(craft, lookups);
        return option !== undefined && forgingBonus(option, target, craft.as) === undefined ? noRow : undefined;
      }
      const option = lookups === undefined ? undefined : stackingOf(craft, lookups);
      return option !== undefined && option.bySlot[family] === undefined ? noRow : undefined;
    }
  }
}

/** Said of a sanctification on an item that cannot take one (only jewels, and rings and amulets with a perk) */
export const NOT_SANCTIFIABLE = 'Only jewels, rings and amulets can be sanctified, so nothing is added.';

/** Said of a forging or meld made as another type (`as`) on an item that is not a transformed glove, belt or boot */
const madeAsOtherType = (as: TransformFamily) =>
  `Made as ${TRANSFORM_FAMILY_LABELS[as]}, and this item is not transformed, so nothing is added.`;

/**
 * Whether an anointment fits the target: an ESR 3.3 one whose pool is among the target's. Not an ESR 3.2 one (per-slot
 * pool), nor one left from another item (an axe anointment on a sword).
 */
export function anointmentFits(craft: Extract<CraftAnnotation, { kind: 'anointment' }>, target: EnhancementTarget): boolean {
  return 'itemType' in craft && target.anointmentPools.some((pool) => pool.slot === craft.itemType);
}

// --- Second anointment (the Blacksmith perk Sanctimonious) ---------------------------------------------------------

/**
 * Most anointments on an item: cubemain "Check if Already Anointed - Sanctimonious" (`item_anointed` ≥ 2 → void) stops
 * a third; "Check if Already Anointed" (`item_anointed` = 1 → void) stops a second without the perk.
 */
export const ANOINTMENTS_MAX = 2;

/** The title prefix of an item's second anointment ("Second anointment · of Fury") */
export const SECOND_ANOINTMENT = 'Second anointment';

/** The perk a second anointment needs (enhance.json `AnointmentSlot.secondPerk`) */
export type AnointmentPerk = NonNullable<AnointmentSlot['secondPerk']>;

/** The Archaeologist perk a runeword in a magic item needs (its stat: powerOverwhelming.ts `POWER_OVERWHELMING_PERK`) */
export const POWER_OVERWHELMING: AnointmentPerk = { tree: 'Archaeologist', title: 'Power Overwhelming' };

/** What needs a perk, the start of its note: PerkNote (linked) and the plain sentences below share them */
export const PERK_LEADS = {
  secondAnointment: 'A second anointment needs',
  sanctification: 'Sanctifying a ring or amulet needs',
  powerOverwhelming: 'Making a runeword in a magic item needs',
} as const;

/** "<lead> the <tree> perk <title>." */
const perkSentence = (lead: string, perk: AnointmentPerk) => `${lead} the ${perk.tree} perk ${perk.title}.`;

/** "A second anointment needs the Blacksmith perk Sanctimonious." */
export const secondAnointmentNote = (perk: AnointmentPerk) => perkSentence(PERK_LEADS.secondAnointment, perk);

/** The pool of an ESR 3.3 anointment among the target's; undefined for an ESR 3.2 one or another item's */
const anointmentPoolOf = (craft: Extract<CraftAnnotation, { kind: 'anointment' }>, target: EnhancementTarget) =>
  'itemType' in craft ? target.anointmentPools.find((pool) => pool.slot === craft.itemType) : undefined;

/**
 * Whether an anointment is its pool's Socketed outcome: a roll past the socketed items' range (enhance.json
 * `socketedRollRange`: the "<type> Socketed" dummy rows roll one less, so a socketed item never gets "Socketed (3)")
 */
function isSocketOutcome(craft: CraftAnnotation | undefined, target: EnhancementTarget): boolean {
  if (craft?.kind !== 'anointment') return false;
  const range = anointmentPoolOf(craft, target)?.socketedRollRange ?? null;
  return range !== null && craft.roll > range;
}

/**
 * Whether an annotation is an anointment that fits the target (anointmentFits, craftUnfitReason): only these count as
 * the item's first and second anointment. One that does not fit (another item's pool, a runeword's) stays listed as
 * such and never counts.
 */
export function isFittingAnointment(craft: CraftAnnotation | undefined, target: EnhancementTarget): boolean {
  return craft?.kind === 'anointment' && anointmentFits(craft, target) && craftUnfitReason(craft, target) === undefined;
}

/** How many fitting anointments come before the one at `index` in the item's craft order (0: it is the first) */
const anointmentOrdinal = (crafts: readonly CraftAnnotation[], index: number, target: EnhancementTarget) =>
  crafts.slice(0, index).filter((craft) => isFittingAnointment(craft, target)).length;

/** Whether the annotation at `index` is the item's second anointment (by craft order, fitting anointments only) */
export function isSecondAnointment(crafts: readonly CraftAnnotation[], index: number, target: EnhancementTarget): boolean {
  return isFittingAnointment(crafts.at(index), target) && anointmentOrdinal(crafts, index, target) === 1;
}

/**
 * The perk the target's second anointment needs: its pools' (cubemain "Add Anointment Dummy Stat - <type> -
 * Sanctimonious", a condition on the Blacksmith perk stat, for every weapon and armour pool, socketed or not; not for
 * rings and amulets); undefined when no pool of the target has one. `pool`: that pool's only.
 */
export function secondAnointmentPerk(target: EnhancementTarget, pool?: string): AnointmentPerk | undefined {
  return target.anointmentPools.find((entry) => (pool === undefined || entry.slot === pool) && entry.secondPerk !== undefined)?.secondPerk;
}

/** Said where a transformed item is offered, or has, a second anointment that may come from another type's pool */
export const OTHER_TYPE_SECOND_ANOINTMENT =
  "Whether a transformed item can take its second anointment from a different type's pool than its first is not verified.";

/**
 * Whether OTHER_TYPE_SECOND_ANOINTMENT applies: a transformed item that is offered a second anointment
 * (secondAnointmentGroups: every pool of the target) or has two fitting anointments
 */
export function otherTypeSecondAnointment(target: EnhancementTarget, lookups: CraftLookups, crafts: readonly CraftAnnotation[]): boolean {
  if (!target.transformed) return false;
  if (crafts.filter((craft) => isFittingAnointment(craft, target)).length > 1) return true;
  return secondAnointmentGroups(target, lookups, crafts).length > 0;
}

/** Said of a third anointment */
export const THIRD_ANOINTMENT = 'An item can be anointed twice at most, so nothing is added.';
/** Said of a second anointment on an item whose pool has no second one (rings, amulets) */
export const NO_SECOND_ANOINTMENT = 'Only weapons and armor can be anointed a second time, so nothing is added.';
/** Said of a second anointment that is the Socketed outcome when the first one is too */
export const SECOND_SOCKETED =
  'Both anointments are Socketed: after one the item has sockets, and a socketed item cannot roll Socketed, so nothing is added.';

/**
 * Why the anointment at `index` cannot be on the item where it is in the craft order; undefined for the first one, for
 * a second one that can be, and for any other kind. A third one (THIRD_ANOINTMENT); a second one of a pool without a
 * second anointment (NO_SECOND_ANOINTMENT); a second Socketed outcome when the first is one too (SECOND_SOCKETED). An
 * anointment of another pool is left to anointmentFits (outdated).
 */
export function anointmentOrderReason(crafts: readonly CraftAnnotation[], index: number, target: EnhancementTarget): string | undefined {
  const craft = crafts.at(index);
  // an anointment that does not fit has its own reason (craftUnfitReason, outdated) and no place among the others
  if (craft?.kind !== 'anointment' || !isFittingAnointment(craft, target)) return undefined;
  const ordinal = anointmentOrdinal(crafts, index, target);
  if (ordinal === 0) return undefined;
  if (ordinal >= ANOINTMENTS_MAX) return THIRD_ANOINTMENT;
  const pool = anointmentPoolOf(craft, target);
  if (pool === undefined) return undefined;
  if (pool.secondPerk === undefined) return NO_SECOND_ANOINTMENT;
  const first = crafts.find((entry) => isFittingAnointment(entry, target));
  return isSocketOutcome(first, target) && isSocketOutcome(craft, target) ? SECOND_SOCKETED : undefined;
}

// --- Sanctification (Lucion's Relic) --------------------------------------------------------------------------------

/** Said of a second sanctification: cubemain "Check if already Sanctified" (the marker stat = 1 → void), enhance.json `once` */
export const SECOND_SANCTIFICATION = 'An item can be sanctified once, so nothing is added.';

/** Why the sanctification at `index` cannot be on the item: another one comes before it (SECOND_SANCTIFICATION); else undefined */
export function sanctificationOrderReason(crafts: readonly CraftAnnotation[], index: number): string | undefined {
  if (crafts.at(index)?.kind !== 'sanctification') return undefined;
  return crafts.slice(0, index).some((craft) => craft.kind === 'sanctification') ? SECOND_SANCTIFICATION : undefined;
}

/** "Sanctifying a ring or amulet needs the Jeweler perk Hallowed Accessories." */
export const sanctificationPerkNote = (perk: AnointmentPerk) => perkSentence(PERK_LEADS.sanctification, perk);

/**
 * Why the annotation at `index` of the item's list does not fit (craftUnfitReason, then its place among the
 * anointments: anointmentOrderReason, or a second sanctification: sanctificationOrderReason); undefined when it does
 */
export function craftUnfitReasonAt(
  crafts: readonly CraftAnnotation[],
  index: number,
  target: EnhancementTarget,
  lookups?: CraftLookups
): string | undefined {
  const craft = crafts.at(index);
  if (craft === undefined) return undefined;
  return (
    craftUnfitReason(craft, target, lookups) ?? anointmentOrderReason(crafts, index, target) ?? sanctificationOrderReason(crafts, index)
  );
}

/**
 * How many of the item's annotations fit `before` and do not fit `after` (craftUnfitReasonAt; an anointment of a pool
 * `after` lacks too): what ending a transform stops counting (the enhancements made as another type)
 */
export function craftsStoppedFitting(
  crafts: readonly CraftAnnotation[],
  before: EnhancementTarget,
  after: EnhancementTarget,
  lookups: CraftLookups
): number {
  const fits = (index: number, target: EnhancementTarget) => {
    const craft = crafts[index];
    return (
      craftUnfitReasonAt(crafts, index, target, lookups) === undefined && (craft.kind !== 'anointment' || anointmentFits(craft, target))
    );
  };
  return crafts.filter((_, index) => fits(index, before) && !fits(index, after)).length;
}

/** "3 enhancements made as another type now add nothing." (craftsStoppedFitting); undefined for none */
export function stoppedFittingText(count: number): string | undefined {
  if (count <= 0) return undefined;
  return count === 1
    ? '1 enhancement made as another type now adds nothing.'
    : `${String(count)} enhancements made as another type now add nothing.`;
}

/**
 * Shown for an anointment the slot's item cannot roll: an ESR 3.2 one (one pool per slot, gone since ESR 3.3) or one
 * of another item type (the item changed); the picker offers the item's pools again
 */
export const OUTDATED_ANOINTMENT = 'Anointment outdated, pick again';

export interface RenderedCraft {
  readonly title: string;
  readonly lines: readonly string[];
  /** The exact skills the lines' properties name (corruption / anointment outcomes), for the skill peek */
  readonly hints?: readonly SkillHint[];
  /** A muted extra line (D-stoning per-use steps and cap, corruption quality variants) */
  readonly note?: string;
  /**
   * D-stoning / gem melds: the uses past the point where no cube recipe applies to the item ("Only 24 of the 30 uses
   * add anything: …"); omitted when every use adds something or the rows are not in the bundle
   */
  readonly unused?: string;
  /** The ids no longer resolve in the current bundles (or the bundles are unavailable): title from the ids, no lines */
  readonly stale: boolean;
  /**
   * Why the annotation does not fit the item (craftUnfitReason: a corruption for another kind of item, a kind the item
   * cannot take): no lines, it adds nothing; it stays listed so it can be removed
   */
  readonly unfit?: string;
  /**
   * The perk the annotation needs (a second anointment: the Blacksmith perk Sanctimonious, renderCrafts), for a linked
   * note; `note` holds the same as a plain sentence (secondAnointmentNote)
   */
  readonly perk?: AnointmentPerk;
  /**
   * The perk a ring's or amulet's sanctification needs (EnhancementTarget.sanctification `perk`: the Jeweler perk
   * Hallowed Accessories), for a linked note; `note` holds the same as a plain sentence (sanctificationPerkNote)
   */
  readonly sanctifyPerk?: AnointmentPerk;
}

const stale = (title: string): RenderedCraft => ({ title, lines: [], stale: true });

/** An outcome's exact skills (`hints`), left out when its lines name none */
function hintsOf(outcome: Pick<CorruptionOutcome, 'mods'>, lookups: CraftLookups | undefined): Pick<RenderedCraft, 'hints'> {
  const hints = enhanceSkillHints(outcome.mods, lookups?.enhanceSkills);
  return hints.length === 0 ? {} : { hints };
}
const levelLine = (levelReq: number) => `+${String(levelReq)} Level Required`;

/** itemstatcost `item_levelreq`: the level requirement a stacking craft's rows add */
export const LEVEL_REQ_STAT = 92;

/** Said of the level requirement the enhancements added once it was removed (EnhancementTarget.mapled) */
export const MAPLED_TEXT = 'removed with Maple Leaves';

/**
 * How much added level requirement one Maple Leaf recipe takes off the item: cubemain `[SECRET50]` (Perfect Gem +
 * Maple Leaf + the scroll, which comes back) "Lvl Req -1" on a weapon (`weap`, item_levelreq ≥ 1) and "Lvl Req -1"
 * (item_levelreq = 1) / "Lvl Req -2" (item_levelreq ≥ 1) on armour, rings and amulets (`armo`, `ring`, `amul`): 1 for
 * a weapon, 2 for the others; undefined for an item no row takes (a quiver). An unknown base: by its slot family.
 */
export function mapleLeafStep(target: EnhancementTarget): 1 | 2 | undefined {
  const base = target.base;
  if (base === undefined) return target.families.at(0) === 'weapon' ? 1 : 2;
  return baseMapleLeafStep(base);
}

/** mapleLeafStep of a known base: 1 for a weapon, 2 for armour, rings and amulets, undefined for others (a quiver) */
export function baseMapleLeafStep(base: Pick<BaseItem, 'ancestors'>): 1 | 2 | undefined {
  if (base.ancestors.includes('weap')) return 1;
  return ['armo', 'ring', 'amul'].some((type) => base.ancestors.includes(type)) ? 2 : undefined;
}

/** The Maple Leaf recipes it takes to remove this much added level requirement (mapleLeafStep); undefined when none applies */
export function mapleLeafCount(levelReq: number, target: EnhancementTarget): number | undefined {
  const step = mapleLeafStep(target);
  return step === undefined ? undefined : Math.ceil(Math.max(0, levelReq) / step);
}

/** The plain sentence for uses that add nothing (the Item Planner's enhancement notes say the same) */
export function unusedUsesText(applied: number, uses: number): string | undefined {
  if (applied >= uses) return undefined;
  return applied === 0
    ? `None of the ${String(uses)} uses adds anything: no cube recipe applies to this item any more.`
    : `Only ${String(applied)} of the ${String(uses)} uses add anything: after that no cube recipe applies to this item.`;
}

/** A rendered annotation and the cap / counter state after it (stackingCraftStats), for the next one on the same item */
interface RenderedWithCaps {
  readonly rendered: RenderedCraft;
  readonly caps: StackingCaps;
}

/**
 * Title and lines of an annotation on an item (its enhancement target), from the bundles; never throws. An annotation
 * that does not fit the target (craftUnfitReason) has its title, no lines and the reason (`unfit`); an anointment of
 * another pool (anointmentFits) is outdated.
 */
export function renderCraft(craft: CraftAnnotation, target: EnhancementTarget, lookups: CraftLookups | undefined): RenderedCraft {
  return renderWithCaps(craft, target, lookups, {}).rendered;
}

/**
 * The annotations of one item in their order (renderCraft each), the D-stonings and gem melds applied one after the
 * other from the cap / counter state the earlier ones left, like the cube and the Item Planner (shared caps, the one
 * meld counter: 20 melds on a weapon, 10 elsewhere, all gems together). The second anointment is titled "Second
 * anointment" with the perk it needs (`perk`, `note`); one that cannot be there (anointmentOrderReason) is `unfit`.
 */
export function renderCrafts(
  crafts: readonly CraftAnnotation[],
  target: EnhancementTarget,
  lookups: CraftLookups | undefined
): RenderedCraft[] {
  let caps: StackingCaps = {};
  return crafts.map((craft, index) => {
    const order =
      lookups === undefined ? undefined : (anointmentOrderReason(crafts, index, target) ?? sanctificationOrderReason(crafts, index));
    const next =
      order === undefined || craftUnfitReason(craft, target, lookups) !== undefined
        ? renderWithCaps(craft, target, lookups, caps)
        : { rendered: { title: unfitTitle(craft, lookups, target), lines: [], stale: false, unfit: order }, caps };
    caps = next.caps;
    return isSecondAnointment(crafts, index, target) ? asSecondAnointment(next.rendered, craft, target) : next.rendered;
  });
}

/** A rendered anointment as the item's second: "Second anointment · of Fury", with the perk it needs */
function asSecondAnointment(rendered: RenderedCraft, craft: CraftAnnotation, target: EnhancementTarget): RenderedCraft {
  const title = rendered.title.startsWith('Anointment')
    ? `${SECOND_ANOINTMENT}${rendered.title.slice('Anointment'.length)}`
    : rendered.title;
  const perk = rendered.unfit === undefined ? secondAnointmentPerk(target, 'itemType' in craft ? craft.itemType : undefined) : undefined;
  return { ...rendered, title, ...(perk === undefined ? {} : { perk, note: secondAnointmentNote(perk) }) };
}

function renderWithCaps(
  craft: CraftAnnotation,
  target: EnhancementTarget,
  lookups: CraftLookups | undefined,
  caps: StackingCaps
): RenderedWithCaps {
  // without the bundles every annotation is stale (no target data to judge the fit by)
  const unfit = lookups === undefined ? undefined : craftUnfitReason(craft, target, lookups);
  if (unfit !== undefined) return { rendered: { title: unfitTitle(craft, lookups, target), lines: [], stale: false, unfit }, caps };
  if (craft.kind === 'dstone' || craft.kind === 'meld') return renderStacking(craft, target, lookups, caps);
  return { rendered: renderOther(craft, target, lookups), caps };
}

/**
 * The title of an annotation that does not fit the item: its kind and, where the bundles know it, its choice; a
 * corruption of a glove, belt or boot table that is not the item's own keeps its type ("Corruption · as Belt", also on
 * an item no longer transformed)
 */
function unfitTitle(craft: CraftAnnotation, lookups: CraftLookups | undefined, target: EnhancementTarget): string {
  switch (craft.kind) {
    case 'corruption': {
      const family = familyOfCorruptionSlot(craft.slot);
      const own = target.families.at(0);
      return isTransformFamily(own) && isTransformFamily(family) && family !== own
        ? `Corruption · as ${TRANSFORM_FAMILY_LABELS[family]}`
        : 'Corruption';
    }
    case 'sanctification':
      return 'Sanctification';
    case 'anointment': {
      const label = lookups === undefined ? undefined : anointmentOutcomeOf(craft, lookups)?.label;
      return label === undefined ? 'Anointment' : `Anointment · ${label}`;
    }
    case 'forge': {
      const option = lookups?.forgings.get(forgeId(craft.forge, craft.key));
      const as = craft.as === undefined ? '' : ` · as ${TRANSFORM_FAMILY_LABELS[craft.as]}`;
      return option === undefined ? `Forging${as}` : `${FORGING_KIND_LABELS[option.kind]} · ${option.label}${as}`;
    }
    case 'dstone':
    case 'meld': {
      const option = lookups?.stacking.get(stackingId(craft.kind, craft.material, craft.kind === 'dstone' ? craft.switchItem : undefined));
      const kindLabel = craft.kind === 'dstone' ? 'D-stoning' : 'Gem melding';
      const switchLabel = option?.switchItem !== undefined ? ` + ${option.switchItem.label}` : '';
      const as = craft.kind === 'meld' && craft.as !== undefined ? ` · as ${TRANSFORM_FAMILY_LABELS[craft.as]}` : '';
      return `${kindLabel} · ${option?.material.label ?? craft.material}${switchLabel} ×${String(craft.uses)}${as}`;
    }
  }
}

/**
 * A D-stoning or gem meld: the first step's per-use bonus lines, the added level requirement, the per-use steps and the
 * cap. With the cube rows in the bundle (crafting.json `stackingRows`) the level requirement is what `stackingCraftStats`
 * adds for these uses from `caps` (the item's type and tier when its base is known, else the untiered rows), the uses
 * that add nothing are said (`unused`), a craft that adds nothing at all has no bonus lines, and the note says when
 * later uses add another bonus than the first use's lines; without the rows, the per-use level requirement times the
 * uses. On a target whose added level requirement was removed (`mapled`) the level line says so ("+12 Level Required:
 * removed with Maple Leaves").
 */
function renderStacking(
  craft: Extract<CraftAnnotation, { kind: 'dstone' | 'meld' }>,
  target: EnhancementTarget,
  lookups: CraftLookups | undefined,
  caps: StackingCaps
): RenderedWithCaps {
  const switchItem = craft.kind === 'dstone' ? craft.switchItem : undefined;
  const option = lookups?.stacking.get(stackingId(craft.kind, craft.material, switchItem));
  const family = craftFamilyOf(craft, target);
  const step = family === undefined ? undefined : option?.bySlot[family];
  const uses = ` ×${String(craft.uses)}`;
  const kindLabel = craft.kind === 'dstone' ? 'D-stoning' : 'Gem melding';
  if (lookups === undefined || option === undefined || step === undefined) {
    return { rendered: stale(`${kindLabel} (${craft.material}${switchItem !== undefined ? ` + ${switchItem}` : ''})${uses}`), caps };
  }
  const switchLabel = option.switchItem !== undefined ? ` + ${option.switchItem.label}` : '';
  const steps = step.steps ?? [];
  // Per-use amounts and the cap, never a summed total: the amount per use shrinks as the cap stat grows
  const note = [
    ...(steps.length > 1 ? [`per use: ${steps.join(', ')}`] : []),
    ...(step.capLines !== undefined ? [`cap: ${step.capLines.join(', ')}`] : []),
  ].join(' · ');
  const title = `${kindLabel} · ${option.material.label}${switchLabel}${uses}${madeAsSuffix(craft, target)}`;
  const item = stackingItemOf(target, family, lookups);
  const rows = step.rows === undefined || lookups.stackingRows.length === 0 ? null : lookups.stackingRows;
  // the meld counter and the caps are the item's, whatever type a meld was made as (one counter for every gem)
  const options = { ...(item === undefined ? {} : { item }), caps };
  const total = rows === null ? null : stackingCraftStats(step, rows, craft.uses, options);
  // A later row with another bonus than the first use's (Void Shard on armour: summon resists, then physical resist):
  // the lines show the first use only, so say there is more
  const firstStats = new Set(rows === null ? [] : stackingCraftStats(step, rows, 1, options).stats.map(([stat]) => stat));
  const more = total !== null && total.stats.some(([stat]) => !firstStats.has(stat));
  const fullNote = [note, ...(more ? ['later uses add other bonuses too'] : [])].filter((part) => part !== '').join(' · ');
  const levelReq =
    total === null
      ? step.levelReq * craft.uses
      : total.stats.filter(([stat]) => stat === LEVEL_REQ_STAT).reduce((sum, [, , value]) => sum + value, 0);
  const unused = total === null ? undefined : unusedUsesText(total.applied, craft.uses);
  // Maple Leaves took the added level requirement off again (the item's flag): the line says so
  const level = target.mapled === true ? `${levelLine(levelReq)}: ${MAPLED_TEXT}` : levelLine(levelReq);
  const rendered: RenderedCraft = {
    title,
    lines: total?.applied === 0 ? [] : [...step.lines, level],
    ...(fullNote !== '' ? { note: fullNote } : {}),
    ...(unused !== undefined ? { unused } : {}),
    stale: false,
  };
  return { rendered, caps: total?.caps ?? caps };
}

function renderOther(
  craft: Exclude<CraftAnnotation, { kind: 'dstone' | 'meld' }>,
  target: EnhancementTarget,
  lookups: CraftLookups | undefined
): RenderedCraft {
  switch (craft.kind) {
    case 'corruption': {
      const outcome = lookups?.corruption.get(rollId(craft.slot, craft.roll));
      if (outcome === undefined) return stale(`Corruption (roll ${String(craft.roll)})`);
      const variantQualities = (outcome.variants ?? []).flatMap((variant) => variant.qualities.map((quality) => QUALITY_LABELS[quality]));
      return {
        title: `Corruption${madeAsSuffix(craft, target)}`,
        lines: outcome.lines,
        ...hintsOf(outcome, lookups),
        ...(variantQualities.length > 0 ? { note: `Other values on ${variantQualities.join(' / ')} items` } : {}),
        stale: false,
      };
    }
    case 'anointment': {
      if (!('itemType' in craft)) return stale(OUTDATED_ANOINTMENT);
      if (lookups !== undefined && !anointmentFits(craft, target)) return stale(OUTDATED_ANOINTMENT);
      const outcome = lookups?.anointment.get(rollId(craft.itemType, craft.roll));
      if (outcome === undefined) return stale(`Anointment (roll ${String(craft.roll)})`);
      return {
        title: `${outcome.label !== undefined ? `Anointment · ${outcome.label}` : 'Anointment'}${madeAsSuffix(craft, target)}`,
        lines: outcome.lines,
        ...hintsOf(outcome, lookups),
        stale: false,
      };
    }
    case 'forge': {
      const option = lookups?.forgings.get(forgeId(craft.forge, craft.key));
      const bonus = option === undefined ? undefined : forgingBonus(option, target, craft.as);
      if (option === undefined || bonus === undefined) return stale(`Forging (${craft.forge} ${craft.key})`);
      const note = forgingSubtypeNote(option, target, lookups, craft.as);
      return {
        title: `${FORGING_KIND_LABELS[option.kind]} · ${option.label}${madeAsSuffix(craft, target)}`,
        lines: bonus.lines,
        ...(note !== undefined ? { note } : {}),
        stale: false,
      };
    }
    case 'sanctification': {
      const outcome = lookups?.sanctification.get(craft.roll);
      if (outcome === undefined) return stale(`Sanctification (roll ${String(craft.roll)})`);
      // a ring or amulet: the Jeweler perk (a jewel needs none)
      const perk = target.sanctification === 'perk' ? lookups?.sanctificationPerk?.perk : undefined;
      return {
        title: 'Sanctification',
        lines: outcome.lines,
        ...hintsOf(outcome, lookups),
        ...(perk === undefined ? {} : { sanctifyPerk: perk, note: sanctificationPerkNote(perk) }),
        stale: false,
      };
    }
  }
}

/**
 * A craft chip's one-line text: the rendered title, and for a corruption or sanctification (whose title is only the
 * kind) the outcome's first line ("Corruption · +1 to All Skills"), as an anointment or forging names its pick
 */
export function craftChipTitle(craft: CraftAnnotation, rendered: Pick<RenderedCraft, 'title' | 'lines'>): string {
  const first = rendered.lines.at(0);
  if ((craft.kind !== 'corruption' && craft.kind !== 'sanctification') || first === undefined) return rendered.title;
  return `${rendered.title} · ${first}`;
}

// --- Editing ------------------------------------------------------------------------------------------------------

/**
 * One annotation per identity in a slot: a single corruption, anointment and forging (on a transformed item too: one
 * corruption and one forging in all, whatever type it was made as; anointments: see addCraft), and one D-stoning / meld
 * entry per (material, switch item) whose `uses` grows instead; melds made as different types (`as`, a transformed
 * item) are different entries. With the item's `target`, a meld's `as` equal to the target's own family (its first) is
 * the same as no `as` (the picker writes none for it): "as Belt" stored on a belt worn as boots and a plain belt meld
 * made once it is a belt again are one entry.
 */
export function craftIdentity(craft: CraftAnnotation, target?: EnhancementTarget): string {
  switch (craft.kind) {
    case 'corruption':
    case 'anointment':
    case 'forge':
    case 'sanctification':
      return craft.kind;
    case 'dstone':
      return stackingId('dstone', craft.material, craft.switchItem);
    case 'meld': {
      const id = stackingId('meld', craft.material, undefined);
      const as = target !== undefined && craft.as === target.families.at(0) ? undefined : craft.as;
      return as === undefined ? id : `${id}:${as}`;
    }
  }
}

const clampUses = (uses: number) => Math.min(CRAFT_USES_MAX, Math.max(1, Math.round(uses)));

function withUses(craft: CraftAnnotation, uses: number): CraftAnnotation {
  return craft.kind === 'dstone' || craft.kind === 'meld' ? { ...craft, uses: clampUses(uses) } : craft;
}

/**
 * Adds an annotation: a D-stoning / meld already in the list gets its uses incremented, another
 * corruption / anointment / forging replaces the existing one; a new entry past the cap is ignored. An anointment
 * replaces the item's first one, `second` (picked as the second one, CraftPickerOption.second) its second one, or is
 * added when there is none. `target` (the item's enhancement target; pass it where it is known): only anointments that
 * fit it count as the first and second (an unfit one is never replaced by a pick, it stays listed), and meld
 * identities read it (craftIdentity).
 */
export function addCraft(
  list: readonly CraftAnnotation[],
  craft: CraftAnnotation,
  options: { readonly second?: boolean; readonly target?: EnhancementTarget } = {}
): readonly CraftAnnotation[] {
  const { second = false, target } = options;
  if (craft.kind === 'anointment' && target !== undefined) {
    const fitting = list.flatMap((entry, position) => (isFittingAnointment(entry, target) ? [position] : []));
    const at = second ? fitting.at(1) : fitting.at(0);
    if (at !== undefined) return replaceCraft(list, at, craft);
    return list.length >= CRAFTS_MAX_PER_SLOT ? list : [...list, craft];
  }
  if (second && craft.kind === 'anointment') {
    const index = list.findIndex(
      (entry, position) => entry.kind === 'anointment' && list.slice(0, position).some((e) => e.kind === 'anointment')
    );
    if (index >= 0) return replaceCraft(list, index, craft);
    return list.length >= CRAFTS_MAX_PER_SLOT ? list : [...list, craft];
  }
  const identity = craftIdentity(craft, target);
  const index = list.findIndex((entry) => craftIdentity(entry, target) === identity);
  if (index >= 0) {
    const existing = list[index];
    const next = existing.kind === 'dstone' || existing.kind === 'meld' ? withUses(existing, existing.uses + 1) : craft;
    return list.map((entry, position) => (position === index ? next : entry));
  }
  return list.length >= CRAFTS_MAX_PER_SLOT ? list : [...list, craft];
}

export function removeCraft(list: readonly CraftAnnotation[], index: number): readonly CraftAnnotation[] {
  return list.filter((_, position) => position !== index);
}

/** Puts `craft` in place of the annotation at `index` (the Item Planner's Replace of one of two anointments) */
export function replaceCraft(list: readonly CraftAnnotation[], index: number, craft: CraftAnnotation): readonly CraftAnnotation[] {
  return list.map((entry, position) => (position === index ? craft : entry));
}

/** Sets the uses of the D-stoning / meld entry at `index` (clamped to 1..CRAFT_USES_MAX); other kinds are unchanged. */
export function setCraftUses(list: readonly CraftAnnotation[], index: number, uses: number): readonly CraftAnnotation[] {
  return list.map((entry, position) => (position === index ? withUses(entry, uses) : entry));
}

/** Drops slots with no annotations before saving (no empty lists are stored). */
export function compactCrafts<K extends string>(
  crafts: Partial<Record<K, readonly CraftAnnotation[]>>
): Partial<Record<K, readonly CraftAnnotation[]>> {
  const result: Partial<Record<K, readonly CraftAnnotation[]>> = {};
  for (const slot of Object.keys(crafts) as K[]) {
    const list = crafts[slot];
    if (list !== undefined && list.length > 0) result[slot] = list;
  }
  return result;
}

// --- Picker -------------------------------------------------------------------------------------------------------

export interface CraftPickerOption {
  /** Unique within the picker (cmdk value) */
  readonly id: string;
  readonly label: string;
  /** Muted text under the label (the bonus lines) */
  readonly detail: string;
  /** Lower-cased text the search matches */
  readonly search: string;
  /** The annotation the option adds; null for a step that only picks an anointment pool (`pool`) */
  readonly craft: CraftAnnotation | null;
  /** The anointment pool (item type) the option picks, for an item whose base is unknown */
  readonly pool?: string;
  /** A second anointment (secondAnointmentGroups): add it with `addCraft(list, craft, { second: true })` */
  readonly second?: true;
}

export interface CraftPickerGroup {
  readonly heading: string;
  readonly options: readonly CraftPickerOption[];
}

const outcomeLabel = (outcome: { readonly lines: readonly string[]; readonly roll: number }): string =>
  outcome.lines.length > 0 ? outcome.lines[0] : `Roll ${String(outcome.roll)}`;

const option = (
  id: string,
  label: string,
  lines: readonly string[],
  craft: CraftAnnotation | null,
  searchExtra = ''
): CraftPickerOption => {
  const detail = lines.join(', ');
  return { id, label, detail, search: `${searchExtra} ${label} ${detail}`.trim().toLowerCase(), craft };
};

/**
 * The picker groups with the options whose search text holds every typed word ("ko rune", "rune fire"; a quoted
 * phrase is one term, a one-letter word a whole word: termMatches), empty groups dropped; every option for an empty
 * query. The search text has the option's kind ("corruption", "d-stoning", "rune forging"), label and lines.
 */
export function filterPickerGroups<G extends CraftPickerGroup>(groups: readonly G[], query: string): G[] {
  // A quote still being typed ('"ko') is no part of the term
  const terms = parseSearchTerms(query.trim())
    .map((term) => term.replaceAll('"', ''))
    .filter((term) => term !== '');
  return groups
    .map((group) => ({ ...group, options: group.options.filter((entry) => terms.every((term) => termMatches(entry.search, term))) }))
    .filter((group) => group.options.length > 0);
}

/**
 * Whether a search text holds a term: a one-letter term as a whole word (the runes I, U, N, A, E, O: "i rune" finds I
 * Rune, not every option with an "i" somewhere), a longer one anywhere
 */
function termMatches(search: string, term: string): boolean {
  return term.length === 1 ? search.split(/[^\p{L}\p{N}]+/u).includes(term) : search.includes(term);
}

/** The crafting family of an anointment pool's equipment group (`gloves` for the Gloves pool) */
const familyOfGroup = (group: string) =>
  (Object.keys(ANOINTMENT_GROUP_BY_FAMILY) as CraftingSlot[]).find((family) => ANOINTMENT_GROUP_BY_FAMILY[family] === group);

/** A picker option for an anointment outcome: its first line as the label, its name and other lines as the detail */
function anointmentOption(pool: AnointmentSlot, outcome: AnointmentOutcome, idPrefix: string, idSuffix: string, kindSearch: string) {
  return option(
    `${idPrefix}:${String(outcome.roll)}${idSuffix}`,
    outcomeLabel(outcome),
    [...(outcome.label !== undefined ? [outcome.label] : []), ...outcome.lines.slice(1)],
    { kind: 'anointment', itemType: pool.slot, roll: outcome.roll },
    kindSearch
  );
}

/**
 * The second anointment's picker groups (the Blacksmith perk Sanctimonious) for an item with one anointment (`existing`:
 * the item's annotations; [] unless exactly one anointment fits the target): the first one's pool when it has a second
 * anointment (cubemain rolls the same pool and range again: the "- Sanctimonious" dummy rows match the plain ones), headed
 * "Second anointment · Sword"; on a transformed item every pool of the target that has one ("Second anointment: as
 * Belt"). Whether a transformed item can take its second anointment from another type's pool is not verified: the
 * Sanctimonious rows are keyed by the item's current type (from the files), but whether its anointed marker survives
 * the `,mod` transform is not known (what `mod` keeps is itself unverified). A first
 * anointment that is its pool's Socketed outcome leaves out the Socketed outcome (a socketed item cannot roll it). Each
 * option has `second: true`.
 */
export function secondAnointmentGroups(
  target: EnhancementTarget,
  lookups: CraftLookups,
  existing: readonly CraftAnnotation[]
): CraftPickerGroup[] {
  const anointments = existing.filter(
    (craft): craft is Extract<CraftAnnotation, { kind: 'anointment' }> =>
      craft.kind === 'anointment' && anointmentFits(craft, target) && craftUnfitReason(craft, target, lookups) === undefined
  );
  const first = anointments.at(0);
  if (first === undefined || anointments.length !== 1) return [];
  const firstPool = anointmentPoolOf(first, target);
  const pools = (target.transformed ? target.anointmentPools : firstPool === undefined ? [] : [firstPool]).filter(
    (pool) => pool.secondPerk !== undefined
  );
  const firstSocketed = isSocketOutcome(first, target);
  return pools
    .map((pool) => {
      const family = familyOfGroup(pool.group);
      const as = target.transformed && isTransformFamily(family) ? TRANSFORM_FAMILY_LABELS[family] : undefined;
      const range = pool.socketedRollRange;
      const options = (lookups.anointmentByPool.get(pool.slot) ?? [])
        .filter((outcome) => !(firstSocketed && range !== null && outcome.roll > range))
        .map((outcome): CraftPickerOption => ({
          ...anointmentOption(pool, outcome, 'anointment2', `:${pool.slot}`, `${SECOND_ANOINTMENT}${as === undefined ? '' : ` as ${as}`}`),
          second: true,
        }));
      return { heading: as === undefined ? `${SECOND_ANOINTMENT} · ${pool.label}` : `${SECOND_ANOINTMENT}: as ${as}`, options };
    })
    .filter((group) => group.options.length > 0);
}

/**
 * The picker groups for an item (its enhancement target): Corruption (the target's corruption outcomes), Anointment
 * (the pool of the item's base type, headed with its name; with an unknown base and several pools first a choice of the
 * item type, then `chosenPool`'s outcomes), one group per forging kind (Skill Forging, All Skills Forging, Stat
 * Forging, Rune Forging, Aura Forging: the option's label is the class / gem / rune / stone, its detail the bonus on
 * this item, forgingBonus), D-stoning and Gem melding (options with a row for the target's family; none for a target
 * without one, a quiver). Corruption, Anointment and the forging groups are left out once the item has
 * one that fits (an anointment the item cannot roll or a corruption for another kind of item does not count: a new pick
 * replaces it); empty groups are dropped. With one anointment that fits, the second anointment's groups follow
 * (secondAnointmentGroups; options with `second: true`).
 *
 * A transformed item (`target.transformed`) gets those groups once per type, the item's own first, headed "Corruption:
 * as Gloves", "Anointment: as Belt", "Rune Forging: as Boots", "Gem melding: as Belt" (D-stoning once: the same rows
 * for the three); a forging or meld of another type than the item's own carries that type as its `as`. Still one
 * corruption and one forging in all, and up to two anointments (the second with Sanctimonious). A runeword gets no corruption, no anointment and only the
 * forgings it can take (craftUnfitReason).
 */
export function craftPickerGroups(
  target: EnhancementTarget,
  lookups: CraftLookups,
  existing: readonly CraftAnnotation[],
  chosenPool?: string
): readonly CraftPickerGroup[] {
  const own = craftFamily(target);
  const fits = (craft: CraftAnnotation) =>
    craftUnfitReason(craft, target, lookups) === undefined && (craft.kind !== 'anointment' || anointmentFits(craft, target));
  const has = (kind: CraftAnnotation['kind']) => existing.some((craft) => craft.kind === kind && fits(craft));
  // The types the options are made as: the item's own only, or the three of a transformed item (own first)
  const types = target.transformed ? target.families.filter(isTransformFamily) : [];
  const asHeading = (family: TransformFamily) => `: as ${TRANSFORM_FAMILY_LABELS[family]}`;
  const asField = (family: TransformFamily) => (family === own ? {} : { as: family });
  // The search text's kind words: the kind ("Gem melding"), on a transformed item also its type ("Gem melding as Belt")
  const kindSearch = (kindLabel: string, family: CraftingSlot | undefined) =>
    isTransformFamily(family) && types.length > 0 ? `${kindLabel} as ${TRANSFORM_FAMILY_LABELS[family]}` : kindLabel;

  // a runeword takes no corruption or anointment (craftUnfitReason: every such cubemain row has `nru`)
  const runeword = target.runeword !== undefined;
  const corruptionOptions = (slot: string, idSuffix: string) =>
    has('corruption') || runeword
      ? []
      : (lookups.corruptionBySlot.get(slot) ?? []).map((outcome) =>
          option(
            `corruption:${String(outcome.roll)}${idSuffix}`,
            outcomeLabel(outcome),
            outcome.lines.slice(1),
            { kind: 'corruption', slot, roll: outcome.roll },
            kindSearch('Corruption', familyOfCorruptionSlot(slot))
          )
        );
  const outcomes = (entry: AnointmentSlot) => lookups.anointmentByPool.get(entry.slot) ?? [];
  const anointmentOptions = (pool: AnointmentSlot, idSuffix: string) =>
    has('anointment') || runeword
      ? []
      : outcomes(pool).map((outcome) =>
          anointmentOption(pool, outcome, 'anointment', idSuffix, kindSearch('Anointment', familyOfGroup(pool.group)))
        );
  // the second anointment's groups once the item has one that fits (the Blacksmith perk Sanctimonious)
  const fitting = existing.filter((craft) => craft.kind === 'anointment' && fits(craft));
  const second = fitting.length === 1 ? secondAnointmentGroups(target, lookups, fitting) : [];
  // One group per forging kind, in FORGING_KIND_LABELS order; the option's lines are the bonus on this item (made as `as`)
  const forging = (kind: ForgingKind, family: TransformFamily | undefined) =>
    has('forge') || own === undefined || (target.runeword !== undefined && forgingBlocksRuneword(kind, target.runeword))
      ? []
      : lookups.forgingList.flatMap((forge) => {
          const as = family === undefined || family === own ? undefined : family;
          const bonus = forge.kind === kind ? forgingBonus(forge, target, as) : undefined;
          return bonus === undefined
            ? []
            : [
                option(
                  `forge:${forge.kind}:${forge.key}${family === undefined ? '' : `:${family}`}`,
                  forge.label,
                  bonus.lines,
                  { kind: 'forge', forge: forge.kind, key: forge.key, ...(family === undefined ? {} : asField(family)) },
                  kindSearch(FORGING_KIND_LABELS[forge.kind], family)
                ),
              ];
        });
  const stacking = (kind: 'dstone' | 'meld', family: TransformFamily | undefined) =>
    lookups.stackingList.flatMap((stack) => {
      const rowsFamily = family ?? own;
      const step = rowsFamily === undefined ? undefined : stack.bySlot[rowsFamily];
      if (stack.kind !== kind || step === undefined) return [];
      const switchItem = stack.switchItem;
      const label = `${stack.material.label}${switchItem !== undefined ? ` + ${switchItem.label}` : ''}`;
      const craft: CraftAnnotation =
        kind === 'dstone'
          ? { kind: 'dstone', material: stack.material.code, ...(switchItem !== undefined ? { switchItem: switchItem.code } : {}), uses: 1 }
          : { kind: 'meld', material: stack.material.code, uses: 1, ...(family === undefined ? {} : asField(family)) };
      const cap = step.capLines !== undefined ? [`cap ${step.capLines.join(', ')}`] : [];
      const id = `${stackingId(kind, stack.material.code, switchItem?.code)}${family === undefined ? '' : `:${family}`}`;
      return [option(id, label, [...step.lines, ...cap], craft, kindSearch(kind === 'dstone' ? 'D-stoning' : 'Gem melding', family))];
    });
  const forgingKinds = Object.keys(FORGING_KIND_LABELS) as ForgingKind[];
  // a jewel, or a ring or amulet (with the Jeweler perk): the 217 outcomes, one per item
  const sanctification =
    target.sanctification === undefined || has('sanctification')
      ? []
      : lookups.sanctificationList.map((outcome) =>
          option(
            `sanctification:${String(outcome.roll)}`,
            outcomeLabel(outcome),
            outcome.lines.slice(1),
            { kind: 'sanctification', roll: outcome.roll },
            'Sanctification'
          )
        );

  if (types.length > 0) {
    // a transformed glove / belt / boot: each kind once per type; the pools' and slots' order is the families' order
    const familyOfPool = (pool: AnointmentSlot) => types.find((family) => ANOINTMENT_GROUP_BY_FAMILY[family] === pool.group) ?? types[0];
    return [
      ...target.corruptionSlots.map((slot) => {
        const family = familyOfCorruptionSlot(slot);
        return {
          heading: `Corruption${isTransformFamily(family) ? asHeading(family) : ''}`,
          options: corruptionOptions(slot, `:${slot}`),
        };
      }),
      ...target.anointmentPools.map((pool) => ({
        heading: `Anointment${asHeading(familyOfPool(pool))}`,
        options: anointmentOptions(pool, `:${pool.slot}`),
      })),
      ...second,
      ...forgingKinds.flatMap((kind) =>
        types.map((family) => ({ heading: `${FORGING_KIND_LABELS[kind]}${asHeading(family)}`, options: forging(kind, family) }))
      ),
      // D-stoning: the same rows for the three types, so once (no `as`)
      { heading: 'D-stoning', options: stacking('dstone', undefined) },
      ...types.map((family) => ({ heading: `Gem melding${asHeading(family)}`, options: stacking('meld', family) })),
    ].filter((group) => group.options.length > 0);
  }

  const pools = target.anointmentPools;
  const pool = pools.length === 1 ? pools[0] : pools.find((entry) => entry.slot === chosenPool);
  const anointment =
    has('anointment') || runeword
      ? []
      : pool === undefined
        ? // Unknown base, several pools: the item type first
          pools.map((entry): CraftPickerOption => ({
            ...option(`anointment-pool:${entry.slot}`, entry.label, [`${String(outcomes(entry).length)} outcomes`], null, 'Anointment'),
            pool: entry.slot,
          }))
        : anointmentOptions(pool, '');
  return [
    { heading: 'Corruption', options: corruptionOptions(target.corruptionSlot, '') },
    { heading: pool === undefined ? 'Anointment: pick the item type' : `Anointment · ${pool.label}`, options: anointment },
    ...second,
    ...forgingKinds.map((kind) => ({ heading: FORGING_KIND_LABELS[kind], options: forging(kind, undefined) })),
    { heading: 'D-stoning', options: stacking('dstone', undefined) },
    { heading: 'Gem melding', options: stacking('meld', undefined) },
    { heading: 'Sanctification', options: sanctification },
  ].filter((group) => group.options.length > 0);
}

/** Whether any slot of a crafts map carries an annotation. */
export function hasCrafts(crafts: Partial<Record<string, readonly CraftAnnotation[]>> | undefined): boolean {
  return crafts !== undefined && Object.values(crafts).some((list) => list !== undefined && list.length > 0);
}
