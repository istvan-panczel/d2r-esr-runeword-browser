/**
 * A saved magic or rare item as an Item Planner item (docs/features/CHARACTER-SAVE.md "Start a build from a save"):
 * its base, quality, item level, ethereal flag, base defence, sockets and socket fillers, its affixes and the rolls read
 * back from the item's real stat values.
 *
 * Rolls: a mod's roll comes from a ranged stat whose other writers are fixed entries or rolls already read (res-all is
 * read off the fire resist when a res-cold mod shares the cold one). A stat that several mods roll into and no other
 * stat tells apart is split in affix order, each mod taking as much as its range allows while the later ones keep at
 * least their minimum: any split gives the same summed lines, but the single rolls are an estimate. A value outside
 * what the affixes can roll is clamped, with a note.
 *
 * The item's own stats also hold what is not from its affixes (corruption, anointment, forging, Dragon Stones, melds,
 * a class base's random skills, a nameless technical automod). Those are left out, never guessed as enhancements: one
 * note says the item has other bonuses when any of them shows a line. An enhancement's bonus to a stat an affix rolls
 * cannot be told apart from the roll when the sum is within the affix's range: when the item carries an enhancement's
 * marker stat (`enhancementMarks`) and a rolled stat, the rolls are flagged as estimated with a note.
 *
 * The ground truth is plannerItemText.fixture.integration.test.ts: the simple real items rebuilt here render exactly
 * like the stash engine's text of the real item.
 */
import type { Affix, BaseItem, ItemTextBundle } from '@/features/game-data/engine/schema';
import {
  asPlannedItem,
  asPlannedJewel,
  PLANNED_ILVL_MAX,
  PLANNED_ILVL_MIN,
  PLANNED_NAME_MAX_LENGTH,
  PLANNED_SOCKETS_MAX,
  type PlannedItem,
  type PlannedSocketEntry,
} from '@/features/item-planner/model/plannedItem';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { isJewelCode } from '@/features/item-planner/engine/plannerJewels';
import { canBeEthereal, extraAffixPerk, isPlannerBase, itemProblems } from '@/features/item-planner/engine/plannerLegality';
import { QUIVER_SOCKETS, SOCKETED_QUIVER_BASES } from '@/features/item-planner/engine/plannerSockets';
import { affixSignature, affixStats, isRollableMod } from '@/features/item-planner/engine/plannerStats';
import { statLines } from '@/features/stash/engine/items/itemText';
import { createTextData, foldSecondary, type TextData } from '@/features/stash/engine/items/textData';
import type { StashItem, StashStat } from '@/features/stash/parser/types';
import { rolledAsFromSave } from './rolledAsFromSave';

export interface PlannedFromSave {
  readonly item: PlannedItem;
  /** Some roll was split between mods that roll into the same stat: the summed lines are right, the single rolls may not be */
  readonly estimated: boolean;
  /** Plain sentences: values outside the affixes' ranges, left-out bonuses and socket fillers, planner rules the item breaks */
  readonly notes: readonly string[];
}

/** itemstatcost `item_armor_percent` (Enhanced Defense): the planner then uses the base's maximum + 1 itself */
const ARMOR_PERCENT = 16;
/** item_charged_skill: its value's low byte (charges left) goes down with use */
const CHARGED = 204;
/** Most lines the "other bonuses" note lists */
const EXTRA_LINES_SHOWN = 3;

const textDataCache = new WeakMap<ItemTextBundle, TextData>();

function textDataFor(bundle: ItemTextBundle): TextData {
  let data = textDataCache.get(bundle);
  if (data === undefined) textDataCache.set(bundle, (data = createTextData(bundle)));
  return data;
}

const statKey = (id: number, param: number) => `${String(id)}|${String(param)}`;

/**
 * The marker stats the enhancements leave on an item (itemstatcost names, from itemtext.json): `item_corrupted`,
 * `item_anointed`, the forgings' `item_craftflag` / `item_craftflag2`, the meld counter `item_meldflag` and the
 * D-stoning / meld cap stats (`*_cap`), each with what it says about the item
 */
