import { describe, it, expect } from 'vitest';
import type { CubeMergedRow } from '@/features/game-data/engine/schema';
import { runeCubeRecipes } from './runeCubeRecipes';

function row(inputs: string[], output: string, family = 'rune-conversion', extra: Partial<CubeMergedRow> = {}): CubeMergedRow {
  return { family, group: 1, inputs, output, variants: 1, qualities: [], ...extra };
}

const RUNES = new Set(['I Rune', 'Mi Rune', 'Wo Rune', 'Null Rune', 'El Rune', 'Moon Rune', 'God Rune']);

describe('runeCubeRecipes', () => {
  it('keys a Null Rune + crystal recipe by the rune it makes', () => {
    const recipes = runeCubeRecipes([row(['Null Rune', 'Frozen Soul'], 'Moon Rune')], RUNES);
    expect([...recipes.keys()]).toEqual(['Moon Rune']);
    expect(recipes.get('Moon Rune')?.map((recipe) => recipe.inputs)).toEqual([['Null Rune', 'Frozen Soul']]);
  });

  it('keeps recipes with several crystals', () => {
    const inputs = ['Null Rune', 'Frozen Soul', 'Enigmatic Cinnabar', 'Pulsing Opal', 'Shadow Quartz'];
    expect(runeCubeRecipes([row(inputs, 'God Rune')], RUNES).get('God Rune')?.[0].inputs).toEqual(inputs);
  });

  it('links the row family narrowed to the rune', () => {
    const recipe = runeCubeRecipes([row(['Null Rune', 'Frozen Soul'], 'Moon Rune')], RUNES).get('Moon Rune')?.[0];
    expect(recipe?.href).toBe('/cube-recipes?family=rune-conversion&out=%22Moon+Rune%22');
  });

  it('keeps recipes with any ingredients, from any family', () => {
    const recipes = runeCubeRecipes(
      [
        row(['Null Rune', 'Full Rejuv Potion'], 'Wo Rune'),
        row(['Wo Rune', 'Full Rejuv Potion'], 'Null Rune'),
        row(['Blackmoor', 'Crushed Gem'], 'Mi Rune', 'gem-extras'),
      ],
      RUNES
    );
    expect(recipes.get('Wo Rune')?.[0].inputs).toEqual(['Null Rune', 'Full Rejuv Potion']);
    expect(recipes.get('Null Rune')?.[0].inputs).toEqual(['Wo Rune', 'Full Rejuv Potion']);
    expect(recipes.get('Mi Rune')?.[0].href).toBe('/cube-recipes?family=gem-extras&out=%22Mi+Rune%22');
  });

  it('leaves out rows that do not name one rune as their result', () => {
    const rows = [
      row(['2× the same rune (I Rune to Nu Rune, El Rune to Cham Rune)'], 'The next rune'),
      row(['A rune (U Rune to Wo Rune)'], 'The rune one grade lower'),
      row(['Ancient Decal (X -> Y) + X Rune (the ES rune named on the Decal)'], 'Y Rune (an LoD rune)'),
      row(['Crystal Can', 'Moon Rune'], 'The same Crystal Can (+50 Frozen Soul points) + Null Rune', 'crystal-can'),
      row(['Chipped Amethyst', 'Flag', 'Perfect Gem'], 'Perfect Amethyst', 'gem-extras'),
    ];
    expect(runeCubeRecipes(rows, RUNES).size).toBe(0);
  });

  it('leaves out random pools that can give the rune', () => {
    const rows = [row(['Pandora Box'], 'El Rune', 'secret', { odds: ['50%: El Rune', '50%: Ore Shards'] })];
    expect(runeCubeRecipes(rows, RUNES).size).toBe(0);
  });

  it('collects several recipes for one rune in row order', () => {
    const recipes = runeCubeRecipes(
      [row(['Null Rune', 'Frozen Soul'], 'Moon Rune'), row(['Null Rune', 'Bleeding Stone'], 'Moon Rune')],
      RUNES
    );
    expect(recipes.get('Moon Rune')?.map((recipe) => recipe.inputs[1])).toEqual(['Frozen Soul', 'Bleeding Stone']);
  });
});
