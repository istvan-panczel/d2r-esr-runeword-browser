# Feature: Build Sharing with Supabase Backend

## Overview

Add a backend-powered "save and share your build" feature to the existing client-side-only React Vite app. The app currently displays Diablo 2 Resurrected mod items (unique items and runewords) with filters and search. This feature lets users create builds, save them, share them publicly, and like other users' builds.

## Technology Choice

**Primary: Supabase (BaaS)**

Supabase was chosen because:

- Free tier covers the expected scale (~100-200 users, ~10 builds per user)
- Built-in auth, PostgreSQL database, auto-generated APIs, Row Level Security
- No need to build or host a separate backend server (no Express/NestJS)
- The client SDK (`@supabase/supabase-js`) integrates directly into the existing React Vite app
- Data is portable — standard PostgreSQL under the hood, no vendor lock-in

### Supabase Free Tier Limits

- 500 MB database storage
- 50,000 monthly active users for auth
- 1 GB file storage
- 2 GB database egress
- 500,000 edge function invocations/month
- **Pausing behavior:** Free tier projects pause after 7 days of inactivity. When a paused project receives a request, Supabase auto-resumes it in ~1-2 minutes. No data is lost during a pause. The first user after inactivity experiences a slow load while Supabase wakes up, then everything works normally. This is acceptable for a niche app with a small userbase. No keep-alive cron needed for v1.

## State Management Architecture

The builds feature follows the existing codebase patterns: **Redux slices + Redux Saga** for all state management.

### Slices & Sagas

- **Auth slice + saga**: Watches Supabase `onAuthStateChange`, stores user/session/profile state globally. Handles login, logout, profile updates.
- **Builds slice + saga**: Handles builds listing, CRUD operations, pagination state, filters, and search.
- **Likes**: Part of the builds slice — stores liked state per build with optimistic updates on toggle.

### HTTP Client

Native `fetch()` via the `@supabase/supabase-js` SDK. The app does not use axios or any other HTTP library. No interceptors.

### Why Not React Query / TanStack Query

Not needed at this scale. Adding it would introduce a second state management paradigm alongside Redux. All Supabase interactions go through sagas, keeping the architecture consistent.

### Saga Patterns (from existing codebase)

- **Action chains**: `fetchBuilds` → `fetchBuildsSuccess` → UI update (same pattern as the data-sync pipeline)
- **Error handling**: `fetchBuildsFailure` with error state in the slice
- **Parallel operations**: `all()` where applicable (e.g., fetching build + checking like status)

## Authentication

### Providers

1. **Discord OAuth (primary)** — Most users in the mod community have Discord. One-click sign-in, lowest friction.
2. **Email magic link (secondary)** — For users without Discord. No password management or reset flows needed.

### Auth Flow

1. User clicks "Sign in with Discord" (or enters email for magic link)
2. Supabase handles the OAuth/magic link flow, token management, and session persistence
3. On first login, a database trigger auto-creates a `profiles` row
   - For Discord users: pre-fill `display_name` from their Discord username
   - For magic link users: default to a placeholder like "Adventurer"
   - A random 4-digit discriminator (1000-9999) is assigned automatically
4. **Post-registration consent gate** (first login only, detected by `privacy_policy_accepted_at IS NULL`):
   - After OAuth redirect completes, user is authenticated but cannot access build features until accepting the privacy policy
   - A consent gate screen is shown with:
     - Privacy policy link + unchecked acceptance checkbox (GDPR requires active consent — must not be pre-checked)
     - Profile setup: confirm or change display name
     - "Continue" button (disabled until checkbox is checked)
   - On acceptance: `privacy_policy_accepted_at` timestamp is set, user proceeds to their intended destination
5. Subsequent logins skip the consent gate entirely and return to the page the user was on before clicking Sign In
6. **Post-auth redirect**: Before initiating the OAuth/magic link flow, the app stores the current URL (or intended destination) in `sessionStorage`. After auth completes and the consent gate (if needed) is passed, the app navigates back to that stored URL. This way, a user clicking "Sign In" from `/builds/new` returns to `/builds/new` after login.
7. Email addresses are never exposed publicly — only `display_name#discriminator` from the `profiles` table is visible to other users

### Sign-In UI

Clicking the "Sign In" button opens a **Dialog modal** (centered overlay using the existing Dialog component) with:

- **"Sign in with Discord"** button (primary, prominent)
- Separator: "or"
- **Email input** + **"Send magic link"** button

The dialog closes on successful auth initiation (Discord redirects away; magic link shows a "Check your email" confirmation).

**Auth errors** (Discord denied/cancelled, magic link expired, session refresh failure): Show a **toast notification** (Sonner) with the error message (e.g., "Sign-in was cancelled", "Magic link expired — please try again"). User stays on the current page and can retry by reopening the Sign In dialog.

### Consent Gate

After first login, a **full-page modal overlay** is rendered (non-dismissible, covers the entire viewport). It cannot be closed — the user must accept to proceed.

The overlay contains:

- Privacy policy link + unchecked acceptance checkbox
- Display name field (pre-filled from Discord username or "Adventurer")
- "Continue" button (disabled until checkbox is checked)

**Implementation:** The auth saga detects `privacy_policy_accepted_at IS NULL` after login, sets a `needsConsent` flag in Redux. A top-level component renders the full-page overlay when this flag is true, blocking all other interaction. On acceptance, the saga updates the profile and clears the flag.

### Auth Code (Reference)

```ts
// Discord login
const { error } = await supabase.auth.signInWithOAuth({
  provider: 'discord',
});

// Magic link login
const { error } = await supabase.auth.signInWithOtp({
  email: userEmail,
});
```

## Navigation & Header

### Desktop

The header navigation adds "Builds" as the last content item (after the existing Ascendancies link):

```
[Runewords] [Socketables] [Uniques] [Mythicals] [Ascendancies] [Builds]  ...  [Sign In] [Settings]
```

- **Signed out**: "Sign In" button appears next to the Settings gear icon
- **Signed in**: "Sign In" is replaced by the user's **avatar + DisplayName#1234** as a dropdown button

### User Dropdown Menu (when signed in)

- **My Builds** — navigates to `/builds` with "My Builds" filter active
- **Profile** — navigates to `/user/:currentUserId`
- **Sign Out**

### Mobile

Sign In button and user dropdown appear in the hamburger menu sheet, alongside the existing nav items.

## Authentication Prompts

When a logged-out user interacts with authenticated-only features:

- **Clicking Like**: An inline popover/tooltip appears on the like button: "Sign in to like builds" with a sign-in link
- **Clicking Create Build**: An inline popover/tooltip appears: "Sign in to create builds" with a sign-in link

No modal dialogs or page redirects — keep prompts lightweight and non-disruptive.

## Data Model

### Tables

#### `profiles`

| Column                     | Type      | Notes                                                                                                                                                                    |
| -------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                         | uuid (PK) | FK → `auth.users.id` with `ON DELETE CASCADE`                                                                                                                            |
| display_name               | text      | Chosen by user, visible publicly                                                                                                                                         |
| discriminator              | smallint  | Random 1000-9999, NOT NULL, DEFAULT `floor(random() * 9000 + 1000)::smallint`. On collision during display name change, retry with a new random value (max 10 attempts). |
| avatar_url                 | text      | Optional, from Discord metadata                                                                                                                                          |
| privacy_policy_accepted_at | timestamp | Set on first consent, required to use build features                                                                                                                     |
| created_at                 | timestamp | Default `now()`                                                                                                                                                          |
| updated_at                 | timestamp | Auto-updated                                                                                                                                                             |

**Constraints:**

- `UNIQUE(display_name, discriminator)` — prevents true duplicates while allowing same display names with different discriminators
- Display format everywhere: `Name#1234` (always visible, like old Discord style)
- On display name change, a new discriminator is generated. If the `(new_name, new_discriminator)` pair collides with an existing one, retry with a new random discriminator (up to 10 attempts before returning an error)
- `updated_at` is auto-set on every row update via a PostgreSQL trigger (using `moddatetime` extension or a custom trigger)

#### `builds`

| Column              | Type      | Notes                                                        |
| ------------------- | --------- | ------------------------------------------------------------ |
| id                  | uuid (PK) | Auto-generated                                               |
| user_id             | uuid (FK) | References `profiles.id`                                     |
| name                | text      | Build name (e.g., "Hammerdin MF")                            |
| description         | text      | Optional notes/guide                                         |
| class               | text      | Character class                                              |
| build_data          | jsonb     | The actual build: item references with snapshots (see below) |
| esr_version         | text      | ESR version when the build was first created. Never changes. |
| esr_version_updated | text      | ESR version when last edited. Null if never edited.          |
| likes_count         | integer   | Default `0`, updated via trigger                             |
| created_at          | timestamp | Default `now()`                                              |
| updated_at          | timestamp | Auto-updated via trigger (same as profiles)                  |

**Constraints:**

- `builds.user_id` → `profiles.id` with `ON DELETE CASCADE` (deleting a profile cascades to all their builds)
- `updated_at` auto-set on every row update via trigger

All builds are public. There is no private/draft state.

#### `likes`

| Column   | Type      | Notes                                             |
| -------- | --------- | ------------------------------------------------- |
| build_id | uuid (FK) | References `builds.id` with `ON DELETE CASCADE`   |
| user_id  | uuid (FK) | References `profiles.id` with `ON DELETE CASCADE` |

**Constraints:**

- `PRIMARY KEY (build_id, user_id)` — composite PK, enforces one like per user per build
- Cascading deletes: deleting a build removes all its likes; deleting a profile removes all their likes

### `build_data` JSONB Structure

The database stores **typed item references** with full item snapshots. Each equipment slot is either a structured reference or `null` (empty slot).

#### Item Reference Types

There are seven types of item references:

**Unique item** — references a unique item from `htmUniqueItems`, includes a full snapshot of the item's stats at the time the build was created/edited. The stored `id` is informational only: the local auto-increment ID is reassigned on every data re-sync, so the item is resolved by snapshot `name` and, among same-name variants, by snapshot similarity (base item, category, properties, level — see `utils/itemLookup.ts`):

```json
{
  "type": "unique",
  "id": 42,
  "snapshot": {
    "name": "Harlequin Crest",
    "baseItem": "Shako",
    "category": "Helm",
    "reqLevel": 62,
    "properties": ["+2 to All Skill Levels", "+1-148 to Life (+1.5 per Character Level)", "..."]
  }
}
```

Snapshot fields for uniques: `name`, `baseItem`, `category`, `reqLevel`, `properties` (stored as strings — the `rawText` values from `Affix` objects where applicable). Other `htmUniqueItems` fields (`baseItemCode`, `itemLevel`, `isAncientCoupon`, `gambleItem`) are not included — they're not useful for display on a build page.

**Mythical unique** — references a mythical unique item from `mythicalUniques` (resolved by name + snapshot similarity, like uniques), includes a snapshot:

```json
{
  "type": "mythical",
  "id": 7,
  "snapshot": {
    "name": "Tyrael's Might",
    "baseItem": "Sacred Armor",
    "category": "Body Armor",
    "reqLevel": 84,
    "properties": ["+2 to All Skills", "+150% Enhanced Defense", "..."]
  }
}
```

Snapshot fields for mythicals: `name`, `baseItem`, `category`, `reqLevel`, `properties` (matching the unique snapshot structure for consistent display), plus `specialProperties` (the orange special-effect lines, shown before `properties`). `specialProperties` is optional: snapshots saved before it existed lack it, and the diff logic treats those legacy snapshots as unchanged when their text still matches.

**Runeword** — references a runeword by its compound key (`name` + `variant`), includes a full snapshot:

```json
{
  "type": "runeword",
  "name": "Enigma",
  "variant": 1,
  "snapshot": {
    "sockets": 3,
    "runes": ["Jah", "Ith", "Ber"],
    "gems": [],
    "allowedItems": ["Body Armor"],
    "columnAffixes": {
      "weaponsGloves": ["+2 to All Skills", "+45% Faster Run/Walk", "..."],
      "helmsBoots": ["+2 to All Skills", "+45% Faster Run/Walk", "..."],
      "armorShieldsBelts": ["+2 to All Skills", "+45% Faster Run/Walk", "+1 to Teleport", "..."]
    },
    "reqLevel": 65
  }
}
```

Snapshot stores all three bonus columns from `columnAffixes`. Each column's affixes are stored as `rawText` strings extracted from the `Affix` objects. The display logic picks the correct column based on which equipment slot the runeword occupies (e.g., armor slot → `armorShieldsBelts`). Storing all three columns ensures snapshots survive slot changes during edits.

**Gemword** — references a gemword by its compound key (`name` + `variant`), includes a full snapshot. Gemwords were added to the app (post-initial-design) and behave like runewords but use gems instead of runes:

```json
{
  "type": "gemword",
  "name": "Glow",
  "variant": 1,
  "snapshot": {
    "sockets": 2,
    "gems": ["Perfect Ruby", "Perfect Ruby"],
    "allowedItems": ["Helm"],
    "columnAffixes": {
      "weaponsGloves": ["..."],
      "helmsBoots": ["..."],
      "armorShieldsBelts": ["..."]
    },
    "reqLevel": 20
  }
}
```

Gemword snapshots store all three bonus columns (same as runewords) as `rawText` strings; the display picks the column for the equipment slot. Gemwords have no `runes` field — the recipe is in `gems`.

**Set item** — references a set item from the static game-data bundle `public/game-data/sets.json` (generated from ESR's `sets.txt` / `setitems.txt`, not the parsed HTML in IndexedDB). Set item names are unique across the bundle, so the `name` is the key; `setId` (the `sets.txt` index) groups equipped pieces for the set bonuses, since the hireling sets share their display name across difficulties:

```json
{
  "type": "set",
  "name": "Tara's Vision",
  "snapshot": {
    "name": "Tara's Vision",
    "setName": "Tara's Calling",
    "setId": "Tara's Calling",
    "baseItem": "Circlet",
    "category": "Circlet",
    "reqLevel": 16,
    "properties": ["+10% Faster Cast Rate", "+(2 to 4) to Fire Ball (Sorceress Only)", "..."],
    "partial": [
      { "pieces": 2, "lines": ["10% Chance to Cast Level 4 Elemental Nova when Struck", "Replenish Life +17"] },
      { "pieces": 3, "lines": ["..."] }
    ]
  }
}
```

Snapshot fields for set items: `name`, `setName`, `setId`, `baseItem` (the base's name), `category` (the base's item type name from `types.json`), `reqLevel`, `properties` (the item's own lines) and `partial` (the item's own partial bonuses: group `pieces` is active while that many items of the set are worn). The set-wide partial and full-set bonuses are not snapshotted; the detail page reads them from the bundle. `properties` and each group's `lines` compare as whole text for the version diff, like unique properties. The bundle is fetched over the network, so a failed load never marks a set item as missing: the diff keeps the stored ref (shown as unchanged) and an edit keeps the saved snapshot.

**Freetext** — user-typed name for items not in the database (rares, crafted, magic items). No snapshot:

```json
{
  "type": "freetext",
  "name": "GG rare crafted gloves"
}
```

**Planned item** — a magic or rare item planned in the Item Planner (`/item-planner`, docs/features/ITEM-PLANNER.md), stored whole (owner decision: every viewer sees it without local data). `item` is a `PlannedItem` (`asPlannedItem`); `name` is its display name when it was placed or last refreshed (magic: prefix + base + suffix; rare: its own name, else the base name), so lists, tile labels, alt texts and exports have a name without loading the planner bundles:

```json
{
  "type": "planned",
  "name": "Rune Loop",
  "item": {
    "v": 1,
    "base": "rin",
    "q": "rare",
    "ilvl": 85,
    "affixes": [
      { "k": "p", "id": 247, "name": "Garnet", "sig": "35:res-fire|amul,circ,ring,armo|g118|r", "rolls": [40] },
      { "k": "s", "id": 508, "name": "of the Fox", "sig": "7:hp|amul,ring,armo,staf,wand|g27|r", "rolls": [10] }
    ],
    "name": "Rune Loop"
  }
}
```

- The planned item's own socket fillers stay inside `item` (`item.socketed`: filler codes, and planned jewels as nested planned items on a jewel base, one level deep, each with its own `crafts` kept: they belong to the jewel, not the slot; a jewel never has `rolledAs` or `mapled`); the ref has no build-level `socketed` (`supportsSocketed` is false for it). A planned item is never a jewel itself in a gear slot (`plannedFitsSlot`); one that hand-edited JSON puts there still loads (the validator does not drop it, its enhancements go by the slot), the build page and the editor show "A jewel cannot be worn in this slot." under it (`slotItemProblem`, with the transform problem below) and `esr:user-data` reports it (`planned slot`). The planned item's own `crafts` are **not** used in a build: the slot's crafts map is the one place for enhancements, so the validator strips `item.crafts` (`plannedItemForBuild`); the slot picker moves them into the slot's crafts when it places an item ("Planned items in the picker" under Item Selection). The same for `item.mapled` (Maple Leaves): stripped, the slot's flag holds it ("Slot flags"). The nested jewels are kept as they are.
- Built with `plannedRef(item, name)` (`utils/buildSnapshot.ts`; `name` from `plannedItemName(item, data)` / `renderPlannedItem(item, data).name`). `itemRefName` returns the stored `name`.
- The save import ("Start from a save file") places them too: equipped magic and rare items become `planned` refs and a magic runeword gets a `magicBase` (`src/features/character/engine/plannedFromSave.ts`, docs/features/CHARACTER-SAVE.md "Start a build from a save").
- Snapshot refresh: a planned ref resolves to itself with its `name` re-rendered from the planner bundles (`refreshPlannedRef`, `utils/plannedItems.ts`), loaded only when a ref needs them; the name is kept as stored when the bundles fail to load or when its base or an affix no longer resolves (the re-rendered name would be wrong then).
- Version diff (`diffPlannedRef`): `missing` when its base code is no longer in bases.json, `changed` when an affix no longer resolves (`resolvePlannedAffix`: same kind and id with the same name and signature, else the only row with them) or the item's own runeword (`item.rw`) no longer resolves or no longer fits it (`plannedRunewordIssue`: the planner's `runewordState` is not `ok`), else `unchanged` (also when the bundles fail to load). A planned item has no saved snapshot to compare with, so its slot shows a static "Outdated" badge (title: "An affix or the runeword of this item no longer matches the current game data") instead of the "Stats updated" toggle; the card itself lists the outdated affixes and says when its runeword's stats are left out. A unique, mythical, set or runeword ref whose snapshot is unchanged becomes `changed` the same way when a planned jewel among its socket fillers has an affix or a base the current data no longer has (`withJewelFillerIssues` with `plannedFillerIssues`, the planner bundles loaded only for such a ref; `ItemDiff.outdatedJewels`): its slot shows the "Outdated" badge (title: "A planned jewel in its sockets no longer matches the current game data"), not "Stats updated" (the saved snapshot is the same), and the jewel's row lists its outdated affixes.
- **Old clients** (before this kind) do not know `planned`: `isItemRef` rejects it, so they do not show it and **drop it when they save** the build (accepted).

**Author choices: `base` and `socketed` (optional).** Two optional fields record what the author chose for an item. They are _author choices, not snapshots_:

