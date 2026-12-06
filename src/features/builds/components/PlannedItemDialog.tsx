import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Check, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { TxtRunewordRow } from '@/features/game-data/engine/schema';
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
import { magicBaseProblems, newMagicBase } from '../utils/magicBaseChoice';
import { plannedItemName } from '../utils/plannedItems';
import type { PickerSlot } from '../utils/slotFit';

interface PlannedItemDialogProps {
  /** The slot the item is for: the crafter lists only the bases that fit it */
  readonly slot: PickerSlot;
  /** The item to edit (a planned item already in the slot); null crafts a new one */
  readonly initial: PlannedItem | null;
  /** The item is confirmed, with its rendered display name (its crafts are the caller's to strip: the slot keeps its own) */
  readonly onConfirm: (item: PlannedItem, name: string) => void;
  /** The dialog is done (after a confirm, or a cancel the user agreed to) */
  readonly onClose: () => void;
  /** Plans the magic item a runeword is made in (`RunewordItemRef.magicBase`) instead of the slot's item */
  readonly magicBase?: MagicBaseMode;
  /**
   * The control focus returns to when the dialog closes (the slot's picker button, "Edit item", the magic base's
   * button): the dialog has no trigger, and the one that opened it may be gone (a picker entry, a replaced button)
   */
  readonly returnFocus?: () => HTMLElement | null;
}

/** The runeword a magic base is planned for: the base is locked to its chosen one, the quality to Magic. */
export interface MagicBaseMode {
  readonly runeword: string;
  readonly base: { readonly code: string; readonly name: string };
  /** The runeword's runes.txt rows for the base (the socket check); empty when unknown */
  readonly rows: readonly Pick<TxtRunewordRow, 'codes' | 'sockets'>[];
}

const json = (item: PlannedItem | null) => JSON.stringify(item);

/**
 * The Item Planner's crafter in a dialog, for a build slot (the picker's "Craft an item", a planned slot's "Edit item"):
 * the crafter beside the item preview (stacked on narrow screens), without the Enhancements section (a build's
 * enhancements are the slot's crafts). It edits a local draft and writes to the build only on confirm; leaving with
 * changes asks first. Mount it only while open: the planner bundles load when it mounts.
 *
 * With `magicBase` it plans the magic item a runeword is made in: the base locked to the runeword's, Magic only,
 * without the Sockets and Runeword sections (the runeword sets the sockets), a new one starting as a bare magic item on
 * the base, and a Socketed affix that cannot hold the runeword listed as a problem.
 */
