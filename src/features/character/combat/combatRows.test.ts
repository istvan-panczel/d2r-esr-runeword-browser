import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { CombatArea, CombatBundle } from '@/features/game-data/engine/schema';
import { hitChance } from '@/features/modifiers/utils/modifierMath';
import {
  attackRatingNeeded,
  bossTarget,
  buildCombatSections,
  chanceToBeHit,
  chanceToHit,
  defenseNeeded,
  editedFor,
  MONSTER_ATTACKS,
  neededValues,
  poolTarget,
  prepareCombatData,
  reducedDefense,
  type CombatPlayer,
  type CombatRow,
} from './combatRows';
import { withPlayerCount } from './monsterStats';

// The committed bundle (ESR 3.4); bundleIntegrity.test.ts checks it matches the generator
const bundle = JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data/combat.json'), 'utf-8')) as CombatBundle;
const data = prepareCombatData(bundle);

const areaNamed = (name: string, tier?: number): CombatArea => {
  const area = bundle.areas.find((entry) => entry.name === name && entry.tier === tier);
  if (area === undefined) throw new Error(`no area ${name}`);
  return area;
};
const bossNamed = (id: string) => {
  const boss = bundle.bosses.find((entry) => entry.id === id);
  if (boss === undefined) throw new Error(`no boss ${id}`);
  return boss;
};
const hellPool = (area: CombatArea) => {
  const pool = area.pools[2];
  if (pool === null) throw new Error(`${area.name} has no Hell pool`);
  return pool;
};

/** The sanity player of the research notes (test-fixtures ground truth _hit-chance/sanity.py) */
const STRONG: CombatPlayer = { attackRating: 61_474, defense: 73_276 };

describe('combat.json worked examples', () => {
  // ESR 3.4: monstats.txt blackknight5 A1TH(H) 190 → 240; monlvl.txt level 88 L-TH(H) 27,468 × 240 / 100 = 65,923
  it('Worldstone Keep Level 2 (Hell): monster level 88; the Death Knight (attack rating 65,923) is its weakest attacker', () => {
    const pool = hellPool(areaNamed('Worldstone Keep Level 2'));
    expect(pool[0]).toBe(88);
    expect(pool[2]).toEqual([2580, 3548, 4677]);
    expect(pool[3]?.[0]).toBe(65_923);
  });

  it('Chasm of Horrors (Tier 1): monster level 100, defense 4,685, attack rating 620,520', () => {
    const pool = hellPool(areaNamed('Chasm of Horrors', 1));
    expect(pool.slice(0, 4)).toEqual([100, 4, [4685, 4685, 4685], [620_520, 620_520, 620_520]]);
  });

  it('bosses: The Lich King, the tier 1 map bosses, Baal', () => {
    expect(bossNamed('thelichking').stats[2]).toEqual([110, 10_500, 2_743_440]);
    for (const boss of bundle.bosses.filter((entry) => entry.group === 'map' && entry.tier === 1))
      expect(boss.stats[2]).toEqual([110, 4200, 1_567_680]);
    expect(bossNamed('baalcrab').stats[2]).toEqual([99, 6293, 153_660]);
  });

  it('champion / unique bonuses from monumod.txt, levels +2 / +3', () => {
    expect(bundle.modifiers).toEqual({
      champion: { level: 2, attack: 75 },
      unique: { level: 3, attack: 100 },
      minion: { level: 3, attack: 50 },
    });
  });

  it('maps are Hell only, five tiers at monster level 100 to 108', () => {
    const maps = bundle.areas.filter((area) => area.tier !== undefined);
    for (const area of maps) expect(area.pools.slice(0, 2)).toEqual([null, null]);
    expect([...new Set(maps.map((area) => `${String(area.tier)}:${String(hellPool(area)[0])}`))].sort()).toEqual([
      '1:100',
      '2:102',
      '3:104',
      '4:106',
      '5:108',
    ]);
  });
});

