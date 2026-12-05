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
 * The row fields an affix's identity reads besides its kind and name: its level, its mods' property codes with their
 * params, the item types it spawns on, its group, whether rare items roll it and its class. Not the roll ranges or
 * the frequency (a rebalance changes those: the stored rolls are then clamped and reported, the affix stays the same).
 */
export type SignatureFields = Pick<Affix, 'kind' | 'name' | 'lvl' | 'mods' | 'itypes' | 'group' | 'rare' | 'cls'>;

/** The plain part of the signature: `lvl:mods|itypes|g<group>[|r][|<class>]` */
function plainSignature(affix: SignatureFields): string {
  const mods = affix.mods.map((mod) => (mod.param === null || mod.param === '' ? mod.prop : `${mod.prop}=${mod.param}`));
  return `${String(affix.lvl)}:${mods.join(',')}|${affix.itypes.join(',')}|g${String(affix.group)}${affix.rare ? '|r' : ''}${affix.cls === null ? '' : `|${affix.cls}`}`;
}

const signatureCache = new WeakMap<readonly SignatureFields[], Map<SignatureFields, string>>();

/** Every affix's signature in one pass (cached per affixes list) */
function signaturesOf(affixes: readonly SignatureFields[]): Map<SignatureFields, string> {
  const cached = signatureCache.get(affixes);
  if (cached !== undefined) return cached;
  const seen = new Map<string, number>();
  const result = new Map<SignatureFields, string>();
  for (const affix of affixes) {
    const plain = plainSignature(affix);
    const key = `${affix.kind}\u0000${affix.name}\u0000${plain}`;
    const ordinal = (seen.get(key) ?? 0) + 1;
    seen.set(key, ordinal);
    result.set(affix, ordinal === 1 ? plain : `${plain}#${String(ordinal)}`);
  }
  signatureCache.set(affixes, result);
  return result;
}

/**
 * The affix's signature, stored with a picked affix (`PlannedAffix.sig`): `lvl:mods|itypes|g<group>[|r][|<class>]`,
 * its level, its mods' property codes with their params, its item types (`itypes`), its group, `|r` when rare items
 * roll it and its class (`cls`) when class-specific, e.g. `"48:ac%|tors,shld|g104|r"`. Rows of the same kind and name
 * that are alike in all of that too (ESR 3.3.04: 9 pairs that differ only in their ranges and frequency, the class
 * skill prefixes `Valkyrie's` … +2 / +3 and `Fascinating`) get `#2`, `#3` … in file order after the first, so an
 * inserted or removed unrelated row never makes a stored affix another one. `affixes` is the list the affix is from
 * (its siblings); an affix not in it gets the plain form.
 */
export function affixSignature(affix: SignatureFields, affixes: readonly SignatureFields[]): string {
  return signaturesOf(affixes).get(affix) ?? plainSignature(affix);
}

const sameAffix = (planned: StoredAffixKey, affix: Affix, affixes: readonly Affix[]) =>
  affix.kind === planned.k && affix.name === planned.name && affixSignature(affix, affixes) === planned.sig;

/**
 * The game-data affix a stored one refers to: the same kind and id with the same name and signature; otherwise the
 * only affix of that kind with that name and signature (an ESR update moved the row); otherwise undefined (outdated:
 * no such row, or several the stored fields cannot tell apart).
 */
export function resolvePlannedAffix(planned: StoredAffixKey, affixes: readonly Affix[]): Affix | undefined {
  const same = affixes.find((affix) => affix.kind === planned.k && affix.id === planned.id);
  if (same !== undefined && sameAffix(planned, same, affixes)) return same;
  const moved = affixes.filter((affix) => sameAffix(planned, affix, affixes));
  return moved.length === 1 ? moved[0] : undefined;
}
