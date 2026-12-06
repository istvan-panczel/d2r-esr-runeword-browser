import { TriangleAlert } from 'lucide-react';
import type { AnointmentPerk } from '../utils/crafts';
import { SANCTIMONIOUS_MISSING } from '../utils/sanctimonious';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { SecondAnointmentNote } from '@/features/item-planner/components/SecondAnointmentNote';

/**
 * Under a slot's second anointment: the perk note (linked), or a warning when the variant's specialization lacks
 * Sanctimonious (PlannedItemContext `sanctimonious`, like Power Overwhelming for a magic runeword base)
 */
export function SecondAnointmentPerk({ perk }: { readonly perk: AnointmentPerk }) {
  const { sanctimonious } = usePlannedItemContext();
  if (sanctimonious === false)
    return (
      <span className="flex items-start gap-1 px-1 text-[11px] text-amber-700 dark:text-amber-400">
        <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
        {SANCTIMONIOUS_MISSING}
      </span>
    );
  return <SecondAnointmentNote perk={perk} className="px-1" />;
}
