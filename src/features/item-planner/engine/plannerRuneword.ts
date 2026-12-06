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
 * Jewels: ESR rows with jewel sockets list the jewels first (`jew` / `mjw` before the runes). The item's `socketed` holds
 * the runes from socket 1 on (setRuneword) and then the planned jewels of the recipe's jewel sockets (the last sockets);
 * the runes are read from `socketed` without its planned jewels (socketedFillers). Among the rows that fit the base,
 * the sockets and the runes, the one that applies is the first whose jewel codes take the planned jewels in order
 * (runewordResolve.ts `rowForJewels`: the n-th planned jewel is of the row's n-th jewel code), else the first: rows
 * that differ only by jewel kind (Jewel `jew` / Mythical Jewel `mjw`, every order of them) have the same mods in ESR
 * 3.3.04, so the jewels decide which kind each jewel socket takes, not the stats.
 */
import { fitsItemTypes } from '@/features/game-data/engine/bestBase';
import type { AffixMod, BaseItem, TxtRuneword, TxtRunewordRow } from '@/features/game-data/engine/schema';
import type { StashStat } from '@/features/stash/parser/types';
import type { PlannedItem, PlannedRuneword } from '../model/plannedItem';
import { clampRoll, modRange, modStats } from './plannerStats';
import { isJewelCode, jewelsFitRow, resolvePlannedRuneword, rowForJewels, rowJewels, rowRunes, sameRunes } from './runewordResolve';
import { JEWEL_BASE_CODES, socketedFillers, socketedJewelBases } from './plannerJewels';

/** Rune codes: r01…r99 (runes.txt ingredient codes of the rune item type) */
const RUNE_CODE = /^r\d{2}$/;

export { isJewelCode, jewelsFitRow, resolvePlannedRuneword, rowJewels, rowRunes } from './runewordResolve';

/** A row with an ingredient that is no rune and no jewel (a gem, skull or crystal): the perk excludes it. */
export function isGemRow(row: Pick<TxtRunewordRow, 'codes'>): boolean {
  return row.codes.some((code) => !isJewelCode(code) && !RUNE_CODE.test(code));
}

/** The rows of `runeword` without gems that fit the base with these sockets and runes, in file order */
function fittingRows(
  runeword: Pick<TxtRuneword, 'rows'>,
  base: Pick<BaseItem, 'ancestors'>,
  sockets: number,
  runes: readonly string[]
): TxtRunewordRow[] {
  return runeword.rows.filter(
    (row) => !isGemRow(row) && row.sockets === sockets && fitsItemTypes(base, row) && sameRunes(rowRunes(row), runes)
  );
}

/**
 * The row of `runeword` that applies: of the rows without gems that fit the base with these sockets and runes (file
 * order), the first whose jewel sockets take the planned jewels (`jewels`: their base codes in socket order), else the
 * first.
 */
export function runewordRowFor(
  runeword: Pick<TxtRuneword, 'rows'>,
  base: Pick<BaseItem, 'ancestors'>,
  sockets: number,
  runes: readonly string[],
  jewels: readonly string[] = []
): TxtRunewordRow | undefined {
  return rowForJewels(fittingRows(runeword, base, sockets, runes), jewels);
}

/**
 * The jewel bases the n-th jewel socket of the item's runeword takes (`position`: 0 for the first jewel socket), with
 * the item's other planned jewels where they are: the n-th jewel codes of the fitting rows whose other jewel sockets take
 * those jewels (both kinds where the recipe has a Jewel and a Mythical Jewel row). Empty when the runeword has no such
 * jewel socket. When the other jewels fit no row (a loaded item), the n-th jewel codes of every fitting row.
 */
export function runewordJewelChoices(
  runeword: Pick<TxtRuneword, 'rows'>,
  base: Pick<BaseItem, 'ancestors'>,
  sockets: number,
  runes: readonly string[],
  jewels: readonly string[],
  position: number
): string[] {
  const rows = fittingRows(runeword, base, sockets, runes).filter((row) => position < rowJewels(row).length);
  const others = (row: TxtRunewordRow) =>
    jewelsFitRow(
      row,
      jewels.map((code, i) => (i === position ? (rowJewels(row)[i] ?? code) : code))
    );
  const matching = rows.filter(others);
  const codes = new Set((matching.length > 0 ? matching : rows).map((row) => rowJewels(row)[position]));
  return JEWEL_BASE_CODES.filter((code) => codes.has(code));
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
  // the runes: the socket fillers in socket order (planned jewels are no runes: a jewel socket never decides the row)
  const runes = socketedFillers(item.socketed);
  const runeword = resolvePlannedRuneword(rw, runes, runewords);
  if (runeword === undefined) return { status: 'outdated', rw };
  const row = base === undefined ? undefined : runewordRowFor(runeword, base, item.sockets ?? 0, runes, socketedJewelBases(item.socketed));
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

/** The jewel sockets of the item's runeword: how many the row has, and which jewel bases each takes */
export interface RunewordJewelSockets {
  /** The row's jewel sockets (the item's last sockets, after the runes) */
  readonly count: number;
  /**
   * The jewel bases (`jew`, `mjw`) the n-th jewel socket takes with the item's other planned jewels as they are, for the
   * filled jewel sockets and the first empty one (`runewordJewelChoices`)
   */
  readonly choices: readonly (readonly string[])[];
}

/** The jewel sockets of the item's runeword; null without a runeword that applies (`ok`) or when its row has none. */
export function runewordJewelSockets(
  item: Pick<PlannedItem, 'rw' | 'sockets' | 'socketed'>,
  base: Pick<BaseItem, 'ancestors'> | undefined,
  runewords: readonly TxtRuneword[]
): RunewordJewelSockets | null {
  const state = runewordState(item, base, runewords);
  if (state.status !== 'ok' || base === undefined) return null;
  const count = rowJewels(state.row).length;
  if (count === 0) return null;
  const runes = socketedFillers(item.socketed);
  const jewels = socketedJewelBases(item.socketed);
  const choices = Array.from({ length: Math.min(count, jewels.length + 1) }, (_, position) =>
    runewordJewelChoices(state.runeword, base, item.sockets ?? 0, runes, jewels, position)
  );
  return { count, choices };
}
