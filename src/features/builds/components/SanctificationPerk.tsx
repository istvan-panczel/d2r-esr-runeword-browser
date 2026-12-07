import { PERK_LEADS, type AnointmentPerk } from '../utils/crafts';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { PerkNote } from '@/features/item-planner/components/PerkNote';

/**
 * Under a ring's or amulet's sanctification in a slot: the perk note (linked), a warning when the variant's
 * specialization lacks Hallowed Accessories (PlannedItemContext `hallowedAccessories` false; the plain note without a
 * specialization, like SecondAnointmentPerk)
 */
export function SanctificationPerk({ perk }: { readonly perk: AnointmentPerk }) {
  const { hallowedAccessories } = usePlannedItemContext();
  return <PerkNote lead={PERK_LEADS.sanctification} perk={perk} missing={hallowedAccessories === false} className="px-1" />;
}
