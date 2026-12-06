/**
 * Which affixes a planned item may take, and what is wrong with a planned item as a whole. Vanilla rules (see
 * game-data/engine/affixEligibility.ts) plus the item's own picks: one affix per group, the quality's slot limits and
 * the extra-affix perk (Scribe's Blessing / Hidden Potential: one more affix that follows every other rule).
 */
import {
  anointmentFits,
  baseEnhancementTarget,
  craftMadeAs,
  craftUnfitReasonAt,
  TRANSFORM_FAMILY_LABELS,
  type CraftLookups,
} from '@/features/builds/utils/crafts';
import type { SlotTypeInfo } from '@/features/builds/utils/slotFit';
import { affixFitReasons, affixLevel } from '@/features/game-data/engine/affixEligibility';
import type { Affix, BaseItem, ItemTypeInfo, TxtRuneword } from '@/features/game-data/engine/schema';
import { plannerSocketCap } from './plannerSockets';
import { CLASS_NAMES } from '@/features/skills/utils/skillRefs';
import type { PlannedAffix, PlannedItem, PlannedQuality } from '../model/plannedItem';
import { fitsItemTypes } from '@/features/game-data/engine/bestBase';
import { plural, runewordRollProblems, runewordState } from './plannerRuneword';
import { affixSignature, clampRoll, defaultRolls, modRange, resolvePlannedAffix } from './plannerStats';
import { affixBaseOf, plannedTargetOptions, transformProblem } from './plannerTransform';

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

/** Scribe's Blessing applies to weapons and armour (`weap` / `armo`), Hidden Potential to rings and amulets. */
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
 * Gear the planner covers: weapons (quivers included), armour, rings and amulets that can be magic (leaves out the
 * throwing potions, whose type is normal-only).
 */
