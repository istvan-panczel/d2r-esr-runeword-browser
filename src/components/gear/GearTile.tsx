import type { CSSProperties, ReactNode } from 'react';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { findItemIcon, useItemIcons, type ItemIconRef } from '@/features/game-data/hooks/useItemIcons';
import { cn } from '@/lib/utils';

/** What a tile shows of an item: its name (in `nameClass`, its quality colour) and its art. */
export interface GearTileItem {
  readonly name: string;
  /** Name colour classes; default the foreground colour */
  readonly nameClass?: string;
  /** The item's art; undefined: the item has none (the placeholder shows) */
  readonly icon?: ItemIconRef;
  /**
   * Drawn in the icon's square when there is no `icon` or icons.json has no art for it, so the tile keeps its height.
   * Without one such a tile shows no icon (and is shorter), as ItemIcon does.
   */
  readonly placeholder?: ReactNode;
}

interface GearTileProps {
  /** Slot or place label above the icon ("Head", "Row 2, col 3"); omitted on the charm tiles */
  readonly label?: string;
  /** null: an empty slot */
  readonly item: GearTileItem | null;
  readonly selected: boolean;
  /** Makes the tile a button (`aria-pressed` while selected); without it, filled or empty, the tile is a plain box */
  readonly onSelect?: () => void;
  /** Small markers drawn over the tile's top right corner (alternatives, changed stats …) */
  readonly badges?: ReactNode;
  readonly iconSize?: number;
  readonly className?: string;
  readonly style?: CSSProperties;
}

const TILE_CLASS = 'relative flex min-h-20 min-w-0 flex-col items-center gap-1 rounded-lg p-1.5 text-center';
const BUTTON_CLASS = 'transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring';
const SELECTED_CLASS = 'border-primary bg-primary/5 ring-1 ring-primary';
const LABEL_CLASS = 'text-[0.65rem] font-medium tracking-wide uppercase';

function Badges({ badges }: { readonly badges: ReactNode }) {
  if (badges === undefined || badges === null || badges === false) return null;
  return <span className="absolute top-1 right-1 flex items-center gap-0.5">{badges}</span>;
}

/** The item's art, else its placeholder in a square of the same size (only once icons.json says there is no art). */
function TileIcon({ item, size }: { readonly item: GearTileItem; readonly size: number }) {
  const { index, failed } = useItemIcons();
  const settled = index !== null || failed;
  const noArt = item.icon === undefined || (settled && (index === null || findItemIcon(index, item.icon) === undefined));
  if (noArt && item.placeholder !== undefined) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center text-muted-foreground"
        style={{ width: size, height: size }}
      >
        {item.placeholder}
      </span>
    );
  }
  return item.icon === undefined ? null : <ItemIcon item={item.icon} size={size} />;
}

/**
 * One compact item: icon, name in its quality colour and the slot. With `onSelect` it is a button: clicking, tapping or
 * Enter / Space shows the item's full card next to the grid (`aria-pressed` while it is the one shown); without it, a
 * plain box with the same look (no hover). An empty slot is a dashed "Empty" box, a button too when `onSelect` is given
 * (the editor picks an empty slot to fill it).
 */
export function GearTile({ label, item, selected, onSelect, badges, iconSize = 44, className, style }: GearTileProps) {
  if (item === null) {
    const content = (
      <>
        {label !== undefined && <span className={LABEL_CLASS}>{label}</span>}
        <span>Empty</span>
        <Badges badges={badges} />
      </>
    );
    const emptyClass = 'justify-center border border-dashed text-xs text-muted-foreground';
    if (onSelect === undefined) {
      return (
        <div style={style} className={cn(TILE_CLASS, emptyClass, className)}>
          {content}
        </div>
      );
    }
    return (
      <button
        type="button"
        style={style}
        aria-pressed={selected}
        title={label === undefined ? 'Empty' : `Empty (${label})`}
        className={cn(TILE_CLASS, emptyClass, BUTTON_CLASS, 'hover:bg-accent/50', selected && SELECTED_CLASS, className)}
        onClick={onSelect}
      >
        {content}
      </button>
    );
  }
  const title = `${item.name}${label === undefined ? '' : ` (${label})`}`;
  const filledContent = (
    <>
      {label !== undefined && <span className={cn(LABEL_CLASS, 'text-muted-foreground')}>{label}</span>}
      <TileIcon item={item} size={iconSize} />
      <span className={cn('line-clamp-2 text-xs leading-tight font-medium break-words', item.nameClass)}>{item.name}</span>
      <Badges badges={badges} />
    </>
  );
  const filledClass = 'justify-start border bg-card shadow-sm';
  if (onSelect === undefined) {
    return (
      <div style={style} title={title} className={cn(TILE_CLASS, filledClass, className)}>
        {filledContent}
      </div>
    );
  }
  return (
    <button
      type="button"
      style={style}
      aria-pressed={selected}
      title={title}
      className={cn(TILE_CLASS, BUTTON_CLASS, filledClass, 'hover:bg-accent/50', selected && SELECTED_CLASS, className)}
      onClick={onSelect}
    >
      {filledContent}
    </button>
  );
}
