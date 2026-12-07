/** Small view helpers of the planned item preview (the numbers themselves are plannerItemText.ts). */
import type { Affix, BaseItem } from '@/features/game-data/engine/schema';
import type { PlannedItem } from '../model/plannedItem';
import { resolvePlannedAffix } from './plannerStats';
import { isJewelEntry } from './plannerJewels';
import type { DecodeFailure } from './plannerCode';
import type { PlannerAction } from './plannerReducer';
import { transformKindWord } from './plannerTransform';

/** The planned jewels in the item's sockets */
const jewelCount = (item: Pick<PlannedItem, 'socketed'>) => (item.socketed ?? []).filter(isJewelEntry).length;

/** The picked affixes that no longer resolve, with their index in `item.affixes` (for a remove button). */
export function outdatedAffixes(item: Pick<PlannedItem, 'affixes'>, affixes: readonly Affix[]): { index: number; name: string }[] {
  return item.affixes.flatMap((planned, index) =>
    resolvePlannedAffix(planned, affixes) === undefined ? [{ index, name: planned.name === '' ? '(unnamed)' : planned.name }] : []
  );
}

/** What the paste field says when a code does not load (decodePlannedItem's reasons). */
export function codeErrorText(reason: DecodeFailure): string {
  switch (reason) {
    case 'format':
      return 'This is not an item code. A code starts with ESRI1-; a link to the Item Planner works too.';
    case 'damaged':
      return 'This item code cannot be read: it may be cut off or mistyped. Copy the whole code again.';
    case 'newer':
      return 'This code comes from a newer version of the site. Reload the page and try again.';
    case 'invalid':
      return 'The code reads, but the item in it is not valid. It may be damaged or cut short.';
  }
}

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** " (the planned jewel was removed too)" when the runeword's sockets held planned jewels */
const jewelsToo = (before: Pick<PlannedItem, 'socketed'>) => {
  const jewels = jewelCount(before);
  if (jewels === 0) return '';
  return jewels === 1 ? ' (the planned jewel was removed too)' : ` (the ${String(jewels)} planned jewels were removed too)`;
};

/**
 * What a base change removed (the reducer's setBase keeps what still fits): the affixes that cannot roll on the new base,
 * socket fillers past its limit, a lower socket count, a transform it does not take, the enhancements. Null when nothing
 * was removed.
 */
export function baseChangeMessage(before: PlannedItem, after: PlannedItem, baseName: string): string | null {
  const parts: string[] = [];
  const affixes = before.affixes.length - after.affixes.length;
  if (affixes > 0) parts.push(`${count(affixes, 'affix', 'affixes')} that cannot roll on it`);
  const sockets = before.sockets ?? 0;
  const newSockets = after.sockets ?? 0;
  const jewels = jewelCount(before) - jewelCount(after);
  const fillers = (before.socketed?.length ?? 0) - (after.socketed?.length ?? 0) - jewels;
  if (newSockets < sockets) {
    const what = [
      ...(fillers > 0 ? [count(fillers, 'socket filler', 'socket fillers')] : []),
      ...(jewels > 0 ? [count(jewels, 'planned jewel', 'planned jewels')] : []),
    ];
    const lost = what.length > 0 ? ` with ${what.join(' and ')}` : '';
    parts.push(`${count(sockets - newSockets, 'socket', 'sockets')} past its limit${lost}`);
  }
  if (before.rolledAs !== undefined && after.rolledAs === undefined)
    parts.push('the transform (the affixes were rolled on a base it cannot be turned into)');
  const lostCrafts = (before.crafts?.length ?? 0) - (after.crafts?.length ?? 0);
  if (lostCrafts > 0 && (after.crafts?.length ?? 0) === 0) parts.push('the enhancements (they depend on the item type)');
  // a sanctification kept (jewels, rings and amulets take the same outcomes), the others removed
  else if (lostCrafts > 0)
    parts.push(`${count(lostCrafts, 'enhancement', 'enhancements')} (they depend on the item type; the sanctification stays)`);
  if (before.rw !== undefined && after.rw === undefined)
    parts.push(
      `the runeword ${before.rw.name} (it cannot be made in it; the sockets are empty now${jewelCount(before) > 0 ? ', its planned jewels too' : ''})`
    );
  if (parts.length === 0) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
  return `Changed the base to ${baseName}: removed ${list}.`;
}

