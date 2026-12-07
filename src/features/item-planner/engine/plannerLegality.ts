/**
 * Which affixes a planned item may take, and what is wrong with a planned item as a whole. Vanilla rules (see
 * game-data/engine/affixEligibility.ts) plus the item's own picks: one affix per group, the quality's slot limits and
 * the extra-affix perk (Scribe's Blessing / Hidden Potential: one more affix that follows every other rule).
 */
import type { CraftAnnotation } from '@/features/builds/buildData';
import {
  anointmentFits,
  baseEnhancementTarget,
  baseMapleLeafStep,
  craftMadeAs,
  craftUnfitReasonAt,
  jewelEnhancementTarget,
  TRANSFORM_FAMILY_LABELS,
  type CraftLookups,
  type EnhancementTarget,
} from '@/features/builds/utils/crafts';
import type { SlotTypeInfo } from '@/features/builds/utils/slotFit';
import { affixFitReasons, affixLevel } from '@/features/game-data/engine/affixEligibility';
import type { Affix, BaseItem, ItemTypeInfo, TxtRuneword } from '@/features/game-data/engine/schema';
import { isQuiverBase, plannerSocketCap } from './plannerSockets';
import { isJewelBase, isJewelEntry, jewelBaseName, socketedFillers, socketJewelPrefix } from './plannerJewels';
import { CLASS_NAMES } from '@/features/skills/utils/skillRefs';
import type { PlannedAffix, PlannedItem, PlannedQuality } from '../model/plannedItem';
import { fitsItemTypes } from '@/features/game-data/engine/bestBase';
import { plural, rowJewels, rowRunes, runewordRollProblems, runewordState } from './plannerRuneword';
import { affixSignature, clampRoll, defaultRolls, modRange, resolvePlannedAffix } from './plannerStats';
import { affixBaseOf, plannedTargetOptions, transformProblem } from './plannerTransform';
import { outcomeDataProblems } from './plannerEnhancementStats';

export type AffixBlock =
  'type' | 'alvl-low' | 'alvl-high' | 'group' | 'not-rare' | 'class' | 'slots-full' | 'automod-pool' | 'runeword-sockets' | 'outdated';

export interface AffixStatus {
  affix: Affix;
  ok: boolean;
  reasons: AffixBlock[];
}

/** A picked affix: `affix` is null when the stored one no longer resolves (reason `outdated`). */
export interface PickedAffixStatus {
  /** Index in `item.affixes` */
  index: number;
  planned: PlannedAffix;
  affix: Affix | null;
  ok: boolean;
  reasons: AffixBlock[];
}

export interface AffixStatuses {
  alvl: number;
  /** Every plannable prefix of the data, in data order, with the reasons it cannot be ADDED (picked ones included) */
  prefixes: AffixStatus[];
  suffixes: AffixStatus[];
  automods: AffixStatus[];
  /** The item's own affixes in pick order, with the reasons each is not legal where it is */
  picked: PickedAffixStatus[];
}

export type ExtraAffixPerk = 'scribes-blessing' | 'hidden-potential';

/** Prefixes (and suffixes) per quality */
export const SLOT_LIMITS: Readonly<Record<PlannedQuality, number>> = { magic: 1, rare: 3 };

/** Most affixes (prefixes and suffixes together) on a rare jewel: the vanilla rule, matching every real rare jewel */
export const RARE_JEWEL_AFFIXES = 4;

/** The rare jewel rule in words (the crafter's line, the problems list): the planner's rule, not a verified game fact */
export const RARE_JEWEL_RULE = 'the planner allows a rare jewel at most 4 affixes: up to 3 prefixes and 3 suffixes';

/** How many prefixes and suffixes an item has room for, before the extra-affix perk */
export interface SlotLimits {
  /** Prefixes, and suffixes, each: 1 magic, 3 rare */
  readonly perKind: number;
  /** Prefixes and suffixes together: twice `perKind`, except 4 on a rare jewel */
  readonly total: number;
}

/**
 * The slot limits of the item's quality on its base: magic 1 + 1, rare 3 + 3; a rare jewel at most 4 affixes in total,
 * at most 3 prefixes and 3 suffixes (the vanilla rule; all 105 rare jewels of the fixture saves keep it).
 */
export function slotLimits(quality: PlannedQuality, base: Pick<BaseItem, 'ancestors'>): SlotLimits {
  const perKind = SLOT_LIMITS[quality];
  return { perKind, total: quality === 'rare' && isJewelBase(base) ? RARE_JEWEL_AFFIXES : 2 * perKind };
}

