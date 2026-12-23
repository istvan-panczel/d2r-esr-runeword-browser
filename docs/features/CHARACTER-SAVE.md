# Character save parser

Reads the ESR character save (`.d2s`) and its optional `.d2rl` sidecar in the browser. The **My Character** page
(`/character`, see below) shows what the stored saves hold, and [Start a build from a save](#start-a-build-from-a-save) on
`/builds/new` turns one into a build draft; the parser's exports are listed first.

Code: `src/features/character/parser/`. Data: `stash.json` `characterStats` / `characterClasses`
([GAME-DATA.md → Stash](./GAME-DATA.md#stash)), and `manifest.json` `esrDate` for the old-save hint. Fixtures:
`test-fixtures/character/` (gitignored personal saves, never committed; the integration test is skipped without them): the saves
directly in it are revision 5, `ground-truth/spintowin-3.3.04/` and `ground-truth/spintowin-3.4/` are one character under revision 5
and revision 6.

## Exports

| Export                                                           | File                | Purpose                                                                                                                                                              |
| ---------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseCharacter(bytes, data)`                                    | `parseCharacter.ts` | Parses a `.d2s` to a `CharacterFile` (`incomplete` set if it stopped early), or throws `CharacterParseError`; also `SAVE_FORMAT_VERSION`, `computeCharacterChecksum` |
| `createCharacterData(bundle)`                                    | `characterData.ts`  | Builds the `CharacterData` lookups from `stash.json` (superset of the stash parser's `StashData`)                                                                    |
| `locationOf`, `toCharacterItem`, `equippedGear`, `NO_UNIQUE_ROW` | `location.ts`       | Item locations, the weapon-swap normalisation, the slot view                                                                                                         |
| `parseD2rl(bytes)`, `d2rlMatchesSave(sidecar, saveBytes)`        | `d2rl.ts`           | The sidecar's ESR version, and a WebCrypto SHA-256 check against a given `.d2s`                                                                                      |
| `assessSaveAge(input)`                                           | `saveAge.ts`        | What the UI needs for an old-save warning                                                                                                                            |
| `readProgress`, `readQuests`                                     | `progress.ts`       | The difficulty / act the character is in and the quest flags the computed sheet reads (`CharacterFile.progress`, `.quests`)                                          |
| `CharacterParseError`, `D2rlParseError`                          | `errors.ts`         | Typed errors with the failure point                                                                                                                                  |

`CharacterFile` holds the name, class id and name (Warlock = 7), level, last-saved time (Unix seconds), active weapon, the raw
`gf` stats (`attributes`, by stat id, including ESR's) and the 16 vanilla ones by name (`baseAttributes`, ValShift applied), hard
skill points by `skills.txt` row (`skills`), the 16 hotkeys and four hand skills, the mercenary header, the item lists
(`items.player`, `items.corpses`, `items.merc`, `items.golem`), the slot views (`gear`, `mercGear`), saved summons, and the
byte ranges of every section walked.

Items are `CharacterItem`: a `StashItem` (the stash `readItem` reads them, so they work with the stash engine's
`describeStashItem` and `renderItemText`) with a `location` and `socketed: CharacterItem[]`. `StashItem` itself gained
`bodyLocation` and `storePage`, and with ESR 3.4 `revision` (the item's own format revision, 5 or 6) and `pageIdentity`
(revision 6's 32-byte block, hex, or null); the stash parser behaves as before.

Take the base and the slot from the item, never from the unique's row: SpinToWin's belt is a `bmb` carrying unique row 554,
Death's Grip, whose row lists gloves (INFERRED: an ESR cube base conversion).

## Format

The save version is D2RLoader's extended format, "RD" in the high half and the format revision in the low half
(`stash/parser/saveRevision.ts`): **`0x44520005`, revision 5**, on every save from ESR 3.2.10 to 3.3.04 (D2RLoader up to 1.3.1-beta),
and **`0x44520006`, revision 6**, since ESR 3.4 (D2RLoader 1.4.x; 3.4 ships 1.4.2-beta). The parser reads both; any other
`0x4452xxxx` fails with `unsupported-version`, "unknown save format revision N (0x…) of ESR's extended format: revisions 5 and 6
are supported". Within a revision the file does not say which ESR version wrote it.

**What revision 6 changes** (VERIFIED on SpinToWin saved under ESR 3.4, against the same character saved under 3.3.04 with nothing
moved in between; `characterFixture.integration.test.ts`):

- The header and every section before the items are byte-for-byte the same size and layout (403 / 298 / 80 / 52 / 123 / 37 bytes in
  both saves), and the sections after the items too. Only the items changed.
- Every item, socketed ones included, carries its own 8-bit revision after its 32 flag bits, and revision 6 adds one bit after it
  and, when the bit is set, 32 bytes ([STASH.md → File format](./STASH.md#file-format) has the table). The 3.4 save holds 157 items,
  all revision 6; the launcher rewrote a revision 5 character wholly.
- **The 32-byte block is on all 29 Charm Inventory items (store page 7) and on nothing else**: not on the equipped, inventory,
  stash or belt items, and not on any of the 75 socketed items, including the ones socketed in a Charm Inventory item (one of the
  29 has filled sockets: the parent has the block, its children do not). All 29 carry the same 32 bytes. Their meaning is not in
  the file; they are kept as read in `pageIdentity` (INFERRED from the launcher's code, not from a file: the identity of the
  plugin that owns the page, the Charm Inventory being a page a plugin adds). The item list grew by 941 bytes: 29 × 32 for the
  blocks and 13 for the extra bit where it pushed an item over a byte boundary.
- Everything else decodes to the same values: all 82 items with their stats, affix ids, rare names, unique / set / runeword ids,
  sockets and positions, the 35 skill bytes, the hotkeys and hand skills, the mercenary header, the 26 `gf` stats (the saved
  ascendancy stats 1064–1067 among them) and the quest words.

Revision 5 is verified on 11 characters + the swap save + the ground-truth saves, revision 6 on that one character, whose save
has no merc items and no summons (see "What is verified, what is not").

### Header (VERIFIED)

| Offset                    | Field                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 0x00 / 0x04 / 0x08 / 0x0C | magic `55 AA 55 AA`, version, file size, checksum (rotate-left-1 + byte, bytes 0x0C-0x0F read as 0)                                            |
| 0x10                      | active weapon (0 or 1, see "Weapon swap")                                                                                                      |
| 0x14 / 0x15               | status byte / progression byte (5 per completed difficulty + acts done in the current one; INFERRED, agrees with the quest words on all saves) |
| 0x18 / 0x19 / 0x1A / 0x1B | class / stat count / **skill count** / level                                                                                                   |
| 0x20                      | last saved (Unix seconds)                                                                                                                      |
| 0x28                      | 16 hotkeys (u32): low 15 bits are the `skills.txt` row, low 16 bits all ones means unassigned, bit 15 is the left hand (INFERRED from vanilla) |
| 0x68                      | left, right, swap left, swap right skills, same encoding                                                                                       |
| 0x98 / 0x99 / 0x9A        | one byte per difficulty: bit 7 marks the difficulty the character is in, the low bits are the act (0-4); VERIFIED on the 3 ground-truth saves  |
| 0x9F                      | merc flags (bit 16 dead), 0xA3 seed (merc present iff ≠ 0), 0xA7 name index, 0xA9 hireling id, 0xAB experience                                 |
| 0xF8                      | game version byte                                                                                                                              |
| 0x12B                     | name, UTF-8, up to 96 bytes                                                                                                                    |

### Sections (VERIFIED byte-exact)

| Section                                                  | Layout                                                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `Woo!` quests, `WS` waypoints, NPC (`01 77`)             | Declared sizes; quests: 48 u16 words per difficulty after a 10-byte header (`progress.ts`), the rest not interpreted             |
| `gf` attributes                                          | Bit-packed: 16-bit stat id, the stat's CSvBits value, repeated, then `0xFFFF` and byte padding. Zero-value stats are not written |
| `if` skills                                              | One byte per skill of the class (`header skill count`, 35 for every class), in `skills.txt` row order                            |
| `JM` + count player items                                | Each item via the stash `readItem`, which takes the layout from the item's own revision                                          |
| `JM` + count corpses                                     | Each: 12 bytes + `JM` item list (never seen)                                                                                     |
| `jf`, then `JM` list when hired                          | Merc items                                                                                                                       |
| `kf` + flag byte                                         | Golem item when the flag is set (never seen)                                                                                     |
| `01 00 'lf'` + hasDemon + padding                        | 6 bytes in every sample                                                                                                          |
| `SUMN`, u16, u16 count, count × (u16 skill, u16 monster) | Optional; INFERRED layout from one sample (PhysMagicBowazo)                                                                      |

### Item locations

- Mode 0 stored: store page 1 inventory (10×8), 4 Horadric Cube, 5 personal stash, **7 the ESR Charm Inventory (8×8, confirmed by
  an in-game screenshot)**. The size is the mod's, not the plugin's default: ESR ships the charm-inv plugin with a `charminv.txt`
  of `gridX 8`, `gridY 8`, unchanged in 3.4. D2RLoader 1.4's new `charm-inv.toml` key `size` (5×4, 10×4 by default, 10×8, 10×12)
  says "a mod that sets its own size uses that size instead", so it should not apply to ESR (INFERRED: check the grid in game
  under 3.4). The 3.4 save agrees with 8×8: its 29 items lie in columns 0–7 and rows 0–7, use the last column and the last row,
  and do not overlap; store page and positions are the same numbers as in the revision 5 save.
- Mode 1 equipped: body 1 head, 2 neck, 3 torso, 4/5 weapon hands, 6/7 rings, 8 belt, 9 feet, 10 gloves, 11/12 swap hands.
- Mode 2 belt: `x` is the slot. Mode 6 socketed: children live under their parent. Ground / cursor / dropping are kept but
  never seen. A combination no save has shown becomes `{ kind: 'unknown' }` rather than failing.

### Weapon swap (VERIFIED)

Header u32 at 0x10 is the active weapon. When it is **1** the file physically swaps the hand slots: body 4/5 hold weapon set II
and 11/12 hold set I. `location.weaponSet` and `gear.weaponSets` normalise this for the player; `rawBody` keeps the file's
value. Evidence: `test-fixtures/character/swap/SpinToWin.d2s` (active 1) has Thunder Star (unique row 215, `0fl`) in body 4 and
in game it is on tab II; `SpinToWin.d2s` (active 0) carries the same gear in the normal positions, and the two give the same
set I and set II after normalisation. The merc has no swap; corpse and golem items are not normalised (UNKNOWN whether a
corpse keeps its swap state). The four hand skills at 0x68 are exposed as stored: SpinToWin's two pairs are equal, so whether
they swap with the active weapon is UNKNOWN.

### Sentinels and character totals

Quest items with quality unique carry unique id 65535 ("no row", INFERRED; seen on `hdm`, `hst`); `toCharacterItem` turns it into
`uniqueId: null`, keeping the base and the quality. No final totals exist in a save: `maxhp` etc. are base values and
`hitpoints` are current values, so final life, resists etc. need a rules engine: [Computed sheet](#computed-sheet).

### Sidecar (`.d2rl`)

Header `D2RL`, u16 format 2, u16 header size 44, u32 payload length, payload SHA-256, then at 0x34 the save's checksum and size, at
0x3C its SHA-256, at 0x74 its last-saved time. From 0x154: length-prefixed strings game version and **game build**, two u32s, then
the strings mod folder / name / empty / description / **ESR version**, then the plugin list (not read). The ESR version is exactly
the length-prefixed string; the byte after it is the low byte of the plugin count, which reads as a letter when dumped as text
(110 plugins = `n`, hence `3.3.02n` in a raw `strings` dump).

**ESR 3.4 (D2RLoader 1.4.2-beta)**: the sidecar is still **format 2** with the same header, and its checksum, size, SHA-256 and
last-saved time match the revision 6 save (VERIFIED on one file). One thing changed: the game build string, empty in every older
sidecar (four zero bytes, which the reader took for the first of "three u32s" until 3.4), now holds the build (`95041`), so
everything after it sits 5 bytes later. Read as a string it parses both; `D2rlFile.gameBuild` exposes it (`''` before 3.4). The two
u32s after it are 1 and 93847 in both (INFERRED: 93847 is the game build the mod's tables were compiled for, `metadata.json`
`gameBuild`). The plugin list has 118 entries (112 under 3.3.04) and the file is 26 KB (18 KB before); it is not read.

Other files next to a save, none read by the app: `<name>.ctl`, 900 bytes, is not the launcher's (INFERRED from its content: a u32
of 1, then 32 records of 28 bytes that start with a `skills.txt` row of the character's bound skills, i.e. the game's own
controller skill bindings); D2RLoader 1.4 can also write `<name>.d2rlp` plugin data files (not seen).

## What is verified, what is not

| Status        | Topic                                                                                                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VERIFIED      | Header layout, section walk, item lists, `gf` widths, `if` row order, weapon swap, Charm Inventory store 7, `.d2rl` fields used here                                         |
| VERIFIED      | Revision 6 (ESR 3.4), on one character: the item header bit, the 32-byte block on Charm Inventory items, the unchanged rest, the format 2 sidecar with its game build string |
| INFERRED      | What revision 6's 32-byte block means; that ESR's 8×8 Charm Inventory overrides the plugin's new `size` setting; what `.ctl` is                                              |
| UNKNOWN       | Under revision 6: merc items and a living merc, `SUMN`, items in the cube (the 3.4 sample has none; all items go through the same reader)                                    |
| INFERRED      | Hotkey bit 15 (left hand), merc name index meaning, SUMN layout (one sample), quest item sentinel meaning, base-converted uniques                                            |
| UNKNOWN       | Corpse header bytes, golem/demon/ear bytes under the extended format, whether hand skills swap with the active weapon                                                        |
| Not exercised | Corpses, golem item, bound demon, ears: never seen in any real save (see "Error policy")                                                                                     |

## Error policy

`parseCharacter` returns a boundary-checked result or throws `CharacterParseError` with `reason` and `details` (section, byte
and bit offsets, item path and code). There is no fallback parser. Reasons: `bad-magic`,
`unsupported-version`, `size-mismatch`, `checksum-mismatch`, `truncated`, `section-boundary`, `unknown-stat`, `unknown-class`,
`skill-count-mismatch`, `invalid-value`, `item`, `unsupported-block`, `trailing-bytes`.

Boundary checks are the safety net: a section ending anywhere else than the next marker throws with the section that did not
end. A failure in, or right after, a part no real save has exercised also sets `details.unverified`
(`corpse`, `golem`, `bound-demon`, `ear`) so it can never be mistaken for a good parse or a generic error.

Once the player item list has ended on its verified boundary, a failure with `details.unverified` set no longer throws:
`parseCharacter` returns what it read so far with `incomplete: { section, message, unverified }` (null on a full parse). A part
whose end could not be confirmed stays empty, as does everything after it (merc gear, golem, summons), and the exact end of the
file is not checked; size and checksum were already validated up front. The main case is a bound demon (`hasDemon` ≠ 0): Bind
Demon is an ordinary Warlock skill, its block comes after every section the app uses and its layout under the extended format is
unknown, so the walk stops there with the player and merc items intact.

Still hard errors: any failure before the end of the player list, an ear inside the player list included, and any failure after
it with `unverified` null (real format drift, e.g. a missing `jf`, or trailing bytes after a full walk).

`parseD2rl` throws `D2rlParseError`; callers should drop the sidecar then, never the save.

## Old-save policy

Old saves are never rejected by the parser, as long as they are structurally the extended format. Every ESR version from 3.2.10
to 3.3.04 has format revision 5 and ESR 3.4 revision 6, with the same section layout; both are read, and a revision 5 save stays
readable after the 3.4 update (a player who has not started the game since still has one). `assessSaveAge` feeds a warning, not a block: with a verified
sidecar it compares its ESR version with the bundle's; without one it compares `lastSavedAt` with the release date in
`manifest.esrDate` (the ESR commit's committer date, day-granular), and says only "saved before this release" (someone still on
an old install after a release is missed). Item stats are stored on the item, so an old item legitimately shows values the
current tables would no longer roll; names and computed text use the current tables. Boundary checks cannot catch a
same-width renumbered row; none happened from 3.2.10 to 3.4 on the character stats the fixtures carry (and the loader warns
against changing CSvBits).

## My Character page

`/character` (`src/features/character/`: `screens/CharacterScreen.tsx`, `components/` (`tabs/`, `gear/`), `engine/`, `hooks/`, `db/`),
the first page of the My Data menu group, above the stash pages (until 2026-11 it was the My Stash page `/stash/character`, which now
redirects here). Parsed in the browser only, never sent anywhere. The tabs show the [computed sheet](#computed-sheet) through
one provider (see "The sheet on the page" below); the stored base values are labelled as base.

**Tabs** (`engine/characterTabs.ts`, `hooks/useCharacterTab.ts`, `components/CharacterTabBar.tsx`): Overview, Gear, Skills, Combat,
Storage, Progress, a `role="tablist"` of `SUBTAB_*` buttons in a `ToolbarCard`; one Tab stop (roving tabindex), the arrow keys
and Home / End move to and open another tab (`tabAfterKey`). The tab is `?tab=` (`gear`, `skills`, `combat`,
`storage`, `progress`; none or an unknown value is the Overview), so a tab can be linked and survives a reload; switching
pushes a history entry. The selected character is **not** in the URL (a link must not name someone's character).

**Several characters** (`db/characterDb.ts`, `engine/characterList.ts`, `hooks/CharacterProvider.tsx`): Dexie database
`d2r-esr-character`, table `characters`, one record per **character name** (the key, from the parse) with the raw `.d2s`
bytes and the file meta (file name, size, last modified, uploaded at, the sidecar outcome). Uploading a save of a stored
character replaces it. Every write (save, remove, clear) goes through one queue in the order asked for (`db/storageQueue.ts`), so a
Clear all or Remove clicked while an upload is still writing waits for those writes and then wins (before 2026-11-11 the saves could
come back). Every stored save is re-parsed on each visit; one the current parser rejects stays listed with its
error and a "Forget this save" button. Migration: version 1 kept one record (`files`, key `'last'`); version 2 copies it into
`characters` keyed by the name read from the save header at 0x12B (`saveNameOf`; the file name stem when the header has none),
version 3 drops `files` (`characterDb.test.ts` opens a real version 1 database). The shown character is remembered in
localStorage (`myCharacter.selected`, `db/characterSelection.ts`); without it, or once it is removed, the most recently
uploaded one is shown. The provider lives in `CharacterScreen` (the My Stash layout no longer has it). The shown character's tabs sit
in an error boundary keyed by the stored save (`CharacterPageBoundary`): an unexpected error in one character's page shows a notice
there, and the switcher with Remove stays usable.

**Upload** (`CharacterUpload` is the empty state; `CharacterSwitcher` the toolbar once a character is stored): file picker and
drag and drop take any number of `.d2s` at once, each optionally with its `.d2rl` (`pickCharacterFiles`). A sidecar is matched to
its save by the recorded hash among all picked `.d2rl` (`resolveSidecar`); a rejection is reported only for the `.d2rl` named like
the save when several saves came together (`relatedSidecars`; with one save, any `.d2rl` as before). A file that fails gets its own
error panel; the others are still stored, and the first good one is shown. A `.d2rl` alone or a stash file is an error for the
upload as a whole; stored characters never change on a failure. The switcher lists every stored character (name, class, level,
last saved, upload date), and has Upload saves, Remove (the shown one) and Clear all (with two or more), both confirmed.

**Overview** (`components/tabs/OverviewTab.tsx`, `components/overview/`, view model `engine/sheetView.ts`): header (name, level,
class, difficulty and act, last saved with its age, e.g. "(3 days ago)", from `savedAgoText`: a stored save shows the
character as it was then; the switcher's button says the same) with **Copy as text** and **Create a build from this character**; the banners
(`engine/notices.ts` `characterNotices`); then the sheet (`OverviewSheet`):

- **What is counted** (`SheetIntro`): an _Unbuffed_ label (or the amber _Includes buffs: not yet checked in game_ badge; with
  what-if entries also the violet _Includes what-if entries: not your real numbers_ badge, `SheetStateBadges`), the
  weapon set and the difficulty of the resists; a plain sentence: idle at full life, active weapon set, Charm Inventory, set
  bonuses, passives and item auras; not counted until switched on under Buffs: cast skills, own auras, what an attack gives while
  it is used (Frenzy's charges, Whirlwind's dodge) and item procs; never shrines, elixirs, potions or mercenary auras; the two
  markers explained; the engine's `warnings` in a collapsed "notes from the calculation", repeats folded with a count
  (`groupWarnings`).
- **Life, mana, stamina** tiles (`poolRows`): the computed maximum, and "When saved" (the save's current value) as a cross-check;
  a saved value above the computed (unbuffed) maximum says a buff or a shape-shift was likely active when the game saved.
- **The cards** flow in CSS columns (`columns-2` from `@3xl/page`, `columns-3` from `@6xl/page`, one column on phones), each
  whole (`break-inside-avoid`), in the order Attributes, Level, Speed | Resistances, Find | Defense, Offense, which balances three
  columns (checked at 1280, 1400 and 1920 px: column bottoms within 70 px; the old grid left a hole under Attributes).
- **Attributes**: base (the save), bonus and total.
- **Resistances** (`ResistMeters`, `resistReadouts`): a Normal / Nightmare / Hell switch (default and `*`: the save's
  difficulty); per resist the shown value, a bar from 0 to 95 with a tick at the cap, the gap to the cap dashed, and the state in
  words with an icon (over the cap by N, at the cap, N below the cap; below zero adds a warning icon). Colours are the dataviz
  status palette (good / warning / critical), never the only signal. "Show sum, penalty and cap" adds the raw read-out to
  every row; each row's popover has it too. Magic and physical included.
- **Defense** (defense, damage and magic damage reduced, dodge / avoid / evade above 0, block only when the engine returns one,
  absorbs above 0), **Offense** (attack rating per mouse-button skill, "main / off hand" only for a skill that uses the off hand
  (the engine's `weapsel` rule: Frenzy two numbers, Whirlwind one, a bow one); AR %, deadly strike, crushing blow, open wounds,
  life and mana stolen, −% target defense, Ignore Target's Defense; when dual wielding, a line with the off-hand weapon's own
  IAS / deadly strike / crushing blow / target defense (`offHandText`, its status mark), **Speed** (IAS, FRW, FHR, FBR,
  FCR, base attack and run/walk speed, with a link to the official Frame Table: no breakpoint calculator here), **Find, skills
  and recovery** (magic find, extra gold, +all and +class skills with a link to the Skills tab, replenish life, mana
  regeneration), and **Level** (where, experience, experience to the next level, unspent points, gold).
- **Where a number comes from**: every number is a button (`SourcesPopover`, Radix popover: Enter / Space / tap opens it,
  Escape closes it and returns focus) listing `SheetValue.sources` (items by name with the engine's slot label, from
  `useCharacterItemNames`; set bonuses, passives, auras, per-level, percent, caps), the notes and the status. An item source is a
  button that opens the Gear tab with that item selected and its weapon set shown (`ShowItemContext`, the page's `focusItem`,
  matched by item object; any other tab change forgets it). Its accessible name carries the value, a resist's state text ("over
  the cap by 57, cap 79"), the status and the unbuffed value. Markers (`StatusMark`): `≈` inferred, `?` changed by a buff (not
  yet checked in game), each with the explanation as text.
- **Buffs** (`BuffsPanel`): `listAvailableBuffs` grouped as Skills you use / Auras / From your items, each a checkbox; an
  `exclusiveGroup` (own auras, shape-shifts) is a native radio group with "None" (`splitExclusive`, `chooseInGroup`: one on at a
  time, arrow keys move the choice), so the page can never show two as on. A cast skill or aura switched on gets a level stepper
  (1–110, the game's skill level cap; default: the character's level of it, re-evaluated with the other buffs; "Your level" goes back), a proc keeps its item's
  level and shows its chance and every item that casts it (`items`; an own skill an item also casts says "also cast by"). A
  cast skill whose level comes from the other weapon set says so after its level ("level 25, cast on weapon set II",
  `castSetText`: the applied buff's set once it counts, so a chosen level drops it), and the card then has one note
  (`swapCastNote`: "Cast on weapon set II, then swap back: the level comes from that set's gear. …"). A
  changed number shows the unbuffed value struck through before it and the `?` marker; "Switch all off".
- **What if** (`WhatIfPanel`, after Buffs; [rules](#what-if)): "Add a stat or an aura to see what an upgrade would change.
  Nothing is written to your character." Stat rows (a searchable `ComboPicker` of `listWhatIfStats`, a whole-number input
  that may be negative, named by the stat, the item tooltip's wording of the entry, remove; a typed value outside ±100,000 or
  a fraction is marked invalid with the value the sheet still uses and goes back to it on leaving the field; a yes / no stat,
  Ignore Target's Defense, has no number: "Yes", always 1) and aura / skill rows (`listWhatIfSkills`, a level stepper 1–110, the skill level cap,
  remove; a row that does not count says why under it, `whatIfSkillProblem`: a higher row of the same skill, a buff or an
  item aura of it at a higher level, a passive or a curse); "Add a stat", "Add an aura or skill", "Clear". Under them **What
  changes** (`whatIfChanges`, `engine/whatIfView.ts`): every headline number that differs from the same sheet without the
  entries (same difficulty, same buffs), "Strength 986 → 1,217 (+231)", the changed skill levels folded apart ("No number on
  the cards changes, only skill levels" when only those do), what a skill adds that the sheet has no number for
  ("Concentration level 6: +125% Enhanced Damage") and a note on an unknown stat; "Nothing added yet" without rows, "These
  entries change nothing: every value is 0" with rows that are all 0. The cards above
  follow the entries: a changed number has the `?` mark and the character's own value struck through (the `unverified` diff
  against the plain sheet, reused: one marker for "not the in-game screen"). The Skills and Combat tabs read the same state
  and show the badge.
- The stored base groups (`engine/characterSheet.ts` `overviewGroups`) show only while the sheet's data loads or fails to
  load. Then an "at a glance" line per other tab (`characterGlance`).

**Copy as text** (`sheetText`): a few plain lines for a chat, with the shared labels and short forms
(`src/features/builds/utils/statLabels.ts`, the one label table, also read by the build form and detail page): name, level,
class, the difficulty of the resists and "unbuffed" / "with buffs"; attributes; pools; resists with the max when it is not 75;
defense, DR, MDR, block ("not yet compared with the game"), dodge / avoid / evade when any; speeds; attack rating per hand skill
("main / off hand" only for a skill that uses both), AR bonus, DS, CB, LL, ML (zeros left out), target defense; MF, extra gold,
+all skills; with buffs, the buffs (with "cast on weapon set II" for one cast on the other set) and "buffed numbers not yet
checked in game"; with what-if entries, "with what-if entries" in the first line and a last line listing them ("What if: +100
to Strength, Concentration 6 (not the character's real numbers)").

**The sheet on the page** (`hooks/CharacterSheetProvider.tsx`, `hooks/useSheetView.ts`, `hooks/useCharacterSheet.ts`,
`engine/sheetCache.ts`): `CharacterSheetProvider` (in `CharacterScreen`'s page, around the tabs) holds the view state per
character name, in Maps (a character may be called `constructor` or `toString`; a plain object once crashed every sheet tab): the
chosen difficulty (default: the save's; kept across tab and character switches while the page is open) and the selected buffs
(also in sessionStorage `myCharacter.buffs`: this browser tab only, never the URL), each with the save they were chosen for
(`buffMemorySave`: last-saved time and upload time), so a replaced, respecced or removed and uploaded again character starts
unbuffed; characters no longer stored are dropped on the next change. The what-if entries are kept the same way
(sessionStorage `myCharacter.whatIf`, a Map per name, tied to `buffMemorySave`, malformed rows dropped:
`parseWhatIfMemory` / `updateWhatIfMemory` in `engine/whatIfView.ts`; a stored stat name must be letters, digits, `_` or
`-`; the cache key `whatIfKey` is JSON of the sorted entries, so no name can make two lists alike). `useCharacterSheet(character)` loads `charsheet.json` +
`itemtext.json` (only on the tabs that call it) and returns `{ status, sheet, unbuffed, withoutWhatIf, availableBuffs, data,
difficulty, setDifficulty, buffs, setBuffs, whatIf, setWhatIf }`; `unbuffed` is the same sheet without buffs and what-if
entries when any are on, for the struck-through values; `withoutWhatIf` the sheet with the buffs but without the entries, the
base of What changes.
Its pure part `computeSheetView` (`engine/sheetViewState.ts`) counts only the remembered selections the character can use
(`usableSelections`: skills of its buff list, one per exclusive group) and never throws: an engine error is
`{ status: 'failed', message }`, which the tabs show as a calm panel (`SheetFailedPanel`) with the stored base values. `sheetCache` computes a SheetData once per bundle pair, a sheet
once per (character, difficulty, buff set, what-if entries; order-free keys `buffsKey` and `whatIfKey`, 24 per character) and the
buff list once per character:
explicit memoisation, because React Compiler memoises per component and each tab would compute again.

**Create a build from this character** (`components/CreateBuildAction.tsx`, `engine/buildHandoff.ts`): navigates to `/builds/new`
with `{ characterSave: { bytes, fileName, sidecarVersion } }` as router state; `CreateBuildScreen` reads it once
(`readSaveHandoff`), hands it to `SaveFileCard` (`initialSave`), which runs the normal "Start from a save file" flow as if the file
had been picked, and clears the history state once the form shows (a reload does not import again). The verified `.d2rl` version
reaches the import panel (`SaveImportReport.sidecarVersion`), which then warns about a different ESR version instead of guessing
from the date. Hidden without the Supabase backend; signed out, it opens the sign-in dialog. `/builds/new` alone is unchanged.

**Gear** (`components/tabs/GearTab.tsx`, `components/gear/gearTiles.ts`): a paperdoll (the shared `src/components/gear/GearDoll`, the
in-game arrangement as CSS grid areas, also used by the builds Compact gear view) of `GearTile`s (icon, name in its quality colour, slot); a Set I / Set II switch (the active set marked and shown first). A tile is a
button: the full All Items tooltip card (`ItemCard`: name links, skill and modifier peeks) shows in a sticky side column on wide
pages and under the section on narrow ones; the active weapon is selected first. The side column starts at a 1024 px page
(`@5xl/page`): `minmax(32rem,2fr)` for the gear (the doll's `max-w-md` plus padding) and `minmax(0,3fr)` for the card, so
the card grows with the Page width setting (owner 2026-11-15: the fixed 18–22rem column was too narrow): 720 px at a
1280 px window (352 before), 931 px at a 1600 px window on Wide, 1123 px at 1920 px Wide, 1507 px at 2560 px Full. Then the Charm Inventory as tiles, the
Ascendancy (the sheet's `facts.ascendancy`, see [Ascendancy](#ascendancy): name, unlocked tiers, Lich King bonus,
Primordial Soulstones, an old stone's reading labelled as such, with the builds' `AscendancyDisplay` card;
`components/AscendancySummary.tsx`), and the mercenary's doll (head, body armor and hands, other slots
when filled) with a Dead badge.

**Skills** (`components/tabs/SkillsTab.tsx`, `components/skills/CharacterSkillTrees.tsx`): the class tree with icons (the
Skills page parts, read-only); a tile's badge is the skill's level from the sheet (hard points + all, class, tab, element,
single-skill bonuses and oskills, + selected buffs such as Battle Command; [Rules](#rules)), dimmed without one; the detail card opens at that level with the
character's level and its hard points in the synergies, and a stepper for a "what if". A level a selected buff changed carries the `?` mark (`SkillBonus.status`) in the table and the
granted-skills list. The **Skill levels** table: hard points,
bonus (with its parts: "all skills +10, class skills +3"; what a game cap cut: "granted by items +3 (+5, at most +3 on your own
class)", "level capped at 110 (115 in all)", from `SkillLevel.uncapped`) and level (`skillBonusById`, sheet rows mapped to `skills.json` ids
through `lootfilter.json` `skillNames`, as before); skills granted by items without hard points under it. **Skill bonuses**: +all
and +class skills, each opening its sources. Then the mouse-button skills and hotkeys. Without the sheet's data the badges show
hard points.

**Combat** (`components/tabs/CombatTab.tsx`): the [Combat tab](#combat-tab) view seeded from the sheet: defense, −% target
defense, Ignore Target's Defense, the character level and the attack rating of a chosen line (`attackChoices`: each mouse-button
skill's main hand, and its off hand only when the engine returns one: dual wielding and a skill that uses the off hand, so no
"Whirlwind, off hand" and nothing for a bow; none: the base attack rating). A failed sheet shows the calm panel. It follows the page's difficulty (and
changing it there changes the Overview's resists), buffs and what-if entries, with the Unbuffed / _Includes buffs_ label and the
what-if badge. The off-hand line of a dual-wielding character adds that weapon's own −% target defense (`attackChoices`:
`targetDefense`, `offHandTargetDefense`; INFERRED, D2's rule that an off-hand weapon's own stats count for its hits only), capped at 100 in the input.

**Storage** (`components/tabs/StorageTab.tsx`, `engine/characterStorage.ts`): inventory, belt, Horadric Cube, personal stash, then
other / corpse / golem items when present, each a collapsible `<details>` of item cards, with the All Items search
(`parseItemSearch` / `matchesItemSearch`: words, item type words, "phrases") over names and stat text.

**Progress** (`components/tabs/ProgressTab.tsx`, `engine/characterProgress.ts`): counters from the `gf` stats (163 `kill_base`
kills, 237 respec points, 235 Relics of Knowledge used, 926 unspent specialization points), the learned perks of each
specialization tree (stats 927-990 via `specializations.json` `perks[].stat`, linked to `/specializations?tree=&perk=`; unlocked when
a perk is learned or 942 `specializationtokencap` is set, INFERRED from one save), the Kill Ledger (`led`) cards with where they
are and a link to `/kill-ledger`, and the Ascendancy (the same summary as on Gear, linked to `/ascendancies?search=`), with an old
Ascendancy Stone (`ast`, before ESR 3.3.04) listed under it when the save still holds one. From the sheet's `facts` (when its
data has loaded): "Where the character is" (difficulty and act, difficulties completed, Anya's scrolls read), the Kill Ledger tier
and boss flags (`ledgerBossName`) and the ascendancy.

**Gear** also shows the mercenary's type, act, hiring difficulty and level from `facts.mercenary` (`mercenaryView`); the level
is labelled as worked out from the experience, not checked in game.

**Banners, never blocks** (`engine/notices.ts`): save age from `assessSaveAge` (the exact version with a matching `.d2rl`, otherwise
"may be older than ESR x" from the date); an unused `.d2rl`; `incomplete !== null` names the part that could not be read and what stays
empty (that part and everything after it); corpses present say the equipped gear may be on the corpse (INFERRED: no real sample).

**Errors**: `CharacterLoadErrorPanel`, the My Stash panel (`LoadErrorPanel`) with the failure point of a `CharacterParseError` (section,
list position, path, item code as on the stash panel, byte / bit offsets; no stats, names or other item contents).

### Item text at the character's level

`renderItemText(item, ctx, { characterLevel })` (stash `engine/items/itemText.ts`): stats whose tooltip says "(Based on Character Level)"
(`isPerLevel`: op 2/4/5 and `descstr2`; `kill_display` is op 2 but counts kills) show `floor(raw × level / 2^op param)`, and per-level
max damage and defense (`item_maxdamage_percent_perlevel`, `item_maxdamage_perlevel`, `item_armorpercent_perlevel`, `item_armor_perlevel`)
go into the damage and defense base lines, their sources summed first. Without the option the output is exactly the stash's. Ground truth
from the in-game tooltip, level 102, Thunder Star (`characterItems.fixture.integration.test.ts`): stored rate 3 → "+306% Enhanced Maximum
Damage (Based on Character Level)", base max 74 × 4.06 + 97 → "One-Hand Damage: 25 to 397".

Player items, including corpse items, use the character's level. Mercenary and golem items stay at the per-level rate: the save holds no
merc level.

Known gaps: the game's "+50% Damage to Undead" line on blunt weapons is not shown (the type data has `blun`, but itemtext.json has no
string for it and how it merges with the item's own undead damage stat is unverified); per-level defense is not confirmed in game the way
Thunder Star's damage is; stat filter values (`statValues`) are not levelled; the page has no stat filters.

## Combat tab

`src/features/character/combat/` (`HitChanceView`, props `{ attackRating?, defense?, characterLevel?, ignoreTargetDefense?,
targetDefenseReductionPercent?, difficulty?, onDifficultyChange? }`): the chance to hit monsters and the chance to be hit by them across the areas, endgame maps and
bosses. The game shows these only after you hit a monster type; here they come from the game files (`combat.json`, see
[GAME-DATA.md](./GAME-DATA.md) "Combat"). The view loads the bundle itself; the props only seed its number inputs (attack rating,
defense, −% Target Defense, Ignore Target's Defense), so it works without a character. An edited input lasts while the prop it
was typed over stays the same (`editedFor`): choosing another hand skill or switching a buff on makes it follow the character
again. With `difficulty` the page owns the difficulty (My Character); without it the view keeps its own (default Hell). Pure logic: `combatRows.ts` (rows, the
inverse helpers), `monsterStats.ts` (shared with the generator), `curveChart.ts` (chart geometry); tests in the same folder,
`build/bundleCombat.test.ts` and `bundleIntegrity.test.ts`.

**The formula** (VERIFIED, `d2rloader/config/celestialrayone.attack-rating.toml`), r = attack rating / defense, two curves
since ESR 3.4. **Your attacks** (`[curve]`): up to r = 5 it is 100·r⁵ / (r⁵ + 5⁵), above it 50 + 50·d / (d + 3) with d = r − 5,
a late tail (d + 1) blended in by smoothstep between r = 30 and 100; whole percents, 100 from 99.5, limits 0 and 100, no level
term (`modifiers/utils/modifierMath.ts` `hitChance`; combat.json `curve`). **Monsters' attacks on you** (`[defense_curve]`,
new in 3.4; ESR 3.3 used the one curve both ways): 100 / (1 + (5 / r)^0.75) rounded down, 50 % at r = 5, no tail and no snap
to 100 (`monsterCurveChance`, `hitChance(…, { attacker: 'monster' })`; combat.json `monsterCurve`). The function reproduces
the config's own table (defense 5 / 10 / 20 / 33 / 50 / 100 / 200 / 400 / 1000 % of the attack rating → 73 / 62 / 50 / 40 / 33 /
23 / 15 / 9 / 5 %, `modifierMath.test.ts`). The config gives no rounding rule and no `snap_to_100_at` for this curve: rounding
down is what makes the table come out, and both are unverified in game. `combatRows.ts` uses the monster curve for the chance
to be hit and the defense goals; the chart draws both (solid yours, dashed the monsters') and the notes under it are written
from the two facts. The character level is shown only to say it does not matter. Not modelled: monsters' −% target defense
(`celestialrayone.monster-target-defense.toml`: stat 116 on a monster now lowers the player's defense, halved; the game's
character screen does not show it either).

**Players** (the original game's rule, kept by ESR; not compared with the game screen): a Players choice of 1 to 8 (the game's player count; `/players 8` sets it in
single player), kept by the view. In Nightmare and Hell a monster's attack rating grows by 8 × (players − 1) / 128 of itself
(`monsterStats.ts` `withPlayerCount`: +6.25 % per player above one, +43.75 % at 8), so the chance to be hit and the defense
goals change; monster defense and level do not, so the chance to hit stays. This is the original game's rule (the D2MOO
decompilation of the 1.10 / 1.14 server: one player count, real or `/players`, feeds life, experience, damage, attack rating
and drops, fixed when the monster spawns). ESR keeps it: the mod's author confirmed (2026-11-11) that player scaling is fully
vanilla except the drops, where every player counts fully (vanilla halves the players outside the party's area), and no ESR
table has a player-count column nor a d2rloader config a player term. Normal is not scaled.

**Monster numbers** (derivation):

1. Pool: levels.txt `mon1..25` in Normal, `nmon1..25` in Nightmare and Hell (VERIFIED columns; that Nightmare and Hell share `nmon`
   is the vanilla engine rule). Left out: treasure goblins (`MonType` treasuregoblin; the Goblin Realm holds nothing else and is
   not listed), ESR's Corrupted Zakarum special spawns (`corruptedzakarum*`, added to every campaign pool like the goblins; their
   archer would otherwise be the strongest attacker of most Hell areas) and `boss` rows (the "clone" bosses some pools list, e.g.
   Factory Director in the Endgame Zones; the real bosses have their own rows). Endgame map levels are merged per zone.
   Champions and uniques come from the same pool: the game rolls a `umon1..25` slot for them, and since ESR 3.4.01
   (`d2rloader/patches/umon-all-difficulties.json`) Normal spawns the monster in that slot of `mon`, Nightmare and Hell
   the `umon` monster, which is the `nmon` monster in all 1,254 slots (VERIFIED: levels.txt at 3.4.01; the patch's own
   description, not tested in game). At ESR 3.4 the patch picked the `umon` monster in Normal too, another monster in 776
   slots of 106 of the 177 areas, so the Normal Champion / Unique rows were right for 3.3.04 and are right again.
2. Monster level: Nightmare / Hell the area's `MonLvlEx(N)` / `MonLvlEx(H)`; Normal the monster's own monstats `Level`; bosses their
   own `Level` / `Level(N)` / `Level(H)` (INFERRED: vanilla engine rules). Champions +2, uniques and minions +3 (INFERRED, vanilla).
3. Defense = monstats `AC*` × monlvl `L-AC*`[level] / 100; attack rating = the best of `A1TH*` / `A2TH*` / `S1TH*` × `L-TH*`[level]
   / 100, rounded down (VERIFIED tables; that the game uses the `L-` expansion columns is the vanilla rule). monlvl.txt ends at 110.
   `noRatio` rows would use the raw columns (none in a pool or the boss list).
4. Champion / unique attack rating bonus: monumod.txt constants "Champion Attack Rating % Bonus" 75, "Unique …" 100, "Minion of
   Unique …" 50 (VERIFIED values; that they multiply the attack rating after the level scaling is INFERRED, it moves results by
   under 1 point). No monumod constant changes defense.
5. A row is the area's median regular monster type (lower middle) with the min–max of its types; chance to hit uses the defense
   spread, chance to be hit the attack rating spread. Champion / unique rows re-scale the stored values to the higher level
   (exact in Nightmare / Hell up to a point of rounding; approximate in Normal, where each monster has its own level).

**Modifiers**: −% Target Defense lowers the monster's defense, halved against uniques and superuniques (VERIFIED: attack-rating.toml
`live_monster_defense` comment) and against act and map bosses (the original game's rule; the owner confirmed it holds in ESR,
2026-11-11). Ignore Target's Defense makes every chance to hit
100 %; whether it fails on bosses as in the original game is unknown, so boss rows say "boss: unsure". monprop.txt `monrandombonus`
(Normal 20 % of spawns +20, Nightmare 30 % +40, Hell 40 % +60, maps 20 % +100) also sets `item_tohit_percent`; the panel shows the
chance to be hit by such a spawn (INFERRED that monster "+% attack rating" applies).

**Not counted**: block and Dodge / Avoid / Evade come after the hit roll (the tab says chance to be hit is the roll only); spells and
skills that always hit do not roll (casters-only pools show "spells only"); terror zones raise monster levels in campaign areas
(bounds in `desecratedzones.json`) and are not modelled; auras and curses on monsters are not modelled.

**Worked examples** (test-fixtures ground truth `_hit-chance/`, recomputed by the generator, pinned by the tests): Death Knight
(`blackknight5`) at Worldstone Keep Level 2 Hell, level 88: defense 3,226, attack rating 65,923 (52,189 before ESR 3.4, which
raised its monstats.txt `A1TH(H)` from 190 to 240; the 3.3 screenshot in `_hit-chance/` still shows the old number); Harbinger of Pestilence, Tier 1
map, level 100: 4,685 / 620,520; The Lich King, 110: 10,500 / 2,743,440; Tier 1 map bosses 4,200 / 1,567,680; Baal (Hell) 6,293 /
153,660. Sanity (ESR 3.4, the monster curve): attack rating 61,474 and defense 73,276 hit a Tier 1 regular 86 % and are hit by
it 59 % (champions 69 %, uniques 71 %; 66 % at Players 8), are hit 23–36 % by the median Hell Act 5 regular (the strongest type
51 %, in Frigid Highlands, Arreat Plateau and Frozen Tundra), 81 % by the Lich King; defense 2,430 is hit 79–95 % by the median
monster of every Hell Act 5 area and map. With ESR 3.3's one curve the same numbers read 76 %, 0 % and 95 %.

**View**: inputs and the difficulty (default Hell) and Regular / Champion / Unique switches in one row; a table per section
(campaign by act, endgame maps by tier in Hell, bosses: act, Pandemonium, map bosses by tier) with monster level, chance to hit and
chance to be hit as text plus a thin meter (colour is never the only signal), champion / unique medians beside a regular row on
wide screens; selecting a row shows its numbers, the curve with your two positions (dataviz palette slots 1 / 2, validated in both
themes) and the attack rating for 75 / 95 % to hit and the defense for 25 / 5 % to be hit against the typical and toughest
monster type. Checked in headless Chrome (light, dark, 375 px and 1400 px) on a scratch route that is not committed.

## Start a build from a save

`/builds/new` has a "Start from a save file" card: pick or drop a `.d2s` and the normal build form opens pre-filled as an
**editable draft**, character stats included. The file is parsed in the browser and not stored; nothing is saved until the user saves the form. No schema
or database change. A parse failure shows the failure point (no item data) and leaves the form usable.

Code: `src/features/character/engine/buildDraft.ts` (`createBuildDraft`, pure), `buildDraftItems.ts` (the item bridge),
`plannedFromSave.ts` (magic / rare items as planned items),
`buildDraftRead.ts` (upload check, never throws); `src/features/builds/hooks/useSaveDraftData.ts`,
`components/SaveFileCard.tsx`, `components/SaveImportPanel.tsx`, `utils/saveImportReview.ts`. The game data is fetched only once
a file is picked (`lootfilter.json` `skillNames` maps a saved skill row to its `skills.json` id).

| Draft field                           | From the save                                                                                                                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build name, class, level, hard points | Character name (editable), class, level, `skills` (zero entries dropped)                                                                                                                                                      |
| Skills text                           | One line from the hand skills and hotkeys: `Attack` and duplicates dropped, item-granted skills kept, swap pair only when it differs                                                                                          |
| Player, Weapon Swap, Mercenary gear   | `gear` (`weaponSets[1]` = swap) and `mercGear`, all included by default. The slot is always the slot the item is in                                                                                                           |
| Runeword base, socket fillers         | The item's own code and name; fillers are all sockets on uniques, mythicals and sets, jewels only on runewords, none on gemwords; a magic or rare jewel as a planned jewel, anything else by its name                         |
| Charms                                | Charm inventory only, one text line with the name and stats at the character's level; only identical rolls merge ("2x …"); Kill Ledger skipped, charms anywhere else are inactive and skipped                                 |
| Ascendancy                            | The saved ascendancy stats through charsheet.json (an old stone the same way), else the stone's name without the sheet data; matched to the Ascendancies page                                                                 |
| Specialization                        | The learned perk stats (`specializationOf`, the Progress tab's `specializationProgress`): the tree with the most learned perks, its perks by stat name, one per row; nothing without `specializations.json` or a learned perk |
| Character stats                       | The [computed sheet](#computed-sheet) for the save's own difficulty, unbuffed, as the variant's `stats` block (`engine/buildDraftStats.ts`); see FEATURE-BUILD-SHARING.md "Character stats"                                   |

**The bridge** branches on quality first, then matches name + the txt row's base code (never a save id across tables: all 270 set
ids are also unique ids, and a ref's `id` is the local table's). Crafted and tempered items become custom items labelled with
their base ("Havoc Finger (Ring)"); magic names already hold it. An equipped quest item (unique id null) is a custom item.

**Magic and rare items become planned items** (Item Planner, `engine/plannedFromSave.ts` `plannedFromSave(item, data)`):
base, quality, item level, ethereal, sockets, the rare's in-game name (a socketed quiver, saved as "Magic Arrows (soc)"
`aq0` / "Magic Bolts (soc)" `cq0`, which bases.json does not have, is planned on Arrows `aq2` / Bolts `cq2` with its one
socket: `SOCKETED_QUIVER_BASES` in the planner's `plannerSockets.ts`), and the prefixes / suffixes / automod (save id − 1 in
`affixes.json`) with the rolls read back from the item's real stat values. A stat one mod rolls gives its roll directly
(fixed entries of other mods subtracted first); a stat several mods roll into is split in affix order, each up to its range,
and marked **estimated** (the summed lines are right, the single rolls may not be). A value outside what the affixes can
roll is clamped, with a note. An item that carries an enhancement's marker stat (`item_corrupted`, `item_anointed`, the
forgings' `item_craftflag` / `item_craftflag2`, `item_meldflag` or a D-stoning / meld `*_cap` stat) and a rolled stat has
its rolls marked **estimated** too, with a note: an enhancement's bonus inside an affix's range cannot be told apart from
the roll. The base defence is the one that gives the saved defence (÷ 1.5 for ethereal); with Enhanced Defense from an
affix none is stored (the planner uses the base maximum + 1, as the game does); Enhanced Defense from an enhancement
keeps the saved base defence. Four prefixes or suffixes on a rare (two on a
magic item) set the extra-affix flag. Socket fillers come over when they are gems, runes or other socket fillers
(`itemtext.socketables`), and a magic or rare jewel as a **planned jewel in its socket** (`plannedFromSave` on the jewel:
the same conversion, its notes carried over as "Socket 2, jewel: …", its estimated rolls marking the host's), in socket
order without gaps (a planned item's fillers fill the first sockets): anything else (a unique jewel, a jewel with an affix
`affixes.json` does not have) is not imported and what follows it moves up a socket, as its note says ("Socket 1: only
gems, runes, other socket fillers and magic or rare jewels can be planned, so the jewel is not imported; the others follow
in order"). A jewel's notes name its socket in the planned item, the same as the save's unless a socket before it was
not imported. Stats the affixes do not write (corruption, anointment,
forging, Dragon Stones, melds, a class base's random skills) are left out, never guessed as enhancements: one note lists
them so the user can add them as enhancements on the slot. `itemProblems` runs on the result with the planner data (so the planned jewels in its sockets are checked too, a
jewel's problem listed once) and its sentences join the notes (the real items break none so far). A planned item with notes or estimated rolls gets an amber review row with them.

**Transformed gloves, belts and boots** (`engine/rolledAsFromSave.ts` `rolledAsFromSave(item, base, data)`): the Ancient
Scroll recipes turn a rare glove, belt or boot into a counterpart and keep its modifiers, and the save does not record the
type the affixes were rolled on. So for a rare one whose affixes do not all fit its own base (item types, automod pool,
class, affix level, as `affixStatuses` judges them), each rare counterpart is tried as the affix base; when exactly one
makes every affix legal the planned item gets `rolledAs` = that base and the note "Read as a transformed item: its affixes
are a belt's (Sash). The save does not record this; it is inferred from the affixes." When several fit, a note names them
and `rolledAs` stays unset; when none fits, the usual problem notes stay. An item whose affixes fit its own base is left
alone (one turned back to its own type cannot be told apart), and magic items never get one. The inference reads the
item's own affixes only: the planned jewels already in its sockets stay as they are (a jewel is never transformed), and
a rare glove, belt or boot with a socketed jewel and another type's affixes imports with both. After it, one
`itemProblems` call with the planner data judges the item on the inferred base and checks the planned jewels in the
sockets. The fixture saves hold 23 rare gloves / belts / boots (29 saves, many of them snapshots of the same
characters): all fit their own base, so none is inferred (`rolledAsFromSave.data.test.ts` covers the cases on the
committed bundles with synthetic items).

**Jewels in the sockets of uniques, mythicals, set items and runewords** (`buildDraftItems.ts` `draftFillers`): a magic or
rare jewel becomes a planned jewel in its place in the ref's `socketed` (the same `plannedFromSave`; its notes and
estimated rolls join the row's review message as "Socket 2, jewel: …", "Jewel socket 1: …" on a runeword (the socket
it is stored in: a filler the validation drops takes none), whose
`socketed` holds its jewels only); a unique jewel, a rune or a gem keeps its name, as does a jewel that does not convert
or every jewel when the planner bundles did not load. A magic runeword's `magicBase` stays without fillers (its jewels are
the ref's `socketed`). The real saves' equipped items hold 3 magic / rare jewels, all in uniques (SpinToWin's ring, two
in EleBowazon's belt): all three convert in place without a note (`buildDraft.fixture.integration.test.ts`); no equipped
magic or rare item has one. Of the 5 socketed magic / rare jewels of all fixture saves (stash included) every one renders
and gives its host the same lines and required level as the real one (`plannerItemText.fixture.integration.test.ts`).
Loose jewels (not in a socket) are not gear and are not imported.

What stays a custom item: crafted / tempered items, items on bases the planner does not cover (charms), and items
with an affix `affixes.json` does not have (an old, no-longer-spawnable row: a planned item silently missing an affix would
be wrong). A **magic runeword** (the Archaeologist perk) stays a runeword ref and gets `magicBase`, the planned magic item
with its sockets but no fillers (the runes are the runeword's; a magic base made in the editor is stored the same way).
The planner bundles (`affixes`, `bases`, `materials`, with `types`, `itemtext`, `runewords` and `stash`) load with the rest of the import's data; if they fail, magic and rare items stay custom items as
before. The ground truth is `src/features/item-planner/engine/plannerItemText.fixture.integration.test.ts`: the simple real
items rebuilt by `plannedFromSave` render exactly like the stash text of the real item, and the 1196 real magic / rare items
on planner bases (the fixture set of 2026-12-22, with the ESR 3.3.04 and the 3.4 shared stash side by side; 423 before the
3.4 stash) convert with no note but "other bonuses" (114, mostly class bases' random skills) and the enhanced-rolls
note (Hand of Justice, D-stoned), 38 estimated.

**A unique row and its base can disagree** (SpinToWin's belt is `bmb` on row 554, Death's Grip, `ymg`): the row is identity only. The
item stays in the slot it is in, gets the note "On Merchant Belt" and an amber review row, because unique refs have no base field.
Same-name variants (Tathamet's Awakening, Ember of Creation, a runeword tie after the socket count) are pre-filled with the closest
one by the item's stats and flagged the same way.

**The review panel** (top of `BuildForm`) lists each unmatched or guessed item with its slot, name, base and rolled stats (session
only, never saved), plus Go to slot, Keep as custom and Clear. Go to slot opens the imported variant's tab when another one is shown;
in the Compact gear view it selects the slot (switching to the Mercenary doll or Set II when needed) and scrolls the doll and the
slot's panel into view, in the Full view it scrolls to the slot's cell. A row resolves itself when its slot no longer holds the imported item;
saving is never blocked. Banners, not blocks: a save from before the current ESR release (`assessSaveAge`), `incomplete` naming what
stayed empty, and a corpse being present (equipped gear may be on it; INFERRED, no real sample).

**Character stats.** `createBuildDraft` takes the sheet data (`charsheet.json` + `itemtext.json`; `useSaveDraftData` loads
`charsheet.json` apart from the other bundles, still only once a file is picked) and puts `toStatsSnapshot` of the unbuffed sheet
on the draft's variant, with the character's name, the save's UTC day (the page shows only the date) and the sidecar's ESR
version when the My Character hand-off knows it; the attack rating of the left button skill with its name (`arSkill`), the max
resists only above 75, zero bonuses left out. The stats are the author's to edit or clear before saving (the form marks changed save-derived numbers as edited).
A missing or broken `charsheet.json`, a failing computation or a parse that stopped inside the player items gives a draft
without stats: the import goes on and the panel says the stats could not be computed. The form's "Fill from a save file"
(`statsFromSaveBytes`, on every variant without stats) uses the same path for the stats alone. The ground-truth SpinToWin save pre-fills every number of its
in-game screen (`buildDraft.fixture.integration.test.ts`).

Measured over the 11 real saves (`buildDraft.fixture.integration.test.ts`): without the planner bundles 79 of 99 equipped items
match a named item (every unique, set, runeword and gemword), and the 20 others are rares and magics; with them all 20 become
planned items (none with an estimated roll or a note) and SpinToWin's two magic runewords (Grand Leon, Hand of Justice) get a
`magicBase`. Not imported: the exact rolls of uniques, sets and runewords, mercenary type and inventory; there is no field for
them. The panel's headline counts the planned items ("Imported from Name.d2s: N matched (M of them magic or rare items with their
affixes), K to review."; the footer says only planned items keep their exact rolls).

## Computed sheet

`computeCharacterSheet(character, data, options?)` (`src/features/character/engine/sheet/`, pure: no React, no fetch)
turns a parsed save into the numbers of the in-game character screen and Advanced Stats, each with the sources it adds
up from. Data: `createSheetData(charsheet.json, itemtext.json)` ([GAME-DATA.md → Character sheet](./GAME-DATA.md#character-sheet)).

| Export                                             | Purpose                                                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `computeCharacterSheet(character, data, opts)`     | `CharacterSheet`: every value a `SheetValue` (`value`, `sources`, `status`, `notes?`), plus `facts`, `warnings`        |
| `listAvailableBuffs(character, data)`              | `AvailableBuff[]`: own cast skills and auras, self-buff procs of active items, that would change the sheet (see Buffs) |
| `listWhatIfStats(data, classId)`                   | `WhatIfStatOption[]`: the stats the What if section offers, grouped, worded as an item tooltip ("+N to Strength")      |
| `listWhatIfSkills(data)`                           | `WhatIfSkillOption[]`: the skills it offers (name, class or item aura, aura, whether it changes a sheet number)        |
| `toStatsSnapshot(sheet, { savedAt, esrVersion? })` | `CharacterStatsSnapshot`: flat numbers with short keys (`v: 1`), about 400 bytes as JSON, for a shared build           |
| `createSheetData(charsheet, itemtext)`             | The lookups (build once per loaded bundle pair)                                                                        |

The labels, short forms and units of the numbers are not here: one table serves the sheet's views and the build stats,
`src/features/builds/utils/statLabels.ts` (`statLabel`, `formatStat`, `DIFFICULTY_NAMES`; it imports only the builds model, so
the builds route never pulls in the character feature for it). The snapshot's `ar` is the attack rating the character screen
shows: the left mouse button skill's main-hand line, else the right's, else the base value without a skill; `ars` names that
skill. Optional keys: `ars`, `blk` (block, with a shield), `buf` (1 with buffs), `mrm` (the magic resist cap, always written
since 2026-11-11) and `ws` (2 on weapon set 2, else absent).

`options.difficulty` picks the difficulty of the resist penalty (default: the one the save is in); `options.buffs`
(`{ skillId, level? }[]`) counts buffs. `AvailableBuff.castSet` and `AppliedBuff.castSet` (1 or 2) mark a cast skill whose
level comes from the other weapon set (see Buffs). `options.whatIf` (`{ stats?: { stat, param?, value }[], skills?: { skillId,
level }[] }`) counts [what-if entries](#what-if) and puts them on `sheet.whatIf`. A `SheetSource` has a `kind` (`base`,
`item`, `set`, `runic`, `quest`, `passive`, `item-aura`, `buff`, `what-if`, `per-level`, `percent`, `attribute`, `class`,
`difficulty`, `cap`), a label, a value, and `item`
(index into `items.player`) or `skill` (skills.txt row) where one applies; the UI names items from the index. Life, mana
and stamina sources are in points with fractions (the pools are 1/256 fixed point), so they add up before the floor.

### Ground truth

Three pairs of in-game screenshots and the save written seconds later, 2026-11-11, ESR 3.3.03
(`test-fixtures/character/ground-truth/*/GROUND-TRUTH.md`, gitignored): Javazon (Amazon 80, Hell act 3), SpinToWin
(Barbarian 102, Hell act 5, dual wield) and Soso (Sorceress 18, Normal act 1, a full set). `sheet.fixture.integration.test.ts`
asserts every number of the character screen and the Advanced Stats the sheet covers: all three match exactly, and on
each the saved current life and mana are at most the computed maximum (less than one point below it; stamina equal).

### Rules

VERIFIED = reproduces the three pairs; INFERRED = follows from the data or D2's rules, not compared with the game.

| Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Status                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| What counts: equipped items of the active weapon set, charms in the Charm Inventory (store page 7). A charm-dedup group (`c11` / `c12`) counts its first charm in save order                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | VERIFIED (order INFERRED)                                 |
| An item gives its own, runeword and socketed stats (a filler's gems.txt column for the host's gem apply type, a jewel's own) and the set bonus lists it carries by pieces worn; sets.txt partial and full bonuses come from the bundle (the save has none)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | VERIFIED                                                  |
| Runic Insight (gf `archaeology_3`): the runes' own modifiers pooled per stat and param, 5% once toward zero, split back by host (the pooling gain to the host that lost most); op 13 stats per host                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | VERIFIED                                                  |
| Ignore Target's Defense: `item_ignoretargetac` summed like any stat (`offense.ignoreTargetDefense`, above 0 = yes; SpinToWin has it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | VERIFIED                                                  |
| Dual wield: a weapon in each hand. A quiver (charsheet.json `quivers`: ESR lists its magic arrows and bolts in weapons.txt) is no weapon: bow + quiver is one weapon and the quiver counts like any item. The off-hand weapon's own IAS, DS, CB, target defense and to-hit (per-level IAS / DS / CB pooled like to-hit) stay off the sheet (`offense.offHand`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | VERIFIED (quivers, per-level: INFERRED)                   |
| Set pieces: distinct set items worn; two copies of one set ring are one piece                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | INFERRED                                                  |
| Ascendancy (ESR 3.3.04+, [below](#ascendancy)): the unlocked tiers of the saved `ascendancy` / `ascendancy_progress` stats (charsheet.json `ascendancies`; `class-skills` = the class's own stat) and the Lich King bonus count as one `ascendancy` source. An old Ascendancy Stone is converted as the plugin does (same ascendancy and tiers), its own stats left out                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | INFERRED; stone: VERIFIED                                 |
| Per-level stats (op 2, base level): floor(Σ value × level / 2^op param), all lists pooled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | VERIFIED                                                  |
| Attributes: (gf + flat) × (100 + attribute %) / 100, then + per-level; the % does not multiply per-level attributes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | VERIFIED                                                  |
| Life: (gf + flat) + trunc(that × life % / 100) + per-level + trunc(per-level × life % / 100) + (vitality above gf) × LifePerVitality / 4. The two truncations are apart: op 11 names both (`maxhp`, `item_hp_perlevel`). Soft-vitality life is not multiplied, except through the Kill Ledger aura's maxhp term (row 852). Mana alike with energy, stamina with `skill_staminapercent`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | VERIFIED                                                  |
| Passive skills: `passivestat` columns at the effective level, only with a `passivestate` (Wisdom of Athulua has none: nothing)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | VERIFIED                                                  |
| Item auras (`item_aura`, level = value): `aurastat` columns on the current totals; their `passivestat` columns on the base (gf) attributes and hard skill points (the Kill Ledger's row 827). aurafilter 0x8000 = enemy only (Conviction): nothing for the owner. The same aura on two items: the higher level only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | numbers VERIFIED, mechanism INFERRED; duplicates INFERRED |
| Skill levels of class skills with hard points: hard + all + class + tab + single                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | VERIFIED                                                  |
| Skill levels of another class's skill or an item skill (an oskill): oskills + all skills + element + single, no class / tab bonus, no cap (D2MOO `SKILLS_GetBonusSkillLevel`). SpinToWin 2026-11-08: Weapon Mastery (an Assassin passive, oskill +10) at 19 with his +9 all skills gives Frenzy the in-game attack rating 67,831 (65,606 at level 10)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | VERIFIED                                                  |
| Skill levels, the rest of D2MOO `SKILLS_GetBonusSkillLevel` / `SKILLS_GetSkillLevel`: + element skills (`item_elemskill`, param = the skill's EType id, charsheet.json `elem`); + oskills, at most +3 on the own class (`OWN_CLASS_OSKILL_CAP`); an own-class skill without hard points that an oskill or an own-class single-skill bonus puts in the list (D2Game ITEMS/ItemMode.cpp adds it, `SKILLS_AddSkill`) gets every other bonus too; the total clamped to 0..110 (`GAME_LEVEL_CAP`, experience.txt MaxLvl). A row whose level rests on one of these is `inferred` (`levelIsInferred`). The element is the skills.txt EType, as the in-game skill tree shows it: ESR's `celestialrayone.dynamic-etype.toml` changes some Warlock skills' element per cast with the Void Blade mastery (Hellfire Lance, Flame Wave, Seeking Flames, Apocalypse fire → lightning; Miasma Bolt, Miasma Chains, Abyss magic → cold; Bind Demon's calc9 also reads 1, fire, while `arsaldiaboloscontrol` is above 0), which the sheet does not follow. The skill shrine's +2 (ESR: +2 / +4 / +6) is not counted | INFERRED                                                  |
| Defense: Σ armour pieces' floor(defense × (100 + own ED% + own per-level ED%) / 100) + flat defense + per-item per-level defense + dexterity / 4, × (100 + `skill_armor_percent` + `armor_override_percent`) / 100                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | VERIFIED                                                  |
| Resists: sum + Anya (+10 per difficulty read) + difficulty penalty (difficultylevels.txt: 0 / −80 / −150), shown capped at min(75 + max resist, 95), floor −1000 (ESR 3.4: `engine-improvements.toml` `resistance_floor`); no penalty on magic; physical capped at 50 + the maximum physical resist stat (ESR 3.4: stat 1091 `maxdamageresist`, `max-physical-resist.toml`), at most 95; a cap above 50 is `inferred` until checked in game                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | VERIFIED                                                  |
| Attack rating: ((dex − 7) × 5 + ToHitFactor + to-hit) × (100 + AR% + the skill's ToHitCalc or ToHit + (level − 1) × LevToHit) / 100. The off-hand line uses the whole to-hit with per-level to-hit pooled over every list (SpinToWin 68,978), only for a skill with skills.txt `weapsel` 3 (alternating: Frenzy, claw skills) or 1; Whirlwind (2) shows one line, a skill without weapsel (Attack) none (INFERRED)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | VERIFIED                                                  |
| Speeds: totals; base attack speed 100 − main-hand weapon `speed` + attackrate; base run/walk 100 − worn armour `speed` + velocitypercent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED                                                  |
| Dodge / avoid / evade capped by the dodge-avoid-evade-cap plugin (75)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | cap INFERRED (no character reached it)                    |
| Buffs cast on the other weapon set (swap, cast, swap back): a level-less cast skill counts at the higher of its levels on the two sets, a tie on the set in hand; the other set counts with the same body gear and charms, the same selections, and resolves Battle Command cast there first. Auras, procs, attacks (`range` h2h / rng / both, `weapsel`), weapon hexes, shape-shifts stay in hand                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | INFERRED, not on any screenshot                           |
| Block (only with a shield): (shield block + `toblock` + charstats BlockFactor) × (dex − 15) / (level × 2), at most 75; weapon block not computed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | INFERRED, not on any screenshot                           |
| Op stats the engine does not apply where they sit are a warning when a target is on the sheet (`consumed.ts`): other op 11 stats (`total_fire_resist`, `totalmaxhp`, `totalattackspeed` …), op 9 `vitality_hidden2` → hpregen, an item defense stat (`item_armor_percent` …) outside an item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | gap                                                       |
| Skill formulas (auras, passives, buffs) read `attackrate`, `velocitypercent`, `otheranimrate` as 100 + modifiers (`BARE_CHARACTER_STATS`, D2MOO `PlayerStats.cpp`): Demonhorn's Edge fire = 2 × IAS, Shadowdancer +10% dodge / avoid / evade per level from the base. ESR's texts ("per 10% base run/walk speed bonus") suggest a 0 base for velocitypercent: a mod-author question                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | INFERRED (no ground truth)                                |

`warnings` also lists items whose level, strength or dexterity requirement looks unmet (a requirement of 0 never; the
sheet still counts them), charms switched off by the dedup, item auras whose skill the bundles do not know (a save from
a newer ESR; an enemy-only aura charsheet.json leaves out is no warning), formula reads the evaluator could not do,
passives that did not settle, and what the buff rules below did.

### Facts

`facts`: the difficulty and act the save is in (header), difficulties completed (Eve of Destruction per difficulty;
agrees with the progression byte on every save), level, experience and the experience of the next level (experience.txt;
null at the cap), gold and stash gold, unspent stat and skill points, kills (gf `kill_base`, INFERRED meaning), respec
points, relics learned (`relic_of_knowledge`), learned perks per specialisation tree, the Kill Ledger tier and boss
flags (`kill_ledger_tier_N` / `kill_ledger_<boss>` on an active item), the ascendancy (`ascendancy`: below) and its
highest tier (`ascendancyTier`), Anya's
scroll per difficulty (quest word 37 bit 7: INFERRED bit, the +10s VERIFIED) and the mercenary: hireling.txt type, act
and difficulty from the header's id, level from the experience (the highest L with Exp/Lvl × L² × (L + 1) ≤ experience:
INFERRED D2 formula, no in-game check), dead flag.

### Ascendancy

Since ESR 3.3.04 the ascendancy is a plugin panel (`d2rloader/config/celestialrayone.ascendancies.toml`): the Ascendancy
Stone is gone and a save holds four character stats, nothing else: 1064 `ascendancy` (1-based index in the toml's
`[[ascendancy]]` window order, 0 = none; not the old stones' uniqueitems order), 1065 `ascendancy_progress` (bits 0–4 =
tiers 1–5, bit 5 = the Lich King bonus, bit 6 = ascended once), 1066 `ascendancy_soulstones` (10 unlock tier 4) and
1067 `ascendancy_orb` (the Orb of Creation consumed). The plugin applies the unlocked tiers' properties on the host in
every game and saves none of them. `engine/sheet/ascendancy.ts` `readAscendancy` decodes the stats into
`facts.ascendancy` (`source: 'save'`); `activeItems.ts` adds the unlocked tiers' stats from charsheet.json (each tier's
properties as saved stats, `class-skills` as `item_addclassskills` of the character's class, the `lich_king` properties
with bit 5) as one contribution of kind `ascendancy` ("Blademaster ascendancy, tiers 1–4"). Its auras (the tier 3 / 4
`aura-hidden` skills) are item auras of that source; with the Lich King bonus their formulas read `lichkingbonus` 1
(`*(100+stat('lichkingbonus'.accr)*10)/100`: +10% to the tier 3 / 4 scaling), so the bonus is applied, not only shown.
An index this app's data does not know is a warning and counts nothing; the orb consumed without a choice shows as such.

A save from before 3.3.04 still holds the stone. The plugin turns it into the saved stats when a character with no
ascendancy enters a game holding one: the stone's uniqueitems row (`legacy_unique`) picks the ascendancy, its stats
676 / 677 / 678 / 680 the tiers 2–5 (tier 1 always), 919 the soulstones (10 also give tier 4) and 826 the Lich King
bonus; then it removes the stone. The sheet does the same with the same data (`source: 'stone'`): the stone in the
Charm Inventory first, else one anywhere on the character (the toml says "holding"; INFERRED), and that stone's own
stats no longer count. The old SpinToWin ground truth (a Blademaster tier 4 stone) keeps every number: the toml's
Blademaster tiers are the stone's stats (the toml equals the 3.3.03 cube rows for 72 of the 75 tiers: Soul Warden 4,
Stance Dancer 4 and Mana Warden 5 differ). The owner's 3.3.04 SpinToWin save
(`test-fixtures/character/ground-truth/spintowin-3.3.04/`, gitignored) decodes as Blademaster tiers 1–4, no Lich King,
10 soulstones, the orb used, no stone and no warning; no in-game screenshots of it yet, so the 3.3.04 path is INFERRED.

Ranges: the toml writes some properties as `min..max`. None is a random roll: `dmg-norm` / `dmg-bleed` set the min and
the max stat, the procs (`hit-skill`, `gethit-skill`, `att-skill`) take chance and level. A real roll would keep the max,
as the set bonuses do (`savedStatsReader`, with a generation warning). The procs are not offered as buffs (the buff list
reads procs from items only). Note: the toml's `dmg-norm` expands to `mindamage` / `maxdamage` only, where the old stone
also carried the secondary and throw damage stats; the sheet shows no weapon damage, so no number changes.

### Buffs

Not in the unbuffed sheet: cast buffs and auras, shrines, elixirs and potions, conditional states (charges, a
whirlwinding Barbarian), mercenary auras. `listAvailableBuffs` lists the character's own non-passive skills with a
level (hard points, +skills, oskills) whose aura or passive stats reach it (`affectsOwner`: an aura, or a skill without a
target filter; not a curse, not a summon) and change a number on the sheet, evaluated at the level it would count at (a column
that gives 0 there does not count: Maul's run speed and leech need Shared Savagery, so a Druid without it is not offered Maul),
and the self-buff procs of its active items
(`kind: 'proc'`, with the item, level and chance). Each skill is listed once: the own skill unless a proc gives a
higher level, with `items` (every active item that procs it); `exclusiveGroup` marks single-choice groups (below).
Shrines are out of scope, the skill shrine too (the engine's +2 while its state is on; ESR's shrine-rework.toml makes it
+2 / +4 / +6 all skills on Normal / Nightmare / Hell, the plugin adding `item_allskills` for the rest).

`options.buffs` counts a buff's `aurastat` columns (and the `passivestat` columns of a non-passive skill) at its
effective level, or the given `level` (needed for a proc), on the current totals. The whole sheet is re-evaluated until
it is stable, so Battle Command's +skills raise Battle Orders and itself (the recast rule). A charge skill counts as its
state at that level (INFERRED). A buff the character has no level in and no `level` was given for is skipped with a
warning, and so is a selection of a skill the character cannot use (no level of its own, no active item that procs it or
gives it as an aura: a remembered selection of another character must not change the numbers). Cross-check, not ground truth: Dudu's save was written shapeshifted, and with Werewolf (+12% life) the computed
maximum life equals the saved current life exactly. A Battle Orders save (the old SpinToWin fixture) is consistent
(current ≤ computed maximum) but not full, so not exact.

The selection rules (INFERRED from D2's one-state-per-skill rule, no buffed ground truth):

- One instance per skill: selections of one skill count once, at the highest level (a level-less selection counts the
  effective level); an item aura and the same skill selected count once, the higher level (a warning says which).
- Exclusive groups (`AvailableBuff.exclusiveGroup`, `exclusiveGroupOf`): `aura`, an own aura (skills.txt `aura` 1),
  one at a time; `shapeshift`, a skill whose `aurastate` is a states.txt morph state (`transform` 1, `gfxtype` 1:
  Werewolf, Werebear, Elemental Form; charsheet.json `shapeshift`), one form at a time. Item auras are apart. Only the
  last selected buff of a group counts, with a warning. Not used: states.txt `group` (Fade / Burst of Speed share 2, but
  so do Werewolf and Maul's state 3) and skills sharing one `aurastate` (Power Overwhelming / Omnipotence).
- Stats: a buff stat no sheet value applies (outside `consumed.ts`: damage, `item_armor_percent` from Call of the Wild) is
  named in one note for all buffs, as the item tooltip words it ("Buff effects this sheet has no number for: Frenzy (level 21):
  +416% Enhanced Damage; …"; control stats without a description are left out), and `listAvailableBuffs` lists only applied
  stats that are not 0. Call of
  the Wild's `item_armor_percent` is op 13 (a percent of an item's own base defense; ESR's enhanced-damage-fix keeps the
  game's decision for defense), so how it reaches a character is not established: not applied.
- `unverified` is structural: every object with a `status` (sheet values, resists with `raw` / `cap`, hand lines, skill
  levels, the off-hand stats) that differs anywhere from the unbuffed sheet (values, sources, caps, levels), or has no
  counterpart there (array entries matched by skill and hand), is `unverified`. A test walks every number of the sheet.

Shape-shifted forms (`engine/sheet/forms.ts`; the rule is the owner's, 2026-11-11: a shape-shifted character can use only the
skills made for that form and the ones every form allows, also when an item gives the form). skills.txt says which:
`restrict` blank = usable unshifted only (Frenzy, Zeal, Holy Armor), 1 = in any form (Battle Orders, the paladin auras, Attack),
2 = only in the forms of `State1-3` (Feral Rage: wolf; Maul: bear; Primal Savagery, Fire Claws: wolf or bear; Firestorm:
elementalform); a shape-shift's own state is its `aurastate`. charsheet.json carries `restrict`, `State1-3` and the
shape-shifts' `aurastate`.

- The form (`Computed.form`): the selected shape-shift, else one an item aura or a what-if entry gives.
- A buff of a form (`AvailableBuff.needsForm`: "Werewolf or Werebear") counts only while one of its forms is on; otherwise it
  is left out with a warning and listed in `sheet.blockedBuffs` (the Buffs card says "Not counted: it needs Werewolf form.").
- A buff for the unshifted character that works while attacking with it (`unshiftedOnly`: `restrict` blank and an attack by
  `range` / `weapsel`: Frenzy's charges, Whirlwind) does not count while a form is on. A cast one (Holy Armor) still counts:
  INFERRED, it was cast before changing form and the form does not end it. A proc is the item's cast: no form rule.
- Mouse-button skills (`HandAttackRating.formProblem`, `handFormProblem`): the attack rating line stays (the save has the
  skill on that button) with "Not usable now: needs Werewolf form" / "cannot be used in Werewolf form", on the Overview
  and in the Combat tab's attack choice. Here every `restrict`-blank skill is unusable in a form.

Buffs cast on the other weapon set (`engine/sheet/otherSet.ts`, INFERRED, no in-game check yet): the classic pre-buff is
to swap to weapon set II (a Call to Arms, a shield with +skills), cast Battle Command and Battle Orders, and swap back; the
buff keeps the level it was cast at.

- `listAvailableBuffs` also evaluates the character with the other weapon set in hand (`otherWeaponSet`: the same body gear
  and charms, the other set's hands; only when something is equipped there). A cast skill that set gives alone or at a higher
  level is listed at that level with `castSet` (1 or 2); a tie stays with the set in hand (no `castSet`).
- Which skills (`castOnSwap`): own cast skills only. Not an aura or a passive (an aura needs its gear in hand), not a proc
  (the item must be in hand), and no skill that attacks with the weapon in hand: skills.txt `range` `h2h` / `rng` / `both`
  (charsheet.json carries `range` for every skill whose stats reach its owner: Frenzy, Zeal, Smite, Feral Rage, Berserk,
  Lightning Fury) or a `weapsel` (Whirlwind and Fire Whirlwind are range `none` but swing the weapon): their effects are up
  while attacking, at the fighting set's level. Cast skills are range `none` (or `loc`): Battle Orders, Battle Command,
  Shout, Enchant, Cold Enchant, Fade, Venom, Burst of Speed, Energy Shield, the armors, Eagle Eye. Not a skill whose
  stats belong to the weapon in hand (`passiveitype`: the Warlock's Hex: Bane / Purge / Siphon "hex your weapon").
- Shape-shifts (Werewolf, Werebear, Elemental Form) are cast skills like the others: a form the other set gives at a
  higher level (its +skills, or an item there that gives the form) is listed "cast on weapon set II" and kept after
  swapping back. INFERRED from D2 (a form is a timed state and the character can swap weapons in it); not checked in game.
- `options.buffs`: a selection without a `level` counts at the higher of the two sets' levels. The two sets resolve each
  other until stable (`computeBuffed`): the other set's computation with the same selections gives each cast its level
  there (Battle Command cast there raises itself and Battle Orders cast there; a Battle Command cast in hand at a higher
  level counts there too), and the set in hand counts the cast at that level, its columns evaluated with the other set's
  stats and levels (as at the time of the cast). `AppliedBuff.castSet` and the buff's source label ("Battle Command (cast
  on weapon set II)") say it. A given `level` wins (no `castSet`), and a skill only the other set gives is usable at it.
  Nothing else of the sheet changes: its skill levels, hands and items are the set in hand's.
- No change when the other set is empty or gives nothing higher: the sheet is the set-in-hand-only one, bit for bit
  (`sheet.fixture.integration.test.ts` compares every real save with its other set stowed).
- Real saves (2026-11-11): only Javazon has gear on the other set that raises a cast skill: Call to Arms on set II
  (+3 all skills, +25 Battle Orders, +20 Battle Command) gives Battle Orders 36 and Battle Command 31 (her +11 all skills
  on set II count on another class's oskills; set I has neither) and Eagle Eye 12 (9 on set I). With Battle Orders and
  Battle Command (Battle Command raising itself to 35 and Battle Orders to 40): life 1,550 → 3,462, mana 234 → 558,
  stamina 813 → 1,902, +all skills 8 → 12 (predictions for the in-game check; before 2026-11-14 the sheet gave oskills
  of another class no +all skills: 25 / 20, life 2,893).

### What if

`options.whatIf` (`engine/sheet/whatIf.ts`) adds stats and skills the character does not have, to see what an upgrade would
change. Nothing is written anywhere but this browser tab's session. All INFERRED (no ground truth; they are the engine's own
rules applied to made-up inputs):

- **Stats** count as if a charm in the Charm Inventory carried them: one contribution (kind `what-if`, label "What if")
  through the item path, so attribute and life percents, per-level stats, caps and the off-hand split behave as for an item
  stat (a test compares with a real charm). Values are item units (life in points), whole, ±100,000, may be negative; 0 is
  left out. Three groups expand like an item tooltip folds them: `all-resists`, `all-max-resists`, `all-attributes`.
  `item_addclassskills` takes the class as `param`. An unknown stat is a note, never a throw. Ignore Target's Defense is a
  yes / no stat: the panel always gives 1; a stored 0 or less reads "No Ignore Target's Defense (taken away)".
- **Skills** count like an aura an equipped item grants (`item_aura` at that level): aurastat columns on the current totals,
  passivestat columns on the base values, the source kind `what-if`. Allowed for a non-passive skill whose stats reach the
  owner (`affectsOwner(…, 'cast')`, the buff list's test), whether or not the character has it (a buff of a skill the
  character cannot use is skipped; a what-if skill is not). Apart from the own-aura and shape-shift groups, like item auras.
  One instance per skill: the highest level of the what-if entries, an item aura of the skill and a buff of it (notes say
  which counted, naming the what-if entry or the item). A passive, a curse or an unknown skill is a note. A skill not
  counted is left out of `sheet.whatIf.skills` (and so of Copy as text) and listed in `sheet.whatIf.skipped` with the reason
  ("your buff counts at level 30, and only one counts").
- **Buffs cast on the other weapon set**: `computeBuffed` passes the entries to every computation of both sets, as a
  charm and body gear count on both: a what-if +all skills, +class skills or Battle Command aura raises a swap cast's level
  on the other set too, when it raises the skill there at all (an oskill of another class gets +all skills too: Javazon's
  Battle Orders 40 and Battle Command 35 from Call to Arms go to 41 and 36 with her own skills, life 3,462 → 3,500). A stat that does not touch skill levels leaves the casts as they are, so What changes then
  lists only that stat's effect (Javazon, +50 dexterity: dexterity, defense, block, attack rating). Tests: a synthetic
  Barbarian with +3 all skills on set II (`whatIf.test.ts`) and Javazon (`whatIf.fixture.integration.test.ts`).
- What a skill adds that the sheet has no number for is on `sheet.whatIf.skills[].unshown` and in a warning ("What-if
  effects this sheet has no number for: Concentration (level 6): +125% Enhanced Damage").
- Every number the entries change is `unverified`, by the same structural diff as buffs (against the sheet with neither).
- Pickers: `listWhatIfStats` offers the sheet stats (`consumed.ts`) that make sense to type, in eight groups (attributes,
  life and mana, defense, resistances, speed, attack, skills, other), not the per-level, single-skill, skill-tab or oskill
  stats. `listWhatIfSkills` offers every class's skills above that add something an item tooltip can name at level 20 (a
  control stat alone, Fire Bolt's, does not count), damage-only ones marked "no number on this sheet" (Concentration, Might),
  and the item-only auras (no class) that change a sheet number: 94 in ESR 3.3.03 (worked out once per data). Both pickers
  show every option without typing (`ComboPicker` `maxResults` set to the list's length; the list scrolls).
- The build hand-off and `toStatsSnapshot` never see the entries: `computeBuildStats` computes its own plain sheet (a test).

Sanity case (`whatIf.fixture.integration.test.ts`, SpinToWin 2026-11-11): a level 6 Concentration aura changes no sheet number
(+125% Enhanced Damage, off the sheet); +100 Strength gives Strength 986 → 1,217 (× 2.31 from 131% strength bonus) and +1 to
every max resist (79 → 80) through the Wooden Skin item aura (max resists = strength / 1000); Battle Orders level 20 gives life
6,080 → 8,363, mana 791 → 1,397, stamina 884 → 1,679 and replenish life 2,459 → 3,159.

Skills group of the stat picker (`listWhatIfStats` → `classSkillStats`): after "+N to All Skills" and "+N to <Class> Skill
Levels" come the class's three skill tabs (`item_addskill_tab`, param `class << 3 | (tab − 1)`: "+N to Combat Skills (Barbarian
Only)") and every skill of the class by name (`item_singleskill`, param = the skill row: "+N to Frenzy (Barbarian Only)"); the
option id carries the param (`item_singleskill:574`). As on an item, a single-skill bonus counts only for a skill the character
has a point in. Another class's skill is added in "Auras and skills" at a level instead (an oskill would need its own buff
switch).

### Open in-game checks

Not yet compared with the game: buffed screens (warcries, auras, shape-shifts, buffs cast on the other weapon set), a
bow with a magic quiver, a Nightmare character, block chance with a shield, a mercenary's level, an item with an unmet
requirement, hit chance in a map (with `/players`), and the rare save contents no save has shown yet.

Engine questions without a planned check: the same aura from two items, and from an item and the
skill; the off-hand weapon's per-level IAS / DS / CB; Call of the Wild's defense (whether its Enhanced Defense % reaches
the character's defense); a dual-wielding character's plain Attack (no `weapsel`): one attack rating line or two; a
character above the dodge cap.
