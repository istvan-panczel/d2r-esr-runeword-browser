import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SpecializationsBundle } from '@/features/game-data/engine/schema';
import { hasPowerOverwhelming, POWER_OVERWHELMING_PERK } from './powerOverwhelming';

describe('hasPowerOverwhelming', () => {
  it('pins the perk id against specializations.json: the Archaeologist perk that allows runewords in magic items', () => {
    const bundle = JSON.parse(readFileSync(resolve('public/game-data/specializations.json'), 'utf8')) as SpecializationsBundle;
    const matches = bundle.trees.flatMap((tree) =>
      tree.perks.filter((perk) => perk.statName === POWER_OVERWHELMING_PERK).map((perk) => ({ tree: tree.slug, perk }))
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]?.tree).toBe('archaeologist');
    expect(matches[0]?.perk.title).toBe('Power Overwhelming');
    expect(matches[0]?.perk.description).toMatch(/runewords in magic items/i);
  });

  it('is true only when the stored perks include it', () => {
    expect(hasPowerOverwhelming({})).toBeUndefined();
    expect(hasPowerOverwhelming({ specialization: { tree: 'archaeologist', perks: ['archaeology_1'] } })).toBe(false);
    expect(hasPowerOverwhelming({ specialization: { tree: 'archaeologist', perks: ['archaeology_1', POWER_OVERWHELMING_PERK] } })).toBe(
      true
    );
  });
});