const MARKS: readonly [RegExp, string][] = [
  [/^item_corrupted$/, 'corrupted'],
  [/^item_anointed$/, 'anointed'],
  [/^item_craftflag2?$/, 'forged'],
  [/^item_meldflag$|_cap$/, 'D-stoned or melded'],
];

/** What the item's marker stats say was done to it ("corrupted", "forged" …), in a fixed order, each once */
export function enhancementMarks(stats: readonly StashStat[], bundle: ItemTextBundle): string[] {
  const names = stats.flatMap((stat) => bundle.stats[stat.id]?.stat ?? []);
  return MARKS.flatMap(([pattern, mark]) => (names.some((name) => pattern.test(name)) ? [mark] : []));
}

interface ResolvedAffixes {
  readonly affixes: readonly Affix[];
  /** A nameless automagic row (quivers' `noconsume`, weapons' tinkering points): not in affixes.json, its stats are extra */
  readonly technicalAutomod: boolean;
}

/** The item's affixes as affixes.json rows (prefixes, suffixes, automod); null when one does not resolve */
function resolveAffixes(item: StashItem, data: PlannerTextData): ResolvedAffixes | null {
  const byKey = new Map(data.affixes.map((affix) => [`${affix.kind}${String(affix.id)}`, affix]));
  const keys = [
    ...item.prefixIds.filter((id) => id > 0).map((id) => `p${String(id - 1)}`),
    ...item.suffixIds.filter((id) => id > 0).map((id) => `s${String(id - 1)}`),
  ];
  const affixes: Affix[] = [];
  for (const key of keys) {
    const affix = byKey.get(key);
    if (affix === undefined) return null;
    affixes.push(affix);
  }
  let technicalAutomod = false;
  if (item.autoAffixId !== null && item.autoAffixId > 0) {
    const automod = byKey.get(`a${String(item.autoAffixId - 1)}`);
    if (automod !== undefined) affixes.push(automod);
    else if ((data.itemText.autoAffixes[item.autoAffixId] ?? null) === null) technicalAutomod = true;
    else return null;
  }
  return { affixes, technicalAutomod };
}

/** One saved-stat entry of one mod: `at` is "affix.mod" */
interface Writer {
  readonly at: string;
  readonly lo: number;
  readonly hi: number;
}

interface Rolls {
  readonly rolls: ReadonlyMap<string, number>;
  readonly estimated: boolean;
}

/** The rolls of every rollable mod by "affix.mod", read back from the real values (see the header) */
function readRolls(affixes: readonly Affix[], real: ReadonlyMap<string, number>): Rolls {
  const writers = new Map<string, Writer[]>();
  const rollable: { at: string; keys: string[]; lo: number; hi: number }[] = [];
  affixes.forEach((affix, a) => {
    affix.mods.forEach((mod, m) => {
      const at = `${String(a)}.${String(m)}`;
      const keys: string[] = [];
      for (const [id, param, min, max] of mod.stats ?? []) {
        const key = statKey(id, param);
        writers.set(key, [...(writers.get(key) ?? []), { at, lo: Math.min(min, max), hi: Math.max(min, max) }]);
        if (min !== max) keys.push(key);
      }
      if (isRollableMod(mod)) rollable.push({ at, keys, lo: Math.min(mod.min, mod.max), hi: Math.max(mod.min, mod.max) });
    });
  });
  const rolls = new Map<string, number>();
  const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));
  // The value of a writer when known: a fixed entry, or a roll read already
  const known = (writer: Writer) => (writer.lo === writer.hi ? writer.lo : rolls.get(writer.at));

  // Exact: a stat whose other writers are all known gives the roll
  for (let progress = true; progress;) {
    progress = false;
    for (const { at, keys, lo, hi } of rollable) {
      if (rolls.has(at)) continue;
      for (const key of keys) {
        const value = real.get(key);
        const others = (writers.get(key) ?? []).filter((writer) => writer.at !== at).map(known);
        if (value === undefined || others.some((other) => other === undefined)) continue;
        rolls.set(at, clamp(value - others.reduce<number>((sum, other) => sum + (other ?? 0), 0), lo, hi));
        progress = true;
        break;
      }
    }
  }

  // Estimated: split a shared stat in affix order, each writer up to its range, the later ones keeping their minimum
  let estimated = false;
  for (const { at, keys, lo, hi } of rollable) {
    if (rolls.has(at)) continue;
    const key = keys.at(0);
    const value = key === undefined ? undefined : real.get(key);
    if (key === undefined || value === undefined) {
      // the stat is not on the item at all: the summed check below adds the note
      rolls.set(at, hi);
      continue;
    }
    estimated = true;
    const list = writers.get(key) ?? [];
    let left = value;
    for (const [i, writer] of list.entries()) {
      const later = list.slice(i + 1).reduce((sum, next) => sum + (known(next) ?? next.lo), 0);
      const share = known(writer) ?? clamp(left - later, writer.lo, writer.hi);
      if (writer.at === at) rolls.set(at, clamp(share, lo, hi));
      left -= share;
    }
  }
  return { rolls, estimated };
}

