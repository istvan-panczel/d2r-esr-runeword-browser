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
  SavedStatRangeTuple,
  SkillHint,
  StackingCraftOption,
  StackingCraftRow,
} from '@/features/game-data/engine/schema';
import { stackingCraftStats, type StackingCaps } from '@/features/game-data/engine/stackingCraft';
import { enhanceSkillHints } from '@/features/game-data/utils/skillHints';
import { parseSearchTerms } from '@/core/utils/searchTerms';
import { CRAFT_USES_MAX, CRAFTS_MAX_PER_SLOT, type CraftAnnotation, type ItemRef } from '../buildData';
import { baseSlot, slotGroup, type PickerSlot, type SlotTypeInfo } from './slotFit';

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
  bases: readonly BaseItem[] = []
): CraftLookups {
  const forgingList = crafting?.forgings ?? [];
  const stackingList = crafting?.stacking ?? [];
  const corruptionOutcomes = enhance?.corruptionOutcomes ?? [];
  const anointmentOutcomes = enhance?.anointmentOutcomes ?? [];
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
   * The crafting families (crafting.json `bySlot` keys) whose forging, D-stoning and gem meld rows apply: the item's
   * one family, or none (a quiver: no such recipe takes it). A list, so an item that is several kinds at once can name
   * them all.
   */
  readonly families: readonly CraftingSlot[];
  /**
   * The anointment pools the item may roll: a known base's (the first its type is, none when no pool takes it); for an
   * unknown base every pool of the slot family's equipment group, for the player to choose.
   */
  readonly anointmentPools: readonly AnointmentSlot[];
  /**
   * The item is a runeword: `normal` (normal, superior or low quality), `magic` (a magic runeword, the Archaeologist perk
   * Power Overwhelming); undefined when it is not one. The forgings cubemain marks `nru` (not a runeword) cannot be applied
   * (craftUnfitReason).
   */
  readonly runeword?: 'normal' | 'magic';
}

/**
 * The corruption slot of a base: the one whose item type is the base's most specific type (first in its ancestors,
 * the type itself first) among the slots; undefined when none is (or without the enhance data).
 */
