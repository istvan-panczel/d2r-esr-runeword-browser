import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ComboPicker, type ComboOption } from '@/features/game-data/components/ComboPicker';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { cn } from '@/lib/utils';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedSocketEntry } from '../model/plannedItem';
import type { PlannedSocketView } from '../engine/plannerItemText';
import { isJewelCode } from '../engine/plannerRuneword';
import { fillerName } from '../engine/plannerOptions';

/** A runeword holds the sockets: its name and its recipe in socket order (runes, jewel sockets as `jew` / `mjw`) */
export interface SocketLock {
  readonly name: string;
  readonly codes: readonly string[];
  /** Rune names by code (the recipe's), for runes the filler list has no name for */
  readonly runeNames?: ReadonlyMap<string, string>;
}

interface SocketEditorProps {
  readonly sockets: number;
  /** The base's limit at the item level (plannerSocketCap) */
  readonly cap: number;
  /** The base's limit at any item level (plannerMaxSockets): 0 says the base never takes sockets */
  readonly maxCap: number;
  /** A muted note under the count (a quiver: how its socket is added) */
  readonly note?: string;
  /** The count a Socketed affix sets (the count buttons are disabled); null without one */
  readonly fromAffix: number | null;
  /** What the sockets hold in socket order: filler codes and planned jewels */
  readonly socketed: readonly PlannedSocketEntry[];
  /** The preview's view of the filled sockets (PlannedItemView.socketed): a planned jewel's name and quality */
  readonly socketViews: readonly PlannedSocketView[];
  readonly fillers: readonly ComboOption[];
  readonly onSockets: (count: number) => void;
  readonly onFiller: (index: number, code: string) => void;
  readonly onClearFiller: (index: number) => void;
  /** A runeword in the item: the count and the fillers are shown read-only */
  readonly lock?: SocketLock | null;
}

/** Socket count (0 to the base's limit at the item level) and a filler per socket, filled in socket order. */
export function SocketEditor({
  sockets,
  cap,
  maxCap,
  note,
  fromAffix,
  socketed,
  socketViews,
  fillers,
  onSockets,
  onFiller,
  onClearFiller,
  lock,
}: SocketEditorProps) {
  if (lock != null) return <LockedSockets sockets={sockets} lock={lock} fillers={fillers} />;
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
                : `Up to the base's limit at this item level (${String(cap)}).`}
        </p>
        {note !== undefined && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {pickers > 0 && (
        <ol className="space-y-1.5">
          {Array.from({ length: pickers }, (_, index) => {
            const entry = socketed.at(index);
            // a planned jewel: shown with Remove (its picker comes with the socket jewel UI)
            if (entry !== undefined && typeof entry !== 'string') {
              const jewel = socketViews.at(index)?.jewel ?? null;
              return (
                <li key={index} className="flex items-center gap-2">
                  <span className="w-16 shrink-0 text-xs text-muted-foreground">Socket {index + 1}</span>
                  <ItemIcon item={{ kind: 'base', code: entry.base }} size={24} />
                  <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', KIND_NAME_CLASS[entry.q])}>
                    {jewel?.name ?? entry.base}
                  </span>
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
                </li>
              );
            }
            const code = entry;
            return (
              <li key={index} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-xs text-muted-foreground">Socket {index + 1}</span>
                {code !== undefined && <ItemIcon item={{ kind: 'item', code }} size={24} />}
                <ComboPicker
                  id={`planner-socket-${String(index)}`}
                  className="min-w-0 flex-1"
                  options={fillers}
                  selectedId={code ?? null}
                  placeholder="Empty: pick a rune or gem…"
                  searchPlaceholder="Search runes and gems…"
                  maxResults={fillers.length}
                  onSelect={(next) => {
                    onFiller(index, next);
                  }}
                />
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
    </div>
  );
}

/** The sockets of a runeword: its count and recipe, read-only (the Runeword section changes them). */
function LockedSockets({
  sockets,
  lock,
  fillers,
}: {
  readonly sockets: number;
  readonly lock: SocketLock;
  readonly fillers: readonly ComboOption[];
}) {
  const jewels = lock.codes.filter(isJewelCode).length;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        The runeword {lock.name} sets {sockets} socket{sockets === 1 ? '' : 's'} and holds its runes. Remove the runeword (below) to change
        them.
      </p>
      <ol className="space-y-1.5">
        {lock.codes.map((code, index) => (
          <li key={`${String(index)}:${code}`} className="flex items-center gap-2 text-sm">
            <span className="w-16 shrink-0 text-xs text-muted-foreground">Socket {index + 1}</span>
            {isJewelCode(code) ? (
              <span className="text-muted-foreground">Jewel socket: empty</span>
            ) : (
              <>
                <ItemIcon item={{ kind: 'item', code }} size={24} />
                <span>{lock.runeNames?.get(code) ?? fillerName(code, fillers)}</span>
              </>
            )}
          </li>
        ))}
      </ol>
      {jewels > 0 && (
        <p className="text-xs text-muted-foreground">
          The recipe takes {jewels === 1 ? 'a jewel' : `${String(jewels)} jewels`} as well. Jewels are not part of the planner yet: the
          jewel socket{jewels === 1 ? ' stays' : 's stay'} empty here.
        </p>
      )}
    </div>
  );
}