/**
 * What a quality or item level change did to the item's runeword (the reducer removes a runeword no row of which fits
 * any more and empties the sockets); null when the runeword is still there or there was none.
 */
export function runewordRemovedMessage(before: PlannedItem, after: PlannedItem): string | null {
  if (before.rw === undefined || after.rw !== undefined) return null;
  const name = before.rw.name;
  const empty = `The sockets are empty now${jewelsToo(before)}.`;
  if (after.q !== 'magic') return `Removed the runeword ${name}: a runeword can be made in a magic item only. ${empty}`;
  if (after.ilvl !== before.ilvl)
    return `Removed the runeword ${name}: the base cannot have its ${count(before.sockets ?? 0, 'socket', 'sockets')} at item level ${String(after.ilvl)}. ${empty}`;
  return `Removed the runeword ${name}. ${empty}`;
}

/** What an action took out of the sockets: planned jewels and other socket fillers (runes, gems) counted apart */
export function socketLoss(before: PlannedItem, after: PlannedItem): { jewels: number; fillers: number } {
  const fillers = (item: PlannedItem) => (item.socketed ?? []).filter((entry) => typeof entry === 'string').length;
  return { jewels: Math.max(0, jewelCount(before) - jewelCount(after)), fillers: Math.max(0, fillers(before) - fillers(after)) };
}

/** "2 planned jewels and 1 socket filler" */
const lossText = (loss: { jewels: number; fillers: number }) =>
  [
    ...(loss.jewels > 0 ? [count(loss.jewels, 'planned jewel', 'planned jewels')] : []),
    ...(loss.fillers > 0 ? [count(loss.fillers, 'socket filler', 'socket fillers')] : []),
  ].join(' and ');

const socketsText = (sockets: number) => (sockets === 0 ? 'no sockets' : count(sockets, 'socket', 'sockets'));

/**
 * The actions whose socket losses only this message reports: a base change (baseChangeMessage), a runeword picked or
 * removed (runewordJewelsMessage, runewordRemovedMessage) and the socket's own Remove / replace are said elsewhere or are
 * what the user asked for.
 */
const LOSS_ACTIONS: ReadonlySet<PlannerAction['type']> = new Set([
  'setSockets',
  'setItemLevel',
  'setQuality',
  'addAffix',
  'replaceAffix',
  'removeAffix',
  'setRoll',
  'toggleExtra',
]);

/**
 * What an action removed from the sockets, by its cause: a lower socket count ("Lowered the sockets to 1: removed 2
 * planned jewels and 1 socket filler."), an item level whose socket limit is lower (a runeword that stays, on a shorter
 * recipe, is named), a Socketed affix that sets fewer sockets. Null when nothing was removed, for the actions another
 * message covers (see LOSS_ACTIONS) and when the runeword was removed (runewordRemovedMessage says it all).
 */
export function socketLossMessage(before: PlannedItem, after: PlannedItem, action: PlannerAction): string | null {
  if (!LOSS_ACTIONS.has(action.type)) return null;
  if (before.rw !== undefined && after.rw === undefined) return null;
  const loss = socketLoss(before, after);
  if (loss.jewels + loss.fillers === 0) return null;
  const sockets = after.sockets ?? 0;
  const what = lossText(loss);
  switch (action.type) {
    case 'setSockets':
      return `Lowered the sockets to ${String(sockets)}: removed ${what}.`;
    case 'setItemLevel': {
      const stays = after.rw === undefined ? '' : ` The runeword ${after.rw.name} stays, on its ${String(sockets)}-socket recipe.`;
      return `At item level ${String(after.ilvl)} the base takes at most ${socketsText(sockets)}: removed ${what}.${stays}`;
    }
    case 'addAffix':
    case 'replaceAffix':
    case 'setRoll':
      return `The Socketed affix sets ${socketsText(sockets)}: removed ${what}.`;
    default:
      return `Removed ${what} from the sockets.`;
  }
}