- `base` (runeword refs only): `{ "code": "kit", "name": "Kite Shield" }`, the runeword's base item; `code` is the `public/game-data/bases.json` code, `name` its display name at save time (shown as is when the code no longer resolves).
- `socketed` (unique, mythical, runeword and set refs): the socket fillers in socket order (`SocketFiller[]`), each a **name** or a **planned jewel**: `["Ko Rune", "Perfect Ruby", "Rainbow Facet"]`. A name is a rune / gem / crystal / unique jewel name from the local data, or any free text. A planned jewel is a magic or rare jewel planned in the Item Planner (owner decision: jewels everywhere), stored whole like a planned item so every viewer sees it without local data: a `PlannedJewel` (`asPlannedJewel`: a planned item on a jewel base, `jew` or `mjw`, without Ethereal, base defence, the extra-affix perk, sockets, socket fillers or a runeword; its own `crafts` are kept: they belong to the jewel, a sanctification only, see "Sanctification"). Unique jewels stay names. On a runeword the list holds its free (jewel) sockets only; a planned jewel there should be on the base the recipe row names for that jewel socket ("any matching jewel": Jewel for a `jew` row, Mythical Jewel for an `mjw` row; see "Socket fillers" under Item Selection). Gemwords (their sockets are the recipe) and freetext items (nothing to attach to) never carry it.
- Limits: names trimmed, non-empty, at most 100 characters; a planned jewel rebuilt by `asPlannedJewel` with its keys in a fixed order; at most 6 fillers. `asBuildData` drops a malformed `base` or `socketed`, and within `socketed` a blank or over-long name, a malformed jewel, a planned item that is no jewel and anything else (the later fillers move up), but always keeps the item itself. A runeword ref's fillers are its jewel sockets, whose place says which jewel kind the recipe takes there, so in a runeword ref a malformed planned jewel (an object entry) is not dropped but becomes the name of its jewel kind ("Jewel", "Mythical Jewel" for an `mjw` base; `asSocketed(value, keepPlaces)`): the later jewels keep their jewel sockets, and the name, which fits any jewel socket, shows the author what to pick again; unknown keys stay ignored. A list of names only is stored and read back byte for byte as before. **Old clients** (before planned jewels) keep only the string entries (their `asSocketed`), so they show the item without its planned jewels and **their save drops them** (accepted, as for planned refs). The save import puts saved magic and rare jewels here (docs/features/CHARACTER-SAVE.md "Start a build from a save"); `npm run esr:user-data` checks each planned jewel like a planned item (base, affixes, rolls; `scripts/lib/userData/resolve.ts`, the socket named: `items.ring1 socket 2 jewel`) and a runeword ref's planned jewels against its rows socket by socket (`runeword jewels`, `jewelsFitRow`; the rows the app uses: the ref's own variant, `matchRunewords` and `rowsForSockets`, narrowed to the chosen base's item types and socket limit like `rowsForBase`).
- They never make an item "changed" in the version diff (a planned jewel included: its outdated affixes show on the jewel, see "Socket fillers" display), and a snapshot refresh (`resolveCurrentRef`, `refreshBuildData` on save) carries both over from the stored ref onto the rebuilt one, so an edit never drops the base or the jewels. A planned jewel's affix ids are not refreshed (as a planned ref's are not: only its name is). A `planned` ref's own diff (`diffPlannedRef`) counts the planned jewels in its item's sockets: an outdated jewel affix, or a jewel base no longer in `bases.json`, makes it `changed`.
- **Size**: the largest real magic / rare jewel of the fixture saves stores 452 bytes (median 345, 116 jewels); the largest jewel the validator accepts (8 affixes with 100-character names, 200-character signatures and 8 rolls each) about 3.4 KB. One variant with every socket of every main slot and alternative filled (74 sockets per gear set × 11 sets) holds 814 jewels, about 370 KB at 452 bytes; ten such variants would pass the 1 MiB save cap (`BUILD_DATA_MAX_BYTES`), which then refuses the save with its "too large" message (the same holds already for planned items with jewels). The cap is unchanged.
- Builds saved before these fields existed simply lack them and read and render exactly as before; `build_data` is JSONB, so **no migration** is needed.
- `magicBase` (runeword refs only, the last key): the runeword is made in this planned **magic** item (the Archaeologist perk Power Overwhelming, `archaeology_13`: "You can create runewords in magic items"); the item keeps its magic stats and gains the runeword's. A `PlannedItem` validated by `asPlannedItem` with `q: "magic"`, its `crafts`, `rw` and `socketed` stripped (`magicBaseForBuild`: the runes belong to the runeword, the ref's `socketed` holds the jewel fillers; its `sockets` count stays), kept only when `base` is present and `base.code === magicBase.base`; otherwise just `magicBase` is dropped. The ref stays a runeword, so every runeword path works unchanged; the refresh carries it over like `base` (`withAuthorChoices`) and the version diff ignores it. Old clients: their reader keeps unknown keys on a runeword ref (`sanitizeItemRef` spreads the rest), so they show the runeword without it, but **their save drops it**: the snapshot refresh on save rebuilds the runeword and copies over only `base` and `socketed` (their `withAuthorChoices`). A runeword missing from their local data keeps its stored ref, `magicBase` included.
- **Two representations of a magic runeword.** Both are valid in a build and stay as they are (nothing converts one into the other): a runeword ref with a `magicBase` (the runeword picked from the slot's list, then "Make it in a magic item…" in the editor, see "Magic base" under Item Selection; also what the save import makes of a magic runeword), and a `planned` ref whose `item` carries its own runeword (`item.rw`, planned in the Item Planner's Runeword section and placed through "Craft an item…", "My items" or a pasted code). The first keeps the runeword card, the base line and the jewel fillers of a runeword slot with the magic item's modifiers under them; the second is drawn as one planned item (the planner's tooltip with its runeword block, the builds' planner data loads `runewords.json` for it). A `magicBase` never has an `rw` or socket fillers of its own (`magicBaseForBuild` strips them; the save import stores none either), so both ways in store the same shape.

```json
{
  "type": "runeword",
  "name": "Spirit",
  "variant": 1,
  "snapshot": { "...": "..." },
  "base": { "code": "crs", "name": "Crystal Sword" },
  "magicBase": {
    "v": 1,
    "base": "crs",
    "q": "magic",
    "ilvl": 85,
    "affixes": [
      { "k": "p", "id": 60, "name": "Cruel", "sig": "51:dmg%|weap|g105|r", "rolls": [300] },
      { "k": "s", "id": 69, "name": "of Alacrity", "sig": "25:swing2|weap,glov|g7|r", "rolls": [20] }
    ]
  }
}
```

```json
{
  "type": "runeword",
  "name": "Spirit",
  "variant": 1,
  "snapshot": { "...": "..." },
  "base": { "code": "kit", "name": "Kite Shield" },
  "socketed": ["Rainbow Facet"]
}
```

A unique with a rune and a planned rare jewel:

```json
{
  "type": "unique",
  "id": 120,
  "snapshot": { "...": "..." },
  "socketed": [
    "Ko Rune",
    {
      "v": 1,
      "base": "jew",
      "q": "rare",
      "ilvl": 90,
      "affixes": [
        { "k": "p", "id": 846, "name": "Ruby", "sig": "…", "rolls": [80] },
        { "k": "s", "id": 73, "name": "of Fervor", "sig": "…", "rolls": [30] }
      ],
      "name": "Gloom Eye"
    }
  ]
}
```

**Crafting annotations: `itemCrafts`, `weaponSwapCrafts`, `mercenaryCrafts` (optional).** Three per-slot maps, keyed by slot exactly like `itemNotes` / `weaponSwapNotes` / `mercenaryNotes`, hold structured crafting annotations (`CraftAnnotation` in `buildData.ts`):

```ts
type CraftAnnotation =
  | { kind: 'corruption'; slot: string; roll: number; rolls?: number[] } // enhance.json corruptionOutcomes (slot id + 1-based roll)
  | { kind: 'anointment'; itemType: string; roll: number; rolls?: number[] } // enhance.json anointmentOutcomes (ESR 3.3 item type pool + roll value)
  | { kind: 'anointment'; pool: string; roll: number } // ESR 3.2 per-slot pool: kept when loaded, shown as outdated
  | { kind: 'forge'; forge: 'skill' | 'all' | 'stat' | 'rune' | 'aura'; key: string; as?: 'gloves' | 'belt' | 'boots' } // crafting.json forgings
  | { kind: 'dstone'; material: string; switchItem?: string; uses: number } // crafting.json stacking (D-stoning)
  | { kind: 'meld'; material: string; uses: number; as?: 'gloves' | 'belt' | 'boots' } // crafting.json stacking (gem melding)
  | { kind: 'sanctification'; roll: number; rolls?: number[] }; // enhance.json sanctificationOutcomes (roll value 1..217)
```

