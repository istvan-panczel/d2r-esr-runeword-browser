import { describe, expect, it } from 'vitest';
import { asPlannedItem, type PlannedItem } from '../model/plannedItem';
import { plannerSocketCap } from './plannerSockets';
import { affixPickerSource } from './plannerAffixList';
import {
  affixOverflow,
  affixSocketCount,
  affixStatuses,
  allowedOverflow,
  baseQualities,
  baseThresholds,
  canBeEthereal,
  extraAffixPerk,
  isPlannerBase,
  slotLimits,
} from './plannerLegality';
import { plannerActions as act, plannerReducerFor, reducePlanner, type PlannerAction, type PlannerState } from './plannerReducer';
import {
  A_SWORD,
  A_SWORD_2,
  AFFIXES,
  BASES,
  P_FINE,
  P_FOURTH,
  P_JEWEL,
  P_MECHANIC,
  P_REVERSED,
  P_SHARP,
  P_THIRD,
  pick,
  planned,
  RULES,
  S_MIGHT,
  S_TWO,
  TYPES,
} from './plannerRules.mock';

const run = (state: PlannerState, ...actions: PlannerAction[]) => actions.reduce<PlannerState>((s, a) => reducePlanner(s, a, RULES), state);
const must = (state: PlannerState): PlannedItem => {
  if (state === null) throw new Error('no item');
  return state;
};