export function PlannedItemDialog({ slot, initial, onConfirm, onClose, magicBase, returnFocus }: PlannedItemDialogProps) {
  const planner = usePlannerData();
  const [draft, setDraft] = useState<PlannedItem | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const store = usePlannerLibrary();
  const contentRef = useRef<HTMLDivElement>(null);
  const data = planner.data;

  // Once the bundles are in: the draft starts as the item with its stored affix ids made current (the planner's load);
  // a new magic base as a bare magic item on the runeword's base
  if (data !== null && baseline === null) {
    const fresh = magicBase === undefined ? null : newMagicBase(magicBase.base.code, data);
    const loaded = initial === null ? fresh : (reducePlanner(null, plannerActions.load(initial), data) ?? initial);
    setDraft(loaded);
    setBaseline(json(loaded));
  }

  const changed = baseline !== null && json(draft) !== baseline;
  const editing = initial !== null;
  // Nothing is lost when the draft is unchanged, only a bare base, or kept in "My items" as it is
  const dirty = changed && !(initial === null && isEmptyPlannedItem(draft)) && json(draft) !== savedJson;

  const extraProblems =
    magicBase === undefined || data === null || draft === null
      ? []
      : magicBaseProblems(
          draft,
          data.bases.find((base) => base.code === draft.base),
          magicBase.rows,
          data,
          magicBase.runeword
        );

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
      <DialogContent
        ref={contentRef}
        className="flex h-[min(94dvh,64rem)] max-w-[calc(100%-1rem)] flex-col gap-0 p-0 sm:max-w-6xl"
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.();
          if (target == null) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogHeader className="border-b px-4 py-3 pr-12">
          {magicBase === undefined ? (
            <>
              <DialogTitle>{editing ? 'Edit item' : 'Craft an item'}</DialogTitle>
              <DialogDescription>
                <span className="hidden sm:inline">A magic or rare item, as in the Item Planner. </span>Only bases that fit this slot are
                listed; D-stones, corruption and other enhancements are set on the slot.
              </DialogDescription>
            </>
          ) : (
            <>
              <DialogTitle>The magic item {magicBase.runeword} is made in</DialogTitle>
              <DialogDescription>
                {magicBase.runeword} in a magic {magicBase.base.name}: the item keeps its magic modifiers and gains the runeword&apos;s
                (needs the Archaeologist perk Power Overwhelming). <span className="hidden sm:inline">The runeword sets the sockets; </span>
                D-stones, corruption and other enhancements are set on the slot.
              </DialogDescription>
            </>
          )}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {planner.status === 'loading' && <GameDataLoading />}
          {planner.status === 'error' && (
            <div className="p-4">
              <GameDataError error={planner.error} onRetry={planner.retry} />
            </div>
          )}
          {data !== null && magicBase !== undefined && draft === null && (
            <p className="p-4 text-sm text-amber-700 dark:text-amber-400">
              {magicBase.base.name} cannot be planned as a magic item in the Item Planner.
            </p>
          )}
          {data !== null && (magicBase === undefined || draft !== null) && (
            <DialogBody
              draft={draft}
              data={data}
              slot={slot}
              magicBase={magicBase !== undefined}
              problems={extraProblems}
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
            {data !== null && draft !== null && <ProblemsHint item={draft} data={data} extra={extraProblems.length} />}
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
                onConfirm(draft, plannedItemName(draft, data));
                onClose();
              }}
            >
              <Check className="size-4" />
              {editing ? 'Save changes' : magicBase === undefined ? 'Add to build' : 'Add to the runeword'}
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
          onCloseAutoFocus={(event) => {
            // "Keep editing": back into this dialog (the prompt has no trigger, so focus would land on the page body)
            event.preventDefault();
            contentRef.current?.focus();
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
  magicBase,
  problems,
  onChange,
}: {
  readonly draft: PlannedItem | null;
  readonly data: PlannerData;
  readonly slot: PickerSlot;
  /** Planning a magic runeword base: base and quality locked, no Sockets or Runeword section */
  readonly magicBase: boolean;
  /** Problems besides the planner's own (the magic base's socket check), shown above the preview */
  readonly problems: readonly string[];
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
            extraProblems={problems.length}
            className="sticky top-0 z-20 lg:hidden"
            onShow={() => {
              document.getElementById(PREVIEW_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
        <ItemCrafter
          value={draft}
          onChange={onChange}
          data={data}
          slot={slot}
          hideEnhancements
          {...(magicBase ? { lock: { base: true, quality: 'magic' }, hideSockets: true, hideRuneword: true } : {})}
        />
      </div>
      <div id={PREVIEW_ID} className="scroll-mt-14 space-y-4 lg:sticky lg:top-0">
        {problems.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <ul className="space-y-1">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        )}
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

/**
 * The footer's reminder that the item breaks the planner's rules (listed in full above the preview), with `extra`
 * problems of the dialog's own; it can still be added.
 */
function ProblemsHint({ item, data, extra }: { readonly item: PlannedItem; readonly data: PlannerData; readonly extra: number }) {
  const base = data.bases.find((entry) => entry.code === item.base);
  const count = itemProblems(item, base, data.affixes, data.types, data.runewords, data).length + extra;
  if (count === 0) return null;
  return (
    <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
      <AlertTriangle className="size-3.5 shrink-0" />
      {count === 1 ? '1 problem' : `${String(count)} problems`} (see the preview): it can still be added
    </span>
  );
}
