/** Planned items for the builds tests, on the Item Planner's hand-made game data (plannerText.mock.ts). */
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { item, P_ED, pickAt, S_STR } from '@/features/item-planner/engine/plannerText.mock';
import type { PlannedItemRef, RunewordItemRef } from '../buildData';

export { TEXT_DATA } from '@/features/item-planner/engine/plannerText.mock';

/** "Sharp Blade of Might": a magic Blade (bld) with an enhanced damage prefix and a strength suffix */
export const MAGIC_BLADE: PlannedItem = item({ q: 'magic', ilvl: 40, affixes: [pickAt(P_ED, [50]), pickAt(S_STR, [7])] });
export const MAGIC_BLADE_NAME = 'Sharp Blade of Might';

/** A rare Blade with its own name */
export const RARE_BLADE: PlannedItem = item({ name: 'Doom Edge', affixes: [pickAt(P_ED, [45]), pickAt(S_STR, [9])] });

export const magicRef: PlannedItemRef = { type: 'planned', name: MAGIC_BLADE_NAME, item: MAGIC_BLADE };
export const rareRef: PlannedItemRef = { type: 'planned', name: 'Doom Edge', item: RARE_BLADE };

/** An affix no row of the data has any more (an ESR update removed or changed it) */
export const OUTDATED_AFFIX = { k: 's', id: 1, name: 'of Might', sig: '99:str', rolls: [7] } as const;

/** A runeword ref without a snapshot of note, for the magic base cases */
export const SPIRIT_IN_BLADE: RunewordItemRef = {
  type: 'runeword',
  name: 'Spirit',
  variant: 1,
  snapshot: {
    sockets: 4,
    runes: ['Tal', 'Thul', 'Ort', 'Amn'],
    gems: [],
    allowedItems: ['Sword'],
    columnAffixes: { weaponsGloves: ['+2 to All Skills'], helmsBoots: [], armorShieldsBelts: [] },
    reqLevel: 54,
  },
  base: { code: 'bld', name: 'Blade' },
};