function corruptionSlotOf(base: BaseItem, lookups: CraftLookups | undefined): CorruptionSlot | undefined {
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
export function enhancementTarget(base: BaseItem | undefined, family: CraftingSlot, lookups: CraftLookups | undefined): EnhancementTarget {
  const anointmentSlots = lookups?.anointmentSlots ?? [];
  if (base === undefined) {
    return {
      base,
      corruptionSlot: ENHANCE_SLOT_BY_FAMILY[family],
      families: [family],
      anointmentPools: anointmentSlots.filter((slot) => slot.group === ANOINTMENT_GROUP_BY_FAMILY[family]),
    };
  }
  const corruptionSlot = corruptionSlotOf(base, lookups)?.slot ?? ENHANCE_SLOT_BY_FAMILY[family];
  const ownFamily = familyOfCorruptionSlot(corruptionSlot);
  const pool = anointmentSlots.find((slot) => base.ancestors.includes(slot.typeCode));
  return {
    base,
    corruptionSlot,
    families: ownFamily === undefined ? [] : [ownFamily],
    anointmentPools: pool === undefined ? [] : [pool],
  };
}

/** The enhancement target of an item with this base (undefined when unknown) in a build slot */
export function slotEnhancementTarget(slot: PickerSlot, base: BaseItem | undefined, lookups: CraftLookups | undefined): EnhancementTarget {
  return enhancementTarget(base, slotGroup(slot), lookups);
}

/**
 * The enhancement target of a build slot's item (its base by itemBase; the slot family when that is unknown); a runeword
 * ref is `runeword` (`magic` with a magicBase), a planned item with `rw` a magic one
 */
export function itemEnhancementTarget(
  slot: PickerSlot,
  item: ItemRef | null | undefined,
  lookups: CraftLookups | undefined
): EnhancementTarget {
  const target = slotEnhancementTarget(slot, itemBase(item, lookups), lookups);
  if (item?.type === 'runeword') return { ...target, runeword: item.magicBase === undefined ? 'normal' : 'magic' };
  // a planned item with its own runeword (`rw`) is a magic one
  if (item?.type === 'planned' && item.item.rw !== undefined) return { ...target, runeword: 'magic' };
  return target;
}

/**
 * The enhancement target of a planner base (a known base: the slot family is only the fallback); undefined for a base
 * no gear slot takes (baseSlot). `runeword`: the planned item holds a runeword (`rw`, always a magic one).
 */
export function baseEnhancementTarget(
  base: BaseItem,
  typeByCode: ReadonlyMap<string, SlotTypeInfo>,
  lookups: CraftLookups | undefined,
  runeword?: 'magic'
): EnhancementTarget | undefined {
  const slot = baseSlot(base, typeByCode);
  if (slot === undefined) return undefined;
  const target = slotEnhancementTarget(slot, base, lookups);
  return runeword === undefined ? target : { ...target, runeword };
}

/** The family whose rows a forging, D-stoning or meld uses on the target: its only family; undefined when it has none */
function craftFamily(target: EnhancementTarget): CraftingSlot | undefined {
  return target.families.at(0);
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
 * (`bySlot`); undefined when the forging cannot go on the item. The cube uses the first row that matches the item, so
 * the subtype rows (before the `weap` rows in cubemain) decide for those bases.
 */
export function forgingBonus(option: ForgingOption, target: EnhancementTarget): ForgingBonus | undefined {
  const family = craftFamily(target);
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
function forgingSubtypeNote(option: ForgingOption, target: EnhancementTarget, lookups: CraftLookups | undefined): string | undefined {
  const family = craftFamily(target);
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

/** Said of a forging cubemain does not apply to a runeword (`nru`) */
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
 * another table (OTHER_KIND_CORRUPTION); a kind the item cannot take: an anointment on a known base no pool takes, a
 * forging, D-stoning or meld on an item without a crafting family ("Cannot be applied to a quiver."). With `lookups`
 * also a known forging, D-stoning or meld option that has no row for the item's family (Holy Symbol + Stamina Potion
 * on a weapon: "Cannot be applied to a weapon."). A forging a runeword cannot take (forgingBlocksRuneword):
 * RUNEWORD_FORGING.
 */
export function craftUnfitReason(craft: CraftAnnotation, target: EnhancementTarget, lookups?: CraftLookups): string | undefined {
  const cannot = `Cannot be applied to ${OWN_KIND_NAMES[target.corruptionSlot]?.one ?? 'this item'}.`;
  const family = craftFamily(target);
  switch (craft.kind) {
    case 'corruption':
      return craft.slot === target.corruptionSlot ? undefined : OTHER_KIND_CORRUPTION;
    case 'anointment':
      return target.base !== undefined && target.anointmentPools.length === 0 ? cannot : undefined;
    case 'forge': {
      if (family === undefined) return cannot;
      if (target.runeword !== undefined && forgingBlocksRuneword(craft.forge, target.runeword)) return RUNEWORD_FORGING;
      const option = lookups === undefined ? undefined : forgingOf(craft, lookups);
      return option !== undefined && forgingBonus(option, target) === undefined
        ? `Cannot be applied to ${FAMILY_NAMES[family]}.`
        : undefined;
    }
    case 'dstone':
    case 'meld': {
      if (family === undefined) return cannot;
      const option = lookups === undefined ? undefined : stackingOf(craft, lookups);
      return option !== undefined && option.bySlot[family] === undefined ? `Cannot be applied to ${FAMILY_NAMES[family]}.` : undefined;
    }
  }
}

/**
 * Whether an anointment fits the target: an ESR 3.3 one whose pool is among the target's. Not an ESR 3.2 one (per-slot
 * pool), nor one left from another item (an axe anointment on a sword).
 */
export function anointmentFits(craft: Extract<CraftAnnotation, { kind: 'anointment' }>, target: EnhancementTarget): boolean {
  return 'itemType' in craft && target.anointmentPools.some((pool) => pool.slot === craft.itemType);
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
}

const stale = (title: string): RenderedCraft => ({ title, lines: [], stale: true });

/** An outcome's exact skills (`hints`), left out when its lines name none */
function hintsOf(outcome: Pick<CorruptionOutcome, 'mods'>, lookups: CraftLookups | undefined): Pick<RenderedCraft, 'hints'> {
  const hints = enhanceSkillHints(outcome.mods, lookups?.enhanceSkills);
  return hints.length === 0 ? {} : { hints };
}
const levelLine = (levelReq: number) => `+${String(levelReq)} Level Required`;

/** itemstatcost `item_levelreq`: the level requirement a stacking craft's rows add */
const LEVEL_REQ_STAT = 92;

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
 * meld counter: 20 melds on a weapon, 10 elsewhere, all gems together).
 */
export function renderCrafts(
  crafts: readonly CraftAnnotation[],
  target: EnhancementTarget,
  lookups: CraftLookups | undefined
): RenderedCraft[] {
  let caps: StackingCaps = {};
  return crafts.map((craft) => {
    const next = renderWithCaps(craft, target, lookups, caps);
    caps = next.caps;
    return next.rendered;
  });
}

function renderWithCaps(
  craft: CraftAnnotation,
  target: EnhancementTarget,
  lookups: CraftLookups | undefined,
  caps: StackingCaps
): RenderedWithCaps {
  // without the bundles every annotation is stale (no target data to judge the fit by)
  const unfit = lookups === undefined ? undefined : craftUnfitReason(craft, target, lookups);
  if (unfit !== undefined) return { rendered: { title: unfitTitle(craft, lookups), lines: [], stale: false, unfit }, caps };
  if (craft.kind === 'dstone' || craft.kind === 'meld') return renderStacking(craft, target, lookups, caps);
  return { rendered: renderOther(craft, target, lookups), caps };
}

/** The title of an annotation that does not fit the item: its kind and, where the bundles know it, its choice */
function unfitTitle(craft: CraftAnnotation, lookups: CraftLookups | undefined): string {
  switch (craft.kind) {
    case 'corruption':
      return 'Corruption';
    case 'anointment': {
      const label = lookups === undefined ? undefined : anointmentOutcomeOf(craft, lookups)?.label;
      return label === undefined ? 'Anointment' : `Anointment · ${label}`;
    }
    case 'forge': {
      const option = lookups?.forgings.get(forgeId(craft.forge, craft.key));
      return option === undefined ? 'Forging' : `${FORGING_KIND_LABELS[option.kind]} · ${option.label}`;
    }
    case 'dstone':
    case 'meld': {
      const option = lookups?.stacking.get(stackingId(craft.kind, craft.material, craft.kind === 'dstone' ? craft.switchItem : undefined));
      const kindLabel = craft.kind === 'dstone' ? 'D-stoning' : 'Gem melding';
      const switchLabel = option?.switchItem !== undefined ? ` + ${option.switchItem.label}` : '';
      return `${kindLabel} · ${option?.material.label ?? craft.material}${switchLabel} ×${String(craft.uses)}`;
    }
  }
}

/**
 * A D-stoning or gem meld: the first step's per-use bonus lines, the added level requirement, the per-use steps and the
 * cap. With the cube rows in the bundle (crafting.json `stackingRows`) the level requirement is what `stackingCraftStats`
 * adds for these uses from `caps` (the item's type and tier when its base is known, else the untiered rows), the uses
 * that add nothing are said (`unused`), a craft that adds nothing at all has no bonus lines, and the note says when
 * later uses add another bonus than the first use's lines; without the rows, the per-use level requirement times the
 * uses.
 */
function renderStacking(
  craft: Extract<CraftAnnotation, { kind: 'dstone' | 'meld' }>,
  target: EnhancementTarget,
  lookups: CraftLookups | undefined,
  caps: StackingCaps
): RenderedWithCaps {
  const switchItem = craft.kind === 'dstone' ? craft.switchItem : undefined;
  const option = lookups?.stacking.get(stackingId(craft.kind, craft.material, switchItem));
  const family = craftFamily(target);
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
  const title = `${kindLabel} · ${option.material.label}${switchLabel}${uses}`;
  const base = target.base;
  const rows = step.rows === undefined || lookups.stackingRows.length === 0 ? null : lookups.stackingRows;
  const options = { ...(base === undefined ? {} : { item: { ancestors: base.ancestors, tier: base.tier } }), caps };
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
  const rendered: RenderedCraft = {
    title,
    lines: total?.applied === 0 ? [] : [...step.lines, levelLine(levelReq)],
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
        title: 'Corruption',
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
        title: outcome.label !== undefined ? `Anointment · ${outcome.label}` : 'Anointment',
        lines: outcome.lines,
        ...hintsOf(outcome, lookups),
        stale: false,
      };
    }
    case 'forge': {
      const option = lookups?.forgings.get(forgeId(craft.forge, craft.key));
      const bonus = option === undefined ? undefined : forgingBonus(option, target);
      if (option === undefined || bonus === undefined) return stale(`Forging (${craft.forge} ${craft.key})`);
      const note = forgingSubtypeNote(option, target, lookups);
      return {
        title: `${FORGING_KIND_LABELS[option.kind]} · ${option.label}`,
        lines: bonus.lines,
        ...(note !== undefined ? { note } : {}),
        stale: false,
      };
    }
  }
}

