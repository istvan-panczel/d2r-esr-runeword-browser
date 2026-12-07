import type { VariantData } from '../buildData';

/**
 * The Archaeologist perk Power Overwhelming (specializations.json tree `archaeologist`, row 5): "You can create
 * runewords in magic items." A runeword made in a planned magic item (`RunewordItemRef.magicBase`) needs it. Its perk
 * stat name, which a build stores (BuildSpecialization `perks`); pinned against the bundle by powerOverwhelming.test.ts.
 */
export const POWER_OVERWHELMING_PERK = 'archaeology_13';

/**
 * Whether the variant's stored specialization has Power Overwhelming (the perk stat names are unique across trees);
 * undefined when the variant has no specialization (nothing to judge: the magic runeword base shows the plain note).
 */
export function hasPowerOverwhelming(variant: Pick<VariantData, 'specialization'>): boolean | undefined {
  return variant.specialization === undefined ? undefined : variant.specialization.perks.includes(POWER_OVERWHELMING_PERK);
}
