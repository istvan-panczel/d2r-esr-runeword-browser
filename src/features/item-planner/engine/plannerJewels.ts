/**
 * Jewels in the planner. No imports, so the model, runewordResolve.ts and the user-data scan
 * (scripts/lib/userData/resolve.ts, run by Node) can all import it.
 *
 * - A jewel is a planned item of its own on a jewel base: bases.json `jew` (Jewel) and `mjw` (Mythical Jewel, qlvl 100),
 *   both of type `jewl` (`plannerJewels.data.test.ts` pins that these are all the bases under `jewl`). It has no
 *   ethereal, base defence, sockets, runeword, extra-affix perk or gear slot; a rare one has at most 4 affixes, at most 3
 *   prefixes and 3 suffixes (plannerLegality.ts `slotLimits`).
 * - A planned item's sockets (`PlannedItem.socketed`) hold socket filler codes (runes, gems: strings) and planned jewels
 *   (objects: a `PlannedJewel`, one level deep). The helpers below read the two apart without the model's types.
 */

/** The jewel bases (bases.json codes of type `jewl`) */
export const JEWEL_BASE_CODES: readonly string[] = ['jew', 'mjw'];

/** itemtypes.txt `jewl` (Jewel): the type of every jewel base */
export const JEWEL_TYPE = 'jewl';

/** A jewel base code (`jew`, `mjw`): a runeword recipe's jewel ingredient, a planned jewel's base */
export const isJewelCode = (code: string): boolean => JEWEL_BASE_CODES.includes(code);

/** A jewel base: its types include Jewel (`jewl`) */
export function isJewelBase(base: { readonly ancestors: readonly string[] }): boolean {
  return base.ancestors.includes(JEWEL_TYPE);
}

/** A socket entry that is a planned jewel (an object), not a filler code (a string) */
export function isJewelEntry<J extends object>(entry: string | J): entry is J {
  return typeof entry !== 'string';
}

/** The socket filler codes of a socket list in socket order, planned jewels left out (a runeword's runes are read so) */
export function socketedFillers(socketed: readonly (string | object)[] | undefined): string[] {
  return (socketed ?? []).filter((entry): entry is string => typeof entry === 'string');
}

/** The code of a socket entry: the filler's code, or the planned jewel's base code */
export function socketEntryCode(entry: string | { readonly base: string }): string {
  return typeof entry === 'string' ? entry : entry.base;
}