export function isPlannerBase(base: Pick<BaseItem, 'kind' | 'ancestors' | 'type'>, types: readonly PlannerType[]): boolean {
  return isGear(base) && baseQualities(base, types).includes('magic');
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

/** How many affixes go past the quality's prefix and suffix limits. */
export function affixOverflow(prefixes: number, suffixes: number, quality: PlannedQuality): number {
  const limit = SLOT_LIMITS[quality];
  return Math.max(0, prefixes - limit) + Math.max(0, suffixes - limit);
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
  return affixOverflow(prefixes, suffixes, item.q) <= allowedOverflow(item, base);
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

  // Slot use in pick order: the first `limit` of each kind fit, then the perk's one extra affix, then the rest overflow
  const limit = SLOT_LIMITS[item.q];
  let extraLeft = allowedOverflow(item, base);
  const seen = { p: 0, s: 0, a: 0 };
  const picked = item.affixes.map((planned, index): PickedAffixStatus => {
    const affix = resolved[index] ?? null;
    seen[planned.k] += 1;
    let overflows = false;
    if (planned.k !== 'a' && seen[planned.k] > limit) {
      if (extraLeft > 0) extraLeft -= 1;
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
 * data ("Outdated runeword: <name>"), no row of it fits the base or the item's sockets and runes, a roll out of range.
 * The socket cap and a Socketed affix that sets another count are the socket checks' problems.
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
      const recipes = [...new Set(fitting.map((row) => plural(row.sockets, 'socket')))].join(' or ');
      return [`${label}: the item's sockets and runes do not match its recipe (${recipes})`];
    }
    case 'ok':
      return runewordRollProblems(state.rw, state.row.mods ?? []).map((text) => `Runeword "${state.rw.name}": ${text}`);
  }
}

/**
 * The data the enhancement and transform checks need (a PlannerTextData has them all once the enhancement data is
 * loaded). `bases`: a transformed item's rolled-as base (without it a transformed item's affixes are judged on its own
 * base and its `rolledAs` is not checked).
 */
export interface EnhancementCheckData {
  readonly craftLookups?: CraftLookups;
  readonly typeByCode?: ReadonlyMap<string, SlotTypeInfo>;
  readonly bases?: readonly BaseItem[];
}

const ENHANCEMENT_KIND_LABELS = {
  corruption: 'Corruption',
  anointment: 'Anointment',
  forge: 'Forging',
  dstone: 'D-stoning',
  meld: 'Gem melding',
};

/**
 * The item's enhancements that do not fit its base (builds `craftUnfitReasonAt`: a corruption for another kind of item, a
 * kind the item cannot take, a third anointment or a second one the item cannot have; an anointment of another pool),
 * one sentence each; they add nothing. On a transformed item whose added level requirement is not marked as removed
 * (`mapled`), a gem meld made as another type than the item's own (MELD_BEFORE_TRANSFORM). Empty without the
 * enhancement data or for a base without a gear slot (the item's notes say the enhancements are not included then).
 */
export function enhancementProblems(item: PlannedItem, base: BaseItem, data: EnhancementCheckData): string[] {
  const crafts = item.crafts ?? [];
  if (crafts.length === 0 || data.craftLookups === undefined || data.typeByCode === undefined) return [];
  const target = baseEnhancementTarget(base, data.typeByCode, data.craftLookups, plannedTargetOptions(item));
  if (target === undefined) return [];
  return crafts.flatMap((craft, index) => {
    const reason =
      craftUnfitReasonAt(crafts, index, target, data.craftLookups) ??
      (craft.kind === 'anointment' && !anointmentFits(craft, target)
        ? 'Outdated for this item (pick it again), so nothing is added.'
        : undefined);
    if (reason !== undefined) return [`${ENHANCEMENT_KIND_LABELS[craft.kind]}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`];
    // a meld made as another type: the item was transformed into its own type after it, and the transform rows need
    // item_levelreq 0, so its level requirement was removed (certain; the planner counts it until `mapled` is set)
    const madeAs = craft.kind === 'meld' && item.mapled !== true ? craftMadeAs(craft, target) : undefined;
    return madeAs === undefined ? [] : [meldBeforeTransform(TRANSFORM_FAMILY_LABELS[madeAs].toLowerCase())];
  });
}

/**
 * A transformed item with a gem meld made as another type and its added level requirement not marked as removed: the
 * Ancient Scroll rows (`item_levelreq` = 0) mean it was removed before the item became its own type again
 */
export const meldBeforeTransform = (type: string) =>
  `Gem melding as ${type}: the item was transformed after it, and the transform recipes need an item without added level requirement, so it was removed with Maple Leaves (the Required Level shown counts it: tick "Added level requirement removed with Maple Leaves")`;

/**
 * What is wrong with the item as a whole, in plain sentences; empty when the item is legal. `base` is undefined when
 * the item's base code is not in the data. Without `runewords` (not loaded) a runeword is not checked; without the
 * enhancement data (`enhancements`, a PlannerTextData) the enhancements are not, and without its `bases` a transformed
 * item (`rolledAs`) is judged on its own base.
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

  if (!isGear(base)) problems.push(`${base.name} cannot be planned: only weapons, armour, rings, amulets and quivers`);
  else if (!qualities.includes('magic')) problems.push(`${base.name} cannot be magic or rare`);
  else if (item.q === 'rare' && !qualities.includes('rare')) problems.push(`${base.name} cannot be rare`);
  if (item.eth === true && !canBeEthereal(base)) problems.push('Only weapons and armour can be ethereal (not quivers, rings or amulets)');

  if (item.def !== undefined) {
    if (base.def === null) problems.push(`${base.name} has no defence`);
    else if (item.def < base.def[0] || item.def > base.def[1])
      problems.push(`Base defence ${String(item.def)} is outside the base's range (${String(base.def[0])}-${String(base.def[1])})`);
  }

  const perk = extraAffixPerk(base);
  if (item.extra === true && perk === null) problems.push(`The extra-affix perk does not apply to ${base.name}`);

  // Slot limits
  const limit = SLOT_LIMITS[item.q];
  const allowed = allowedOverflow(item, base);
  const prefixes = kindCount(item, 'p');
  const suffixes = kindCount(item, 's');
  if (affixOverflow(prefixes, suffixes, item.q) > allowed) {
    const quality = item.q === 'magic' ? 'a magic item has 1' : 'a rare item has 3';
    const plus = allowed > 0 ? ', plus one extra affix from the perk' : '';
    if (prefixes > limit) problems.push(`Too many prefixes: ${String(prefixes)} (${quality}${plus})`);
    if (suffixes > limit) problems.push(`Too many suffixes: ${String(suffixes)} (${quality}${plus})`);
  }

  // a transformed item: the affixes are judged on the base they were rolled on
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
  return problems;
}
