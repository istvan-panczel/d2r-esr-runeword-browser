import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SpecializationsBundle } from '@/features/game-data/engine/schema';
import { EXTRA_AFFIX_PERKS, extraAffixPerk } from './plannerLegality';

/** Straight and typographic apostrophes alike (ESR writes "Scribe’s Blessing") */
const plain = (text: string) => text.replace(/[’‘]/g, "'");

describe('the extra-affix perks (committed specializations.json)', () => {
  const bundle = JSON.parse(readFileSync(resolve('public/game-data/specializations.json'), 'utf8')) as SpecializationsBundle;

  // Pinned to ESR 3.3.04 (Blacksmith blacksmithing_7, Jeweler jeweler_7). After an ESR update a failure means the perk
  // moved, was renamed or no longer gives an extra modifier: find it on /specializations (tree, title, text), then update
  // EXTRA_AFFIX_PERKS in plannerLegality.ts (and extraAffixPerk's item types if the text names other items)
  it.each(Object.entries(EXTRA_AFFIX_PERKS))('pins %s to its tree, stat name, title and text', (_, perk) => {
    const tree = bundle.trees.find((entry) => entry.slug === perk.tree);
    expect(tree?.name, `no specializations.json tree "${perk.tree}"`).toBe(perk.treeName);
    const found = tree?.perks.find((entry) => entry.statName === perk.statName);
    expect(found === undefined ? undefined : plain(found.title), `the ${perk.tree} perk ${perk.statName} is no longer ${perk.title}`).toBe(
      perk.title
    );
    expect(found?.description, `${perk.title} no longer gives an additional modifier`).toMatch(/additional modifier/);
  });

  it('applies each to the items its text names', () => {
    const text = (statName: string) =>
      bundle.trees.flatMap((tree) => tree.perks).find((perk) => perk.statName === statName)?.description ?? '';
    expect(text(EXTRA_AFFIX_PERKS['scribes-blessing'].statName)).toMatch(/weapons and armor/);
    expect(text(EXTRA_AFFIX_PERKS['hidden-potential'].statName)).toMatch(/rings and amulets/);
    expect(extraAffixPerk({ ancestors: ['swor', 'weap'] })).toBe('scribes-blessing');
    expect(extraAffixPerk({ ancestors: ['tors', 'armo'] })).toBe('scribes-blessing');
    expect(extraAffixPerk({ ancestors: ['ring', 'misc'] })).toBe('hidden-potential');
    expect(extraAffixPerk({ ancestors: ['amul', 'misc'] })).toBe('hidden-potential');
  });
});
