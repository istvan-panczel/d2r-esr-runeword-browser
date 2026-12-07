import type { AnointmentPerk } from '../utils/crafts';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { SecondAnointmentNote } from '@/features/item-planner/components/SecondAnointmentNote';

/**
 * Under a slot's second anointment: the perk note (linked), a warning when the variant's specialization lacks
 * Sanctimonious (PlannedItemContext `sanctimonious` false; the plain note without a specialization, like Power
 * Overwhelming for a magic runeword base)
 */
export function SecondAnointmentPerk({ perk }: { readonly perk: AnointmentPerk }) {
  const { sanctimonious } = usePlannedItemContext();
  return <SecondAnointmentNote perk={perk} missing={sanctimonious === false} className="px-1" />;
}
