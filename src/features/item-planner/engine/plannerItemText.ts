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
 * quantity, enhancements (listed apart by the UI).
 *
 * A runeword in a magic item (Power Overwhelming): its row's saved stats at their rolls are the item's
 * `runewordStats` (the stash engine adds them into damage / defence and the required-level stat like a real runeword
 * item's; its runes are the socket fillers, so their bonuses and level requirements count as on any socketed item) and
 * the view's `runeword` group. The item's name stays its magic name: how the game titles a magic runeword is not known.
 * Enhanced Defense from the runeword does not set the base defence (only the item's own, as above).
 */
import type { Affix, AffixMod, BaseItem, ItemTextBundle, MaterialItem, TxtRuneword } from '@/features/game-data/engine/schema';
import { baseText, requiredLevel, socketStats } from '@/features/stash/engine/items/baseLines';
import { statLines } from '@/features/stash/engine/items/itemText';
import { magicItemName } from '@/features/stash/engine/items/itemNames';
import { createTextData, isPerLevel, type TextData } from '@/features/stash/engine/items/textData';
import type { StashItem } from '@/features/stash/parser/types';
import { CLASS_NAMES } from '@/features/skills/utils/skillRefs';
import type { PlannedItem, PlannedQuality } from '../model/plannedItem';
import { affixSocketCount, baseThresholds, type PlannerType } from './plannerLegality';
import { rowRunes, runewordState, runewordStats, type RunewordState } from './plannerRuneword';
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
  /** The row's jewel sockets (left empty: jewels are not part of the planner yet) */
  readonly jewels: number;
  /** The row's runes and jewels in recipe order (jewels as `jew` / `mjw`); [] unless `ok` */
  readonly codes: readonly string[];
  /** The rune names of the recipe (runewords.json `ingredients`), aligned with the rune codes; [] unless `ok` */
  readonly runeNames: readonly string[];
}

export interface PlannedSocketView {
  readonly code: string;
  readonly name: string;
  /** The stats the filler gives this item (its gems.txt column for the base's gem apply type) */
  readonly lines: readonly string[];
}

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
  /** The "Required Level" number of the base lines (before enhancements) */
  readonly requiredLevel: number;
  /** Damage, Defense, requirements, "Ethereal (Cannot be Repaired)", "Socketed (N)" (no durability) */
  readonly base: readonly string[];
  /** The affixes' stat lines, summed and sorted like the game */
  readonly stats: readonly string[];
  /**
   * Text of the affix mods that are no saved stat and not already a base line: a random class skill ("+3 to a random
   * Amazon Skill"). The `sock` and `ethereal` mods' texts are left out: "Socketed (N)" and "Ethereal" are base lines.
   */
  readonly textMods: readonly string[];
  /** The runeword made in the magic item; null without one */
  readonly runeword: PlannedRunewordView | null;
  /** The socket fillers in socket order */
  readonly socketed: readonly PlannedSocketView[];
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

/**
 * The planned item as a save would store it: base code, quality, item level, ethereal (the switch or an ethereal
 * affix), the resolved affixes' ids as a save stores them (`Affix.id + 1`; magic: one prefix and one suffix slot, rare:
 * three each, 0 = empty; more with the extra-affix perk), the own stats at their rolls, the base defence (× 1.5 when
 * ethereal, floored; see `baseDefense`), sockets and the socket fillers as compact children. Durability is left out.
 */
export function plannedToStashItem(item: PlannedItem, data: PlannerTextData): StashItem {
  const base = findBase(data, item.base);
  const affixes = resolvedAffixes(item, data);
  const ethereal = item.eth === true || affixes.some((affix) => affix.mods.some((mod) => mod.prop === 'ethereal'));
  const slots = item.q === 'magic' ? 1 : 3;
  const saveIds = (kind: Affix['kind']) => {
    const ids = affixes.filter((affix) => affix.kind === kind).map((affix) => affix.id + 1);
    return [...ids, ...Array<number>(Math.max(0, slots - ids.length)).fill(0)];
  };
  const automod = affixes.find((affix) => affix.kind === 'a');
  const stats = plannedStats(item, data.affixes);
  const baseDef = baseDefense(item, base, stats);
  const sockets = socketCount(item, base, data);
  const fillers = (item.socketed ?? []).slice(0, sockets);
  const rwState = runewordOf(item, base, data);

  return {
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
    socketed: fillers.map((code, socket) => ({ ...blankItem(code), compact: true, mode: 6, x: socket })),
    stats,
    runewordStats: rwState?.status === 'ok' ? runewordStats(rwState.row, rwState.rw.rolls) : [],
  };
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
  if (base?.staffMods !== undefined) notes.push(`Random ${CLASS_NAMES[base.staffMods]} skills that this base can add are not included.`);
  for (const affix of affixes) {
    if (affix.reqCls !== null)
      notes.push(`${affix.name}: the different required level for ${CLASS_NAMES[affix.reqCls]} characters is not shown.`);
  }
  if (stash.stats.some((stat) => isPerLevelStat(stat.id, text)))
    notes.push('Bonuses based on character level are shown per level and are not added to damage or defense.');
  for (const code of stash.socketed.map((child) => child.code)) {
    if (!Object.hasOwn(text.bundle.socketables, code)) notes.push(`No stats are known for the socket filler "${code}".`);
  }
  if (base !== undefined && (base.ancestors.includes('bowq') || base.ancestors.includes('xboq')))
    notes.push("The quiver's quantity is not shown.");
  if ((item.crafts?.length ?? 0) > 0) notes.push('Enhancements are not included in these numbers.');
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

/** The planned item's tooltip as a plain view model (see `PlannedItemView`). */
export function renderPlannedItem(item: PlannedItem, data: PlannerTextData): PlannedItemView {
  const text = textDataFor(data.itemText);
  const base = findBase(data, item.base);
  const affixes = resolvedAffixes(item, data);
  const stash = plannedToStashItem(item, data);
  const baseName = base?.name ?? item.base;
  const defense = baseDefense(item, base, stash.stats);
  const runeword = runewordView(item, base, data, stash, text);
  // a rune without a materials.json row (Ko, r19, in ESR 3.3.04) is named by the runeword's recipe
  const recipeNames = new Map(
    runeword === null ? [] : rowRunes({ codes: runeword.codes }).map((code, i) => [code, runeword.runeNames[i] ?? code])
  );
  const fillerName = (code: string) => data.materials.find((entry) => entry.code === code)?.name ?? recipeNames.get(code) ?? code;

  return {
    name: displayName(item, stash, baseName, data.itemText),
    baseName,
    quality: item.q,
    ethereal: stash.ethereal,
    sockets: stash.sockets ?? 0,
    baseDefense: defense?.value ?? null,
    defenseFromEnhanced: defense?.fromEnhanced ?? false,
    requiredLevel: requiredLevel(stash, text),
    base: baseText(stash, text).lines,
    stats: statLines(stash.stats, text),
    textMods: affixes.flatMap((affix) =>
      affix.mods.flatMap((mod) => (mod.text === undefined || BASE_LINE_PROPS.has(mod.prop) ? [] : [mod.text]))
    ),
    runeword,
    socketed: stash.socketed.map((child) => ({
      code: child.code,
      name: fillerName(child.code),
      lines: statLines(socketStats(child, stash, text), text),
    })),
    outdated: item.affixes.filter((planned) => resolvePlannedAffix(planned, data.affixes) === undefined).map((planned) => planned.name),
    notes: notesOf(item, base, affixes, stash, text, data),
  };
}

/**
 * The lines one affix mod gives at a roll, for the crafter's roll rows ("+18% Enhanced Defense"): its saved stats
 * through the stash renderer, else the mod's own text ("Socketed (3)"); [] for a mod with neither.
 */
export function modRollLines(mod: AffixMod, roll: number | undefined, itemText: ItemTextBundle): string[] {
  const stats = modStats(mod, roll);
  if (stats.length > 0) return statLines(stats, textDataFor(itemText));
  return mod.text === undefined ? [] : [mod.text];
}
