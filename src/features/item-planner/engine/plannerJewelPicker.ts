/**
 * The jewel picker of a socket (components/PlannedJewelDialog.tsx): which saved items are jewels the socket takes, and
 * what a pasted code or link offers. Mirrors the build slot picker's planned items (builds/utils/plannedPicker.ts).
 */
import { looksLikeItemCode } from '@/features/builds/utils/plannedPicker';
import { asPlannedJewel, type PlannedItem, type PlannedJewel } from '../model/plannedItem';
import type { PlannerLibraryEntry } from '../store/plannerLibrary';
import { decodePlannedItem } from './plannerCode';
import { isJewelCode, JEWEL_BASE_CODES, jewelBaseName } from './plannerJewels';
import { codeErrorText } from './plannerPreview';

/** "a Jewel", "a Jewel or a Mythical Jewel": the jewel bases a socket takes, in words */
export function jewelKindsText(baseCodes: readonly string[]): string {
  return baseCodes.map((code) => `a ${jewelBaseName(code)}`).join(' or ');
}

export interface JewelLibraryMatches {
  /** The saved jewels of an allowed base whose label or name contains the query (case ignored; empty matches all) */
  readonly entries: readonly PlannerLibraryEntry[];
  /** Saved jewels matching the query that are of another jewel base than the socket takes */
  readonly otherKind: number;
}

/** The saved items for the picker's "My items": jewels only, of the allowed bases, searched by label and name. */
export function jewelLibraryMatches(
  entries: readonly PlannerLibraryEntry[],
  query: string,
  baseCodes: readonly string[],
  nameOf: (item: PlannedItem) => string
): JewelLibraryMatches {
  const q = query.trim().toLowerCase();
  const jewels = entries.filter(
    (entry) =>
      isJewelCode(entry.item.base) && (q === '' || entry.label.toLowerCase().includes(q) || nameOf(entry.item).toLowerCase().includes(q))
  );
  const allowed = jewels.filter((entry) => baseCodes.includes(entry.item.base));
  return { entries: allowed, otherKind: jewels.length - allowed.length };
}

export type PastedJewel =
  { readonly kind: 'none' } | { readonly kind: 'error'; readonly text: string } | { readonly kind: 'jewel'; readonly jewel: PlannedJewel };

/**
 * What a socket's jewel picker offers for its search text (this dialog's and the build editor's filler search): nothing
 * unless it reads as a code attempt (`ESRI…` or an `item=` link); the decode error (codeErrorText); a clear message for
 * an item that is not a jewel (named with `baseName` when given) or not of a base the socket takes; else the jewel.
 */
export function pastedJewel(
  text: string,
  baseCodes: readonly string[] = JEWEL_BASE_CODES,
  baseName: (code: string) => string | undefined = () => undefined
): PastedJewel {
  if (!looksLikeItemCode(text)) return { kind: 'none' };
  const result = decodePlannedItem(text);
  if (!result.ok) return { kind: 'error', text: codeErrorText(result.reason) };
  const { base } = result.item;
  if (!isJewelCode(base))
    return {
      kind: 'error',
      text: `This code holds a planned ${baseName(base) ?? 'item'}, not a jewel: only a jewel goes in this socket.`,
    };
  if (!baseCodes.includes(base))
    return { kind: 'error', text: `This code holds ${jewelKindsText([base])}; this socket takes ${jewelKindsText(baseCodes)}.` };
  const jewel = asPlannedJewel(result.item);
  return jewel === undefined ? { kind: 'error', text: codeErrorText('invalid') } : { kind: 'jewel', jewel };
}
