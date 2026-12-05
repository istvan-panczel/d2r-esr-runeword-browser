import { describe, expect, it } from 'vitest';
import { asPlannedItem, type PlannedItem } from '../model/plannedItem';
import { plannerActions as act, plannerReducerFor, reducePlanner, type PlannerAction, type PlannerState } from './plannerReducer';
import {
  A_OTHER,
  A_SWORD,
  A_SWORD_2,
  AFFIXES,
  BASES,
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

  it('changing the base resets affixes, sockets, defence and crafts, keeps quality, item level, name and valid flags', () => {
    const start = planned({
      q: 'rare',
      ilvl: 50,
      eth: true,
      extra: true,
      affixes: [pick(P_SHARP)],
      sockets: 2,
      socketed: ['r01'],
      crafts: [{ kind: 'meld', material: 'x', uses: 1 }],
      name: 'Bane',
    });
    expect(run(start, act.setBase('arm'))).toEqual({
      v: 1,
      base: 'arm',
      q: 'rare',
      ilvl: 50,
      eth: true,
      def: 120,
      affixes: [],
      extra: true,
      name: 'Bane',
    });
    // a ring cannot be ethereal; a quiver has no extra-affix perk
    expect(run(start, act.setBase('rin'))).toEqual({ v: 1, base: 'rin', q: 'rare', ilvl: 50, affixes: [], extra: true, name: 'Bane' });
    expect(run(start, act.setBase('aq2'))).toEqual({ v: 1, base: 'aq2', q: 'rare', ilvl: 50, affixes: [], name: 'Bane' });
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
    expect(run(planned(), act.addAffix('p', P_SHARP.id))?.affixes).toEqual([{ k: 'p', id: 0, name: 'Sharp', rolls: [20, 9] }]);
    expect(run(planned(), act.addAffix('p', 999))).toEqual(planned());
  });

  it('does not add the same affix twice or past the slot limits; an automod replaces the automod', () => {
    expect(run(planned(), act.addAffix('p', P_SHARP.id), act.addAffix('p', P_SHARP.id))?.affixes).toHaveLength(1);
    const magic = run(planned({ q: 'magic' }), act.addAffix('p', P_SHARP.id), act.addAffix('p', P_THIRD.id));
    expect(magic?.affixes.map((a) => a.id)).toEqual([P_SHARP.id]);
    const auto = run(planned(), act.addAffix('a', A_SWORD.id), act.addAffix('a', A_SWORD_2.id));
    expect(auto?.affixes).toEqual([pick(A_SWORD_2)]);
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
    expect(run(planned({ affixes: [{ k: 'p', id: 50, name: 'Gone', rolls: [] }] }), act.setRoll(0, 0, 1))?.affixes[0]?.rolls).toEqual([]);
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
        { k: 's', id: 60, name: 'Gone', rolls: [] },
      ],
    });
    expect(run(null, act.load(moved))?.affixes).toEqual([pick(P_SHARP), { k: 's', id: 60, name: 'Gone', rolls: [] }]);
    expect(run(planned(), act.load({ ...planned(), ilvl: 0 }))).toEqual(planned());
    expect(run(planned(), act.clear())).toBeNull();
  });

  it('ignores item actions without an item, and keeps the same state for a no-op', () => {
    expect(run(null, act.addAffix('p', 0))).toBeNull();
    const item = planned();
    expect(reducePlanner(item, act.setItemLevel(99), RULES)).toBe(item);
    expect(plannerReducerFor(RULES)(item, act.setQuality('rare'))).toBe(item);
  });

  it('only ever produces items the validator accepts (random action sequences)', () => {
    let seed = 12345;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const int = (max: number) => Math.floor(random() * max);
    const pickOne = <T>(list: readonly T[]): T => list[int(list.length)] as T;
    const codes = [...BASES.map((b) => b.code), 'nope'];
    const actions: (() => PlannerAction)[] = [
      () => act.setBase(pickOne(codes)),
      () => act.setQuality(pickOne(['magic', 'rare'] as const)),
      () => act.setItemLevel(int(120) - 10),
      () => act.toggleEthereal(),
      () => act.setDefence(int(200)),
      () => {
        const affix = pickOne([...AFFIXES, A_OTHER]);
        return act.addAffix(affix.kind, affix.id);
      },
      () => act.removeAffix(int(9) - 1),
      () => act.replaceAffix(int(8), pickOne(AFFIXES).id),
      () => act.setRoll(int(8), int(3), int(200) - 100),
      () => act.toggleExtra(),
      () => act.setSockets(int(9) - 1),
      () => act.setFiller(int(7), pickOne(['r01', 'gpw', ''])),
      () => act.clearFiller(int(7)),
      () => act.setCrafts(pickOne([[], [{ kind: 'meld', material: 'x', uses: 2 }]])),
      () => act.setName(pickOne(['', 'A name', 'y'.repeat(70)])),
      () => act.clear(),
    ];
    let checked = 0;
    for (let round = 0; round < 200; round++) {
      let state: PlannerState = null;
      for (let step = 0; step < 40; step++) {
        state = reducePlanner(state, pickOne(actions)(), RULES);
        if (state !== null) {
          expect(asPlannedItem(state)).toEqual(state);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
