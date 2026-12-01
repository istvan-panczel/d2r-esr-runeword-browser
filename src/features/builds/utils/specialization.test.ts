import { describe, expect, it } from 'vitest';
import type { SpecializationPerk, SpecializationRules, SpecializationTree } from '@/features/game-data/engine/schema';
import {
  levelForPerks,
  pickSpecializationTree,
  resolveSpecialization,
  specializationLevelHint,
  specializationPointsAt,
  specializationRows,
  toggleSpecializationPerk,
} from './specialization';

/** A tree of `rows` rows of three perks: stat names `<prefix>_1` … in row order, like the game's */
function tree(slug: string, prefix: string, rows = 5): SpecializationTree {
  const perks: SpecializationPerk[] = Array.from({ length: rows * 3 }, (_, index) => ({
    slug: `${slug}-${String(index + 1)}`,
    title: `${slug} ${String(index + 1)}`,
    description: '',
    row: Math.floor(index / 3) + 1,
    column: (index % 3) + 1,
    stat: index,
    statName: `${prefix}_${String(index + 1)}`,
  }));
  return { slug, name: slug, perks };
}

const SMITH = tree('blacksmith', 'blacksmithing');
const JEWELER = tree('jeweler', 'jeweler');
const TREES = [SMITH, JEWELER];
const perkOf = (source: SpecializationTree, n: number): SpecializationPerk => source.perks[n - 1];

const RULES: SpecializationRules = {
  pointLevels: [45, 60, 75, 90],
  unlockPoints: 1,
  maxPoints: 5,
  perksPerRow: 3,
  unlearnHint: '',
  shard: { code: 'u42', name: 'Mystical Shard', description: [] },
  token: { code: 'u43', name: 'Mystical Tesseract', description: [], levels: [45, 60, 75, 90] },
  shardsOnlyBeforeUnlock: true,
  shardDrops: [],
};

describe('resolveSpecialization', () => {
  it('finds the tree by slug and the perks by stat name, in tree order', () => {
    const resolved = resolveSpecialization({ tree: 'blacksmith', perks: ['blacksmithing_13', 'blacksmithing_2'] }, TREES);
    expect(resolved.tree).toBe(SMITH);
    expect(resolved.perks).toEqual([perkOf(SMITH, 2), perkOf(SMITH, 13)]);
    expect(resolved.unknown).toBe(0);
  });

  it('counts the perk ids the tree does not have', () => {
    const resolved = resolveSpecialization({ tree: 'blacksmith', perks: ['blacksmithing_2', 'blacksmithing_99', 'jeweler_1'] }, TREES);
    expect(resolved.perks).toEqual([perkOf(SMITH, 2)]);
    expect(resolved.unknown).toBe(2);
  });

  it('falls back to the tree of the first perk when the slug names none', () => {
    const resolved = resolveSpecialization({ tree: 'gemcutter', perks: ['jeweler_4'] }, TREES);
    expect(resolved.tree).toBe(JEWELER);
    expect(resolved.perks).toEqual([perkOf(JEWELER, 4)]);
  });

  it('has no tree when nothing matches', () => {
    expect(resolveSpecialization({ tree: 'gemcutter', perks: ['x_1'] }, TREES)).toEqual({ tree: null, perks: [], unknown: 1 });
    expect(resolveSpecialization({ tree: 'gemcutter', perks: [] }, TREES).tree).toBeNull();
  });
});

describe('pickSpecializationTree', () => {
  const pick = { tree: 'blacksmith', perks: ['blacksmithing_1'] };

  it('null clears the specialization', () => {
    expect(pickSpecializationTree(pick, null, TREES)).toBeNull();
  });

  it('the current tree keeps its perks', () => {
    expect(pickSpecializationTree(pick, SMITH, TREES)).toBe(pick);
  });

  it('another tree, or a first tree, starts without perks', () => {
    expect(pickSpecializationTree(pick, JEWELER, TREES)).toEqual({ tree: 'jeweler', perks: [] });
    expect(pickSpecializationTree(null, SMITH, TREES)).toEqual({ tree: 'blacksmith', perks: [] });
  });
});

