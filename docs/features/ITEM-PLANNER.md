# Item Planner

`/item-planner` (Items menu) plans a magic or rare item: a base, the quality, the item level, the affixes with every roll,
the extra-affix perk, sockets with their fillers and the enhancements. The page shows the item as the game's tooltip would
(exact numbers), says what is not legal about it, keeps items in the browser and shares them as a code or a link. It works
signed out and without Supabase. Gear only: weapons (quivers included), armour, rings and amulets; no crafted items,
charms or jewels.

## The page

- **Crafter** (left; `ItemCrafter`, controlled, see below), in the order a player thinks:
  1. Base: a searchable picker of the planner bases (`isPlannerBase`) with the item icon, and Clear. Changing the base
     keeps what still fits (see Rules and numbers) and a toast says what it removed (`baseChangeMessage`: "Changed the
     base to Dragon Shield: removed 1 affix that cannot roll on it and the enhancements (they depend on the item type).").
  2. Quality and level: Magic | Rare (only what `baseQualities` allows), item level 1–99 (default 99) with a field and a
     slider that show what is typed or dragged at once but change the item only when done (the field on blur or Enter,
     the slider on release), so a value on the way ("9" on the way to "99") never cuts sockets; the affix level shown as on
     the Affixes page, Ethereal (weapons and armour only, `canBeEthereal`), base
     defence (armour: the base's range; with Enhanced Defense the field shows the fixed value, disabled, with a note),
     the rare name (optional).
  3. Affixes: first the extra-affix perk checkbox when `extraAffixPerk(base)` applies ("Scribe's Blessing (Blacksmith):
     one more affix" / "Hidden Potential (Jeweler): one more affix"; with it on, one more prefix or suffix can be added
     once the quality's slots are full, its row tagged "extra affix"), then Prefixes and Suffixes blocks with the
     quality's slots (1 + 1 or 3 + 3). Each block heading shows the real count ("Prefixes (3 of 1)" for a loaded magic
     item with three prefixes, in the warning colour when past the limit). A filled slot shows the affix name (a
     nameless automatic modifier is "Automatic modifier": its stat line follows), its level span and required level, one
     line per mod at its roll, and for a rollable mod (`isRollableMod`) a number input and a slider limited to
     `modRange`; Replace and Remove. After a pick, focus moves to the new row's first control. A picked affix that is not
     legal where it is gets its reasons under it; an outdated one is a row "Outdated affix: <name>" with Remove.
  4. Automatic modifier (optional): only when the base has an automod pool (or the item has one); one pick. A short text
     says what it is: some bases can roll a modifier of their own, apart from the prefixes and suffixes, without a name on
     the item (its stat shows among the item's lines); pick it if your item has one. It does not say every such item has
     one (unverified).
  5. Sockets: 0 to the base's limit at the item level (`socketCapAt`); disabled with a note when a Socketed affix sets
     the count. One filler picker per socket, in socket order (a socket can be filled once the one before it is).
  6. Enhancements (`EnhancementsEditor`, on the builds' craft logic: `craftPickerGroups`, `renderCraft`, `addCraft` /
     `removeCraft` / `setCraftUses`): the note that they are listed under the item, not added into its numbers, then one
     block per kind in a fixed order (`plannerEnhancements.ts`): Corruption, Anointment, Forging, D-stoning (Dragon
     Stones), Gem melding. Each block has its own picker limited to that kind and shows its current choices with their
     bonus lines (the title without the kind, `entryTitle`); Corruption, Anointment and Forging hold one choice (Pick, then
     Replace and remove), D-stoning and gem melds stack (Add, − / + uses, remove). A kind that offers nothing for the base
     (and has no entry) is left out; a base without a gear slot (`baseSlot`) gets a note instead. At most 8 enhancements.
     The build editor keeps its own compact `CraftsEditor` / `CraftsDisplay`.
- **Affix picker** (`AffixSlotPicker`, a dialog): search over name and stat text; the affixes that can roll first, then
  the blocked ones greyed out and not selectable (`aria-disabled`: still focusable, so keyboard and screen reader users
  reach their reasons; activating them does nothing), each with its reasons in plain words (`affixBlockText`). Affixes
  blocked because they are for other item types (reason `type`, or `automod-pool` for automods) are hidden behind "Show
  affixes for other item types" (off by default; the count of hidden matches is shown). Each row: name, level span,
  required level, "<Class> items only", the stat text with its ranges. 50 rows rendered, "Show more" adds 50. Replacing
  judges the alternatives as if the replaced affix were gone (its group and slot do not block them).
- **Preview** (right, sticky on wide pages; `PlannedItemPreview`): the `itemProblems` list as a warning when the item is
  not legal (an item loaded from a code can be anything `asPlannedItem` accepts); the card in the stash item cards' look
  (icon, name in magic blue / rare yellow, the base name under a named rare, base lines, stat lines, text mods, socket
  fillers with their lines, outdated affixes with a remove button, the enhancements under one "Enhancements" heading
  with a small sub-heading per kind in the same fixed order, quality and item level); a long rare name wraps; the view's
  `notes`. With enhancements the required level line reads "(before
  enhancements)" and a note says they are not included in the numbers.
- **My items** (`PlannerLibrary`): Save item (a new entry labelled with the item's display name), Update "<label>" for the
  entry the item was loaded from or saved to, Save as new, Copy code, Copy link; per entry Load, Rename (inline), Copy
  code, Copy link, Delete (confirm dialog). A "Paste a code or link" field loads an item, with one message per decode
  failure (`format`, `newer`, `invalid`).
- **Asking before work is lost**: loading a library entry, loading a pasted code, opening a `?item=` link and Clear ask
  first (the shared confirm dialog: "Keep my item" or load / open / clear) when the working item is not empty (it has
  affixes, sockets, enhancements or a name: `isEmptyPlannedItem`) and is either unsaved or changed since it was saved
  (`hasUnsavedWork`, compared after both are normalised). Otherwise they act at once.
- **Two tabs**: every library change re-reads the stored library and applies the change to it
  (`changePlannerLibrary`), and a write from another tab (`storage` event) refreshes the list (`usePlannerLibrary`), so
  two open tabs never drop each other's saved items. The working item (draft) is per tab as it was last written: a tab
  opened later restores the last written draft.
- A collapsed "What the planner does not model" section under the intro holds the general limits (below).
- Narrow pages stack the crafter, then the preview and the library. While editing, a small sticky summary at the top of
  the crafter column (`PlannedItemSummary`: icon, the name in its quality colour, Defense / damage lines, required
  level, the problem count) keeps the result in view; tapping it scrolls to the preview. Wide pages do not show it.

## Data model: `PlannedItem` (`model/plannedItem.ts`)

```ts
interface PlannedAffix {
  k: 'p' | 's' | 'a';
  id: number;
  name: string;
  sig: string;
  rolls: number[];
} // id = Affix.id (0-based txt row); sig = affixSignature(affix)
interface PlannedItem {
  v: 1;
  base: string; // bases.json code
  q: 'magic' | 'rare';
  ilvl: number; // 1..99
  eth?: true;
  def?: number; // chosen base defence (armour)
  affixes: PlannedAffix[]; // pick order; at most one automod (k 'a')
  extra?: true; // extra-affix perk
  sockets?: number; // omitted when 0
  socketed?: string[]; // filler codes in socket order, at most `sockets`
  crafts?: CraftAnnotation[]; // the builds' enhancement annotations
  name?: string; // rare only, 1..60 characters
}
```

`asPlannedItem(unknown)` is the only way in: it checks shape and ranges (no game data), drops unknown keys and rebuilds the
item with a fixed key order, so its JSON is stable. One roll per mod (`rolls[i]` for `affix.mods[i]`), default `mod.max`;
the roll of a mod that is not rollable is stored but ignored. Affix identity is kind + id + the stored name + the
signature `sig` (`plannerStats.ts` `affixSignature`: the affix level and its mods' property codes with their params,
e.g. `"48:ac%"`, `"30:pierce-cold"`; at most 69 characters in ESR 3.3.04): 397 kind + name pairs repeat in the data,
some as different stats or tiers under one name (`of Sentence` s277–s300: fire / cold / lightning / poison pierce;
`Puncturing` p63–p69; `Vile` p847–p851). `resolvePlannedAffix`: the same kind and id with the same name and signature
is that affix; otherwise the only affix of that kind with that name and signature (ESR inserted or removed a row, the id
moved); otherwise the affix is outdated (shown, left out of the numbers, removable). A changed level or mod list makes a
stored affix outdated rather than silently a neighbour. Every way in normalises the ids once (the reducer's `load`): a
library entry, a pasted code, a link and the draft restored from this browser; duplicate checks compare resolved
affixes.

## Share code and link (`engine/plannerCode.ts`)

- Code: `ESRI1-` + base64url (no padding) of the item's UTF-8 JSON. No dependency (TextEncoder, btoa / atob).
- Link: `/item-planner?item=<code>` under the app's base path (`copyItem.ts` `absoluteItemLink` uses
  `import.meta.env.BASE_URL`). The page reads it on arrival (core `useUrlArrival`: also when a link arrives while the
  page is open, the same link again included), asks first when work would be lost, and always removes the parameter
  (`replace`), whether the item is opened or kept.
- `decodePlannedItem(text)` trims, accepts a bare code or any pasted link containing `item=`, and returns
  `{ ok: false, reason }`: `format` (not a code, bad base64 or JSON, over 8 000 characters), `newer` (`ESRI2-`… or
  `v` > 1), `invalid` (JSON that `asPlannedItem` rejects).

## Storage (localStorage)

| Key                               | Value                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `item-planner/library`            | `{ version: 1, entries: { id, label, createdAt, updatedAt, item }[] }`, newest first, ≤ 200 |
| `item-planner/library.unreadable` | a copy of a stored library that does not validate, kept once before a fresh one is written  |
| `item-planner/draft`              | the working item (`PlannedItem` or null), validated with `asPlannedItem` on read            |
| `item-planner/draft-entry`        | the id of the library entry the working item was loaded from or saved to (for Update)       |

The library is validated as a whole (`asPlannerLibrary`): one malformed entry (for example written by a newer version)
makes the stored value unreadable, which is backed up instead of being overwritten entry by entry.

## Rules and numbers

- Edits go through one pure reducer, `reducePlanner(state, action, rules)` (`engine/plannerReducer.ts`): it keeps the item
  well formed and within the slot limits and returns the same state for an action that would break `asPlannedItem`.
  One socket rule for every action (`syncSockets`): a Socketed affix sets the count, else the chosen count; either is
  capped at the base's limit at the item level, and fillers past the count are dropped. So lowering the item level lowers
  a chosen count too (Ancient Armor with 5 sockets at item level 1: 3), and raising it again does not bring the cut
  sockets or fillers back. An item level change never removes an affix: an affix the new level does not allow stays and
  is reported ("Item level too low / high"). Magic keeps the first prefix, the first suffix, the automod and, with the
  extra-affix perk, the next prefix or suffix in pick order; turning the perk off drops the overflow.
- Changing the base keeps the item level, the quality where allowed, Ethereal, the perk and the rare name; the picked
  affixes that the picker would still offer on the new base at the current item level and quality (`canAddAffix`,
  judged in pick order, so the result has no slot or group problem) with their rolls; the sockets and fillers up to the
  new base's limit. The other affixes (outdated ones too) are dropped and the enhancements cleared (they depend on the
  slot and item type); the crafter's toast says what was removed. The base defence starts at the new base's best.
- Legality (`engine/plannerLegality.ts`) is shown, not enforced: `affixStatuses` gives every plannable affix (spawnable,
  with text) the reasons it cannot be added (`type`, `alvl-low`, `alvl-high`, `group` across all picked prefixes and
  suffixes, `not-rare`, `class`, `slots-full`, `automod-pool`) and every picked affix the reasons it is not legal
  (`outdated` too); `itemProblems` lists the whole item's problems as sentences. The affix level is the vanilla
  `affixLevel` of the Affixes page. Slot limits 1 + 1 / 3 + 3; with the perk one affix past them in total.
- Numbers (`engine/plannerItemText.ts`): the item becomes a synthetic saved item (`plannedToStashItem`) and the stash
  text engine writes the tooltip (`renderPlannedItem`): affix stats at their rolls (`engine/plannerStats.ts`), ethereal
  ×1.5 defence / damage and −10 requirements, enhanced and flat damage / defence, required level, sockets, socket fillers'
  stats for the base's gem apply type. Enhanced Defense sets the base defence to the base's maximum + 1 (checked against
  the fixture saves: every magic / rare / crafted armour with Enhanced Defense has it).
- Enhancements are listed lines (`renderCraft`), never added into defence, damage or required level: their outcomes are
  text and property mods without stat ids.

## Not modelled (shown under "What the planner does not model" or as the item's notes)

- ESR's own affix level formula (the vanilla one is used, as on the Affixes page).
- Whether an item always gets an automatic modifier (the pick is optional).
- Which socket counts each socketing method reaches (the count goes up to the base's limit at the item level).
- Whether a rare item can take each enhancement; enhancements are not added into the numbers.
- Random class skills of class bases (staffmods), durability, inferior / superior quality, the class-specific required
  level of class affixes, per-level bonuses inside damage or defence, a quiver's quantity.

## Game facts not verified

Never stated as fact in the UI; to check in game:

1. ESR's affix level formula (the vanilla `affixLevel` is used).
2. Whether every magic / rare item with an `autoGroup` always gets an automatic modifier.
3. Enhanced Defense setting the base defence to maximum + 1: verified against the fixture saves (see Rules and numbers),
   so the crafter states it; not checked in game.
4. Ethereal on magic / rare items: which bases can be, and their durability.
5. Which socket counts each method reaches on magic / rare items; whether a ring or amulet can have a socket (their
   socket caps are 1).
6. Corruption, forging and anointment on rare items.
7. The class-specific required level of class-locked affixes.
8. Whether the extra-affix perk's affix can be a second automatic modifier (assumed no).
9. (Build planner, later) a magic runeword showing magic and runeword stats together; jewel sockets in a magic runeword.

## `ItemCrafter` for other screens

```ts
interface ItemCrafterProps {
  value: PlannedItem | null;
  onChange: (item: PlannedItem | null) => void;
  data: PlannerData; // usePlannerData()
  slot?: PickerSlot; // limits the bases to this gear slot's group (baseSlot)
  hideEnhancements?: boolean; // leaves out the Enhancements section (the build editor's dialog)
}
```

No store, route or Supabase dependency; the affix picker is its own dialog. `usePlannerData()` loads `affixes`, `bases`,
`types`, `itemtext`, `materials` (`useGameData`) plus the enhancement data (`useCraftData(true)`, loaded separately) and
returns `PlannerData`: a `PlannerRules` and `PlannerTextData` in one, the types by code, the socket filler options. A
socket filler or base code the data does not know (also a crafted one such as `constructor`) renders without stats and
is noted ("No stats are known for the socket filler …", "This item's base … is not in the current game data"): the
stash text engine looks codes up as own properties only.

## In builds

A build slot can hold a planned item (`{ "type": "planned", "name", "item" }`), and a runeword can be made in a planned
magic item (`RunewordItemRef.magicBase`, the Archaeologist perk Power Overwhelming). The build stores the whole item, so
every viewer sees it without local data; the build's slot crafts are its enhancements (the item's own `crafts` are
stripped). Shapes, validation, refresh and diff: builds-feature-docs/FEATURE-BUILD-SHARING.md ("Planned item",
"`magicBase`"). The build page and the editor draw such items (the builds' `PlannedItemBuildCard` and
`MagicModifiersBlock` reuse `PlannedItemTooltip`, the preview without the enhancements block and the editing buttons).

The build editor's slot picker (every slot: player, weapon swap, mercenary, alternatives; Full and Compact view) has
three ways in (FEATURE-BUILD-SHARING.md, "Planned items in the picker"):

- **Craft an item**: `PlannedItemDialog` (builds) hosts `ItemCrafter` with `slot` and `hideEnhancements`, beside
  `PlannedItemPreview` (stacked with `PlannedItemSummary` on narrow screens). It loads `usePlannerData()` when it opens,
  edits a local draft and writes to the build only on "Add to build" / "Save changes"; leaving with changes asks first.
  "Save to my items" adds the draft to this library (the same `item-planner/library` as the page).
- **My items**: the library entries that fit the slot (`baseSlotGroups` of the base), searched by label and name.
- **A pasted code or link** in the picker's search (`decodePlannedItem`; the error text from `codeErrorText`).

A saved or pasted item is loaded like on the page (`plannerActions.load`: stored affix ids made current) and its own
enhancements become the slot's crafts. A planned item in a slot gets "Edit item", which opens the dialog with it.
Not yet: the magic runeword base editor.

**Items from a save.** "Start from a save file" on `/builds/new` turns equipped magic and rare items into planned items, and a
magic runeword into a runeword with a `magicBase` (`src/features/character/engine/plannedFromSave.ts`; details and limits in
docs/features/CHARACTER-SAVE.md "Start a build from a save"). The rolls are read back from the saved stat values (a stat two
affixes roll into is split in affix order and flagged as estimated); bonuses that are not from the affixes (corruption,
anointment, forging, Dragon Stones, melds, a class base's random skills) are left out with a note, for the user to add as the
slot's enhancements. Crafted and tempered items, and items with an affix that `affixes.json` no longer has, stay custom
items. The same function rebuilds the real items of the ground-truth test (`plannerItemText.fixture.integration.test.ts`).

`affixSignature` / `resolvePlannedAffix` live in `engine/affixResolve.ts` (no path aliases) so the user-data scan
(`npm run esr:user-data`) reports planned items in PROD builds whose base or affixes no longer resolve.

## Files

| Path                                                      | What                                                                                                                                                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/features/item-planner/model/plannedItem.ts`          | `PlannedItem`, `asPlannedItem`, limits                                                                                                                                                           |
| `src/features/item-planner/engine/plannerReducer.ts`      | `reducePlanner`, `plannerActions`, `newPlannedItem`, `PlannerRules`                                                                                                                              |
| `src/features/item-planner/engine/plannerLegality.ts`     | `affixStatuses`, `itemProblems`, `affixBlockText`, perk, qualities, ethereal, sockets                                                                                                            |
| `src/features/item-planner/engine/plannerStats.ts`        | rolls → saved stats, `isRollableMod`, `modRange`; re-exports the affix resolution                                                                                                                |
| `src/features/item-planner/engine/affixResolve.ts`        | `affixSignature`, `resolvePlannedAffix` (no path aliases: the user-data scan imports it)                                                                                                         |
| `src/features/item-planner/engine/plannerItemText.ts`     | `plannedToStashItem`, `renderPlannedItem` (`PlannedItemView`), `modRollLines`                                                                                                                    |
| `src/features/item-planner/engine/plannerCode.ts`         | share code and link                                                                                                                                                                              |
| `src/features/item-planner/engine/plannerAffixList.ts`    | the picker's entries and list (search, order, hidden types, page size), slot rows                                                                                                                |
| `src/features/item-planner/engine/plannerOptions.ts`      | bases per slot, socket filler options                                                                                                                                                            |
| `src/features/item-planner/engine/plannerPreview.ts`      | "(before enhancements)", outdated affixes, decode error texts, the base-change message                                                                                                           |
| `src/features/item-planner/engine/plannerEnhancements.ts` | enhancements by kind: fixed order, labels, the editor's blocks and pickers, entry titles                                                                                                         |
| `src/features/item-planner/store/plannerLibrary.ts`       | the library envelope, its read / write / change, unsaved-work checks                                                                                                                             |
| `src/features/item-planner/hooks/usePlannerData.ts`       | the game data of the planner                                                                                                                                                                     |
| `src/features/item-planner/hooks/usePlannerLibrary.ts`    | the library in the page: re-read before each write, other tabs' writes followed                                                                                                                  |
| `src/features/item-planner/components/`                   | `ItemCrafter`, `AffixSlotPicker`, `AffixRollInputs`, `SocketEditor`, `EnhancementsEditor`, `PlannedItemPreview` (on `PlannedItemTooltip`), `PlannedItemSummary`, `PlannerLibrary`, `copyItem.ts` |
| `src/features/item-planner/screens/ItemPlannerScreen.tsx` | the page: draft, `?item=` links, layout                                                                                                                                                          |
| `src/features/game-data/utils/baseOptions.ts`             | base picker options (shared with the Affixes page)                                                                                                                                               |

The data side (per-mod saved-stat ranges in `affixes.json`) is described in
[GAME-DATA.md](./GAME-DATA.md) ("Saved-stat ranges per mod").
