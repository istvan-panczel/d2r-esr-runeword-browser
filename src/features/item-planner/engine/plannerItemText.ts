/**
 * What the game would show for a planned item, through the stash text engine (no second calculator): the planned item
 * becomes a synthetic saved item (`plannedToStashItem`), and the stash engine's base lines (baseLines.ts `baseText`:
 * damage, defence, requirements, sockets, ethereal) and stat renderer (itemText.ts `statLines`) write its tooltip.
 * `renderPlannedItem` composes the same calls as itemText.ts `renderItemText` (which needs a stash catalog the planner
 * has no use for) into a plain, serialisable view model for the preview.
 *
 * Modelled: the affixes' saved stats at their rolls (plannerStats.ts), ethereal ×1.5 damage / defence and −10
 * requirements, enhanced / flat damage and defence, required level (the highest of the base and the affixes + any
 * required-level stat, and the socket fillers), sockets (a Socketed affix overrides the chosen count), socket fillers'
 * gems.txt stats for the base's gem apply type. Diablo's (an `ethereal` mod) makes the item ethereal. Enhanced
 * Defense sets the base defence to the base's maximum + 1 (VERIFIED: all 26 magic / rare / crafted armour pieces of the
 * fixture saves with `item_armor_percent` have it, none has a rolled defence; plannerItemText.fixture.integration.test.ts);
 * otherwise the user's base defence counts.
 * Not modelled (see `PlannedItemView.notes`): durability (never shown, "Indestructible" base line included: which
 * bases save max durability 0 is unclear, ESR's orbs are flagged indestructible yet have durability; Diablo's own
 * "Indestructible" stat line is shown), inferior / superior quality, the class-specific required level of class
 * affixes, the random class skills of a class base's staffmods, per-level bonuses in damage / defence, a quiver's
 * quantity.
 *
 * Enhancements (`crafts`; plannerEnhancementStats.ts) add their saved stats to the item's own stats, as the cube writes
 * them into the item, so damage, defence, requirements and required level are the final numbers. Their text-only
 * bonuses (extra sockets) and what does not apply are said per enhancement (`enhancements[].notAdded`). Enhanced Defense
 * from an enhancement does not set the base defence (that happens when the item is made).
 *
 * Storage limits: a save stores each stat in a fixed number of bits with an offset (stash.json `stats`: Save Bits,
 * Save Add), so one stat list holds at most `2^bits − 1 − add` and at least `−add` (Enhanced Damage: 9 bits, add 11:
 * −11…500). The summed own stats (and the runeword's list on its own) are stored at that limit and the view says so
 * (`storage`). The mod author confirmed that weapons' Enhanced Damage is capped by save bits; no other cap is applied.
 *
 * A runeword in a magic item (Power Overwhelming): its row's saved stats at their rolls are the item's
 * `runewordStats` (the stash engine adds them into damage / defence and the required-level stat like a real runeword
 * item's; its runes are the socket fillers, so their bonuses and level requirements count as on any socketed item) and
 * the view's `runeword` group. The item's name stays its magic name: how the game titles a magic runeword is not known.
 * Enhanced Defense from the runeword does not set the base defence (only the item's own, as above).
 */
import type { CraftAnnotationKind } from '@/features/builds/buildData';
import { renderCraft, renderCrafts, type AnointmentPerk, type CraftLookups } from '@/features/builds/utils/crafts';
import type { SlotTypeInfo } from '@/features/builds/utils/slotFit';
import type {
  Affix,
  AffixMod,
  BaseItem,
  ItemTextBundle,
  MaterialItem,
  SkillHint,
  StashStatInfo,
  TxtRuneword,
} from '@/features/game-data/engine/schema';
import { baseText, requiredLevel, socketStats, totalStats } from '@/features/stash/engine/items/baseLines';
import { statLines } from '@/features/stash/engine/items/itemText';
import { magicItemName } from '@/features/stash/engine/items/itemNames';
import { createTextData, isPerLevel, type TextData } from '@/features/stash/engine/items/textData';
import type { StashItem, StashStat } from '@/features/stash/parser/types';
import { CLASS_NAMES } from '@/features/skills/utils/skillRefs';
import type { PlannedItem, PlannedQuality } from '../model/plannedItem';
import {
  affixSocketCount,
  baseThresholds,
  itemProblems,
  meldBeforeTransformHint,
  plannerEnhancementTarget,
  type PlannerType,
} from './plannerLegality';
import { socketJewelPrefix } from './plannerJewels';
import { socketFillerName } from './plannerOptions';
import { runewordState, runewordStats, type RunewordState } from './plannerRuneword';
import { enhancementSources, type EnhancementSource } from './plannerEnhancementStats';
import { isQuiverBase } from './plannerSockets';
import { isTransformedItem, TRANSFORM_LEVEL_NOTE, TRANSFORM_MAPLED_NOTE, transformNote } from './plannerTransform';
import { modStats, plannedStats, resolvePlannedAffix } from './plannerStats';