describe('toggleSpecializationPerk', () => {
  it('picks a perk, stored in tree order', () => {
    const first = toggleSpecializationPerk({ tree: 'blacksmith', perks: [] }, SMITH, perkOf(SMITH, 13));
    expect(first).toEqual({ tree: 'blacksmith', perks: ['blacksmithing_13'] });
    expect(toggleSpecializationPerk(first, SMITH, perkOf(SMITH, 2)).perks).toEqual(['blacksmithing_2', 'blacksmithing_13']);
  });

  it('replaces the pick of the same row (one perk per row)', () => {
    const pick = { tree: 'blacksmith', perks: ['blacksmithing_1', 'blacksmithing_5'] };
    expect(toggleSpecializationPerk(pick, SMITH, perkOf(SMITH, 3)).perks).toEqual(['blacksmithing_3', 'blacksmithing_5']);
  });

  it('unpicks a picked perk', () => {
    const pick = { tree: 'blacksmith', perks: ['blacksmithing_1', 'blacksmithing_5'] };
    expect(toggleSpecializationPerk(pick, SMITH, perkOf(SMITH, 5)).perks).toEqual(['blacksmithing_1']);
  });

  it('never keeps more than one perk per row, so at most one per row in all', () => {
    let pick = toggleSpecializationPerk(null, SMITH, perkOf(SMITH, 1));
    for (const perk of SMITH.perks) pick = toggleSpecializationPerk(pick, SMITH, perk);
    // Every row ends on its last perk
    expect(pick.perks).toEqual(['blacksmithing_3', 'blacksmithing_6', 'blacksmithing_9', 'blacksmithing_12', 'blacksmithing_15']);
  });

  it('drops stored ids the tree does not have', () => {
    const pick = { tree: 'blacksmith', perks: ['blacksmithing_99', 'blacksmithing_1'] };
    expect(toggleSpecializationPerk(pick, SMITH, perkOf(SMITH, 4)).perks).toEqual(['blacksmithing_1', 'blacksmithing_4']);
  });
});

describe('specializationRows', () => {
  it('lists the row numbers top to bottom', () => {
    expect(specializationRows(SMITH)).toEqual([1, 2, 3, 4, 5]);
    expect(specializationRows({ ...SMITH, perks: [perkOf(SMITH, 13), perkOf(SMITH, 1)] })).toEqual([1, 5]);
  });
});

describe('points by level', () => {
  it('gives the unlock point plus one per point level reached', () => {
    expect(specializationPointsAt(RULES, 1)).toBe(1);
    expect(specializationPointsAt(RULES, 44)).toBe(1);
    expect(specializationPointsAt(RULES, 45)).toBe(2);
    expect(specializationPointsAt(RULES, 63)).toBe(3);
    expect(specializationPointsAt(RULES, 90)).toBe(5);
    expect(specializationPointsAt(RULES, 110)).toBe(5);
  });

  it('gives the level a number of perks needs', () => {
    expect(levelForPerks(RULES, 0)).toBe(1);
    expect(levelForPerks(RULES, 1)).toBe(1);
    expect(levelForPerks(RULES, 2)).toBe(45);
    expect(levelForPerks(RULES, 4)).toBe(75);
    expect(levelForPerks(RULES, 5)).toBe(90);
    expect(levelForPerks(RULES, 6)).toBeNull();
  });
});

describe('specializationLevelHint', () => {
  it('is null without a level or when the level gives enough points', () => {
    expect(specializationLevelHint(RULES, 5, undefined)).toBeNull();
    expect(specializationLevelHint(RULES, 4, 75)).toBeNull();
    expect(specializationLevelHint(RULES, 0, 1)).toBeNull();
    expect(specializationLevelHint(RULES, 1, 1)).toBeNull();
  });

  it('names the level the perks need and where the points come from', () => {
    expect(specializationLevelHint(RULES, 4, 60)).toBe(
      '4 perks need level 75 (the Mystical Tesseract gives 1 point, levels 45, 60, 75 and 90 one more each). This variant is level 60.'
    );
    expect(specializationLevelHint(RULES, 2, 30)).toContain('2 perks need level 45');
  });

  it('says so when no level gives that many points', () => {
    expect(specializationLevelHint(RULES, 6, 99)).toBe('6 perks are more than the 5 points a character can have.');
  });
});
