import { useState, type ReactNode } from 'react';
import { Gem, Pencil, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ComboPicker, type ComboOption } from '@/features/game-data/components/ComboPicker';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { cn } from '@/lib/utils';
import { KIND_NAME_CLASS, STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedJewel, PlannedSocketEntry } from '../model/plannedItem';
import type { PlannedSocketView } from '../engine/plannerItemText';
import { isJewelEntry, JEWEL_BASE_CODES, jewelKindLabel } from '../engine/plannerJewels';
import { jewelKindsText } from '../engine/plannerJewelPicker';
import type { RunewordJewelSockets } from '../engine/plannerRuneword';
import { fillerName } from '../engine/plannerOptions';
import type { PlannerData } from '../hooks/usePlannerData';
import { PlannedJewelDialog } from './PlannedJewelDialog';

/** A runeword holds the sockets: its name, its rune names and its jewel sockets */
export interface SocketLock {
  readonly name: string;
  /** Rune names by code (the recipe's), for runes the filler list has no name for */
  readonly runeNames?: ReadonlyMap<string, string>;
  /** The recipe's jewel sockets and the jewel bases each takes; null when the runeword does not apply or has none */
  readonly jewels: RunewordJewelSockets | null;
}

interface SocketEditorProps {
  readonly sockets: number;
  /** The base's limit at the item level (plannerSocketCap) */
  readonly cap: number;
  /** The base's limit at any item level (plannerMaxSockets): 0 says the base never takes sockets */
  readonly maxCap: number;
  /** Whether the limit changes with the item level (plannerSocketCapByLevel); the note leaves the level out when not */
  readonly capByLevel: boolean;
  /** A muted note under the count (a quiver: how its socket is added) */
  readonly note?: string;
  /** The count a Socketed affix sets (the count buttons are disabled); null without one */
  readonly fromAffix: number | null;
  /** What the sockets hold in socket order: filler codes and planned jewels */
  readonly socketed: readonly PlannedSocketEntry[];
  /** The preview's view of the filled sockets (PlannedItemView.socketed): a planned jewel's name, lines and problems */
  readonly socketViews: readonly PlannedSocketView[];
  readonly fillers: readonly ComboOption[];
  /** For the jewel dialog's crafter, preview and saved items */
  readonly data: PlannerData;
  /** The crafter's element id prefix (ItemCrafter `idPrefix`) */
  readonly idPrefix: string;
  readonly onSockets: (count: number) => void;
  readonly onFiller: (index: number, code: string) => void;
  readonly onJewel: (index: number, jewel: PlannedJewel) => void;
  readonly onClearFiller: (index: number) => void;
  /** A runeword in the item: the count and the runes are shown read-only, its jewel sockets take planned jewels */
  readonly lock?: SocketLock | null;
}

/** The socket the jewel dialog is open for: a new jewel or the one there, and the jewel bases it takes */
interface JewelTarget {
  readonly index: number;
  readonly initial?: PlannedJewel;
  readonly baseCodes: readonly string[];
}

