import { useEffect, useRef, useState } from 'react';
import { useUrlArrival } from '@/core/hooks/useUrlArrival';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PageShell } from '@/components/PageShell';
import { usePersistentState } from '@/core/hooks/usePersistentState';
import { GameDataError } from '@/features/game-data/components/GameDataError';
import { GameDataLoading } from '@/features/game-data/components/GameDataLoading';
import { asPlannedItem, isPlannedItem, type PlannedItem } from '../model/plannedItem';
import { decodePlannedItem } from '../engine/plannerCode';
import { codeErrorText } from '../engine/plannerPreview';
import { plannerActions, reducePlanner } from '../engine/plannerReducer';
import { ItemCrafter } from '../components/ItemCrafter';
import { PlannedItemSummary } from '../components/PlannedItemSummary';
import { PlannedItemPreview } from '../components/PlannedItemPreview';
import { PlannerLibrary } from '../components/PlannerLibrary';
import { usePlannerData, type PlannerData } from '../hooks/usePlannerData';
import { usePlannerLibrary } from '../hooks/usePlannerLibrary';
import { hasUnsavedWork } from '../store/plannerLibrary';
import { ConfirmDeleteDialog } from '@/features/loot-filter/components/ConfirmDeleteDialog';

const DRAFT_KEY = 'item-planner/draft';
const DRAFT_ENTRY_KEY = 'item-planner/draft-entry';
const ITEM_PARAM = 'item';

const isDraft = (value: unknown): value is PlannedItem | null => value === null || isPlannedItem(value);
const isEntryId = (value: unknown): value is string | null => value === null || typeof value === 'string';

export function ItemPlannerScreen() {
  const planner = usePlannerData();
  return (
    <PageShell title="Item Planner">
      <div className="space-y-4">
        <Intro />
        {planner.status === 'loading' && <GameDataLoading />}
        {planner.status === 'error' && <GameDataError error={planner.error} onRetry={planner.retry} />}
        {planner.status === 'ready' && <Planner data={planner.data} />}
      </div>
    </PageShell>
  );
}

function Intro() {
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Plan a magic or rare item or jewel: pick a base, its affixes and every roll, and see the item with its numbers. Items are kept in
        this browser; share one with its code or link.
      </p>
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">What the planner does not model</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>The affix level is worked out like on the Affixes page; ESR&apos;s own formula is not confirmed.</li>
          <li>The automatic modifier is an optional pick: whether an item always gets one is not modelled.</li>
          <li>Sockets go up to the base&apos;s limit at the item level; which counts each way of socketing can reach is not checked.</li>
          <li>
            Enhancements are added into the item&apos;s numbers; whether a rare item can take each one, or a magic runeword each forging, is
            not checked, and the cap and counter stats a real item keeps for them are not shown.
          </li>
          <li>
            A stat summed past what an item can store is shown held at that limit; whether the game holds it there or wraps it around is not
            known.
          </li>
          <li>Random class skills on class bases are not included.</li>
          <li>
            For a transformed glove, belt or boot, what the transform keeps besides the modifiers (sockets, defence, item level) is not
            confirmed: the planner keeps them as they are.
          </li>
          <li>
            Durability, inferior and superior quality, a quiver&apos;s quantity and the different required level of class affixes for their
            class are not shown.
          </li>
          <li>
            A runeword in a magic item keeps the item&apos;s magic name: how the game names it is not known. Whether a magic or rare
            jewel&apos;s own stats count in a runeword&apos;s jewel socket is not verified: the planner adds them.
          </li>
          <li>
            Jewels: Brilliant Quality (the Jeweler perk that doubles a modifier), Primordial Jewels and Amplification are not modelled. The
            planner adds a socketed jewel&apos;s stats and required level to the item; the required level part is not verified in game.
          </li>
          <li>Crafted items and charms are not covered.</li>
        </ul>
      </details>
    </div>
  );
}

/** Something that would replace the working item, waiting for the user's answer when work would be lost */
type Pending =
  | { readonly kind: 'load'; readonly item: PlannedItem; readonly entryId: string | null; readonly source: 'entry' | 'code' | 'link' }
  | { readonly kind: 'clear' };

const LOADED_TOAST: Readonly<Record<'entry' | 'code' | 'link', string>> = {
  entry: 'Item loaded',
  code: 'Item loaded from the code',
  link: 'Item loaded from the link',
};

function confirmText(pending: Pending): { title: string; description: string; confirm: string } {
  const lost = 'The item you are working on is not saved, or has changes since you saved it.';
  if (pending.kind === 'clear')
    return { title: 'Clear the item?', description: `${lost} Clearing it cannot be undone.`, confirm: 'Clear the item' };
  if (pending.source === 'link')
    return {
      title: 'Open the shared item?',
      description: `The link holds an item. ${lost} Opening the shared item replaces it.`,
      confirm: 'Open the shared item',
    };
  return {
    title: 'Replace your item?',
    description: `${lost} Loading ${pending.source === 'code' ? 'the code' : 'the saved item'} replaces it.`,
    confirm: 'Load and replace',
  };
}

