/**
 * The Rules tab's list width (the splitter between the rule list and the editor on two-pane layouts). The width is a
 * preference in rem (so it follows the Text size setting), stored per browser; null means the per-page-width default
 * of the CSS. Shown clamped between `RULE_LIST_MIN_REM` and `RULE_LIST_MAX_FRACTION` of the row. The generic parts
 * live in `src/lib/paneWidth.ts` (the shared `PaneSplitter`); these are the rule list's own values and the names its tests use.
 */

import {
  MAX_STORED_PANE_REM,
  clampPaneWidth,
  paneBounds,
  paneValueText,
  paneWidthForKey,
  readStoredPaneWidth,
  writeStoredPaneWidth,
  type PaneBounds,
  type PaneLimits,
} from '@/lib/paneWidth';

/** localStorage key of the chosen width (rem, as a number string). */
export const RULE_LIST_WIDTH_STORAGE_KEY = 'loot-filters/rule-list-width';
/** The narrowest list. */
export const RULE_LIST_MIN_REM = 18;
/** The widest list, as a share of the row (list, gap and editor). */
export const RULE_LIST_MAX_FRACTION = 0.6;
/** Arrow keys move the splitter this far (rem); with Shift `RULE_LIST_BIG_STEP_REM`. */
export const RULE_LIST_STEP_REM = 1;
export const RULE_LIST_BIG_STEP_REM = 4;

/** The list's limits for the shared splitter (`PaneSplitter`). */
export const RULE_LIST_LIMITS: PaneLimits = { minRem: RULE_LIST_MIN_REM, maxFraction: RULE_LIST_MAX_FRACTION };

/**
 * The stored width, or null when nothing usable is stored (missing, not a number, out of range). Stricter than the
 * shared `parseStoredPaneWidth` (which clamps): a value under the minimum is dropped, as it always was here.
 */
export function parseRuleListWidth(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < RULE_LIST_MIN_REM || value > MAX_STORED_PANE_REM) return null;
  return value;
}

/** The width (px) the list may take in a row `rowPx` wide: at least the minimum, even when 60% of the row is less. */
export function ruleListBounds(rowPx: number, remPx: number): PaneBounds {
  return paneBounds(rowPx, remPx, RULE_LIST_LIMITS);
}

/** `px` kept within the bounds. */
export const clampRuleListWidth = clampPaneWidth;

/**
 * The width (px) after a key press on the splitter, or null for a key it does not handle: ArrowLeft / ArrowRight move
 * it a step (Shift: a bigger one), Home / End jump to the minimum / maximum.
 */
export function ruleListWidthForKey(key: string, shift: boolean, currentPx: number, bounds: PaneBounds, remPx: number): number | null {
  return paneWidthForKey(key, shift, currentPx, bounds, remPx, 'start', {
    stepRem: RULE_LIST_STEP_REM,
    bigStepRem: RULE_LIST_BIG_STEP_REM,
  });
}

/** The splitter's value for assistive tech: "24 rem, 31% of the row" (rem to one decimal; the row is list, gap and editor). */
export const ruleListValueText = paneValueText;

/** Reads the stored width; null without storage (private windows, blocked site data) or a usable value. */
export function readRuleListWidth(): number | null {
  return readStoredPaneWidth(RULE_LIST_WIDTH_STORAGE_KEY, parseRuleListWidth);
}

/** Stores the width (rem, two decimals), or removes it for null (back to the default). Ignores storage errors. */
export function writeRuleListWidth(rem: number | null): void {
  writeStoredPaneWidth(RULE_LIST_WIDTH_STORAGE_KEY, rem);
}
