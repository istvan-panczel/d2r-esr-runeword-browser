import type { VariantData } from '../buildData';

/**
 * The Archaeologist perk Power Overwhelming (specializations.json tree `archaeologist`, row 5): "You can create
 * runewords in magic items." A runeword made in a planned magic item (`RunewordItemRef.magicBase`) needs it. Its perk
 * stat name, which a build stores (BuildSpecialization `perks`); pinned against the bundle by powerOverwhelming.test.ts.
 */
export const POWER_OVERWHELMING_PERK = 'archaeology_13';

/** Whether the variant's stored specialization has Power Overwhelming (the perk stat names are unique across trees). */
export function hasPowerOverwhelming(variant: Pick<VariantData, 'specialization'>): boolean {
  return variant.specialization?.perks.includes(POWER_OVERWHELMING_PERK) ?? false;
}

/** The perk note under a magic runeword base, and its warning when the variant lacks the perk. */
export const POWER_OVERWHELMING_NOTE = 'Needs the Archaeologist perk Power Overwhelming';
export const POWER_OVERWHELMING_MISSING = "This variant's specialization does not have Power Overwhelming";
