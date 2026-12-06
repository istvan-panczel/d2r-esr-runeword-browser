/**
 * Which runewords.json runeword a planned item's stored runeword (`PlannedItem.rw`) refers to. Without path aliases and
 * with `.ts` imports, so the user-data scan (scripts/lib/userData/resolve.ts, run by Node) can import it;
 * plannerRuneword.ts re-exports everything here.
 */
import type { TxtRuneword } from '../../game-data/engine/schema.ts';
import { isJewelCode } from './plannerJewels.ts';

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
 * Whether planned jewels (their base codes, in socket order) fit a row's jewel sockets: the n-th planned jewel is of the
 * row's n-th jewel code, and there are no more jewels than the row has jewel sockets (empty jewel sockets fit any row).
 */
export function jewelsFitRow(row: { readonly codes: readonly string[] }, jewels: readonly string[]): boolean {
  const wanted = rowJewels(row);
  return jewels.length <= wanted.length && jewels.every((code, i) => code === wanted[i]);
}

/**
 * The row that applies among the rows that fit the item's base, sockets and runes (file order): the first whose jewel
 * sockets take the planned jewels, else the first (a jewel of the wrong kind is a problem of the item, not another row).
 * Without planned jewels that is the first row, as before jewels were planned.
 */
export function rowForJewels<Row extends { readonly codes: readonly string[] }>(
  rows: readonly Row[],
  jewels: readonly string[]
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
