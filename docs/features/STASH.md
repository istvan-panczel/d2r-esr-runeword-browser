# My Stash

The player uploads their ESR shared stash file and the app reads it in the browser. The first page is **Ancient
Coupons**: the coupons the stash holds, the unique each makes, how many are needed, the Wild Card alternative and where
every coupon lies. **All Items** ([STASH-ITEMS.md](./STASH-ITEMS.md)) lists every item on the stash pages. Character saves
(`.d2s`) have a page of their own since 2026-11, **My Character** at `/character` ([CHARACTER-SAVE.md](./CHARACTER-SAVE.md#my-character-page));
the overview links it and `/stash/character` redirects there.
More stash pages can be added on the same upload (see "Adding a stash page").

Code: `src/features/stash/` (`parser/`, `db/`, `engine/`, `hooks/`, `components/`, `screens/`). Data: `stash.json`
([GAME-DATA.md → Stash](./GAME-DATA.md#stash)).

## Privacy

- The file is read with `File.arrayBuffer()` and parsed on the page. It is never sent anywhere: no request carries it,
  and the parser needs only the static `stash.json`.
- The last file that parsed is remembered in this browser only (IndexedDB `d2r-esr-stash`, see "Storage"), so the page
  works on the next visit without a new upload. **Clear** deletes it; the upload card and the file bar say so.
- My Character's saves are handled the same way, in their own database (`d2r-esr-character`, one record per character, with
  their own Remove and Clear all).
- The parse error details shown to the user (section, item index, item code, bit offsets) contain no item data, so they
  can be pasted into a bug report.

## Routes

| Route              | Screen               | Contents                                                                                              |
| ------------------ | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `/stash`           | `StashLayout`        | Title, loads `stash.json`, shared upload state (the header's page row links the pages)                |
| `/stash` (index)   | `StashHomeScreen`    | The upload card (or the loaded file bar), then the stash pages with a one-line summary each           |
| `/stash/coupons`   | `StashCouponsScreen` | The Ancient Coupons table; the upload card in its place until a file is loaded                        |
| `/stash/items`     | `StashItemsScreen`   | All Items: every item on the stash pages ([STASH-ITEMS.md](./STASH-ITEMS.md))                         |
| `/stash/character` | (redirect)           | To `/character`, My Character's own page ([CHARACTER-SAVE.md](./CHARACTER-SAVE.md#my-character-page)) |

Header: the **My Data** group (`navConfig.ts`): My Character (`/character`), then Stash Overview (`/stash`, `exact`, so it is
not highlighted on its sub-pages), Ancient Coupons and All Items. `/stash` is a static-bundle route (`staticBundleRoutes.ts`): it renders without
waiting for the HTM data sync.

## Upload

- **File picker** (`StashFileButton`, `accept=".d2i"`) and **drag and drop** (`useFileDrop`) on the upload card and on
  the loaded file's bar ("Upload newer file").
- **Where the file is**: `%USERPROFILE%\Saved Games\Diablo II Resurrected\mods\Eastern_Sun_Resurrected\ModernSharedStashSoftCoreV2.d2i`
  (with a copy button for the folder, to paste into the Explorer address bar). HardCore uses the HardCore stash file
  next to it. The old `SharedStashSoftCoreV2.d2i` (pre-3.2) is not supported.
- **Errors** (`StashLoadErrorPanel`; a failed upload never replaces the stash loaded before it):
  - wrong file type: not a `.d2i` (a `.d2s` character save is named as such) or larger than 16 MB; not read at all;
  - unsupported: no `0xAA55AA55` section header, the legacy stash (save version below 100), a retail D2R stash, an
    unknown D2RLoader format revision (`UnsupportedStashError.reason`; the message names the revisions the page reads,
    5 and 6);
  - parse error (`StashParseError`): the message plus a **Details** block with the section (and its page / tab), the
    item's place in the section list, the socket path, the item code when it was read and the bit offsets (a section
    too short for its item list or Chronicle header is one too, not a generic error);
  - a remembered file that no longer parses (e.g. after a parser change), or an IndexedDB read failure, shows the same
    panel above the upload card, with **Forget stored file** (the file bar's Clear exists only for a loaded stash);
  - the browser refusing IndexedDB (private window): the stash still loads, with a "Not remembered" notice.
- The file bar shows the file name, when the game last saved it (`File.lastModified`), when it was uploaded, and how
  many pages hold items.

## Storage

`db/stashDb.ts`: a Dexie database of its own, `d2r-esr-stash`, table `files`, one record `key: 'last'` with the raw
bytes (`ArrayBuffer`), `name`, `size`, `lastModified` and `uploadedAt`.

- Not the app's `d2r-esr-runeword-browser` database: that one is a cache of the remote HTM data, cleared on every
  data sync and deleted when Dexie cannot upgrade it.
- The **raw bytes** are stored rather than the parse result: the file is small (~220 KB with 32 pages in use), parsing
  it takes ~5–10 ms, and a parser fix or a new `stash.json` (an ESR update) then applies to the remembered file without
  a re-upload or a migration of a stored parse shape. The parsed result would be several times larger.

## Shared state (for every stash page)

`StashLayout` loads `stash.json` (`useGameData`) and renders `StashProvider` around the child routes, so the upload
survives moving between the pages. `useStash()` (`hooks/useStash.ts`) gives:

- `state`: `loading` (reading IndexedDB) / `empty` / `ready` (`file` meta + parsed `stash: StashFile`) / `error`
  (`StashLoadError`, plus the file meta when a remembered file failed);
- `bundle` (`stash.json`), `busy`, `uploadError`, `storageWarning`;
- `upload(file)`, `clear()`, `dismissUploadError()`.

`StashGate` renders the frame of a stash page: the spinner, the error panels, the upload card until a stash is loaded,
then the file bar and `children(stash, file)`.

### Adding a stash page

1. A screen under `screens/` that renders `<StashGate>{(stash) => …}</StashGate>`; its logic in `engine/` (pure,
   tested against a hand-built `StashFile` and, skipped without it, the fixture). Build on the shared engine
   (`catalog.ts`, `describeItem.ts`, `walk.ts`, `locations.ts`, `search.ts`, `urlState.ts`), the shared UI in
   `components/shared/` and the hooks `useStashTypes` / `useUrlState`; test helpers in `testing/` (`makeItem`,
   `makeStash`, `makeBundle`, `describeWithFixture`). See [STASH-ITEMS.md → Engine](./STASH-ITEMS.md#engine-shared-srcfeaturesstashengine).
2. A route child of `stash` in `src/core/router/index.tsx`, an entry in `screens/stashPages.ts` (overview
   card) and in the My Data nav group.

## Ancient Coupons page

`engine/coupons.ts` (`collectCoupons`) walks every stash section's items (`walkStashItems` with `tabs: 'all'`: pages and
the materials tab; socketed items are never coupons) and groups the ones whose code is a `stash.json` coupon. A page item counts 1 (stackable codes such
as the Wild Card carry `stackSize` 0 on a page); a materials-tab stack counts its `stackSize`. Since ESR 3.4 every coupon
is such a stackable code and the three coupon tabs (Normal, Exceptional, Elite Coupons) are stacks of that same materials
section (see "File format"), so they are counted with no change to the page; their location reads "Materials tab" too.
Rows exist only for codes the stash holds at least one of; the Wild Card (`99j`) is counted for
the summary, and the blank coupons (`96j`–`98j`, no recipe) are left out.

Per row (`CouponTable`):

| Column          | Contents                                                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unique          | icon (the unique's art from `icons.json`; coupons have no art of their own), link to `/uniques?name=<name>`, copy-name button; under it the base and its item type ("Sash · Belt") |
| Status          | Ready (have ≥ need), Ready with Wild Cards, 1 short, or — (`status`: `ready` / `wildcards` / `almost` / `other`)                                                                   |
| Have / need     | "2 / 3"; with have ≥ need also "2 crafts, 1 left over"                                                                                                                             |
| With Wild Cards | the alternative recipe, "2 + 1 Wild Card" (coupons + Wild Cards); a `suspect` recipe gets a "looks broken" warning                                                                 |
| Coupon          | the coupon's display name and code                                                                                                                                                 |
| Tier            | the shared `TierBadge` of the coupon type's base tier (`couponTiers[].tier`, from the bases' tier families; the itemtypes name as text without one)                                |
| Where           | every location, "Page N · row R, col C" (1-based: page = section + 1, row = y + 1, col = x + 1); just "Materials tab" there                                                        |

- **Need** comes from the data (`qty` of the coupon-only recipe, 3 for every ESR 3.3 coupon), never a constant.
- **Crafts** = ⌊have / need⌋. **Ready with Wild Cards**: no craft with coupons alone, but have ≥ the alternative's
  coupons and the stash has at least its Wild Cards, and the recipe is not `suspect` (stash.json flags a row whose
  `numinputs` differs from its item count: none in ESR 3.3, 3.2.24's `06j`). Each row is judged on its own; rows marked this way
  share the same Wild Cards.
- **Materials tab**: its items have no grid cell, so only the tab is shown. Their x / y spell the stack count for the
  gems, currency and runes tabs (x + 16 · y equals `stackSize` on every such stack of both current fixtures; an older
  fixture had it 1–9 lower on 24 of 253 stacks), and are x 15, y 0 on every stack of the three coupon tabs, whatever
  its size. The count is always `stackSize`.
- **Summary**: kinds of coupon owned, coupons in total, uniques craftable now (with the craft total), Wild Cards owned
  (with their locations), and the Wild Card recipe per tier from the data ("8 Normal, 4 Exceptional or 2 Elite coupons
  of any kind").
- **Copy**: copies the unique's display name, for the in-game shared stash search.

Filters (always open; state in the URL, `readCouponsState` / `encodeCouponsState`):

| Param     | Values                                                            | Default  |
| --------- | ----------------------------------------------------------------- | -------- |
| `search`  | words or `"exact phrases"`: unique, coupon, code, base, item type | none     |
| `status`  | `ready`, `wildcards`, `almost` (need − 1), `other`                | all      |
| `tier`    | coupon type (`cpn1`, `cpn2`, `cpn3`)                              | all      |
| `page`    | an in-game page (1-based) holding one of the coupons              | all      |
| `sort`    | `status`, `coupon`, `unique`, `tier`, `have`, `location`          | `status` |
| `dir`     | `asc`, `desc` (written with `sort`)                               | `asc`    |
| `details` | `1`: "Show all item information" (cards instead of the table)     | off      |

**Item type search** (`engine/itemTypes.ts`, shared with All Items through `engine/search.ts`): a word that names an ESR item type matches by the base's type chain
(types.json ancestors), or as a word of the unique's name (not of the coupon, base or type names), so "belt" lists every
belt coupon (Sash, Light Belt, Mithril Coil, …), "ring" finds rings (and a unique named "… Ring") but not Ring Mail, and "helm" is the Helm type, not ESR's merc type ("Helm (merc)") that belts and boots
also descend from. Names match case-insensitively with a plural "s" dropped ("Rings", "boot", "gloves"); a few
everyday words map onto ESR names: helmet → Helm, armour / "body armor" → Armor (body armor), shield → Any Shield (the
class shields too), dagger → Knife, claw / katar → Hand to Hand. Any other word matches as text over the unique, the
coupon name, the code, the base name and the type name ("sash" finds the Sash and the Demonhide Sash). The coupons page
loads types.json (5 KB gzipped) for this.

**Show all item information** (`details=1`, like the Bases page's `view`): the table becomes a card grid (one column
on phones), each card the coupon facts (unique link + copy, status, have / need, Wild Card recipe, coupon, tier,
locations) above the unique's Uniques page card (`HtmUniqueItemCard`, with its source line and tier badge). A sort
select replaces the column headers. The cards read the HTM unique items from IndexedDB (`hooks/useUniqueDetails.ts`):
the stash routes render before the HTM data sync, so a card shows "Loading the item details" until the sync stores
them (live query), "unavailable" when the sync failed or stored nothing, and a note when the docs list no unique of
that name. A name the docs list twice (the two Azurewraths) is told apart by the base code (`engine/uniqueDetails.ts`).

The default sort is ready first, then ready with Wild Cards, one short, the rest, each by count descending; every sort
breaks ties by unique name. Clicking a column header sorts by it (counts start high to low, names A to Z), clicking
again reverses.

## File format

ESR saves through D2RLoader's "extended" save format (`[d2rcore.save_format] mode = "extended"` in
`d2rloader/config/d2rloader.toml`). The parser (`parser/`) is browser-safe (no Node APIs) and reads:

- **Sections**: the file is a run of sections, one per stash tab: 1000 pages (sections 0–999, page = section + 1),
  then the materials tab (1000, tab type 1 "advanced", stacks) and the Chronicle tab (1001, tab type 2). Each starts
  with a 64-byte header: `0xAA55AA55`, stash format (2), save version, gold, section size in bytes (header included),
  season, tab type. Pages and the materials tab hold `"JM"` + a u16 item count + the items; the Chronicle holds
  `0xC0EAEDC0` + counts of recorded set items, uniques and runewords. The same in both revisions (1002 sections in
  both fixtures). The section size is read as a u16. The game's stock room for one section's items is 16,320 bytes;
  ESR 3.4.01's `d2rl-celestialrayone-extra-stash-tabs.dll` 1.0.1 raises it to 65,471 bytes, 65,535 with the header:
  the largest u16 (INFERRED from the plugin's log strings "a stash page saves up to %u bytes of items (stock %u)", "a
  full stash would lose items on every save" and its constants; the 3.4.01 patch note: items vanished when "too many
  different items" were stacked, and every stack of the materials, currency and coupon tabs is in the one materials
  section). No save with a section that large yet (the 3.4 fixture's largest is 9,497 bytes); `parseStash.test.ts`
  reads a synthetic one.
- **Versions**: the extended format writes "RD" in the high half of the save version and its format revision in the
  low half (`parser/saveRevision.ts`): `0x44520005`, **revision 5**, from D2RLoader up to 1.3.1-beta (ESR 3.2.10 to
  3.3.04), and `0x44520006`, **revision 6**, from D2RLoader 1.4.x (ESR 3.4 ships 1.4.2-beta). Both are read; every
  section header of a file carries the same one. Retail Reign of the Warlock saves have 105 (`0x69`), the old ESR
  stash (`SharedStashSoftCoreV2.d2i`) 99 (`0x63`); both are rejected, as is any other `0x4452xxxx` revision ("An
  unknown D2RLoader save format revision …: this page reads revisions 5 and 6").
- **Items** have no length prefix, so every field is read (the retail D2R 3.x order, after ResurrectedTrader/d2s-rs,
  MIT). The extended format widens fields; measured on a real ESR 3.2.24 stash (every item list ends exactly on its
  section boundary): 16-bit stat ids, 32-bit stat params, 16-bit magic / auto affix ids, 17-bit rare name ids, 16-bit
  set / unique ids. Assumed (not in the sample): the normal-charm affix width, tempered names, the runeword field
  width. None of these changed in revision 6.
- **Item header and revision**: each item starts with 32 flag bits, then an **8-bit item revision** (5 or 6; the
  item's own, and what the reader takes the item layout from; in every file seen it equals the file's), then:

  | Step               | Revision 5                                                  | Revision 6                                            |
  | ------------------ | ----------------------------------------------------------- | ----------------------------------------------------- |
  | after the revision | (nothing)                                                   | 1 bit                                                 |
  | if that bit is 1   | (nothing)                                                   | 32 bytes (256 bits), kept as `StashItem.pageIdentity` |
  | then               | 3-bit item format (5 on every item), 3-bit mode, position … | the same                                              |

  So a revision 6 item is 1 bit longer, or 257 bits with the block. (Until 3.4 the reader skipped these 11 bits as
  "item format + 8 extra bits, always 160": the same bits, 5 then 5.) An item with any other revision fails with
  "unknown item revision N (revisions 5 and 6 are supported)". `StashItem.revision` exposes it.

- **The 32-byte block** (`pageIdentity`, hex): no stash item has it (0 of 3869 in the revision 6 fixture). It is on
  every item lying in a character's Charm Inventory and on nothing else ([CHARACTER-SAVE.md](./CHARACTER-SAVE.md#format)).
  What the bytes mean is not in the files: kept opaque.
- **Coupon tabs (ESR 3.4)**: the three new Advanced Stash tabs, Normal / Exceptional / Elite Coupons, are **not
  sections of their own**. Their stacks are items of the one materials section (1000), next to the gems, currency and
  rune stacks: one item per code with its count in the 8-bit `stackSize` (0 for a stack that was emptied), x 15 and
  y 0 on every coupon stack. The file does not say which tab a stack is on. The tab follows from the item type
  (`cpn1` Normal, `cpn2` Exceptional, `cpn3` Elite, i.e. `stash.json` `couponTiers`): in the mod's
  `bankexpansionlayouthd.json` the panels `advancedstash_extra1` / `2` / `3` list exactly the 123 `cpn1`, 138 `cpn2`
  and 121 `cpn3` codes (one code of each type, and the Wild Card, are on the currency panel instead). **Do not
  derive it from misc.txt `*stash tab`**: that is a comment column, empty on 25 coupon rows and naming the wrong tab
  on 2. A coupon lying on a normal page is still one item per coupon; since 3.4 it carries a `stackSize` of 0 there
  (misc.txt `AdvancedStashStackable` is now set on every coupon), as the Wild Card always did.
- **Codes** are Huffman-coded as in retail; materials-tab stacks store an 8-bit stack size.

### Verified and inferred

| Status   | Fact                                                                                                                                                                                            | Evidence                                                                                                                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VERIFIED | Revision 5 layout                                                                                                                                                                               | The owner's stash saved 2026-11-07 (3136 items incl. socketed) and every character fixture up to ESR 3.3.04: each list ends on its boundary                                                     |
| VERIFIED | Revision 6: the version field, the extra header bit, the 32-byte block; everything after them unchanged                                                                                         | The owner's stash and one character saved under ESR 3.4 on 2026-12-22 (3869 and 157 items incl. socketed): each list ends on its boundary                                                       |
| VERIFIED | Items decode alike in both revisions                                                                                                                                                            | The character's 82 items and their 75 socketed items are field for field equal in its 3.3.04 and 3.4 saves; 2787 of the 2860 page items of the older stash are found unchanged in the newer one |
| VERIFIED | The 3.4 launcher loads revision 5 files and writes every item back in revision 6                                                                                                                | Both 3.4 files were revision 5 files before and hold revision 6 items only (the reader does not rely on it: each item's own revision decides)                                                   |
| VERIFIED | Coupon tabs live in the materials section, counted by `stackSize`                                                                                                                               | The 3.4 stash: 16 coupon stacks (8 / 4 / 4 by tier) in section 1000, 1002 sections as before                                                                                                    |
| INFERRED | The block is "the identity of the plugin that owns the page", written for the parent item on an inventory page index of 6 or more                                                               | Read from the launcher's code by disassembly, not from a file; the files show one character with one distinct value                                                                             |
| UNKNOWN  | The meaning of x 15, y 0 on coupon stacks; whether the block can appear on a stash item, a socketed item or another page; a stack above 255 (the field is 8 bits); the HardCore stash under 3.4 | Not in the files                                                                                                                                                                                |

## Tests

- `engine/coupons.test.ts`: aggregation (counts, crafts, status, Wild Card readiness, stacks, locations and their
  format), the summary, search / status / tier / page filters, every sort, the URL state.
- `engine/locations.test.ts`, `search.test.ts`, `urlState.test.ts`, `walk.test.ts`, `describeItem.test.ts` (with the
  catalog): the shared engine; `describeItem.fixture.integration.test.ts`: every fixture item resolves against
  stash.json.
- `engine/coupons.test.ts` also covers the item type search (type words, aliases, the merc Helm, text fallback) and
  `engine/uniqueDetails.test.ts` the docs item lookup; the fixture test checks "belt" against every belt coupon and
  "sash" against the two sashes.
- `engine/readStash.test.ts`: the upload checks and the error mapping (legacy, not a stash, parse details).
- `db/stashDb.test.ts`: save / load / clear round trip (fake-indexeddb).
- `engine/coupons.fixture.integration.test.ts`: the owner's real stash under each revision. The revision 6 file
  (`test-fixtures/stash/ModernSharedStashSoftCoreV2.d2i`, saved under ESR 3.4) yields 870 coupons of 316 codes, 17 of
  them in 16 stacks of the coupon tabs, and 3 Wild Cards; the revision 5 file (`ModernSharedStashSoftCoreV2-3.3.04.d2i`,
  the same stash saved 2026-11-07) 696 of 281, all on pages. Per row: have = page coupons + the stack sizes read from
  the file. Each is skipped without its file (gitignored; copy it from the save folder).
- `parser/`: unit tests build items in both revisions through `testItems.ts` (`revision`, `pageIdentity`), including
  the header written bit by bit, a list mixing item revisions and the unknown-revision errors;
  `stashFixture.integration.test.ts` walks both files (sections, revision on every header and item, no 32-byte block,
  the materials section's stacks and coupon stacks, grid overlaps, affixes against the ESR tables).
- Generator: `src/features/game-data/build/bundleStash.test.ts` (coupon recipes, Wild Card alternative, tier labels,
  warnings, `readCouponRecipes`).

## Open questions (verify in game)

- Coupon tab counts: the page uses `stackSize`. For the 3.4 fixture that gives 8 coupons on the Normal Coupons tab
  (8 kinds), 5 on Exceptional (4 kinds, one stack of 2) and 4 on Elite (4 kinds), plus 3 Wild Cards on the currency
  tab; compare with the game. (Their x / y, 15 and 0, cannot be the count.)
- A coupon stack above 255: `stackSize` is 8 bits wide. Not in the fixture; check what the game allows and saves.
- `24f` (Crystal Sword Azurewrath, uniqueitems `Azurewrath_old`) has no string; the page names it "Azurewrath" after
  its coupon. Check what the in-game stash search finds.
- Whether the in-game shared stash search matches the unique's name the copy button copies (a coupon's item name is
  "Ancient Coupon (Base, Unique)").
