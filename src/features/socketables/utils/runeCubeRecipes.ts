import type { CubeMergedRow } from '@/features/game-data/engine/schema';
import { encodeCubeState } from '@/features/game-data/utils/cube';

/** The rune every "make this rune" recipe of the Rune upgrades family starts from */
export const NULL_RUNE = 'Null Rune';

/** A cube recipe that makes a rune: its ingredients and the Cube Recipes page link that shows it */
export interface RuneCubeRecipe {
  /** Ingredient texts as cube.json writes them ("Null Rune", "Frozen Soul") */
  readonly inputs: readonly string[];
  /** `/cube-recipes?family=…&out="<rune>"`: the row's family, narrowed to the rows that give this rune */
  readonly href: string;
}

/**
 * The rune recipes of the cube bundle that take a Null Rune plus one or more crystals ("Null Rune + Frozen Soul" →
 * Moon Rune, "Null Rune + Frozen Soul + Enigmatic Cinnabar + …" → God Rune), keyed by the rune they make (the merged
 * row's output). Rows with any other ingredient (the Null Rune + Full Rejuv Potion → Wo Rune conversion) are left out.
 */
export function runeCubeRecipes(rows: readonly CubeMergedRow[], crystalNames: ReadonlySet<string>): Map<string, RuneCubeRecipe[]> {
  const byRune = new Map<string, RuneCubeRecipe[]>();
  for (const row of rows) {
    const others = row.inputs.filter((input) => input !== NULL_RUNE);
    if (others.length === 0 || others.length !== row.inputs.length - 1) continue;
    if (!others.every((input) => crystalNames.has(input))) continue;
    const href = `/cube-recipes?${encodeCubeState({ search: '', input: '', output: `"${row.output}"`, qualities: [], family: row.family, craftBy: 'class' }).toString()}`;
    const recipes = byRune.get(row.output) ?? [];
    recipes.push({ inputs: row.inputs, href });
    byRune.set(row.output, recipes);
  }
  return byRune;
}