// --- Editing ------------------------------------------------------------------------------------------------------

/**
 * One annotation per identity in a slot: a single corruption, anointment and forging, and one
 * D-stoning / meld entry per (material, switch item) whose `uses` grows instead.
 */
export function craftIdentity(craft: CraftAnnotation): string {
  switch (craft.kind) {
    case 'corruption':
    case 'anointment':
    case 'forge':
      return craft.kind;
    case 'dstone':
      return stackingId('dstone', craft.material, craft.switchItem);
    case 'meld':
      return stackingId('meld', craft.material, undefined);
  }
}

const clampUses = (uses: number) => Math.min(CRAFT_USES_MAX, Math.max(1, Math.round(uses)));

function withUses(craft: CraftAnnotation, uses: number): CraftAnnotation {
  return craft.kind === 'dstone' || craft.kind === 'meld' ? { ...craft, uses: clampUses(uses) } : craft;
}

/**
 * Adds an annotation: a D-stoning / meld already in the list gets its uses incremented, another
 * corruption / anointment / forging replaces the existing one; a new entry past the cap is ignored.
 */
export function addCraft(list: readonly CraftAnnotation[], craft: CraftAnnotation): readonly CraftAnnotation[] {
  const identity = craftIdentity(craft);
  const index = list.findIndex((entry) => craftIdentity(entry) === identity);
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

/**
 * The picker groups for an item (its enhancement target): Corruption (the target's corruption outcomes), Anointment
 * (the pool of the item's base type, headed with its name; with an unknown base and several pools first a choice of the
 * item type, then `chosenPool`'s outcomes), one group per forging kind (Skill Forging, All Skills Forging, Stat
 * Forging, Rune Forging, Aura Forging: the option's label is the class / gem / rune / stone, its detail the bonus on
 * this item, forgingBonus), D-stoning and Gem melding (options with a row for the target's family; none for a target
 * without one, a quiver). Corruption, Anointment and the forging groups are left out once the item has
 * one that fits (an anointment the item cannot roll or a corruption for another kind of item does not count: a new pick
 * replaces it); empty groups are dropped.
 */
export function craftPickerGroups(
  target: EnhancementTarget,
  lookups: CraftLookups,
  existing: readonly CraftAnnotation[],
  chosenPool?: string
): readonly CraftPickerGroup[] {
  const family = craftFamily(target);
  const enhanceSlot = target.corruptionSlot;
  const fits = (craft: CraftAnnotation) =>
    craftUnfitReason(craft, target, lookups) === undefined && (craft.kind !== 'anointment' || anointmentFits(craft, target));
  const has = (kind: CraftAnnotation['kind']) => existing.some((craft) => craft.kind === kind && fits(craft));
  const pools = target.anointmentPools;
  const pool = pools.length === 1 ? pools[0] : pools.find((entry) => entry.slot === chosenPool);

  const corruption = has('corruption')
    ? []
    : (lookups.corruptionBySlot.get(enhanceSlot) ?? []).map((outcome) =>
        option(
          `corruption:${String(outcome.roll)}`,
          outcomeLabel(outcome),
          outcome.lines.slice(1),
          { kind: 'corruption', slot: enhanceSlot, roll: outcome.roll },
          'Corruption'
        )
      );
  const outcomes = (entry: AnointmentSlot) => lookups.anointmentByPool.get(entry.slot) ?? [];
  const anointment = has('anointment')
    ? []
    : pool === undefined
      ? // Unknown base, several pools: the item type first
        pools.map((entry): CraftPickerOption => ({
          ...option(`anointment-pool:${entry.slot}`, entry.label, [`${String(outcomes(entry).length)} outcomes`], null, 'Anointment'),
          pool: entry.slot,
        }))
      : outcomes(pool).map((outcome) =>
          option(
            `anointment:${String(outcome.roll)}`,
            outcomeLabel(outcome),
            [...(outcome.label !== undefined ? [outcome.label] : []), ...outcome.lines.slice(1)],
            { kind: 'anointment', itemType: pool.slot, roll: outcome.roll },
            'Anointment'
          )
        );
  // One group per forging kind, in FORGING_KIND_LABELS order; the option's lines are the bonus on this item
  const forging = (kind: ForgingKind) =>
    has('forge') || family === undefined || (target.runeword !== undefined && forgingBlocksRuneword(kind, target.runeword))
      ? []
      : lookups.forgingList.flatMap((forge) => {
          const bonus = forge.kind === kind ? forgingBonus(forge, target) : undefined;
          return bonus === undefined
            ? []
            : [
                option(
                  `forge:${forge.kind}:${forge.key}`,
                  forge.label,
                  bonus.lines,
                  { kind: 'forge', forge: forge.kind, key: forge.key },
                  FORGING_KIND_LABELS[forge.kind]
                ),
              ];
        });
  const stacking = (kind: 'dstone' | 'meld') =>
    lookups.stackingList.flatMap((stack) => {
      const step = family === undefined ? undefined : stack.bySlot[family];
      if (stack.kind !== kind || step === undefined) return [];
      const switchItem = stack.switchItem;
      const label = `${stack.material.label}${switchItem !== undefined ? ` + ${switchItem.label}` : ''}`;
      const craft: CraftAnnotation =
        kind === 'dstone'
          ? { kind: 'dstone', material: stack.material.code, ...(switchItem !== undefined ? { switchItem: switchItem.code } : {}), uses: 1 }
          : { kind: 'meld', material: stack.material.code, uses: 1 };
      const cap = step.capLines !== undefined ? [`cap ${step.capLines.join(', ')}`] : [];
      const kindLabel = kind === 'dstone' ? 'D-stoning' : 'Gem melding';
      return [option(stackingId(kind, stack.material.code, switchItem?.code), label, [...step.lines, ...cap], craft, kindLabel)];
    });

  return [
    { heading: 'Corruption', options: corruption },
    { heading: pool === undefined ? 'Anointment: pick the item type' : `Anointment · ${pool.label}`, options: anointment },
    ...(Object.keys(FORGING_KIND_LABELS) as ForgingKind[]).map((kind) => ({ heading: FORGING_KIND_LABELS[kind], options: forging(kind) })),
    { heading: 'D-stoning', options: stacking('dstone') },
    { heading: 'Gem melding', options: stacking('meld') },
  ].filter((group) => group.options.length > 0);
}

/** Whether any slot of a crafts map carries an annotation. */
export function hasCrafts(crafts: Partial<Record<string, readonly CraftAnnotation[]>> | undefined): boolean {
  return crafts !== undefined && Object.values(crafts).some((list) => list !== undefined && list.length > 0);
}
