import { useState } from 'react';
import { parseStoredPaneWidth, readStoredPaneWidth, writeStoredPaneWidth, type PaneLimits } from '@/lib/paneWidth';

/**
 * A pane width (rem) chosen with `PaneSplitter`, remembered in localStorage under `storageKey` (every access in
 * try/catch: without storage it lasts until the page is left). null is the default width of the layout's CSS. A stored
 * value outside the rem limits is clamped, a corrupt one ignored; `parse` replaces that reading (the loot filter keeps
 * its own). The setter stores the width, or forgets it for null (a double-click reset).
 */
export function useStoredPaneWidth(
  storageKey: string,
  limits: PaneLimits,
  parse: (raw: string | null) => number | null = (raw) => parseStoredPaneWidth(raw, limits)
): readonly [number | null, (rem: number | null) => void] {
  const [width, setWidth] = useState<number | null>(() => readStoredPaneWidth(storageKey, parse));
  const update = (rem: number | null) => {
    setWidth(rem);
    writeStoredPaneWidth(storageKey, rem);
  };
  return [width, update] as const;
}