describe('poolTarget', () => {
  const t1 = hellPool(areaNamed('Chasm of Horrors', 1));

  it('a champion is two levels up with +75% attack rating, a unique three with +100%', () => {
    const champion = poolTarget(data, t1, 2, 'champion', null);
    expect(champion.level).toBe(102);
    // harbingerofpestillence at monster level 102, straight from the tables: AC(H) 250 × L-AC(H) 1918 / 100
    expect(champion.defense[1]).toBe(Math.floor((250 * 1918) / 100));
    const unique = poolTarget(data, t1, 2, 'unique', null);
    expect(unique.level).toBe(103);
    expect(unique.attack?.[1]).toBeGreaterThan(2 * 620_520);
  });

  it('a regular pool is passed through', () => {
    const regular = poolTarget(data, t1, 2, 'regular', [20, 100]);
    expect(regular.defense).toEqual([4685, 4685, 4685]);
    expect(regular.attack).toEqual([620_520, 620_520, 620_520]);
    expect(regular.randomBonus).toEqual([20, 100]);
  });
});

describe('sanity targets (AR 61,474, defense 73,276)', () => {
  const t1 = hellPool(areaNamed('Chasm of Horrors', 1));

  // The chance to be hit uses the monsters' own curve since ESR 3.4 (attack-rating.toml [defense_curve], pivot 5,
  // steepness 0.75): floor(100 × r^0.75 / (r^0.75 + 5^0.75)) with r = monster attack rating ÷ your defense
  it('hits a Tier 1 regular 86% and is hit by it 59% (620,520 ÷ 73,276 = 8.47×; 76% on the one curve of ESR 3.3)', () => {
    const target = poolTarget(data, t1, 2, 'regular', null);
    expect(chanceToHit(data, target, STRONG, 'regular')?.median).toBe(86);
    expect(chanceToBeHit(data, target, STRONG)?.median).toBe(59);
  });

  it('Tier 1 champions hit it 69% (attack rating 1,106,700) and uniques 71% (1,276,560)', () => {
    const beHit = (kind: 'champion' | 'unique') => chanceToBeHit(data, poolTarget(data, t1, 2, kind, null), STRONG)?.median;
    expect(beHit('champion')).toBe(69);
    expect(beHit('unique')).toBe(71);
  });

  it('Hell Act 5 regulars (median) hit it 23 to 36%, the strongest 51% in three areas; the Lich King 81%', () => {
    const act5 = bundle.areas.filter((area) => area.tier === undefined && area.act === 4 && area.pools[2] !== null);
    expect(act5.length).toBeGreaterThan(10);
    const medians: number[] = [];
    const above40: string[] = [];
    for (const area of act5) {
      const beHit = chanceToBeHit(data, poolTarget(data, hellPool(area), 2, 'regular', null), STRONG);
      medians.push(beHit?.median ?? -1);
      if ((beHit?.high ?? 0) > 40) above40.push(`${area.name} ${String(beHit?.high)}`);
    }
    // 75,359 ÷ 73,276 = 1.03× → 23% (Bloody Foothills) up to 175,387 ÷ 73,276 = 2.39× → 36% (Arreat Summit)
    expect([Math.min(...medians), Math.max(...medians)]).toEqual([23, 36]);
    // ESR 3.4: a monster type with attack rating 394,290 (5.38×) in these three
    expect(above40).toEqual(['Frigid Highlands 51', 'Arreat Plateau 51', 'Frozen Tundra 51']);
    const lich = bossTarget(bossNamed('thelichking'), 2);
    expect(lich && chanceToBeHit(data, lich, STRONG)?.median).toBe(81);
  });

  it('defense 2,430 is hit 79 to 95% by the median monster of every Hell Act 5 area and map', () => {
    const weak: CombatPlayer = { defense: 2430 };
    const hell = bundle.areas.filter((area) => (area.tier !== undefined || area.act === 4) && area.pools[2]?.[3] != null);
    const medians = hell.map((area) => chanceToBeHit(data, poolTarget(data, hellPool(area), 2, 'regular', null), weak)?.median ?? -1);
    // 75,359 ÷ 2,430 = 31× → 79% (Bloody Foothills); every map 620,520 ÷ 2,430 = 255× and up → 95%
    expect([Math.min(...medians), Math.max(...medians)]).toEqual([79, 95]);
  });
});

