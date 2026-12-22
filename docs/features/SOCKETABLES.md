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
| ESR Runes   | `esrRunes`   | 47    |
| LoD Runes   | `lodRunes`   | 33    |
| Kanji Runes | `kanjiRunes` | 14    |
| Crystals    | `crystals`   | 36    |

**Total:** 178 socketable items (ESR 3.4)

All five tables are parsed from `gems.htm`: one `<div class="dg esr-gem">` block per socketable since ESR 3.4 (name in
`.esr-gem-name`, "Req Lvl" in the title, three bonus columns), read by `parsers/shared/socketableBlocks.ts`; the kinds
are told apart by the name's `<font>` colour (CORE-DATA.md "Page markup (ESR 3.4)"). The table markup of older pages is
no longer read.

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
  A block sits at the place of its first column; empty columns are left out. ESR 3.4 (as 3.3.04): 30 socketables show one
  block (17 ESR, 9 LoD, 4 Kanji runes), 87 show two (every crystal, 21 ESR, 20 LoD and 10 Kanji runes; 84 of them
  merge the helm and armor columns, 3 the weapon and armor columns), the 48 gems and 12 runes keep three.

- Cube line on the runes a cube recipe makes (see below)
- Source line (see below)

### Cube Line

The screen loads the game-data `cube` bundle once (`useRuneCubeRecipes()`, the loader hook the Cube Recipes page
uses) and the rune names (ES, LoD and Kanji runes) from the database, and passes each card the recipes that make its
rune (`runeCubeRecipes` in `utils/runeCubeRecipes.ts`). Rule: a merged cube.json row of any family, with any
ingredients, whose result is exactly the name of a rune and that has no random pool (`odds`), keyed by that result.
The merged rows that cover many runes at once never name one rune as their result, so they get no line: the upgrade
chain ("2× the same rune" → "The next rune"), the downgrades ("A rune" → "The rune one grade lower"), the Ancient Decal
swaps ("Y Rune (an LoD rune)") and the Crystal Can rows ("The same Crystal Can (…) + Null Rune"). The card shows one
`Cube: <ingredients joined by " + ">` line per recipe above the Source line, the ingredients linking to the row on the
Cube Recipes page (`/cube-recipes?family=rune-conversion&out="Moon Rune"`, the row's family narrowed to the rune by the
result search). ESR 3.4 (as 3.3.04), 17 runes:

- The 14 Kanji runes, Null Rune plus crystals, e.g. Moon Rune "Cube: Null Rune + Frozen Soul" and God Rune "Cube: Null
  Rune + Frozen Soul + Enigmatic Cinnabar + Pulsing Opal + Shadow Quartz" (family `rune-conversion`)
- Wo Rune "Cube: Null Rune + Full Rejuv Potion" and Null Rune "Cube: Wo Rune + Full Rejuv Potion" (`rune-conversion`)
- Mi Rune "Cube: Blackmoor + Crushed Gem" (family `gem-extras`)

Nothing is shown while the bundle loads, when it fails, or for a rune without such a recipe.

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
- `useRuneCubeRecipes()` - The cube recipes that make a rune, by rune (cube bundle + rune names), null while loading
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
