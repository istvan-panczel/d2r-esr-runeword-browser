/**
 * Which affixes a planned item may take, and what is wrong with a planned item as a whole. Vanilla rules (see
 * game-data/engine/affixEligibility.ts) plus the item's own picks: one affix per group, the quality's slot limits and
 * the extra-affix perk (Scribe's Blessing / Hidden Potential: one more affix that follows every other rule).
 */
import { affixFitReasons, affixLevel } from '@/features/game-data/engine/affixEligibility';
import type { Affix, AffixMod, BaseItem } from '@/features/game-data/engine/schema';
import { socketCapAt } from '@/features/game-data/engine/sockets';
import { CLASS_NAMES } from '@/features/skills/utils/skillRefs';
import type { PlannedAffix, PlannedItem, PlannedQuality } from '../model/plannedItem';

export type AffixBlock = 'type' | 'alvl-low' | 'alvl-high' | 'group' | 'not-rare' | 'class' | 'slots-full' | 'automod-pool' | 'outdated';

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

/** Scribe's Blessing applies to weapons and armour (`weap` / `armo`), Hidden Potential to rings and amulets. */
export function extraAffixPerk(base: Pick<BaseItem, 'ancestors'>): ExtraAffixPerk | null {
  if (base.ancestors.includes('weap') || base.ancestors.includes('armo')) return 'scribes-blessing';
  if (base.ancestors.includes('ring') || base.ancestors.includes('amul')) return 'hidden-potential';
  return null;
}

/** Gear the planner covers: weapons (quivers included), armour, rings and amulets. */
export function isPlannerBase(base: Pick<BaseItem, 'kind' | 'ancestors'>): boolean {
  return base.kind === 'weapon' || base.kind === 'armor' || base.ancestors.includes('ring') || base.ancestors.includes('amul');
}

/** Only weapons and armour get the Ethereal switch (`weap` / `armo` ancestors: not quivers, rings or amulets). */
export function canBeEthereal(base: Pick<BaseItem, 'ancestors'>): boolean {
  return base.ancestors.includes('weap') || base.ancestors.includes('armo');
}

/** An affix row a player can get: it can spawn and has text (leaves out placeholder rows such as s1466). */
export function isPlannableAffix(affix: Affix): boolean {
  return affix.freq > 0 && affix.text.length > 0;
}

/**
 * The input range of a mod's roll, low to high. Some mods store the range reversed (`dmg-ac` −25 to −50); for skill
 * mods (chance / level) the pair is not a range at all and the roll is ignored by the numbers.
 */
export function modRange(mod: Pick<AffixMod, 'min' | 'max'>): [number, number] {
  return mod.min <= mod.max ? [mod.min, mod.max] : [mod.max, mod.min];
}

/** A roll clamped to the mod's range and rounded to an integer. */
export function clampRoll(mod: Pick<AffixMod, 'min' | 'max'>, value: number): number {
  const [low, high] = modRange(mod);
  const rounded = Number.isFinite(value) ? Math.round(value) : mod.max;
  return Math.min(high, Math.max(low, rounded));
}

/** Default rolls of an affix: `mod.max` for every mod. */
export function defaultRolls(affix: Affix): number[] {
  return affix.mods.map((mod) => mod.max);
}

export function toPlannedAffix(affix: Affix): PlannedAffix {
  return { k: affix.kind, id: affix.id, name: affix.name, rolls: defaultRolls(affix) };
}

/**
 * The game-data affix a stored one refers to: the same kind and id with the same name; otherwise the only affix of
 * that kind and name with as many mods as stored rolls (an ESR update moved the row); otherwise undefined (outdated).
 */
export function resolvePlannedAffix(planned: PlannedAffix, affixes: readonly Affix[]): Affix | undefined {
  const same = affixes.find((affix) => affix.kind === planned.k && affix.id === planned.id);
  if (same?.name === planned.name) return same;
  const byName = affixes.filter(
    (affix) => affix.kind === planned.k && affix.name === planned.name && affix.mods.length === planned.rolls.length
  );
  return byName.length === 1 ? byName[0] : undefined;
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
      if (mod.prop === 'sock') count = Math.max(count ?? 0, planned.rolls[i] ?? mod.max);
    }
  }
  return count === null ? null : Math.min(count, socketCapAt(base, item.ilvl, thresholds));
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
];
const sorted = (reasons: AffixBlock[]) => ORDER.filter((reason) => reasons.includes(reason));

export function affixStatuses(item: PlannedItem, base: BaseItem, affixes: readonly Affix[]): AffixStatuses {
  const alvl = affixLevel(item.ilvl, base.qlvl, base.magicLvl);
  const ctx: BaseContext = { alvl, ancestors: new Set(base.ancestors), base, quality: item.q };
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
    return { affix, ok: reasons.length === 0, reasons: sorted(reasons) };
  };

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
    case 'outdated':
      return 'Outdated affix: no longer in the game data';
  }
}

/**
 * What is wrong with the item as a whole, in plain sentences; empty when the item is legal. `base` is undefined when
 * the item's base code is not in the data.
 */
export function itemProblems(item: PlannedItem, base: BaseItem | undefined, affixes: readonly Affix[], thresholds: Thresholds): string[] {
  if (base === undefined) return [`Unknown base item "${item.base}"`];
  const problems: string[] = [];

  if (!isPlannerBase(base)) problems.push(`${base.name} cannot be planned: only weapons, armour, rings, amulets and quivers`);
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

  const statuses = affixStatuses(item, base, affixes);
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
      const roll = status.planned.rolls[i] ?? mod.max;
      const [low, high] = modRange(mod);
      if (roll < low || roll > high)
        problems.push(`${label(status)}: roll ${String(roll)} is outside its range (${String(low)} to ${String(high)})`);
    });
  }

  // Sockets
  const cap = socketCapAt(base, item.ilvl, thresholds);
  const sockets = item.sockets ?? 0;
  if (sockets > cap)
    problems.push(`${String(sockets)} sockets: ${base.name} allows up to ${String(cap)} at item level ${String(item.ilvl)}`);
  const fromAffix = affixSocketCount(item, base, affixes, thresholds);
  if (fromAffix !== null && fromAffix !== sockets)
    problems.push(`The socket count (${String(sockets)}) does not match the Socketed affix (${String(fromAffix)})`);
  const fillers = item.socketed?.length ?? 0;
  if (fillers > sockets) problems.push(`${String(fillers)} socket fillers in ${String(sockets)} sockets`);

  return problems;
}