- **Sanctification** (Lucion's Relic of Sanctification, `u18`). The jewel's own enhancement: a planned jewel carries it
  in its own `crafts` (the only kind `asPlannedItem` accepts on a jewel), in a planned item's `socketed` and in the
  `socketed` of a unique, mythical, set or runeword ref alike (`plannedItemForBuild` strips the host's crafts only); its
  `rolls` follow the corruption rule ("Rolls"). Rings and amulets take the same 217 outcomes with the Jeweler perk
  Hallowed Accessories (cubemain "Trap Amulet / Ring Sanctification - Requires Jewelcrafting 11": `void` while perk stat
  `jeweler_11` is 0; enhance.json `sanctification.perkItems`), so a ring or amulet slot's `CraftsEditor` offers a
  Sanctification group (`EnhancementTarget.sanctification` `perk`, from the base's types or the slot family's corruption
  slot type) and the entry carries the linked note "Sanctifying a ring or amulet needs the Jeweler perk Hallowed
  Accessories." (`RenderedCraft.sanctifyPerk`, `PerkNote`), the same note as a warning ("…Hallowed
  Accessories; this variant's specialization does not have it.", `missing`) when the variant's specialization lacks it
  and the plain note without a specialization (`hasHallowedAccessories` undefined; `hallowedAccessories.ts`, pinned by
  its test; `PlannedItemContext.hallowedAccessories`), as for Sanctimonious and Power Overwhelming. The note is in the
  picker's Sanctification group and the planner's empty block before a pick too. A planned item's card
  (`PlannedItemTooltip` `missingPerks`) shows the three perks' warnings the same way. One per item (`craftIdentity`); a second one adds nothing ("An item can be
  sanctified once, so nothing is added.", cubemain "Check if already Sanctified": the marker stat = 1 → `void`). On any
  other item it is unfit ("Only jewels, rings and amulets can be sanctified, so nothing is added."). A variant whose only
  enhancement is a jewel's sanctification loads the craft data too (`variantHasCrafts` → `refHasJewelCrafts`), and
  `PlannedJewelFiller` lists the jewel's sanctification under its stat lines (a loading state while the craft data
  loads, the jewel's notes when it is not there). After an ESR update, an outcome the data no longer has, a `rolls`
  list of another length and a roll out of range are the planner's problems (`outcomeDataProblems`, every corruption,
  anointment and sanctification), and a planned jewel's stale sanctification makes its ref's version diff `changed`
  (`plannedItemIssues`, with the enhancement bundles `loadPlannerTextData` loads).

- **`as` (forge and meld, optional, the last key).** The crafting family a transformed glove, belt or boot was when the
  forging or meld was made (the Ancient Scrolls 31–36 turn them into each other keeping their modifiers, so one item can
  carry a gloves corruption, a belt forging and boots melds); absent = the item's own family. Corruption and anointment
  need none (their `slot` / `itemType` name the type), D-stoning none (cubemain has the same rows for the three:
  `crafts.test.ts`). `asCraftAnnotation` keeps it and rejects any other value. It counts only on a transformed target
  (below); elsewhere the entry adds nothing and says "Made as Gloves, and this item is not transformed, so nothing is
  added." Melds made as different types are different entries (`craftIdentity`), on the one meld counter; still one
  forging per slot whatever its type. Example: `{ "kind": "meld", "material": "grb", "uses": 2, "as": "boots" }`.
- **Transformed target** (`EnhancementTarget.transformed`, `corruptionSlots`). `enhancementTarget`,
  `slotEnhancementTarget`, `itemEnhancementTarget` and `baseEnhancementTarget` take a last options object
  (`EnhancementTargetOptions`: `{ transformed?: boolean; runeword?: 'normal' | 'magic'; mapled?: boolean }`;
  `itemEnhancementTarget` takes `transformed` and `mapled` and sets `runeword` from the ref). With `transformed`, a glove, belt or boot base (or an
  unknown base in those slots) gets the three types: `families` own first then the others in gloves, belt, boots order,
  `corruptionSlots` the three tables, `anointmentPools` the item's pool and the first pool of each other group; the flag
  does nothing for other items, and a runeword target ignores it (the transform rows take rare, set, crafted and unique
  items only). The "no row for the item's family" check uses the family a forging or meld was made as (`as`): a meld
  made as Belt on transformed gloves is judged by its belt row ("Cannot be applied to a belt." when there is none). The
  picker's search text holds each option's kind and, on a transformed item, its type ("as belt" finds the belt groups). The picker then offers each kind
  once per type ("Corruption: as Gloves", "Anointment: as Belt", "Rune Forging: as Boots", "Gem melding: as Belt",
  D-stoning once); an option of another type than the item's own writes its `as` (forge, meld) or its slot / pool;
  titles of another type end in " · as Belt". A planned item is transformed when it has a valid `rolledAs`
  (ITEM-PLANNER.md, `isTransformedItem`: an invalid one leaves the target the item's own type);
  the build card follows it on its own (`renderPlannedItem`). A unique or set glove, belt or boot worn as another kind
  (a belt in the boots slot) is transformed by `itemEnhancementTarget` itself, on the counterpart of its base of the
  slot's kind (`transformedBase`; the slot family for a base bases.json does not have); one in its own slot with the
  slot's `transformed` flag ("Slot flags").
- **Maple Leaves** (`EnhancementTargetOptions.mapled` → `EnhancementTarget.mapled`). D-stoning and gem melds add
  `item_levelreq`; cubemain `[SECRET50]` takes it off again (a Perfect Gem + a Maple Leaf + Ancient Scroll 50, which
  comes back: "Lvl Req -1" on a weapon, `item_levelreq` ≥ 1; "Lvl Req -1" when it is 1 and "Lvl Req -2" otherwise on
  armour, rings and amulets; no row takes a quiver). With `mapled` the stacking lines (`renderCrafts`) read "+12 Level
  Required: removed with Maple Leaves" and the Item Planner's sums leave it out. `mapleLeafStep(target)` (1, 2 or
  undefined) and `mapleLeafCount(levelReq, target)` are the rows' arithmetic. A planned item carries it as `mapled`
  (ITEM-PLANNER.md); a build slot carries it as its `mapled` flag ("Slot flags"), which `slotItemTarget` passes to
  `itemEnhancementTarget` and `plannedCardView` to a planned item's card.
- **Second anointment** (the Blacksmith perk Sanctimonious: "You can anoint your weapon and armor an additional
  time."). cubemain (ESR 3.4 lines) 1902 "Check if Already Anointed - Sanctimonious" (`item_anointed` ≥ 2 → void), 1904–1993 "Add
  Anointment Dummy Stat - <type> [Socketed] - Sanctimonious" (condition: perk stat `blacksmithing_15` ≥ 1; inputs
  `"<type>,nru[,sock]"`, the same dummy ranges as the plain rows), then 1994 "Check if Already Anointed"
  (`item_anointed` = 1 → void) for everyone else. So a second anointment rolls the same pool and range as the first,
  on every weapon and armour pool (enhance.json `secondPerk`; rings and amulets have none), socketed or not; the same
  outcome may come twice; a socketed item rolls one less, so it never gets the Socketed outcome (both anointments
  Socketed is impossible). In the list it is simply the second `anointment` entry (no new field). `craftPickerGroups`
  adds "Second anointment · Sword" (`secondAnointmentGroups`: the first one's pool; on a transformed item every type's
  pool, "Second anointment: as Belt", not verified) once one anointment fits; its options have `second: true`, which the
  editor passes on: `addCraft(list, craft, { second: true, target })` appends it (or replaces the second); a plain
  anointment pick replaces the first; `replaceCraft(list, index, craft)`. Only anointments that fit the target
  (`isFittingAnointment`: its pool, not a runeword) count as the first and second, in the titles, the picker groups and
  `addCraft`: one left from another pool (an item no longer transformed) stays listed as unfit and is never replaced
  by a pick. `renderCrafts` titles it "Second anointment · of Fury"
  with `perk` and the note "A second anointment needs the Blacksmith perk Sanctimonious."; the chip and the slot box show
  the linked note, or the warning "A second anointment needs the Blacksmith perk Sanctimonious; this variant's
  specialization does not have it." (perk linked) when the variant's specialization lacks it; a variant without a
  specialization shows the note (`hasSanctimonious` is undefined then; `sanctimonious.ts`, pinned by
  `sanctimonious.test.ts`; `PlannedItemContext.sanctimonious`).
  `anointmentOrderReason` / `craftUnfitReasonAt` make a third one, a second one on a ring or amulet and a second
  Socketed outcome unfit ("An item can be anointed twice at most, so nothing is added.").

- **Ids, never text.** Every field is an id into a game-data bundle (`crafting.json`, `enhance.json`); the detail page renders the title and bonus lines from the viewer's current bundles (`utils/crafts.ts`, `renderCraft`), so a rebalanced forging shows its current values and no stored text can be spoofed or go out of date. The free-text notes stay as they are, for explanations ("D-Stone until very fast attack speed"); both are shown.
- **Slot ids.** Corruption stores the enhance.json slot id of the item's enhancement target (below): the item's base decides when it is known, else the builds slot family: weapon → `weapon`, shield → `shield`, armor → `body`, helmet → `helm`, gloves / boots / belt / amulet / ring → the same id (ring 1/2 and the weapon swap share their family), and `quiver` for Arrows and Bolts. So a one-handed weapon in the off-hand slot stores and takes `weapon`; an older `shield` corruption saved there reads "Made for another kind of item, so nothing is added." `crafts.test.ts` checks every family against the committed `enhance.json`.
- **Enhancement target** (`utils/crafts.ts` `EnhancementTarget`). What a slot's item takes is decided by its base when it is known (`itemEnhancementTarget(slot, item, lookups)`: `itemBase`, then `enhancementTarget`), else by the slot family. A unique, mythical or set item on a unique-only base that bases.json leaves out (80 base names of 87 unique items in the committed data, all weapons.txt / armor.txt `spawnable` 0: Phase Blade, Shako, Hydra Bow …; no set item; the Bases page lists only spawnable bases) is decided by that base's item types instead (`CraftLookups.typesByBaseName`, from stashnames.json `bases` and types.json, loaded with the craft data; `EnhancementTargetOptions.types`): Azurewrath gets the Sword anointment pool instead of "pick the item type"; the target's `base` stays unknown, so the rest (sockets, transforms, Maple Leaves step) still goes by the slot. The known-base rules: the corruption slot whose item type is the base's most specific type (enhance.json `corruptionSlots`, the Unique Charm table left out: `quiver` for Arrows and Bolts, type `misl`), the crafting families whose forging, D-stoning and meld rows apply (the corruption slot's family; none for a quiver: no anointment, forging, D-stoning or meld recipe takes one, forging is blocked by "Trap Quiver" rows), and the anointment pools (below). So a quiver in the off-hand slot is offered only the 30 quiver corruptions, and a one-handed weapon there the weapon's lists (before, the slot's shield lists). The target's `base` also picks a forging's bonus (`forgingBonus`): a wand, staff or orb (a runeword's chosen base, a unique's or planned item's base) gets its own rune forging bonus from crafting.json `subtypes`, an unknown base the weapon bonus with the note "Wands, staves and orbs get another bonus (the Mythical Arcane Staff does not)." where they do; the stored `forge` annotation is unchanged (the rune identifies it, the bonus is looked up for the item). The picker (`craftPickerGroups`), the slot box and chips (`renderCraft` / `renderCrafts`, `CraftsDisplay` / `CraftsEditor`) and the Item Planner use the same target. A stored annotation that does not fit it (`craftUnfitReason`: a corruption for another kind of item, e.g. a shield corruption saved on a quiver; a kind the item cannot take) keeps loading (no migration), stays listed and removable, has no bonus lines and says why: "Made for another kind of item, so nothing is added." / "Cannot be applied to a quiver." With the lookups it also rejects a known forging, D-stoning or meld option that has no row for the item's family (Holy Symbol + Stamina Potion or an amulet-only aura forging on a weapon): "Cannot be applied to a weapon." (`itemProblems` lists it too). A runeword in the slot (`EnhancementTarget.runeword`: `normal`, also for a gemword: gemwords are runes.txt runewords, completed rows whose recipe is gems, and a completed runes.txt recipe is what makes an item a runeword item; or `magic` for one with a `magicBase` or a planned item with `rw`) takes nothing cubemain marks `nru` ("not a runeword"): **no corruption, no anointment and no forging**, magic ones included (every gear row that starts or rolls one has `nru`, ESR 3.4 lines: "Add Corruption Dummy Stat" 875–879 for weapons, armour, rings, amulets and quivers, the corruption outcome rows 880–1155, "Add Anointment Dummy Stat" 1904–1993 (Sanctimonious) and 1995–2084, every anointment outcome row; only the checks, traps and the charm / Vessel rows have none; every forging row a runeword item can match: Rune, Skill, All Skills and Stat Forging for weapons and armour of normal, superior, low and magic quality, with their remove and Crucible rows. The magic All Skills and Stat Forging rows, "All Skill Forging Magic" and "Mag Stat Forging …", gained `nru` in ESR 3.4, 59 rows; patch note: "You can no longer forge or unforge runewords, regardless if they're magic or not". Before 3.4 those two were offered on a magic runeword as not verified. The forging rows without `nru` take rare, crafted, set and unique items, rings, amulets and unique charms, which no runeword is). D-stoning and gem melds have no `nru` row (`dstoning` and `gem-meld` rows qualify only by tier), so a runeword takes them. What it cannot take is not offered (the Corruption, Anointment and forging groups are left out) and a stored one says "Cannot be applied to a runeword." and adds nothing (the planner's `itemProblems` lists it; the user-data scan's `craft runeword`); it stays listed and removable, and nothing is rewritten (a build saved before ESR 3.4 with All Skills or Stat Forging on a magic runeword now shows it that way).
- **Anointment pools (ESR 3.3).** enhance.json has one anointment pool per item type (63, keyed by type code, class types first). The picker takes the pool from the item's base (`itemBase`: a runeword's chosen base, a unique / mythical / set item's `snapshot.baseItem` by name in bases.json; `useCraftData` loads bases.json too): the first pool its type or type2 is or descends from, headed "Anointment · <type>". A known base no pool matches (a quiver) gets none (the Anointment group is left out). Without a known base (freetext, gemword, a runeword without a base) the picker offers every pool of the slot's equipment group (`EnhancementTarget.anointmentPools`: 33 weapon types, 4 helmet and 4 shield types, 9 ring and 9 amulet types, one each for body armor, gloves, boots and belts): "Anointment: pick the item type" lists them, picking one shows that pool's outcomes (a group with a single pool shows its outcomes directly), so there is always something to pick. New picks store `itemType`. An anointment the slot's item cannot roll (`anointmentFits`: a saved ESR 3.2 one with `pool` = a slot id, or a 3.3 one whose `itemType` is not among the item's pools because the slot's item changed, e.g. an axe anointment left on a Short Sword) renders "Anointment outdated, pick again" (owner decision for 3.2, no migration: the 3.3 `helm` and `ring` pools share the old ids but not the old rolls), does not hide the Anointment group, and a new pick replaces it. Changing the item keeps the crafts, like corruption. The user-data scan (`scripts/lib/userData/resolve.ts`) reports such crafts as outdated.
- **Rolls (optional, Item Planner).** A corruption or ESR 3.3 anointment can carry `rolls`, the last key: what the
  outcome's random parts rolled, one entry per mod of the outcome (enhance.json `mods`; a corruption's `variants` entry
  for the item's quality when it has one), so the planner can add the outcome into the item's numbers. A ranged mod
  ("+(150 to 200)% Enhanced Damage") takes its entry, clamped to its range like an affix roll; a mod with a `chance`
  ("+(2 to 3) to All Skills (25% chance)") counts only when its entry is not 0, at that value when it has a range; any
  other entry is ignored. Absent, or shorter than the mods: a ranged mod at the data's max (its best roll), a chance mod
  not rolled. Example, corruption roll 1 of a weapon rolled 175 and a helm corruption whose 25% All Skills bonus rolled
  3: `{ "kind": "corruption", "slot": "weapon", "roll": 1, "rolls": [175] }`, `{ "kind": "corruption", "slot": "helm",
"roll": 19, "rolls": [3] }` (`[0]` or no `rolls`: it did not roll). `asCraftAnnotation` accepts 1 to 8 whole numbers
  of at most 1 000 000 in magnitude (charges values reach 65 535) and rejects the annotation otherwise; an ESR 3.2
  anointment (`pool`) drops it. Only the planner's enhancements editor writes it; the build editor's `CraftsEditor`
  ignores it and keeps it (its edits spread the annotation; a new pick replaces the outcome, rolls included).
  Annotations without it round-trip byte for byte (`buildData.test.ts`).
- **Stale ids.** An id that no longer exists in the bundles renders as a muted title built from the ids, e.g. "Corruption (roll 7)", "Forging (rune r19)", with "Not in the current game data"; when the bundles fail to load the block says "game data unavailable". Nothing throws.
- **Limits** (`asBuildData`): each slot value must be an array; malformed entries are dropped (strings non-empty and at most 100 characters, `roll` / `uses` positive integers, `uses` at most 99, `forge` one of the five kinds; only the known fields are kept), at most 8 entries per slot, an empty list is dropped, and the build itself never fails. The form also keeps at most one forging, one corruption and two anointments (the second with Sanctimonious) per slot and one D-stoning / meld entry per (material, switch item), whose `uses` grows instead; the validator does not enforce those.
- **Uses.** D-stoning can be repeated until the cube's rows stop it. The detail page shows the first-step lines, the per-use steps and the cap ("per use: 5, 4, 3, 2, 1 · cap: +120% Increased Attack Speed") without summing a total, and the level requirement the uses really add: `renderCraft` applies the cube rows (crafting.json `stackingRows`, `stackingCraftStats`, the Item Planner's rule) with the item's tier and type when its base is known (else the untiered rows), so Dragon Stone ×30 on a weapon reads "+48 Level Required" with "Only 24 of the 30 uses add anything: after that no cube recipe applies to this item." (`unused`; a craft that adds nothing at all has no bonus lines). `renderCrafts` applies a slot's crafts in order, so shared caps and the one meld counter (20 melds on a weapon, 10 elsewhere) carry over; the slot box, the editor chips and the planner's Enhancements editor use it. Within the cap the lines are as before (pinned for every untiered step), except Void Shard on armour, shields and helmets, whose uses past 15 add a second bonus (+4 level each); its note says "later uses add other bonuses too". Without the rows (old bundles): the level requirement times `uses`.
- **Corruption variants.** Some outcomes have other values on Low / Normal / Superior items (`variants`); the default lines are shown with a muted "Other values on … items" note.
- Like the notes, the lists belong to the slot: they survive the snapshot refresh (`refreshBuildData` spreads `...buildData`), stay when the item in the slot is swapped, and are cleared when the slot is emptied. `compactCrafts` drops empty lists before save. Builds without the maps read and render as before; `build_data` is JSONB, so **no migration** is needed.

**Slot flags: `itemFlags`, `weaponSwapFlags`, `mercenaryFlags` (optional), an alternative's `flags`.** What a slot's item went through besides its crafts (`SlotFlags` in `buildData.ts`, `utils/slotFlags.ts`):

```ts
interface SlotFlags {
  readonly transformed?: true; // a unique or set glove, belt or boot in its own slot, turned into another of the three and back
  readonly mapled?: true; // the level requirement its enhancements added was removed with Maple Leaves
}
```

```json
{
  "items": {
    "gloves": {
      "type": "unique",
      "id": 3,
      "snapshot": { "name": "Magefist", "baseItem": "Light Gauntlets", "category": "Gloves", "...": "..." }
    }
  },
  "itemCrafts": { "gloves": [{ "kind": "meld", "material": "grb", "uses": 4, "as": "belt" }] },
  "itemAlternatives": {
    "boots": [
      {
        "ref": { "type": "unique", "...": "..." },
        "crafts": [{ "kind": "dstone", "material": "ppp", "uses": 6 }],
        "flags": { "mapled": true }
      }
    ]
  },
  "itemFlags": { "gloves": { "transformed": true, "mapled": true } }
}
```

- **Transformed.** The Ancient Scrolls 31–36 (cubemain `[SECRET31]`–`[SECRET36]`, ITEM-PLANNER.md "Transformed gloves,
  belts and boots") turn rare, set, crafted and unique gloves, belts and boots into each other. A unique or set item of
  one of the three kinds **worn in another kind's slot** (Goldwrap in the boots slot) is transformed without a flag
  (`isTransformedPlacement`); `transformed: true` is only for one **in its own slot** that was turned back and may carry
  enhancements made as another type (`canMarkTransformed`; unticking it toasts "Not transformed: 3 enhancements made
  as another type now add nothing." when some stop counting, `craftsStoppedFitting`; its paragraph describes the
  checkbox). A planned item is transformed by its own valid `rolledAs`; a
  runeword, a magic or freetext item and a mythical never (the flag is ignored). `slotTargetOptions(slot, ref, flags)` gives
  `itemEnhancementTarget` its `{ transformed, mapled }` (`slotItemTarget` does both).
- **Maple Leaves.** `mapled: true`: the D-stonings' and melds' level requirement was removed (cubemain `[SECRET50]`); the
  slot's crafting lines say so and a planned item's card leaves it out (`plannedCardView(item, crafts, data, lookups,
mapled)`: the item with the slot's crafts and `mapled`). A planned item placed with its own enhancements brings its
  `mapled` to the slot with them (`plannedPlacement().mapled`); the ref never stores it.
- **Storage.** `asSlotFlags` keeps a flag only when it is `true` and drops an empty object; `flagsSection` drops malformed
  entries and an empty map. The three maps are the last keys of a variant (after `specialization`) and `flags` the last key
  of an alternative, so builds and alternatives without them round-trip byte for byte (`buildData.test.ts`,
  `variantDrafts.test.ts`). The drafts carry them like the crafts (`SectionDraft.flags`, `DraftAlternative.flags`,
  `setSlotFlags`, the `flags` alternative patch); promoting an alternative, clearing the main item and
  `normalizeSlotAlternatives` move them with their item; flags of an empty slot are not saved (`compactFlags`). The page
  follows a picked alternative's flags (`displayedSection`). Old clients ignore the keys and drop them when they save.
  No migration: `build_data` is JSONB and the only DB checks are a JSON object and the 2 MiB size cap (`006`).
- **When the item changes** (the picker's `onChange`: `slotFlagsAfterItemChange`): `transformed` stays only where the
  new item can carry it; `mapled` stays unless the new item is one no Maple Leaf recipe takes (`mapleLeafStep`: a quiver),
  or becomes the placed planned item's when it brings its enhancements. Emptying the slot clears them with the crafts.
- **Editor** (`SlotFlagsEditor` under the slot's crafting row, main item and alternatives, Full and Compact view): the
  plain line "Transformed item (a belt worn as boots)" for one worn as another kind; "This item was transformed" (a
  checkbox with two plain sentences) for a unique or set glove, belt or boot in its own slot; the Item Planner's
  `MapleLeavesSwitch` once the slot's crafts add level requirement (or while it is on), with the recipe count. Turning
  `transformed` off keeps the crafts made as another type: they add nothing and say "Made as Gloves, and this item is
  not transformed, so nothing is added." **Page** (`SlotFlagsDisplay`): "Transformed item (a belt worn as boots)" /
  "Transformed item (turned into gloves, a belt or boots and back)" and "Added level requirement removed with Maple
  Leaves" under the slot's crafting box (`slotFlagLines`; a planned item gets the Maple Leaves line only, its card notes
  its own transform).
- **After an ESR update** a unique or set item worn as another kind whose base (bases.json by `baseItem`) has no
  counterpart of the slot's kind for its quality any more shows a warning on the page and in the editor
  (`transformPlacementProblem`: "Sash cannot be transformed into boots in the current game data.", "… into a belt …"); a base bases.json does
  not have (the unique-only bases) is never flagged. `esr:review` (`planner.bases`) reports a base that lost a unique or
  set counterpart; `esr:user-data` reports such slots (`transform`), crafts made `as` a type on an item that is not
  transformed (`craft as`; a planned item only with a valid `rolledAs`, `isTransformedItem`; an `as` equal to the slot's
  own kind is no `as`) and crafts a runeword or gemword cannot take (`craft runeword`).

**Level and skill tree: `level`, `skillPoints` (optional).** Two optional top-level fields record the character level and a structured skill tree allocation from the `skills.json` game-data bundle:

```json
{ "level": 95, "skillPoints": { "Summon Goatman": 20, "Demonic Mastery": 1 } }
```

- `level`: the character level, an integer in 1..110 (`LEVEL_MAX` in `constants.ts`; `skills.json` also carries the cap as `maxLevel`, which the form uses, falling back to 110 when the bundle is unavailable).
- `skillPoints`: skill id → points spent. Keys are `skills.json` skill ids (the stable skills.txt `skill` column, e.g. `"Summon Goatman"`), not display names.
- **Limits** (`asBuildData`): `level` is kept only when an integer in 1..110; `skillPoints` only when an object, each entry only when the key is a non-empty string of at most 100 characters and the value a positive integer up to 99; at most 60 entries; an empty object is dropped. A malformed value drops just that value, never the build.
- **No budget or prerequisite enforcement (owner decision).** The form only counts the points (per tab and in total) and shows each skill's required level and max level as information ("lvl 6", "x/20"); it never blocks a point because of the level, the skill's max level, prerequisites or the total. A skill above its max level shows its count in a warning colour. The only hard caps are the validator's above.
- **Unknown ids.** Ids that are not in the build's class tree (another class's skills after a class change, or skills renamed in a later ESR version) are kept and counted in the total. The form shows "N points belong to another class" with a "Clear them" button (never cleared automatically); the detail page lists them under the tree as "Other skills: Name (n), …".
- The free-text `skills` field stays as it is, for explanations; both are shown.
- `refreshBuildData` spreads `...buildData`, so the snapshot refresh on save leaves both fields untouched; the JSON export includes them as stored. The form omits `level` when blank and `skillPoints` when empty. Builds without them read and render as before; `build_data` is JSONB, so **no migration** is needed.

**Character stats: `stats` (optional, per variant).** The headline numbers of the character screen, computed by the app from a save file (then editable) or typed by the author (owner decision 2026-11-11). Model and validator: `src/features/builds/buildStats.ts`; labels, short forms, groups, units and formatting: `utils/statLabels.ts`, the one label table, shared by the form, the detail page and the My Character Overview and Copy as text (it imports only the builds model).

```json
{
  "stats": {
    "source": "save",
    "edited": true,
    "difficulty": 2,
    "character": "SpinToWin",
    "savedAt": 1794355200,
    "esrVersion": "3.3.03",
    "arSkill": "Frenzy",
    "values": {
      "str": 986,
      "dex": 746,
      "vit": 493,
      "ene": 118,
      "life": 6080,
      "mana": 791,
      "fr": 79,
      "mr": 38,
      "frm": 79,
      "def": 73276,
      "ias": 205,
      "ar": 61474,
      "mf": 420,
      "sk": 10
    }
  }
}
```

- **Provenance.** `source`: `save` (computed from a save) or `manual` (typed); `difficulty`: 0 Normal / 1 Nightmare / 2 Hell, the difficulty the resistances are for; `buffed: true` when the numbers include buffs (the app's own computation never does; the author can tick it). Save-derived only: `edited: true` once the author changed a number, the difficulty or the buffs flag (sticky: changing a number back keeps it), the character's name (the author can leave it out with "Show the character's name" without clearing the block), the save's last-saved day (Unix seconds at 00:00 UTC since 2026-11-11: the public block says no more than the date the page shows; exact older values still read), the ESR version of its `.d2rl` (known only through the My Character hand-off; a file picked on `/builds/new` has none) and `arSkill`, the skill whose attack rating `ar` is.
- **Values** (`values`, every key optional, absent = not stated): `str dex vit ene` attributes; `life mana`; resistances `fr cr lr pr mr phr` and the max-resist caps `frm crm lrm prm mrm` (the shown cap, 75 + bonus; an import stores one only above 75); `def dr mdr blk dod avo eva` defense and mitigation; speeds `ias frw fhr fbr fcr`; offence `ar` (the attack rating the character screen shows: the left mouse button skill's main hand, else the right's, else the base value without a skill; until 2026-11-11 the base value: SpinToWin 26,565 against the screen's Frenzy 61,474), `arp ds cb ll ml`; find `mf gf`; `sk` (+all skills). The keys follow the computed sheet's `CharacterStatsSnapshot` minus `lvl` (the variant's `level` holds it). An import leaves bonuses at 0 out (`OMIT_WHEN_ZERO`: no "Deadly strike 0%" line) and keeps attributes, life, mana, resistances, defense and attack rating at 0.
- **Limits** (`asBuildStats`, called by `asVariantData`): rebuilt from known keys in a fixed order, so unknown keys never survive and the block stays under 1 KB (about 450 bytes for a full save-derived one). Each value must be an integer within its range (attributes 0..100,000, life / mana / defense 0..10,000,000, resistances −1,000..100, caps and dodge / avoid / evade / block 0..100, speeds −1,000..10,000, …: generous, only to keep nonsense out); a bad value drops just that value. A bad optional field (`character` must look like a D2 name, `savedAt` an integer between 2020 and 2100, `esrVersion` like `3.3.03`, at most 20 characters, `arSkill` letters, spaces, `'`, `:` and `-`, at most 40 characters) drops just that field; `edited`, `character`, `savedAt`, `esrVersion` and `arSkill` are dropped on manual stats. A `source` or `difficulty` that is not one of the known values, or no valid value left, drops the whole block; it never throws.
- **Key order.** `stats` is a variant's last key (`asVariantData`, `fromVariantDraft`), so builds saved without it keep their stored order and round-trip byte for byte (tested).
- **Form**: the "Character stats" card (see Form Layout); text inputs with a numeric keyboard that read a pasted "73,276" or "1 234" (`parseNumberText`: spaces, `,` `'` `_` and thin / no-break spaces dropped, a typographic minus accepted, anything else the invalid hint); empty inputs are not stored, an empty block is not stored, and an out-of-range number blocks Save ("Invalid stats in <variant>") like an invalid level. **From a save**: a build started from a save gets the block computed for the save's own difficulty, unbuffed (see `docs/features/CHARACTER-SAVE.md`, "Start a build from a save").
- **Detail page**: a **Stats** column in the Player tab (beside the gear and charms on wide screens, under them on narrow ones), for the shown variant (`?variant=N`). The groups flow into as many columns as the block's own width holds (CSS multi-column, at least 15rem each, a group never split; one column at 24rem). Only stated values, grouped, resistances under "Resistances (Hell)" with a stated max folded into the row ("79% · max 79"), zero bonuses hidden even when typed (a stated 0 for a resist, an attribute or life stays), the attack rating with "with Frenzy, main hand" under its label when `arSkill` is known, the provenance line ("From SpinToWin's save of 11 Nov 2026, ESR 3.3.03, unbuffed, edited by the author" / "Entered by hand") and a note that the numbers are the author's (`statsNote`, following the flags: "computed by this app from their save file without buffs", or with "The author says they include buffs." on a buffed block). Nothing when the variant has none. No stats on list cards or filters.
- Builds are public, so the block is shown in the form before saving and can be cleared there; the save file itself is never uploaded, only what the form holds is stored. `refreshBuildData` spreads the variant, so the snapshot refresh keeps the block; the JSON export includes it. `build_data` is JSONB, so **no migration**.

**Specialization: `specialization` (optional).** The variant's ESR 3.3 specialization tree and perks, as ids into the `specializations.json` game-data bundle (docs/features/SPECIALIZATIONS.md):

```json
{ "specialization": { "tree": "blacksmith", "perks": ["blacksmithing_3", "blacksmithing_5", "blacksmithing_13"] } }
```

- `tree` is the tree slug, `perks` the perk stat names (itemstatcost.txt names: they stay the same when a perk is renamed), stored in tree order. A tree without perks is valid ("this build goes Blacksmith").
- The game allows one tree and one perk per row; the editor keeps to that (`utils/specialization.ts`: `pickSpecializationTree`, `toggleSpecializationPerk`). The number of perks is not limited by the level (owner decision, like the skill tree's missing point budget): `specializationLevelHint` only says when the variant's level gives fewer points than it has perks ("4 perks need level 75 …", from the bundle's `rules`).
- `asSpecialization` (buildData.ts) reads it defensively: no valid `tree` drops the block; malformed or repeated perk ids are dropped; at most 10 perks and 60 characters per id are kept. The row rule is not checked when reading.
- `resolveSpecialization` matches the stored ids against the viewer's bundle: an unknown tree slug falls back to the tree that has the first stored perk, perk ids the tree does not have are not shown (the editor says how many and drops them on the next perk change).
- It is the last key of a variant (after `stats`), absent when not set, so builds without one save exactly as before. No migration: `build_data` is jsonb. Old clients ignore the key when viewing and drop it when saving.
- `npm run esr:user-data` reports stored trees and perks the current data no longer has (`scripts/lib/userData/resolve.ts`).

#### Variants

A build can hold up to 10 variants (e.g. "Budget", "Endgame", "MF"). Everything except the build name, description and class (the `builds` columns) belongs to a variant: the three gear sections with their notes, crafts and alternatives, charms, ascendancy, specialization, skills, level, skill points and character stats. `VariantData` in `buildData.ts` is that per-variant shape; `BuildData` adds one key to it:

```ts
interface BuildData extends VariantData {
  readonly variants?: readonly VariantData[]; // the second to last variant, at most VARIANTS_MAX - 1 (9)
}
```

- **The top level is the first variant.** The existing top-level keys keep holding it, and the extra variants go in `variants[]` in the same shape. Old clients ignore unknown keys, so they render the first variant; no existing row changes and nothing is stored twice. Nesting is one level only: a `variants` key inside an entry is never read.
- **`variantName` / `variantNote` (optional)** on each variant, top level included. Named so they cannot be confused with the `builds.name` column. Without a name the label is "Default" for the first variant and "Variant N" for the others (`variantLabel`). Trimmed; blank is dropped; over-long text is sliced to 50 / 500 characters.
- **Packing** (`utils/buildVariants.ts`): the form edits a flat list; `packVariants` writes `list[0]` to the top level and the rest to `variants` (omitted when there are none), so reordering costs nothing. A single variant named "Default" loses the name, and `fromVariantDraft` keeps the key order of the earlier form, so a single-variant build without alternatives saves exactly as before variants. `unpackVariants` is the inverse; `variantAt` is a clamped lookup.
- **Limits** (`asBuildData` → `asVariantData` per variant, `asVariantList`): non-object entries of `variants` are dropped and at most 9 kept; each entry is validated like the top level.

#### Alternative items

Each slot of the player gear, the weapon swap and the mercenary gear can list up to 10 alternative items besides its main item, in three per-slot maps parallel to the item maps:

```ts
interface ItemAlternative {
  readonly ref: ItemRef; // any of the six item reference types, with its own `base` / `socketed`
  readonly note?: string;
  readonly crafts?: readonly CraftAnnotation[];
}
// itemAlternatives / mercenaryAlternatives: EquipmentSlot → ItemAlternative[]; weaponSwapAlternatives: WeaponSwapSlot → ItemAlternative[]
```

- **The main item stays where it was**, in `items` / `weaponSwap` / `mercenary` with the slot-keyed notes and crafts, so old clients keep the main item, its note and its crafts. The list order is the display order.
- **Why wrapped, not extra keys on the ref:** rebuilding a ref (`withAuthorChoices` in the snapshot refresh) would strip unknown keys, and each alternative needs its own note and crafts while the slot-keyed ones belong to the main item.
- **No alternatives without a main item.** On save (`normalizeSlotAlternatives` inside `packVariants`), a slot with alternatives but no main item promotes its first alternative, note and crafts included; empty lists and maps are dropped.
- **Limits** (`asItemAlternative`, `alternativesSection`): an entry whose `ref` is malformed is dropped, the ref is sanitised like a main item (`base` / `socketed` rules), the note is trimmed (the form caps it at 500 characters like slot notes), crafts follow the crafting limits; at most 10 entries per slot; empty slots are dropped. Slot keys are not validated (same as the item maps).
- The snapshot refresh on save (`refreshVariant`) and the version diff (`computeVariantItemDiffs`) cover every alternative of every variant; `npm run esr:user-data` scans them too.
- Builds without variants or alternatives read and render as before; `build_data` is JSONB, so **no data migration** is needed (migration 006 only adds the size cap, see the size estimate below).

#### Full `build_data` Example

```json
{
  "items": {
    "helmet": {
      "type": "unique",
      "id": 42,
      "snapshot": { "name": "Harlequin Crest", "baseItem": "Shako", "properties": ["..."] },
      "socketed": ["Ber Rune"]
    },
    "armor": {
      "type": "runeword",
      "name": "Enigma",
      "variant": 1,
      "snapshot": {
        "runes": ["Jah", "Ith", "Ber"],
        "columnAffixes": { "weaponsGloves": ["..."], "helmsBoots": ["..."], "armorShieldsBelts": ["..."] }
      }
    },
    "weapon": { "type": "unique", "id": 105, "snapshot": { "name": "Grief", "baseItem": "Phase Blade", "properties": ["..."] } },
    "shield": { "type": "unique", "id": 78, "snapshot": { "name": "Herald of Zakarum", "properties": ["..."] } },
    "gloves": { "type": "freetext", "name": "3/20 rare java gloves" },
    "boots": { "type": "unique", "id": 91, "snapshot": { "name": "War Traveler", "properties": ["..."] } },
    "belt": { "type": "unique", "id": 63, "snapshot": { "name": "Arachnid Mesh", "properties": ["..."] } },
    "amulet": { "type": "unique", "id": 200, "snapshot": { "name": "Mara's Kaleidoscope", "properties": ["..."] } },
    "ring1": { "type": "unique", "id": 210, "snapshot": { "name": "Stone of Jordan", "properties": ["..."] } },
    "ring2": { "type": "unique", "id": 215, "snapshot": { "name": "Bul-Kathos' Wedding Band", "properties": ["..."] } }
  },
  "weaponSwap": {
    "weapon2": {
      "type": "runeword",
      "name": "Call to Arms",
      "variant": 1,
      "snapshot": { "runes": ["..."], "columnAffixes": { "weaponsGloves": ["..."], "helmsBoots": ["..."], "armorShieldsBelts": ["..."] } }
    },
    "shield2": {
      "type": "runeword",
      "name": "Spirit",
      "variant": 1,
      "snapshot": { "runes": ["..."], "columnAffixes": { "weaponsGloves": ["..."], "helmsBoots": ["..."], "armorShieldsBelts": ["..."] } },
      "base": { "code": "kit", "name": "Kite Shield" }
    }
  },
  "mercenary": {
    "helmet": { "type": "unique", "id": 150, "snapshot": { "name": "Andariel's Visage", "properties": ["..."] } },
    "armor": {
      "type": "runeword",
      "name": "Fortitude",
      "variant": 1,
      "snapshot": { "runes": ["..."], "columnAffixes": { "weaponsGloves": ["..."], "helmsBoots": ["..."], "armorShieldsBelts": ["..."] } }
    },
    "weapon": {
      "type": "runeword",
      "name": "Infinity",
      "variant": 1,
      "snapshot": { "runes": ["..."], "columnAffixes": { "weaponsGloves": ["..."], "helmsBoots": ["..."], "armorShieldsBelts": ["..."] } }
    },
    "shield": null,
    "gloves": null,
    "boots": null,
    "belt": null,
    "amulet": null,
    "ring1": null,
    "ring2": null
  },
  "itemNotes": { "weapon": "Ko forge first, then D-stone to the attack speed breakpoint" },
  "itemCrafts": {
    "weapon": [
      { "kind": "forge", "forge": "rune", "key": "r19" },
      { "kind": "dstone", "material": "ppp", "uses": 3 }
    ]
  },
  "charms": ["Annihilus", "Hellfire Torch", "9x Paladin Combat GCs", "Gheed's Fortune"],
  "ascendancy": "Battlemage",
  "skills": "20 Blessed Hammer, 20 Vigor, 20 Blessed Aim, 20 Concentration, 1pt Holy Shield, rest into Holy Bolt",
  "level": 95,
  "skillPoints": { "Summon Goatman": 20, "Demonic Mastery": 1 },
  "specialization": { "tree": "jeweler", "perks": ["jeweler_2", "jeweler_14"] },
  "itemAlternatives": {
    "shield": [
      {
        "ref": {
          "type": "runeword",
          "name": "Spirit",
          "variant": 1,
          "snapshot": { "...": "..." },
          "base": { "code": "kit", "name": "Kite Shield" }
        },
        "note": "Until Herald of Zakarum drops"
      }
    ]
  },
  "variants": [
    {
      "variantName": "Budget",
      "variantNote": "Early hell, before Enigma",
      "items": {
        "armor": { "type": "runeword", "name": "Smoke", "variant": 1, "snapshot": { "...": "..." } },
        "weapon": { "type": "freetext", "name": "Crafted caster sword" }
      },
      "charms": ["Small charms of vita"],
      "skills": "Max Blessed Hammer and Concentration first",
      "level": 75
    }
  ]
}
```

The top level here is the first variant, labelled "Default" (no `variantName`); `variants[0]` is the second. Its shield slot shows Herald of Zakarum with Spirit as an alternative.

**Slot summary:**

- **Player gear**: 10 slots (helmet, armor, weapon, shield, gloves, boots, belt, amulet, ring1, ring2)
- **Weapon swap**: 2 slots (weapon2, shield2)
- **Mercenary gear**: 10 slots (same as player — ESR gives mercs full equipment)
- **Charms**: Named list (array of strings, user adds as many as needed)
- **Ascendancy**: Single ascendancy name (optional)
- **Specialization**: Tree slug and perk stat names (optional, see "Specialization")
- **Skills**: Freetext description of skill allocation (optional)
- **Level / skill tree**: Character level and skill id → points (optional, see "Level and skill tree")
- **Alternatives**: up to 10 per slot in all 22 slots (optional, see "Alternative items")
- **Variants**: all of the above per variant, up to 10 per build (optional, see "Variants")

**Size estimate:** A single-variant build is ~20-50 KB with full snapshots for all 22 equipment slots (the largest PROD build was ~15 KB on 2026-11-04). At the caps (10 variants × 22 slots × 11 items, ~2,400 snapshots) a build could reach several MB, so a byte cap is the real limit:

- **App: 1 MiB** (`BUILD_DATA_MAX_BYTES`, UTF-8 bytes of `JSON.stringify(build_data)`, `utils/buildSize.ts`). The saga checks it before calling Supabase: create measures the payload, update the refreshed snapshots that get stored. Over the cap the save fails with a toast ("This build is too large to save (N KB, limit 1024 KB). Remove some alternatives or variants.") and the form keeps its data.
- **DB: 2 MiB** (`006_build_data_size.sql`): `builds_build_data_size` checks `octet_length(build_data::text) <= 2097152`, and `builds_build_data_object` requires a JSON object. `jsonb::text` adds a space after every `:` and `,`, so the same data measures larger there; the DB cap is a backstop above the app cap, not the limit users hit. Additive; existing rows pass. Applied manually (see `SUPABASE-SETUP.md`).

Typical builds with a few variants stay far below the cap and well within the Supabase free tier; the cap bounds a single runaway build, it is not a per-build budget.

### Database Trigger: Auto-Create Profile on Signup

```sql
create function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name, discriminator, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'user_name',
      'Adventurer'
    ),
    floor(random() * 9000 + 1000)::smallint,
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
```

Note: `avatar_url` is extracted from Discord OAuth metadata. For email magic link users, this will be `null` (no avatar).

### Database Trigger: Auto-Update `likes_count`

A Postgres trigger on the `likes` table increments/decrements `builds.likes_count` on insert/delete. This avoids counting likes on every read query.

```sql
create function public.handle_likes_change()
returns trigger as $$
begin
  if (TG_OP = 'INSERT') then
    update builds set likes_count = likes_count + 1 where id = NEW.build_id;
    return NEW;
  elsif (TG_OP = 'DELETE') then
    update builds set likes_count = likes_count - 1 where id = OLD.build_id;
    return OLD;
  end if;
end;
$$ language plpgsql security definer;

create trigger on_like_changed
  after insert or delete on likes
  for each row execute function handle_likes_change();
```

## Row Level Security (RLS) Policies

### `profiles`

- **SELECT:** Anyone can read any profile (public display names)
- **UPDATE:** Users can only update their own profile (`auth.uid() = id`)

### `builds`

- **SELECT:** Anyone can read any build (all builds are public)
- **INSERT:** Authenticated users can insert builds with their own `user_id`
- **UPDATE:** Users can only update their own builds (`auth.uid() = user_id`)
- **DELETE:** Users can only delete their own builds (`auth.uid() = user_id`)

### `likes`

- **SELECT:** Anyone can read likes (needed for displaying like counts and liked state)
- **INSERT:** Authenticated users can insert a like with their own `user_id`
- **DELETE:** Users can only delete their own likes (`auth.uid() = user_id`)

## Key Queries

### Browse Builds (Newest)

```sql
select
  b.*,
  p.display_name,
  p.discriminator,
  p.avatar_url
from builds b
join profiles p on p.id = b.user_id
order by b.created_at desc, b.id desc;
```

### Browse Builds (Most Liked)

```sql
select
  b.*,
  p.display_name,
  p.discriminator,
  p.avatar_url
from builds b
join profiles p on p.id = b.user_id
order by b.likes_count desc, b.created_at desc, b.id desc;
```

### Check if Current User Liked a Build

```sql
select exists(
  select 1 from likes
  where build_id = :build_id and user_id = auth.uid()
);
```

## Character Classes

The 8 Diablo 2 Resurrected classes playable in ESR (Warlock added in ESR 3.2):

- Amazon
- Necromancer
- Barbarian
- Sorceress
- Paladin
- Druid
- Assassin
- Warlock

Each class can have an ascendancy (see below).

The `skills.json` bundle's `classes[].name` values equal these names, so a build's class maps to its skill tree by name (`utils/skillTree.ts` `classTree`; `skillTree.test.ts` asserts this against the committed bundle).

## Ascendancies in Builds

ESR adds an ascendancy system where characters earn a special item granting tiered bonuses. The ascendancy feature is already implemented in the app (v1.9.0) — 15 ascendancies are parsed from `easternsunresurrected.com/ascendancies.htm`, stored in IndexedDB, and displayed on the `/ascendancies` page.

For the builds feature, ascendancies are used as follows:

- **Build form**: A simple dropdown of all 15 ascendancy names (optional field). The dropdown is NOT filtered by class selection — all ascendancies are available to all classes.
- **Build detail page**: Shows the ascendancy name along with its tier bonuses (pulled from the viewer's local parsed data). All 5 tiers are shown — the build does not store which tier the character has reached.
- **Build data**: Stores only the ascendancy name string (e.g., `"ascendancy": "Battlemage"`). No tier data stored.

Complete list: Battlemage, Blademaster, Arcanist, Bloodmage, Awakened, Ironbolt, Starborn, Lifebreaker, Worldshaper, Soul Warden, Stance Dancer, Nomad, Sharpshooter, Mana Warden, Berserker.

## Specializations in Builds

ESR 3.3 specializations (four trees, 15 perks each in five rows of three, one tree and one perk per row, at most five points) are a variant field: see "Specialization" under the `build_data` structure, the **Specialization** tab of the detail page and section 9 of the form. A user asked for it ("a specialization tab in the build planner"); owner decisions (2026-12-01): an own tab on the build page, the whole tree with the picks highlighted, no level limit but a hint, and filled in from a save file.

## Screens & Routes

### New Routes

| Route                   | Screen                         | Access                                                       |
| ----------------------- | ------------------------------ | ------------------------------------------------------------ |
| `/builds`               | Builds listing / browse screen | Public (anyone can browse)                                   |
| `/builds/new`           | Build creation form            | Authenticated only (redirects to `/builds` if not logged in) |
| `/builds/:buildId/edit` | Build editing form             | Authenticated, owner only (redirects to `/builds` if not)    |
| `/build/:buildId`       | Individual build detail page   | Public                                                       |
| `/user/:userId`         | Author profile page            | Public                                                       |

### Auth-Protected Route Behavior

Unauthenticated users navigating directly to `/builds/new` or `/builds/:buildId/edit` are **redirected to `/builds`**. No error message — just a silent redirect.

### Existing Routes (unchanged)

| Route           | Screen                   |
| --------------- | ------------------------ |
| `/`             | Runewords browser (home) |
| `/socketables`  | Socketables browser      |
| `/uniques`      | Unique items browser     |
| `/mythicals`    | Mythical uniques browser |
| `/ascendancies` | Ascendancies browser     |

## Builds Listing Screen (`/builds`)

The primary screen for discovering community builds.

### Layout

```
[+ Create Build]    [Search...] [Class v] [Sort v]
[My Builds toggle]

--- Build Cards (infinite scroll) ---
```

Single flat list of build cards. Filters and sorting controls at the top. A prominent **"+ Create Build"** button at the top of the filters area.

### Build Card

Minimal card design — optimized for scanning:

```
+----------------------------------------------+
| Hammerdin MF              [14 likes]         |
| Paladin     by RuneMaster#4316              |
| Mar 3, 2026               [ESR 3.9.07]      |
+----------------------------------------------+
```

Each card shows:

- Build name
- Character class
- Small author avatar (20-24px) + display name with discriminator (clickable, links to `/user/:userId`)
- Like count
- Created date
- ESR version badge (visually distinct if it differs from the viewer's current ESR version)

No item preview on cards — keep them lightweight.

### Filtering & Sorting

- **Search**: By build name — **server-side** using Supabase `ilike` query (text input)
- **Filter**: By character class (dropdown or chips)
- **Sort**: Newest first (default) or Most liked
- **My Builds toggle**: When logged in, a toggle to switch between "All Builds" and "My Builds". Filters to show only builds authored by the current user. **Not included in shareable URLs** — this is local-only state (sharing a "My Builds" URL would show the recipient's builds, not yours).

No ascendancy filter — keep it simple.

### Pagination

**Cursor-based pagination** with 50 builds per batch. Load more as the user scrolls down (infinite scroll). List pages select only the columns the cards render (no `build_data` / `description`); the detail page fetches the full row. A failed load-more keeps the loaded list, pauses infinite scroll and shows an inline Retry (no automatic retry). A refetch (filter/sort change) cancels any in-flight load-more so a stale page is never appended. Cursor-based pagination is used instead of offset-based to avoid missed or duplicated items when `likes_count` changes between page fetches.

**Cursor strategy per sort mode:**

- **Newest first**: Cursor is `(created_at, id)` — both are immutable, so ordering is stable
- **Most liked**: Cursor is `(likes_count, created_at, id)` — `likes_count` can change between fetches, but the triple cursor minimizes duplicates. Acceptable trade-off for v1.

### Empty State

When no builds exist: encouraging message with icon — "No builds yet. Be the first to share a build!" — with a prominent Create Build button.

When filters return no matches: simple "No builds match your filters." message.

### Access

- Unauthenticated users can browse and view all builds
- Login is required only to create, edit, or like builds

## Build Detail Page (`/build/:buildId`)

The shareable page for a single build. The URL itself (`/build/:buildId`) is the share link.

### Content

- **Header**: Build name, then one wrapping line with the character class, author display name with discriminator (links to `/user/:userId`), created date and the ESR badge (see "Display on Build Detail Page" under ESR Version Tracking); like / copy link / export / owner actions
- **Variant selector** (`components/VariantSelector.tsx`, only when the build has more than one variant): a segmented row of the variant labels between the header and the tabs, scrolling sideways when they don't fit, with the shown variant's note under it (muted, line breaks kept). Everything below it (tabs, gear, charms, stats, skills, ascendancy, diffs) shows that variant (`components/VariantDetail.tsx`, keyed by the variant index so swapped-in alternatives and "Show all" reset on a switch; the chosen tab is kept, falling back to Player). A single-variant build without alternatives looks exactly as before variants.
  - **URL**: the shown variant is `?variant=N` (1-based, `utils/variantParam.ts`), set with `replace` so switching adds no history entries; the first variant has no parameter, and a missing, malformed or out-of-range value shows the first. The copy-link button therefore shares the shown variant.
  - The version diffs are computed for the shown variant only (main items and alternatives); the crafting and skill bundles load when any variant needs them, so a switch never shows them loading.
- **Tabs** (shadcn `Tabs`, UI state only, default **Player**), in the order Player, Skills, the ascendancy, Mercenary, Specialization, Description (`availableDetailTabs` in `utils/detailTabs.ts`; only tabs with content show). The row scrolls sideways when the labels don't fit (a phone with every tab):
  - **Player**: the Equipment section in the chosen gear view (Compact or Full, see layout below) with **Charms** (see below) under it, and **Stats** (the variant's character stats, see "Character stats" above) beside them on wide screens (see "Player tab layout")
  - **Skills**: "Level N" (when set), the freetext skill description and the skill tree allocation (when `skillPoints` has entries). The tree is read-only and looks like the Skills page (`components/SkillTreeDisplay.tsx` → `BuildSkillTrees`): a "N points spent" header, then the class's three tab cards with the in-game 6 × 3 icon tiles, side by side from `lg` with the selected skill's detail card as a sticky right column; below `lg` one tab at a time behind tab pills, the card under the trees (a tap scrolls to it). Tab titles and pills carry the tab's points ("Demon · 21"). An allocated skill's tile has a corner badge with its points (amber above the skill's max level); skills without points are dimmed like in game. Clicking a tile selects it (ring, amber prerequisites, sky-blue unlocked skills — the Skills page's marks; local state, not the URL) and the detail card shows a "Points: n/20" counter above the skill's description, the combo bonuses ("If both A and B have 20 levels", each with "Active in this build" or "Not active in this build · A 20/20 · B 12/20" from the allocated hard points), synergies, requirements and granting items. Ids outside the class tree are listed under the trees as "Other skills: Name (n), …". The card's values per level (the Skills page calculator, docs/features/SKILLS.md "Page") follow the build: the level is the skill's allocated points + a "+Skills from gear" input (default 0, local state, not saved), the hard points are the allocated points, and each synergy's points default to the build's own points in that skill (editable in the card, "Reset to build" brings them back; "Max synergies" sets every one to its cap). A skill without points shows the free level input with the note "Not learned in this build". `skills.json` + `skilldetails.json` are loaded once per screen (`hooks/useSkillTree.ts`), only when the build has `skillPoints`; if they fail to load (or have no tree for the class) the allocation is shown as a raw "Skill name: n" list so the data is never hidden. Hidden when the build has no skills text, no level and no skill points.
  - **Ascendancy** (only when the variant has one): labelled with the ascendancy's name the way its card titles it ("Blademaster Ascendancy", `ascendancyTabLabel`; a stored name already ending in "Ascendancy" keeps the word once). It shows the ascendancy card with its tier bonuses from the viewer's local parsed data (`components/AscendancyDisplay.tsx`, at most 24rem wide), or just the name when the current data has no such ascendancy.
  - **Mercenary**: Mercenary Gear in the same gear view as the Player tab (a doll and panel without the set switch in Compact, the equipment grid in Full). Hidden when the shown variant has no merc gear, merc alternatives, notes or crafting annotations.
  - **Specialization** (`components/SpecializationDisplay.tsx`, only when the shown variant has one): the tree's name (a link to `/specializations?tree=`), its summary and "N of 5 perks", then the whole tree in its five rows of three cards (icon, title linking to `/specializations?tree=&perk=`, description) from the viewer's `specializations.json`. The picked perks are highlighted and marked "Picked"; the others are dimmed and, below `md` (one column), keep only their titles. The screen loads the bundle once, only when a variant has a specialization (`hooks/useSpecializations.ts`); a skeleton while it loads, "Specializations unavailable" if it fails, "This specialization is not in the current game data." when the stored ids name no tree.
  - **Description** (only when the build has a non-blank description): the author's freetext notes/guide with its line breaks kept, at most `max-w-prose` wide. The description belongs to the build, so every variant of a described build has this tab, last in the row; nothing about it sits above the tabs, so the gear starts as high as on an undescribed build.
  - The tab bar itself is hidden when Player is the only tab. The chosen tab is not persisted; if it isn't available for the build being shown, Player is used.
- **Charms** (`components/BuildCharms.tsx`; charms stay free text, split at the first ": " by `splitCharmLine`, rows from `charmRows`): under the whole gear section in both gear views, the header with the count, then every charm as its name with its stats line under it (a charm without a stats part is just its name), always visible. The list flows into columns by the Charms block's own width (a container query, `@container/charms`, CSS multi-column so a short charm leaves no gap beside a long one; a charm never breaks across columns): one column below 32rem, 2 from 32rem, 3 from 48rem, 4 from 64rem.
- **Planned items** (`planned` refs, a runeword's `magicBase`): the screen loads the planner bundles (`affixes`, `bases`, `types`, `itemtext`, `materials`, `runewords`, `stash`, about 2.2 MB before gzip) once, only when a variant has one (`hooks/usePlannedItemData.ts`, gated by `variantHasPlannedItems`; the editor by `draftHasPlannedItems`), as the planner's text data with the storage limits (stash.json `stats`, `statSave`) and the types by code (`plannerTextDataOf`), and hands them to the cards through `PlannedItemContext` (provided by `VariantDetail` / `VariantEditor` with the variant's `hasPowerOverwhelming` and the screen's craft lookups, `craftData.lookups`: loaded whenever a slot has crafts). A planned item's card (`components/PlannedItemBuildCard.tsx`) is the Item Planner's tooltip (`PlannedItemTooltip`: what cannot roll as planned, the **By source | Added up** switch, the name in its quality colour, base lines, stats, socket fillers, outdated affixes, quality and item level, the notes) for the item **with its slot's crafts as its enhancements** (`plannedCardView`; an alternative's own crafts; `SlotCell` and `SlotAlternativesEditor` pass them through `BuildItemCard`'s `crafts`): damage, defence, requirements and required level are the final numbers with the enhancements and the storage limits (Enhanced Damage held at 500%), the same numbers as `/item-planner` shows for the same item and enhancements (`plannedItems.data.test.ts` holds the two view models equal), the enhancements are listed in By source and named in Added up's "Includes". So the slot's read-only "Crafting:" box is not shown under a planned item once its data is in (the card lists them; while the planner data loads or failed, the box stays); in the editor the slot's `CraftsEditor` stays (it is how they are edited). While the craft data loads the card says the enhancements are not included. While the bundles load the card shows the stored name and a skeleton, when they fail the name and "Item details unavailable". Its gear tile shows the base's icon and the stored name in the quality colour (magic blue, rare yellow; `itemRefNameClass`). A runeword with a `magicBase` keeps its runeword card; under it (and under its base line on the build page) a **Magic modifiers** block (`components/MagicModifiersBlock.tsx`) lists the magic item's name and its own stat lines (`renderPlannedItem(...).stats` and `textMods` drawn with `PlannedLines`, outdated affixes named; a magic base has no enhancements of its own), the linked note "Making a runeword in a magic item needs the Archaeologist perk Power Overwhelming." (`PerkNote`; the warning "…Power Overwhelming; this variant's specialization does not have it." when the variant's stored perks lack `archaeology_13`; the note when the variant has no specialization; `utils/powerOverwhelming.ts`) and "The base numbers above do not include the magic modifiers." (the runeword card's defence and damage are not recomputed). A build without planned items never requests these files.
- Per-slot crafting/corruption notes and the "Stats updated" diff badge stay on each slot card inside the tabs (in the Compact view: on the selected slot's card).
- Per-slot crafting annotations render under each item card (player gear, weapon swap and mercenary) as a "Crafting:" box listing each annotation's title with its bonus lines in muted text. The screen loads `crafting.json` + `enhance.json` once, only when the build has annotations; stale ids and a failed load are handled as described under "Crafting annotations". The Mercenary tab also shows when only merc crafting annotations exist.

### Equipment Grid Layout

The Equipment header (Player tab) and the Mercenary Gear header carry a **`Compact | Full`** switch (`components/GearViewSwitch.tsx`), shown only when the section has gear. It is one setting (`gearView` in the settings slice, remembered in localStorage as `buildGearView`, Compact by default) shared with the build editor.

#### Compact gear view (default)

`components/CompactGear.tsx`, built on the shared `GearDoll` / `GearTile` (the My Character Gear tab's paperdoll) and `components/gearDollSlots.tsx`:

- **Doll**: the ten slots as icon tiles in the in-game arrangement (helm and amulet on top, weapon / armor / shield, ring / belt / ring, gloves and boots). A tile shows the item currently shown for the slot (a picked alternative included): its art (own art, a runeword's chosen base, or the ring / amulet art; a placeholder icon otherwise), its name in its quality colour, and corner markers: amber triangle for changed / missing stats, `+N` alternatives, a hammer for crafting annotations or a note, `⬢N` socket fillers. Empty slots are dashed, non-selectable tiles; an empty slot that lists alternatives can still be selected.
- **Selection** (`utils/gearSelection.ts`, local state of `VariantDetail`, reset per variant, not in the URL): clicking a tile shows that slot in one panel. Only selectable slots count: a filled slot, or an empty one that lists alternatives. The weapon is selected first when it is selectable, else the first selectable slot in doll order. No hover peek.
- **Weapon swap**: with swap gear (or swap alternatives) a `Set I | Set II` switch (`components/WeaponSetSwitch.tsx`, the same `SegmentedControl` look and the same component as the editor's, left-aligned above the doll) swaps the two hand tiles between weapon / shield and the swap's weapon / shield; there is no separate Weapon Swap section. With a hand selected, switching sets selects the same hand of the other set when it is selectable, else the new doll's first selection. A variant with only swap gear opens on Set II.
- **Panel**: the read-only `SlotCell` of the selected slot (label "Weapon (Set I)" etc. when the variant has a swap), so it shows everything a Full slot shows: the item card, "Stats updated" and the saved snapshot, the missing warning, the chosen base and socket fillers, the crafting box and the note. A slot with alternatives lists them at the top of the panel (`AlternativeEntryList`, the same list as the Full view's popover: Main, Alt 1 … with the name and the first note line, the shown one checked); picking one changes the tile, the card, the set piece counts and the set bonuses like the Full view. There is no "Show all" in this view.
- **Set bonuses** sit under the doll, one card per row.
- **Layout**: a container query on the section (`@container/gear`): from 48rem the doll column (24rem by default, sticky at the top) and the panel sit side by side; the panel takes the rest of the section up to 78.5rem minus the doll column, so the pair never passes 80rem and a card never stretches across a wide page. With the default 24rem doll in the default 69.5rem gear column that is a 44rem panel. Narrower, the panel goes directly under the doll and above the set bonuses. The panel is ONE element in both layouts (rendered once, so its card's lookups run once): below the breakpoint the doll column's wrapper is `display: contents` and flex `order` places the panel between the doll and the set bonuses. When the panel is under the doll, tapping a tile scrolls the panel up when its top is in the lower part of the screen (`revealStackedPanel` in `components/compactGearScroll.ts`, shared with the editor); it never scrolls on the first render or on a set switch. On the Player tab the gear column grows up to that width (69.5rem) and Stats takes the rest (see "Player tab layout").
- **Doll divider**: side by side, a draggable divider (the shared `PaneSplitter`) sits in the gap between the doll column and the panel, along the sticky doll column. It sets the doll column's width (the CSS variable `--build-doll-width`), between 16rem and the smaller of 32rem and half the section; the doll fills its column (`GearDoll`'s `fill`), and the panel gains what the doll loses. Stacked, the divider is hidden and the stored width is not used (the doll keeps its 28rem cap). The width is remembered in the browser under `buildPageDollWidth`, one value for the Player and Mercenary dolls; nothing stored means 24rem.

#### Full gear view

Every slot as a full card, in a visual grid mimicking D2's character equipment screen:

```
        [Helmet]
[Weapon] [Armor]  [Shield]
[Gloves] [Belt]   [Boots]
[Ring 1] [Amulet] [Ring 2]

--- Weapon Swap ---
[Weapon 2] [Shield 2]

--- Mercenary ---
        [Helmet]
[Weapon] [Armor]  [Shield]
[Gloves] [Belt]   [Boots]
[Ring 1] [Amulet] [Ring 2]
```

- **Empty slots**: Always shown in the grid with a placeholder (e.g., "---"). Keeps layout consistent and shows what's intentionally unequipped.
- **Item stats**: Each filled slot shows the item name and its bonuses (runeword bonuses, unique item stats — same depth as existing runewords/uniques screens). No individual rune bonus breakdown for runewords.
- **Set items**: The slot card shows the green item name, "Set: <set name>" (links to `/game-data/sets?name=<item name>`, which focuses the set and highlights the item), base · category · Req Lvl, the item's own lines, then its own partial bonuses as "2 items" / "3 items" groups, marked active or inactive from the number of pieces of that set worn in the same section.
- **Alternative items** (`components/SlotAlternativesView.tsx`, view only, never saved): in the Full view a slot with alternatives gets a footer with two small buttons (the Compact view lists them at the top of the selected panel instead).
  - **"+N alternatives"** opens a popover listing "Main" and "Alt 1…N", each with the item name and the first line of its note, a check mark on the shown one. Picking an entry swaps it into the slot: the card, note, crafting box and "Stats updated" badge are the alternative's own (`utils/displayedSection.ts`), and a swapped-in item starts with its saved snapshot hidden. The label row then shows "Alt i/N" and a "Back to main" button.
  - **"Show all"** (per slot) stacks every alternative under the main item as "Alternative i of N" cells, each with its own card, diff badge, crafts and note; the label row says "Main", the slot goes back to its main item and the popover button hides until "Show less".
  - **Set bonuses follow the shown item**: the swapped section feeds the grid, the set piece counts on the cards and the "Set bonuses" block alike. Under "Show all", a set alternative's card marks its partial groups as if it were worn in that slot (player and mercenary gear).
- **Set bonuses**: Under the player gear grid or doll (Player tab) and under the mercenary grid (Mercenary tab), a "Set bonuses" block lists every set with at least one equipped piece: "<set name> — N of M pieces" (or "Full set"), the active set-wide partial groups, the full-set lines when complete, the active per-item bonuses, and a muted "Needs N pieces" line for the next inactive group. Pieces are counted per section (`utils/setBonuses.ts`): the player's main gear only (the weapon swap is never mixed in) and the mercenary's gear separately; a duplicated item counts once. The block loads `sets.json` only when the section has a set item; while it loads, or if it fails, the block still shows the piece counts and item bonuses without the set-wide lines.
- **Freetext items**: Display just the typed name (no stats to look up).

### Player tab layout

`VariantDetail.tsx`: the tab's content is one CSS grid (`COMPACT_PLAYER_TAB_CLASS` / `PLAYER_TAB_CLASS`) with two tracks from `lg`: the gear column (the Equipment section, then Charms) and the Stats column (an `aside`). Below `lg` it is one column: gear, charms, then stats.

With the Standard page width (1280 px), the page breaks out to a 1920 px frame when any variant of the build has stats (`BuildDetailScreen.tsx`), so a variant switch never changes the frame; Wide and Full use the app frame.

- **Compact gear view** (default tracks): `minmax(0,69.5rem) minmax(24rem,1fr)`: the gear column keeps its natural width (doll + item panel) and Stats gets whatever is left, never less than 24rem, so on a 1920 px page its groups show in 2 columns (more on wider Full pages). When the row is narrower than both, the gear column gives way first.
- **Full gear view** (default tracks): `minmax(0,1fr) 24rem`: the cards need the width, so Stats stays 24rem. On pages of 2400 px and up (the `page` container, Wide and Full page widths) without a weapon swap beside the gear, the gear column is capped at 120rem and Stats takes the rest (`minmax(0,120rem) minmax(24rem,1fr)`); with a swap (gear and swap side by side) Stats stays 24rem.
- **Stats divider**: from `lg` a draggable divider (the shared `PaneSplitter`) sits in the gap left of the Stats column, along the column's visible height. Dragging it left widens Stats, right narrows it; it sets the CSS variable `--build-stats-width` on the grid, between 16rem and half the row. With a chosen width Stats is that wide and the gear column takes the rest of the row, in both gear views: a narrower Stats gives the item panel (up to the 80rem doll + panel cap above, then the space stays empty right of the panel), the charm columns and the Full view's cards more room, a wider one wraps the stat groups into more columns (3 at half of a 1920 px row) and may make the Compact doll and panel stack. The tracks are written as `minmax(0,1fr) clamp(16rem, var(--build-stats-width, <default>), <max>)`, where the default is each view's Stats width above (24rem, `max(24rem, 100% - 71rem)` or `max(24rem, 100% - 121.5rem)`), so with nothing stored the layout is the default tracks. The `clamp()` maximum is half the row for a chosen and a default width alike (a default would only pass it on rows wider than 142rem, or 243rem in the capped Full case), so the divider's bounds always match what is drawn, and a stored width from a wider window is clamped to half the row. One width for both gear views, remembered in the browser under `buildPageStatsWidth`. No divider below `lg` (stacked) or on a variant without stats.
- **Stats column**: a sticky wrapper from `lg` (`lg:sticky lg:top-4 lg:self-start`) holds the divider and the `aside`; the aside is at most the window's height minus 2rem and scrolls on its own when taller (`lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto`), so the divider outside it is neither clipped nor scrolled away.
- Without stats the tab is a single column (capped at 69.5rem in the Compact view, at 120rem on 2400 px pages in the Full view without a swap).

### ESR Version Diff on Items

When viewing a build, item stats are displayed using the **current data** from the viewer's local database (their current ESR version). If the stored snapshot from the build's creation/edit time differs from the current data:

1. **Default view**: Shows the item's **current stats** from the viewer's local DB
2. **Change detected**: A **warning badge** appears on that equipment slot indicating stats may have changed since the build was created
3. **Tap/click badge**: Reveals the **original snapshot stats** from when the build author created or last edited the build
4. **Item not found**: If the referenced item no longer exists in the viewer's current data (removed or renamed in a newer ESR version), fall back to displaying the snapshot data with a note: "This item may no longer exist in the current ESR version"

Planned items are diffed against the planner bundles instead (see "Planned item" under Item Reference Types; their own planned jewels count). The author choices `base`, `socketed` (planned jewels included) and `magicBase` are not part of the comparison: a ref whose snapshot matches is `unchanged` whatever base or fillers it carries; an outdated planned jewel shows its problem on the jewel itself.

### Mobile Responsive

Compact view: the doll keeps its three columns at phone width (checked at 390 px); the selected panel and the set bonuses follow under it, then Charms (one column) and Stats. Full view: on small screens (below `md` breakpoint), the equipment grid stacks to a **vertical list** of slot cards; the grid layout is used on tablet and larger screens. The tab bar spans the full width on mobile and scrolls sideways when the labels don't fit (with all five tabs and a long ascendancy name). On the Player tab, Charms and then Stats stack below the gear (Stats is a sticky side column from `lg` up). The header's class, author, date and ESR badge wrap onto a second line only when there is no room.

### Interactions

- **Like button**: Requires login. Toggles like/unlike. Shows current like count. Logged-out users see an inline popover prompting sign-in.
- **Gear view**: the `Compact | Full` switch on the Equipment / Mercenary Gear header; the choice is remembered in the browser and also applies to the editor. In Compact, a tile click (or Enter / Space) selects the slot shown in the panel.
- **Dividers**: the vertical line between the gear and Stats (Player tab, from `lg`) and between the Compact doll and its panel (Player and Mercenary tabs, side by side only) can be dragged, or focused and moved with ArrowLeft / ArrowRight (1rem; Shift: 4rem), Home / End (narrowest / widest); a double-click resets the default. Each width is remembered in the browser (`buildPageStatsWidth`, `buildPageDollWidth`).
- **Share**: The page URL is the share link (with `?variant=N` when a later variant is shown). A copy-link button for convenience.
- **Edit / Delete**: Visible only to the build's author. Edit navigates to `/builds/:buildId/edit`. Delete requires confirmation.

## Build Creation & Editing

`/builds/new` can start from a character save: see [Start a build from a save](../docs/features/CHARACTER-SAVE.md#start-a-build-from-a-save).

### Routes

- **Create**: `/builds/new` — dedicated full page
- **Edit**: `/builds/:buildId/edit` — same form, pre-filled with existing build data

### Item Selection

Each equipment slot uses an **inline autocomplete** picker. Clicking a slot turns it into a search input. The user types to search the app's existing local item database (**unique items**, **mythical uniques**, **runewords**, and **gemwords**) and the **set items** of the `sets.json` game-data bundle (matched by item or set name). If the desired item isn't found, the user can type a custom name for rares, crafted, or magic items (stored as freetext).

**Autocomplete result presentation:** Results are **grouped by type** using `cmdk` Command component's native group support. Five sections appear in order:

1. **Unique Items** — from `htmUniqueItems`
2. **Mythical Uniques** — from `mythicalUniques`
3. **Set Items** — from `public/game-data/sets.json` (each row: green item name, base, and the set name below; the group is empty while the bundle loads or if it fails to load)
4. **Runewords** — from `runewords`
5. **Gemwords** — from `gemwords`

Only groups with matches are shown. Empty groups are hidden. Each group shows at most 8 results ("My items" too); a cut group ends with a non-selectable row "Showing 8 of N: type to narrow." (`components/ListCapNote.tsx`, a plain row here: one sr-only status line after the list sums what the groups leave out, "15 more matches are not listed: type to narrow.", `groupsCapText`, so a screen reader hears one line per keystroke, not seven).

**Runeword variant display:** Runewords with multiple variants show their full `allowedItems` list in parentheses to distinguish them:

- `Grief (Phase Blade, Berserker Axe)` vs `Grief (Sword, Axe)`
- `Spirit (Sword)` vs `Spirit (Shield)`

Rows of one name (runewords or gemwords) that would still read the same among the slot's matches add the socket count, and the recipe or the jewel count where those differ between them (`utils/wordVariantLabels.ts` `wordVariantDetails`): `Gold Scarab (Body Armor · 4-6 sockets · 0-2 jewels)` / `(Body Armor · 6 sockets · 2 jewels)`, `Holy (Weapon · 3 sockets · Chipped Diamond ×3)`.

**Slot filtering:** Results are limited to items that fit the slot being filled (`itemFitsSlot` in `src/features/builds/utils/slotFit.ts`), so e.g. a helm never shows up in a ring slot. A **Show all items** checkbox at the top of the picker turns the filter off for that picker, and a muted "N for other slots hidden" counter shows when name matches were filtered out. The rules are deliberately generous:

- **Freetext** is always offered.
- An **unknown** unique category or runeword/gemword item type fits every slot (new ESR categories never become unreachable).
- A runeword/gemword fits when **any** of its allowed item types fits (excluded item types are ignored); one with no allowed types fits everywhere.
- **Weapon swap** slots use the weapon/shield rules; **mercenary** slots use the same rules as the player slots. The ascendancy and charms fields are not pickers and are unaffected.
- One-handed weapon classes also fit the shield slot (Barbarian/Assassin dual wield); two-handed and missile weapons fit the main hand only.
- **Transformed gloves, belts and boots** (owner decision: "unique and set gloves/belts/boots can be placed in each
  other's slots as transformed items, and the slot's crafting picker offers the three types' options"): in the gloves,
  belt and boots slots (player, mercenary, alternatives) the unique and set items of the other two kinds that match the
  search are listed in their own group after the slot's own items and before Custom, headed "Transformed into boots:
  unique and set gloves and belts" (each row's base line ends with its kind: "Heavy Belt · Belt"), up to 8 like the
  other groups (`fitsSlotTransformed`, by category: `transformKindOfCategory`). They do not count as hidden; with "Show
  all items" they are in the plain groups instead. Mythicals are left out: no transform row takes a mythical base
  (Headhunter's Mythical Hemp Band `m10` has no `transforms`). In ESR 3.4 (as 3.3.04): 31 unique gloves, 32 belts, 32 boots and 19
  set items of each kind, so the gloves slot offers 64 unique and 38 set items as transformed, the belt and boots slots 63
  and 38 each (`slotFlags.test.ts`). A rare planned item fits only its own base's slot (a planned belt rolled as gloves is
  still a belt: its dialog offers the slot's bases and then "Affixes rolled as").

| Slot              | Unique categories / runeword & gemword item types (case-insensitive)                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Helmet            | Helm, Circlet, Pelt, Primal Helm, Spirit Crown, Any Armor                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Armor             | Body Armor, Armor, Cloak, Robe, Any Armor                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Weapon / Weapon 2 | Weapon, Melee Weapon, One-Handed Melee Weapon, Two-Handed Melee Weapon, Missile Weapon, Missile, Blunt, Thrown Weapon, Paladin Item; classes Axe, Club, Druid Club, Hammer, Mace, Scepter, Sword, Paladin Sword, Voidblade, Sorceress Mana Blade, Knife, Necromancer Dagger, Throwing Axe, Throwing Knife, Javelin, Amazon Javelin, Barbarian Javs, Shuriken, Hand to Hand (1/2), Knuckle, Wand, Orb, Bow, Amazon Bow, Crossbow, Polearm, Necromancer Polearm, Spear, Amazon Spear, Staff, Assassin 2H Katana |
| Shield / Shield 2 | Shield, Any Shield, Auric Shields, Voodoo Heads, Grimoire, Bow Quiver, Crossbow Quiver, Paladin Item, Any Armor; plus the one-handed weapon types (Weapon, Melee Weapon, One-Handed Melee Weapon, Blunt, Thrown Weapon and the one-handed classes above, i.e. all weapon classes except Orb, Bow, Amazon Bow, Crossbow, Polearm, Necromancer Polearm, Spear, Amazon Spear, Staff, Assassin 2H Katana, Two-Handed Melee Weapon, Missile Weapon, Missile)                                                       |
| Gloves            | Gloves, Any Armor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Boots             | Boots, Any Armor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Belt              | Belt, Any Armor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Amulet            | Amulet, Holy Pendant, Druidic Necklace, Sorcerer's Talisman, Warlock Pendant, and any category ending in "Amulet" (LoD Amulet, Sor Amulet, ...)                                                                                                                                                                                                                                                                                                                                                               |
| Ring 1 / Ring 2   | Ring, Barbaric Knuckle, Sorcerer's Band, Warlock Sigil, and any category ending in "Ring" (LoD Ring, Ama Ring, ...)                                                                                                                                                                                                                                                                                                                                                                                           |
| (no slot)         | Charm, Small/Large/Grand/Odd Charm (any category ending in "Charm"), Jewel                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Mythical uniques** are grouped by section header rather than item type, so they are matched by base item first, then by section:

| Mythical base item / section                                     | Slots                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------- |
| Base item Amulet / Ring                                          | Amulet / Ring 1–2                                         |
| Base item Jewel or any Charm                                     | none                                                      |
| Mythical Unique Weapons                                          | Weapon, Shield (and their swap slots)                     |
| Mythical Unique Armor                                            | Helmet, Armor, Shield, Gloves, Boots, Belt (and Shield 2) |
| Mythical Unique Jewelry                                          | Amulet, Ring 1–2                                          |
| Dedicated Drops Mythical Uniques (other bases, e.g. Frostmourne) | all slots                                                 |

`slotFit.test.ts` parses the real fixtures (`test-fixtures/`) and fails, listing the offenders, if any unique category, mythical section or runeword/gemword item type is not in the mapping (or maps to no slot without being a charm/jewel). It also reads the committed `public/game-data/sets.json` and fails if a set item category maps to no slot, or to a slot that disagrees with the category's `bodyLoc` in `types.json`. Set item categories are `types.json` type names and use the same table as unique categories; note that "Barbaric Knuckle" and "Warlock Sigil" are class rings, and "Armor" is the body armour type. After an ESR update that adds a category, extend the table in `slotFit.ts` and this section.

```
        [Helmet: Shako    ]
[Weapon: |gri|                          ] [Shield: HoZ]
         |--- Unique Items -------------|
         |   Griswold's Edge            |
         |--- Runewords ----------------|
         |   Grief (Phase Blade, ...)   |
         |   Grief (Sword, Axe)         |
[Gloves] [Belt]   [Boots]
[Ring 1] [Amulet] [Ring 2]
```

When a user selects an item from the autocomplete:

- **Unique item**: The reference stores the item's `id` (auto-increment PK from `htmUniqueItems`, informational only — lookups go by snapshot name + similarity) and a full snapshot of its current stats
- **Mythical unique**: The reference stores the item's `id` (from `mythicalUniques`, informational only, as above) and a full snapshot — same display structure as regular uniques
- **Runeword**: The reference stores the runeword's `name` and `variant` (compound key) and a full snapshot of its current stats
- **Gemword**: The reference stores the gemword's `name` and `variant` (compound key) and a full snapshot — same structure as runewords, with a `gems` recipe instead of `runes`
- **Set item**: The reference stores the item's `name` (unique across `sets.json`) and a snapshot with its set (`setName`, `setId`), own lines and own partial bonuses
- **Freetext**: If the user's input doesn't match any item, it's stored as a freetext entry with just the typed name
- **Planned item**: a magic or rare item from the Item Planner, stored whole (see below)

**Planned items in the picker.** Every slot picker (player, weapon swap, mercenary, alternatives; Full and Compact view) has three ways to place a planned item (`planned` ref, see "Planned item" under Item Reference Types). The pure parts are `utils/plannedPicker.ts`.

- **Craft an item…** (group "Item Planner", always at the end of the list): closes the picker and opens `components/PlannedItemDialog.tsx`, the Item Planner's `ItemCrafter` (with `slot`: only bases that fit the slot; with `hideEnhancements`: no Enhancements section, a build's enhancements are the slot's crafts) beside the item preview (`PlannedItemPreview`: the problems list first, then the card); on narrow screens they stack, with the planner's one-line `PlannedItemSummary` sticky at the top of the scrolling body. The planner bundles (`usePlannerData`: affixes, bases, types, itemtext, materials and the craft data) load when the dialog opens, with the usual "Loading game data" state. The dialog edits a local draft and writes to the build only on **Add to build** (new) / **Save changes** (edit; disabled until something changed); Cancel, Escape, the close button and a click outside ask "Discard your changes?" first when the draft has changes (a new item with only a base picked, or a draft just saved to "My items", does not ask). An item with problems (`itemProblems`) can still be added (people share real items the rules may not cover): the preview lists them and the footer says "N problems (see the preview): it can still be added". **Save to my items** adds the draft to the browser's planner library (`item-planner/library`, the same as on `/item-planner`), labelled with its name.
- **My items** (group shown between the search hint and the other groups): the library entries whose base fits the slot (`plannedFitsSlot`: `baseSlotGroups` of the base, an unknown base fits everywhere), searched by label or name (`libraryMatches`); with an empty search all of them are listed (up to 8, like the other groups). Each row: the base icon, the label, the item name in its quality colour (when it differs from the label) and "Magic · Crystal Sword". "Show all items" lifts the slot filter for this group too, and its hidden entries count in "N for other slots hidden". Listing needs `bases.json` and `types.json` only (about 400 KB before gzip, cached per file): the picker body loads them when the picker opens, not with the editor.
- Jewels are never offered in a gear slot: `libraryMatches` leaves library jewels out (also under "Show all items") and a pasted jewel code shows "This code holds a jewel: a jewel goes in a socket, not in a gear slot." (`JEWEL_CODE_TEXT`).
- **A pasted item code or link** in the search field (`pastedOffer`): text that starts with `ESRI…-` or holds `item=ESRI…` is read with `decodePlannedItem`. A valid item is offered as "Add the pasted item: <name>" (group "Pasted item code"); an item for another slot only under "Show all items" (otherwise a note says so and it counts as hidden); a broken code shows `codeErrorText`. The other groups and the Custom entry are hidden while the text is a code.

Placing a saved or pasted item (`plannedPlacement`): the picker loads the planner text bundles (`loadPlannerTextData`, cached; the trigger reads "Adding the item…" meanwhile), makes the stored affix ids current (the planner's `load` action) and stores `plannedRef(item, plannedItemName(item, data))`; when the bundles fail it is placed as it is under its quick name (`quickPlannedName`: rare name or base name; magic prefix + base + suffix from the stored affix names). When the item carries its own enhancements (`item.crafts`, from the planner page or a code) they **replace the slot's crafts** (the alternative's crafts for an alternative) and are dropped from the ref; an item without any leaves the slot's crafts as they are. The picker's `onChange(ref, crafts?)` carries them; `SlotCell` dispatches `setSlot` then `setSlotCrafts` and `setSlotFlags` (with the item's `mapled`, `onChange(ref, crafts?, mapled?)`), `SlotAlternativesEditor` one `setAlternative` patch by the alternative's `key` (the placement finishes after the bundles load: rows moved or removed meanwhile cannot take another row's item; a removed row is left alone).

**Edit item.** A slot (or an expanded alternative) holding a planned item shows an **Edit item** button beside its label (in the picker component, so every slot, the Compact panel and alternatives have it). It opens the same dialog with the item; Save changes replaces the ref (name re-rendered) and keeps the slot's crafts, note and alternatives. In the dialog's "Discard your changes?" prompt, **Keep editing** returns focus to the dialog (the prompt has no trigger to return to: `ConfirmDeleteDialog`'s `onCloseAutoFocus`). When the dialog closes (Cancel, Escape, Add to build, Save changes, Discard) focus goes back to the slot's **Edit item** button when the slot holds a planned item, else to the slot's picker button (`PlannedItemDialog` `returnFocus`: the "Craft an item…" entry that opened it is gone with the picker); the magic base dialog returns it to the row's **Edit** or **Make it in a magic item…**. Links inside the dialog do not leave the page: the Power Overwhelming note opens the perk in a new tab, and a skill name or modifier line in the dialog only opens its peek (its link opens a new tab), as in the editor's form.

**Base and socket fillers.** Under a filled slot the form shows the author choices (`components/ItemChoicesEditor.tsx`); picking another item in the slot starts with none.

- **Base** (runewords only): a compact "Base" row with the chosen base's summary ("Kite Shield · Shield · 4 sockets · Req Str 75 · Req Lvl 15", using the base's maximum socket count) or "Choose base…", opening a searchable list (the first 60 matches, then a last row "Showing 60 of N: type to narrow.") and a "No base" entry. Candidates come from `utils/runewordBases.ts`: the local runeword (Dexie, with its same-name variants) is matched to the `runewords.json` rows by the Best Base engine (`matchRunewords` with the type-name tie-break, then `rowsForSockets` for the recipe's socket count/range); a base qualifies when `fitsItemTypes(base, row)` holds for one of those rows and its largest socket count (`plannerMaxSockets`, the Item Planner's rule: the largest `socketCaps` entry, 1 for a quiver, whose socket the cube adds) is at least the row's sockets, so Boar, Hare and Death offer Arrows and Bolts. Misc bases are excluded; the list is sorted by type name, tier (normal → exceptional → elite → mythical), then name. When the recipe does not match the game files, every weapon/armour base is offered with the note "Recipe not matched to the game files". The row is hidden when a matched recipe has no base (charm runewords); when the bundles fail to load it reads "Bases unavailable".
- **Magic base** (runewords only, owner decision: always offered, a planned **magic** item, never rare): a "Magic base" row under the Base row (shown with it; never for gemwords, the perk excludes gem recipes). Without a base it reads "Choose a base first to make it in a magic item."; when every recipe row the base can hold has a gem (`isGemRow`) "Its recipe has a gem: gem recipes cannot be made in a magic item."; otherwise **Make it in a magic item…** with "Needs Archaeologist: Power Overwhelming". Once set it shows the magic item's name in magic blue (rendered with the editor's planner data, else "Magic <base>") with **Edit** and **Remove**. The button opens `PlannedItemDialog` in its magic base mode (`magicBase: { runeword, base, rows }`): titled "The magic item <runeword> is made in", the intro says the item keeps its magic modifiers and gains the runeword's, needs the perk, the runeword sets the sockets and D-stoning and gem melding are set on the slot (no corruption or anointment: a runeword slot takes none); `ItemCrafter` with `lock: { base: true, quality: 'magic' }` (the base shown without picker or Clear, only the Magic quality), `hideSockets`, `hideRuneword` and `hideEnhancements`. A new one starts as a bare magic item on the runeword's base (`newMagicBase`: the planner's `setBase`, then Magic). One fact is checked (`utils/magicBaseChoice.ts` `magicBaseProblems`, the planner's `runeword-sockets` rule): a Socketed affix whose count is not the socket count of any rune row of the runeword for the base makes it impossible ("The Socketed affix sets 3 sockets, but Spirit needs 4 sockets: the runeword cannot be made in this item"), listed above the preview and counted in the footer's problems and in the narrow screens' sticky summary (`PlannedItemSummary` `extraProblems`); it can still be saved. The slot's enhancements follow the runeword rule (see "Enhancement target": no corruption, no anointment and no forging of any kind, on a magic runeword too since ESR 3.4; D-stoning and gem melding stay). **Add to the runeword** / **Save changes** stores the item as the ref's `magicBase` (`withMagicBase`: through `magicBaseForBuild`, the last key; `base`, `socketed` and the snapshot untouched); the slot's crafts, note and jewel fillers are not affected. Choosing another base (or No base) removes the magic base (`withBase` keeps it only on the same base code, as the validator would) with a toast: "Removed the magic item Spirit was made in (a magic Crystal Sword): the base is now Long Sword, plan it again on that base." `withBase` / `withSocketed` keep `magicBase` the last key. The control is part of `ItemChoicesEditor`, so main slots, weapon swap, mercenary, alternatives and the Compact panel all have it; the build page and the editor's card show it as the Magic modifiers block (see "Planned item" display).
- **Socket fillers**: "Sockets (n/N)" (runewords: "Jewel sockets") with a chip per named filler, a row per planned jewel and an "Add…" picker grouped as Planned jewel ("Add a jewel…", while the search is empty or reads as a jewel), ESR Runes, LoD Runes, Kanji Runes, Gems, Crystals, Unique Jewels (`htmUniqueItems` category `Jewel`) and Custom (free text). A runeword's jewel sockets offer jewels only: Planned jewel, Unique Jewels, a pasted jewel code and Custom, no rune, gem or crystal groups (`FillerPicker` `jewelsOnly`); a name already stored there (a rune, or the "Jewel" a malformed planned jewel became) still shows as its chip and can be removed. The Add… button is named for the slot ("Add to jewel sockets: Weapon · Set I", "Add to sockets: Mercenary · Helmet"; `gearSlotTitle`, an alternative adds ", Alternative 2"), as are the crafting row's Add… ("Add crafting to …"), the slot picker ("Mercenary · Weapon slot") and the Maple Leaves checkbox. Every option of every group is listed (no cap: the groups are listed whole), so scrolling reaches the last rune. A unique / mythical / set item has N from the slot family (`utils/sockets.ts` `slotSocketCap`), except a quiver (its base known through `itemBase`), which has 1, as in the Item Planner. A pasted Item Planner code or link of a jewel in the search (the Item Planner's `pastedJewel`, `item-planner/engine/plannerJewelPicker.ts`, with the slot picker's code check `looksLikeItemCode`; the jewel dialog uses the same function) replaces the groups with one "Pasted code" entry, the jewel's quick name in its quality colour; picking it adds it as a planned jewel in the next free socket (`addSocketJewel`, its affix ids made current with the planner's load action when the editor's planner data is loaded: `currentJewel`). A code that does not read shows the slot picker's error text (`codeErrorText`), another item "This code holds a planned item, not a jewel: only a jewel goes in this socket.", a jewel of a base the socket does not take "This code holds a Jewel; this socket takes a Mythical Jewel." A planned jewel's row shows its socket ("Socket 2"; a runeword's "Jewel socket 2", the Item Planner's wording), its name in its quality colour (magic blue, rare yellow) with the quality and kind in words ("Rare · Jewel"), **Edit** ("Edit the jewel in jewel socket 2") and an icon Remove ("Remove Gloom Eye from jewel socket 2"), its stat lines and problems (as on the build page, below). "Add a jewel…" and Edit open the jewel dialog (`PlannedJewelDialog`: craft a jewel, My items, a pasted code; `openJewelDialog` with the socket's request: its `index`, `initial`, `baseCodes`). The request holds no item: the pick is applied to the item as it is when the user picks (`pickJewel`: replaces the edited socket's jewel, `replaceSocketJewel`, or adds one), so a draft refresh while the dialog is open is kept. The dialog is mounted only while a request is open (`JewelDialogHost`: `usePlannerData()` loads then, a small dialog says "The Item Planner's data is loading." or, on an error, "…could not be loaded." with Retry); on close, focus returns to the socket's Edit button once it holds a jewel, else to Add… The pasted-code error is announced (`role="alert"`), as in the jewel dialog. "Add a jewel…" stays offered while the search reads as a jewel ("jew", "a jewel", "jewels"; `fillerQueryOffers`), and the Custom entry is left out then.
- **Runeword jewel sockets** take "any matching jewel": the recipe rows (`runewords.json`, narrowed to the chosen base; all matched rows without a base) name `jew` or `mjw` for each jewel socket in recipe order, and a planned jewel in jewel socket N should have the base that socket has in a row the other fillers fit (`runewordJewelBases`: the Item Planner's `rowJewelChoices` with the fillers as jewel socket fills, a name counting as a fill of any kind; both bases when the rows are unknown, the recipe is not matched or the bundles did not load). That list is the pasted code's (and the dialog's) `baseCodes`; uniques, mythicals and set items take both bases. A name (a unique jewel, free text) fits any jewel socket. When the planned jewels fit no row socket by socket (the planner's `jewelsFitRow`) the editor and the build page say so under the list (`runewordJewelProblem`: "These jewels fit no recipe of Gold Scarab socket by socket: its jewel sockets take Jewel, Mythical Jewel or Mythical Jewel, Jewel"); the build can still be saved.
- **Caps** (`utils/sockets.ts`): a runeword's free sockets are its jewel sockets only: the largest `jewels` of the matched txt rows (narrowed to the rows the chosen base can hold), else the HTM recipe (`socketsMax - sockets`, or the "(N) Jewels" line), else 0, in which case the filler row is hidden. Uniques, mythicals and set items are capped by slot family:

| Slot                                      | Max fillers |
| ----------------------------------------- | ----------- |
| Weapon, Weapon 2, Shield, Shield 2, Armor | 6           |
| Helmet                                    | 4           |
| Gloves, Boots, Belt                       | 2           |
| Amulet, Ring 1, Ring 2                    | 1           |

**Crafting.** Under the item card (above the note) a "Crafting" row shows a chip per annotation (its rendered title, a corruption or sanctification with its outcome's first line, "Corruption · +1 to All Skills" (`craftChipTitle`), on one truncated line with the full text in the tooltip; × to remove, named with the same text; D-stoning and meld chips also get − / + to change `uses`, 1..99) and an "Add…" picker (`components/CraftsEditor.tsx`), listing every option (no cut) and searchable over kinds (Corruption, Anointment, the forging kind, D-stoning, Gem melding), labels and bonus lines (every typed word must match: "ko rune", "rune fire"; a one-letter word only as a whole word, so "i rune" finds I Rune; a quote still being typed is ignored; `filterPickerGroups`), with groups for the slot item's enhancement target (see "Enhancement target"; the slot family when the item's base is unknown): Corruption and Anointment (the outcomes of its corruption slot and pool, labelled by their first line; hidden once one that fits is set; with one anointment set, "Second anointment · <type>" for the second, see "Second anointment"), one group per forging kind, Skill Forging, All Skills Forging, Stat Forging, Rune Forging and Aura Forging (options with a row for the item: "Ko Rune" with its bonus on the item muted, `forgingBonus`: a wand, staff or orb base gets its own rune forging bonus from crafting.json `subtypes`; hidden once a forging is set), D-stoning and Gem melding (picking one adds `uses: 1`, or increments `uses` if that material + switch item is already there). A chip that does not fit the item shows its reason as a muted line under it (not only in the tooltip). A transformed item offered or holding a second anointment gets the muted line "Whether a transformed item can take its second anointment from a different type's pool than its first is not verified." (`otherTypeSecondAnointment`, the planner's text `OTHER_TYPE_SECOND_ANOINTMENT`). A quiver's row says "Quivers can only be corrupted." (`onlyCorruptionText`), and "Add…" is hidden when there is nothing left to add (a quiver with its corruption). The row shows only for a filled slot and is hidden at 8 annotations. The form loads `crafting.json`, `enhance.json`, `bases.json`, `stashnames.json` and `types.json` once (`hooks/useCraftData.ts`) and passes them down to the slots.

On the detail page the item card is followed by a small box with "Base: …" (resolved from `bases.json`, else the stored name) and "Socketed:" with each filler (a runeword: "Jewel sockets:", each filler with its "Jewel socket N", its fillers being its jewel sockets in the recipe's jewel order, the order a save holds them in; the editor and the Item Planner's socket view of a planned runeword name them the same way); a filler that is a local rune, gem or crystal lists its bonus lines for the slot's bonus column in muted text (`utils/socketFillers.ts`). A planned jewel (`components/PlannedJewelFiller.tsx`, also the editor's jewel rows) shows its name in its quality colour with the quality and kind in words, its own stat lines (`renderPlannedItem` `stats` and `textMods` with the screen's planner data, `PlannedItemContext`: `refHasPlannedItem` counts a ref with a planned jewel, so the bundles load for it) and its problems (`itemProblems`: an outdated affix after an ESR update, a rule it breaks), plus a runeword's jewel-socket line. The lines are listed, not added into the item: unique, set and runeword cards have no totals. Its required level is not shown (fillers show no requirements). While the planner data loads: its quick name (`jewelQuickName`) and a skeleton; when it failed: the quick name and "Jewel details unavailable". The slot header shows a "⬢n" filler count (planned jewels counted).

### Form Layout

All sections visible on one scrollable page (no wizard, no collapsible sections). The form state is one draft per variant (`utils/variantDrafts.ts`: `variantDraftsReducer`, `toVariantDraft` / `fromVariantDraft`, `draftsToBuildData`); only the active variant's editor (`components/VariantEditor.tsx`) is mounted, and all slot pickers share one item scan (`hooks/useEquipmentPickerData.ts` context).

1. **Basic Info** (shared by all variants)
   - Build name (required)
   - Character class (required, dropdown)
   - Description / notes (optional, freetext)

2. **Variants** (`components/VariantToolbar.tsx`, always shown, also with a single "Default" variant): "Everything below belongs to the selected variant. The build name, class and description are shared."
   - A tab per variant (scrolling sideways), an **Add variant** button (disabled at 10) and a "⋯" menu for the active variant: **Move left**, **Move right**, **Delete variant** (disabled with one variant; a confirm dialog says the variant and everything in it is removed when you save).
   - **Variant name** (placeholder "Default" / "Variant N", max 50) and **Variant note** (optional, max 500) of the active variant.
   - **Add variant** (`components/AddVariantDialog.tsx`): a name (suggested "Variant N", the first number no tab uses) and **Start from**: "Copy of <variant>" for any variant (the active one preselected; a deep copy, alternatives and charms included) or **Empty**. The new variant is appended and selected.
   - A tab whose level is invalid gets a red dot; Save is disabled and the footer says "Invalid level in <variant names>".
   - Switching variants is navigation: it never marks the form changed. Every edit inside a variant does.

The sections below are per variant:

3. **Skills** — Freetext area for describing skill allocation, then the level and skill tree block (`components/SkillTreeEditor.tsx`):
   - **Level**: number input (1..`maxLevel` from `skills.json`, 110 as fallback); blank = unset. An out-of-range or non-integer value shows a "1–110" hint and disables Save.
   - **Skill tree**: "Pick a class to allocate skill points." until a class is chosen; a skeleton line while `skills.json` + `skilldetails.json` load; "Skill tree unavailable" if they fail (the freetext still works). With a class: a "N points spent" header (every stored point) and the same tree layout as the detail page (`BuildSkillTrees`, remounted on a class change): the three tab cards of 6 × 3 icon tiles (each title and tab pill shows its points when > 0), side by side from `lg` with a sticky right column, one tab at a time behind pills below that. Tiles carry no buttons: clicking one selects it (ring + prerequisite / unlocked marks, as on the Skills page) and the right column shows its detail card with the point controls right under the header: "− n/20 + Set to 20 0". − is disabled at 0, + at 99 (not at the skill's max level), "Set to 20" sets the skill straight to its max level and "0" clears it; a count above the max level is amber (in the counter and the tile's corner badge). No level or prerequisite rule is enforced. While nothing is selected the column shows "Pick a skill to allocate points." (from `lg`). The controls are disabled while saving. "Reset points" (shown when the class has points) clears this class's points. After a class change, ids outside the new tree raise "N points belong to another class" with a "Clear them" button.
   - Below `lg` the detail card sits under the trees and a tap scrolls to it; at phone width each tab keeps its 3 columns of tiles.
   - The detail card's values per level work as on the detail page (allocated points + "+Skills from gear", synergies from the build's points until changed); they follow the point controls live.

   - **Character stats** (`components/StatsEditor.tsx`, a card right after the skill tree): empty, it says the numbers are shown on the public page and offers **Add stats** (by hand) and **Fill from a save file** (on every variant without stats, a variant added to a build started from a save included): it reads a `.d2s` in the browser (`stash.json`, `charsheet.json`, `itemtext.json` load only then) and fills only that variant's stats (the result lands by the variant draft's key, `setStatsFromSave`: if the variant was moved meanwhile it still lands there, if it was deleted or got stats meanwhile nothing happens), computed for the character's difficulty without buffs; nothing else in the form changes and the file is not uploaded. Filled, it shows the provenance line, on save-derived stats a "Show the character's name" checkbox, "Shown publicly with the build, as entered here", grouped number inputs (Attributes; Life and mana; Resistances with a "Values for" Normal / Nightmare / Hell select; Defense and mitigation; Speeds; Offence; Find; Skills; two columns on a phone, up to four on wide screens), an out-of-range hint under a bad input, "With Frenzy, main hand (from the save)" under the attack rating, "The numbers include buffs", **Clear stats** (asks first when anything is stated) and **Hide stats** / **Show stats**.

4. **Gear** — the player gear (10 slots), the weapon swap (weapon2, shield2) and the mercenary gear (10 slots), in one of two views. A **Compact | Full** switch (`components/GearViewSwitch.tsx`) in the gear header picks the view; it is the same remembered setting as on the build page (`gearView`, compact by default) and only changes the layout, never the build.

   - **Compact** (`components/CompactGearEditor.tsx`): one "Gear" section ("Select a slot, then search uniques, mythicals, runewords, and gemwords — or type a custom name. Each slot can list alternative items."). On the left a paperdoll of icon tiles (`GearDoll`, tiles from `gearDollSlots`, empty tiles selectable) with a **Player | Mercenary** switch and, on the Player doll, a **Set I | Set II** switch (`components/WeaponSetSwitch.tsx`, shared with the build page) that swaps the two hand tiles between weapon / shield and the weapon swap's weapon2 / shield2 (always there, so an empty Set II can be filled). A tile shows the slot's main item and its markers: `+N` alternatives, a hammer for crafts or a note, `⬢N` socket fillers. Clicking a tile (filled or empty) shows that slot in ONE panel (a region labelled by its heading): a heading naming the slot ("Helmet", "Weapon · Set II", "Mercenary · Armor"), then the Full view's slot editor (picker labelled "Main item", base and socket fillers, item card, crafting, note) and the slot's alternatives editor. The panel is remounted per slot, so an expanded alternative row does not carry over.
   - The selection rules (`utils/gearEditorSelection.ts`): the player weapon on Set I first; Player → Mercenary keeps the slot (a Set II hand becomes the mercenary's same hand) and back lands a hand on the shown set; Set I ↔ Set II moves a selected hand to the same hand of the other set and leaves any other selection alone. The selection lives in `BuildForm`, so it stays when switching variants.
   - Layout: the doll column (28rem by default) and the panel (up to 44rem by default) sit side by side when the page container (`@container/page`) is at least `@5xl` (1024 px), with the doll column sticky at the top while a long panel scrolls; below that the doll (at most 28rem) and the panel (at most 44rem) stack, and tapping a tile scrolls the panel up when its top is in the lower part of the screen.
   - Doll splitter (side by side only; hidden when stacked): the shared `PaneSplitter` (see `docs/technical/UI-COMPONENTS.md`) sits in the gap right of the doll column, along its height, and resizes the doll column (`--build-editor-doll-width`). The doll fills its column (`GearDoll fill`), so the tiles grow and shrink with it. The column is kept between 16rem and the smaller of 36rem and half the row; the panel's column is at most 72rem minus the doll, so the two keep the default's total and a narrower doll gives the panel the room it loses. Drag it, ArrowLeft / ArrowRight (1rem; Shift: 4rem), Home / End; double-click resets to 28rem. The width is remembered per browser (`buildEditorDollWidth` in localStorage, rem; a stored value outside 16-36rem is clamped, a corrupt one ignored). While saving the panel's editors are disabled; the tiles stay clickable.
   - **Full**: the three sections stacked as before: **Player Gear** (equipment grid with 10 inline slot pickers, the same grid layout as the detail page; the view switch sits in its header), **Weapon Swap** (2 slots with inline pickers) and **Mercenary Gear** (equipment grid with 10 slots, the same UI as the player gear).

5. **Charms** — Named list. User adds charm entries one at a time (e.g., "Annihilus", "9x Java GCs"). Free-form text per entry. "+ Add charm" button.

6. **Ascendancy** — Dropdown of all 15 available ascendancies (optional). Not filtered by class selection.

7. **Specialization** (`components/SpecializationEditor.tsx`, optional) — a row of buttons: **None** and the four trees (with their icons). With a tree: its summary, "N of 5 perks picked, one per row", **Clear perks**, and the five rows of three perk buttons (icon, title, description). A click picks a perk and replaces the pick of its row; a click on the picked perk removes it. Another tree starts without perks (in game the old tree's perks are unlearned first). An amber line appears when the variant's level gives fewer points than it has perks; nothing is blocked. A skeleton while `specializations.json` loads, "Specializations unavailable" if it fails (the stored value is kept).

**Alternatives** (`components/SlotAlternativesEditor.tsx`): under each filled slot of the three gear sections (Full view) or at the bottom of the selected slot's panel (Compact view), an "Alternatives (n/10)" box with **Add alternative** (needs a main item; disabled at 10). In the Compact view the slot's tile shows the count as `+N`.

- Each alternative is a compact row ("1. Shako" plus a note excerpt) with **Edit**, **Move up**, **Move down**, **Make main** and **Remove**. The stored order is the order of the detail page's popover.
- **Edit** expands one row at a time to the main item's editor stack: slot picker, base and socket fillers, item card preview, crafting, note (max 500). Clearing an alternative's item clears its note and crafts; alternatives left without an item are dropped on save.
- **Make main** swaps the alternative with the main item, notes and crafts included.
- **Clearing the main item promotes the first alternative** that has an item (with its note and crafts); without one the slot empties.

### Save

Single **"Save Build"** button. The build goes live immediately — no draft state. All builds are public. Empty builds (name + class only, no items) are allowed — since there's no draft state, this lets users save placeholders to fill in later.

**Save failure:** If the save request fails (network error, Supabase paused), show an error toast and keep the form open with all data intact. Do not clear or navigate away.

On save, the app automatically:

- Sets `esr_version` to the current ESR version from local IndexedDB metadata (on create)
- Sets `esr_version_updated` to the current ESR version (on edit)
- Captures full item snapshots for all referenced items (unique/mythical/set/runeword/gemword) at the current point in time, in every variant and every alternative
- Packs the drafts into the stored shape (`packVariants`: first variant at the top level, the rest in `variants`) and refuses a build over 1 MiB with an error toast (see the size estimate)

### Expected Scale

~100-200 users, ~10 builds per user. No per-user build limit is enforced. Limits can be added later if needed.

### Editing

- Users can edit their own builds at any time
- Editing updates the existing record in place (no versioning or edit history)
- Item snapshots are refreshed on each edit to reflect the current ESR data
- The form opens on the first variant (`buildFormValuesFromBuild` unpacks the stored variants); variants can be added, renamed, given a note, reordered and deleted, as long as one remains

### Unsaved Changes

Browser `beforeunload` prompt when navigating away from the create/edit form with unsaved data: "You have unsaved changes. Are you sure you want to leave?"

### Deletion

- Users can delete their own builds
- Requires confirmation before deletion

## Validation & Sanitization

### Field Limits

| Field                    | Required         | Min | Max                                              |
| ------------------------ | ---------------- | --- | ------------------------------------------------ |
| Build name               | Yes              | 1   | 100 characters                                   |
| Description              | No               | —   | 2000 characters                                  |
| Skills freetext          | No               | —   | 2000 characters                                  |
| Level                    | No               | 1   | 110 (integer)                                    |
| Skill points (per skill) | No               | 1   | 99 (integer; at most 60 skills, ids ≤ 100 chars) |
| Charm entry              | Yes (per entry)  | 1   | 100 characters                                   |
| Variants per build       | Yes (at least 1) | 1   | 10                                               |
| Variant name             | No               | —   | 50 characters (blank → "Default" / "Variant N")  |
| Variant note             | No               | —   | 500 characters                                   |
| Character stats          | No               | —   | known keys; integers in a range per stat         |
| Alternatives per slot    | No               | —   | 10                                               |
| Item / alternative note  | No               | —   | 500 characters                                   |
| `build_data` size        | —                | —   | 1 MiB app (`JSON.stringify` bytes), 2 MiB DB     |
| Display name             | Yes              | 1   | 50 characters                                    |

Item refs are validated by `isItemRef` / `sanitizeItemRef` (`buildData.ts`); a malformed ref is dropped, a malformed optional author choice only drops that choice. A `planned` ref needs a `name` of 1–100 characters (trimmed) and an `item` that `asPlannedItem` accepts (version 1, a base code, `magic` / `rare`, item level 1–99, at most 8 affixes with rolls in range, sockets 0–6, socket fillers and planned jewels at most the sockets, a name on rares only, a jewel without what only gear has); anything else drops the whole ref. It is rebuilt with only `type`, `name`, `item`, and the item without `crafts`. A runeword's `magicBase` follows the same item rules, must be magic and on the chosen `base`, and is dropped alone when it is not. A planned jewel in the `socketed` of a unique, mythical, set or runeword ref is checked by `asPlannedJewel` (the same item rules on a jewel base, without what only gear has) and dropped alone when malformed.

### Display Name Validation

- Any characters allowed (including Unicode)
- Leading and trailing whitespace is trimmed
- Whitespace-only names are rejected
- Max 50 characters
- Paired with a 4-digit discriminator (1000-9999) — `UNIQUE(display_name, discriminator)` prevents true duplicates

### Text Handling

- **Plain text only** — no markdown, no HTML in any freetext field
- React escapes HTML by default in JSX — do not use `dangerouslySetInnerHTML` for any user-generated content
- No profanity filter for v1

### Rate Limiting

No custom rate limiting for v1:

- Supabase built-in API rate limiting (~100 req/s per IP) is sufficient
- `UNIQUE(build_id, user_id)` constraint prevents double-liking
- Auth endpoints have Supabase built-in rate limits (email send limits, OAuth is naturally rate-limited by the redirect flow)
- UI friction (filling out the full build form) naturally limits build creation rate
- Can add database-level rate limiting later if needed

## Build URL Format

Build URLs use the Supabase UUID directly: `/build/a1b2c3d4-e5f6-7890-...`

No short IDs or slugs for v1. UUIDs are functional and avoid uniqueness issues.

## ESR Version Tracking

Each ESR patch can change item balance. Builds store the ESR version they were created on so users can tell if a build might be affected by balance changes.

### How It Works

- **On build creation**: The app reads the current ESR version from its local IndexedDB metadata (already stored as `esrVersion`) and saves it in the `esr_version` column. This is automatic — no user input.
- **On build edit**: The `esr_version_updated` column is set to the current ESR version at the time of the edit. The original `esr_version` never changes. Item snapshots are refreshed to reflect the current ESR data.
- **Never edited**: If a build has never been edited, `esr_version_updated` is null.

### Display on Build Card

Every build card on the listing shows an **ESR version badge** (e.g., "ESR 3.9.07"). If the build's version differs from the viewer's current ESR version, the badge is visually distinct (e.g., different color or warning style) to signal the build may be outdated.

### Display on Build Detail Page

- Always show the original ESR version the build was created on
- If the build was edited on a different version, also show the updated version (e.g., "Created on ESR 3.9.06, updated on ESR 3.9.07")
- If the build's version (the updated version when there is one, else the created one) differs from the viewer's current ESR version, the ESR badge in the header line reads "ESR 3.9.06 → 3.9.07" (the build's version, an arrow, the viewer's) with an amber outline, a `title` and screen reader text "This build is for ESR 3.9.06, you are on 3.9.07", followed by a small "Patch notes →" link to `/patch-notes`. When the versions match, the badge is just "ESR 3.9.07" and there is no link
- Individual item slots show version diff badges when snapshot data differs from current data (see "ESR Version Diff on Items" above)

## Author Profile Page (`/user/:userId`)

- Displays the author's display name with discriminator (e.g., "RuneMaster#4316") and avatar (if available from Discord)
- Lists all their builds (same card format as the builds listing screen)
- Accessible by clicking an author name anywhere in the app (build cards, build detail page)

### Profile Editing (owner only)

When viewing your own profile, an **"Edit Profile"** button is shown:

- Change display name (within validation limits) — generates a new discriminator
- Account deletion link (navigates to the account deletion flow)

## UI Components

The project uses **shadcn/ui** patterns (Radix UI primitives + Tailwind CSS + CVA). Existing components live in `src/components/ui/`.

### Existing Components Reused

| Component      | Used For                                                            |
| -------------- | ------------------------------------------------------------------- |
| **Button**     | Create Build, Save, Delete, Sign In, Like, nav actions              |
| **Badge**      | Class badge on build cards, like count, version diff warning badges |
| **Card**       | Build cards on listing, equipment slot cards (mobile)               |
| **Dialog**     | Delete build confirmation, account deletion                         |
| **Input**      | Build name, search on listing                                       |
| **Label**      | Form field labels on create form                                    |
| **Popover**    | Auth prompts (sign-in to like/create), help buttons                 |
| **Sheet**      | Mobile nav (add Builds link + auth items to existing)               |
| **Textarea**   | Build description, skills freetext                                  |
| **Spinner**    | Loading states                                                      |
| **InputGroup** | Search input on builds listing                                      |

### New Components to Add

#### Critical (required for core feature)

**DropdownMenu** — signed-in user menu in header

- Contains: My Builds, Profile, Sign Out
- Radix: `@radix-ui/react-dropdown-menu`
- Install: `npx shadcn@latest add dropdown-menu`

**Avatar** — user avatar display

- Used in: header user button, build cards (author), build detail, author profile page
- Radix: `@radix-ui/react-avatar`
- Install: `npx shadcn@latest add avatar`

**Select** — dropdown selects

- Used for: class filter on listing, sort dropdown, class picker on create form, ascendancy picker
- Radix: `@radix-ui/react-select`
- Install: `npx shadcn@latest add select`

**Command (Combobox)** — inline autocomplete item picker

- Used for: equipment slot pickers on create/edit form. Searches local item database (uniques, mythical uniques, runewords, and gemwords) with freetext fallback for custom item names. The form's gear help reads: "Search uniques, mythicals, set items, runewords and gemwords, type a custom name, craft a magic or rare item, or paste an item code from the Item Planner. Each slot can list alternative items."

- Dependencies: `cmdk` + existing Popover (combined into "Combobox" pattern per shadcn/ui docs)
- Install: `npx shadcn@latest add command`
- Note: Most complex new component. Each equipment slot in the grid becomes a Popover+Command combobox.

#### Important (loading/feedback UX)

**Skeleton** — loading placeholder

- Used for: build card skeletons while loading, build detail skeleton while fetching
- Dependencies: none (pure Tailwind animation)
- Install: `npx shadcn@latest add skeleton`

**Sonner (Toast)** — feedback notifications

- Used for: build saved, build deleted, like toggled, errors, "link copied"
- Dependencies: `sonner`
- Install: `npx shadcn@latest add sonner`

#### Nice-to-have

**Tooltip** — hover hints

- Used for: equipment slot labels in grid, short hints, version diff badge details
- Radix: `@radix-ui/react-tooltip`
- Install: `npx shadcn@latest add tooltip`
- Note: Could use existing Popover instead, but Tooltip is more appropriate for hover-only hints.

### Components NOT Needed

| Component     | Why                                    |
| ------------- | -------------------------------------- |
| Tabs          | Builds listing uses a toggle, not tabs |
| Switch/Toggle | "My Builds" can use a Button toggle    |
| Separator     | Tailwind border utilities suffice      |
| ScrollArea    | Native scrolling is fine               |
| Alert         | Warning banners use simple styled divs |

### New Dependencies

```
# Backend
@supabase/supabase-js

# Radix UI primitives (new)
@radix-ui/react-dropdown-menu
@radix-ui/react-avatar
@radix-ui/react-select
@radix-ui/react-tooltip          (optional)

# Third-party UI
cmdk                             (Command/Combobox autocomplete)
sonner                           (toast notifications)
```

### Component-to-Feature Map

| Feature Area                | Existing                                 | New                  |
| --------------------------- | ---------------------------------------- | -------------------- |
| Header (signed out)         | Button, Sheet                            | —                    |
| Header (signed in)          | Button, Sheet                            | DropdownMenu, Avatar |
| Auth prompts                | Popover                                  | Tooltip (optional)   |
| Builds listing              | Card, Badge, InputGroup, Button, Spinner | Select, Skeleton     |
| Build card                  | Card, Badge, Button                      | Avatar               |
| Build detail (gear grid)    | Card, Badge                              | Tooltip              |
| Build detail (interactions) | Button, Popover, Dialog                  | Sonner               |
| Build detail (version diff) | Badge                                    | Tooltip              |
| Build create/edit form      | Input, Textarea, Label, Button           | Select, Command      |
| Author profile              | Card, Badge                              | Avatar               |

## Integration into Existing App

### What Changes

- Add dependencies (see New Dependencies above)
- Initialize Supabase client singleton (`src/core/supabase/client.ts`) with env vars
- Add auth state management (Redux slice + saga watching `onAuthStateChange`)
- Add builds state management (Redux slice + saga for listing/CRUD/pagination)
- Add new shadcn/ui components (DropdownMenu, Avatar, Select, Command, Skeleton, Sonner, Tooltip)
- Add new routes/views: builds listing, build detail, build creator, author profiles
- Add like/unlike functionality on shared builds
- Add post-registration consent gate for privacy policy acceptance
- Add account deletion flow (Edge Function or `security definer` RPC)

### What Stays the Same

- All existing item/runeword browsing, filtering, and search remains fully client-side
- The app remains a static SPA — no server-side rendering needed
- Hosting can remain on any static host (Vercel, Netlify, Cloudflare Pages — all free)
- Supabase only gets involved when a user interacts with the build sharing feature
- The builds feature is **online-only** — the rest of the app remains offline-capable with cached data

## Supabase Client Initialization

The Supabase client is a singleton initialized in `src/core/supabase/client.ts`. It reads the Vite environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and exports a single `supabase` instance used throughout the app.

**Graceful degradation:** If the Supabase env vars are not set (e.g., a contributor running the app without Supabase), the builds feature is hidden entirely (no "Builds" nav item, no "Sign In" button). The rest of the app (runewords, socketables, uniques, mythicals, ascendancies) works normally. This is checked once at startup and stored in Redux.

## Supabase Setup

See **[SUPABASE-SETUP.md](./SUPABASE-SETUP.md)** for the complete step-by-step setup guide covering both PROD and DEV environments.

## Error & Loading States

- **Supabase unreachable**: Show a non-blocking warning banner on the builds screen: "Builds are temporarily unavailable." The rest of the app (runewords, socketables, uniques) continues to work normally since it uses local data.
- **Supabase resuming from pause**: First load after inactivity may take 1-2 minutes. Show a loading state with skeleton cards. Once resumed, everything works normally.
- **Loading builds**: Show skeleton cards while builds are being fetched.
- **Build not found**: Show a "Build not found" message on `/build/:buildId` if the build ID doesn't exist or has been deleted.
- **Offline**: The builds feature requires an active internet connection. When offline, the builds nav item can show a subtle indicator that it's unavailable. The rest of the app remains fully functional with cached data.

## Account Deletion

Users must be able to fully delete their account and all associated data. This is both a GDPR requirement (right to erasure) and good practice.

### Flow

1. User navigates to account settings and clicks "Delete my account"
2. A confirmation modal appears with a clear warning: "This will permanently delete your account, all your builds, and your likes. This action cannot be undone."
3. User must confirm the deletion (e.g., type their display name or click a final "Yes, delete everything" button)
4. On confirmation, the app calls a Supabase Edge Function or `security definer` RPC that:
   - Deletes the `profiles` row (cascades to `builds` and `likes` via `ON DELETE CASCADE`)
   - Deletes the `auth.users` record via Supabase Admin API
5. User is signed out and redirected to the home page

### Implementation Note

Deleting from `auth.users` requires the Supabase service role key, which must never be exposed client-side. Use a Supabase Edge Function or a `security definer` database function to handle this. The cascade from `profiles` to `builds` and `likes` is handled automatically by `ON DELETE CASCADE` foreign keys — no manual deletion of those tables is needed.

Account deletion is **required for v1 launch** (GDPR right to erasure).

## Privacy Policy

The app includes a Privacy Policy (`PRIVACY_POLICY.md`) that is:

- Linked in the app footer/settings page and accessible at all times
- Shown and must be accepted (via unchecked checkbox) during the post-registration consent gate flow
- Hosted in the GitHub repository alongside the source code
- Written in plain language, no legalese

### What the Privacy Policy Covers

- What data is collected (email or Discord ID, display name, build data, likes)
- Why it is collected (to provide the build sharing feature)
- Where it is stored (Supabase, region specified)
- What is publicly visible (display name with discriminator and public builds only — never email)
- Third-party processors (Supabase, Discord for OAuth, Cloudflare for anonymous traffic analytics)
- User rights under GDPR (access, export, deletion)
- How to request data access/export/deletion (account settings + contact email)
- Data retention policy (data kept until account deletion)
- Anonymous, cookieless traffic analytics via Cloudflare Web Analytics (no personal data, no cross-site tracking, no fingerprinting); no ads, no data selling

### Data Export

Data export for GDPR compliance is handled manually by a developer for v1. No in-app export feature. Users can request an export via the contact email listed in the privacy policy.

## Environments

### Dual Supabase Projects

Two separate Supabase projects are used:

| Environment | Purpose                 | Users                          |
| ----------- | ----------------------- | ------------------------------ |
| **PROD**    | Published to real users | Real community members         |
| **DEV**     | Development and testing | Solo developer + test accounts |

Both environments have identical schema, Discord OAuth, and email magic link configured. Each has its own Discord app in the Discord Developer Portal (separate Client ID/Secret and redirect URLs).

### Vite Environment Variable Switching

Vite natively loads different `.env` files based on the mode:

- `npm run dev` → loads `.env.development` (DEV Supabase)
- `npm run build` → loads `.env.production` (PROD Supabase)

No manual switching needed — it's automatic.

**Environment files (committed to repo):**

`.env.development`:

```
VITE_SUPABASE_URL=https://xxx-dev.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...dev
```

`.env.production`:

```
VITE_SUPABASE_URL=https://xxx-prod.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...prod
```

Anon keys are safe to commit — they're public by design (exposed in the browser bundle). Row Level Security handles authorization.

**Secret file (gitignored via `*.local` pattern):**

`.env.local`:

```
# Only used by the seed script — never exposed to the browser
DEV_SUPABASE_URL=https://xxx-dev.supabase.co
DEV_SUPABASE_SERVICE_ROLE_KEY=eyJ...secret
PROD_SUPABASE_URL=https://xxx-prod.supabase.co
PROD_SUPABASE_ANON_KEY=eyJ...prod
```

### SQL Migrations

Database schema changes are tracked as numbered SQL migration files in the repository:

```
supabase/migrations/
├── 001_initial_schema.sql    # Tables, triggers, RLS, functions
├── 002_xxx.sql               # Future changes
└── ...
```

Migrations are applied manually via the Supabase SQL editor to both PROD and DEV. The initial migration (`001`) contains all table creation, triggers, RLS policies, and functions from this document.

When a new feature requires schema changes, a new numbered migration file is added. Apply to DEV first, test, then apply to PROD before deploying the corresponding code.

### PROD → DEV Data Seeding

A local Node.js script (`scripts/seed-dev-from-prod.ts`) copies real build data from PROD to DEV for realistic testing:

1. Reads all builds from PROD (public SELECT via anon key — no service key needed)
2. Wipes existing DEV data (clean slate)
3. Creates test users in DEV via Supabase Admin API (service role key):
   - Uses test email addresses: `testuser1@example.com`, `testuser2@example.com`, etc.
   - Each gets a profile with a generated display name + discriminator
4. Copies builds into DEV, randomly assigning them to test users
5. Generates random likes across test users for realistic like counts

Run manually: `npx tsx scripts/seed-dev-from-prod.ts`

Requires `.env.local` with DEV service role key (see above). The service role key bypasses RLS and allows creating users via the Admin API.

### Testing & Release Strategy

- **DEV environment** for all development and testing
- **Manual testing**: Build and test features against DEV Supabase with test accounts
- **Beta release**: The builds menu item is hidden initially behind a feature check. Enable for internal testing on PROD, then release as an experimental/beta feature
- **User expectations**: Users are informed the feature is in beta — expect possible bugs
- **Iterative refinement**: UI polish, edge cases, and additional features (comments, tags, etc.) come after the core feature is stable

## Development Notes (changes during implementation)

These were decided or discovered while building the feature, amending the original design:

- **Gemwords added as a fifth item type.** Gemwords were introduced to the app after this spec was first written, so they are included everywhere runewords are (build_data reference type, autocomplete group, snapshot). See the gemword sections above.
- **PostgREST embed needs a FK hint.** Because `likes` references both `builds` and `profiles`, PostgREST finds two `builds`↔`profiles` relationships and a bare `profiles(...)` embed errors with PGRST201. All build queries embed the author as `profiles!builds_user_id_fkey(...)`.
- **Bad build ids resolve to "not found".** `build.id` is a `uuid`; a malformed id in a URL makes PostgREST error on the cast rather than return zero rows. The detail fetch validates the id is a UUID first and shows "Build not found" for malformed (and valid-but-missing) ids.
- **Unsaved-changes guard covers in-app navigation too.** Beyond the `beforeunload` prompt, the create/edit form uses React Router's `useBlocker` to confirm before client-side navigation (nav links, back button). The blocker reads its enabled flag from a ref so a post-save programmatic navigate is not blocked.
- **Incremental build of the create form.** The create form shipped first as basic info (name/description/class — empty builds are allowed per spec), then the equipment editor was layered on slot by slot. Empty/partial `build_data` is valid.
- **Supabase SDK is lazily loaded.** A lightweight `config` module exposes `isSupabaseConfigured` for the eager app shell; the SDK client lives in a separate module imported only by the (lazy) auth/builds sagas, keeping `@supabase/supabase-js` out of the main bundle.
- **Consent gate keeps the trigger-assigned discriminator.** The display-name-change discriminator regeneration (with collision retry) is implemented as part of profile editing, not the consent gate.
- **Discriminator regeneration is client-side.** Renaming via the profile-edit dialog generates a fresh random discriminator (1000–9999) in the auth saga and retries on the `(display_name, discriminator)` unique violation (PostgREST code `23505`), up to 10 attempts before surfacing an error. No extra DB function/migration is needed — the existing per-row UPDATE policy covers it.
- **Author profile page reuses the builds list machinery.** `/user/:userId` reads the public `profiles` row (UUID-guarded like build ids) plus that author's builds via the same list column select + author embed and keyset cursor (newest-first only — no sort toggle), with infinite scroll. A builds-query failure is shown on the builds section (with Retry), not as a profile failure. Its state lives alongside the builds slice (`authorProfile` + `authorBuilds`), separate from the main listing state. After an owner rename, the page refetches so the header and cards reflect the new tag.
- **Profile editing scope.** The "Edit Profile" dialog currently changes the display name only (avatar comes from Discord; magic-link users keep the initials fallback). The account-deletion link described for this dialog ships with the account-deletion phase.
- **Per-item ESR diff badges.** On the detail page each item's stored snapshot is re-resolved against the viewer's current local data (`utils/itemDiff.ts`: `resolveCurrentRef` + an order-independent `deepEqual` so Postgres jsonb key reordering isn't a false diff). Item stats are shown from **current** data; a changed item gets an amber "Stats updated" toggle that reveals the snapshot saved with the build, and an item missing from local data falls back to the saved snapshot with a "may no longer exist in the current ESR version" note. Diffs are computed via `useLiveQuery` (so they react to local data loading) and only surfaced once `esrVersion` is present, to avoid flagging everything as missing before local data finishes loading. `refreshBuildData` now shares `resolveCurrentRef`.
- **Reused the rich browse-page item cards.** Equipped items render with the same `HtmUniqueItemCard` / `MythicalUniqueCard` / `RunewordCard` / `GemwordCard` (colours, affixes, rune/gem badges, socketable bonuses) used on the browse pages — same pattern as `AscendancyCard`. Those cards need the full local-DB record (far more than the saved snapshot), so `utils/resolveItem.ts` resolves each slot's ref against current local data and a new `BuildItemCard` renders the matching card via `useLiveQuery`; it falls back to the saved-snapshot text (`ItemRefDisplay`) for freetext, items missing from the current ESR data, or while data loads. Used on the detail page (read-only) and as the live preview under each picker in the create/edit form. The per-item version-diff badge and "saved snapshot" reveal are kept on top of the rich card. The four cards are now exported from their feature barrels (plus `useGemBonusMap`).
- **JSON export on the detail page.** Any viewer can download a build as a raw `.json` via an "Export" button that opens a modal (explains it's a plain snapshot for safekeeping, not an import format) with Download/Close. The file wraps the full build record under a small provenance header (`exportedAt`, app name, source URL); filename is a slug of the name + short id (`utils/buildExport.ts`, client-side Blob download — no backend). Re-import is out of scope.
- **Per-item crafting/corruption notes.** ESR items are heavily modifiable (rune-forging, D-Stone crafting, beneficial corruption), so each equipped slot (Player Gear, Weapon Swap, Mercenary) has an optional free-text note (max 500 chars) shown under the item — e.g. "D-Stone until very fast attack speed". Stored in `build_data` as per-slot maps parallel to the item maps (`itemNotes`/`weaponSwapNotes`/`mercenaryNotes`), so notes survive the on-edit snapshot refresh and persist when the item in a slot is swapped; emptying a slot clears its note. No migration (lives in the JSONB). Editable textarea in the form (under the slot's item), read-only block on the detail page.
- **Liked indicator on build cards.** Cards show a filled heart (in the same muted color as the count, via `fill-current`) when the signed-in viewer has liked that build, so the listing and author-profile pages reveal which builds you've liked. After each page loads, the saga runs one `likes` query (`select('build_id').eq('user_id', viewer).in('build_id', pageIds)`) and stores the matches in the slice (`likedBuildIds` for the main list, `authorLikedBuildIds` for profiles; replaced on a fresh fetch, unioned on load-more). Display-only — liking still happens on the detail page; the lists self-refresh on mount so the state stays current.
- **Account deletion is manual for now.** Automated erasure (Edge Function / `security definer` RPC) is not built yet. The Edit Profile dialog has a "Delete account" link that opens an info view explaining automatic deletion isn't available and linking to a GitHub issue (`/issues/new`) so the developer can erase the account (profile + builds + likes via the existing `ON DELETE CASCADE`) manually. The automated flow and the privacy policy's "right to erasure" wording (which still describes immediate self-service deletion) are reconciled in a later phase.
- **Privacy policy location.** `PRIVACY_POLICY.md` now lives at the repo root (moved from `builds-feature-docs/`); the consent gate links to it on the default branch (`.../blob/master/PRIVACY_POLICY.md`), which resolves once this branch merges to `master`.
- **Write-access hardening (migration 003).** RLS restricts which rows a client may write, but not which columns. `003_harden_write_access.sql` adds column-scoped INSERT/UPDATE grants so clients cannot write trigger-managed/immutable columns (`builds.likes_count`/`created_at`/`id`/`user_id`/`esr_version`; `profiles.avatar_url`/timestamps), and clamps the OAuth-derived `display_name` in `handle_new_user()` to the 1–50 char constraint. GDPR consent stays client-side-enforced by design (the consent gate), not in RLS.
- **Set items as a sixth item type.** Once the `sets.json` game-data bundle existed (Sets page), set items became pickable (`SetItemRef`, see the item reference types above). Unlike the other types they resolve from a fetched static bundle rather than IndexedDB, so `utils/setItems.ts` wraps the load for Dexie `liveQuery` queriers, and a failed load keeps the stored ref (diff `unchanged`, refresh keeps the snapshot) instead of reporting the item as missing. Rich cards come from `SetItemBuildCard`; the per-section "Set bonuses" block comes from `utils/setBonuses.ts` + `SetBonusesBlock`.
- **Build variants and alternative items.** A build holds up to 10 variants and each slot up to 10 alternatives (see "Variants" and "Alternative items" above). The stored shape keeps the first variant and the main items where they always were, so old clients render the first variant with its main items and no existing row changes. Migration 006 adds the 2 MiB / JSON-object checks on `build_data` behind the app's 1 MiB save cap. The detail page's alternative swap is view only. The build list cards show no variant count (the list query skips `build_data`, and a badge would need a generated column).
- **Character stats per variant.** Optional `stats` (see "Character stats" above): computed from a save, then editable, or typed by hand. No migration (owner preference: the jsonb column takes it). A tab opened before the stats deploy ignores the block when viewing; if it edits and saves a build that has stats, its `asVariantData` drops `stats` (it rebuilds from known keys only), so the stats are lost. Same accepted risk as variants below: narrow window, the `vite:preloadError` reload moves a stale tab forward, and the release notes ask to reload open tabs before editing builds.
- **Accepted stale-client risk.** A tab opened before the variants deploy still runs the old form. If it saves a build that already has variants or alternatives, the old `asBuildData` drops `variants` and the alternative maps: the first variant with its main items, notes and crafts survives, the rest is lost. With ~20 users and manual deploys the window is narrow, and the `vite:preloadError` auto-reload (`src/main.tsx`) moves a stale tab forward once it loads a new chunk, so there is no code mitigation (a DB trigger refusing to drop `variants` would be over-engineering); the release notes ask to reload open tabs before editing builds. Creating a build from a stale tab is unaffected.

## Out of Scope (For Now)

Build variants (above) are alternative setups of one build, not edit history: editing still overwrites the build in place, and "Build versioning / edit history" below stays out of scope.

- Comments on builds
- Build versioning / edit history
- Build import (JSON export shipped — see Implementation Notes)
- User following / social features
- Build categories or tags
- Admin moderation dashboard
- Skill point budget / prerequisite / level enforcement in the skill tree (owner decision: points are only counted)
- Build templates or presets
- Build comparison (side-by-side)
- Build duplication / "use as template"
- Private or draft builds
- Ascendancy-based filtering on the builds listing
- Inline rune bonus breakdown on build detail (only runeword-level bonuses shown)
- Dynamic OG tags / social media link previews for build URLs
- Markdown or rich text formatting in freetext fields
- Profanity filter / content moderation
- Short/vanity URLs for builds (using UUID is fine for v1)
- In-app data export (handled manually by developer for v1)
- Custom rate limiting (Supabase defaults suffice for v1)