/**
 * The question before an explicit click removes planned jewels (a lower socket count, a Socketed affix of fewer
 * sockets): a crafted jewel exists only in its socket and the page has no undo. Null when the action removes no planned
 * jewel or is not such a click.
 */
export function socketLossConfirm(
  before: PlannedItem,
  after: PlannedItem,
  action: PlannerAction
): { title: string; description: string; confirm: string } | null {
  if (action.type !== 'setSockets' && action.type !== 'addAffix' && action.type !== 'replaceAffix') return null;
  const loss = socketLoss(before, after);
  if (loss.jewels === 0) return null;
  const what = lossText(loss);
  const cause =
    action.type === 'setSockets'
      ? `Lowering the sockets to ${String(after.sockets ?? 0)} removes ${what}.`
      : `This Socketed affix sets ${socketsText(after.sockets ?? 0)}: it removes ${what}.`;
  return {
    title: loss.jewels === 1 ? 'Remove a planned jewel?' : 'Remove planned jewels?',
    description: `${cause} A planned jewel is kept only in its socket: to keep a copy, open it with Edit and save it to “My items” first.`,
    confirm: loss.jewels === 1 ? 'Remove the jewel' : 'Remove the jewels',
  };
}

/**
 * What picking a runeword did to the item's planned jewels: they go into the recipe's jewel sockets when a row of it
 * takes them all, else they are removed (the reducer's setRuneword). Null when none was removed.
 */
export function runewordJewelsMessage(before: PlannedItem, after: PlannedItem): string | null {
  const lost = jewelCount(before) - jewelCount(after);
  if (lost <= 0 || after.rw === undefined) return null;
  return `Removed ${lost === 1 ? 'the planned jewel' : `the ${String(lost)} planned jewels`}: the recipe of ${after.rw.name} has no jewel sockets of their kind for ${lost === 1 ? 'it' : 'them'}.`;
}

/**
 * What a change of "affixes rolled as" (the reducer's setRolledAs, a transformed item) removed: the affixes that cannot
 * roll on the new affix base ("Affixes rolled as a belt: removed 2 affixes that cannot roll on a belt.") and, when the
 * item is no longer transformed, the enhancements made as another type that now add nothing (`stopped`, builds
 * craftsStoppedFitting / stoppedFittingText); null when nothing changed for either.
 */
export function rolledAsChangeMessage(
  before: PlannedItem,
  after: PlannedItem,
  affixBase: Pick<BaseItem, 'ancestors' | 'name'>,
  stopped?: string
): string | null {
  const removed = before.affixes.length - after.affixes.length;
  if (removed <= 0 && stopped === undefined) return null;
  const word = transformKindWord(affixBase) ?? affixBase.name;
  const head = after.rolledAs === undefined ? 'Not transformed' : `Affixes rolled as ${word}`;
  const affixes = removed > 0 ? `removed ${count(removed, 'affix', 'affixes')} that cannot roll on ${word}.` : undefined;
  return `${head}: ${[affixes, stopped].filter((part) => part !== undefined).join(' ')}`;
}

/**
 * Said when a switch to magic ended a transform: the transform recipes take no magic items, the affixes the magic
 * quality kept (`kept`, the reducer's magicAffixes) that cannot roll on the item's own base (`ownBase`) were removed,
 * and the enhancements made as another type now add nothing (`stopped`); null when no transform ended
 */
export function transformEndedMessage(
  before: PlannedItem,
  after: PlannedItem,
  kept: number,
  ownBase: Pick<BaseItem, 'ancestors' | 'name'>,
  stopped?: string
): string | null {
  if (before.rolledAs === undefined || after.rolledAs !== undefined || after.q !== 'magic') return null;
  const removed = kept - after.affixes.length;
  const word = transformKindWord(ownBase) ?? ownBase.name;
  return [
    'Not transformed any more: the transform recipes take rare, set, crafted and unique items, not magic ones.',
    ...(removed > 0 ? [`Removed ${count(removed, 'affix', 'affixes')} that cannot roll on ${word}.`] : []),
    ...(stopped === undefined ? [] : [stopped]),
  ].join(' ');
}
