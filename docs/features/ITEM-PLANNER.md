# Item Planner

`/item-planner` (Items menu) plans a magic or rare item: a base, the quality, the item level, the affixes with every roll,
the extra-affix perk, sockets with their fillers and the enhancements. The page shows the item as the game's tooltip would
(exact numbers), says what is not legal about it, keeps items in the browser and shares them as a code or a link. It works
signed out and without Supabase. Gear only: weapons (quivers included), armour, rings and amulets; no crafted items,
charms or jewels.

## The page

- **Crafter** (left; `ItemCrafter`, controlled, see below), in the order a player thinks:
  1. Base: a searchable picker of the planner bases (`isPlannerBase`) with the item icon, and Clear.
  2. Quality and level: Magic | Rare (only what `baseQualities` allows), item level 1–99 (default 99) with input and
     slider, the affix level shown as on the Affixes page, Ethereal (weapons and armour only, `canBeEthereal`), base
     defence (armour: the base's range; with Enhanced Defense the field shows the fixed value, disabled, with a note),
     the rare name (optional).
  3. Affixes: Prefixes and Suffixes blocks with the quality's slots (1 + 1 or 3 + 3). A filled slot shows the affix
     name, its level span and required level, one line per mod at its roll, and for a rollable mod (`isRollableMod`) a
     number input and a slider limited to `modRange`; Replace and Remove. A picked affix that is not legal where it is
     gets its reasons under it; an outdated one is a row "Outdated affix: <name>" with Remove.
  4. Automatic modifier (optional): only when the base has an automod pool (or the item has one); one pick.
  5. The extra-affix perk checkbox when `extraAffixPerk(base)` applies ("Scribe's Blessing (Blacksmith): one more
     affix" / "Hidden Potential (Jeweler): one more affix"). With it on, one more prefix or suffix can be added once the
     quality's slots are full; its row is tagged "extra affix".
  6. Sockets: 0 to the base's limit at the item level (`socketCapAt`); disabled with a note when a Socketed affix sets
     the count. One filler picker per socket, in socket order (a socket can be filled once the one before it is).
  7. Enhancements: the builds' `CraftsEditor` (corruption, anointment, forge, Dragon Stones, gem melds) with the base's
     gear slot (`baseSlot`); a note when the base has none.
- **Affix picker** (`AffixSlotPicker`, a dialog): search over name and stat text; the affixes that can roll first, then
  the blocked ones greyed out and not selectable, each with its reasons in plain words (`affixBlockText`). Affixes
  blocked because they are for other item types (reason `type`, or `automod-pool` for automods) are hidden behind "Show
  affixes for other item types" (off by default; the count of hidden matches is shown). Each row: name, level span,
  required level, "<Class> items only", the stat text with its ranges. 50 rows rendered, "Show more" adds 50. Replacing
  judges the alternatives as if the replaced affix were gone (its group and slot do not block them).
- **Preview** (right, sticky on wide pages; `PlannedItemPreview`): the `itemProblems` list as a warning when the item is
  not legal (an item loaded from a code can be anything `asPlannedItem` accepts); the card in the stash item cards' look
  (icon, name in magic blue / rare yellow, the base name under a named rare, base lines, stat lines, text mods, socket
  fillers with their lines, outdated affixes with a remove button, quality and item level); the enhancements under their
  own heading (`CraftsDisplay`); the view's `notes`. With enhancements the required level line reads "(before
  enhancements)" and a note says they are not included in the numbers.
- **My items** (`PlannerLibrary`): Save item (a new entry labelled with the item's display name), Update "<label>" for the
  entry the item was loaded from or saved to, Save as new, Copy code, Copy link; per entry Load, Rename (inline), Copy
  code, Copy link, Delete (confirm dialog). A "Paste a code or link" field loads an item, with one message per decode
  failure (`format`, `newer`, `invalid`). Loading replaces the working item without asking.
- A collapsed "What the planner does not model" section under the intro holds the general limits (below).
- Narrow pages stack the crafter, then the preview and the library.

## Data model: `PlannedItem` (`model/plannedItem.ts`)

```ts
interface PlannedAffix {
  k: 'p' | 's' | 'a';
  id: number;
  name: string;
  rolls: number[];
} // id = Affix.id (0-based txt row)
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
the roll of a mod that is not rollable is stored but ignored. Affix identity is kind + id + the stored name: on load an
id whose row now has another name is remapped to the only affix of that kind and name with as many mods; otherwise the
affix is outdated (shown, left out of the numbers, removable).

## Share code and link (`engine/plannerCode.ts`)

- Code: `ESRI1-` + base64url (no padding) of the item's UTF-8 JSON. No dependency (TextEncoder, btoa / atob).
- Link: `/item-planner?item=<code>` under the app's base path (`copyItem.ts` `absoluteItemLink` uses
  `import.meta.env.BASE_URL`). The page loads the item once, then removes the parameter (`replace`).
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
  well formed and within the slot limits (a Socketed affix sets the sockets, extra fillers are dropped, magic keeps the
  first prefix and suffix, turning the perk off drops the overflow) and returns the same state for an action that would
  break `asPlannedItem`. Changing the base keeps the item level, the quality where allowed, Ethereal, the perk and the
  rare name; the affixes, sockets and enhancements start over.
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
}
```

No store, route or Supabase dependency; the affix picker is its own dialog. `usePlannerData()` loads `affixes`, `bases`,
`types`, `itemtext`, `materials` (`useGameData`) plus the enhancement data (`useCraftData(true)`, loaded separately) and
returns `PlannerData`: a `PlannerRules` and `PlannerTextData` in one, the types by code, the socket filler options.

## Files

| Path                                                      | What                                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `src/features/item-planner/model/plannedItem.ts`          | `PlannedItem`, `asPlannedItem`, limits                                                                                     |
| `src/features/item-planner/engine/plannerReducer.ts`      | `reducePlanner`, `plannerActions`, `newPlannedItem`, `PlannerRules`                                                        |
| `src/features/item-planner/engine/plannerLegality.ts`     | `affixStatuses`, `itemProblems`, `affixBlockText`, perk, qualities, ethereal, sockets                                      |
| `src/features/item-planner/engine/plannerStats.ts`        | rolls → saved stats, `isRollableMod`, `modRange`, affix resolution                                                         |
| `src/features/item-planner/engine/plannerItemText.ts`     | `plannedToStashItem`, `renderPlannedItem` (`PlannedItemView`), `modRollLines`                                              |
| `src/features/item-planner/engine/plannerCode.ts`         | share code and link                                                                                                        |
| `src/features/item-planner/engine/plannerAffixList.ts`    | the picker's entries and list (search, order, hidden types, page size), slot rows                                          |
| `src/features/item-planner/engine/plannerOptions.ts`      | bases per slot, socket filler options                                                                                      |
| `src/features/item-planner/engine/plannerPreview.ts`      | "(before enhancements)", outdated affixes, decode error texts                                                              |
| `src/features/item-planner/store/plannerLibrary.ts`       | the library envelope and its read / write                                                                                  |
| `src/features/item-planner/hooks/usePlannerData.ts`       | the game data of the planner                                                                                               |
| `src/features/item-planner/components/`                   | `ItemCrafter`, `AffixSlotPicker`, `AffixRollInputs`, `SocketEditor`, `PlannedItemPreview`, `PlannerLibrary`, `copyItem.ts` |
| `src/features/item-planner/screens/ItemPlannerScreen.tsx` | the page: draft, `?item=` links, layout                                                                                    |
| `src/features/game-data/utils/baseOptions.ts`             | base picker options (shared with the Affixes page)                                                                         |

The data side (per-mod saved-stat ranges in `affixes.json`) is described in
[GAME-DATA.md](./GAME-DATA.md) ("Saved-stat ranges per mod").