const affixLabel = (affix: Affix) => (affix.name === '' ? 'The automatic affix' : affix.name);

/** The base defence that the planner turns into the saved one (× 1.5 floored when ethereal); undefined when none does */
function baseDefenceOf(item: StashItem, base: BaseItem): number | undefined {
  if (base.def === null || item.defense === null) return undefined;
  const [low, high] = base.def;
  for (let value = low; value <= high; value++) {
    if (Math.floor(item.ethereal ? value * 1.5 : value) === item.defense) return value;
  }
  return undefined;
}

/** The rare name as the stash shows it ("Havoc Finger"); undefined when the name table has neither half */
function rareNameOf(item: StashItem, bundle: ItemTextBundle): string | undefined {
  if (item.rareNameIds === null) return undefined;
  const name = item.rareNameIds
    .map((id) => (id > 0 ? (bundle.rareNames[id] ?? null) : null))
    .filter((part): part is string => part !== null && part !== '')
    .join(' ');
  return name === '' ? undefined : name.slice(0, PLANNED_NAME_MAX_LENGTH);
}

/**
 * The planned item of a saved magic or rare item on a planner base; null for any other item (crafted, tempered,
 * unique …, a base the planner does not cover) and when a prefix, suffix or named automod is not in affixes.json (an
 * item without one of its affixes would be wrong). Jewels are planner bases: a saved magic or rare jewel becomes a
 * planned jewel (asPlannedJewel accepts the result). `anyBase` drops the planner-base check (the ground-truth test
 * rebuilds charms too, which render the same way; their planned item then has an `itemProblems` note).
 */