type Thresholds = [number, number];
type AffixKind = Affix['kind'];

/** What the planner reads of a types.json row: the socket thresholds and the quality flags */
export type PlannerType = Pick<ItemTypeInfo, 'code' | 'thresholds' | 'magic' | 'rare' | 'normal'>;

const DEFAULT_THRESHOLDS: Thresholds = [25, 40];

/** Socket thresholds of the base's own type ([25, 40] when the type is missing). */
export function baseThresholds(base: Pick<BaseItem, 'type'>, types: readonly Pick<ItemTypeInfo, 'code' | 'thresholds'>[]): Thresholds {
  return types.find((type) => type.code === base.type)?.thresholds ?? DEFAULT_THRESHOLDS;
}

/**
 * The qualities a base can have, from the itemtypes.txt flags of its own `type` row (the game reads the item's own
 * type; every planner base's `type2` row has the same flags in ESR 3.3.04): `Normal` = only ever normal quality
 * (throwing potions: neither magic nor rare), `Rare` = can be rare. `Magic` (always at least magic: rings, amulets)
 * does not limit the planner. A type missing from the data allows both.
 */
export function baseQualities(base: Pick<BaseItem, 'type'>, types: readonly PlannerType[]): PlannedQuality[] {
  const type = types.find((entry) => entry.code === base.type);
  if (type === undefined) return ['magic', 'rare'];
  if (type.normal) return [];
  return type.rare ? ['magic', 'rare'] : ['magic'];
}

/** The quality a new item on the base starts with: rare where the base can be rare, else magic. */
export function defaultQuality(base: Pick<BaseItem, 'type'>, types: readonly PlannerType[]): PlannedQuality {
  return baseQualities(base, types).includes('rare') ? 'rare' : 'magic';
}

/**
 * The two extra-affix perks (specializations.json; pinned by plannerLegality.perks.test.ts): the tree, the perk's stat
 * name and its title. Both read "Magic, rare and crafted … have a 25% chance to get an additional modifier"; the planner
 * offers the extra affix as a choice.
 */
export const EXTRA_AFFIX_PERKS: Readonly<Record<ExtraAffixPerk, { tree: string; treeName: string; statName: string; title: string }>> = {
  'scribes-blessing': { tree: 'blacksmith', treeName: 'Blacksmith', statName: 'blacksmithing_7', title: "Scribe's Blessing" },
  'hidden-potential': { tree: 'jeweler', treeName: 'Jeweler', statName: 'jeweler_7', title: 'Hidden Potential' },
};

/** Scribe's Blessing applies to weapons and armour (`weap` / `armo`), Hidden Potential to rings and amulets (not jewels). */
export function extraAffixPerk(base: Pick<BaseItem, 'ancestors'>): ExtraAffixPerk | null {
  if (base.ancestors.includes('weap') || base.ancestors.includes('armo')) return 'scribes-blessing';
  if (base.ancestors.includes('ring') || base.ancestors.includes('amul')) return 'hidden-potential';
  return null;
}

/** Weapons (quivers included), armour, rings and amulets, whatever their type's quality flags. */
function isGear(base: Pick<BaseItem, 'kind' | 'ancestors'>): boolean {
  return base.kind === 'weapon' || base.kind === 'armor' || base.ancestors.includes('ring') || base.ancestors.includes('amul');
}

/**
 * The bases the planner covers: gear (weapons with quivers, armour, rings, amulets) and jewels (`jew`, `mjw`:
 * plannerJewels.ts `isJewelBase`) that can be magic (leaves out the throwing potions, whose type is normal-only).
 */
export function isPlannerBase(base: Pick<BaseItem, 'kind' | 'ancestors' | 'type'>, types: readonly PlannerType[]): boolean {
  return (isGear(base) || isJewelBase(base)) && baseQualities(base, types).includes('magic');
}

/** Only weapons and armour get the Ethereal switch (`weap` / `armo` ancestors: not quivers, rings or amulets). */
export function canBeEthereal(base: Pick<BaseItem, 'ancestors'>): boolean {
  return base.ancestors.includes('weap') || base.ancestors.includes('armo');
}

/** An affix row a player can get: it can spawn and has text (leaves out placeholder rows such as s1466). */
export function isPlannableAffix(affix: Affix): boolean {
  return affix.freq > 0 && affix.text.length > 0;
}

