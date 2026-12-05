import { describe, expect, it } from 'vitest';
import { affix, AFFIXES as RULE_AFFIXES, P_SHARP, pick } from './plannerRules.mock';
import {
  clampRoll,
  defaultRolls,
  isRollableMod,
  modRange,
  modStats,
  plannedStats,
  affixSignature,
  resolvePlannedAffix,
} from './plannerStats';
import { A_LIFE, AFFIXES, item, mod, P_COLD, P_DIABLO, P_ED, P_SOCKET, pickAt, S_PROC, S_REVERSED, S_STR } from './plannerText.mock';

describe('isRollableMod / modRange / clampRoll', () => {
  it('rolls a mod with a ranged entry, not fixed pairs, procs or text-only mods', () => {
    expect(isRollableMod(P_ED.mods[0] ?? mod('x', 0, 0))).toBe(true);
    expect(isRollableMod(S_REVERSED.mods[0] ?? mod('x', 0, 0))).toBe(true);
    // a pair's min and max differ, but its entries are fixed
    expect(
      isRollableMod(
        mod('dmg-fire', 20, 45, [
          [48, 0, 20, 20],
          [49, 0, 45, 45],
        ])
      )
    ).toBe(false);
    expect(isRollableMod(S_PROC.mods[0] ?? mod('x', 0, 0))).toBe(false);
    expect(isRollableMod(P_SOCKET.mods[0] ?? mod('x', 0, 0))).toBe(false);
  });

  it('gives a rollable mod its range low to high, a reversed one included; null otherwise', () => {
    expect(modRange(mod('dmg-ac', -25, -50, [[120, 0, -25, -50]]))).toEqual([-50, -25]);
    expect(modRange(mod('str', 5, 10, [[0, 0, 5, 10]]))).toEqual([5, 10]);
    expect(modRange(mod('dmg-demon', 151, 150, [[121, 0, 151, 150]]))).toEqual([150, 151]);
    expect(
      modRange(
        mod('dmg-fire', 20, 45, [
          [48, 0, 20, 20],
          [49, 0, 45, 45],
        ])
      )
    ).toBeNull();
  });

  it('clamps and rounds rolls; a mod that is not rollable keeps its max', () => {
    const str = mod('str', 5, 10, [[0, 0, 5, 10]]);
    expect(clampRoll(str, 12)).toBe(10);
    expect(clampRoll(str, 6.6)).toBe(7);
    expect(clampRoll(str, Number.NaN)).toBe(10);
    expect(clampRoll(mod('dmg-ac', -25, -50, [[120, 0, -25, -50]]), -60)).toBe(-50);
    expect(clampRoll(mod('sock', 3, 3, undefined, 'Socketed (3)'), 5)).toBe(3);
    expect(defaultRolls(S_REVERSED)).toEqual([-50]);
  });
});

describe('saved stats of a mod', () => {
  it('takes the roll for ranged entries (clamped) and the value for fixed ones', () => {
    const def = mod('ac%', 20, 30, [
      [16, 0, 20, 30],
      [31, 0, 5, 5],
    ]);
    expect(modStats(def, 25)).toEqual([
      { id: 16, param: 0, value: 25 },
      { id: 31, param: 0, value: 5 },
    ]);
    expect(modStats(def, 99)[0]?.value).toBe(30);
    expect(modStats(def, undefined)[0]?.value).toBe(30);
    expect(modStats(mod('dmg-ac', -25, -50, [[120, 0, -25, -50]]), -30)).toEqual([{ id: 120, param: 0, value: -30 }]);
    expect(modStats(mod('dmg-ac', -25, -50, [[120, 0, -25, -50]]), 0)).toEqual([{ id: 120, param: 0, value: -25 }]);
    expect(modStats(P_SOCKET.mods[0] ?? mod('x', 0, 0), 3)).toEqual([]);
  });

  it('passes the param of each entry through (an event skill keeps its `skill << 6 | level`)', () => {
    expect(modStats(P_COLD.mods[0] ?? mod('x', 0, 0), undefined)).toEqual([
      { id: 54, param: 0, value: 3 },
      { id: 55, param: 0, value: 5 },
      { id: 56, param: 0, value: 50 },
    ]);
    expect(modStats(S_PROC.mods[0] ?? mod('x', 0, 0), undefined)).toEqual([{ id: 198, param: (1581 << 6) | 5, value: 5 }]);
  });

  it('gives one roll to every ranged entry of a mod (all resistances)', () => {
    const allRes = mod('res-all', 10, 20, [
      [39, 0, 10, 20],
      [41, 0, 10, 20],
    ]);
    expect(modStats(allRes, 15).map((stat) => stat.value)).toEqual([15, 15]);
  });
});

describe('plannedStats', () => {
  it('adds the affixes at their rolls, sorted by stat id and param like a save', () => {
    const planned = item({ affixes: [pickAt(S_STR, [7]), pickAt(P_ED, [45]), pickAt(A_LIFE, [12]), pickAt(P_DIABLO)] });
    expect(plannedStats(planned, AFFIXES)).toEqual([
      { id: 0, param: 0, value: 7 },
      { id: 7, param: 0, value: 12 },
      { id: 17, param: 0, value: 45 },
      { id: 18, param: 0, value: 45 },
      { id: 152, param: 0, value: 1 },
    ]);
  });

  it('leaves out an outdated affix and ignores the stored roll of a fixed mod', () => {
    const planned = item({ affixes: [{ k: 'p', id: 77, name: 'Gone', sig: '1:x', rolls: [5] }, pickAt(S_PROC, [99])] });
    expect(plannedStats(planned, AFFIXES)).toEqual([{ id: 198, param: (1581 << 6) | 5, value: 5 }]);
  });
});