/** itemstatcost `item_armor_percent` (Enhanced Defense) */
const ARMOR_PERCENT = 16;

/** The game data the numbers need; a hook assembles it from the loaded bundles. */
export interface PlannerTextData {
  /** bases.json `bases` */
  readonly bases: readonly BaseItem[];
  /** affixes.json `affixes` */
  readonly affixes: readonly Affix[];
  /** types.json `types` (socket thresholds) */
  readonly types: readonly PlannerType[];
  /** itemtext.json: stat texts, base damage / requirements, socket filler stats, affix names and required levels */
  readonly itemText: ItemTextBundle;
  /** materials.json `items`: the socket fillers' names (the code when missing) */
  readonly materials: readonly Pick<MaterialItem, 'code' | 'name'>[];
  /** runewords.json `runewords`: a magic runeword's stats; without it (not loaded) the runeword shows no lines */
  readonly runewords?: readonly TxtRuneword[];
  /** crafting.json + enhance.json lookups (builds' craftLookups): the enhancements' stats; without them they add nothing */
  readonly craftLookups?: CraftLookups;
  /** types.json types by code: the base's slot family for the enhancements; without it they add nothing */
  readonly typeByCode?: ReadonlyMap<string, SlotTypeInfo>;
  /**
   * stash.json `stats` (Save Bits, Save Add by stat id): the storage limits. Required, so every screen shows the same
   * numbers for an item (a stat it does not list, or an empty list in a test, has no limit)
   */
  readonly statSave: readonly (StashStatInfo | null)[];
}

/** One enhancement as the preview shows it on its own (the "By source" view) */
export interface PlannedEnhancementView {
  /** Index in the item's `crafts` */
  readonly index: number;
  readonly kind: CraftAnnotationKind;
  /** renderCraft's title ("Rune Forging · Ri Rune", "D-stoning · Forging Hammer ×6") */
  readonly title: string;
  /** The short name of the sources line */
  readonly name: string;
  /** What it adds, as stat lines (rolls applied, uses summed), then its text-only bonuses */
  readonly lines: readonly string[];
  /** The exact skills its outcome names (the skill peek) */
  readonly hints?: readonly SkillHint[];
  /** renderCraft's muted note (D-stoning per-use steps and cap) */
  readonly note?: string;
  /**
   * The perk it needs (renderCraft `perk` / `sanctifyPerk`): a second anointment's Sanctimonious, a ring's or amulet's
   * sanctification's Hallowed Accessories; `note` says the same as a plain sentence. A screen that knows the character's
   * perks (a build) shows a warning instead when it lacks it.
   */
  readonly perk?: PlannedEnhancementPerk;
  /** What it does not add and why */
  readonly notAdded: readonly string[];
  /** Not in the current game data (or not for this item) */
  readonly stale: boolean;
}

/** The perk an enhancement needs and which kind it is for (PlannedEnhancementView.perk) */
export interface PlannedEnhancementPerk {
  readonly kind: 'anointment' | 'sanctification';
  readonly perk: AnointmentPerk;
}

/** The whole item's stats in one list (the "Added up" view) */
export interface PlannedAddedUpView {
  /** Own stats, the runeword's, the socket fillers' and the enhancements', summed and sorted like the game */
  readonly lines: readonly string[];
  /** The text-only bonuses that could not be summed (affixes, runeword, enhancements) */
  readonly text: readonly string[];
  /** The sources besides the item's own affixes, by name: "Runeword Ice", "Ber Rune ×2", "Corruption", "Forging Hammer ×6" */
  readonly sources: readonly string[];
  /** What the enhancements do not add, each with its source's name */
  readonly notAdded: readonly string[];
}

