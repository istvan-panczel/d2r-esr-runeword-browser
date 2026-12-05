import type { GearViewMode } from './types';

/** localStorage key of the build page's and the build editor's Compact / Full gear view. */
export const GEAR_VIEW_STORAGE_KEY = 'buildGearView';

/** The paperdoll with one item panel: a build's 12 item cards (22 in the editor) are long to scroll. */
export const DEFAULT_GEAR_VIEW: GearViewMode = 'compact';

/** The views in toggle order, with their labels. */
export const GEAR_VIEW_OPTIONS: readonly { readonly value: GearViewMode; readonly label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'full', label: 'Full' },
];

export function isGearViewMode(value: unknown): value is GearViewMode {
  return GEAR_VIEW_OPTIONS.some((option) => option.value === value);
}
