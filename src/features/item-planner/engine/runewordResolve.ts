/**
 * Which runewords.json runeword a planned item's stored runeword (`PlannedItem.rw`) refers to. Without path aliases and
 * with `.ts` imports, so the user-data scan (scripts/lib/userData/resolve.ts, run by Node) can import it;
 * plannerRuneword.ts re-exports everything here.
 */
import type { TxtRuneword } from '../../game-data/engine/schema.ts';

const JEWEL_CODES: ReadonlySet<string> = new Set(['jew', 'mjw']);

export const isJewelCode = (code: string) => JEWEL_CODES.has(code);

/** The rune codes of a row in recipe order (its jewel codes left out) */
export function rowRunes(row: { readonly codes: readonly string[] }): string[] {
  return row.codes.filter((code) => !isJewelCode(code));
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
