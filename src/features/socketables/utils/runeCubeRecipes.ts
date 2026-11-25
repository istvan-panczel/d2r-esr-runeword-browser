import type { CubeMergedRow } from '@/features/game-data/engine/schema';
import { encodeCubeState } from '@/features/game-data/utils/cube';

/** A cube recipe that makes a rune: its ingredients and the Cube Recipes page link that shows it */
export interface RuneCubeRecipe {
  /** Ingredient texts as cube.json writes them ("Null Rune", "Frozen Soul") */
  readonly inputs: readonly string[];
  /** `/cube-recipes?family=…&out="<rune>"`: the row's family, narrowed to the rows that give this rune */
  readonly href: string;
}

/**
 * The cube recipes that make one named rune, keyed by that rune: the merged cube.json rows, of any family and with any
 * ingredients, whose result is exactly a rune's name and that have no random pool (`odds`). ESR 3.3.04: "Null Rune +
 * Frozen Soul" → Moon Rune (the 14 Kanji runes), "Null Rune + Full Rejuv Potion" → Wo Rune, "Wo Rune + Full Rejuv
 * Potion" → Null Rune, "Blackmoor + Crushed Gem" → Mi Rune. The merged rows that cover many runes at once never name
 * one rune as their result, so they stay out: the upgrade chain ("2× the same rune" → "The next rune"), the downgrades
 * ("The rune one grade lower"), the Ancient Decal swaps ("Y Rune (an LoD rune)"), and the Crystal Can rows that hand a
 * Null Rune back next to the can.
 */
export function runeCubeRecipes(rows: readonly CubeMergedRow[], runeNames: ReadonlySet<string>): Map<string, RuneCubeRecipe[]> {
  const byRune = new Map<string, RuneCubeRecipe[]>();
  for (const row of rows) {
    if (!runeNames.has(row.output) || row.odds !== undefined) continue;
    const href = `/cube-recipes?${encodeCubeState({ search: '', input: '', output: `"${row.output}"`, qualities: [], family: row.family, craftBy: 'class' }).toString()}`;
    const recipes = byRune.get(row.output) ?? [];
    recipes.push({ inputs: row.inputs, href });
    byRune.set(row.output, recipes);
  }
  return byRune;
}