/** The runeword of a magic item (Power Overwhelming) as the preview and the crafter show it */
export interface PlannedRunewordView {
  readonly key: string;
  readonly name: string;
  /**
   * `ok`: its stats count; `outdated`: not in the game data; `unfit`: no row of it fits the item's base, sockets and
   * runes; `unknown`: the runeword data is not loaded. Only `ok` adds lines and stats.
   */
  readonly status: 'ok' | 'outdated' | 'unfit' | 'unknown';
  /** The runeword's stat lines at its rolls (and its text mods), the game's order */
  readonly lines: readonly string[];
  /** The row's mods and the rolls aligned with them (the crafter's roll inputs); [] unless `ok` */
  readonly mods: readonly AffixMod[];
  readonly rolls: readonly number[];
  /** The row's jewel sockets (the item's last sockets, after the runes: planned jewels go there) */
  readonly jewels: number;
  /** The row's runes and jewels in recipe order (jewels as `jew` / `mjw`); [] unless `ok` */
  readonly codes: readonly string[];
  /** The rune names of the recipe (runewords.json `ingredients`), aligned with the rune codes; [] unless `ok` */
  readonly runeNames: readonly string[];
}

/** What one filled socket holds: a socket filler (rune, gem …) or a planned jewel */
export interface PlannedSocketView {
  /** The socket, 0-based (the filled sockets are the first ones) */
  readonly index: number;
  readonly kind: 'filler' | 'jewel';
  /** The filler's code, or the jewel's base code (`jew` / `mjw`) */
  readonly code: string;
  /** The filler's name (socketFillerName), or the jewel's display name (magic: prefix + Jewel + suffix; rare: its name) */
  readonly name: string;
  /**
   * What it gives this item: a filler's gems.txt column for the base's gem apply type; a jewel's own stat lines (the
   * same in any item) and its text-only bonuses
   */
  readonly lines: readonly string[];
  /** A jewel's own view (quality, base name, stat lines, required level, outdated affixes, notes); null for a filler */
  readonly jewel: PlannedItemView | null;
  /** What is wrong with a jewel on its own (itemProblems), in plain sentences; [] for a filler */
  readonly problems: readonly string[];
}

/** One socket of the item: filled (a PlannedSocketView) or empty */
export type PlannedSocketSlot = PlannedSocketView | { readonly index: number; readonly kind: 'empty' };

/** A planned item as the preview shows it: plain data, no functions. Lines are display text without colour codes. */
export interface PlannedItemView {
  /** Magic: prefix + base + suffix; rare: the item's own name, else the base name */
  readonly name: string;
  readonly baseName: string;
  readonly quality: PlannedQuality;
  /** The Ethereal switch or an ethereal affix (Diablo's) */
  readonly ethereal: boolean;
  readonly sockets: number;
  /** The base defence the numbers use, before ethereal; null for a base without defence */
  readonly baseDefense: number | null;
  /** True when Enhanced Defense set `baseDefense` to the base's maximum + 1 (the chosen base defence does not count) */
  readonly defenseFromEnhanced: boolean;
  /** The "Required Level" number of the base lines (enhancements included) */
  readonly requiredLevel: number;
  /** Damage, Defense, requirements, "Ethereal (Cannot be Repaired)", "Socketed (N)" (no durability) */
  readonly base: readonly string[];
  /** Indexes into `base` of the lines whose number the item's stats changed (drawn in the stat colour, like the game) */
  readonly baseModified: readonly number[];
  /** The affixes' stat lines, summed and sorted like the game (the item's own lines in the "By source" view) */
  readonly stats: readonly string[];
  /**
   * Text of the affix mods that are no saved stat and not already a base line: a random class skill ("+3 to a random
   * Amazon Skill"). The `sock` and `ethereal` mods' texts are left out: "Socketed (N)" and "Ethereal" are base lines.
   */
  readonly textMods: readonly string[];
  /** The runeword made in the magic item; null without one */
  readonly runeword: PlannedRunewordView | null;
  /** The filled sockets in socket order: socket fillers and planned jewels */
  readonly socketed: readonly PlannedSocketView[];
  /** Every socket in order (`sockets` entries): the filled ones of `socketed`, then the empty ones */
  readonly socketSlots: readonly PlannedSocketSlot[];
  /** The enhancements in the item's craft order, each with what it adds; [] without enhancement data */
  readonly enhancements: readonly PlannedEnhancementView[];
  /** Everything in one stat list */
  readonly addedUp: PlannedAddedUpView;
  /** Stats shown at the most (or least) a save can store, in plain sentences */
  readonly storage: readonly string[];
  /** Names of the picked affixes that no longer resolve: left out of the numbers */
  readonly outdated: readonly string[];
  /** What these numbers deliberately leave out for this item, in plain sentences */
  readonly notes: readonly string[];
}