describe('target defense modifiers', () => {
  it('−% Target Defense lowers defense, halved against uniques and bosses', () => {
    expect(reducedDefense(1000, 40, false)).toBe(600);
    expect(reducedDefense(1000, 40, true)).toBe(800);
    expect(reducedDefense(1000, 150, false)).toBe(0);
    const t1 = poolTarget(data, hellPool(areaNamed('Chasm of Horrors', 1)), 2, 'regular', null);
    const with50 = chanceToHit(data, t1, { attackRating: 61_474, targetDefenseReductionPercent: 50 }, 'regular')?.median;
    expect(with50).toBe(hitChance(61_474, Math.floor(4685 / 2), data.facts));
  });

  it('Ignore Target’s Defense hits 100% and is flagged as unsure on bosses', () => {
    const player: CombatPlayer = { attackRating: 1000, ignoreTargetDefense: true };
    const sections = buildCombatSections(data, player, { difficulty: 2, kind: 'regular' });
    const rows: CombatRow[] = sections.flatMap((section) => section.groups.flatMap((group) => group.rows));
    expect(rows.every((row) => row.hit?.median === 100)).toBe(true);
    expect(rows.filter((row) => row.ignoreDefenseUnsure).every((row) => row.key.startsWith('boss:'))).toBe(true);
    expect(rows.some((row) => row.ignoreDefenseUnsure)).toBe(true);
  });
});

