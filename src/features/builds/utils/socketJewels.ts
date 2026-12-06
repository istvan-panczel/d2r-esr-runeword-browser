/**
 * Planned jewels among the socket fillers of a unique, mythical, set or runeword ref (`SocketFiller`): their quick name
 * without the planner bundles, a pasted jewel code in the filler picker, and which jewel bases a runeword's jewel
 * sockets take (its recipe rows name `jew` or `mjw` for each jewel socket). See builds-feature-docs/FEATURE-BUILD-SHARING.md
 * ("Socket fillers").
 */
import type { TxtRunewordRow } from '@/features/game-data/engine/schema';
import { decodePlannedItem } from '@/features/item-planner/engine/plannerCode';
import { JEWEL_BASE_CODES, isJewelCode } from '@/features/item-planner/engine/plannerJewels';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { codeErrorText } from '@/features/item-planner/engine/plannerPreview';
import { plannerActions, reducePlanner } from '@/features/item-planner/engine/plannerReducer';
import { asPlannedJewel, type PlannedJewel } from '@/features/item-planner/model/plannedItem';
import { isPlannedJewelFiller, type SocketFiller } from '../buildData';
import { looksLikeItemCode, quickPlannedName } from './plannedPicker';

/** The jewel bases' names (bases.json `jew`, `mjw`), for texts that need them without the bundles */
export const JEWEL_BASE_NAMES: Readonly<Record<string, string>> = { jew: 'Jewel', mjw: 'Mythical Jewel' };

const jewelBaseName = (code: string) => JEWEL_BASE_NAMES[code] ?? code;

/** A planned jewel's name without the planner bundles: rare = its own name, else the base name; magic = prefix + base + suffix */
export function jewelQuickName(jewel: PlannedJewel): string {
  return quickPlannedName(jewel, JEWEL_BASE_NAMES[jewel.base]);
}

/** A filler's label for chips, aria labels and counts: the name, or a planned jewel's quick name */
export function fillerLabel(filler: SocketFiller): string {
  return isPlannedJewelFiller(filler) ? jewelQuickName(filler) : filler;
}

/** What the filler picker says for a pasted code that holds another item than a jewel */
export const NOT_A_JEWEL_CODE_TEXT = 'This code holds an item, not a jewel: only a jewel goes in a socket.';

export type PastedJewelOffer =
  { readonly kind: 'none' } | { readonly kind: 'error'; readonly text: string } | { readonly kind: 'jewel'; readonly jewel: PlannedJewel };

/**
 * What the filler picker offers for its search text: a decoded planned jewel, the decode error for a code attempt (the
 * slot picker's texts), "not a jewel" for another item, the bases this socket takes for a jewel of another base, or
 * nothing (plain search text).
 */
export function pastedJewelOffer(text: string, baseCodes: readonly string[] = JEWEL_BASE_CODES): PastedJewelOffer {
  if (!looksLikeItemCode(text)) return { kind: 'none' };
  const result = decodePlannedItem(text);
  if (!result.ok) return { kind: 'error', text: codeErrorText(result.reason) };
  const jewel = asPlannedJewel(result.item);
  if (jewel === undefined) return { kind: 'error', text: NOT_A_JEWEL_CODE_TEXT };
  if (!baseCodes.includes(jewel.base))
    return {
      kind: 'error',
      text: `This socket takes a ${baseCodes.map(jewelBaseName).join(' or ')}; the code holds a ${jewelBaseName(jewel.base)}.`,
    };
  return { kind: 'jewel', jewel };
}

/**
 * A pasted or picked jewel with its stored affix ids made current (the planner's load action), when the planner data
 * is there; as it is otherwise (or when the load does not give a jewel back).
 */
export function currentJewel(jewel: PlannedJewel, data: PlannerTextData | null): PlannedJewel {
  if (data === null) return jewel;
  const loaded = reducePlanner(null, plannerActions.load(jewel), { ...data, runewords: data.runewords ?? [] });
  return asPlannedJewel(loaded) ?? jewel;
}

/** The jewel codes of a recipe row's jewel sockets, in recipe order (`jew` / `mjw`) */
const rowJewels = (row: Pick<TxtRunewordRow, 'codes'>): string[] => row.codes.filter(isJewelCode);

/**
 * Whether the fillers fit a row's jewel sockets, socket by socket: no more fillers than the row has jewel sockets, and a
 * planned jewel on the base the row names for its socket; a name (a unique jewel, free text) fits any jewel socket.
 * `skip`: a socket left out of the check (the one being filled).
 */
function fitsRow(fillers: readonly SocketFiller[], row: Pick<TxtRunewordRow, 'codes'>, skip?: number): boolean {
  const jewels = rowJewels(row);
  return (
    fillers.length <= jewels.length &&
    fillers.every((filler, socket) => socket === skip || !isPlannedJewelFiller(filler) || filler.base === jewels[socket])
  );
}

/**
 * The jewel bases a planned jewel may have in a runeword's jewel socket `index` (the next free one when adding, or the
 * one being replaced): the base that socket has in the rows the other fillers fit ("any matching jewel": Jewel for a
 * `jew` row, Mythical Jewel for an `mjw` row), in JEWEL_BASE_CODES order. When the other fillers fit no row, the bases
 * of that socket in any row; both jewel bases when no row is known (the recipe is not matched, the bundles did not load)
 * or none has that many jewel sockets.
 */
export function runewordJewelBases(
  rows: readonly Pick<TxtRunewordRow, 'codes'>[],
  fillers: readonly SocketFiller[],
  index: number
): readonly string[] {
  const deep = rows.filter((row) => rowJewels(row).length > index);
  const fitting = deep.filter((row) => fitsRow(fillers, row, index));
  const codes = new Set((fitting.length > 0 ? fitting : deep).map((row) => rowJewels(row)[index]));
  const bases = JEWEL_BASE_CODES.filter((code) => codes.has(code));
  return bases.length > 0 ? bases : JEWEL_BASE_CODES;
}

/**
 * What is wrong with a runeword's planned jewels: null when no row is known, the fillers hold no planned jewel, or some
 * row takes them socket by socket; else one sentence naming what the rows take ("Jewel, Mythical Jewel or Mythical
 * Jewel, Jewel").
 */
export function runewordJewelProblem(
  runeword: string,
  rows: readonly Pick<TxtRunewordRow, 'codes'>[],
  fillers: readonly SocketFiller[]
): string | null {
  if (rows.length === 0 || !fillers.some(isPlannedJewelFiller)) return null;
  if (rows.some((row) => fitsRow(fillers, row))) return null;
  const options = [...new Set(rows.map((row) => rowJewels(row).map(jewelBaseName).join(', ')).filter((text) => text !== ''))];
  const takes = options.length === 0 ? 'no jewel' : options.join(' or ');
  return `These jewels fit no recipe of ${runeword} socket by socket: its jewel sockets take ${takes}`;
}
