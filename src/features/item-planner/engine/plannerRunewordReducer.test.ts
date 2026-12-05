import { describe, expect, it } from 'vitest';
import type { PlannedItem } from '../model/plannedItem';
import { affixStatuses, itemProblems } from './plannerLegality';
import { baseChangeMessage, runewordRemovedMessage } from './plannerPreview';
import { plannerActions as act, reducePlanner, type PlannerAction, type PlannerState } from './plannerReducer';
import {
  AFFIXES,
  ARMOR,
  P_MECHANIC,
  P_SHARP,
  pick,
  planned,
  RULES,
  RUNEWORDS,
  RW_FOUR,
  RW_JEWEL,
  RW_ROWS,
  RW_STEEL,
  S_MIGHT,
  SWORD,
  TYPES,
} from './plannerRules.mock';

const run = (state: PlannerState, ...actions: PlannerAction[]) => actions.reduce<PlannerState>((s, a) => reducePlanner(s, a, RULES), state);
const must = (state: PlannerState): PlannedItem => {
  if (state === null) throw new Error('no item');
  return state;
};

const MAGIC = planned({ q: 'magic', affixes: [pick(P_SHARP), pick(S_MIGHT)] });
const STEEL = { key: 'Runeword1', name: 'Steel', rolls: [30, 25] };
const WITH_STEEL = must(run(MAGIC, act.setRuneword('Runeword1', 0)));

describe('setRuneword', () => {
  it('sets the row socket count, fills the sockets with its runes and starts the rolls at max', () => {
    expect(WITH_STEEL).toEqual({ ...MAGIC, sockets: 2, socketed: ['r01', 'r02'], rw: STEEL });
  });

  it('replaces the socket fillers and another runeword', () => {
    const filled = must(run(MAGIC, act.setSockets(3), act.setFiller(0, 'gsw')));
    expect(run(filled, act.setRuneword('Runeword1', 0))).toEqual(WITH_STEEL);
    expect(run(WITH_STEEL, act.setRuneword('Runeword2', 0))).toMatchObject({
      sockets: 4,
      socketed: ['r03', 'r04', 'r05', 'r06'],
      rw: { key: 'Runeword2', name: 'Four', rolls: [] },
    });
  });

  it('leaves the jewel sockets of a row empty', () => {
    expect(run(MAGIC, act.setRuneword('Runeword3', 1))).toMatchObject({ sockets: 3, socketed: ['r07', 'r08'], rw: { key: 'Runeword3' } });
  });

  it('refuses a rare item, a gem recipe, another item type, too many sockets and an unknown row', () => {
    const rare = planned({ affixes: [pick(P_SHARP)] });
    expect(run(rare, act.setRuneword('Runeword1', 0))).toBe(rare);
    expect(run(MAGIC, act.setRuneword('Runeword4', 0))).toBe(MAGIC);
    const armour = planned({ base: 'arm', q: 'magic', affixes: [] });
    expect(run(armour, act.setRuneword('Runeword2', 0))).toBe(armour);
    const low = planned({ q: 'magic', ilvl: 30, affixes: [] }); // 3 sockets at most
    expect(run(low, act.setRuneword('Runeword2', 0))).toBe(low);
    expect(run(MAGIC, act.setRuneword('Runeword1', 5))).toBe(MAGIC);
    expect(run(MAGIC, act.setRuneword('Nope', 0))).toBe(MAGIC);
  });

  it('with a Socketed affix: only a runeword of the same socket count', () => {
    const mechanic = must(run(planned({ q: 'magic', affixes: [] }), act.addAffix('p', P_MECHANIC.id))); // 3 sockets
    expect(run(mechanic, act.setRuneword('Runeword1', 0))).toBe(mechanic);
    expect(run(mechanic, act.setRuneword('Runeword3', 0))).toMatchObject({ sockets: 3, rw: { key: 'Runeword3' } });
  });

  it('stores the row that applies: the first that fits the base', () => {
    const rows = must(run(MAGIC, act.setRuneword('Runeword6', 1)));
    // the sword is melee: the first row (one mod, str 1-5) applies, whichever variant row was picked
    expect(rows.rw).toEqual({ key: 'Runeword6', name: 'Rows', rolls: [5] });
    expect(RW_ROWS.rows[0].mods).toHaveLength(1);
  });
});

describe('a runeword owns the sockets', () => {
  it('locks the socket count and the fillers', () => {
    expect(run(WITH_STEEL, act.setSockets(4))).toBe(WITH_STEEL);
    expect(run(WITH_STEEL, act.setFiller(0, 'r05'))).toBe(WITH_STEEL);
    expect(run(WITH_STEEL, act.clearFiller(1))).toBe(WITH_STEEL);
  });

  it('removing it keeps the count and empties the sockets', () => {
    expect(run(WITH_STEEL, act.removeRuneword())).toEqual({ ...MAGIC, sockets: 2 });
  });

  it('refuses an affix that would change the socket count, takes one that keeps it', () => {
    const one = must(run(WITH_STEEL, act.removeAffix(0)));
    expect(run(one, act.addAffix('p', P_MECHANIC.id))).toBe(one);
    expect(run(one, act.replaceAffix(0, S_MIGHT.id))).toEqual(one); // keeps the count: allowed
    const statuses = affixStatuses(one, SWORD, AFFIXES, TYPES);
    expect(statuses.prefixes.find((status) => status.affix === P_MECHANIC)?.reasons).toContain('runeword-sockets');
    const jewel = must(run(planned({ q: 'magic', affixes: [] }), act.setRuneword('Runeword3', 0)));
    expect(run(jewel, act.addAffix('p', P_MECHANIC.id))).toMatchObject({ sockets: 3, rw: { key: 'Runeword3' } });
    expect(affixStatuses(jewel, SWORD, AFFIXES, TYPES).prefixes.find((s) => s.affix === P_MECHANIC)?.reasons).not.toContain(
      'runeword-sockets'
    );
  });

  it('sets a rollable mod (clamped) and ignores a fixed one', () => {
    expect(run(WITH_STEEL, act.setRunewordRoll(0, 22))?.rw?.rolls).toEqual([22, 25]);
    expect(run(WITH_STEEL, act.setRunewordRoll(0, 99))?.rw?.rolls).toEqual([30, 25]);
    expect(run(WITH_STEEL, act.setRunewordRoll(1, 10))).toBe(WITH_STEEL);
    expect(run(WITH_STEEL, act.setRunewordRoll(5, 10))).toBe(WITH_STEEL);
  });
});

