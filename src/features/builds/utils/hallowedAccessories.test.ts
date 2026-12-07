import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EnhanceBundle, SpecializationsBundle } from '@/features/game-data/engine/schema';
import { HALLOWED_ACCESSORIES_PERK, hasHallowedAccessories } from './hallowedAccessories';

describe('hasHallowedAccessories', () => {
  it('pins the perk id against specializations.json: the Jeweler perk that lets rings and amulets be sanctified', () => {
    const bundle = JSON.parse(readFileSync(resolve('public/game-data/specializations.json'), 'utf8')) as SpecializationsBundle;
    const matches = bundle.trees.flatMap((tree) =>
      tree.perks.filter((perk) => perk.statName === HALLOWED_ACCESSORIES_PERK).map((perk) => ({ tree: tree.slug, perk }))
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]?.tree).toBe('jeweler');
    expect(matches[0]?.perk.title).toBe('Hallowed Accessories');
    expect(matches[0]?.perk.description).toMatch(/sanctify rings and amulets/i);
  });

  it("is the perk enhance.json names for the amulets and rings, which take the jewels' outcomes", () => {
    const enhance = JSON.parse(readFileSync(resolve('public/game-data/enhance.json'), 'utf8')) as EnhanceBundle;
    expect(enhance.sanctification.item.code).toBe('jewl');
    expect(enhance.sanctification.perkItems?.perk).toEqual({ title: 'Hallowed Accessories', tree: 'Jeweler' });
    expect(enhance.sanctification.perkItems?.items.map((item) => item.code)).toEqual(['amul', 'ring']);
    expect(enhance.sanctification.once).toBe(true);
    expect(enhance.sanctificationOutcomes).toHaveLength(enhance.sanctification.rollRange);
  });

  it('is true only when the stored perks include it', () => {
    // no specialization: nothing to judge (the plain note)
    expect(hasHallowedAccessories({})).toBeUndefined();
    expect(hasHallowedAccessories({ specialization: { tree: 'jeweler', perks: ['jeweler_1'] } })).toBe(false);
    expect(hasHallowedAccessories({ specialization: { tree: 'jeweler', perks: ['jeweler_1', HALLOWED_ACCESSORIES_PERK] } })).toBe(true);
  });
});
