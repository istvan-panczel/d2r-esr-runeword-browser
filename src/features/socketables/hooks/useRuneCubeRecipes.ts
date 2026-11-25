import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { runeCubeRecipes, type RuneCubeRecipe } from '../utils/runeCubeRecipes';

const CUBE_FILES = ['cube'] as const;

/**
 * Loads the `cube` game-data bundle and returns the Null Rune + crystal recipes by the rune they make; null until the
 * bundle and the crystals have loaded (or when the bundle failed to load). Call once on the screen and pass it down;
 * the cards render no cube line while it is null.
 */
export function useRuneCubeRecipes(): ReadonlyMap<string, readonly RuneCubeRecipe[]> | null {
  const cube = useGameData(CUBE_FILES);
  const crystalNames = useLiveQuery(async () => new Set((await db.crystals.toArray()).map((crystal) => crystal.name)), []);
  if (cube.status !== 'ready' || crystalNames === undefined) return null;
  return runeCubeRecipes(cube.data.cube.rows, crystalNames);
}
