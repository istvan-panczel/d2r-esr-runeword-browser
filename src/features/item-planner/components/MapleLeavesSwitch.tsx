import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import type { CraftAnnotation } from '@/features/builds/buildData';
import { mapleLeafCount, mapleLeafStep, type CraftLookups, type EnhancementTarget } from '@/features/builds/utils/crafts';
import type { PlannedQuality } from '../model/plannedItem';
import { enhancementLevelReq } from '../engine/plannerEnhancementStats';
import { meldBeforeTransformHint } from '../engine/plannerLegality';

interface MapleLeavesSwitchProps {
  /** The item's enhancements (a planned item's `crafts`, a build slot's crafts) */
  readonly crafts: readonly CraftAnnotation[];
  /** The item's quality for the sums (only a corruption's quality variant depends on it; a unique or set item: `rare`) */
  readonly quality: PlannedQuality;
  /** Whether it is on (`PlannedItem.mapled`, a build slot's `mapled` flag) */
  readonly on: boolean;
  readonly target: EnhancementTarget;
  readonly lookups: CraftLookups;
  readonly onChange: (on: boolean) => void;
  readonly disabled?: boolean;
  /** The build slot it is for, added to the checkbox's accessible name (a build editor shows many switches) */
  readonly slotName?: string;
}

const SWITCH_LABEL = 'Added level requirement removed with Maple Leaves';

/** Said under a ticked switch on an item no Maple Leaf recipe takes (a quiver), so the flag can be removed */
const NO_MAPLE_STEP = 'No Maple Leaf recipe takes this item (they take weapons, armour, rings and amulets), so nothing is removed.';

/**
 * "Added level requirement removed with Maple Leaves" (`PlannedItem.mapled`, a build slot's flag): shown for an item the
 * Maple Leaf rows take (cubemain `[SECRET50]`: weapons, armour, rings, amulets; mapleLeafStep) once its enhancements add
 * level requirement (or while it is on), with what the recipe is and how many it takes for this item (arithmetic from
 * the rows). A gem meld made as another type on a transformed item adds the hint to tick it (meldBeforeTransformHint).
 * Ticked on an item no row takes, it stays (with the reason) so it can be unticked.
 */
export function MapleLeavesSwitch({ crafts, quality, on, target, lookups, onChange, disabled, slotName }: MapleLeavesSwitchProps) {
  const descriptionId = useId();
  const step = mapleLeafStep(target);
  const levelReq = enhancementLevelReq(crafts, { target, quality }, lookups);
  if (step === undefined && !on) return null;
  if (step !== undefined && levelReq <= 0 && !on) return null;
  const count = mapleLeafCount(levelReq, target) ?? 0;
  const hint = step === undefined ? undefined : meldBeforeTransformHint(crafts, target, on);
  return (
    <div className="space-y-1 rounded-md border px-3 py-2">
      <label className="flex cursor-pointer items-center gap-1.5">
        <Checkbox
          checked={on}
          disabled={disabled}
          aria-label={slotName === undefined ? undefined : `${SWITCH_LABEL}: ${slotName}`}
          aria-describedby={descriptionId}
          onCheckedChange={(checked) => {
            onChange(checked === true);
          }}
        />
        <span className="text-sm">{SWITCH_LABEL}</span>
      </label>
      <div id={descriptionId} className="space-y-1">
        {step === undefined ? (
          <p className="text-xs text-amber-700 dark:text-amber-400">{NO_MAPLE_STEP}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            The cube takes it off with a Perfect Gem and a Maple Leaf (Ancient Scroll 50 comes back). Each recipe removes 1 level of the
            requirement on a weapon, 2 on armour, rings and amulets.
            {levelReq > 0 &&
              ` The enhancements here add +${String(levelReq)}, so ${String(count)} ${count === 1 ? 'recipe' : 'recipes'} remove it.`}
          </p>
        )}
        {hint !== undefined && <p className="text-xs text-amber-700 dark:text-amber-400">{hint}</p>}
      </div>
    </div>
  );
}
