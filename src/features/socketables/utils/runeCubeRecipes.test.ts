import { describe, it, expect } from 'vitest';
import type { CubeMergedRow } from '@/features/game-data/engine/schema';
import { runeCubeRecipes } from './runeCubeRecipes';

function row(inputs: string[], output: string, family = 'rune-conversion'): CubeMergedRow {
  return { family, group: 1, inputs, output, variants: 1, qualities: [] };
}

const CRYSTALS = new Set(['Frozen Soul', 'Enigmatic Cinnabar', 'Pulsing Opal', 'Shadow Quartz', 'Bleeding Stone']);

describe('runeCubeRecipes', () => {
  it('keys a Null Rune + crystal recipe by the rune it makes', () => {
    const recipes = runeCubeRecipes([row(['Null Rune', 'Frozen Soul'], 'Moon Rune')], CRYSTALS);
    expect([...recipes.keys()]).toEqual(['Moon Rune']);
    expect(recipes.get('Moon Rune')?.map((recipe) => recipe.inputs)).toEqual([['Null Rune', 'Frozen Soul']]);
  });

  it('keeps recipes with several crystals', () => {
    const inputs = ['Null Rune', 'Frozen Soul', 'Enigmatic Cinnabar', 'Pulsing Opal', 'Shadow Quartz'];
    expect(runeCubeRecipes([row(inputs, 'God Rune')], CRYSTALS).get('God Rune')?.[0].inputs).toEqual(inputs);
  });

  it('links the row family narrowed to the rune', () => {
    const recipe = runeCubeRecipes([row(['Null Rune', 'Frozen Soul'], 'Moon Rune')], CRYSTALS).get('Moon Rune')?.[0];
    expect(recipe?.href).toBe('/cube-recipes?family=rune-conversion&out=%22Moon+Rune%22');
  });

  it('leaves out rows with another ingredient than crystals', () => {
    const rows = [
      row(['Null Rune', 'Full Rejuv Potion'], 'Wo Rune'),
      row(['Null Rune', 'Frozen Soul', 'Full Rejuv Potion'], 'Odd Rune'),
      row(['Wo Rune', 'Full Rejuv Potion'], 'Null Rune'),
      row(['Blackmoor', 'Crushed Gem'], 'Mi Rune'),
    ];
    expect(runeCubeRecipes(rows, CRYSTALS).size).toBe(0);
  });

  it('needs the Null Rune and at least one crystal', () => {
    const rows = [
      row(['Frozen Soul', 'Bleeding Stone'], 'Moon Rune'),
      row(['Null Rune'], 'Moon Rune'),
      row(['Null Rune', 'Null Rune', 'Frozen Soul'], 'Moon Rune'),
    ];
    expect(runeCubeRecipes(rows, CRYSTALS).size).toBe(0);
  });

  it('collects several recipes for one rune in row order', () => {
    const recipes = runeCubeRecipes(
      [row(['Null Rune', 'Frozen Soul'], 'Moon Rune'), row(['Null Rune', 'Bleeding Stone'], 'Moon Rune')],
      CRYSTALS
    );
    expect(recipes.get('Moon Rune')?.map((recipe) => recipe.inputs[1])).toEqual(['Frozen Soul', 'Bleeding Stone']);
  });
});
