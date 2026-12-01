// Pure helpers for a variant's specialization: resolving the stored ids against specializations.json, the editor's
// picks (one tree, one perk per row) and the level a number of perks needs.

import type { SpecializationPerk, SpecializationRules, SpecializationTree } from '@/features/game-data/engine/schema';
import { tokenPointsByLevel } from '@/features/specializations/utils/specializationsView';
import type { BuildSpecialization } from '../buildData';

export interface ResolvedSpecialization {
  /** The tree in the current game data; null when the stored ids name none */
  readonly tree: SpecializationTree | null;
  /** The picked perks the tree has, in tree order */
  readonly perks: readonly SpecializationPerk[];
  /** Stored perk ids the tree does not have (renumbered or removed since the build was saved) */
  readonly unknown: number;
}

/**
 * The stored specialization against the current game data. The tree is found by its slug; when the slug names none
 * (a renamed tree), the tree that has the first stored perk is taken.
 */
export function resolveSpecialization(pick: BuildSpecialization, trees: readonly SpecializationTree[]): ResolvedSpecialization {
  const wanted = new Set(pick.perks);
  const tree =
    trees.find((entry) => entry.slug === pick.tree) ??
    trees.find((entry) => entry.perks.some((perk) => perk.statName === pick.perks.at(0))) ??
    null;
  if (tree === null) return { tree: null, perks: [], unknown: wanted.size };
  const perks = tree.perks.filter((perk) => wanted.has(perk.statName));
  return { tree, perks, unknown: wanted.size - perks.length };
}

/** A specialization of `tree` with these perks, stored in tree order. */
function withPerks(tree: SpecializationTree, perks: readonly SpecializationPerk[]): BuildSpecialization {
  const picked = new Set(perks);
  return { tree: tree.slug, perks: tree.perks.filter((perk) => picked.has(perk)).map((perk) => perk.statName) };
}

/**
 * The editor's tree choice: null clears the specialization, the current tree keeps its perks, another tree starts
 * without perks (in game every perk of the old tree is unlearned first).
 */
export function pickSpecializationTree(
  pick: BuildSpecialization | null,
  tree: SpecializationTree | null,
  trees: readonly SpecializationTree[]
): BuildSpecialization | null {
  if (tree === null) return null;
  if (pick !== null && resolveSpecialization(pick, trees).tree === tree) return pick;
  return { tree: tree.slug, perks: [] };
}

/**
 * A click on a perk of `tree`: picks it (replacing the pick of its row, one perk per row) or, when it is picked,
 * unpicks it. Stored ids the tree does not have are dropped.
 */
export function toggleSpecializationPerk(
  pick: BuildSpecialization | null,
  tree: SpecializationTree,
  perk: SpecializationPerk
): BuildSpecialization {
  const current = pick === null ? [] : resolveSpecialization(pick, [tree]).perks;
  if (current.includes(perk)) {
    return withPerks(
      tree,
      current.filter((entry) => entry !== perk)
    );
  }
  return withPerks(tree, [...current.filter((entry) => entry.row !== perk.row), perk]);
}

/** A tree's row numbers, top to bottom. */
export function specializationRows(tree: SpecializationTree): number[] {
  return [...new Set(tree.perks.map((perk) => perk.row))].sort((a, b) => a - b);
}

/** The specialization points a character of this level has once the token is used. */
export function specializationPointsAt(rules: SpecializationRules, level: number): number {
  const bands = tokenPointsByLevel(rules);
  return bands.find((band) => level >= band.from && (band.to === null || level <= band.to))?.points ?? 0;
}

/** The lowest character level with at least `perks` points; null when no level gives that many. */
export function levelForPerks(rules: SpecializationRules, perks: number): number | null {
  return tokenPointsByLevel(rules).find((band) => band.points >= perks)?.from ?? null;
}

const plural = (count: number, word: string): string => `${String(count)} ${word}${count === 1 ? '' : 's'}`;

/** "45, 60, 75 and 90" */
function listText(values: readonly number[]): string {
  const texts = values.map(String);
  return texts.length <= 1 ? texts.join('') : `${texts.slice(0, -1).join(', ')} and ${texts[texts.length - 1]}`;
}

/**
 * The editor's hint when the variant's level gives fewer points than it has perks ("4 perks need level 75 …"); null
 * when the level is unset or high enough. Never blocks a pick (the skill tree has no point budget either).
 */
export function specializationLevelHint(rules: SpecializationRules, perks: number, level: number | undefined): string | null {
  if (level === undefined || perks <= specializationPointsAt(rules, level)) return null;
  const needed = levelForPerks(rules, perks);
  if (needed === null) return `${plural(perks, 'perk')} are more than the ${plural(rules.maxPoints, 'point')} a character can have.`;
  const levels = [...(rules.token.levels.length > 0 ? rules.token.levels : rules.pointLevels)].sort((a, b) => a - b);
  const source = `the ${rules.token.name} gives ${plural(rules.unlockPoints, 'point')}${
    levels.length > 0 ? `, levels ${listText(levels)} one more each` : ''
  }`;
  return `${plural(perks, 'perk')} need${perks === 1 ? 's' : ''} level ${String(needed)} (${source}). This variant is level ${String(level)}.`;
}
