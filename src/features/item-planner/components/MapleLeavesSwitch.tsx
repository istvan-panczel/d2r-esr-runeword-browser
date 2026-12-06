import { Checkbox } from '@/components/ui/checkbox';
import { mapleLeafCount, mapleLeafStep, type CraftLookups, type EnhancementTarget } from '@/features/builds/utils/crafts';
import type { PlannedItem } from '../model/plannedItem';
import { enhancementLevelReq } from '../engine/plannerEnhancementStats';

interface MapleLeavesSwitchProps {
  readonly item: PlannedItem;
  readonly target: EnhancementTarget;
  readonly lookups: CraftLookups;
  readonly onChange: (on: boolean) => void;
}

/**
 * "Added level requirement removed with Maple Leaves" (`PlannedItem.mapled`): shown for an item the Maple Leaf rows take
 * (cubemain `[SECRET50]`: weapons, armour, rings, amulets; mapleLeafStep) once its enhancements add level requirement
 * (or while it is on), with what the recipe is and how many it takes for this item (arithmetic from the rows).
 */
export function MapleLeavesSwitch({ item, target, lookups, onChange }: MapleLeavesSwitchProps) {
  const step = mapleLeafStep(target);
  const levelReq = enhancementLevelReq(item.crafts ?? [], { target, quality: item.q }, lookups);
  const on = item.mapled === true;
  if (step === undefined || (levelReq <= 0 && !on)) return null;
  const count = mapleLeafCount(levelReq, target) ?? 0;
  return (
    <div className="space-y-1 rounded-md border px-3 py-2">
      <label className="flex cursor-pointer items-center gap-1.5">
        <Checkbox
          checked={on}
          onCheckedChange={(checked) => {
            onChange(checked === true);
          }}
        />
        <span className="text-sm">Added level requirement removed with Maple Leaves</span>
      </label>
      <p className="text-xs text-muted-foreground">
        The cube takes it off with a Perfect Gem and a Maple Leaf (Ancient Scroll 50 comes back): 1 per recipe on a weapon, 2 on armor,
        rings and amulets.
        {levelReq > 0 &&
          ` The enhancements here add +${String(levelReq)}, so ${String(count)} ${count === 1 ? 'recipe' : 'recipes'} remove it.`}
      </p>
    </div>
  );
}
