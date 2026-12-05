import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Check, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GameDataError } from '@/features/game-data/components/GameDataError';
import { GameDataLoading } from '@/features/game-data/components/GameDataLoading';
import { ItemCrafter } from '@/features/item-planner/components/ItemCrafter';
import { PlannedItemPreview } from '@/features/item-planner/components/PlannedItemPreview';
import { PlannedItemSummary } from '@/features/item-planner/components/PlannedItemSummary';
import { itemProblems } from '@/features/item-planner/engine/plannerLegality';
import { plannerActions, reducePlanner } from '@/features/item-planner/engine/plannerReducer';
import { usePlannerData, type PlannerData } from '@/features/item-planner/hooks/usePlannerData';
import { usePlannerLibrary } from '@/features/item-planner/hooks/usePlannerLibrary';
import type { PlannedItem } from '@/features/item-planner/model/plannedItem';
import { addEntry, isEmptyPlannedItem, PLANNER_LIBRARY_MAX_ENTRIES } from '@/features/item-planner/store/plannerLibrary';
import { ConfirmDeleteDialog } from '@/features/loot-filter/components/ConfirmDeleteDialog';
import type { PlannedItemRef } from '../buildData';
import { plannedRef } from '../utils/buildSnapshot';
import { plannedItemName } from '../utils/plannedItems';
import type { PickerSlot } from '../utils/slotFit';

interface PlannedItemDialogProps {
  /** The slot the item is for: the crafter lists only the bases that fit it */
  readonly slot: PickerSlot;
  /** The item to edit (a planned item already in the slot); null crafts a new one */
  readonly initial: PlannedItem | null;
  /** The item is confirmed: the ref to put in the slot (its name rendered; no crafts: the slot keeps its own) */
  readonly onConfirm: (ref: PlannedItemRef) => void;
  /** The dialog is done (after a confirm, or a cancel the user agreed to) */
  readonly onClose: () => void;
}

const json = (item: PlannedItem | null) => JSON.stringify(item);

/**
 * The Item Planner's crafter in a dialog, for a build slot (the picker's "Craft an item", a planned slot's "Edit item"):
 * the crafter beside the item preview (stacked on narrow screens), without the Enhancements section (a build's
 * enhancements are the slot's crafts). It edits a local draft and writes to the build only on confirm; leaving with
 * changes asks first. Mount it only while open: the planner bundles load when it mounts.
 */
