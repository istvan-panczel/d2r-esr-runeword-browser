import { describe, expect, it } from 'vitest';
import { affix, AFFIXES as RULE_AFFIXES, P_SHARP, pick } from './plannerRules.mock';
import {
  clampRoll,
  defaultRolls,
  isRollableMod,
  modRange,
  modStats,
  plannedStats,
  resolvePlannedAffix,
  savedStatRanges,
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

  it('drops the length param a save does not store on the cold / poison / bleed min and max damage', () => {
    expect(savedStatRanges(P_COLD.mods[0] ?? mod('x', 0, 0))).toEqual([
      [54, 0, 3, 3],
      [55, 0, 5, 5],
      [56, 0, 50, 50],
    ]);
    // other params stay (an event skill's `skill << 6 | level`)
    expect(savedStatRanges(S_PROC.mods[0] ?? mod('x', 0, 0))).toEqual([[198, (1581 << 6) | 5, 5, 5]]);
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
    const planned = item({ affixes: [{ k: 'p', id: 77, name: 'Gone', rolls: [5] }, pickAt(S_PROC, [99])] });
    expect(plannedStats(planned, AFFIXES)).toEqual([{ id: 198, param: (1581 << 6) | 5, value: 5 }]);
  });
});

describe('resolvePlannedAffix', () => {
  it('resolves by kind + id + name, then by a unique name with as many mods', () => {
    expect(resolvePlannedAffix(pick(P_SHARP), RULE_AFFIXES)).toBe(P_SHARP);
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40 }, RULE_AFFIXES)).toBe(P_SHARP);
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40, rolls: [1] }, RULE_AFFIXES)).toBeUndefined();
    expect(resolvePlannedAffix({ ...pick(P_SHARP), name: 'Blunt' }, RULE_AFFIXES)).toBeUndefined();
    const twin = affix('p', 41, 'Sharp', { mods: P_SHARP.mods });
    expect(resolvePlannedAffix({ ...pick(P_SHARP), id: 40 }, [...RULE_AFFIXES, twin])).toBeUndefined();
  });
});
