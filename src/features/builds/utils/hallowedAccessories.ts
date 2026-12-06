import type { VariantData } from '../buildData';

/**
 * The Jeweler perk Hallowed Accessories (specializations.json tree `jeweler`): "You can sanctify rings and amulets."
 * Sanctifying a ring or amulet needs it (cubemain "Trap Amulet / Ring Sanctification - Requires Jewelcrafting 11": a
 * `void` row while this perk stat is 0; enhance.json `sanctification.perkItems`). Its perk stat name, which a build
 * stores (BuildSpecialization `perks`); pinned against the bundles by hallowedAccessories.test.ts.
 */
export const HALLOWED_ACCESSORIES_PERK = 'jeweler_11';

/** Whether the variant's stored specialization has Hallowed Accessories (the perk stat names are unique across trees). */
export function hasHallowedAccessories(variant: Pick<VariantData, 'specialization'>): boolean {
  return variant.specialization?.perks.includes(HALLOWED_ACCESSORIES_PERK) ?? false;
}

/** The warning under a ring's or amulet's sanctification when the variant lacks the perk (the note: crafts.ts sanctificationPerkNote) */
export const HALLOWED_ACCESSORIES_MISSING = "This variant's specialization does not have Hallowed Accessories";