describe('affixSignature', () => {
  it('writes the level, the mods with their params, the item types, the group, rare and the class', () => {
    expect(affixSignature(P_SHARP, RULE_AFFIXES)).toBe('1:dmg%,att|weap|g1|r');
    const skilled = affix('p', 1, 'Skilled', {
      lvl: 48,
      mods: [{ prop: 'skilltab', param: '3', min: 1, max: 1 }],
      itypes: ['amul', 'orb'],
      group: 7,
      rare: false,
      cls: 'sor',
    });
    expect(affixSignature(skilled, [skilled])).toBe('48:skilltab=3|amul,orb|g7|sor');
  });

  it('leaves out the ranges and the frequency (a rebalance keeps the affix), numbering rows alike in the rest', () => {
    const rebalanced = { ...P_SHARP, freq: 99, mods: P_SHARP.mods.map((entry) => ({ ...entry, min: 1, max: 999 })) };
    expect(affixSignature(rebalanced, [rebalanced])).toBe(affixSignature(P_SHARP, RULE_AFFIXES));
    // two rows alike but for their ranges (ESR's Valkyrie's +2 / +3): the second is #2 in file order
    const plus2 = affix('p', 387, "Valkyrie's", { group: 30, mods: [mod('ama', 2, 2)] });
    const plus3 = affix('p', 391, "Valkyrie's", { group: 30, mods: [mod('ama', 3, 3)], freq: 4 });
    const list = [plus2, P_SHARP, plus3];
    expect([affixSignature(plus2, list), affixSignature(plus3, list)]).toEqual(['1:ama|weap|g30|r', '1:ama|weap|g30|r#2']);
  });
});

describe('resolvePlannedAffix', () => {
  it('resolves by kind + id + name + signature, then by the only affix with that name and signature', () => {
    expect(resolvePlannedAffix(pick(P_SHARP), RULE_AFFIXES)).toBe(P_SHARP);
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40 }, RULE_AFFIXES)).toBe(P_SHARP);
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40, sig: '1:dmg%' }, RULE_AFFIXES)).toBeUndefined();
    expect(resolvePlannedAffix({ ...pick(P_SHARP), name: 'Blunt' }, RULE_AFFIXES)).toBeUndefined();
    // the same row with another signature (ESR changed the affix) is outdated
    expect(resolvePlannedAffix({ ...pick(P_SHARP), sig: '5:dmg%,att' }, RULE_AFFIXES)).toBeUndefined();
    // a twin of another group, item type or class is another affix
    const otherGroup = affix('p', 41, 'Sharp', { mods: P_SHARP.mods });
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40 }, [...RULE_AFFIXES, otherGroup])).toBe(P_SHARP);
    // a twin alike in everything but its ranges is told apart by its place among them (#2)
    const twin = affix('p', 41, 'Sharp', { mods: P_SHARP.mods, group: P_SHARP.group });
    const withTwin = [...RULE_AFFIXES, twin];
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40 }, withTwin)).toBe(P_SHARP);
    expect(resolvePlannedAffix({ k: 'p', id: 99, name: 'Sharp', sig: affixSignature(twin, withTwin) }, withTwin)).toBe(twin);
  });

  it('follows a shifted id among same-name rows of different stats or tiers (of Sentence, Puncturing)', () => {
    const pierce = (id: number, prop: string, lvl = 30) =>
      affix('s', id, 'of Sentence', { lvl, mods: [{ prop, param: null, min: 5, max: 10, stats: [[0, 0, 5, 10]] }] });
    const before = [pierce(277, 'pierce-fire'), pierce(278, 'pierce-cold'), pierce(279, 'pierce-ltng'), pierce(280, 'pierce-pois')];
    const coldPick = pick(before[1] ?? pierce(0, 'x'));
    // ESR inserts a row before them: every id moves by one
    const after = [pierce(277, 'pierce-mag'), ...before.map((row) => ({ ...row, id: row.id + 1 }))];
    expect(resolvePlannedAffix(coldPick, after)).toEqual({ ...before[1], id: 279 });
    // the old id now holds another stat under the same name: not taken
    expect(resolvePlannedAffix(coldPick, after)?.mods[0]?.prop).toBe('pierce-cold');
    // tiers of one stat under one name (Puncturing) differ by level
    const tiers = [pierce(63, 'pierce-fire', 10), pierce(64, 'pierce-fire', 20)];
    const tierPick = pick(tiers[1] ?? pierce(0, 'x'));
    const shifted = [pierce(63, 'pierce-fire', 5), ...tiers.map((row) => ({ ...row, id: row.id + 1 }))];
    expect(resolvePlannedAffix(tierPick, shifted)?.lvl).toBe(20);
    expect(resolvePlannedAffix(tierPick, shifted)?.id).toBe(65);
  });
});