export function PlannedItemDialog({ slot, initial, onConfirm, onClose }: PlannedItemDialogProps) {
  const planner = usePlannerData();
  const [draft, setDraft] = useState<PlannedItem | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const store = usePlannerLibrary();
  const data = planner.data;

  // Once the bundles are in: the draft starts as the item with its stored affix ids made current (the planner's load)
  if (data !== null && baseline === null) {
    const loaded = initial === null ? null : (reducePlanner(null, plannerActions.load(initial), data) ?? initial);
    setDraft(loaded);
    setBaseline(json(loaded));
  }

  const changed = baseline !== null && json(draft) !== baseline;
  const editing = initial !== null;
  // Nothing is lost when the draft is unchanged, only a bare base, or kept in "My items" as it is
  const dirty = changed && !(initial === null && isEmptyPlannedItem(draft)) && json(draft) !== savedJson;

  const requestClose = () => {
    if (dirty) setAsking(true);
    else onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="flex h-[min(94dvh,64rem)] max-w-[calc(100%-1rem)] flex-col gap-0 p-0 sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle>{editing ? 'Edit item' : 'Craft an item'}</DialogTitle>
          <DialogDescription>
            <span className="hidden sm:inline">A magic or rare item, as in the Item Planner. </span>Only bases that fit this slot are
            listed; D-stones, corruption and other enhancements are set on the slot.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {planner.status === 'loading' && <GameDataLoading />}
          {planner.status === 'error' && (
            <div className="p-4">
              <GameDataError error={planner.error} onRetry={planner.retry} />
            </div>
          )}
          {data !== null && (
            <DialogBody
              draft={draft}
              data={data}
              slot={slot}
              onChange={(next) => {
                setDraft(next);
              }}
            />
          )}
        </div>
        <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 border-t px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {data !== null && draft !== null && (
              <SaveToLibraryButton
                item={draft}
                data={data}
                saved={json(draft) === savedJson}
                onSave={() => {
                  const id = crypto.randomUUID();
                  const added = store.change((stored) =>
                    addEntry(stored, { id, label: plannedItemName(draft, data), item: draft }, Date.now())
                  );
                  if (!added) {
                    toast.error(
                      `Your saved items are full (${String(PLANNER_LIBRARY_MAX_ENTRIES)}). Delete one in the Item Planner first.`
                    );
                    return;
                  }
                  setSavedJson(json(draft));
                  toast.success('Saved to my items');
                }}
              />
            )}
            {data !== null && draft !== null && <ProblemsHint item={draft} data={data} />}
          </div>
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" onClick={requestClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={data === null || draft === null || !data.bases.some((base) => base.code === draft.base) || (editing && !changed)}
              onClick={() => {
                if (data === null || draft === null) return;
                onConfirm(plannedRef(draft, plannedItemName(draft, data)));
                onClose();
              }}
            >
              <Check className="size-4" />
              {editing ? 'Save changes' : 'Add to build'}
            </Button>
          </div>
        </DialogFooter>
        <ConfirmDeleteDialog
          open={asking}
          name={null}
          title="Discard your changes?"
          description="The item you are working on is not in the build yet. Leaving drops your changes; save it to “My items” first to keep a copy."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onCancel={() => {
            setAsking(false);
          }}
          onConfirm={() => {
            setAsking(false);
            onClose();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

const PREVIEW_ID = 'planned-item-dialog-preview';

function DialogBody({
  draft,
  data,
  slot,
  onChange,
}: {
  readonly draft: PlannedItem | null;
  readonly data: PlannerData;
  readonly slot: PickerSlot;
  readonly onChange: (item: PlannedItem | null) => void;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="space-y-4">
        {draft !== null && (
          // Narrow screens: the preview sits below the crafter, so a small summary stays in view
          <PlannedItemSummary
            item={draft}
            data={data}
            className="sticky top-0 z-20 lg:hidden"
            onShow={() => {
              document.getElementById(PREVIEW_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
        <ItemCrafter value={draft} onChange={onChange} data={data} slot={slot} hideEnhancements />
      </div>
      <div id={PREVIEW_ID} className="scroll-mt-14 space-y-4 lg:sticky lg:top-0">
        {draft === null ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Pick a base to see the item here.</p>
        ) : (
          <PlannedItemPreview
            item={draft}
            data={data}
            onRemoveAffix={(index) => {
              const next = reducePlanner(draft, plannerActions.removeAffix(index), data);
              if (next !== draft) onChange(next);
            }}
          />
        )}
      </div>
    </div>
  );
}

function SaveToLibraryButton({
  item,
  data,
  saved,
  onSave,
}: {
  readonly item: PlannedItem;
  readonly data: PlannerData;
  readonly saved: boolean;
  readonly onSave: () => void;
}) {
  const known = data.bases.some((base) => base.code === item.base);
  return (
    <Button type="button" size="sm" variant="outline" disabled={saved || !known} onClick={onSave}>
      <Save className="size-4" />
      {saved ? 'Saved to my items' : 'Save to my items'}
    </Button>
  );
}

/** The footer's reminder that the item breaks the planner's rules (listed in full above the preview); it can still be added. */
function ProblemsHint({ item, data }: { readonly item: PlannedItem; readonly data: PlannerData }) {
  const base = data.bases.find((entry) => entry.code === item.base);
  const count = itemProblems(item, base, data.affixes, data.types).length;
  if (count === 0) return null;
  return (
    <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
      <AlertTriangle className="size-3.5 shrink-0" />
      {count === 1 ? '1 problem' : `${String(count)} problems`} (see the preview): it can still be added
    </span>
  );
}
