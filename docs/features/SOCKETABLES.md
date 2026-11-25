# Socketables Feature

Unified view of all socketable items (gems, runes, crystals) with filtering.

## Purpose

- View all socketable items in one place
- Filter by category via checkboxes
- Filter by quality (only highest tier)
- Search across name and bonus text
- Share filtered views via URL

## Data Sources

| Category    | Table        | Count |
| ----------- | ------------ | ----- |
| Gems        | `gems`       | 48    |
| ESR Runes   | `esrRunes`   | ~46   |
| LoD Runes   | `lodRunes`   | 33    |
| Kanji Runes | `kanjiRunes` | 14    |
| Crystals    | `crystals`   | 36    |

**Total:** ~177 socketable items

## Filter Controls

All controls sit in the shared filter panel (`FilterPanel`), search first like every other list page: the search
row (search, Copy Link), then the "Categories: [All]" row with the category checkboxes and "Only highest gem /
crystal". A "Showing N socketables" line (with the exact-name chip) sits between the panel and the cards.

### Checkbox Group

- 5 checkboxes: Gems, ESR Runes, LoD Runes, Kanji Runes, Crystals
- All checked by default
- "All" button resets all checkboxes to checked
- Toggling updates results immediately

### Only Highest Quality

- Toggle to show only the highest tier of each gem/crystal type
- Default: **true** (shows only Perfect gems and Standard crystals)
- When disabled, shows all quality tiers (Chipped through Perfect for gems, Chipped through Standard for crystals)
- Does not affect runes (runes have no quality tiers)

### Text Search

- Searches against item **name** and **bonus text**
- Input is split by spaces, trimmed
- All words must match (AND logic)
- Supports quoted phrases: `"exact phrase"`
- Example: `resist life` matches items containing both "resist" AND "life"

### Item Count

Item count is displayed in the page title ("Socketables (N)") showing the number of visible items.

## Display

### Item Card

Each socketable displays:

- Name (with item color if available)
- Category badge (Gem, ESR, LoD, Kanji, Crystal)
- Required level
- Bonuses for each gems.htm column, labelled with the short `CATEGORY_LABELS` (`core/utils/itemCategoryMapping.ts`,
  shared with the rune and gem tooltips; the card and the tooltips show them with spaces around each "/",
  `wrappableCategoryLabel`, so the long label wraps). ESR 3.3 headers in brackets:
  - Weapons/Gloves ("Weapon (except Orb, Staff, Wand) / Gloves / Missile / Mythical Arcane Staff")
  - Helms/Boots/Staves/Wands/Orbs/Jewelry/Charms ("Helm / Boots / Staff / Wand / Orb / Amulet / Ring / Charm")
  - Shields/Body Armor/Belts ("Any Shield / Body Armor / Belt")

  Equal columns are shown once (`groupEqualColumns` in `core/utils/columnAffixes.ts`, also used by `RuneTooltip` and
  `GemTooltip`): columns with exactly the same lines in the same order form one block, labelled "All items" when all
  three are equal (Shi Rune: "+5 to Mana after each Kill" once) or with the two column labels joined
  ("Helms / … / Charms / Shields / Body Armor / Belts", `categoryGroupLabel`); the third column stays its own block.
  A block sits at the place of its first column; empty columns are left out. ESR 3.3.04: 30 socketables show one
  block (17 ESR, 9 LoD, 4 Kanji runes), 87 show two (every crystal, 21 ESR, 20 LoD and 10 Kanji runes; 84 of them
  merge the helm and armor columns, 3 the weapon and armor columns), the 48 gems and 12 runes keep three.

- Cube line on the runes made from a Null Rune (see below)
- Source line (see below)

### Cube Line

The screen loads the game-data `cube` bundle once (`useRuneCubeRecipes()`, the loader hook the Cube Recipes page
uses) and the crystal names from the database, and passes each card the recipes that make its rune
(`runeCubeRecipes` in `utils/runeCubeRecipes.ts`): the merged cube.json rows whose ingredients are a Null Rune plus one
or more crystals, keyed by the row's output. The card shows one `Cube: <ingredients joined by " + ">` line per recipe
above the Source line, the ingredients linking to the row on the Cube Recipes page
(`/cube-recipes?family=rune-conversion&out="Moon Rune"`, the row's family narrowed to the rune by the result search).
ESR 3.3.04: the 14 runes of the Kanji Runes category, e.g. Moon Rune "Cube: Null Rune + Frozen Soul" and God Rune
"Cube: Null Rune + Frozen Soul + Enigmatic Cinnabar + Pulsing Opal + Shadow Quartz". The Null Rune + Full Rejuv Potion
→ Wo Rune conversion is not a Null Rune + crystal recipe and gets no line. Nothing is shown while the bundle loads,
when it fails, or for a rune without such a recipe.

### Source Line

The screen loads the game-data `sources` bundle once (`useItemSources()`) and passes the name index to every card.
Each card shows `Source: <labels joined by " · ">` (e.g. "Cube · Drops (random) · Buy: Akara") via the shared
`ItemSourceLine` component, matching the socketable name against `misc` entries (`findItemSource(index, name, 'misc')`).
Nothing is shown while the bundle loads, when it fails, or when the name is not in it. The help icon explains that
the line is derived from the ESR game files and may be incomplete. See GAME-DATA.md → Sources.

### Order

Fixed order: items displayed by category (Gems -> ESR -> LoD -> Kanji -> Crystals), then by tier/name within category. No user sorting options.

## State Management

```typescript
interface SocketablesState {
  readonly enabledCategories: EnabledCategories;
  readonly searchText: string;
  readonly onlyHighestQuality: boolean;
}

interface EnabledCategories {
  readonly gems: boolean;
  readonly esrRunes: boolean;
  readonly lodRunes: boolean;
  readonly kanjiRunes: boolean;
  readonly crystals: boolean;
}
```

**Actions:** `toggleCategory`, `setSearchText`, `toggleOnlyHighestQuality`, `selectAllCategories`, `initializeFromUrl`

## Hooks

- `useFilteredSocketables()` - Category + quality + search filtering
- `useRuneCubeRecipes()` - The Null Rune + crystal cube recipes by rune (cube bundle + crystal names), null while loading
- `useShareUrl()` - Generates shareable URLs with current filter state
- `useUrlInitialize()` - Initializes filters from URL params, cleans URL after load

## Feature Location

```
src/features/socketables/
├── components/
│   ├── CategoryBadge.tsx
│   ├── SocketableCard.tsx
│   └── SocketableFilters.tsx
├── hooks/
│   ├── useFilteredSocketables.ts
│   ├── useRuneCubeRecipes.ts
│   ├── useShareUrl.ts
│   └── useUrlInitialize.ts
├── screens/
│   └── SocketablesScreen.tsx
├── store/
│   └── socketablesSlice.ts
├── types/
│   └── index.ts
└── utils/
    ├── filteringHelpers.ts
    ├── runeCubeRecipes.ts
    ├── socketableColors.ts
    └── socketableIcon.ts
```