const textDataCache = new WeakMap<ItemTextBundle, TextData>();

/** The stash engine's renderer data for itemtext.json (built once per bundle) */
function textDataFor(bundle: ItemTextBundle): TextData {
  let data = textDataCache.get(bundle);
  if (data === undefined) textDataCache.set(bundle, (data = createTextData(bundle)));
  return data;
}

/** Text mods that the base lines already show */
const BASE_LINE_PROPS = new Set(['sock', 'ethereal']);

const findBase = (data: PlannerTextData, code: string) => data.bases.find((base) => base.code === code);

function resolvedAffixes(item: PlannedItem, data: PlannerTextData): Affix[] {
  return item.affixes.flatMap((planned) => resolvePlannedAffix(planned, data.affixes) ?? []);
}

/** An item with the save's empty fields (no location, no set / unique / runeword data) */
function blankItem(code: string): StashItem {
  return {
    section: 0,
    index: 0,
    bitOffset: 0,
    flags: 0,
    // not read from a file: no item revision, no revision 6 page block (StashItem)
    revision: 0,
    pageIdentity: null,
    mode: 0,
    bodyLocation: 0,
    storePage: 0,
    x: 0,
    y: 0,
    width: null,
    height: null,
    code,
    compact: false,
    identified: true,
    ethereal: false,
    quality: null,
    level: null,
    uniqueId: null,
    setId: null,
    runewordId: null,
    prefixIds: [],
    suffixIds: [],
    rareNameIds: null,
    autoAffixId: null,
    qualityVariant: null,
    gfx: null,
    defense: null,
    durability: null,
    maxDurability: null,
    personalizedName: null,
    quantity: null,
    stackSize: null,
    sockets: null,
    socketed: [],
    stats: [],
    setBonusStats: [],
    runewordStats: [],
  };
}

/**
 * The base defence before ethereal: the base's maximum + 1 when the stats have Enhanced Defense (the game's rule, see
 * the header), else the chosen one (the base's maximum when none is chosen); null for a base without defence.
 */
export function baseDefense(
  item: Pick<PlannedItem, 'def'>,
  base: Pick<BaseItem, 'def'> | undefined,
  stats: readonly { id: number; value: number }[]
): { value: number; fromEnhanced: boolean } | null {
  if (base?.def == null) return null;
  if (stats.some((stat) => stat.id === ARMOR_PERCENT && stat.value !== 0)) return { value: base.def[1] + 1, fromEnhanced: true };
  return { value: item.def ?? base.def[1], fromEnhanced: false };
}

/** The socket count of the item: a Socketed affix's (capped at the base's limit), else the chosen one */
function socketCount(item: PlannedItem, base: BaseItem | undefined, data: PlannerTextData): number {
  const fromAffix = base === undefined ? null : affixSocketCount(item, base, data.affixes, baseThresholds(base, data.types));
  return fromAffix ?? item.sockets ?? 0;
}

/** A summed stat past what a save can store: its sum and the value stored */
export interface StorageHit {
  readonly id: number;
  readonly param: number;
  readonly sum: number;
  readonly stored: number;
}

/**
 * A stat list as a save stores it: one entry per stat id and param (the values summed), sorted by id and param, each
 * value within what the stat's Save Bits and Save Add hold (`statSave`: −add … 2^bits − 1 − add; no limit for a stat it
 * does not list). `hits`: the stats that were outside, with their sums.
 */
export function storedStats(
  stats: readonly StashStat[],
  statSave: PlannerTextData['statSave']
): { stats: StashStat[]; hits: StorageHit[] } {
  const summed = new Map<string, StashStat>();
  for (const stat of stats) {
    const key = `${String(stat.id)}:${String(stat.param)}`;
    const entry = summed.get(key);
    summed.set(key, entry === undefined ? { ...stat } : { ...entry, value: entry.value + stat.value });
  }
  const hits: StorageHit[] = [];
  const stored = [...summed.values()]
    .sort((a, b) => a.id - b.id || a.param - b.param)
    .map((stat) => {
      const save = statSave.at(stat.id);
      if (save === null || save === undefined) return stat;
      const [bits, add] = save;
      const value = Math.min(2 ** bits - 1 - add, Math.max(-add, stat.value));
      if (value === stat.value) return stat;
      hits.push({ id: stat.id, param: stat.param, sum: stat.value, stored: value });
      return { ...stat, value };
    });
  return { stats: stored, hits };
}

