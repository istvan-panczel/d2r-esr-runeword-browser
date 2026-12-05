import type { CSSProperties } from 'react';

/**
 * Pure helpers of the shared pane splitter (`src/components/PaneSplitter.tsx`): one pane of a two-pane row is sized by
 * dragging the vertical divider beside it. Widths are measured in px while dragging and stored in rem (so a chosen width
 * follows the Text size setting).
 */

/** Which side of the divider the sized pane is on: `start` (left: dragging right grows it) or `end` (right: dragging left grows it). */
export type PaneSide = 'start' | 'end';

/** The sized pane's limits: a minimum in rem, and a maximum in rem and/or as a share of the row (the smaller wins). */
export interface PaneLimits {
  readonly minRem: number;
  readonly maxRem?: number;
  /** The widest pane as a share of the row (both panes and the gap), e.g. 0.6 */
  readonly maxFraction?: number;
}

/** The pane's allowed width in px. */
export interface PaneBounds {
  readonly min: number;
  readonly max: number;
}

/** Arrow keys move the divider this far (rem); with Shift the big step. */
export const PANE_STEP_REM = 1;
export const PANE_BIG_STEP_REM = 4;

/** A stored value beyond this is junk (no screen is that wide in rem), not a preference. */
export const MAX_STORED_PANE_REM = 400;

/**
 * The width (px) the pane may take in a row `rowPx` wide: at least the minimum, even when the maximum (the smaller of
 * `maxRem` and `maxFraction` of the row; the whole row without either) is less.
 */
export function paneBounds(rowPx: number, remPx: number, limits: PaneLimits): PaneBounds {
  const min = limits.minRem * remPx;
  const byRem = limits.maxRem === undefined ? Infinity : limits.maxRem * remPx;
  const byRow = limits.maxFraction === undefined ? Infinity : rowPx * limits.maxFraction;
  const max = Math.min(byRem, byRow);
  return { min, max: Math.max(min, Number.isFinite(max) ? max : rowPx) };
}

/** `px` kept within the bounds. */
export function clampPaneWidth(px: number, bounds: PaneBounds): number {
  return Math.min(bounds.max, Math.max(bounds.min, px));
}

/** The pane's width (px) after the pointer moved `deltaX` px since the press, when it was `startPx` wide. */
export function paneWidthForDrag(startPx: number, deltaX: number, side: PaneSide, bounds: PaneBounds): number {
  return clampPaneWidth(side === 'start' ? startPx + deltaX : startPx - deltaX, bounds);
}

/** Key step sizes in rem. */
export interface PaneSteps {
  readonly stepRem: number;
  readonly bigStepRem: number;
}

const DEFAULT_STEPS: PaneSteps = { stepRem: PANE_STEP_REM, bigStepRem: PANE_BIG_STEP_REM };

/**
 * The pane's width (px) after a key press on the divider, or null for a key it does not handle. ArrowLeft / ArrowRight
 * move the divider a step (Shift: a bigger one), so they shrink / grow a `start` pane and grow / shrink an `end` pane;
 * Home / End jump to the minimum / maximum width.
 */
export function paneWidthForKey(
  key: string,
  shift: boolean,
  currentPx: number,
  bounds: PaneBounds,
  remPx: number,
  side: PaneSide = 'start',
  steps: PaneSteps = DEFAULT_STEPS
): number | null {
  const step = (shift ? steps.bigStepRem : steps.stepRem) * remPx;
  const grow = side === 'start' ? step : -step;
  switch (key) {
    case 'ArrowLeft':
      return clampPaneWidth(currentPx - grow, bounds);
    case 'ArrowRight':
      return clampPaneWidth(currentPx + grow, bounds);
    case 'Home':
      return bounds.min;
    case 'End':
      return bounds.max;
    default:
      return null;
  }
}

/** The divider's value for assistive tech: "24 rem, 31% of the row" (rem to one decimal; the row is both panes and the gap). */
export function paneValueText(panePx: number, rowPx: number, remPx: number): string {
  const rem = remPx > 0 ? Math.round((panePx / remPx) * 10) / 10 : 0;
  const share = rowPx > 0 ? Math.round((panePx / rowPx) * 100) : 0;
  return `${String(rem)} rem, ${String(share)}% of the row`;
}

/**
 * A stored width (rem), or null when nothing usable is stored (missing, not a number, not positive, beyond
 * `MAX_STORED_PANE_REM`). A usable value outside the rem limits is clamped to them.
 */
export function parseStoredPaneWidth(raw: string | null, limits: PaneLimits): number | null {
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_STORED_PANE_REM) return null;
  return Math.min(limits.maxRem ?? Infinity, Math.max(limits.minRem, value));
}

/** Reads a stored width with `parse`; null without storage (private windows, blocked site data) or a usable value. */
export function readStoredPaneWidth(key: string, parse: (raw: string | null) => number | null): number | null {
  try {
    return parse(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** Stores the width (rem, two decimals), or removes it for null (back to the default). Ignores storage errors. */
export function writeStoredPaneWidth(key: string, rem: number | null): void {
  try {
    if (rem === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, String(Math.round(rem * 100) / 100));
  } catch {
    // Not remembered; the width still applies until the page is left.
  }
}

/** The inline style that sets the pane's CSS variable to a chosen width, or nothing for the default (the classes' value). */
export function paneWidthStyle(cssVar: `--${string}`, rem: number | null): CSSProperties | undefined {
  return rem === null ? undefined : { [cssVar]: `${String(rem)}rem` };
}
