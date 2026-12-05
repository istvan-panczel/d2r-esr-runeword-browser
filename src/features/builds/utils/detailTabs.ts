// The build detail page's tabs: which ones a variant shows, in order, and the ascendancy tab's label.

import type { VariantData } from '../buildData';
import { variantHasAscendancy, variantHasMerc, variantHasSkills, variantHasSpecialization } from './buildVariants';

export type DetailTab = 'player' | 'skills' | 'ascendancy' | 'mercenary' | 'specialization' | 'description';

/** Whether the build's description has any text to show (null, empty and whitespace-only do not). */
export function hasDescriptionText(description: string | null): description is string {
  return description !== null && description.trim().length > 0;
}

/**
 * The tabs a variant has content for, in display order; Player is always there. The description is the build's (shared
 * by every variant), so its tab comes last in every variant of a described build.
 */
export function availableDetailTabs(variant: VariantData, description: string | null): DetailTab[] {
  return [
    'player',
    ...(variantHasSkills(variant) ? (['skills'] as const) : []),
    ...(variantHasAscendancy(variant) ? (['ascendancy'] as const) : []),
    ...(variantHasMerc(variant) ? (['mercenary'] as const) : []),
    ...(variantHasSpecialization(variant) ? (['specialization'] as const) : []),
    ...(hasDescriptionText(description) ? (['description'] as const) : []),
  ];
}

/** The chosen tab when the variant has it, else Player (the choice is kept across variants that lack it). */
export function shownDetailTab(chosen: DetailTab, available: readonly DetailTab[]): DetailTab {
  return available.includes(chosen) ? chosen : 'player';
}

const ASCENDANCY_SUFFIX = /\sascendancy$/i;

/**
 * The ascendancy tab's label, worded like the game's card title: "Blademaster" → "Blademaster Ascendancy". A stored
 * name that already ends with the word keeps it once.
 */
export function ascendancyTabLabel(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'Ascendancy';
  if (trimmed.toLowerCase() === 'ascendancy' || ASCENDANCY_SUFFIX.test(trimmed)) return trimmed;
  return `${trimmed} Ascendancy`;
}
