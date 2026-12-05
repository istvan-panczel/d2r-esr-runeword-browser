/**
 * Which game-data affix a planned item's stored affix refers to (the Item Planner's affix resolution). Without path
 * aliases and with `.ts` imports, so the user-data scan (scripts/lib/userData/resolve.ts, run by Node) can import it;
 * plannerStats.ts re-exports both functions.
 */
import type { Affix } from '../../game-data/engine/schema.ts';

/** The stored fields resolution reads (PlannedAffix `k`, `id`, `name`, `sig`) */
export interface StoredAffixKey {
  readonly k: Affix['kind'];
  readonly id: number;
  readonly name: string;
  readonly sig: string;
}

/**
 * The affix's short signature, stored with a picked affix (`PlannedAffix.sig`): its level and its mods' property
 * codes with their params, e.g. `"48:ac%"` or `"1:dmg-cold,res-fire"`. Same-name rows of different stats or tiers
 * (`of Sentence`: fire / cold / lightning / poison pierce; `Puncturing` p63–p69) have different signatures.
 */
export function affixSignature(affix: Pick<Affix, 'lvl' | 'mods'>): string {
  const mods = affix.mods.map((mod) => (mod.param === null || mod.param === '' ? mod.prop : `${mod.prop}=${mod.param}`));
  return `${String(affix.lvl)}:${mods.join(',')}`;
}

const sameAffix = (planned: StoredAffixKey, affix: Affix) =>
  affix.kind === planned.k && affix.name === planned.name && affixSignature(affix) === planned.sig;

/**
 * The game-data affix a stored one refers to: the same kind and id with the same name and signature; otherwise the
 * only affix of that kind with that name and signature (an ESR update moved the row); otherwise undefined (outdated).
 */
export function resolvePlannedAffix(planned: StoredAffixKey, affixes: readonly Affix[]): Affix | undefined {
  const same = affixes.find((affix) => affix.kind === planned.k && affix.id === planned.id);
  if (same !== undefined && sameAffix(planned, same)) return same;
  const moved = affixes.filter((affix) => sameAffix(planned, affix));
  return moved.length === 1 ? moved[0] : undefined;
}
