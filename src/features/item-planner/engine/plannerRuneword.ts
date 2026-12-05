/**
 * Runewords in magic items: the Archaeologist perk Power Overwhelming (ESR's d2rloader config
 * `celestialrayone.archaeology.toml`, `[magic_runewords]`): "The character can make runewords in magic items exactly
 * as in normal and superior ones ... The item keeps its magic modifiers and gains the runeword's", with
 * `exclude_ingredient_types = ["gem"]`: a recipe with a gem (any gem, skull or crystal of the gem types) is left out,
 * so gemwords and the mixed rune + gem helm recipes cannot be made in a magic item. Magic only (not rare).
 *
 * A planned item stores the runeword's key, name and rolls (`PlannedRuneword`); its runes are the item's socket fillers
 * and its socket count the item's. The ROW of the runeword (runes.txt has several rows per key: item types, rune
 * variants, jewel sockets) is the first row in file order that fits the base's item types (`fitsItemTypes`) with the
 * item's socket count and runes: the order the game's runeword check reads runes.txt in (assumed, not verified).
 *
 * Jewels: ESR rows with jewel sockets list the jewels first (`jew` / `mjw` before the runes). The planner does not plan
 * jewels yet: such a row's jewel sockets stay empty and the UI says so.
 */
import { fitsItemTypes } from '@/features/game-data/engine/bestBase';
import type { AffixMod, BaseItem, TxtRuneword, TxtRunewordRow } from '@/features/game-data/engine/schema';
import type { StashStat } from '@/features/stash/parser/types';
import type { PlannedItem, PlannedRuneword } from '../model/plannedItem';
import { clampRoll, modRange, modStats } from './plannerStats';

const JEWEL_CODES: ReadonlySet<string> = new Set(['jew', 'mjw']);
/** Rune codes: r01…r99 (runes.txt ingredient codes of the rune item type) */
const RUNE_CODE = /^r\d{2}$/;

export const isJewelCode = (code: string) => JEWEL_CODES.has(code);

/** The rune codes of a row in recipe order (its jewel codes left out) */
export function rowRunes(row: { readonly codes: readonly string[] }): string[] {
  return row.codes.filter((code) => !isJewelCode(code));
}

/** A row with an ingredient that is no rune and no jewel (a gem, skull or crystal): the perk excludes it. */
export function isGemRow(row: Pick<TxtRunewordRow, 'codes'>): boolean {
  return row.codes.some((code) => !isJewelCode(code) && !RUNE_CODE.test(code));
}

const sameRunes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((code, i) => code === b[i]);

/**
 * The runeword a stored one is: the same key with the same name; otherwise (ESR moved the key) the only runeword with
 * that name that has a row with these runes; otherwise undefined (outdated).
 */
export function resolvePlannedRuneword(
  rw: Pick<PlannedRuneword, 'key' | 'name'>,
  runes: readonly string[],
  runewords: readonly TxtRuneword[]
): TxtRuneword | undefined {
  const byKey = runewords.find((runeword) => runeword.key === rw.key);
  if (byKey !== undefined && byKey.name === rw.name) return byKey;
  const byName = runewords.filter((runeword) => runeword.name === rw.name && runeword.rows.some((row) => sameRunes(rowRunes(row), runes)));
  return byName.length === 1 ? byName[0] : undefined;
}

/** The row of `runeword` that applies: the first (file order) without gems that fits the base with these sockets and runes. */
export function runewordRowFor(
  runeword: Pick<TxtRuneword, 'rows'>,
  base: Pick<BaseItem, 'ancestors'>,
  sockets: number,
  runes: readonly string[]
): TxtRunewordRow | undefined {
  return runeword.rows.find(
    (row) => !isGemRow(row) && row.sockets === sockets && fitsItemTypes(base, row) && sameRunes(rowRunes(row), runes)
  );
}

/** Why a runeword row cannot be made in the item */
export type RunewordBlock = 'type' | 'sockets' | 'socketed-affix';

/** The item's socket facts a runeword row is checked against */
export interface RunewordSocketContext {
  /** The base's socket limit at the item level */
  readonly cap: number;
  /** The count a Socketed affix sets (capped); null without one */
  readonly fromAffix: number | null;
}

/**
 * The reasons `row` cannot be made in the item: not for the base's item type, more sockets than the base can have at
 * the item level, or a Socketed affix that sets another count. Empty when it can.
 */
