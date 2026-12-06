import { describe, expect, it } from 'vitest';
import type { Affix } from '@/features/game-data/engine/schema';
import { isPlannedItem } from '@/features/item-planner/model/plannedItem';
import type { PlannerTextData } from '@/features/item-planner/engine/plannerItemText';
import { affix, base } from '@/features/item-planner/engine/plannerRules.mock';
import { mod, P_DEF, TEXT_DATA } from '@/features/item-planner/engine/plannerText.mock';
import { makeItem } from '@/features/stash/testing/stashMocks.mock';
import type { StashItem, StashStat } from '@/features/stash/parser/types';
import { plannedFromSave } from './plannedFromSave';

/** A second enhanced damage roll (suffix row 5, save id 6): shares stats 17 / 18 with Sharp */
const S_ED: Affix = affix('s', 5, 'of Cutting', {
  group: 30,
  mods: [
    mod('dmg%', 10, 20, [
      [17, 0, 10, 20],
      [18, 0, 10, 20],
    ]),
  ],
});
/** A fixed strength bonus (suffix row 6, save id 7) next to the ranged one of "of Might" */
const S_FIXED_STR: Affix = affix('s', 6, 'of the Ox', { group: 31, mods: [mod('str', 3, 3, [[0, 0, 3, 3]])] });
const CHARM = base('cm1', { name: 'Small Charm', kind: 'misc', type: 'scha', ancestors: ['scha', 'misc'], dmg1: null });
const JEWEL = base('jew', {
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
/** A jewel's strength suffix (suffix row 7, save id 8) */
const S_JEWEL_STR: Affix = affix('s', 7, 'of the Jewel', { group: 32, itypes: ['jewl'], mods: [mod('str', 1, 5, [[0, 0, 1, 5]])] });

/** itemstatcost `item_corrupted`: the marker a corruption leaves on the item (no tooltip line in the mock) */
const CORRUPTED = 503;
const stats = [...TEXT_DATA.itemText.stats];
stats[CORRUPTED] = { stat: 'item_corrupted' };

const DATA: PlannerTextData = {
  ...TEXT_DATA,
  bases: [...TEXT_DATA.bases, CHARM, JEWEL],
  affixes: [...TEXT_DATA.affixes, S_ED, S_FIXED_STR, S_JEWEL_STR],
  types: [...TEXT_DATA.types, { code: 'jewl', thresholds: [25, 40], magic: false, rare: true, normal: false }],
  itemText: {
    ...TEXT_DATA.itemText,
    stats,
    rareNames: [null, 'Havoc', 'Finger'],
    autoAffixes: [null, 'Auto', 'Gone', null],
  },
};

const ed = (value: number): StashStat[] => [
  { id: 17, param: 0, value },
  { id: 18, param: 0, value },
];

/** A magic Blade with Sharp (prefix save id 1) at `value`% enhanced damage */
function sharpBlade(fields: Partial<StashItem> = {}): StashItem {
  return makeItem('bld', { quality: 'magic', level: 30, prefixIds: [1], suffixIds: [0], stats: ed(50), ...fields });
}

describe('plannedFromSave', () => {
  it('rebuilds a magic item: base, quality, item level, affix and its roll', () => {
    const result = plannedFromSave(sharpBlade(), DATA);
    expect(result).toEqual({
      item: { v: 1, base: 'bld', q: 'magic', ilvl: 30, affixes: [expect.objectContaining({ k: 'p', id: 0, name: 'Sharp', rolls: [50] })] },
      estimated: false,
      notes: [],
    });
    expect(isPlannedItem(result?.item)).toBe(true);
  });

  it('keeps a rare its in-game name', () => {
    const rare = sharpBlade({ quality: 'rare', prefixIds: [1, 0, 0], suffixIds: [0, 0, 0], rareNameIds: [1, 2] });
    expect(plannedFromSave(rare, DATA)?.item).toMatchObject({ q: 'rare', name: 'Havoc Finger' });
  });

  it.each(['crafted', 'tempered', 'unique', 'set', 'normal'] as const)('leaves a %s item alone', (quality) => {
    expect(plannedFromSave(sharpBlade({ quality }), DATA)).toBeNull();
  });

  it('leaves out bases the planner does not cover, unless asked for any base', () => {
    const charm = makeItem('cm1', { quality: 'magic', level: 30, prefixIds: [1], suffixIds: [0], stats: ed(50) });
    expect(plannedFromSave(charm, DATA)).toBeNull();
    expect(plannedFromSave(charm, DATA, { anyBase: true })?.item.base).toBe('cm1');
    expect(plannedFromSave(makeItem('xyz', { quality: 'magic', prefixIds: [1], suffixIds: [0] }), DATA)).toBeNull();
  });

  it('refuses an item with an affix that is not in the data', () => {
    expect(plannedFromSave(sharpBlade({ prefixIds: [99] }), DATA)).toBeNull();
    // a named automod (automagic.txt has a name for save id 2) that affixes.json does not have
    expect(plannedFromSave(sharpBlade({ autoAffixId: 2 }), DATA)).toBeNull();
  });

  it('skips a nameless technical automod and keeps a known one', () => {
    expect(plannedFromSave(sharpBlade({ autoAffixId: 3 }), DATA)?.item.affixes).toHaveLength(1);
    const withAuto = plannedFromSave(sharpBlade({ autoAffixId: 1, stats: [...ed(50), { id: 7, param: 0, value: 15 }] }), DATA);
    expect(withAuto?.item.affixes.map((entry) => [entry.k, entry.rolls])).toEqual([
      ['p', [50]],
      ['a', [15]],
    ]);
  });

  it('clamps a value the affix cannot roll, with a note', () => {
    const result = plannedFromSave(sharpBlade({ prefixIds: [0], suffixIds: [2], stats: [{ id: 0, param: 0, value: 15 }] }), DATA);
    expect(result?.item.affixes[0].rolls).toEqual([10]);
    expect(result?.estimated).toBe(false);
    expect(result?.notes).toEqual(['of Might: the item has 15, which the affix cannot roll; set to 10']);
  });

  it('notes a rolled bonus the item does not have', () => {
    const result = plannedFromSave(sharpBlade({ stats: [] }), DATA);
    expect(result?.item.affixes[0].rolls).toEqual([60]);
    expect(result?.notes).toEqual(['Sharp: a rolled bonus is missing on the item; set to its highest roll']);
  });

  it('subtracts a fixed entry before reading the roll (exact)', () => {
    const rare = sharpBlade({ quality: 'rare', prefixIds: [0, 0, 0], suffixIds: [2, 7, 0], stats: [{ id: 0, param: 0, value: 11 }] });
    const result = plannedFromSave(rare, DATA);
    expect(result?.item.affixes.map((entry) => entry.rolls)).toEqual([[8], [3]]);
    expect(result?.estimated).toBe(false);
    expect(result?.notes).toEqual([]);
  });

  it('splits a stat two rolls share in affix order, as an estimate', () => {
    const rare = sharpBlade({ quality: 'rare', prefixIds: [1, 0, 0], suffixIds: [6, 0, 0], stats: ed(70) });
    const result = plannedFromSave(rare, DATA);
    // Sharp takes as much as it can (60) while of Cutting keeps its minimum (10)
    expect(result?.item.affixes.map((entry) => entry.rolls)).toEqual([[60], [10]]);
    expect(result?.estimated).toBe(true);
    expect(result?.notes).toEqual([]);
  });

  it('reads a range written high to low', () => {
    const result = plannedFromSave(sharpBlade({ prefixIds: [0], suffixIds: [1], stats: [{ id: 120, param: 0, value: -30 }] }), DATA);
    expect(result?.item.affixes[0].rolls).toEqual([-30]);
    expect(result?.notes).toEqual([]);
  });

  it('leaves out stats the affixes do not write, with one note naming them', () => {
    const result = plannedFromSave(
      sharpBlade({
        stats: [{ id: 0, param: 0, value: 5 }, ...ed(50), { id: 7, param: 0, value: 20 }],
      }),
      DATA
    );
    expect(result?.item.affixes).toHaveLength(1);
    expect(result?.notes).toEqual([
      'This item has other bonuses that were not imported (+5 to Strength, +20 to Life); add them as enhancements on the slot',
    ]);
    // a stat without a tooltip line is no bonus to mention
    expect(plannedFromSave(sharpBlade({ stats: [...ed(50), { id: 56, param: 0, value: 50 }] }), DATA)?.notes).toEqual([]);
  });

  it('flags the rolls as estimates on an enhanced item: a bonus inside the range cannot be told apart', () => {
    // Sharp (40–60%) rolled 45, corrupted for +10%: the save holds 55
    const result = plannedFromSave(sharpBlade({ stats: [...ed(55), { id: CORRUPTED, param: 0, value: 1 }] }), DATA);
    expect(result?.item.affixes[0].rolls).toEqual([55]);
    expect(result?.estimated).toBe(true);
    expect(result?.notes).toEqual([
      "This item is corrupted: a rolled value may already include an enhancement's bonus, so the rolls are estimates (check them before adding the enhancements on the slot)",
    ]);
    // without the marker the roll is exact
    expect(plannedFromSave(sharpBlade({ stats: ed(55) }), DATA)?.estimated).toBe(false);
  });

  it('sets the extra-affix flag for a second prefix or suffix on a magic item', () => {
    const result = plannedFromSave(
      sharpBlade({
        prefixIds: [0],
        suffixIds: [2, 1],
        stats: [
          { id: 0, param: 0, value: 7 },
          { id: 120, param: 0, value: -40 },
        ],
      }),
      DATA
    );
    expect(result?.item.extra).toBe(true);
    expect(result?.notes).toEqual([]);
    expect(plannedFromSave(sharpBlade(), DATA)?.item.extra).toBeUndefined();
  });

  describe('defence, ethereal and sockets', () => {
    const plate = (fields: Partial<StashItem>) =>
      makeItem('plt', { quality: 'magic', level: 50, prefixIds: [0], suffixIds: [0], stats: [], ...fields });

    it('finds the base defence of the saved one, ethereal included', () => {
      expect(plannedFromSave(plate({ defense: 105 }), DATA)?.item).toMatchObject({ def: 105 });
      const ethereal = plannedFromSave(plate({ defense: 165, ethereal: true }), DATA)?.item;
      expect(ethereal).toMatchObject({ def: 110, eth: true });
    });

    it('stores no base defence with Enhanced Defense (the planner uses the maximum + 1)', () => {
      const result = plannedFromSave(
        plate({
          defense: 121,
          prefixIds: [2],
          stats: [
            { id: 16, param: 0, value: 25 },
            { id: 31, param: 0, value: 5 },
          ],
        }),
        DATA
      );
      expect(result?.item.def).toBeUndefined();
      expect(result?.notes).toEqual([]);
    });

    it("keeps the base defence when the Enhanced Defense is an enhancement's, not an affix's", () => {
      // no affix, +25% Enhanced Defense from a corruption: the planner shows the stored base defence, not max + 1
      const result = plannedFromSave(
        plate({
          defense: 105,
          stats: [
            { id: 16, param: 0, value: 25 },
            { id: CORRUPTED, param: 0, value: 1 },
          ],
        }),
        DATA
      );
      expect(result?.item.def).toBe(105);
    });

    it('notes a defence no base defence gives', () => {
      const result = plannedFromSave(plate({ defense: 200 }), DATA);
      expect(result?.item.def).toBeUndefined();
      expect(result?.notes).toEqual(['The defence of 200 does not come from a base defence the planner can pick']);
    });

    /** A magic jewel "of the Jewel" with `strength` (1-5) */
    const magicJewel = (strength: number, fields: Partial<StashItem> = {}) =>
      makeItem('jew', {
        quality: 'magic',
        level: 40,
        prefixIds: [0],
        suffixIds: [8],
        stats: [{ id: 0, param: 0, value: strength }],
        ...fields,
      });
    const uniqueJewel = (fields: Partial<StashItem> = {}) => makeItem('jew', { quality: 'unique', ...fields });

    it('keeps the sockets and the known fillers; a magic jewel becomes a planned jewel in its socket', () => {
      const result = plannedFromSave(
        sharpBlade({ sockets: 2, socketed: [makeItem('r01', { compact: true }), magicJewel(4, { x: 1 })] }),
        DATA
      );
      expect(result?.item).toMatchObject({
        sockets: 2,
        socketed: ['r01', { v: 1, base: 'jew', q: 'magic', ilvl: 40, affixes: [expect.objectContaining({ k: 's', id: 7, rolls: [4] })] }],
      });
      expect(result?.notes).toEqual([]);
      expect(isPlannedItem(result?.item)).toBe(true);
    });

    it("carries a jewel's notes over with its socket named", () => {
      const result = plannedFromSave(sharpBlade({ sockets: 1, socketed: [magicJewel(9)] }), DATA);
      expect(result?.item.socketed).toEqual([expect.objectContaining({ base: 'jew', affixes: [expect.objectContaining({ rolls: [5] })] })]);
      expect(result?.notes).toEqual(['Socket 1, jewel: of the Jewel: the item has 9, which the affix cannot roll; set to 5']);
    });

    it("lists a jewel's planner problem once, with its socket", () => {
      // Sharp (prefix save id 1) does not roll on jewels
      const jewel = makeItem('jew', { quality: 'magic', level: 40, prefixIds: [1], suffixIds: [0], stats: ed(50) });
      const notes = plannedFromSave(sharpBlade({ sockets: 1, socketed: [jewel] }), DATA)?.notes ?? [];
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.every((note) => note.startsWith('Socket 1, jewel: '))).toBe(true);
      expect(new Set(notes).size).toBe(notes.length);
    });

    it('does not import a unique jewel', () => {
      const result = plannedFromSave(
        sharpBlade({ sockets: 2, socketed: [makeItem('r01', { compact: true }), uniqueJewel({ x: 1 })] }),
        DATA
      );
      expect(result?.item).toMatchObject({ sockets: 2, socketed: ['r01'] });
      expect(result?.notes).toEqual([
        'Socket 2: only gems, runes, other socket fillers and magic or rare jewels can be planned, so the jewel is not imported',
      ]);
    });

    it('moves what follows an item it does not import up, and says so', () => {
      const result = plannedFromSave(
        sharpBlade({ sockets: 3, socketed: [magicJewel(4), uniqueJewel({ x: 1 }), makeItem('r01', { compact: true, x: 2 })] }),
        DATA
      );
      expect(result?.item.socketed).toEqual([expect.objectContaining({ base: 'jew' }), 'r01']);
      expect(result?.notes).toEqual([
        'Socket 2: only gems, runes, other socket fillers and magic or rare jewels can be planned, so the jewel is not imported; the others follow in order',
      ]);
    });
  });

  it("returns the planner's problems among the notes instead of refusing", () => {
    // Sturdy only spawns on armour
    const result = plannedFromSave(
      sharpBlade({
        prefixIds: [2],
        stats: [
          { id: 16, param: 0, value: 25 },
          { id: 31, param: 0, value: 5 },
        ],
      }),
      DATA
    );
    expect(result?.item.affixes[0]).toMatchObject({ name: P_DEF.name, rolls: [25, 5] });
    expect(result?.notes.some((note) => note.includes('"Sturdy"'))).toBe(true);
  });
});