/** A picked affix at its best rolls; `affixes`: the list it is from (its signature tells same-name siblings apart) */
export function toPlannedAffix(affix: Affix, affixes: readonly Affix[]): PlannedAffix {
  return { k: affix.kind, id: affix.id, name: affix.name, sig: affixSignature(affix, affixes), rolls: defaultRolls(affix) };
}

/** How many affixes go past the slot limits: past the per-kind limits, or past the total (a rare jewel), whichever is more. */
export function affixOverflow(prefixes: number, suffixes: number, limits: SlotLimits): number {
  const perKind = Math.max(0, prefixes - limits.perKind) + Math.max(0, suffixes - limits.perKind);
  return Math.max(perKind, prefixes + suffixes - limits.total);
}

/** 1 when the item uses the extra-affix perk and the perk applies to the base, else 0. */
export function allowedOverflow(item: Pick<PlannedItem, 'extra'>, base: Pick<BaseItem, 'ancestors'>): number {
  return item.extra === true && extraAffixPerk(base) !== null ? 1 : 0;
}

function kindCount(item: PlannedItem, kind: AffixKind): number {
  return item.affixes.filter((affix) => affix.k === kind).length;
}

/** Whether a prefix or suffix slot is free (counting the perk's extra affix). Automods replace each other: always true. */
export function hasFreeSlot(item: PlannedItem, base: Pick<BaseItem, 'ancestors'>, kind: AffixKind): boolean {
  if (kind === 'a') return true;
  const prefixes = kindCount(item, 'p') + (kind === 'p' ? 1 : 0);
  const suffixes = kindCount(item, 's') + (kind === 's' ? 1 : 0);
  return affixOverflow(prefixes, suffixes, slotLimits(item.q, base)) <= allowedOverflow(item, base);
}

/**
 * The socket count a Socketed affix (prop `sock`, Mechanic's / Jeweler's) gives the item, capped at the base's limit
 * at the item level; null when no resolved affix has one.
 */
export function affixSocketCount(item: PlannedItem, base: BaseItem, affixes: readonly Affix[], thresholds: Thresholds): number | null {
  let count: number | null = null;
  for (const planned of item.affixes) {
    const mods = resolvePlannedAffix(planned, affixes)?.mods ?? [];
    for (const [i, mod] of mods.entries()) {
      // `sock` is a fixed mod (no roll): clampRoll gives its value
      if (mod.prop === 'sock') count = Math.max(count ?? 0, clampRoll(mod, planned.rolls[i] ?? mod.max));
    }
  }
  return count === null ? null : Math.min(count, plannerSocketCap(base, item.ilvl, thresholds));
}

interface BaseContext {
  alvl: number;
  ancestors: ReadonlySet<string>;
  base: BaseItem;
  quality: PlannedQuality;
}

/** Reasons from the affix alone (type, affix level, class, rare flag, automod pool), before the item's other picks. */
function ownReasons(affix: Affix, ctx: BaseContext): AffixBlock[] {
  const reasons: AffixBlock[] = [];
  for (const reason of affixFitReasons(affix, ctx.alvl, ctx.ancestors, ctx.base.cls)) {
    if (reason !== 'freq') reasons.push(reason);
  }
  if (affix.kind === 'a') {
    if (ctx.base.autoGroup === null || affix.group !== ctx.base.autoGroup) reasons.push('automod-pool');
  } else if (ctx.quality === 'rare' && !affix.rare) {
    reasons.push('not-rare');
  }
  return reasons;
}

const ORDER: readonly AffixBlock[] = [
  'outdated',
  'type',
  'automod-pool',
  'class',
  'not-rare',
  'alvl-low',
  'alvl-high',
  'group',
  'slots-full',
  'runeword-sockets',
];
const sorted = (reasons: AffixBlock[]) => ORDER.filter((reason) => reasons.includes(reason));

/**
 * Whether a Socketed affix would set another socket count than the item's runeword has (a runeword fixes the count):
 * the affix's count, capped at the base's limit at the item level, differs from the item's. False without a runeword.
 */
function conflictsWithRuneword(affix: Affix, item: PlannedItem, cap: number): boolean {
  if (item.rw === undefined) return false;
  const sock = affix.mods.find((mod) => mod.prop === 'sock');
  return sock !== undefined && Math.min(clampRoll(sock, sock.max), cap) !== (item.sockets ?? 0);
}