/**
 * What the item's enhancements are chosen and summed by (plannerLegality `plannerEnhancementTarget`; a transformed
 * item's holds the three types); undefined without the type or enhancement data, or for a base no gear slot takes
 * (jewels included)
 */
function targetOf(item: PlannedItem, base: BaseItem | undefined, data: PlannerTextData) {
  if (base === undefined || data.typeByCode === undefined || data.craftLookups === undefined) return undefined;
  return plannerEnhancementTarget(base, data.typeByCode, data.craftLookups, item);
}

interface Composed {
  readonly stash: StashItem;
  readonly base: BaseItem | undefined;
  /** The affixes' stats alone (the "By source" own lines; the Enhanced Defense rule) */
  readonly affixStats: StashStat[];
  /** The enhancements and what they add; [] without the enhancement data or a slot family */
  readonly sources: EnhancementSource[];
  /** The stats held at a storage limit: the item's own list, the runeword's list, each socketed jewel's own list */
  readonly hits: {
    readonly own: StorageHit[];
    readonly runeword: StorageHit[];
    readonly jewels: readonly { readonly socket: number; readonly hits: StorageHit[] }[];
  };
}

/**
 * The planned item as a save would store it: base code, quality, item level, ethereal (the switch or an ethereal
 * affix), the resolved affixes' ids as a save stores them (`Affix.id + 1`; magic: one prefix and one suffix slot, rare:
 * three each, 0 = empty; more with the extra-affix perk), the own stats at their rolls with the enhancements' stats
 * (summed per stat and within the storage limits, `storedStats`), the base defence (× 1.5 when ethereal, floored; see
 * `baseDefense`), sockets and what they hold: the socket fillers as compact children (the stash engine gives them their
 * gems.txt column), the planned jewels as full children composed the same way (their own stats at their rolls and their
 * affix ids, so the stash engine adds their stats and counts their required level like a real socketed jewel's).
 * Durability is left out.
 */
export function plannedToStashItem(item: PlannedItem, data: PlannerTextData): StashItem {
  return composeItem(item, data).stash;
}

function composeItem(item: PlannedItem, data: PlannerTextData): Composed {
  const base = findBase(data, item.base);
  const affixes = resolvedAffixes(item, data);
  const ethereal = item.eth === true || affixes.some((affix) => affix.mods.some((mod) => mod.prop === 'ethereal'));
  const slots = item.q === 'magic' ? 1 : 3;
  const saveIds = (kind: Affix['kind']) => {
    const ids = affixes.filter((affix) => affix.kind === kind).map((affix) => affix.id + 1);
    return [...ids, ...Array<number>(Math.max(0, slots - ids.length)).fill(0)];
  };
  const automod = affixes.find((affix) => affix.kind === 'a');
  const affixStats = plannedStats(item, data.affixes);
  // the Enhanced Defense rule is about how the item was made: an enhancement's Enhanced Defense does not count
  const baseDef = baseDefense(item, base, affixStats);
  const sockets = socketCount(item, base, data);
  const entries = (item.socketed ?? []).slice(0, sockets);
  const children = entries.map((entry, socket) => {
    if (typeof entry === 'string') return { stash: { ...blankItem(entry), compact: true, mode: 6, x: socket }, hits: null };
    const jewel = composeItem(entry, data);
    return { stash: { ...jewel.stash, mode: 6, x: socket }, hits: jewel.hits.own };
  });
  const rwState = runewordOf(item, base, data);
  const target = targetOf(item, base, data);
  const crafts = item.crafts ?? [];
  const sources =
    crafts.length === 0 || target === undefined || data.craftLookups === undefined
      ? []
      : enhancementSources(crafts, { target, quality: item.q }, data.craftLookups);
  const own = storedStats([...affixStats, ...sources.flatMap((source) => source.stats)], data.statSave);
  const runeword = storedStats(rwState?.status === 'ok' ? runewordStats(rwState.row, rwState.rw.rolls) : [], data.statSave);

  const stash: StashItem = {
    ...blankItem(item.base),
    width: base?.inv[0] ?? null,
    height: base?.inv[1] ?? null,
    ethereal,
    quality: item.q,
    level: item.ilvl,
    prefixIds: saveIds('p'),
    suffixIds: saveIds('s'),
    autoAffixId: automod === undefined ? null : automod.id + 1,
    defense: baseDef === null ? null : Math.floor(ethereal ? baseDef.value * 1.5 : baseDef.value),
    sockets: sockets > 0 ? sockets : null,
    socketed: children.map((child) => child.stash),
    stats: own.stats,
    runewordStats: runeword.stats,
  };
  const jewels = children.flatMap((child, socket) => (child.hits === null ? [] : [{ socket, hits: child.hits }]));
  return { stash, base, affixStats, sources, hits: { own: own.hits, runeword: runeword.hits, jewels } };
}

