import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { runeCubeRecipes, type RuneCubeRecipe } from '../utils/runeCubeRecipes';

const CUBE_FILES = ['cube'] as const;

/** The names of every rune on the page (ES, LoD and Kanji runes) */
async function loadRuneNames(): Promise<Set<string>> {
  const [esrRunes, lodRunes, kanjiRunes] = await Promise.all([db.esrRunes.toArray(), db.lodRunes.toArray(), db.kanjiRunes.toArray()]);
  return new Set([...esrRunes, ...lodRunes, ...kanjiRunes].map((rune) => rune.name));
}

/**
 * Loads the `cube` game-data bundle and returns the recipes that make a rune, by the rune they make; null until the
 * bundle and the rune names have loaded (or when the bundle failed to load). Call once on the screen and pass it down;
 * the cards render no cube line while it is null.
 */
export function useRuneCubeRecipes(): ReadonlyMap<string, readonly RuneCubeRecipe[]> | null {
  const cube = useGameData(CUBE_FILES);
  const runeNames = useLiveQuery(loadRuneNames, []);
  if (cube.status !== 'ready' || runeNames === undefined) return null;
  return runeCubeRecipes(cube.data.cube.rows, runeNames);
}
