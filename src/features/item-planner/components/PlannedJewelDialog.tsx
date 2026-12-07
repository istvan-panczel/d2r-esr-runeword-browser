import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Check, ClipboardPaste, Hammer, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { quickPlannedName } from '@/features/builds/utils/plannedPicker';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { ConfirmDeleteDialog } from '@/features/loot-filter/components/ConfirmDeleteDialog';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import { asPlannedJewel, type PlannedItem, type PlannedJewel } from '../model/plannedItem';
import { renderPlannedItem } from '../engine/plannerItemText';
import { JEWEL_BASE_CODES, isJewelCode, jewelBaseName, jewelKindLabel } from '../engine/plannerJewels';
import { jewelKindsText, jewelLibraryMatches, pastedJewel } from '../engine/plannerJewelPicker';
import { itemProblems } from '../engine/plannerLegality';
import { newPlannedItem, plannerActions, reducePlanner } from '../engine/plannerReducer';
import type { PlannerData } from '../hooks/usePlannerData';
import { usePlannerLibrary } from '../hooks/usePlannerLibrary';
import { addEntry, isEmptyPlannedItem, PLANNER_LIBRARY_MAX_ENTRIES, PLANNER_LIBRARY_STORAGE_KEY } from '../store/plannerLibrary';
import { ItemCrafter } from './ItemCrafter';
import { PlannedItemPreview } from './PlannedItemPreview';
import { PlannedItemSummary } from './PlannedItemSummary';

export interface PlannedJewelDialogProps {
  readonly open: boolean;
  /** Called with false when the dialog closes: after a pick, or a cancel the user agreed to */
  readonly onOpenChange: (open: boolean) => void;
  /** Called with a validated jewel (its affix ids made current) when the user confirms; the dialog then closes */
  readonly onPick: (jewel: PlannedJewel) => void;
  /** An existing jewel to edit ("Save changes", the crafter at once) instead of adding one */
  readonly initial?: PlannedJewel;
  /**
   * The jewel bases the socket takes, e.g. `['mjw']` for a runeword jewel socket that asks for a Mythical Jewel
   * (runewordJewelChoices); default both (`JEWEL_BASE_CODES`)
   */
  readonly baseCodes?: readonly string[];
  /**
   * The socket is a runeword's jewel socket: the description then says that whether a jewel's stats count there is not
   * verified (the socket lists say so too)
   */
  readonly runewordSocket?: boolean;
  /** usePlannerData() */
  readonly data: PlannerData;
  /** The control focus returns to on close (the button that opened the dialog may be gone by then) */
  readonly returnFocus?: () => HTMLElement | null;
}

/**
 * A planned jewel for a socket, in a dialog: the three ways in of the build slot picker's planned items. "Craft a
 * Jewel / Mythical Jewel" opens the crafter on that base (locked) beside the preview, editing a local draft ("Add
 * jewel" / "Save changes", "Save to my items", leaving with changes asks first); "My items" lists the saved jewels the
 * socket takes; a pasted code or link (in the search field) offers its jewel or says why it does not fit. With
 * `initial` it opens the crafter on that jewel. Needs no store, route or draft of its host, so it works on the planner
 * page and nested in the build editor's dialogs; the nested dialogs (affix picker, confirm) close one at a time.
 */
export function PlannedJewelDialog(props: PlannedJewelDialogProps) {
  // mounted only while open: every opening starts fresh
  if (!props.open) return null;
  return <JewelDialog {...props} />;
}

const json = (item: PlannedItem | null) => JSON.stringify(item);
const PREVIEW_ID = 'planned-jewel-dialog-preview';

