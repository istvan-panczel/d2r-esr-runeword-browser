/**
 * Planned jewels among the socket fillers of a unique, mythical, set or runeword ref (`SocketFiller`): their quick name
 * without the planner bundles, and which jewel bases a runeword's jewel sockets take (the Item Planner's rules on the
 * recipe rows; a pasted jewel code is the planner's `pastedJewel`). See builds-feature-docs/FEATURE-BUILD-SHARING.md
 * ("Socket fillers").
 */
import type { TxtRunewordRow } from '@/features/game-data/engine/schema';
import { JEWEL_BASE_CODES, JEWEL_BASE_NAMES, jewelBaseName } from '@/features/item-planner/engine/plannerJewels';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { plannerActions, reducePlanner } from '@/features/item-planner/engine/plannerReducer';
import { jewelsFitRow, rowJewelChoices, rowJewels, type JewelSocketFill } from '@/features/item-planner/engine/runewordResolve';
import { asPlannedJewel, type PlannedJewel } from '@/features/item-planner/model/plannedItem';
import { isPlannedJewelFiller, type SocketFiller } from '../buildData';
import { quickPlannedName } from './plannedPicker';

/** A planned jewel's name without the planner bundles: rare = its own name, else the base name; magic = prefix + base + suffix */
export function jewelQuickName(jewel: PlannedJewel): string {
  return quickPlannedName(jewel, JEWEL_BASE_NAMES[jewel.base]);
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

/**
 * A runeword ref's fillers (its jewel sockets, in recipe jewel order) as the planner's jewel socket fills: a planned
 * jewel's base code, null for a name (a unique jewel, free text), which fits any jewel socket.
 */
const jewelFills = (fillers: readonly SocketFiller[]): JewelSocketFill[] =>
  fillers.map((filler) => (isPlannedJewelFiller(filler) ? filler.base : null));

/**
 * The jewel bases a planned jewel may have in a runeword's jewel socket `index` (the next free one when adding, or the
 * one being replaced): the Item Planner's rule (runewordResolve.ts `rowJewelChoices`: that socket's code in the rows the
 * other fillers fit, else in any row). Both jewel bases when no row is known (the recipe is not matched, the bundles did
 * not load) or none has that many jewel sockets.
 */
export function runewordJewelBases(
  rows: readonly Pick<TxtRunewordRow, 'codes'>[],
  fillers: readonly SocketFiller[],
  index: number
): readonly string[] {
  const bases = rowJewelChoices(rows, jewelFills(fillers), index);
  return bases.length > 0 ? bases : JEWEL_BASE_CODES;
}

/**
 * What is wrong with a runeword's planned jewels: null when no row is known, the fillers hold no planned jewel, or some
 * row takes them socket by socket (the planner's `jewelsFitRow`); else one sentence naming what the rows take ("Jewel,
 * Mythical Jewel or Mythical Jewel, Jewel").
 */
export function runewordJewelProblem(
  runeword: string,
  rows: readonly Pick<TxtRunewordRow, 'codes'>[],
  fillers: readonly SocketFiller[]
): string | null {
  if (rows.length === 0 || !fillers.some(isPlannedJewelFiller)) return null;
  const fills = jewelFills(fillers);
  if (rows.some((row) => jewelsFitRow(row, fills))) return null;
  const options = [...new Set(rows.map((row) => rowJewels(row).map(jewelBaseName).join(', ')).filter((text) => text !== ''))];
  const takes = options.length === 0 ? 'no jewel' : options.join(' or ');
  return `These jewels fit no recipe of ${runeword} socket by socket: its jewel sockets take ${takes}`;
}

/**
 * What the build editor's socket filler picker offers besides the matching names for what is typed: "Add a jewel…"
 * while the search is empty or reads as a jewel ("jew", "a jewel", "jewels", "add a jew"), and the typed text as a custom name only
 * when it does not (a custom "jewel" filler above or instead of the jewel dialog helps nobody).
 */
export function fillerQueryOffers(query: string): { readonly addJewel: boolean; readonly custom: boolean } {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const word = q.replace(/^add ?/, '').replace(/^a /, '');
  const jewelQuery = (word.length >= 3 && 'jewels'.startsWith(word)) || (q.length >= 3 && 'add a jewel'.startsWith(q));
  return { addJewel: q === '' || jewelQuery, custom: q !== '' && !jewelQuery };
}