/** The item's runeword state; null without a runeword or without the runeword data */
function runewordOf(item: PlannedItem, base: BaseItem | undefined, data: PlannerTextData): RunewordState | null {
  if (item.rw === undefined || data.runewords === undefined) return null;
  return runewordState(item, base, data.runewords);
}

function runewordView(
  item: PlannedItem,
  base: BaseItem | undefined,
  data: PlannerTextData,
  stash: StashItem,
  text: TextData
): PlannedRunewordView | null {
  const rw = item.rw;
  if (rw === undefined) return null;
  const empty = { mods: [], rolls: [], jewels: 0, codes: [], runeNames: [], lines: [] };
  const state = runewordOf(item, base, data);
  if (state === null) return { key: rw.key, name: rw.name, status: 'unknown', ...empty };
  if (state.status !== 'ok')
    return {
      key: rw.key,
      name: state.status === 'unfit' ? state.runeword.name : rw.name,
      status: state.status === 'none' ? 'unknown' : state.status,
      ...empty,
    };
  const mods = state.row.mods ?? [];
  const textMods = mods.flatMap((mod) =>
    mod.stats === undefined && mod.text !== undefined && !BASE_LINE_PROPS.has(mod.prop) ? [mod.text] : []
  );
  return {
    key: state.runeword.key,
    name: state.runeword.name,
    status: 'ok',
    lines: [...statLines(stash.runewordStats, text), ...textMods],
    mods,
    rolls: mods.map((mod, i) => state.rw.rolls[i] ?? mod.max),
    jewels: state.row.jewels,
    codes: state.row.codes,
    runeNames: state.row.ingredients,
  };
}

function notesOf(
  item: PlannedItem,
  base: BaseItem | undefined,
  affixes: readonly Affix[],
  stash: StashItem,
  text: TextData,
  data: PlannerTextData
): string[] {
  const notes: string[] = [];
  const transformed = base === undefined ? undefined : transformNote(item, base, data.bases);
  if (transformed !== undefined) notes.push(transformed);
  // the transform rows of cubemain need item_levelreq 0; D-stonings and melds add to it. A meld made as another type
  // says more: the requirement was removed before the item became its own type again (meldBeforeTransformHint)
  const target = targetOf(item, base, data);
  const meldHint = target === undefined ? undefined : meldBeforeTransformHint(item.crafts ?? [], target, item.mapled === true);
  if (meldHint !== undefined) notes.push(meldHint);
  else if (
    base !== undefined &&
    isTransformedItem(item, base) &&
    (item.crafts ?? []).some((craft) => craft.kind === 'dstone' || craft.kind === 'meld')
  )
    notes.push(item.mapled === true ? TRANSFORM_MAPLED_NOTE : TRANSFORM_LEVEL_NOTE);
  if (base?.staffMods !== undefined) notes.push(`Random ${CLASS_NAMES[base.staffMods]} skills that this base can add are not included.`);
  for (const affix of affixes) {
    if (affix.reqCls !== null)
      notes.push(`${affix.name}: the different required level for ${CLASS_NAMES[affix.reqCls]} characters is not shown.`);
  }
  if (stash.stats.some((stat) => isPerLevelStat(stat.id, text)))
    notes.push('Bonuses based on character level are shown per level and are not added to damage or defense.');
  for (const child of stash.socketed) {
    // a planned jewel is a full child with its own stats; a filler needs its gems.txt column
    if (child.compact && !Object.hasOwn(text.bundle.socketables, child.code))
      notes.push(`No stats are known for the socket filler "${child.code}".`);
  }
  if (base !== undefined && isQuiverBase(base)) notes.push("The quiver's quantity is not shown.");
  if ((item.crafts?.length ?? 0) > 0) {
    if (data.craftLookups === undefined || data.typeByCode === undefined)
      notes.push('The enhancement data is not loaded here: the enhancements are not included in these numbers.');
    else if (targetOf(item, base, data) === undefined)
      notes.push('This base takes no enhancements: they are not included in these numbers.');
  }
  if (item.rw !== undefined && data.runewords === undefined) notes.push("The runeword's stats are not loaded here.");
  return notes;
}

