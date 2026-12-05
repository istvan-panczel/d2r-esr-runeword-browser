/**
 * Scrolling of the Compact gear views, the build page's and the editor's (DOM only): the doll column and the slot panel
 * sit side by side on wide pages and stacked (panel under the doll) on narrow ones.
 */

/**
 * Marks the Compact gear block (switches, doll and panel); inside it the doll (or its column) carries
 * `data-compact-doll` and the panel `data-compact-panel`. The doll element must have a box (not `display: contents`).
 */
export const COMPACT_GEAR_ATTRIBUTE = 'data-compact-gear';

/** Whether the panel sits under the doll column (the narrow layout) rather than beside it. */
function panelIsStacked(panel: HTMLElement): boolean {
  const doll = panel.closest(`[${COMPACT_GEAR_ATTRIBUTE}]`)?.querySelector('[data-compact-doll]');
  if (doll === null || doll === undefined) return true;
  return panel.getBoundingClientRect().top >= doll.getBoundingClientRect().bottom - 1;
}

/**
 * "Go to slot": bring the doll and the panel into view. Side by side the whole block scrolls to the top (the doll column
 * is sticky); stacked only the panel fits, so the panel scrolls to the top.
 */
export function revealCompactPanel(panel: HTMLElement): void {
  const block = panelIsStacked(panel) ? panel : (panel.closest(`[${COMPACT_GEAR_ATTRIBUTE}]`) ?? panel);
  block.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** After a tile tap (only then, not on render or a switch) on a narrow page: scroll the panel up when its top is in the lower part of the screen or below it. */
export function revealStackedPanel(panel: HTMLElement): void {
  if (!panelIsStacked(panel)) return;
  if (panel.getBoundingClientRect().top > window.innerHeight * 0.6) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
