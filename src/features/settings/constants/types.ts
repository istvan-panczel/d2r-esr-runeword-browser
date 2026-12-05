export type Theme = 'dark' | 'light';
export type TextSize = 'small' | 'normal' | 'large' | 'extralarge';
/** The Page width setting: `standard` 1280 px pages (default), `wide` 1920 px, `full` the whole window minus the side gutters. */
export type PageWidthMode = 'standard' | 'wide' | 'full';
/** The loot filter rule editor's view: `basic` (the common fields, the default) or `advanced` (every field). */
export type RuleViewMode = 'basic' | 'advanced';
/** The builds gear view (build page and editor): `compact` (a paperdoll and the selected item, the default) or `full` (every item card). */
export type GearViewMode = 'compact' | 'full';
/** The planned item preview's stats: `source` (own lines, runeword, socket fillers, enhancements apart; the default) or `total` (one added-up list). */
export type ItemStatsViewMode = 'source' | 'total';