describe('changes that remove the runeword', () => {
  it('rare quality removes it and empties the sockets, with a message', () => {
    const rare = must(run(WITH_STEEL, act.setQuality('rare')));
    expect(rare).toEqual({ ...MAGIC, q: 'rare', sockets: 2 });
    expect(runewordRemovedMessage(WITH_STEEL, rare)).toBe(
      'Removed the runeword Steel: a runeword can be made in a magic item only. The sockets are empty now.'
    );
  });

  it('an item level with too few sockets removes it; one that keeps them does not', () => {
    const four = must(run(MAGIC, act.setRuneword('Runeword2', 0)));
    const low = must(run(four, act.setItemLevel(30)));
    expect(low).toEqual({ ...MAGIC, ilvl: 30, sockets: 3 });
    expect(runewordRemovedMessage(four, low)).toBe(
      'Removed the runeword Four: the base cannot have its 4 sockets at item level 30. The sockets are empty now.'
    );
    expect(run(WITH_STEEL, act.setItemLevel(10))).toEqual({ ...WITH_STEEL, ilvl: 10 });
    expect(runewordRemovedMessage(WITH_STEEL, must(run(WITH_STEEL, act.setItemLevel(10))))).toBeNull();
  });

  it('a base change keeps a runeword that fits the new base and drops one that does not, saying so', () => {
    const onArmour = must(run(WITH_STEEL, act.setBase('arm')));
    expect(onArmour.rw).toEqual(STEEL);
    expect(onArmour.socketed).toEqual(['r01', 'r02']);
    const four = must(run(MAGIC, act.setRuneword('Runeword2', 0)));
    const moved = must(run(four, act.setBase('arm')));
    expect(moved.rw).toBeUndefined();
    expect(moved.socketed).toBeUndefined();
    expect(baseChangeMessage(four, moved, ARMOR.name)).toContain('the runeword Four (it cannot be made in it; the sockets are empty now)');
  });

  it('a base change realigns the rolls with the row that applies there', () => {
    const rows = must(run(MAGIC, act.setRuneword('Runeword6', 0), act.setRunewordRoll(0, 2)));
    const bow = { ...SWORD, code: 'bow', ancestors: ['bow', 'weap'] };
    const rules = { ...RULES, bases: [...RULES.bases, bow] };
    expect(reducePlanner(rows, act.setBase('bow'), rules)).toMatchObject({ rw: { key: 'Runeword6', rolls: [2] } });
    expect(RW_ROWS.rows[1].mods?.[0]?.max).toBe(9);
  });
});

describe('load', () => {
  it('moves a key ESR changed and realigns the rolls', () => {
    const stored = { ...WITH_STEEL, rw: { key: 'Runeword77', name: 'Steel', rolls: [99] } };
    expect(run(null, act.load(stored))).toEqual(WITH_STEEL);
  });

  it('keeps an outdated runeword for the problems list', () => {
    const stored = { ...WITH_STEEL, rw: { key: 'Runeword77', name: 'Gone', rolls: [] } };
    expect(run(null, act.load(stored))).toEqual(stored);
  });
});

describe('itemProblems with a runeword', () => {
  const problems = (item: PlannedItem, base = SWORD) => itemProblems(item, base, AFFIXES, TYPES, RUNEWORDS);

  it('none for a runeword that fits', () => {
    expect(problems(WITH_STEEL)).toEqual([]);
    expect(itemProblems(WITH_STEEL, SWORD, AFFIXES, TYPES)).toEqual([]);
  });

  it('reports an outdated runeword, one for another base, a recipe that does not match and a roll out of range', () => {
    expect(problems({ ...WITH_STEEL, rw: { ...STEEL, key: 'X', name: 'Gone' } })).toEqual(['Outdated runeword: Gone']);
    const four = { ...MAGIC, sockets: 4, socketed: ['r03', 'r04', 'r05', 'r06'], rw: { key: 'Runeword2', name: 'Four', rolls: [] } };
    expect(problems({ ...four, base: 'arm' }, ARMOR)).toContain('Runeword "Four" cannot be made in ARM');
    expect(problems({ ...WITH_STEEL, socketed: ['r01'] })).toEqual([
      'Runeword "Steel": the item\'s sockets and runes do not match its recipe (2 sockets)',
    ]);
    expect(problems({ ...WITH_STEEL, rw: { ...STEEL, rolls: [40, 25] } })).toEqual([
      'Runeword "Steel": roll 40 is outside its range (20 to 30)',
    ]);
  });

  it('a jewel row is fine with its jewel sockets empty', () => {
    expect(problems(must(run(MAGIC, act.setRuneword('Runeword3', 0))))).toEqual([]);
    expect(RW_JEWEL.rows[0].jewels).toBe(1);
    expect(RW_FOUR.rows[0].sockets).toBe(4);
    expect(RW_STEEL.rows[0].itypes).toContain('tors');
  });
});
