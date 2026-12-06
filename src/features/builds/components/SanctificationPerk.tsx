import { TriangleAlert } from 'lucide-react';
import type { AnointmentPerk } from '../utils/crafts';
import { HALLOWED_ACCESSORIES_MISSING } from '../utils/hallowedAccessories';
import { usePlannedItemContext } from '../hooks/usePlannedItemData';
import { SanctificationPerkNote } from '@/features/item-planner/components/SanctificationPerkNote';

/**
 * Under a ring's or amulet's sanctification in a slot: the perk note (linked), or a warning when the variant's
 * specialization lacks Hallowed Accessories (PlannedItemContext `hallowedAccessories`, like SecondAnointmentPerk)
 */
export function SanctificationPerk({ perk }: { readonly perk: AnointmentPerk }) {
  const { hallowedAccessories } = usePlannedItemContext();
  if (hallowedAccessories === false)
    return (
      <span className="flex items-start gap-1 px-1 text-[11px] text-amber-700 dark:text-amber-400">
        <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
        {HALLOWED_ACCESSORIES_MISSING}
      </span>
    );
  return <SanctificationPerkNote perk={perk} className="px-1" />;
}