/**
 * The candidate check of {@link affixStatuses} for one item: the item's affix level, its resolved picks and `candidate`.
 * `affixBase`: the base the affixes were rolled on (a transformed item's `rolledAs`, plannerTransform `affixBaseOf`):
 * its item types, level and automod pool decide; slots and sockets stay the item's own base's.
 */
function candidateContext(
  item: PlannedItem,
  base: BaseItem,
  affixes: readonly Affix[],
  types: readonly PlannerType[] = [],
  affixBase: BaseItem = base
) {
  const alvl = affixLevel(item.ilvl, affixBase.qlvl, affixBase.magicLvl);
  const ctx: BaseContext = { alvl, ancestors: new Set(affixBase.ancestors), base: affixBase, quality: item.q };
  const resolved = item.affixes.map((planned) => resolvePlannedAffix(planned, affixes) ?? null);

  // Groups of the picked prefixes and suffixes (automods have their own pool), by index
  const pickedGroups = resolved.map((affix) => (affix !== null && affix.kind !== 'a' ? affix.group : null));
  const isPicked = (affix: Affix) => resolved.some((picked) => picked?.kind === affix.kind && picked.id === affix.id);

  const candidate = (affix: Affix): AffixStatus => {
    const reasons = ownReasons(affix, ctx);
    if (affix.kind !== 'a') {
      const clash = resolved.some(
        (picked, i) => picked !== null && !(picked.kind === affix.kind && picked.id === affix.id) && pickedGroups[i] === affix.group
      );
      if (clash) reasons.push('group');
    }
    if (!isPicked(affix) && !hasFreeSlot(item, base, affix.kind)) reasons.push('slots-full');
    if (!isPicked(affix) && conflictsWithRuneword(affix, item, plannerSocketCap(base, item.ilvl, baseThresholds(base, types))))
      reasons.push('runeword-sockets');
    return { affix, ok: reasons.length === 0, reasons: sorted(reasons) };
  };
  return { alvl, ctx, resolved, pickedGroups, isPicked, candidate };
}

/**
 * Whether the picker would offer `affix` for the item: legal where it is (type, level, class, rare flag, automod pool,
 * group, free slot) and not already on the item. Used to keep the affixes that still fit when the base or the
 * rolled-as base changes. `affixBase`: as in affixStatuses.
 */
export function canAddAffix(
  item: PlannedItem,
  base: BaseItem,
  affixes: readonly Affix[],
  affix: Affix,
  types: readonly PlannerType[] = [],
  affixBase: BaseItem = base
): boolean {
  const { candidate, isPicked } = candidateContext(item, base, affixes, types, affixBase);
  return !isPicked(affix) && candidate(affix).ok;
}

/**
 * `types` (socket thresholds) only matter for an item with a runeword: a Socketed affix must keep its socket count.
 * `affixBase`: the base the affixes were rolled on (a transformed item: plannerTransform `affixBaseOf`; default `base`).
 */
export function affixStatuses(
  item: PlannedItem,
  base: BaseItem,
  affixes: readonly Affix[],
  types: readonly PlannerType[] = [],
  affixBase: BaseItem = base
): AffixStatuses {
  const { alvl, ctx, resolved, pickedGroups, candidate } = candidateContext(item, base, affixes, types, affixBase);

  const statusesOf = (kind: AffixKind) => affixes.filter((affix) => affix.kind === kind && isPlannableAffix(affix)).map(candidate);

  // Slot use in pick order: an affix fits while its kind and the total have room, then the perk's one extra affix,
  // then the rest overflow
  const limits = slotLimits(item.q, base);
  let extraLeft = allowedOverflow(item, base);
  const fitted = { p: 0, s: 0, a: 0 };
  const picked = item.affixes.map((planned, index): PickedAffixStatus => {
    const affix = resolved[index] ?? null;
    let overflows = false;
    if (planned.k !== 'a') {
      if (fitted[planned.k] < limits.perKind && fitted.p + fitted.s < limits.total) fitted[planned.k] += 1;
      else if (extraLeft > 0) extraLeft -= 1;
      else overflows = true;
    }
    const reasons: AffixBlock[] = affix === null ? ['outdated'] : ownReasons(affix, ctx);
    if (affix !== null && affix.kind !== 'a' && pickedGroups.some((group, i) => i !== index && group === affix.group))
      reasons.push('group');
    if (overflows) reasons.push('slots-full');
    return { index, planned, affix, ok: reasons.length === 0, reasons: sorted(reasons) };
  });

  return { alvl, prefixes: statusesOf('p'), suffixes: statusesOf('s'), automods: statusesOf('a'), picked };
}