function isPerLevelStat(id: number, text: TextData): boolean {
  const def = text.defs[id];
  return def !== undefined && isPerLevel(def);
}

/** The display name: magic = prefix + base + suffix (the stash's magic naming), rare = its own name, else the base name */
function displayName(item: PlannedItem, stash: StashItem, baseName: string, bundle: ItemTextBundle): string {
  if (item.q === 'rare') return item.name ?? baseName;
  const byId = (names: readonly (string | null)[]) => (id: number) => (id > 0 ? (names[id] ?? null) : null);
  return magicItemName({ magicPrefix: byId(bundle.magicPrefixes), magicSuffix: byId(bundle.magicSuffixes) }, stash, baseName);
}

/** The enhancements as the "By source" view shows them (renderCraft's title, hints and note; the lines at the rolls) */
function enhancementViews(
  item: PlannedItem,
  sources: readonly EnhancementSource[],
  base: BaseItem | undefined,
  data: PlannerTextData,
  text: TextData
) {
  const target = targetOf(item, base, data);
  if (target === undefined) return [];
  // the whole list: a second anointment is titled so
  const renderedList = renderCrafts(item.crafts ?? [], target, data.craftLookups);
  return sources.map((source): PlannedEnhancementView => {
    const rendered = renderedList.at(source.index) ?? renderCraft(source.craft, target, data.craftLookups);
    return {
      index: source.index,
      kind: source.craft.kind,
      title: rendered.title,
      name: source.name,
      lines: [...statLines(source.stats, text), ...source.text],
      ...(rendered.hints === undefined ? {} : { hints: rendered.hints }),
      ...(rendered.note === undefined ? {} : { note: rendered.note }),
      ...(rendered.perk !== undefined
        ? { perk: { kind: 'anointment' as const, perk: rendered.perk } }
        : rendered.sanctifyPerk !== undefined
          ? { perk: { kind: 'sanctification' as const, perk: rendered.sanctifyPerk } }
          : {}),
      notAdded: source.notAdded,
      // an annotation the item cannot take is muted too; its notAdded says why
      stale: rendered.stale || rendered.unfit !== undefined,
    };
  });
}