describe('plannerReducer', () => {
  it('starts an item on a base: rare, item level 99, best defence', () => {
    expect(run(null, act.setBase('arm'))).toEqual({ v: 1, base: 'arm', q: 'rare', ilvl: 99, def: 120, affixes: [] });
    expect(run(null, act.setBase('swd'))).toEqual(planned());
    expect(run(null, act.setBase('nope'))).toBeNull();
  });

  it('changing the base keeps the item level, quality, name, valid flags, the affixes that still fit and the sockets', () => {
    const start = planned({
      q: 'rare',
      ilvl: 50,
      eth: true,
      extra: true,
      affixes: [pick(P_SHARP), pick(A_SWORD), pick(P_JEWEL, [7])],
      sockets: 2,
      socketed: ['r01'],
      crafts: [{ kind: 'meld', material: 'x', uses: 1 }],
      name: 'Bane',
    });
    // Sharp is for weapons, the automod is the sword's pool: dropped; Jewel keeps its roll; the crafts are cleared
    expect(run(start, act.setBase('arm'))).toEqual({
      v: 1,
      base: 'arm',
      q: 'rare',
      ilvl: 50,
      eth: true,
      def: 120,
      affixes: [pick(P_JEWEL, [7])],
      extra: true,
      sockets: 2,
      socketed: ['r01'],
      name: 'Bane',
    });
    // a ring cannot be ethereal and allows one socket; a quiver has no extra-affix perk and one socket (the cube adds it)
    expect(run(start, act.setBase('rin'))).toEqual({
      v: 1,
      base: 'rin',
      q: 'rare',
      ilvl: 50,
      affixes: [pick(P_JEWEL, [7])],
      extra: true,
      sockets: 1,
      socketed: ['r01'],
      name: 'Bane',
    });
    expect(run(start, act.setBase('aq2'))).toEqual({
      v: 1,
      base: 'aq2',
      q: 'rare',
      ilvl: 50,
      affixes: [pick(P_JEWEL, [7])],
      sockets: 1,
      socketed: ['r01'],
      name: 'Bane',
    });
  });

  it('changing the base keeps affixes in pick order within the new slots, and drops outdated ones', () => {
    const four = planned({
      extra: true,
      affixes: [pick(P_SHARP), pick(S_MIGHT), pick(P_THIRD), { k: 'p', id: 77, name: 'Gone', sig: '1:x', rolls: [] }, pick(P_FOURTH)],
    });
    // magic only (one prefix and one suffix) with the perk: Sharp, of Might and the next one in pick order
    expect(run(four, act.setBase('mgo'))?.affixes).toEqual([pick(P_SHARP), pick(S_MIGHT), pick(P_THIRD)]);
    // an affix the item level does not allow is dropped too (Fine needs affix level 40)
    expect(run(planned({ ilvl: 30, affixes: [pick(P_FINE), pick(S_MIGHT)] }), act.setBase('mgo'))?.affixes).toEqual([pick(S_MIGHT)]);
  });

  it('follows the type flags: magic on a type that cannot be rare, no item on a normal-only type', () => {
    expect(run(null, act.setBase('mgo'))).toEqual({ v: 1, base: 'mgo', q: 'magic', ilvl: 99, affixes: [] });
    expect(run(null, act.setBase('mgo'), act.setQuality('rare'))?.q).toBe('magic');
    expect(run(planned({ name: 'Bane' }), act.setBase('mgo'))).toEqual({ v: 1, base: 'mgo', q: 'magic', ilvl: 99, affixes: [] });
    // throwing potions are never magic or rare; charms are no gear
    expect(run(null, act.setBase('gps'))).toBeNull();
    expect(run(planned(), act.setBase('gps'))).toEqual(planned());
    expect(run(null, act.setBase('cm1'))).toBeNull();
  });

  it('dropping to magic keeps the first prefix, the first suffix and the automod, and clears the name', () => {
    const rare = planned({ name: 'X', affixes: [pick(S_MIGHT), pick(P_SHARP), pick(A_SWORD), pick(P_THIRD), pick(S_TWO)] });
    expect(run(rare, act.setQuality('magic'))).toEqual(planned({ q: 'magic', affixes: [pick(S_MIGHT), pick(P_SHARP), pick(A_SWORD)] }));
    // with the extra-affix perk: also the next prefix or suffix in pick order
    expect(run({ ...rare, extra: true }, act.setQuality('magic'))).toEqual(
      planned({ q: 'magic', extra: true, affixes: [pick(S_MIGHT), pick(P_SHARP), pick(A_SWORD), pick(P_THIRD)] })
    );
    expect(run(planned({ q: 'magic' }), act.setQuality('rare'))).toEqual(planned());
  });

  it('sets the item level within 1..99', () => {
    expect(run(planned(), act.setItemLevel(40))?.ilvl).toBe(40);
    expect(run(planned(), act.setItemLevel(0))?.ilvl).toBe(1);
    expect(run(planned(), act.setItemLevel(150))?.ilvl).toBe(99);
    expect(run(planned(), act.setItemLevel(Number.NaN))?.ilvl).toBe(99);
  });

  it('toggles ethereal on weapons and armour only', () => {
    expect(run(planned(), act.toggleEthereal())?.eth).toBe(true);
    expect(run(planned(), act.toggleEthereal(), act.toggleEthereal())).toEqual(planned());
    expect(run(planned({ base: 'rin' }), act.toggleEthereal())).toEqual(planned({ base: 'rin' }));
  });

  it('sets the base defence within the base range', () => {
    const armor = must(run(null, act.setBase('arm')));
    expect(run(armor, act.setDefence(105))?.def).toBe(105);
    expect(run(armor, act.setDefence(500))?.def).toBe(120);
    expect(run(armor, act.setDefence(1))?.def).toBe(100);
    expect(run(planned(), act.setDefence(100))).toEqual(planned());
  });

  it('adds an affix with every roll at its maximum', () => {
    expect(run(planned(), act.addAffix('p', P_SHARP.id))?.affixes).toEqual([
      { k: 'p', id: 0, name: 'Sharp', sig: '1:dmg%,att|weap|g1|r', rolls: [20, 9] },
    ]);
    expect(run(planned(), act.addAffix('p', 999))).toEqual(planned());
  });

  it('does not add the same affix twice or past the slot limits; an automod replaces the automod', () => {
    expect(run(planned(), act.addAffix('p', P_SHARP.id), act.addAffix('p', P_SHARP.id))?.affixes).toHaveLength(1);
    const magic = run(planned({ q: 'magic' }), act.addAffix('p', P_SHARP.id), act.addAffix('p', P_THIRD.id));
    expect(magic?.affixes.map((a) => a.id)).toEqual([P_SHARP.id]);
    const auto = run(planned(), act.addAffix('a', A_SWORD.id), act.addAffix('a', A_SWORD_2.id));
    expect(auto?.affixes).toEqual([pick(A_SWORD_2)]);
  });

  it('compares picked affixes by the affix they resolve to (a stored id an ESR update moved)', () => {
    const moved = planned({ affixes: [{ ...pick(P_SHARP), id: 40 }] });
    expect(run(moved, act.addAffix('p', P_SHARP.id))).toBe(moved);
    const two = planned({ affixes: [{ ...pick(P_SHARP), id: 40 }, pick(P_THIRD)] });
    expect(run(two, act.replaceAffix(1, P_SHARP.id))).toBe(two);
  });

  it('removes and replaces affixes', () => {
    const item = planned({ affixes: [pick(P_SHARP), pick(S_MIGHT)] });
    expect(run(item, act.removeAffix(0))?.affixes).toEqual([pick(S_MIGHT)]);
    expect(run(item, act.removeAffix(5))).toEqual(item);
    expect(run(item, act.replaceAffix(0, P_THIRD.id))?.affixes).toEqual([pick(P_THIRD), pick(S_MIGHT)]);
    // the replacement keeps the kind of the replaced affix and is not a duplicate
    expect(run(item, act.replaceAffix(1, P_THIRD.id))).toEqual(item);
    expect(run(planned({ affixes: [pick(P_SHARP), pick(P_THIRD)] }), act.replaceAffix(0, P_THIRD.id))?.affixes).toEqual([
      pick(P_SHARP),
      pick(P_THIRD),
    ]);
  });

  it('sets a roll clamped to its range, reversed ranges included', () => {
    const item = planned({ affixes: [pick(P_SHARP), pick(P_REVERSED)] });
    expect(run(item, act.setRoll(0, 0, 12))?.affixes[0]?.rolls).toEqual([12, 9]);
    expect(run(item, act.setRoll(0, 1, 100))?.affixes[0]?.rolls).toEqual([20, 9]);
    expect(run(item, act.setRoll(0, 0, -3.4))?.affixes[0]?.rolls).toEqual([10, 9]);
    expect(run(item, act.setRoll(1, 0, -30))?.affixes[1]?.rolls).toEqual([-30]);
    expect(run(item, act.setRoll(1, 0, 0))?.affixes[1]?.rolls).toEqual([-25]);
    expect(run(item, act.setRoll(0, 5, 1))).toEqual(item);
    expect(
      run(planned({ affixes: [{ k: 'p', id: 50, name: 'Gone', sig: '1:x', rolls: [] }] }), act.setRoll(0, 0, 1))?.affixes[0]?.rolls
    ).toEqual([]);
  });

  it('sets no roll on a mod that is not rollable (Socketed)', () => {
    const item = planned({ q: 'magic', sockets: 3, affixes: [pick(P_MECHANIC)] });
    expect(run(item, act.setRoll(0, 0, 2))).toBe(item);
  });

  it('toggles the extra-affix perk; turning it off removes the overflow affix', () => {
    const three = planned({ affixes: [pick(P_SHARP), pick(P_THIRD), pick(P_FOURTH)] });
    const withExtra = run(three, act.toggleExtra(), act.addAffix('p', P_JEWEL.id));
    expect(withExtra?.extra).toBe(true);
    expect(withExtra?.affixes).toHaveLength(4);
    expect(run(withExtra, act.toggleExtra())).toEqual(three);
    expect(run(planned({ base: 'aq2' }), act.toggleExtra())).toEqual(planned({ base: 'aq2' }));
  });

  it('sets the socket count up to the base limit and truncates fillers', () => {
    expect(run(planned(), act.setSockets(9))?.sockets).toBe(4);
    expect(run(planned({ ilvl: 20 }), act.setSockets(9))?.sockets).toBe(2);
    const filled = run(planned(), act.setSockets(3), act.setFiller(0, 'r01'), act.setFiller(1, 'r02'), act.setFiller(2, 'r03'));
    expect(filled?.socketed).toEqual(['r01', 'r02', 'r03']);
    expect(run(filled, act.setSockets(1))).toEqual(planned({ sockets: 1, socketed: ['r01'] }));
    expect(run(filled, act.setSockets(0))).toEqual(planned());
  });

  it('caps the chosen sockets and the fillers when the item level drops', () => {
    // swd: 4 sockets from item level 40, 3 from 25, 2 below
    const four = run(
      planned(),
      act.setSockets(4),
      act.setFiller(0, 'a'),
      act.setFiller(1, 'b'),
      act.setFiller(2, 'c'),
      act.setFiller(3, 'd')
    );
    expect(four?.socketed).toEqual(['a', 'b', 'c', 'd']);
    expect(run(four, act.setItemLevel(1))).toEqual(planned({ ilvl: 1, sockets: 2, socketed: ['a', 'b'] }));
    // the count does not come back when the level goes up again (only what was kept)
    expect(run(four, act.setItemLevel(30), act.setItemLevel(99))).toEqual(planned({ sockets: 3, socketed: ['a', 'b', 'c'] }));
  });

  it('sets and clears socket fillers within the socket count', () => {
    const two = planned({ sockets: 2 });
    expect(run(two, act.setFiller(0, 'r01'), act.setFiller(0, 'r09'))?.socketed).toEqual(['r09']);
    expect(run(two, act.setFiller(1, 'r01'))).toEqual(two); // no gap
    expect(run(two, act.setFiller(0, 'a'), act.setFiller(1, 'b'), act.setFiller(2, 'c'))?.socketed).toEqual(['a', 'b']);
    expect(run(two, act.setFiller(0, 'a'), act.setFiller(1, 'b'), act.clearFiller(0))?.socketed).toEqual(['b']);
    expect(run(two, act.setFiller(0, 'a'), act.clearFiller(0))).toEqual(two);
    expect(run(two, act.setFiller(0, ''))).toEqual(two);
  });

  it('lets a Socketed affix decide the socket count', () => {
    const socketed = run(planned({ sockets: 1, socketed: ['r01'] }), act.addAffix('p', P_MECHANIC.id));
    expect(socketed?.sockets).toBe(3);
    expect(run(socketed, act.setSockets(1))?.sockets).toBe(3);
    expect(run(socketed, act.setItemLevel(20))?.sockets).toBe(2);
    expect(run(socketed, act.removeAffix(0))).toEqual(planned({ sockets: 3, socketed: ['r01'] }));
  });

  it('sets crafts and the rare name', () => {
    const crafts = [{ kind: 'forge', forge: 'rune', key: 'r19' } as const];
    expect(run(planned(), act.setCrafts(crafts))?.crafts).toEqual(crafts);
    expect(run(planned({ crafts }), act.setCrafts([]))).toEqual(planned());
    expect(run(planned(), act.setName('Storm Edge '))?.name).toBe('Storm Edge ');
    expect(run(planned(), act.setName('x'.repeat(80)))?.name).toHaveLength(60);
    expect(run(planned({ name: 'A' }), act.setName(''))).toEqual(planned());
    expect(run(planned({ q: 'magic' }), act.setName('A'))).toEqual(planned({ q: 'magic' }));
  });

  it('loads an item, moving affixes to their current ids, and clears', () => {
    const moved = planned({
      affixes: [
        { ...pick(P_SHARP), id: 40 },
        { k: 's', id: 60, name: 'Gone', sig: '1:x', rolls: [] },
      ],
    });
    expect(run(null, act.load(moved))?.affixes).toEqual([pick(P_SHARP), { k: 's', id: 60, name: 'Gone', sig: '1:x', rolls: [] }]);
    // a loaded item replaces the working one, and its stored ids are current from then on
    expect(run(planned({ affixes: [pick(P_THIRD)] }), act.load(moved))?.affixes[0]).toEqual(pick(P_SHARP));
    expect(run(planned(), act.load({ ...planned(), ilvl: 0 }))).toEqual(planned());
    expect(run(planned(), act.clear())).toBeNull();
  });

  it('ignores item actions without an item, and keeps the same state for a no-op', () => {
    expect(run(null, act.addAffix('p', 0))).toBeNull();
    const item = planned();
    expect(reducePlanner(item, act.setItemLevel(99), RULES)).toBe(item);
    expect(plannerReducerFor(RULES)(item, act.setQuality('rare'))).toBe(item);
  });

  it('keeps every sequence of UI actions free of slot, group, socket and filler problems', () => {
    let seed = 12345;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const int = (max: number) => Math.floor(random() * max);
    const pickOne = <T>(list: readonly T[]): T | undefined => list[int(list.length)];
    const plannerCodes = BASES.filter((b) => isPlannerBase(b, TYPES)).map((b) => b.code);

    /** One action the crafter's controls could issue for this item (null: that control does nothing here) */
    const uiAction = (item: PlannedItem | null): PlannerAction | null => {
      const base = item === null ? undefined : BASES.find((b) => b.code === item.base);
      if (item === null || base === undefined) return act.setBase(pickOne(plannerCodes) ?? 'swd');
      const thresholds = baseThresholds(base, TYPES);
      const selectable = (kind: 'p' | 's' | 'a', replaceIndex?: number) =>
        affixPickerSource(item, base, AFFIXES, kind, replaceIndex)
          .entries.filter((entry) => entry.selectable)
          .map((entry) => entry.status.affix.id);
      switch (int(14)) {
        case 0:
          return act.setBase(pickOne(plannerCodes) ?? 'swd');
        case 1: {
          const quality = pickOne(baseQualities(base, TYPES));
          return quality === undefined ? null : act.setQuality(quality);
        }
        case 2:
          return act.setItemLevel(1 + int(99));
        case 3:
          return canBeEthereal(base) ? act.toggleEthereal() : null;
        case 4:
        case 5: {
          const kind = pickOne(['p', 's', 'a'] as const) ?? 'p';
          const id = pickOne(selectable(kind));
          return id === undefined ? null : act.addAffix(kind, id);
        }
        case 6: {
          const index = int(item.affixes.length);
          const kind = item.affixes[index]?.k;
          const id = kind === undefined ? undefined : pickOne(selectable(kind, index));
          return id === undefined ? null : act.replaceAffix(index, id);
        }
        case 7:
          return item.affixes.length === 0 ? null : act.removeAffix(int(item.affixes.length));
        case 8:
          return act.setRoll(int(item.affixes.length), int(3), int(200) - 100);
        case 9:
          return extraAffixPerk(base) === null ? null : act.toggleExtra();
        case 10:
          return affixSocketCount(item, base, AFFIXES, thresholds) === null
            ? act.setSockets(int(plannerSocketCap(base, item.ilvl, thresholds) + 1))
            : null;
        case 11: {
          const fillers = item.socketed?.length ?? 0;
          if (fillers >= (item.sockets ?? 0)) return null;
          return act.setFiller(int(fillers + 1), pickOne(['r01', 'gpw']) ?? 'r01');
        }
        case 12:
          return (item.socketed?.length ?? 0) === 0 ? null : act.clearFiller(int(item.socketed?.length ?? 0));
        default:
          return pickOne([act.setName('A name'), act.setCrafts([{ kind: 'meld', material: 'x', uses: 2 }]), act.clear()]) ?? null;
      }
    };

    /**
     * What must never be wrong with the item. Allowed by design: affix level reasons (an item level change never
     * removes an affix) and not-rare (magic → rare keeps the magic affixes).
     */
    const problems = (item: PlannedItem): string[] => {
      const base = BASES.find((b) => b.code === item.base);
      if (base === undefined) return ['unknown base'];
      const found: string[] = [];
      const counts = { p: 0, s: 0 };
      for (const affix of item.affixes) if (affix.k !== 'a') counts[affix.k] += 1;
      if (affixOverflow(counts.p, counts.s, slotLimits(item.q, base)) > allowedOverflow(item, base)) found.push('slot limit');
      for (const status of affixStatuses(item, base, AFFIXES).picked) {
        const bad = status.reasons.filter((reason) => !['alvl-low', 'alvl-high', 'not-rare'].includes(reason));
        if (bad.length > 0) found.push(`${status.planned.name}: ${bad.join(', ')}`);
      }
      const thresholds = baseThresholds(base, TYPES);
      const sockets = item.sockets ?? 0;
      if (sockets > plannerSocketCap(base, item.ilvl, thresholds)) found.push('sockets over the cap');
      const fromAffix = affixSocketCount(item, base, AFFIXES, thresholds);
      if (fromAffix !== null && fromAffix !== sockets) found.push('sockets differ from the Socketed affix');
      if ((item.socketed?.length ?? 0) > sockets) found.push('more fillers than sockets');
      if (asPlannedItem(item) === undefined) found.push('not valid');
      return found;
    };

    let checked = 0;
    for (let round = 0; round < 300; round++) {
      let state: PlannerState = null;
      for (let step = 0; step < 40; step++) {
        const action = uiAction(state);
        if (action === null) continue;
        state = reducePlanner(state, action, RULES);
        if (state === null) continue;
        expect({ action, problems: problems(state) }).toEqual({ action, problems: [] });
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5000);
  });
});