const KIND_WORD: Readonly<Record<AffixKind, string>> = { p: 'Prefix', s: 'Suffix', a: 'Automatic affix' };

export interface AffixBlockTextContext {
  /** The affix's kind (for `slots-full`) */
  kind: AffixKind;
  /** The affix (for the levels and the class); absent for an outdated one */
  affix?: Pick<Affix, 'lvl' | 'maxLvl' | 'cls'> | null;
  /** The item's affix level */
  alvl: number;
}

/** Short plain text for one reason an affix cannot roll, as the UI shows it. */
export function affixBlockText(block: AffixBlock, ctx: AffixBlockTextContext): string {
  const { affix, alvl } = ctx;
  switch (block) {
    case 'type':
      return 'Cannot roll on this item type';
    case 'alvl-low':
      return affix ? `Item level too low (needs affix level ${String(affix.lvl)}, this item has ${String(alvl)})` : 'Item level too low';
    case 'alvl-high':
      return affix
        ? `Item level too high (affix level at most ${String(affix.maxLvl)}, this item has ${String(alvl)})`
        : 'Item level too high';
    case 'group':
      return 'An affix of the same group is already on the item';
    case 'not-rare':
      return 'Cannot roll on rare items';
    case 'class':
      return affix?.cls ? `${CLASS_NAMES[affix.cls]} items only` : "Another class's items only";
    case 'slots-full':
      return ctx.kind === 'p' ? 'No free prefix slot' : ctx.kind === 's' ? 'No free suffix slot' : 'Only one automatic affix';
    case 'automod-pool':
      return "Not in this base's automatic affix pool";
    case 'runeword-sockets':
      return "Sets another socket count than the runeword's";
    case 'outdated':
      return 'Outdated affix: no longer in the game data';
  }
}

/**
 * What is wrong with the item's runeword (a magic runeword, Power Overwhelming), in plain sentences: not in the game
 * data ("Outdated runeword: <name>"), no row of it fits the base or the item's sockets and runes (a rune or gem in a
 * jewel socket named as such), a roll out of range, a planned jewel of another kind than the recipe takes in its jewel
 * socket. The socket cap and a Socketed affix that sets another count are the socket checks' problems.
 */
export function runewordProblems(item: PlannedItem, base: BaseItem, runewords: readonly TxtRuneword[]): string[] {
  const state = runewordState(item, base, runewords);
  switch (state.status) {
    case 'none':
      return [];
    case 'outdated':
      return [`Outdated runeword: ${state.rw.name === '' ? '(unnamed)' : state.rw.name}`];
    case 'unfit': {
      const label = `Runeword "${state.rw.name}"`;
      const fitting = state.rows.filter((row) => fitsItemTypes(base, row));
      if (fitting.length === 0) return [`${label} cannot be made in ${base.name}`];
      // the runes are there, but a rune or gem fills a jewel socket of the recipe (a loaded item)
      const fillers = socketedFillers(item.socketed);
      const extra = fitting.find((row) => {
        const runes = rowRunes(row);
        return (
          row.sockets === (item.sockets ?? 0) &&
          fillers.length > runes.length &&
          fillers.length - runes.length <= rowJewels(row).length &&
          runes.every((code, i) => fillers[i] === code)
        );
      });
      if (extra !== undefined) {
        // the socket of the first filler past the recipe's runes, named among the jewel sockets (the sockets after the runes)
        const fillerSockets = (item.socketed ?? []).flatMap((entry, i) => (typeof entry === 'string' ? [i] : []));
        const runeCount = rowRunes(extra).length;
        const index = fillerSockets[runeCount] ?? runeCount;
        return [`${label}: jewel socket ${String(index - runeCount + 1)} holds a rune or gem (only a jewel goes there)`];
      }
      const recipes = [...new Set(fitting.map((row) => plural(row.sockets, 'socket')))].join(' or ');
      return [`${label}: the item's sockets and runes do not match its recipe (${recipes})`];
    }
    case 'ok': {
      const label = `Runeword "${state.rw.name}"`;
      const rolls = runewordRollProblems(state.rw, state.row.mods ?? []).map((text) => `${label}: ${text}`);
      // each planned jewel against the row's jewel code at its place (the row that applies takes them when any row does)
      const wanted = rowJewels(state.row);
      let position = 0;
      const jewels = (item.socketed ?? []).flatMap((entry) => {
        if (!isJewelEntry(entry)) return [];
        const code = wanted.at(position);
        position += 1;
        if (code === entry.base) return [];
        // named in the recipe's jewel order (socketPlace), as every list of a runeword's jewel sockets does
        return [
          code === undefined
            ? `${label}: jewel socket ${String(position)} is not in its recipe (it has ${plural(wanted.length, 'jewel socket')})`
            : `${label}: jewel socket ${String(position)} holds a ${jewelBaseName(entry.base)}, but its recipe takes a ${jewelBaseName(code)} there`,
        ];
      });
      return [...rolls, ...jewels];
    }
  }
}

