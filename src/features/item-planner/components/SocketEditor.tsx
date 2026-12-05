import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ComboPicker, type ComboOption } from '@/features/game-data/components/ComboPicker';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';

interface SocketEditorProps {
  readonly sockets: number;
  /** The base's limit at the item level */
  readonly cap: number;
  /** The count a Socketed affix sets (the count buttons are disabled); null without one */
  readonly fromAffix: number | null;
  readonly socketed: readonly string[];
  readonly fillers: readonly ComboOption[];
  readonly onSockets: (count: number) => void;
  readonly onFiller: (index: number, code: string) => void;
  readonly onClearFiller: (index: number) => void;
}

/** Socket count (0 to the base's limit at the item level) and a filler per socket, filled in socket order. */
export function SocketEditor({ sockets, cap, fromAffix, socketed, fillers, onSockets, onFiller, onClearFiller }: SocketEditorProps) {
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
            : cap === 0
              ? 'This base takes no sockets at this item level.'
              : `Up to the base's limit at this item level (${String(cap)}).`}
        </p>
      </div>
      {pickers > 0 && (
        <ol className="space-y-1.5">
          {Array.from({ length: pickers }, (_, index) => {
            const code = socketed.at(index);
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