export function plannedFromSave(
  item: StashItem,
  data: PlannerTextData,
  options: { readonly anyBase?: boolean } = {}
): PlannedFromSave | null {
  if (item.quality !== 'magic' && item.quality !== 'rare') return null;
  // A socketed quiver (aq0 / cq0, not in bases.json) is planned on Arrows / Bolts with its one socket
  const quiverBase = SOCKETED_QUIVER_BASES[item.code];
  const baseCode = quiverBase ?? item.code;
  const base = data.bases.find((entry) => entry.code === baseCode);
  if (base === undefined || (options.anyBase !== true && !isPlannerBase(base, data.types))) return null;
  const resolved = resolveAffixes(item, data);
  if (resolved === null) return null;
  const { affixes } = resolved;

  const real = new Map<string, number>();
  for (const { id, param, value } of foldSecondary(item.stats)) real.set(statKey(id, param), (real.get(statKey(id, param)) ?? 0) + value);
  const read = readRolls(affixes, real);
  const { rolls } = read;
  const notes: string[] = [];
  // An enhancement may have added to a rolled stat: its bonus is then inside the roll read (never split off)
  const marks = enhancementMarks(item.stats, data.itemText);
  const rolledOnItem = affixes.some((affix) =>
    affix.mods.some(
      (mod) => isRollableMod(mod) && (mod.stats ?? []).some(([id, param, min, max]) => min !== max && real.has(statKey(id, param)))
    )
  );
  const enhancedRolls = marks.length > 0 && rolledOnItem;
  const estimated = read.estimated || enhancedRolls;
  if (enhancedRolls)
    notes.push(
      `This item is ${marks.join(', ')}: a rolled value may already include an enhancement's bonus, so the rolls are estimates (check them before adding the enhancements on the slot)`
    );

  // What the affixes give at the rolls read, against the real values
  const planned = affixes.map((affix, a) => ({
    k: affix.kind,
    id: affix.id,
    name: affix.name,
    sig: affixSignature(affix, data.affixes),
    rolls: affix.mods.map((mod, m) => rolls.get(`${String(a)}.${String(m)}`) ?? mod.max),
  }));
  const predicted = new Map<string, { value: number; ranged: boolean; from: Set<string> }>();
  affixes.forEach((affix, a) => {
    const rollsOf = planned[a]?.rolls ?? [];
    affix.mods.forEach((mod, m) => {
      const ranged = isRollableMod(mod);
      for (const stat of affixStats({ mods: [mod] }, [rollsOf[m] ?? mod.max])) {
        const key = statKey(stat.id, stat.param);
        const entry = predicted.get(key) ?? { value: 0, ranged: false, from: new Set<string>() };
        entry.value += stat.value;
        entry.ranged ||= ranged;
        entry.from.add(affixLabel(affix));
        predicted.set(key, entry);
      }
    });
  });
  // Not from the affixes: stats they do not write, and what a fixed stat has beyond its value (charges used aside)
  const extras: StashStat[] = [];
  // One note per affix (enhanced damage writes two stats from one roll)
  const rangeNotes = new Set<string>();
  for (const [key, entry] of predicted) {
    const value = real.get(key);
    if (value === entry.value) continue;
    const [id = 0, param = 0] = key.split('|').map(Number);
    if (!entry.ranged) {
      if (value !== undefined && id !== CHARGED) extras.push({ id, param, value: value - entry.value });
      continue;
    }
    const from = [...entry.from].join(' + ');
    rangeNotes.add(
      value === undefined
        ? `${from}: a rolled bonus is missing on the item; set to its highest roll`
        : `${from}: the item has ${String(value)}, which the affix cannot roll; set to ${String(entry.value)}`
    );
  }
  notes.push(...rangeNotes);
  for (const [key, value] of real) {
    if (predicted.has(key)) continue;
    const [id = 0, param = 0] = key.split('|').map(Number);
    extras.push({ id, param, value });
  }
  const extraLines = statLines(
    extras.sort((a, b) => a.id - b.id || a.param - b.param),
    textDataFor(data.itemText)
  );
  if (extraLines.length > 0) {
    const shown = extraLines.slice(0, EXTRA_LINES_SHOWN).join(', ');
    const more = extraLines.length > EXTRA_LINES_SHOWN ? ` and ${String(extraLines.length - EXTRA_LINES_SHOWN)} more` : '';
    notes.push(`This item has other bonuses that were not imported (${shown}${more}); add them as enhancements on the slot`);
  }

  // Sockets, in socket order without gaps (a planned item's fillers fill the first sockets): known socket fillers by
  // code, a magic or rare jewel as a planned jewel (this same conversion, its notes and estimated rolls carried over
  // with its socket named); anything else (a unique jewel, a jewel whose affixes do not resolve) is not imported and
  // the entries after it move up a socket. A socketed quiver (aq0 / cq0) has its one socket on Arrows / Bolts.
  const sockets = quiverBase !== undefined ? QUIVER_SOCKETS : Math.min(item.sockets ?? 0, PLANNED_SOCKETS_MAX);
  const isFiller = (code: string) => Object.hasOwn(data.itemText.socketables, code);
  /** A child as a planned jewel (with its notes), or null when it is no magic or rare jewel that converts */
  const toJewel = (child: StashItem) => {
    const result = isJewelCode(child.code) ? plannedFromSave(child, data) : null;
    const jewel = result === null ? undefined : asPlannedJewel(result.item);
    return result === null || jewel === undefined ? null : { ...result, jewel };
  };
  const converted = item.socketed.map((child) => (isFiller(child.code) ? null : toJewel(child)));
  const importable = item.socketed.map((child, socket) => isFiller(child.code) || converted[socket] !== null);
  const socketed: PlannedSocketEntry[] = [];
  let jewelEstimated = false;
  item.socketed.forEach((child, socket) => {
    if (isFiller(child.code)) {
      socketed.push(child.code);
      return;
    }
    const jewel = converted[socket];
    if (jewel !== null) {
      socketed.push(jewel.jewel);
      jewelEstimated ||= jewel.estimated;
      // named by its socket in the planned item (as itemProblems names it), the same as the save's unless a socket before
      // it was not imported
      for (const note of jewel.notes) notes.push(`Socket ${String(socketed.length)}, jewel: ${note}`);
      return;
    }
    const what = isJewelCode(child.code) ? 'the jewel' : 'this item';
    const later = importable.slice(socket + 1).some(Boolean);
    notes.push(
      `Socket ${String(socket + 1)}: only gems, runes, other socket fillers and magic or rare jewels can be planned, so ${what} is not imported${later ? '; the others follow in order' : ''}`
    );
  });

  // With Enhanced Defense from an affix the planner uses the base's maximum + 1 (the game's rule), so no base defence
  // is stored; an enhancement's Enhanced Defense (corruption …) leaves the base defence as saved (plannerItemText.ts
  // `baseDefense` reads the affixes only)
  const enhanced = [...predicted].some(([key, entry]) => key.startsWith(`${String(ARMOR_PERCENT)}|`) && entry.value !== 0);
  const def = enhanced ? undefined : baseDefenceOf(item, base);
  if (!enhanced && base.def !== null && item.defense !== null && def === undefined)
    notes.push(`The defence of ${String(item.defense)} does not come from a base defence the planner can pick`);

  const prefixes = affixes.filter((affix) => affix.kind === 'p').length;
  const suffixes = affixes.filter((affix) => affix.kind === 's').length;
  const limit = item.quality === 'magic' ? 1 : 3;
  const name = item.quality === 'rare' ? rareNameOf(item, data.itemText) : undefined;

  const result = asPlannedItem({
    v: 1,
    base: baseCode,
    q: item.quality,
    ilvl: Math.min(PLANNED_ILVL_MAX, Math.max(PLANNED_ILVL_MIN, item.level ?? PLANNED_ILVL_MAX)),
    ...(item.ethereal && canBeEthereal(base) ? { eth: true } : {}),
    ...(def !== undefined ? { def } : {}),
    affixes: planned,
    // the extra-affix perk only where it applies (never on a jewel, which asPlannedItem would reject with it)
    ...((prefixes > limit || suffixes > limit) && extraAffixPerk(base) !== null ? { extra: true } : {}),
    sockets,
    socketed: socketed.slice(0, sockets),
    ...(name !== undefined ? { name } : {}),
  });
  if (result === undefined) return null;
  // A rare glove, belt or boot whose affixes only fit one counterpart: read as transformed (inferred from the affixes
  // only, see rolledAsFromSave; the planned jewels in the sockets stay as they are)
  const transform = rolledAsFromSave(result, base, data);
  const imported = transform.rolledAs === undefined ? result : { ...result, rolledAs: transform.rolledAs };
  if (transform.note !== undefined) notes.push(transform.note);
  // One check of the whole item, `data` as the enhancement data: its `bases` give the rolled-as base and let
  // itemProblems check the planned jewels in the sockets too ("Socket 2, jewel: …"; no crafts are imported, so no
  // enhancement is checked). A jewel's own problems are already among its socket's notes, worded the same: not repeated.
  const problems = itemProblems(imported, base, data.affixes, data.types, undefined, data);
  notes.push(...problems.filter((problem) => !notes.includes(problem)));
  return { item: imported, estimated: estimated || jewelEstimated, notes };
}