/** "socket 2" → "Socket 2" */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Socket count (0 to the base's limit at the item level) and what each socket holds, filled in socket order: a filler
 * (the picker) or a planned jewel ("Add a jewel…": PlannedJewelDialog). With a runeword the count and its runes are
 * read-only and its jewel sockets (after the runes) take planned jewels of the kinds its recipe asks for.
 */
export function SocketEditor(props: SocketEditorProps) {
  const {
    sockets,
    cap,
    maxCap,
    capByLevel,
    note,
    fromAffix,
    socketed,
    socketViews,
    fillers,
    data,
    idPrefix,
    onSockets,
    onFiller,
    onJewel,
  } = props;
  const { onClearFiller, lock } = props;
  const [jewelTarget, setJewelTarget] = useState<JewelTarget | null>(null);
  const addId = (index: number) => `${idPrefix}-socket-${String(index)}-add-jewel`;
  const editId = (index: number) => `${idPrefix}-socket-${String(index)}-edit-jewel`;
  const jewelRow = (index: number, entry: PlannedJewel, baseCodes: readonly string[] | null, place: string) => (
    <JewelRow
      key={index}
      place={place}
      wide={lock != null}
      entry={entry}
      view={socketViews.at(index)}
      editId={editId(index)}
      onEdit={
        baseCodes === null
          ? undefined
          : () => {
              setJewelTarget({ index, initial: entry, baseCodes });
            }
      }
      onRemove={() => {
        onClearFiller(index);
      }}
    />
  );
  const addJewel = (index: number, baseCodes: readonly string[]) => (
    <Button
      id={addId(index)}
      variant="outline"
      size="sm"
      className="shrink-0"
      onClick={() => {
        setJewelTarget({ index, baseCodes });
      }}
    >
      <Gem className="size-4" />
      Add a jewel…
    </Button>
  );
  const dialog = (
    <PlannedJewelDialog
      open={jewelTarget !== null}
      onOpenChange={(open) => {
        if (!open) setJewelTarget(null);
      }}
      onPick={(jewel) => {
        if (jewelTarget !== null) onJewel(jewelTarget.index, jewel);
      }}
      {...(jewelTarget?.initial === undefined ? {} : { initial: jewelTarget.initial })}
      baseCodes={jewelTarget?.baseCodes ?? JEWEL_BASE_CODES}
      runewordSocket={lock != null}
      data={data}
      // the socket's jewel row once it holds one (Add became Edit), else the button that opened it
      returnFocus={() =>
        jewelTarget === null
          ? null
          : (document.getElementById(editId(jewelTarget.index)) ?? document.getElementById(addId(jewelTarget.index)))
      }
    />
  );

  if (lock != null) {
    return (
      <>
        <LockedSockets sockets={sockets} lock={lock} socketed={socketed} fillers={fillers} jewelRow={jewelRow} addJewel={addJewel} />
        {dialog}
      </>
    );
  }
  const counts = Array.from({ length: cap + 1 }, (_, count) => count);
  // A filler can go into the first empty socket only (fillers are kept in socket order)
  const pickers = Math.min(sockets, socketed.length + 1);
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Sockets">
          {counts.map((count) => (
            <Button
              key={count}
              size="sm"
              variant={sockets === count ? 'default' : 'outline'}
              aria-pressed={sockets === count}
              disabled={fromAffix !== null}
              className="w-9 tabular-nums"
              onClick={() => {
                onSockets(count);
              }}
            >
              {count}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {fromAffix !== null
            ? `The Socketed affix sets ${String(fromAffix)} socket${fromAffix === 1 ? '' : 's'}.`
            : maxCap === 0
              ? 'This base takes no sockets.'
              : cap === 0
                ? 'This base takes no sockets at this item level.'
                : capByLevel
                  ? `Up to the base's limit at this item level (${String(cap)}).`
                  : `Up to the base's limit (${String(cap)}).`}
        </p>
        {note !== undefined && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {pickers > 0 && (
        <ol className="space-y-1.5">
          {Array.from({ length: pickers }, (_, index) => {
            const entry = socketed.at(index);
            if (entry !== undefined && isJewelEntry(entry)) return jewelRow(index, entry, JEWEL_BASE_CODES, `socket ${String(index + 1)}`);
            const code = entry;
            return (
              <li key={index} className="flex flex-wrap items-center gap-2">
                <SocketLabel label={`Socket ${String(index + 1)}`} />
                {code !== undefined && <ItemIcon item={{ kind: 'item', code }} size={24} />}
                <ComboPicker
                  id={`${idPrefix}-socket-${String(index)}`}
                  className="min-w-40 flex-1"
                  options={fillers}
                  selectedId={code ?? null}
                  placeholder="Empty: pick a rune or gem…"
                  searchPlaceholder="Search runes and gems…"
                  maxResults={fillers.length}
                  onSelect={(next) => {
                    onFiller(index, next);
                  }}
                />
                {code === undefined && addJewel(index, JEWEL_BASE_CODES)}
                {code !== undefined && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Empty socket ${String(index + 1)}`}
                    onClick={() => {
                      onClearFiller(index);
                    }}
                  >
                    <X className="size-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {dialog}
    </div>
  );
}

/** A socket row's label ("Socket 2"); `wide` for a runeword's list ("Jewel socket 2", "Rune") */
function SocketLabel({ label, wide = false }: { readonly label: string; readonly wide?: boolean }) {
  return <span className={cn('shrink-0 text-xs text-muted-foreground', wide ? 'w-24' : 'w-16')}>{label}</span>;
}

/**
 * A socket holding a planned jewel: its icon, name in its quality colour with the quality in words ("Rare · Jewel"), a
 * summary of its lines, its problems, Edit, Remove. `place` names the socket ("socket 2", "jewel socket 1").
 */
function JewelRow({
  place,
  wide,
  entry,
  view,
  editId,
  onEdit,
  onRemove,
}: {
  readonly place: string;
  readonly wide: boolean;
  readonly entry: PlannedJewel;
  readonly view: PlannedSocketView | undefined;
  readonly editId: string;
  /** Undefined: the jewel cannot be edited here (a runeword that does not apply) */
  readonly onEdit: (() => void) | undefined;
  readonly onRemove: () => void;
}) {
  const name = view?.name ?? entry.base;
  const lines = view?.lines ?? [];
  const problems = view?.problems ?? [];
  return (
    <li className={cn('space-y-1 rounded-md border px-2 py-1.5', problems.length > 0 && 'border-amber-500/50')}>
      <div className="flex items-center gap-2">
        <SocketLabel label={sentence(place)} wide={wide} />
        <ItemIcon item={{ kind: 'base', code: entry.base }} size={24} />
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className={cn('font-medium', KIND_NAME_CLASS[entry.q])}>{name}</span>
          <span className="ml-1.5 text-xs text-muted-foreground">{jewelKindLabel(entry)}</span>
        </span>
        {onEdit !== undefined && (
          <Button
            id={editId}
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            aria-label={`Edit the jewel in ${place}`}
            onClick={onEdit}
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
        )}
        <Button variant="ghost" size="icon" className="size-7" aria-label={`Remove ${name} from ${place}`} onClick={onRemove}>
          <X className="size-4" />
        </Button>
      </div>
      {lines.length > 0 && (
        <p className={cn('line-clamp-2 text-xs', STAT_LINE_CLASS)} title={lines.join('\n')}>
          {lines.join(' · ')}
        </p>
      )}
      {problems.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{problems.join(' · ')}</p>}
    </li>
  );
}

/**
 * The sockets of a runeword in its recipe's order: its jewel sockets first ("Jewel socket 1", "Jewel socket 2": the
 * planned jewels, Add / Edit / Remove), then its runes by name, read-only (the Runeword section changes them). The
 * stored list holds the runes first and the jewels after them; no row claims a socket number of the item.
 */
function LockedSockets({
  sockets,
  lock,
  socketed,
  fillers,
  jewelRow,
  addJewel,
}: {
  readonly sockets: number;
  readonly lock: SocketLock;
  readonly socketed: readonly PlannedSocketEntry[];
  readonly fillers: readonly ComboOption[];
  readonly jewelRow: (index: number, entry: PlannedJewel, baseCodes: readonly string[] | null, place: string) => ReactNode;
  readonly addJewel: (index: number, baseCodes: readonly string[]) => ReactNode;
}) {
  const jewels = lock.jewels;
  const choicesAt = (position: number) => jewels?.choices.at(position) ?? null;
  const planned = socketed.flatMap((entry, index) => (isJewelEntry(entry) ? [{ entry, index }] : []));
  const runes = socketed.flatMap((entry, index) => (isJewelEntry(entry) ? [] : [{ code: entry, index }]));
  // the recipe's jewel sockets (a runeword that does not apply: the planned jewels it holds)
  const jewelSockets = Math.max(jewels?.count ?? 0, planned.length);
  // sockets that are neither (a runeword that does not apply, a loaded item)
  const others = Math.max(0, sockets - socketed.length - (jewelSockets - planned.length));
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        The runeword {lock.name} sets {sockets} socket{sockets === 1 ? '' : 's'} and holds its runes. Remove the runeword (below) to change
        them.
        {jewels !== null &&
          ` Its recipe takes ${jewels.count === 1 ? 'a jewel' : `${String(jewels.count)} jewels`}: add a magic or rare jewel to ${
            jewels.count === 1 ? 'its jewel socket' : 'each jewel socket'
          }.`}
      </p>
      <ol className="space-y-1.5">
        {Array.from({ length: jewelSockets }, (_, position) => {
          const place = `jewel socket ${String(position + 1)}`;
          const held = planned.at(position);
          if (held !== undefined) return jewelRow(held.index, held.entry, choicesAt(position), place);
          // filled in order: the first empty jewel socket takes a jewel, at the end of the stored list
          const first = position === planned.length;
          const choices = first ? choicesAt(position) : null;
          return (
            <li key={`jewel-${String(position)}`} className="flex flex-wrap items-center gap-2 text-sm">
              <SocketLabel label={sentence(place)} wide />
              <span className="min-w-0 flex-1 text-muted-foreground">
                Empty
                {choices !== null && choices.length > 0 && ` (${jewelKindsText(choices)})`}
              </span>
              {choices !== null && choices.length > 0 && addJewel(socketed.length, choices)}
            </li>
          );
        })}
        {runes.map(({ code, index }) => (
          <li key={index} className="flex items-center gap-2 text-sm">
            <SocketLabel label="Rune" wide />
            <ItemIcon item={{ kind: 'item', code }} size={24} />
            <span>{lock.runeNames?.get(code) ?? fillerName(code, fillers)}</span>
          </li>
        ))}
        {Array.from({ length: others }, (_, i) => (
          <li key={`empty-${String(i)}`} className="flex items-center gap-2 text-sm">
            <SocketLabel label="Socket" wide />
            <span className="text-muted-foreground">Empty</span>
          </li>
        ))}
      </ol>
      {jewels !== null && (
        <p className="text-xs text-muted-foreground">
          Whether a magic or rare jewel&apos;s own stats count in a runeword&apos;s jewel socket (also in a magic runeword) is not verified:
          the planner adds them like a socketed jewel&apos;s.
        </p>
      )}
    </div>
  );
}
