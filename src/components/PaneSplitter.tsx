import { useEffect, useRef, useState } from 'react';
import {
  PANE_BIG_STEP_REM,
  PANE_STEP_REM,
  paneBounds,
  paneValueText,
  paneWidthForDrag,
  paneWidthForKey,
  type PaneLimits,
  type PaneSide,
} from '@/lib/paneWidth';
import { cn } from '@/lib/utils';

export interface PaneSplitterProps {
  /** The two-pane row (pane, gap, other pane): a `maxFraction` is of its width, and the CSS variable is written on it. */
  readonly rowRef: React.RefObject<HTMLElement | null>;
  /** The sized pane, whose rendered width is the splitter's value. */
  readonly paneRef: React.RefObject<HTMLElement | null>;
  /** The id of the sized pane (`aria-controls`). */
  readonly paneId: string;
  /** Which side of the divider the sized pane is on: `start` (dragging right grows it) or `end` (dragging left grows it). */
  readonly side: PaneSide;
  /** The custom property on the row that the layout's CSS reads the pane width from, e.g. `--rule-list-width`. */
  readonly cssVar: `--${string}`;
  /** The pane's limits; the layout's CSS should clamp the variable the same way (so a shrinking window keeps them). */
  readonly limits: PaneLimits;
  /** The accessible name ("Resize the rule list"). */
  readonly label: string;
  /** The tooltip ("Drag to resize the rule list; double-click to reset"). */
  readonly title: string;
  /** A new width in rem, or null for the default: once a drag ends, on a key press and on reset (double-click). */
  readonly onResize: (rem: number | null) => void;
  /**
   * The display classes: hidden where the layout stacks, `flex` where it has two panes (e.g. `hidden lg:flex`,
   * `hidden @5xl/page:flex`). Other classes are added to the handle as well.
   */
  readonly className: string;
  /** The gap between the panes in rem (default 1, `gap-4`): the handle fills it, beside the pane's edge. */
  readonly gapRem?: number;
  /** Arrow key steps in rem (default 1; with Shift 4). */
  readonly stepRem?: number;
  readonly bigStepRem?: number;
}

interface Drag {
  readonly pointerId: number;
  readonly startX: number;
  readonly startPx: number;
  /** The row and root font size at the press (neither changes while dragging). */
  readonly rowPx: number;
  readonly remPx: number;
  /** The latest pointer x, applied on the next animation frame. */
  clientX: number;
  frame: number | null;
  rem: number | null;
}

function rootFontPx(): number {
  const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(size) && size > 0 ? size : 16;
}

const width = (ref: React.RefObject<HTMLElement | null>) => ref.current?.getBoundingClientRect().width ?? 0;

/** Text selection and the cursor while a drag is on (the pointer leaves the thin handle). */
function setDragStyles(on: boolean) {
  document.body.style.userSelect = on ? 'none' : '';
  document.body.style.cursor = on ? 'col-resize' : '';
}

/**
 * A vertical divider that resizes one pane of a two-pane row. Render it inside the sized pane (which must be a
 * positioned element: `relative`, `sticky` …): it is absolutely positioned in the gap beside the pane's inner edge
 * (right of a `start` pane, left of an `end` pane), along the pane's height. Drag it (pointer capture), use ArrowLeft /
 * ArrowRight (Shift: bigger steps), Home / End, or double-click to reset. While dragging it writes the width to
 * `cssVar` on the row at most once per animation frame (no React render per pointer move) and commits on release.
 */