export function runewordRowReasons(
  base: Pick<BaseItem, 'ancestors'>,
  row: TxtRunewordRow,
  sockets: RunewordSocketContext
): RunewordBlock[] {
  const reasons: RunewordBlock[] = [];
  if (!fitsItemTypes(base, row)) reasons.push('type');
  if (row.sockets > sockets.cap) reasons.push('sockets');
  else if (sockets.fromAffix !== null && sockets.fromAffix !== row.sockets) reasons.push('socketed-affix');
  return reasons;
}

export interface RunewordBlockTextContext extends RunewordSocketContext {
  readonly base: Pick<BaseItem, 'name'>;
  readonly ilvl: number;
  readonly row: Pick<TxtRunewordRow, 'sockets'>;
}

export const plural = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

/** Short plain text for one reason a runeword cannot be made in the item. */
export function runewordBlockText(block: RunewordBlock, ctx: RunewordBlockTextContext): string {
  switch (block) {
    case 'type':
      return 'Cannot be made in this item type';
    case 'sockets':
      return `Needs ${plural(ctx.row.sockets, 'socket')}: ${ctx.base.name} has at most ${String(ctx.cap)} at item level ${String(ctx.ilvl)}`;
    case 'socketed-affix':
      return `Needs ${plural(ctx.row.sockets, 'socket')}: the Socketed affix sets ${String(ctx.fromAffix ?? 0)}`;
  }
}

/** The runeword of an item as the rules see it */
export type RunewordState =
  | { readonly status: 'none' }
  /** The stored runeword is not in the game data (or its name now belongs to several runewords with these runes) */
  | { readonly status: 'outdated'; readonly rw: PlannedRuneword }
  /** In the data, but no row fits the item as it is (item type, socket count or runes); `rows` = its rows without gems */
  | { readonly status: 'unfit'; readonly rw: PlannedRuneword; readonly runeword: TxtRuneword; readonly rows: readonly TxtRunewordRow[] }
  | { readonly status: 'ok'; readonly rw: PlannedRuneword; readonly runeword: TxtRuneword; readonly row: TxtRunewordRow };

/** The item's runeword resolved against the data and its base (`base` undefined: unknown base, nothing fits). */
export function runewordState(
  item: Pick<PlannedItem, 'rw' | 'sockets' | 'socketed'>,
  base: Pick<BaseItem, 'ancestors'> | undefined,
  runewords: readonly TxtRuneword[]
): RunewordState {
  const rw = item.rw;
  if (rw === undefined) return { status: 'none' };
  const runes = item.socketed ?? [];
  const runeword = resolvePlannedRuneword(rw, runes, runewords);
  if (runeword === undefined) return { status: 'outdated', rw };
  const row = base === undefined ? undefined : runewordRowFor(runeword, base, item.sockets ?? 0, runes);
  if (row === undefined) return { status: 'unfit', rw, runeword, rows: runeword.rows.filter((entry) => !isGemRow(entry)) };
  return { status: 'ok', rw, runeword, row };
}

/** A stored runeword for a row: `rolls` realigned with the row's mods (clamped; `mod.max` where none is stored). */
export function plannedRunewordFor(
  runeword: Pick<TxtRuneword, 'key' | 'name'>,
  row: TxtRunewordRow,
  rolls: readonly number[] = []
): PlannedRuneword {
  const mods = row.mods ?? [];
  return { key: runeword.key, name: runeword.name, rolls: mods.map((mod, i) => clampRoll(mod, rolls[i] ?? mod.max)) };
}

/** The saved stats of a runeword row at its rolls, sorted by stat id and param like a save stores them. */
export function runewordStats(row: Pick<TxtRunewordRow, 'mods'>, rolls: readonly number[]): StashStat[] {
  const stats = (row.mods ?? []).flatMap((mod, i) => modStats(mod, rolls[i]));
  return stats.sort((a, b) => a.id - b.id || a.param - b.param);
}

/** The rolls of `rw` that are outside their mod's range, as "roll R is outside its range (L to H)" texts. */
export function runewordRollProblems(rw: PlannedRuneword, mods: readonly AffixMod[]): string[] {
  return mods.flatMap((mod, i) => {
    const range = modRange(mod);
    const roll = rw.rolls[i] ?? mod.max;
    if (range === null || (roll >= range[0] && roll <= range[1])) return [];
    return [`roll ${String(roll)} is outside its range (${String(range[0])} to ${String(range[1])})`];
  });
}
