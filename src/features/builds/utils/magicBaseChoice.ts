/**
 * The build editor's magic runeword base (`RunewordItemRef.magicBase`: the runeword is made in a planned MAGIC item,
 * the Archaeologist perk Power Overwhelming): setting and removing it on the ref, the item a new one starts as, whether
 * the runeword can have one, and what makes the combination impossible (the Item Planner's own socket rule).
 */
import type { BaseItem, TxtRunewordRow } from '@/features/game-data/engine/schema';
import { affixSocketCount, baseThresholds } from '@/features/item-planner/engine/plannerLegality';
import { plannerActions, reducePlanner, type PlannerRules } from '@/features/item-planner/engine/plannerReducer';
import { isGemRow, plural } from '@/features/item-planner/engine/plannerRuneword';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { magicBaseForBuild, type RunewordItemRef } from '../buildData';

/** The runeword ref with `magicBase` set (the last key; without crafts or a runeword of its own), or removed. */
export function withMagicBase(ref: RunewordItemRef, item: PlannedItem | undefined): RunewordItemRef {
  const { magicBase: _previous, ...rest } = ref;
  return item === undefined ? rest : { ...rest, magicBase: magicBaseForBuild(item) };
}

/**
 * The toast after a base change dropped the magic base (`withBase` keeps it only on the same base code); null when
 * nothing was dropped.
 */
export function magicBaseRemovedMessage(before: RunewordItemRef, after: RunewordItemRef): string | null {
  if (before.magicBase === undefined || after.magicBase !== undefined) return null;
  const was = before.base === undefined ? '' : ` (a magic ${before.base.name})`;
  const reason =
    after.base === undefined ? 'a magic item needs the runeword’s base' : `the base is now ${after.base.name}, plan it again on that base`;
  return `Removed the magic item ${before.name} was made in${was}: ${reason}.`;
}

/**
 * Whether the runeword can be made in a magic item: `no-base` until a base is chosen (the magic item is planned on it),
 * `gem` when every recipe row for the base has a gem (the perk excludes gem ingredients), else `ok`. `rows` are the
 * runeword's runes.txt rows for the chosen base (empty when the recipe is not matched to the game files: then `ok`).
 */
export function magicBaseOffer(
  ref: Pick<RunewordItemRef, 'base'>,
  rows: readonly Pick<TxtRunewordRow, 'codes'>[]
): 'no-base' | 'gem' | 'ok' {
  if (ref.base === undefined) return 'no-base';
  return rows.length > 0 && rows.every(isGemRow) ? 'gem' : 'ok';
}

/** A new magic base: a magic item on the base code at the planner's defaults; null when the code is not a planner base. */
export function newMagicBase(code: string, rules: PlannerRules): PlannedItem | null {
  const item = reducePlanner(null, plannerActions.setBase(code), rules);
  if (item === null || item.q === 'magic') return item;
  const magic = reducePlanner(item, plannerActions.setQuality('magic'), rules);
  return magic?.q === 'magic' ? magic : null;
}

/** "3 sockets", "2, 3 or 4 sockets" */
function socketCountsText(counts: readonly number[]): string {
  const last = counts.at(-1) ?? 0;
  if (counts.length <= 1) return plural(last, 'socket');
  return `${counts.slice(0, -1).join(', ')} or ${String(last)} sockets`;
}

/**
 * What makes the magic base impossible for the runeword, as sentences (empty when nothing does): a Socketed affix
 * that sets another socket count than every recipe row for the base has (the planner's `runeword-sockets` rule).
 * Only rune rows count (gem rows cannot be made in a magic item); nothing is checked when the rows are unknown.
 */
export function magicBaseProblems(
  item: PlannedItem,
  base: BaseItem | undefined,
  rows: readonly Pick<TxtRunewordRow, 'codes' | 'sockets'>[],
  rules: Pick<PlannerRules, 'affixes' | 'types'>,
  runewordName: string
): string[] {
  const counts = [...new Set(rows.filter((row) => !isGemRow(row)).map((row) => row.sockets))].sort((a, b) => a - b);
  if (base === undefined || counts.length === 0) return [];
  const fromAffix = affixSocketCount(item, base, rules.affixes, baseThresholds(base, rules.types));
  if (fromAffix === null || counts.includes(fromAffix)) return [];
  return [
    `The Socketed affix sets ${plural(fromAffix, 'socket')}, but ${runewordName} needs ${socketCountsText(counts)}: the runeword cannot be made in this item`,
  ];
}