export function PaneSplitter({
  rowRef,
  paneRef,
  paneId,
  side,
  cssVar,
  limits,
  label,
  title,
  onResize,
  className,
  gapRem = 1,
  stepRem = PANE_STEP_REM,
  bigStepRem = PANE_BIG_STEP_REM,
}: PaneSplitterProps) {
  const [size, setSize] = useState({ row: 0, pane: 0, rem: 16 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const handleRef = useRef<HTMLDivElement>(null);

  // The value and the bounds for assistive tech follow the rendered widths (window resizes, page width, text size).
  // Not while dragging: the drag writes the width and the value straight to the DOM, and the state catches up once.
  useEffect(() => {
    const row = rowRef.current;
    const pane = paneRef.current;
    if (!row || !pane) return;
    const observer = new ResizeObserver(() => {
      if (drag.current) return;
      setSize({ row: width(rowRef), pane: width(paneRef), rem: rootFontPx() });
    });
    observer.observe(row);
    observer.observe(pane);
    return () => {
      observer.disconnect();
    };
  }, [rowRef, paneRef]);

  // A drag cut short by unmounting (a tab or view switch) must not leave the page unselectable.
  useEffect(
    () => () => {
      const active = drag.current;
      if (!active) return;
      if (active.frame !== null) cancelAnimationFrame(active.frame);
      setDragStyles(false);
    },
    []
  );

  const bounds = paneBounds(size.row, size.rem, limits);
  const current = () => {
    const rem = rootFontPx();
    return { rem, px: width(paneRef), bounds: paneBounds(width(rowRef), rem, limits) };
  };

  // A drag moves the pane by writing the CSS variable on the row (no React render per pointer move, which would
  // re-render the whole layout), at most once per animation frame; the width is committed on release.
  const applyDrag = () => {
    const active = drag.current;
    if (!active) return;
    active.frame = null;
    const px = paneWidthForDrag(active.startPx, active.clientX - active.startX, side, paneBounds(active.rowPx, active.remPx, limits));
    active.rem = px / active.remPx;
    rowRef.current?.style.setProperty(cssVar, `${String(active.rem)}rem`);
    handleRef.current?.setAttribute('aria-valuenow', String(Math.round(px)));
    handleRef.current?.setAttribute('aria-valuetext', paneValueText(px, active.rowPx, active.remPx));
  };

  const endDrag = () => {
    const ended = drag.current;
    if (!ended) return;
    if (ended.frame !== null) {
      cancelAnimationFrame(ended.frame);
      applyDrag();
    }
    drag.current = null;
    setDragging(false);
    setDragStyles(false);
    setSize({ row: width(rowRef), pane: width(paneRef), rem: rootFontPx() });
    if (ended.rem !== null) onResize(ended.rem);
  };

  return (
    <div
      ref={handleRef}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={paneId}
      aria-valuenow={Math.round(size.pane)}
      aria-valuetext={paneValueText(size.pane, size.row, size.rem)}
      aria-valuemin={Math.round(bounds.min)}
      aria-valuemax={Math.round(bounds.max)}
      title={title}
      tabIndex={0}
      className={cn(
        'group/splitter absolute top-0 bottom-0 z-10 cursor-col-resize touch-none items-center justify-center focus-visible:outline-none',
        className
      )}
      // Centred in the gap beside the pane's inner edge, along the pane's height.
      style={{ width: `${String(gapRem)}rem`, [side === 'start' ? 'right' : 'left']: `-${String(gapRem)}rem` }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        // No text selection or native drag from the press.
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startPx: width(paneRef),
          rowPx: width(rowRef),
          remPx: rootFontPx(),
          clientX: event.clientX,
          frame: null,
          rem: null,
        };
        setDragging(true);
        setDragStyles(true);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.pointerId !== event.pointerId) return;
        active.clientX = event.clientX;
        active.frame ??= requestAnimationFrame(applyDrag);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => {
        onResize(null);
      }}
      onKeyDown={(event) => {
        const { rem, px, bounds: now } = current();
        const next = paneWidthForKey(event.key, event.shiftKey, px, now, rem, side, { stepRem, bigStepRem });
        if (next === null) return;
        event.preventDefault();
        onResize(next / rem);
      }}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors group-hover/splitter:bg-border',
          dragging && 'bg-border'
        )}
      />
      <span
        aria-hidden
        className={cn(
          'relative',
          'h-12 w-1 rounded-full bg-border transition-colors group-hover/splitter:bg-primary/60 group-focus-visible/splitter:bg-primary group-focus-visible/splitter:ring-2 group-focus-visible/splitter:ring-ring',
          dragging && 'bg-primary'
        )}
      />
    </div>
  );
}