/**
 * The data the enhancement, transform and socketed jewel checks need (a PlannerTextData has all of it once the
 * enhancement data is loaded)
 */
export interface EnhancementCheckData {
  readonly craftLookups?: CraftLookups;
  readonly typeByCode?: ReadonlyMap<string, SlotTypeInfo>;
  /**
   * bases.json `bases`: a transformed item's rolled-as base and the planned jewels' bases in the sockets; without it a
   * transformed item's affixes are judged on its own base, its `rolledAs` is not checked and neither are the jewels
   */
  readonly bases?: readonly BaseItem[];
}

/**
 * What the planner's enhancements on this base are chosen, summed and checked by (the Enhancements section, the numbers,
 * the problems): builds `baseEnhancementTarget`; undefined when the planner has none for the base: a base without a
 * gear slot. A jewel's target offers only Sanctification (builds `jewelEnhancementTarget`; the model's JEWEL_CRAFT_KINDS),
 * so the crafter shows the Enhancements section for a jewel with that one block.
 * The item's options (plannerTransform `plannedTargetOptions`) shape the target: a runeword (`rw`, a magic runeword:
 * builds' forgings cubemain marks `nru`, no corruption or anointment), a transformed item (`rolledAs`: the three
 * glove, belt and boot types), `mapled`. This is the planner's one call of `baseEnhancementTarget`.
 */
export function plannerEnhancementTarget(
  base: BaseItem,
  typeByCode: ReadonlyMap<string, SlotTypeInfo>,
  lookups: CraftLookups | undefined,
  item: Pick<PlannedItem, 'rw' | 'rolledAs' | 'mapled' | 'q'>
): EnhancementTarget | undefined {
  // a jewel takes only Sanctification (the model's JEWEL_CRAFT_KINDS)
  if (isJewelBase(base)) return jewelEnhancementTarget(base);
  return baseEnhancementTarget(base, typeByCode, lookups, plannedTargetOptions(item, base));
}

const ENHANCEMENT_KIND_LABELS = {
  corruption: 'Corruption',
  anointment: 'Anointment',
  forge: 'Forging',
  dstone: 'D-stoning',
  meld: 'Gem melding',
  sanctification: 'Sanctification',
};

/**
 * The item's enhancements that do not fit its base (builds `craftUnfitReasonAt`: a corruption for another kind of item, a
 * kind the item cannot take, a third anointment or a second one the item cannot have; an anointment of another pool),
 * one sentence each; they add nothing (a meld made before a transform is no problem: meldBeforeTransformHint). A
 * corruption, anointment or sanctification the current data no longer matches (plannerEnhancementStats
 * `outcomeDataProblems`). Empty without the
 * enhancement data or for a base without a gear slot (the item's notes say the enhancements are not included then).
 */
export function enhancementProblems(item: PlannedItem, base: BaseItem, data: EnhancementCheckData): string[] {
  const crafts = item.crafts ?? [];
  if (crafts.length === 0 || data.craftLookups === undefined || data.typeByCode === undefined) return [];
  const target = plannerEnhancementTarget(base, data.typeByCode, data.craftLookups, item);
  if (target === undefined) return [];
  return crafts.flatMap((craft, index) => {
    const reason =
      craftUnfitReasonAt(crafts, index, target, data.craftLookups) ??
      (craft.kind === 'anointment' && !anointmentFits(craft, target)
        ? 'Outdated for this item (pick it again), so nothing is added.'
        : undefined);
    if (reason !== undefined) return [`${ENHANCEMENT_KIND_LABELS[craft.kind]}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`];
    // an outcome the current data no longer has, a rolls list of another length, a roll out of range (an ESR update)
    const stale = data.craftLookups === undefined ? [] : outcomeDataProblems(craft, item.q, data.craftLookups);
    return stale.map((problem) => `${ENHANCEMENT_KIND_LABELS[craft.kind]}: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`);
  });
}

