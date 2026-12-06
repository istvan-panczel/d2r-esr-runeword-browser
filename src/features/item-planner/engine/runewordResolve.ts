/**
 * Which runewords.json runeword a planned item's stored runeword (`PlannedItem.rw`) refers to. Without path aliases and
 * with `.ts` imports, so the user-data scan (scripts/lib/userData/resolve.ts, run by Node) can import it;
 * plannerRuneword.ts re-exports everything here.
 */
import type { TxtRuneword } from '../../game-data/engine/schema.ts';
import { isJewelCode, JEWEL_BASE_CODES } from './plannerJewels.ts';

export { isJewelCode };

/** The rune codes of a row in recipe order (its jewel codes left out) */
export function rowRunes(row: { readonly codes: readonly string[] }): string[] {
  return row.codes.filter((code) => !isJewelCode(code));
}

/** The jewel codes of a row in recipe order (`jew` / `mjw`; ESR lists them before the runes) */
export function rowJewels(row: { readonly codes: readonly string[] }): string[] {
  return row.codes.filter(isJewelCode);
}

/**
 * What fills a runeword's jewel sockets, in jewel socket order: a planned jewel's base code, or null for a filler that
 * fits any jewel socket (a build's named filler: a unique jewel, free text). The Item Planner passes its planned jewels'
 * bases (`socketedJewelBases`), a build's runeword ref its `socketed` mapped so (builds/utils/socketJewels.ts).
 */
export type JewelSocketFill = string | null;

/**
 * Whether jewel socket fills fit a row's jewel sockets: the n-th one is of the row's n-th jewel code (null fits any),
 * and there are no more of them than the row has jewel sockets (empty jewel sockets fit any row).
 */
export function jewelsFitRow(row: { readonly codes: readonly string[] }, jewels: readonly JewelSocketFill[]): boolean {
  const wanted = rowJewels(row);
  return jewels.length <= wanted.length && jewels.every((code, i) => code === null || code === wanted[i]);
}

/**
 * The jewel bases (`jew`, `mjw`, in JEWEL_BASE_CODES order) the n-th jewel socket (`position`) takes among `rows` (the
 * rows of one recipe that fit the item), with the other fills where they are: that socket's code in the rows whose other
 * jewel sockets take the other fills; when they fit no row, that socket's code in any row; empty when no row has that
 * many jewel sockets. The one rule of the planner's jewel dialog and the build editor's jewel sockets.
 */
export function rowJewelChoices(
  rows: readonly { readonly codes: readonly string[] }[],
  jewels: readonly JewelSocketFill[],
  position: number
): string[] {
  const deep = rows.filter((row) => position < rowJewels(row).length);
  const matching = deep.filter((row) =>
    jewelsFitRow(
      row,
      jewels.map((code, i) => (i === position ? null : code))
    )
  );
  const codes = new Set((matching.length > 0 ? matching : deep).map((row) => rowJewels(row)[position]));
  return JEWEL_BASE_CODES.filter((code) => codes.has(code));
}

/**
 * The row that applies among the rows that fit the item's base, sockets and runes (file order): the first whose jewel
 * sockets take the planned jewels, else the first (a jewel of the wrong kind is a problem of the item, not another row).
 * Without planned jewels that is the first row, as before jewels were planned.
 */
export function rowForJewels<Row extends { readonly codes: readonly string[] }>(
  rows: readonly Row[],
  jewels: readonly JewelSocketFill[]
): Row | undefined {
  return rows.find((row) => jewelsFitRow(row, jewels)) ?? rows.at(0);
}

export const sameRunes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((code, i) => code === b[i]);

/**
 * The runeword a stored one is (`PlannedRuneword` key and name; the model is not imported: it uses path aliases): the same key with the same name; otherwise (ESR moved the key) the only runeword with
 * that name that has a row with these runes; otherwise undefined (outdated).
 */
export function resolvePlannedRuneword<R extends Pick<TxtRuneword, 'key' | 'name' | 'rows'>>(
  rw: { readonly key: string; readonly name: string },
  runes: readonly string[],
  runewords: readonly R[]
): R | undefined {
  const byKey = runewords.find((runeword) => runeword.key === rw.key);
  if (byKey !== undefined && byKey.name === rw.name) return byKey;
  const byName = runewords.filter((runeword) => runeword.name === rw.name && runeword.rows.some((row) => sameRunes(rowRunes(row), runes)));
  return byName.length === 1 ? byName[0] : undefined;
}
