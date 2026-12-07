import { useId } from 'react';
import { Repeat2, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import { MapleLeavesSwitch } from '@/features/item-planner/components/MapleLeavesSwitch';
import type { CraftAnnotation, ItemRef, SlotFlags } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import { craftsStoppedFitting, stoppedFittingText, type EnhancementTarget } from '../utils/crafts';
import {
  canMarkTransformed,
  compactSlotFlags,
  slotFlagLines,
  slotItemTarget,
  transformedPlacementText,
  transformPlacementProblem,
} from '../utils/slotFlags';
import type { PickerSlot } from '../utils/slotFit';

interface SlotFlagsEditorProps {
  readonly slot: PickerSlot;
  /** The slot's name for accessible names ("Mercenary · Weapon") */
  readonly slotName: string;
  readonly item: ItemRef;
  readonly flags: SlotFlags | undefined;
  readonly crafts: readonly CraftAnnotation[];
  /** The slot's enhancement target with its flags (slotItemTarget) */
  readonly target: EnhancementTarget;
  readonly craftData: CraftDataState;
  readonly disabled?: boolean;
  readonly onChange: (flags: SlotFlags | undefined) => void;
}

/**
 * Under a slot's crafting row in the editor: the transform (a plain line for a unique or set item worn as another kind,
 * "This item was transformed" for one in its own slot) and the Maple Leaves switch (once the slot's crafts add level
 * requirement, or while it is on). A planned item's transform is its own (the crafter's "Affixes rolled as").
 */
export function SlotFlagsEditor({ slot, slotName, item, flags, crafts, target, craftData, disabled, onChange }: SlotFlagsEditorProps) {
  const placed = transformedPlacementText(slot, item);
  const problem = transformPlacementProblem(slot, item, craftData.lookups);
  const markable = canMarkTransformed(slot, item);
  const transformedHelpId = useId();
  const set = (patch: SlotFlags) => {
    onChange(compactSlotFlags({ ...flags, ...patch }));
  };
  return (
    <>
      {placed !== undefined && <TransformLine text={placed} />}
      {problem !== undefined && <ProblemLine text={problem} />}
      {markable && (
        <div className="space-y-1 rounded-md border px-3 py-2">
          <label className="flex cursor-pointer items-center gap-1.5">
            <Checkbox
              checked={flags?.transformed === true}
              disabled={disabled}
              aria-describedby={transformedHelpId}
              onCheckedChange={(checked) => {
                set({ transformed: checked === true ? true : undefined });
                // unticked: say how many enhancements made as another type stop counting
                if (checked !== true && craftData.status === 'ready') {
                  const after = slotItemTarget(slot, item, craftData.lookups, compactSlotFlags({ ...flags, transformed: undefined }));
                  const text = stoppedFittingText(craftsStoppedFitting(crafts, target, after, craftData.lookups));
                  if (text !== undefined) toast.info(`Not transformed: ${text}`);
                }
              }}
            />
            <span className="text-sm">This item was transformed</span>
          </label>
          <p id={transformedHelpId} className="text-xs text-muted-foreground">
            The Ancient Scrolls 31–36 turn rare, set, crafted and unique gloves, belts and boots into each other, keeping their modifiers.
            Tick it for an item turned into another of the three and back: its crafting can then be made as any of them.
          </p>
        </div>
      )}
      {craftData.status === 'ready' && (
        <MapleLeavesSwitch
          crafts={crafts}
          quality={item.type === 'planned' ? item.item.q : 'rare'}
          on={flags?.mapled === true}
          target={target}
          lookups={craftData.lookups}
          disabled={disabled}
          slotName={slotName}
          onChange={(on) => {
            set({ mapled: on ? true : undefined });
          }}
        />
      )}
    </>
  );
}

interface SlotFlagsDisplayProps {
  readonly slot: PickerSlot;
  readonly item: ItemRef;
  readonly flags: SlotFlags | undefined;
  readonly craftData: CraftDataState;
}

/** Read-only: "Transformed item (a belt worn as boots)", "Added level requirement removed with Maple Leaves" (slotFlagLines) */
export function SlotFlagsDisplay({ slot, item, flags, craftData }: SlotFlagsDisplayProps) {
  const lines = slotFlagLines(slot, item, flags, craftData.lookups);
  const problem = transformPlacementProblem(slot, item, craftData.lookups);
  if (lines.length === 0 && problem === undefined) return null;
  return (
    <div className="space-y-0.5">
      {lines.map((line) => (
        <TransformLine key={line} text={line} />
      ))}
      {problem !== undefined && <ProblemLine text={problem} />}
    </div>
  );
}

function TransformLine({ text }: { readonly text: string }) {
  return (
    <p className="flex items-start gap-1 text-xs text-muted-foreground">
      <Repeat2 className="mt-0.5 size-3 shrink-0" aria-hidden />
      {text}
    </p>
  );
}

function ProblemLine({ text }: { readonly text: string }) {
  return (
    <p className="flex items-start gap-1 text-xs text-amber-600 dark:text-amber-400">
      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
      {text}
    </p>
  );
}