function JewelDialog({
  onOpenChange,
  onPick,
  initial,
  baseCodes = JEWEL_BASE_CODES,
  runewordSocket = false,
  data,
  returnFocus,
}: PlannedJewelDialogProps) {
  const allowed = baseCodes.filter(isJewelCode);
  const editing = initial !== undefined;
  // the crafter's draft (null: choosing a way in); an edited jewel starts with its stored affix ids made current
  const [draft, setDraft] = useState<PlannedItem | null>(() =>
    initial === undefined ? null : (reducePlanner(null, plannerActions.load(initial), data) ?? initial)
  );
  const [baseline, setBaseline] = useState(() => json(draft));
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [asking, setAsking] = useState<'close' | 'back' | null>(null);
  const store = usePlannerLibrary();
  const contentRef = useRef<HTMLDivElement>(null);

  const changed = draft !== null && json(draft) !== baseline;
  // Nothing is lost when the draft is unchanged, a bare new jewel, or kept in "My items" as it is
  const dirty = changed && !(!editing && isEmptyPlannedItem(draft)) && json(draft) !== savedJson;
  const close = () => {
    onOpenChange(false);
  };
  const back = () => {
    setDraft(null);
    setSavedJson(null);
  };
  const requestClose = () => {
    if (dirty) setAsking('close');
    else close();
  };
  const requestBack = () => {
    if (dirty) setAsking('back');
    else back();
  };
  const startCraft = (code: string) => {
    const base = data.bases.find((entry) => entry.code === code);
    if (base === undefined) return;
    const fresh = newPlannedItem(base, data.types);
    setDraft(fresh);
    setBaseline(json(fresh));
  };
  const pick = (item: PlannedItem) => {
    const jewel = asPlannedJewel(reducePlanner(null, plannerActions.load(item), data) ?? item);
    if (jewel === undefined || !allowed.includes(jewel.base)) return;
    onPick(jewel);
    close();
  };
  const kinds = jewelKindsText(allowed);

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent
        ref={contentRef}
        className={cn(
          'flex max-w-[calc(100%-1rem)] flex-col gap-0 p-0',
          draft === null ? 'max-h-[min(90dvh,40rem)] sm:max-w-lg' : 'h-[min(94dvh,64rem)] sm:max-w-6xl'
        )}
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.();
          if (target == null) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle>{editing ? 'Edit jewel' : draft === null ? 'Add a jewel' : `Craft a ${jewelBaseName(draft.base)}`}</DialogTitle>
          <DialogDescription>
            {draft === null
              ? `This socket takes ${kinds}: craft one, pick one of your saved items or paste a jewel's code or link.`
              : runewordSocket
                ? "A magic or rare jewel, as in the Item Planner. The planner adds its stats and required level to the item; whether they count in a runeword's jewel socket is not verified."
                : 'A magic or rare jewel, as in the Item Planner. The planner adds its stats and required level to the item.'}
          </DialogDescription>
        </DialogHeader>
        {draft === null ? (
          <Chooser allowed={allowed} data={data} entries={store.library.entries} onCraft={startCraft} onPick={pick} />
        ) : (
          <>
            <CrafterBody draft={draft} data={data} onChange={setDraft} />
            <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 border-t px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={json(draft) === savedJson}
                  onClick={() => {
                    const added = store.change((stored) =>
                      addEntry(stored, { id: crypto.randomUUID(), label: renderPlannedItem(draft, data).name, item: draft }, Date.now())
                    );
                    if (!added) {
                      toast.error(
                        `Your saved items are full (${String(PLANNER_LIBRARY_MAX_ENTRIES)}). Delete one in the Item Planner first.`
                      );
                      return;
                    }
                    // the Item Planner page's own list follows writes through the storage event (it fires for other tabs only)
                    window.dispatchEvent(new StorageEvent('storage', { key: PLANNER_LIBRARY_STORAGE_KEY }));
                    setSavedJson(json(draft));
                    toast.success('Saved to my items');
                  }}
                >
                  <Save className="size-4" />
                  {json(draft) === savedJson ? 'Saved to my items' : 'Save to my items'}
                </Button>
                <ProblemsHint draft={draft} data={data} />
              </div>
              <div className="ml-auto flex gap-2">
                {!editing && (
                  <Button type="button" variant="ghost" onClick={requestBack}>
                    <ArrowLeft className="size-4" />
                    Back
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={requestClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={(editing && !changed) || asPlannedJewel(draft) === undefined}
                  onClick={() => {
                    pick(draft);
                  }}
                >
                  <Check className="size-4" />
                  {editing ? 'Save changes' : 'Add jewel'}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
        <ConfirmDeleteDialog
          open={asking !== null}
          name={null}
          title="Discard your changes?"
          description="The jewel you are working on is not in the socket yet. Leaving drops your changes; save it to “My items” first to keep a copy."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onCancel={() => {
            setAsking(null);
          }}
          onConfirm={() => {
            const then = asking;
            setAsking(null);
            if (then === 'back') back();
            else close();
          }}
          onCloseAutoFocus={(event) => {
            // back into this dialog (the prompt has no trigger, so focus would land on the page body)
            event.preventDefault();
            contentRef.current?.focus();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The ways in: a pasted code (typed into the search), "Craft a …" per allowed base, the saved jewels it takes. */
function Chooser({
  allowed,
  data,
  entries,
  onCraft,
  onPick,
}: {
  readonly allowed: readonly string[];
  readonly data: PlannerData;
  readonly entries: Parameters<typeof jewelLibraryMatches>[0];
  readonly onCraft: (code: string) => void;
  readonly onPick: (item: PlannedItem) => void;
}) {
  const [query, setQuery] = useState('');
  const baseName = (code: string) => data.bases.find((base) => base.code === code)?.name;
  const nameOf = (item: PlannedItem) => quickPlannedName(item, baseName(item.base));
  const pasted = pastedJewel(query, allowed, baseName);
  const saved = pasted.kind === 'none' ? jewelLibraryMatches(entries, query, allowed, nameOf) : { entries: [], otherKind: 0 };
  return (
    <Command shouldFilter={false} label="Search my jewels" className="min-h-0 flex-1 rounded-none">
      <CommandInput placeholder="Search my jewels or paste a jewel code..." value={query} onValueChange={setQuery} />
      <CommandList className="max-h-none flex-1">
        {pasted.kind !== 'none' && (
          <CommandGroup heading="Pasted code">
            {pasted.kind === 'error' ? (
              <div role="alert" className="flex items-start gap-1.5 px-2 py-1.5 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {pasted.text}
              </div>
            ) : (
              <CommandItem
                value="__pasted__"
                onSelect={() => {
                  onPick(pasted.jewel);
                }}
              >
                <ClipboardPaste className="size-4" />
                <span className="min-w-0 flex-1 truncate">
                  Add the pasted jewel: <span className={KIND_NAME_CLASS[pasted.jewel.q]}>{nameOf(pasted.jewel)}</span>
                </span>
              </CommandItem>
            )}
          </CommandGroup>
        )}
        {pasted.kind === 'none' && (
          <CommandGroup heading="Craft">
            {allowed.map((code) => (
              <CommandItem
                key={code}
                value={`__craft_${code}`}
                onSelect={() => {
                  onCraft(code);
                }}
              >
                <Hammer className="size-4" />
                <ItemIcon item={{ kind: 'base', code }} size={24} />
                Craft a {jewelBaseName(code)}…
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {saved.entries.length > 0 && (
          <CommandGroup heading="My items">
            {saved.entries.map((entry) => {
              const name = nameOf(entry.item);
              return (
                <CommandItem
                  key={entry.id}
                  value={`p-${entry.id}`}
                  onSelect={() => {
                    onPick(entry.item);
                  }}
                >
                  <ItemIcon item={{ kind: 'base', code: entry.item.base }} size={24} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate" title={entry.label}>
                      {entry.label}
                    </span>
                    <span className="truncate text-xs">
                      {name !== entry.label && <span className={cn('mr-1', KIND_NAME_CLASS[entry.item.q])}>{name}</span>}
                      <span className="text-muted-foreground">{jewelKindLabel(entry.item)}</span>
                    </span>
                  </div>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {pasted.kind === 'none' && saved.entries.length === 0 && (
          <p className="px-4 py-3 text-xs text-muted-foreground">
            {query.trim() === '' ? 'No saved jewels for this socket in “My items”.' : 'No saved jewel for this socket matches.'}
          </p>
        )}
        {saved.otherKind > 0 && (
          <p className="px-4 py-2 text-xs text-muted-foreground">
            {saved.otherKind === 1 ? '1 saved jewel is' : `${String(saved.otherKind)} saved jewels are`} of another kind: this socket takes{' '}
            {jewelKindsText(allowed)}.
          </p>
        )}
      </CommandList>
    </Command>
  );
}

/** The crafter (base locked: the jewel kind was chosen) beside the preview; stacked with a sticky summary on narrow screens */
function CrafterBody({
  draft,
  data,
  onChange,
}: {
  readonly draft: PlannedItem;
  readonly data: PlannerData;
  readonly onChange: (item: PlannedItem) => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-4">
          <PlannedItemSummary
            item={draft}
            data={data}
            className="sticky top-0 z-20 lg:hidden"
            onShow={() => {
              document.getElementById(PREVIEW_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
          <ItemCrafter
            value={draft}
            onChange={(next) => {
              if (next !== null) onChange(next);
            }}
            data={data}
            lock={{ base: true }}
            idPrefix="planner-jewel"
          />
        </div>
        <div id={PREVIEW_ID} className="scroll-mt-14 lg:sticky lg:top-0">
          <PlannedItemPreview
            item={draft}
            data={data}
            onRemoveAffix={(index) => {
              const next = reducePlanner(draft, plannerActions.removeAffix(index), data);
              if (next !== null && next !== draft) onChange(next);
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** The footer's reminder that the jewel breaks the planner's rules (listed in full in the preview); it can still be added */
function ProblemsHint({ draft, data }: { readonly draft: PlannedItem; readonly data: PlannerData }) {
  const base = data.bases.find((entry) => entry.code === draft.base);
  const count = itemProblems(draft, base, data.affixes, data.types, data.runewords, data).length;
  if (count === 0) return null;
  return (
    <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
      <AlertTriangle className="size-3.5 shrink-0" />
      {count === 1 ? '1 problem' : `${String(count)} problems`} (see the preview): it can still be added
    </span>
  );
}
