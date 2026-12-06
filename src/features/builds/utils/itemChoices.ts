import {
  supportsSocketed,
  type ItemRef,
  type RunewordBaseChoice,
  type RunewordItemRef,
  type SocketableItemRef,
  type SocketFiller,
} from '../buildData';

/** A runeword's `magicBase` moved back to the last key (where builds store it) after another key was set. */
function magicBaseLast<T extends SocketableItemRef>(item: T): T {
  if (item.type !== 'runeword' || item.magicBase === undefined) return item;
  const { magicBase, ...rest } = item;
  return { ...rest, magicBase } as T;
}

/** The ref with `socketed` set to the fillers, or removed when there are none (no empty arrays are stored). */
export function withSocketed<T extends SocketableItemRef>(item: T, socketed: readonly SocketFiller[]): T {
  const { socketed: _previous, ...rest } = item;
  return magicBaseLast((socketed.length > 0 ? { ...rest, socketed } : rest) as T);
}

/**
 * The runeword ref with `base` set, or removed when undefined. A `magicBase` (planned on a base) stays only while the
 * base code is the same; otherwise it is removed too (the validator would drop it: `asMagicBase`).
 */
export function withBase(item: RunewordItemRef, base: RunewordBaseChoice | undefined): RunewordItemRef {
  const { base: _previous, magicBase, ...rest } = item;
  if (base === undefined) return rest;
  return magicBase !== undefined && magicBase.base === base.code ? { ...rest, base, magicBase } : { ...rest, base };
}

/** The ref's socket fillers, names and planned jewels ([] for refs that cannot carry them). */
export function socketedOf(item: ItemRef): readonly SocketFiller[] {
  return supportsSocketed(item) ? (item.socketed ?? []) : [];
}

/** Whether a ref carries any author choice (a runeword base or socket fillers). */
export function hasItemChoices(item: ItemRef): boolean {
  return (item.type === 'runeword' && item.base !== undefined) || socketedOf(item).length > 0;
}