/** "Ber Rune ×2": names in first-seen order, a repeated one once with its count */
function countedNames(names: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${name} ×${String(count)}` : name));
}

/**
 * The storage notes, per stat list (the item's own, the runeword's) and stat line held at a limit: "Own stats: +500%
 * Enhanced Damage, the most an item can store (the sum is +747% Enhanced Damage)." The held and the summed stats are
 * rendered alike, so a stat pair (Enhanced Damage) is one line. Socket fillers are their own items: their stats can
 * still add to a held line in the added-up list.
 */
function storageNotes(lists: readonly { label: string; hits: readonly StorageHit[] }[], text: TextData): string[] {
  const notes: string[] = [];
  for (const { label, hits } of lists) {
    for (const low of [false, true]) {
      const group = hits.filter((hit) => hit.stored > hit.sum === low);
      if (group.length === 0) continue;
      const render = (value: (hit: StorageHit) => number) =>
        statLines(
          group.map((hit) => ({ id: hit.id, param: hit.param, value: value(hit) })),
          text
        );
      const held = render((hit) => hit.stored);
      const sums = render((hit) => hit.sum);
      const limit = low ? 'least' : 'most';
      if (held.length === sums.length && held.length > 0) {
        held.forEach((line, i) => notes.push(`${label}: ${line}, the ${limit} an item can store (the sum is ${sums[i] ?? ''}).`));
      } else {
        notes.push(
          `${label}: held at the ${limit} an item can store: ${held.join(', ') || 'a hidden stat'} (the sum is ${sums.join(', ') || 'beyond it'}).`
        );
      }
    }
  }
  return notes;
}

/** The planned item's tooltip as a plain view model (see `PlannedItemView`). */
export function renderPlannedItem(item: PlannedItem, data: PlannerTextData): PlannedItemView {
  const text = textDataFor(data.itemText);
  const affixes = resolvedAffixes(item, data);
  const { stash, base, affixStats, sources, hits } = composeItem(item, data);
  const baseName = base?.name ?? item.base;
  const defense = baseDefense(item, base, affixStats);
  const runeword = runewordView(item, base, data, stash, text);
  // materials.json, else the item's string (Ko, r19, has no materials.json row in ESR 3.3.04)
  const fillerName = (code: string) => socketFillerName(code, data.itemText, data.materials);

  const textMods = affixes.flatMap((affix) =>
    affix.mods.flatMap((mod) => (mod.text === undefined || BASE_LINE_PROPS.has(mod.prop) ? [] : [mod.text]))
  );
  const socketed = stash.socketed.map((child, index): PlannedSocketView => {
    const lines = statLines(socketStats(child, stash, text), text);
    const entry = item.socketed?.[index];
    if (entry === undefined || typeof entry === 'string')
      return { index, kind: 'filler', code: child.code, name: fillerName(child.code), lines, jewel: null, problems: [] };
    const jewel = renderPlannedItem(entry, data);
    const jewelBase = findBase(data, entry.base);
    return {
      index,
      kind: 'jewel',
      code: entry.base,
      name: jewel.name,
      lines: [...lines, ...jewel.textMods],
      jewel,
      problems: itemProblems(entry, jewelBase, data.affixes, data.types, data.runewords, data),
    };
  });
  const socketSlots: PlannedSocketSlot[] = [
    ...socketed,
    ...Array.from({ length: Math.max(0, (stash.sockets ?? 0) - socketed.length) }, (_, i) => ({
      index: socketed.length + i,
      kind: 'empty' as const,
    })),
  ];
  const jewelText = socketed.flatMap((entry) => entry.jewel?.textMods ?? []);
  const enhancements = enhancementViews(item, sources, base, data, text);
  const baseLines = baseText(stash, text);
  const runewordText = runeword?.status === 'ok' ? runeword.lines.slice(statLines(stash.runewordStats, text).length) : [];
  const addedUp: PlannedAddedUpView = {
    lines: statLines(totalStats(stash, text), text),
    text: [...textMods, ...runewordText, ...jewelText, ...sources.flatMap((source) => source.text)],
    sources: [
      ...(runeword?.status === 'ok' ? [`Runeword ${runeword.name}`] : []),
      ...countedNames(socketed.map((filler) => filler.name)),
      ...sources.filter((source) => source.stats.length > 0 || source.text.length > 0).map((source) => source.name),
    ],
    notAdded: sources.flatMap((source) => source.notAdded.map((reason) => `${source.name}: ${reason}`)),
  };

  return {
    name: displayName(item, stash, baseName, data.itemText),
    baseName,
    quality: item.q,
    ethereal: stash.ethereal,
    sockets: stash.sockets ?? 0,
    baseDefense: defense?.value ?? null,
    defenseFromEnhanced: defense?.fromEnhanced ?? false,
    requiredLevel: requiredLevel(stash, text),
    base: baseLines.lines,
    baseModified: baseLines.modified,
    stats: statLines(affixStats, text),
    textMods,
    runeword,
    socketed,
    socketSlots,
    enhancements,
    addedUp,
    storage: storageNotes(
      [
        { label: 'Own stats', hits: hits.own },
        { label: 'Runeword stats', hits: hits.runeword },
        ...hits.jewels.map((jewel) => ({ label: socketJewelPrefix(item, jewel.socket), hits: jewel.hits })),
      ],
      text
    ),
    outdated: item.affixes.filter((planned) => resolvePlannedAffix(planned, data.affixes) === undefined).map((planned) => planned.name),
    notes: [
      ...notesOf(item, base, affixes, stash, text, data),
      ...socketed.flatMap((entry) => (entry.jewel?.notes ?? []).map((note) => `${socketJewelPrefix(item, entry.index)}: ${note}`)),
    ],
  };
}

/**
 * The lines one affix mod gives at a roll, for the crafter's roll rows ("+18% Enhanced Defense"): its saved stats
 * through the stash renderer, else the mod's own text ("Socketed (3)"); [] for a mod with neither.
 */
export function modRollLines(
  mod: Pick<AffixMod, 'min' | 'max' | 'stats' | 'text'>,
  roll: number | undefined,
  itemText: ItemTextBundle
): string[] {
  const stats = modStats(mod, roll);
  if (stats.length > 0) return statLines(stats, textDataFor(itemText));
  return mod.text === undefined ? [] : [mod.text];
}
