import { useEffect, useRef } from 'react';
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
import { PlannedItemPreview } from '../components/PlannedItemPreview';
import { PlannerLibrary } from '../components/PlannerLibrary';
import { usePlannerData, type PlannerData } from '../hooks/usePlannerData';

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
        Plan a magic or rare item: pick a base, its affixes and every roll, and see the item with its numbers. Items are kept in this
        browser; share one with its code or link.
      </p>
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">What the planner does not model</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>The affix level is worked out like on the Affixes page; ESR&apos;s own formula is not confirmed.</li>
          <li>The automatic modifier is an optional pick: whether an item always gets one is not modelled.</li>
          <li>Sockets go up to the base&apos;s limit at the item level; which counts each way of socketing can reach is not checked.</li>
          <li>
            Enhancements are listed under the item but not added into its numbers, and whether a rare item can take each one is not checked.
          </li>
          <li>Random class skills on class bases are not included.</li>
          <li>
            Durability, inferior and superior quality, and the different required level of class affixes for their class are not shown.
          </li>
          <li>Crafted items, charms and jewels are not covered.</li>
        </ul>
      </details>
    </div>
  );
}

function Planner({ data }: { readonly data: PlannerData }) {
  const [draft, setDraft] = usePersistentState<PlannedItem | null>(DRAFT_KEY, null, isDraft);
  const [entryId, setEntryId] = usePersistentState<string | null>(DRAFT_ENTRY_KEY, null, isEntryId);
  const [searchParams, setSearchParams] = useSearchParams();
  const handledCode = useRef<string | null>(null);
  const item = draft === null ? null : (asPlannedItem(draft) ?? null);

  const load = (next: PlannedItem, fromEntry: string | null) => {
    const loaded = reducePlanner(item, plannerActions.load(next), data);
    if (loaded === null) return;
    setDraft(loaded);
    setEntryId(fromEntry);
  };

  // `?item=<code>`: load the item once, then drop the parameter (the draft keeps the item across reloads)
  const code = searchParams.get(ITEM_PARAM);
  useEffect(() => {
    if (code === null || handledCode.current === code) return;
    handledCode.current = code;
    const result = decodePlannedItem(code);
    if (result.ok) {
      const loaded = reducePlanner(null, plannerActions.load(result.item), data);
      if (loaded !== null) {
        setDraft(loaded);
        setEntryId(null);
        toast.success('Item loaded from the link');
      }
    } else {
      toast.error(`The link's item could not be loaded. ${codeErrorText(result.reason)}`);
    }
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        next.delete(ITEM_PARAM);
        return next;
      },
      { replace: true }
    );
  }, [code, data, setDraft, setEntryId, setSearchParams]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @5xl/page:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <ItemCrafter
        value={item}
        onChange={(next) => {
          setDraft(next);
          if (next === null) setEntryId(null);
        }}
        data={data}
      />
      <div className="space-y-4 @5xl/page:sticky @5xl/page:top-4 @5xl/page:max-h-[calc(100vh-2rem)] @5xl/page:overflow-y-auto">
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
        <PlannerLibrary item={item} entryId={entryId} data={data} onLoad={load} onSaved={setEntryId} />
      </div>
    </div>
  );
}
