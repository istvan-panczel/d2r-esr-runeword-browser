/**
 * A saved rare glove, belt or boot whose affixes only fit a rare counterpart (docs/features/CHARACTER-SAVE.md "Start a
 * build from a save"): the Ancient Scroll recipes turn one into another and keep its modifiers, so such an item was
 * most likely transformed. The save does not record the type it was rolled as: it is inferred from the affixes, and
 * only when exactly one counterpart makes them all legal. An item whose affixes fit its own base is left alone (one
 * turned back to its own type cannot be told apart).
 */
import type { BaseItem } from '@/features/game-data/engine/schema';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { affixStatuses, type AffixBlock } from '@/features/item-planner/engine/plannerLegality';
import { rareCounterparts, transformKindWord } from '@/features/item-planner/engine/plannerTransform';

/** The reasons that depend on the base the affixes were rolled on (item types, automod pool, class, affix level) */
const BASE_REASONS: ReadonlySet<AffixBlock> = new Set<AffixBlock>(['type', 'automod-pool', 'class', 'alvl-low', 'alvl-high']);

export interface RolledAsInference {
  /** The one counterpart the affixes fit (the planned item's `rolledAs`) */
  readonly rolledAs?: string;
  /** A plain sentence for the import notes when the affixes fit one or several counterparts */
  readonly note?: string;
}

/** "a belt (Sash)", "gloves (Leather Gloves)" */
const kindAndName = (base: BaseItem) => `${transformKindWord(base) ?? 'an item'} (${base.name})`;

/**
 * The base a saved rare glove, belt or boot was rolled as, inferred from its affixes: `rolledAs` when its affixes do not
 * all fit its own base and exactly one rare counterpart makes them all legal; only a note when several do; nothing for
 * a magic item, another base, an item whose affixes fit its own base, or none fitting (the item's problems say why).
 */
export function rolledAsFromSave(
  item: PlannedItem,
  base: BaseItem,
  data: Pick<PlannerTextData, 'affixes' | 'types' | 'bases'>
): RolledAsInference {
  if (item.q !== 'rare' || transformKindWord(base) === undefined) return {};
  const fitsOn = (affixBase: BaseItem) =>
    affixStatuses(item, base, data.affixes, data.types, affixBase).picked.every(
      (status) => status.affix !== null && !status.reasons.some((reason) => BASE_REASONS.has(reason))
    );
  if (fitsOn(base)) return {};
  const fitting = rareCounterparts(base).flatMap((code) => {
    const other = data.bases.find((entry) => entry.code === code);
    return other !== undefined && transformKindWord(other) !== undefined && fitsOn(other) ? [other] : [];
  });
  const only = fitting.at(0);
  if (only === undefined) return {};
  if (fitting.length > 1) {
    const names = fitting.map(kindAndName).join(' or ');
    return {
      note: `Its affixes would fit a transformed item rolled as ${names}; the save does not record which, so it is judged on its own base`,
    };
  }
  const word = transformKindWord(only) ?? '';
  const owner = word.startsWith('a ') ? `${word}'s` : `${word}'`;
  return {
    rolledAs: only.code,
    note: `Read as a transformed item: its affixes are ${owner} (${only.name}). The save does not record this; it is inferred from the affixes.`,
  };
}