const MELD_HINT_START = 'A meld made as ';

/** Whether a preview note is the meldBeforeTransformHint (a build editor shows it in the Maple Leaves box only) */
export const isMeldBeforeTransformHint = (note: string) => note.startsWith(MELD_HINT_START);

/**
 * The hint for a transformed item with a gem meld made as another type while its added level requirement is not marked
 * as removed (`mapled`): the item was transformed after the meld, and the Ancient Scroll rows need `item_levelreq` = 0,
 * so the level requirement was removed before (certain); only the Required Level shown is too high. "A meld made as
 * Belt means …: tick Maple Leaves to leave it out of the Required Level." Undefined otherwise (the first such meld
 * names the type). Shown next to the Maple Leaves switch and as a preview note (a build editor's card leaves the note
 * out: isMeldBeforeTransformHint), never as a problem.
 */
export function meldBeforeTransformHint(
  crafts: readonly CraftAnnotation[],
  target: EnhancementTarget,
  mapled: boolean
): string | undefined {
  if (mapled) return undefined;
  const madeAs = crafts.map((craft) => (craft.kind === 'meld' ? craftMadeAs(craft, target) : undefined)).find((type) => type !== undefined);
  return madeAs === undefined
    ? undefined
    : `${MELD_HINT_START}${TRANSFORM_FAMILY_LABELS[madeAs]} means the item was transformed after it, which needs its added level requirement removed first: tick Maple Leaves to leave it out of the Required Level.`;
}

/** "Maple Leaves cannot be used on a quiver.": a stored `mapled` on a base no Maple Leaf recipe takes */
export const mapleLeavesCannot = (base: BaseItem) => `Maple Leaves cannot be used on ${isQuiverBase(base) ? 'a quiver' : base.name}.`;

/**
 * What is wrong with the item as a whole, in plain sentences; empty when the item is legal. `base` is undefined when
 * the item's base code is not in the data. Without `runewords` (not loaded) a runeword is not checked; without the
 * enhancement data (`enhancements`, a PlannerTextData) the enhancements are not, and without its `bases` a transformed
 * item (`rolledAs`) is judged on its own base and the planned jewels in the sockets are not checked (each jewel's
 * problems start with its socket: "Socket 2, jewel: …", in a runeword's jewel sockets "Jewel socket 1: …",
 * socketJewelPrefix). Slot limits read the item's own base (the rare jewel rule), the affix rules the affix base.
 */
