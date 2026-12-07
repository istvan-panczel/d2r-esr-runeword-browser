import type { ReactNode } from 'react';
import { Gem, Hammer, PenLine, Package, TriangleAlert } from 'lucide-react';
import type { ItemRef } from '../buildData';
import { hasSlotMarkers, type SlotMarkers } from '../utils/gearTiles';

const MUTED = 'text-[10px] leading-none font-medium text-muted-foreground tabular-nums';

const plural = (count: number, noun: string) => `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

function Marker({ title, className, children }: { readonly title: string; readonly className?: string; readonly children: ReactNode }) {
  return (
    <span title={title} className={className ?? MUTED}>
      {/* the glyph and count are for the eye; a screen reader gets the words only */}
      <span aria-hidden>{children}</span>
      <span className="sr-only">{`, ${title}`}</span>
    </span>
  );
}

/**
 * A gear tile's markers (GearTile `badges`): amber triangle for changed / missing stats, `+N` alternatives, a hammer for
 * crafts or a note, `⬢N` socket fillers. Each has a tooltip and screen reader text. Renders nothing without markers.
 */
export function GearSlotBadges({ markers }: { readonly markers: SlotMarkers }) {
  if (!hasSlotMarkers(markers)) return null;
  const work = [
    markers.crafts > 0 ? plural(markers.crafts, 'crafting / corruption annotation') : null,
    markers.hasNote ? 'a note' : null,
  ].filter((part) => part !== null);
  return (
    <>
      {markers.diff !== undefined && (
        <Marker
          title={markers.diff === 'changed' ? 'Stats changed since this build was saved' : 'May no longer exist in the current ESR version'}
          className="text-amber-600 dark:text-amber-400"
        >
          <TriangleAlert className="size-3" aria-hidden />
        </Marker>
      )}
      {markers.alternatives > 0 && <Marker title={plural(markers.alternatives, 'alternative')}>+{markers.alternatives}</Marker>}
      {work.length > 0 && (
        <Marker title={`Has ${work.join(' and ')}`} className="text-muted-foreground">
          <Hammer className="size-3" aria-hidden />
        </Marker>
      )}
      {markers.socketed > 0 && <Marker title={plural(markers.socketed, 'socket filler')}>⬢{markers.socketed}</Marker>}
    </>
  );
}

const PLACEHOLDER_ICON = {
  unique: Package,
  mythical: Package,
  set: Package,
  runeword: Gem,
  gemword: Gem,
  freetext: PenLine,
  planned: Package,
} as const;

/**
 * The icon-box placeholder of a build item without art (GearTileItem `placeholder`), by `ItemRefTile.placeholderKind`:
 * a gem for runewords / gemwords without a chosen base, a pen for custom text, a box for a unique / set / planned item
 * whose art icons.json lacks. Size it like the tile's icon.
 */
export function GearTilePlaceholder({ kind, size = 28 }: { readonly kind: ItemRef['type']; readonly size?: number }) {
  const Icon = PLACEHOLDER_ICON[kind];
  return <Icon style={{ width: size, height: size }} strokeWidth={1.5} aria-hidden />;
}
