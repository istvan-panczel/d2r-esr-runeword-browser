import type { VariantData } from '../buildData';

/**
 * The Blacksmith perk Sanctimonious (specializations.json tree `blacksmith`): "You can anoint your weapon and armor an
 * additional time." A second anointment needs it (cubemain "Add Anointment Dummy Stat - <type> - Sanctimonious", a
 * condition on this perk stat; enhance.json `AnointmentSlot.secondPerk`). Its perk stat name, which a build stores
 * (BuildSpecialization `perks`); pinned against the bundle by sanctimonious.test.ts.
 */
export const SANCTIMONIOUS_PERK = 'blacksmithing_15';

/**
 * Whether the variant's stored specialization has Sanctimonious (the perk stat names are unique across trees);
 * undefined when the variant has no specialization (nothing to judge: the second anointment shows the plain note, as a
 * magic runeword base does for Power Overwhelming).
 */
export function hasSanctimonious(variant: Pick<VariantData, 'specialization'>): boolean | undefined {
  return variant.specialization === undefined ? undefined : variant.specialization.perks.includes(SANCTIMONIOUS_PERK);
}