export function itemProblems(
  item: PlannedItem,
  base: BaseItem | undefined,
  affixes: readonly Affix[],
  types: readonly PlannerType[],
  runewords?: readonly TxtRuneword[],
  enhancements?: EnhancementCheckData
): string[] {
  if (base === undefined) return [`Unknown base item "${item.base}"`];
  const problems: string[] = [];
  const thresholds = baseThresholds(base, types);
  const qualities = baseQualities(base, types);

  if (!isGear(base) && !isJewelBase(base))
    problems.push(`${base.name} cannot be planned: only weapons, armour, rings, amulets, quivers and jewels`);
  else if (!qualities.includes('magic')) problems.push(`${base.name} cannot be magic or rare`);
  else if (item.q === 'rare' && !qualities.includes('rare')) problems.push(`${base.name} cannot be rare`);
  if (item.eth === true && !canBeEthereal(base))
    problems.push('Only weapons and armour can be ethereal (not quivers, rings, amulets or jewels)');

  if (item.def !== undefined) {
    if (base.def === null) problems.push(`${base.name} has no defence`);
    else if (item.def < base.def[0] || item.def > base.def[1])
      problems.push(`Base defence ${String(item.def)} is outside the base's range (${String(base.def[0])}-${String(base.def[1])})`);
  }

  const perk = extraAffixPerk(base);
  if (item.extra === true && perk === null) problems.push(`The extra-affix perk does not apply to ${base.name}`);
  if (item.mapled === true && baseMapleLeafStep(base) === undefined) problems.push(mapleLeavesCannot(base));

  // Slot limits
  const limits = slotLimits(item.q, base);
  const allowed = allowedOverflow(item, base);
  const prefixes = kindCount(item, 'p');
  const suffixes = kindCount(item, 's');
  if (affixOverflow(prefixes, suffixes, limits) > allowed) {
    const quality = item.q === 'magic' ? 'a magic item has 1' : 'a rare item has 3';
    const plus = allowed > 0 ? ', plus one extra affix from the perk' : '';
    if (prefixes > limits.perKind) problems.push(`Too many prefixes: ${String(prefixes)} (${quality}${plus})`);
    if (suffixes > limits.perKind) problems.push(`Too many suffixes: ${String(suffixes)} (${quality}${plus})`);
    if (prefixes + suffixes > limits.total && prefixes <= limits.perKind && suffixes <= limits.perKind)
      problems.push(`Too many affixes: ${String(prefixes + suffixes)} (${RARE_JEWEL_RULE})`);
  }

  // a transformed item: the affixes are judged on the base they were rolled on (an invalid `rolledAs`: its one problem
  // here, and the affixes on the item's own base)
  const bases = enhancements?.bases;
  if (bases !== undefined) {
    const problem = transformProblem(item, base, bases);
    if (problem !== undefined) problems.push(problem);
  }
  const statuses = affixStatuses(item, base, affixes, [], affixBaseOf(item, base, bases ?? []));
  const label = (status: PickedAffixStatus) => `${KIND_WORD[status.planned.k]} "${status.planned.name}"`;

  // One problem per pair of affixes of the same group
  for (const status of statuses.picked) {
    const affix = status.affix;
    if (affix === null || affix.kind === 'a') continue;
    for (const other of statuses.picked.slice(status.index + 1)) {
      if (other.affix !== null && other.affix.kind !== 'a' && other.affix.group === affix.group)
        problems.push(`${label(status)} and ${label(other)} are of the same group: only one can be on an item`);
    }
  }

  for (const status of statuses.picked) {
    const blocks = status.reasons.filter((reason) => reason !== 'group' && reason !== 'slots-full');
    for (const block of blocks) {
      problems.push(`${label(status)}: ${affixBlockText(block, { kind: status.planned.k, affix: status.affix, alvl: statuses.alvl })}`);
    }
    const affix = status.affix;
    if (affix === null) continue;
    if (status.planned.rolls.length !== affix.mods.length) {
      problems.push(`${label(status)}: ${String(status.planned.rolls.length)} rolls stored, the affix has ${String(affix.mods.length)}`);
      continue;
    }
    affix.mods.forEach((mod, i) => {
      // only a rollable mod has a range; other mods' rolls are ignored by the numbers
      const range = modRange(mod);
      if (range === null) return;
      const roll = status.planned.rolls[i] ?? mod.max;
      const [low, high] = range;
      if (roll < low || roll > high)
        problems.push(`${label(status)}: roll ${String(roll)} is outside its range (${String(low)} to ${String(high)})`);
    });
  }

  // Sockets
  const cap = plannerSocketCap(base, item.ilvl, thresholds);
  const sockets = item.sockets ?? 0;
  if (sockets > cap)
    problems.push(`${String(sockets)} sockets: ${base.name} allows up to ${String(cap)} at item level ${String(item.ilvl)}`);
  const fromAffix = affixSocketCount(item, base, affixes, thresholds);
  if (fromAffix !== null && fromAffix !== sockets)
    problems.push(`The socket count (${String(sockets)}) does not match the Socketed affix (${String(fromAffix)})`);
  const fillers = item.socketed?.length ?? 0;
  if (fillers > sockets) problems.push(`${String(fillers)} socket fillers in ${String(sockets)} sockets`);

  if (runewords !== undefined) problems.push(...runewordProblems(item, base, runewords));
  if (enhancements !== undefined) problems.push(...enhancementProblems(item, base, enhancements));

  // The planned jewels in the sockets: each one's own problems (outdated affixes included), the socket named
  // ("Socket 2, jewel: Outdated affix …"), each judged on its own jewel base (never the host's rolled-as base); a jewel
  // has no sockets, so this goes one level deep
  if (bases !== undefined) {
    (item.socketed ?? []).forEach((entry, socket) => {
      if (!isJewelEntry(entry)) return;
      const jewelBase = bases.find((candidate) => candidate.code === entry.base);
      for (const problem of itemProblems(entry, jewelBase, affixes, types, runewords, enhancements))
        problems.push(`${socketJewelPrefix(item, socket)}: ${problem}`);
    });
  }
  return problems;
}
