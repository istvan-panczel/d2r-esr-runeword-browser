/** Planned items for the builds tests, on the Item Planner's hand-made game data (plannerText.mock.ts). */
import type { PlannedItem, PlannedJewel } from '@/features/item-planner/model/plannedItem';
import { item, P_ED, pickAt, S_STR } from '@/features/item-planner/engine/plannerText.mock';
import { base } from '@/features/item-planner/engine/plannerRules.mock';
import type { PlannedItemRef, RunewordItemRef } from '../buildData';

export { TEXT_DATA } from '@/features/item-planner/engine/plannerText.mock';

/** "Sharp Blade of Might": a magic Blade (bld) with an enhanced damage prefix and a strength suffix */
export const MAGIC_BLADE: PlannedItem = item({ q: 'magic', ilvl: 40, affixes: [pickAt(P_ED, [50]), pickAt(S_STR, [7])] });
export const MAGIC_BLADE_NAME = 'Sharp Blade of Might';

/** A rare Blade with its own name */
export const RARE_BLADE: PlannedItem = item({ name: 'Doom Edge', affixes: [pickAt(P_ED, [45]), pickAt(S_STR, [9])] });

export const magicRef: PlannedItemRef = { type: 'planned', name: MAGIC_BLADE_NAME, item: MAGIC_BLADE };
export const rareRef: PlannedItemRef = { type: 'planned', name: 'Doom Edge', item: RARE_BLADE };

/** The Jewel base (bases.json `jew`), for tests that render or check a planned jewel */
export const JEWEL_BASE = base('jew', {
  name: 'Jewel',
  kind: 'misc',
  type: 'jewl',
  ancestors: ['jewl', 'misc'],
  dmg1: null,
  gemSockets: 0,
  socketCaps: [0, 0, 0],
  durability: 0,
  inv: [1, 1],
});

/**
 * A rare jewel with its own name, in the shape a build's socket filler stores (TEXT_DATA has no jewel base: the
 * validator does not need one; tests that look it up add JEWEL_BASE to the data)
 */
export const RARE_JEWEL: PlannedJewel = { v: 1, base: 'jew', q: 'rare', ilvl: 50, affixes: [pickAt(P_ED, [45])], name: 'Gloom Eye' };
/** A magic Mythical Jewel "of Might" */
export const MAGIC_MYTHICAL_JEWEL: PlannedJewel = { v: 1, base: 'mjw', q: 'magic', ilvl: 99, affixes: [pickAt(S_STR, [8])] };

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