/** The item with its stored ids made current (the reducer's load); undefined when it does not load. */
const normalised = (item: PlannedItem | undefined, data: PlannerData) =>
  item === undefined ? undefined : (reducePlanner(null, plannerActions.load(item), data) ?? undefined);

function Planner({ data }: { readonly data: PlannerData }) {
  const [draft, setDraft] = usePersistentState<PlannedItem | null>(DRAFT_KEY, null, isDraft);
  const [entryId, setEntryId] = usePersistentState<string | null>(DRAFT_ENTRY_KEY, null, isEntryId);
  const store = usePlannerLibrary();
  const [, setSearchParams] = useSearchParams();
  const draftNormalised = useRef(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const item = draft === null ? null : (asPlannedItem(draft) ?? null);
  const saved = entryId === null ? undefined : store.library.entries.find((entry) => entry.id === entryId)?.item;
  const unsaved = hasUnsavedWork(item, normalised(saved, data));

  const apply = (next: Pending) => {
    if (next.kind === 'clear') {
      setDraft(null);
      setEntryId(null);
      return;
    }
    const loaded = normalised(next.item, data);
    if (loaded === undefined) {
      toast.error('The item could not be loaded.');
      return;
    }
    setDraft(loaded);
    setEntryId(next.entryId);
    toast.success(LOADED_TOAST[next.source]);
  };
  /** Replaces the working item, asking first when work would be lost */
  const request = (next: Pending) => {
    if (!unsaved) {
      apply(next);
      return;
    }
    setPending(next);
    setConfirmOpen(true);
  };

  // A draft restored from this browser: once, its stored affix ids are made current (an ESR update may have moved them),
  // like a loaded entry, code or link
  useEffect(() => {
    if (draftNormalised.current) return;
    draftNormalised.current = true;
    if (item === null) return;
    const loaded = normalised(item, data);
    if (loaded !== undefined && JSON.stringify(loaded) !== JSON.stringify(item)) setDraft(loaded);
  }, [item, data, setDraft]);

  // `?item=<code>` (core useUrlArrival: on mount and whenever a link arrives while the page is open, the same link
  // again included): always removed from the URL (the draft keeps the item across reloads)
  useUrlArrival({
    hasParams: (params) => params.has(ITEM_PARAM),
    apply: (params) => {
      const linkCode = params.get(ITEM_PARAM);
      if (linkCode === null) return;
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete(ITEM_PARAM);
          return next;
        },
        { replace: true }
      );
      const result = decodePlannedItem(linkCode);
      if (result.ok) request({ kind: 'load', item: result.item, entryId: null, source: 'link' });
      else toast.error(`The link's item could not be loaded. ${codeErrorText(result.reason)}`);
    },
  });

  const confirm = pending === null ? null : confirmText(pending);
  const showPreview = () => {
    document.getElementById('planner-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @5xl/page:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <div className="space-y-4">
        {item !== null && (
          // Narrow pages: the preview sits below the crafter, so a small summary stays in view
          <PlannedItemSummary item={item} data={data} onShow={showPreview} className="sticky top-0 z-20 @5xl/page:hidden" />
        )}
        <ItemCrafter
          value={item}
          onChange={(next) => {
            if (next === null) request({ kind: 'clear' });
            else setDraft(next);
          }}
          data={data}
        />
      </div>
      <div
        id="planner-preview"
        className="scroll-mt-4 space-y-4 @5xl/page:sticky @5xl/page:top-4 @5xl/page:max-h-[calc(100vh-2rem)] @5xl/page:overflow-y-auto"
      >
        {item !== null && (
          <PlannedItemPreview
            item={item}
            data={data}
            onRemoveAffix={(index) => {
              const next = reducePlanner(item, plannerActions.removeAffix(index), data);
              if (next !== item) setDraft(next);
            }}
          />
        )}
        <PlannerLibrary
          item={item}
          entryId={entryId}
          data={data}
          store={store}
          onLoad={(next, fromEntry, source) => {
            request({ kind: 'load', item: next, entryId: fromEntry, source });
          }}
          onSaved={setEntryId}
        />
      </div>
      <ConfirmDeleteDialog
        open={confirmOpen}
        name={null}
        title={confirm?.title}
        description={confirm?.description}
        confirmLabel={confirm?.confirm}
        cancelLabel="Keep my item"
        onCancel={() => {
          setConfirmOpen(false);
        }}
        onConfirm={() => {
          setConfirmOpen(false);
          if (pending !== null) apply(pending);
        }}
      />
    </div>
  );
}