describe('buildCombatSections', () => {
  it('Hell: campaign by act, maps by tier, bosses; Normal has no maps and only act bosses', () => {
    const hell = buildCombatSections(data, STRONG, { difficulty: 2, kind: 'regular' });
    expect(hell.map((section) => section.key)).toEqual(['campaign', 'maps', 'bosses']);
    expect(hell[0]?.groups.map((group) => group.title)).toEqual(['Act 1', 'Act 2', 'Act 3', 'Act 4', 'Act 5']);
    expect(hell[1]?.groups.map((group) => group.title)).toEqual(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5']);
    const normal = buildCombatSections(data, STRONG, { difficulty: 0, kind: 'regular' });
    expect(normal.map((section) => section.key)).toEqual(['campaign', 'bosses']);
    expect(normal[1]?.groups.map((group) => group.key)).toEqual(['act']);
  });

  it('without a player every chance is null', () => {
    const rows = buildCombatSections(data, {}, { difficulty: 1, kind: 'champion' }).flatMap((section) =>
      section.groups.flatMap((group) => group.rows)
    );
    expect(rows.length).toBeGreaterThan(100);
    expect(rows.every((row) => row.hit === null && row.beHit === null)).toBe(true);
  });

  it('casters-only pools have no chance to be hit', () => {
    const rows = buildCombatSections(data, STRONG, { difficulty: 2, kind: 'regular' }).flatMap((section) =>
      section.groups.flatMap((group) => group.rows)
    );
    for (const row of rows) if (row.target.attack === null) expect(row.beHit).toBeNull();
  });
});

describe('needed values', () => {
  it('attack rating for 75% / 95% hits is the curve inverted (r = 8 and r ≈ 37.5 above the pivot)', () => {
    const ar75 = attackRatingNeeded(75, 4685, data);
    expect(ar75).not.toBeNull();
    expect(hitChance(ar75 ?? 0, 4685, data.facts)).toBe(75);
    expect(hitChance((ar75 ?? 0) - 1, 4685, data.facts)).toBe(74);
    expect(Math.round((ar75 ?? 0) / 4685)).toBe(8);
  });

  it('defense for at most 25% / 5% to be hit is the smallest such defense', () => {
    for (const chance of [25, 5]) {
      const defense = defenseNeeded(chance, 620_520, data);
      expect(defense).not.toBeNull();
      expect(hitChance(620_520, defense ?? 0, data.facts, MONSTER_ATTACKS)).toBeLessThanOrEqual(chance);
      expect(hitChance(620_520, (defense ?? 0) - 1, data.facts, MONSTER_ATTACKS)).toBeGreaterThan(chance);
    }
    // On the monsters' curve 25% needs r below 1.24 and 5% r below 0.128
    expect(defenseNeeded(25, 620_520, data)).toBe(500_569);
    expect(defenseNeeded(5, 620_520, data)).toBe(4_865_057);
    expect(defenseNeeded(100, 1000, data)).toBe(0);
  });

  it('neededValues against a boss halves −% Target Defense and has a defense goal per chance', () => {
    const lich = bossTarget(bossNamed('thelichking'), 2);
    if (lich === null) throw new Error('no Lich King in Hell');
    const plain = neededValues(data, lich, {}, 'regular');
    const reduced = neededValues(data, lich, { targetDefenseReductionPercent: 50 }, 'regular');
    expect(plain.attackRating.map((entry) => entry.chance)).toEqual([75, 95]);
    expect(reduced.attackRating[0]?.typical).toBe(attackRatingNeeded(75, 7875, data));
    expect(plain.defense.map((entry) => entry.chance)).toEqual([25, 5]);
    expect(plain.defense[0]?.typical).toBe(defenseNeeded(25, 2_743_440, data));
  });
});

describe('editedFor', () => {
  it('keeps an edit while the character value it was typed over stays the same', () => {
    expect(editedFor(null, 100)).toBeNull();
    expect(editedFor({ value: '5000', over: 100 }, 100)).toBe('5000');
    expect(editedFor({ value: '5000', over: 100 }, 200)).toBeNull();
    expect(editedFor({ value: true, over: undefined }, undefined)).toBe(true);
  });
});

describe('players', () => {
  const t1 = hellPool(areaNamed('Chasm of Horrors', 1));

  it('adds 6.25% attack rating per player above one in Nightmare and Hell, nothing in Normal', () => {
    expect(withPlayerCount(620_520, 1, 2)).toBe(620_520);
    expect(withPlayerCount(620_520, 2, 2)).toBe(659_302);
    expect(withPlayerCount(620_520, 8, 2)).toBe(891_997);
    expect(withPlayerCount(1000, 8, 1)).toBe(1437);
    expect(withPlayerCount(1000, 8, 0)).toBe(1000);
    expect(withPlayerCount(1000, 99, 2)).toBe(1437);
    expect(withPlayerCount(1000, 0, 2)).toBe(1000);
  });

  it('raises the chance to be hit and leaves the defense, the level and the chance to hit alone', () => {
    const one = poolTarget(data, t1, 2, 'regular', null);
    const eight = poolTarget(data, t1, 2, 'regular', null, 8);
    expect(eight.attack).toEqual([891_997, 891_997, 891_997]);
    expect(eight.defense).toEqual(one.defense);
    expect(eight.level).toBe(one.level);
    expect(chanceToHit(data, eight, STRONG, 'regular')).toEqual(chanceToHit(data, one, STRONG, 'regular'));
    // 620,520 ÷ 73,276 = 8.47× → 59%; 891,997 ÷ 73,276 = 12.17× → 66%
    expect(chanceToBeHit(data, one, STRONG)?.median).toBe(59);
    expect(chanceToBeHit(data, eight, STRONG)?.median).toBe(66);
  });

  it('scales a boss and the rows of the table, and asks for more defense', () => {
    const lich = bossTarget(bossNamed('thelichking'), 2);
    const lich8 = bossTarget(bossNamed('thelichking'), 2, 8);
    expect(lich8?.attack?.[1]).toBe(withPlayerCount(lich?.attack?.[1] ?? 0, 8, 2));
    const find = (players: number) =>
      buildCombatSections(data, STRONG, { difficulty: 2, kind: 'regular', players })
        .flatMap((section) => section.groups.flatMap((group) => group.rows))
        .find((row) => row.name === 'Chasm of Horrors');
    expect(find(8)?.beHit?.median).toBe(66);
    expect(find(1)?.beHit?.median).toBe(59);
    const need = (players: number) =>
      neededValues(data, poolTarget(data, t1, 2, 'regular', null, players), STRONG, 'regular').defense[0]?.typical ?? 0;
    expect(need(8)).toBeGreaterThan(need(1));
  });
});
