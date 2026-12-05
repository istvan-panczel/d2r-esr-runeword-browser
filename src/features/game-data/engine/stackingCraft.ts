/**
 * The stats a stacking craft (D-stoning, gem melding; crafting.json) adds to an item after N uses, from the cubemain
 * rows the generator wrote per slot family (`StackingCraftStep.rows` → `CraftingBundle.stackingRows`).
 *
 * Like the cube, each use takes the first row (cubemain order) that fits the item and whose condition holds; a blocker
 * row (`stop`) or no row at all ends the craft, and the uses past that point do nothing (no bonus, no level
 * requirement). The conditions read cap / counter stats that only these crafts raise (`raises`: the `*-cap` mods,
 * `meldflag`) or, once, a stat the rows write themselves (the Void Shard + Stamina Potion half-point toggle
 * `passive_ele_mastery_half`, counted from the rows' own `stats`), so the state starts at zero on a fresh item. Several crafts on one item can share a cap stat (Forging
 * Hammer + Key and Blackmoor + Key both raise the strength cap of armor; every gem meld raises the one meld counter):
 * pass the `caps` one call returns to the next call for the same item, in the order the crafts were applied.
 */
import type { BaseItem, StackingCondition, StackingCraftRow, StackingCraftStep } from './schema.ts';

/** The item the craft is applied to; without it only the rows that need no narrower type or tier apply */
export interface StackingCraftItem {
  /** The base's item type and its ancestors (`BaseItem.ancestors`) */
  readonly ancestors: readonly string[];
  readonly tier: BaseItem['tier'];
}

/** Cap / counter stat id → its value */
export type StackingCaps = Readonly<Record<number, number>>;

export interface StackingCraftTotal {
  /** The summed saved stats, `[stat id, param, value]` by first appearance; `item_levelreq` (92) is the added level requirement */
  stats: [statId: number, param: number, value: number][];
  /** The text of bonus mods that are no saved stat, once each */
  text: string[];
  /** The uses that did something (at most `uses`): the cube does nothing once the craft is capped */
  applied: number;
  /** The cap / counter stats after these uses, for the next stacking craft on the same item */
  caps: Record<number, number>;
}

/** Whether a row condition holds (cubemain ops: 3 / 15 at least, 16 at most, 17 not equal, 18 equal; other ops never) */
export function stackingConditionHolds([stat, op, value]: StackingCondition, caps: StackingCaps): boolean {
  const current = caps[stat] ?? 0;
  switch (op) {
    case 3:
    case 15:
      return current >= value;
    case 16:
      return current <= value;
    case 17:
      return current !== value;
    case 18:
      return current === value;
    default:
      return false;
  }
}

function fits(row: StackingCraftRow, item: StackingCraftItem | undefined): boolean {
  if (row.type !== undefined && item?.ancestors.includes(row.type) !== true) return false;
  return row.tier === undefined || item?.tier === row.tier;
}

/**
 * The stats `uses` uses of a stacking craft add, applying `step.rows` of `rows` (crafting.json `stackingRows`) from the
 * given cap state (default: a fresh item). Never throws: a missing row index is skipped.
 */
export function stackingCraftStats(
  step: Pick<StackingCraftStep, 'rows'>,
  rows: readonly StackingCraftRow[],
  uses: number,
  options: { item?: StackingCraftItem; caps?: StackingCaps } = {}
): StackingCraftTotal {
  const own = (step.rows ?? []).flatMap((index) => rows[index] ?? []).filter((row) => fits(row, options.item));
  const caps: Record<number, number> = { ...options.caps };
  // A bonus stat a condition reads is counted in the state too (a toggle the rows set and clear)
  const read = new Set(own.flatMap((row) => (row.if === undefined ? [] : [row.if[0]])));
  const totals = new Map<string, [number, number, number]>();
  const text = new Set<string>();
  let applied = 0;
  for (; applied < uses; applied++) {
    const row = own.find((candidate) => candidate.if === undefined || stackingConditionHolds(candidate.if, caps));
    if (row === undefined || row.stop === true) break;
    for (const [stat, amount] of row.raises ?? []) caps[stat] = (caps[stat] ?? 0) + amount;
    for (const [stat, param, value] of row.stats ?? []) {
      if (read.has(stat)) caps[stat] = (caps[stat] ?? 0) + value;
      const key = `${String(stat)}:${String(param)}`;
      const total = totals.get(key);
      if (total === undefined) totals.set(key, [stat, param, value]);
      else total[2] += value;
    }
    for (const line of row.text ?? []) text.add(line);
  }
  return { stats: [...totals.values()], text: [...text], applied, caps };
}
