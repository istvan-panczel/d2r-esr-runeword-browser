# Item Planner

`/item-planner` (Items menu) plans a magic or rare item: a base, the quality, the item level, the affixes with every roll,
the extra-affix perk, sockets with their fillers or planned jewels, a runeword in a magic item and the enhancements. The page shows the item as the game's tooltip would
(exact numbers), says what is not legal about it, keeps items in the browser and shares them as a code or a link. It works
signed out and without Supabase. Gear (weapons with quivers, armour, rings, amulets) and jewels (Jewel `jew`, Mythical
Jewel `mjw`, see "Jewels"); no crafted items or charms.

## The page

- **Crafter** (left; `ItemCrafter`, controlled, see below), in the order a player thinks:
  1. Base: a searchable picker of the planner bases (`isPlannerBase`; the two jewel bases are found by "jewel"; with a
     build slot, `slot`, only that slot's gear, never a jewel) with the item icon, and Clear. Changing the base
     keeps what still fits (see Rules and numbers) and a toast says what it removed (`baseChangeMessage`: "Changed the
     base to Dragon Shield: removed 1 affix that cannot roll on it and the enhancements (they depend on the item type).").
     Under it, **Transformed item** (`TransformSection`; only for a glove, belt or boot base with rare counterparts, see
     "Transformed gloves, belts and boots"): for a rare item the switch "This item was transformed", the two sentences
     "The Ancient Scrolls 31–36 turn rare, set, crafted and unique gloves, belts and boots into each other in the cube
     and keep their modifiers. Here the affixes are those of the type the item was rolled as, and each enhancement can
     be made as any of the three types." and, when on, "Affixes rolled as" with one button per base, the item's own
     first ("Boots: Gladiator Boots (this item)", "Gloves: Gladiator Gauntlets", "Belt: Military Belt";
     `transformOptions`). A change keeps the affixes that still fit and a toast says what it removed
     (`rolledAsChangeMessage`: "Affixes rolled as a belt: removed 2 affixes that cannot roll on a belt."; unticked, also
     the enhancements made as another type that now add nothing: "Not transformed: 3 enhancements made as another type
     now add nothing.", builds `craftsStoppedFitting` / `stoppedFittingText`). The paragraph describes the checkbox
     (`aria-describedby`). A magic item of those bases gets one muted line: "The transform recipes take rare, set,
     crafted and unique items, not magic ones." (left out when the quality is locked: the build editor's magic runeword
     base).
  2. Quality and level: Magic | Rare (only what `baseQualities` allows), item level 1–99 (default 99) with a field and a
     slider that show what is typed or dragged at once but change the item only when done (the field on blur or Enter,
     the slider on release), so a value on the way ("9" on the way to "99") never cuts sockets; the affix level shown as on
     the Affixes page (on the rolled-as base for a transformed item: "Affix level 99 at ilvl 99 on Military Belt"), Ethereal (weapons and armour only, `canBeEthereal`), base
     defence (armour: the base's range; with Enhanced Defense the field shows the fixed value, disabled, with a note),
     the rare name (optional).
  3. Affixes: first the extra-affix perk checkbox when `extraAffixPerk(base)` applies ("Scribe's Blessing (Blacksmith):
     one more affix" / "Hidden Potential (Jeweler): one more affix"; with it on, one more prefix or suffix can be added
     once the quality's slots are full, its row tagged "extra affix"), for a rare jewel the line "A rare jewel has at
     most 4 affixes: up to 3 prefixes and 3 suffixes.", then Prefixes and Suffixes blocks with the quality's slots
     (1 + 1 or 3 + 3; a rare jewel's free slots also count its total of 4: with 3 prefixes it shows 1 free suffix slot). Each block heading shows the real count ("Prefixes (3 of 1)" for a loaded magic
     item with three prefixes, in the warning colour when past the limit; `kindSlotsHeading`), a rare jewel's with its
     total too ("Prefixes (2 of 3 · 4 of 4 in total)"); when the total is reached while a block still has room of its
     own, a muted "The planner allows a rare jewel at most 4 affixes." stands where its Add button would be (`kindSlots` `totalFull`). A filled slot shows the affix name (a
     nameless automatic modifier is "Automatic modifier": its stat line follows), its level span and required level, one
     line per mod at its roll, and for a rollable mod (`isRollableMod`) a number input and a slider limited to
     `modRange`; Replace and Remove. After a pick, focus moves to the new row's first control; closing the picker
     without a pick (Escape) returns focus to the Add or Replace control that opened it. A picked affix that is not
     legal where it is gets its reasons under it; an outdated one is a row "Outdated affix: <name>" with Remove.
  4. Automatic modifier (optional): only when the base has an automod pool (or the item has one); one pick. A short text
     says what it is: some bases can roll a modifier of their own, apart from the prefixes and suffixes, without a name on
     the item (its stat shows among the item's lines); pick it if your item has one. It does not say every such item has
     one (unverified).
  5. Sockets (not for a jewel): 0 to the planner's limit at the item level (`plannerSocketCap`, see Rules and numbers: the base's
     `socketCaps`, and 1 for a quiver at any item level); disabled with a note when a Socketed affix sets the count. The
     note under the count says "This base takes no sockets." for a base that never takes any (`plannerMaxSockets` 0) and
     "This base takes no sockets at this item level." when only the item level keeps them out; otherwise "Up to the
     base's limit at this item level (N)." or, when the limit does not change with the level (a quiver, a base with one
     limit: `plannerSocketCapByLevel`), "Up to the base's limit (N)." A quiver gets one more
     muted note: "A quiver gets its socket in the cube: a Blemished Gem and a Socket Donut for a magic quiver, Lucion's
     Essence for a rare one. Gems and runes in it give their weapon bonuses. A socketed quiver does not show its
     quantity." (cubemain "Adds Socket(1)" rows; the cube recipes page says "Gem type is Weapon. Socketed quivers don't
     show the quantity due to a bug of D2".) One row per socket, in socket order (a socket can be filled once the one
     before it is), labelled "Socket N": an empty or filler socket has the filler picker, an empty one also **Add a
     jewel…** (`PlannedJewelDialog`, see "Jewels"); a socket holding a planned jewel shows its icon, its name in its
     quality colour with the quality and kind in words ("Rare · Jewel", `jewelKindLabel`: never by colour only), its
     stat lines in one short line (two lines at most, all of them in the tooltip), its own problems in the warning
     colour, **Edit** ("Edit the jewel in socket 2") and an icon Remove ("Remove Gloom Eye from socket 2"). With a
     runeword the count and the runes are read-only (`SocketEditor` `lock`): "The runeword Ice sets 3 sockets and holds
     its runes. Remove the runeword (below) to change them." (for a jewel recipe: "Its recipe takes 2 jewels: add a
     magic or rare jewel to each jewel socket."), then the sockets in the recipe's order: its jewel sockets first,
     "Jewel socket 1", "Jewel socket 2" (a planned jewel's row, Edit offering only the kinds that socket takes; an empty
     one "Empty (a Jewel or a Mythical Jewel)" with **Add a jewel…** on the first empty one, the later ones "Empty"),
     then the runes labelled "Rune" with their icons and the recipe's names; no row claims a socket number of the item
     (the stored list keeps the runes first, see "Positions per representation"). Under them the muted line "Whether a
     magic or rare jewel's own stats count in a runeword's jewel socket (also in a magic runeword) is not verified: the
     planner adds them like a socketed jewel's." A runeword that does not apply (outdated, unfit) shows its jewels as
     jewel sockets and its stored fillers; its jewels can be removed, not edited or added.
     What an action takes out of the sockets is said (`plannerPreview.ts` `socketLoss` / `socketLossMessage`, one pure
     comparison of the item before and after every crafter action, planned jewels and other fillers counted apart): a
     lower count "Lowered the sockets to 1: removed 2 planned jewels and 1 socket filler.", an item level whose limit
     is lower "At item level 20 the base takes at most 4 sockets: removed 2 planned jewels. The runeword Gold Scarab
     stays, on its 4-socket recipe.", a Socketed affix "The Socketed affix sets 3 sockets: removed …". A base change, a
     runeword picked or removed and the socket's own Remove have their own messages (or none). The page has no undo and
     a crafted jewel exists only in its socket, so a socket count click or a Socketed affix pick that would remove
     planned jewels asks first (`socketLossConfirm`: "Remove planned jewels?" "Lowering the sockets to 1 removes 2
     planned jewels. A planned jewel is kept only in its socket: to keep a copy, open it with Edit and save it to “My
     items” first."); the item level (committed on blur or release) only toasts.
     Then Runeword (optional; magic items only, not jewels, `RunewordEditor`): what it is (the item keeps its own modifiers and
     gains the runeword's; picking one sets the sockets and fills them with its runes; gem recipes cannot be made this
     way), the perk note "Making a runeword in a magic item needs the Archaeologist perk Power Overwhelming" with the
     perk linked to `/specializations?tree=archaeologist&perk=power-overwhelming` (`specializationHref`; the link opens a
     new tab everywhere, so it never drops the build editor dialog's draft), on a quiver the muted line "Whether a magic
     quiver can hold a runeword this way is not verified: the perk lets you create runewords in magic items, but its
     socketing line names magic weapons and armor, and a quiver's socket comes from the cube.", then "Pick a
     runeword" or the picked one: name, recipe ("Ko + O + Ri"), socket count, Replace, Remove, one line per mod with a
     roll input and slider for each rollable mod (`AffixRollInputs` on the row's `mods`), for a jewel recipe "Its recipe
     takes 2 jewels too: add them in the Sockets section above."; an outdated or unfitting runeword says its stats are
     left out. The picker (a dialog, the affix picker's
     rules): search over name, rune names and stat text; one entry per recipe variant (socket count + runes; rows that
     differ only by jewel kind or item types are one entry, its row the first that fits the base; the planned jewels
     then choose among the jewel kinds); name, recipe,
     sockets, jewels, required level, the stat text; what can be made first, then the blocked ones greyed with their
     reason ("Needs 4 sockets: Crystal Sword has at most 3 at item level 1", "Needs 3 sockets: the Socketed affix sets
     4"); other item types behind "Show runewords for other item types" with the hidden count. 50 rows, Show more.
  6. Enhancements (a jewel's holds only Sanctification, see "Sanctification"; `EnhancementsEditor`, on the builds' craft logic: `craftPickerGroups`, `renderCraft`, `addCraft` /
     `removeCraft` / `setCraftUses`, all on the base's enhancement target, see Rules and numbers): "Corruption,
     anointment, forging, Dragon Stones and gem melds are added into the item's numbers. Set what a random bonus
     rolled.", for a quiver the muted line "Quivers can only be corrupted." (its only block is Corruption, the 30 quiver
     outcomes), then one block per kind in a fixed order
     (`plannerEnhancements.ts`): Corruption, Anointment, Forging, D-stoning (Dragon Stones), Gem melding, Sanctification
     (rings and amulets: the note "Sanctifying a ring or amulet needs the Jeweler perk Hallowed Accessories" with the perk
     linked, `PerkNote`; a jewel's only block). Each block has
     its own picker limited to that kind (every option, no cut: the longest list is an anointment pool of about 120
     outcomes; the Forging picker has one group per forging kind: Skill Forging, All Skills Forging, Stat Forging, Rune
     Forging with all 59 runes (60 until ESR 3.4 removed the Wo forging), Aura Forging on amulets; each option's line is its bonus on this base, `forgingBonus`;
     the search matches every typed word over the kind (Corruption, Anointment, the forging kind, D-stoning, Gem melding), label and lines, `filterPickerGroups`: "ko rune", "rune fire"; a one-letter word only as a whole word, so "i rune" finds I Rune)
     and shows its current choices with their bonus lines (the title without the
     kind, `entryTitle`); Corruption and Forging hold one choice (Pick, then Replace and remove); Anointment one or two
     (Pick; then "Add second" while the item's pool has a second anointment, the Blacksmith perk Sanctimonious, see "Second
     anointment" below; Replace and Remove on each entry, the second one's picker being the second-anointment picker;
     the second entry is titled "Second anointment · …" with "A second anointment needs the Blacksmith perk
     Sanctimonious." and the perk linked, `PerkNote`; on a transformed item the muted line "Whether a
     transformed item can take its second anointment from a different type's pool than its first is not verified."); only
     anointments that fit the item count as the first and second (`isFittingAnointment`): one of another pool (left
     after the item stopped being transformed) stays listed as unfit, never titled first or second and never replaced
     by a pick, and Pick stays offered while no fitting one is there), D-stoning and
     gem melds stack (Add, − / + uses, remove; the lines come from `renderCrafts`, so uses past the cube's cap say they
     add nothing, from the caps the earlier entries left). A corruption or anointment with a range or a chance shows its mods at
     their rolls instead of the range lines (`outcomeMods`; the annotation's `rolls`, see Data model): a ranged mod gets
     the affix roll row (`RollRow` of `AffixRollInputs`: number input, slider, range), a chance mod a checkbox "This bonus
     rolled (25% chance)" with its roll row under it (disabled until ticked), a fixed mod its line
     (`setOutcomeRoll` / `setOutcomeChance`). A new pick starts at the best roll, chance bonuses not rolled. A kind that offers nothing for the base
     (and has no entry) is left out; a base without a gear slot (`baseSlot`) gets a note instead. At most 8 enhancements.
     A stored enhancement the base cannot take (a loaded or shared item: a shield corruption on a quiver, a forging on a
     quiver, a third anointment) stays in its block with Remove, muted, without lines or roll inputs, and says why ("Made
     for another kind of item, so nothing is added.", "Cannot be applied to a quiver.", "An item can be anointed twice at
     most, so nothing is added.").
     Under the blocks, **Maple Leaves** (`MapleLeavesSwitch`): for a weapon, armour, ring or amulet base
     (`mapleLeafStep`) whose enhancements add level requirement (`enhancementLevelReq` > 0), or while it is on, the
     checkbox "Added level requirement removed with Maple Leaves" (`setMapled`, `PlannedItem.mapled`) and "The cube takes
     it off with a Perfect Gem and a Maple Leaf (Ancient Scroll 50 comes back). Each recipe removes 1 level of the
     requirement on a weapon, 2 on armour, rings and amulets. The enhancements here add +48, so 24 recipes remove it."
     (the count is arithmetic from the rows, `mapleLeafCount`; the text describes the checkbox; `MapleLeavesSwitch` takes
     the crafts, the quality and whether it is on, so the build editor uses it for a slot's flag too). On a transformed
     item with a gem meld made as another type and the switch off, the hint "A meld made as Belt means the item was
     transformed after it, which needs its added level requirement removed first: tick Maple Leaves to leave it out of
     the Required Level." (`meldBeforeTransformHint`; the preview's notes say the same once, instead of the general
     transform note). The reducer refuses `setMapled(true)` on a base no Maple Leaf row takes (`baseMapleLeafStep`: a
     quiver); a stored `mapled` there is a problem ("Maple Leaves cannot be used on a quiver.") and the switch stays,
     ticked, with "No Maple Leaf recipe takes this item (they take weapons, armour, rings and amulets), so nothing is
     removed.", so it can be unticked.
     The build editor keeps its own compact `CraftsEditor` / `CraftsDisplay`. With a runeword, one muted line: "A
     runeword cannot be corrupted, anointed or forged." Corruption, anointment and every kind of forging are not offered
     for an item with a runeword and a stored one says "Cannot be applied to a runeword."
     (`EnhancementTarget.runeword`, `craftUnfitReason`: every such cubemain row for gear has `nru`, "not a runeword":
     the corruption and anointment dummy-stat rows and every outcome row, and every forging row a runeword item can
     match: Rune, Skill, All Skills and Stat Forging for weapons and armour of normal, superior, low and, since ESR
     3.4, magic quality, with their remove and Crucible rows; `itemProblems` lists it). The same holds in a build slot
     for a normal-quality runeword, a magic one (`magicBase`) and a gemword. Until ESR 3.4 the magic All Skills and Stat
     Forging rows had no `nru` and the planner offered them on a magic runeword as "not verified"; 3.4 added `nru` to
     them (patch note: "You can no longer forge or unforge runewords, regardless if they're magic or not"), so a stored
     one now shows the same "Cannot be applied to a runeword." and adds nothing (no migration). D-stoning and gem melds
     have no `nru` row and stay. A gemword is a runeword for this
     rule: in runes.txt the gemwords are ordinary completed rows (`complete` 1) whose recipe is gems (737 of the 1243
     completed rows in ESR 3.3.04, 123 more mix runes and gems; 3.4 changed no recipe column), and a completed runes.txt recipe is what makes an item
     a runeword item in the game, so `nru` keeps a gemword item out too (`itemEnhancementTarget`: a gemword ref is
     `runeword: 'normal'`; the user-data scan's `craft runeword` the same).
- **Affix picker** (`AffixSlotPicker`, a dialog): search over name and stat text; the affixes that can roll first, then
  the blocked ones greyed out and not selectable (`aria-disabled`: still focusable, so keyboard and screen reader users
  reach their reasons; activating them does nothing), each with its reasons in plain words (`affixBlockText`). Affixes
  blocked because they are for other item types (reason `type`, or `automod-pool` for automods) are hidden behind "Show
  affixes for other item types" (off by default; the count of hidden matches is shown). Each row: name, level span,
  required level, "<Class> items only", the stat text with its ranges. 50 rows rendered, "Show more" adds 50. Replacing
  judges the alternatives as if the replaced affix were gone (its group and slot do not block them).
- **Preview** (right, sticky on wide pages; `PlannedItemPreview` on `PlannedItemTooltip`): the `itemProblems` list as a
  warning when the item is not legal (an item loaded from a code can be anything `asPlannedItem` accepts); a **By source
  | Added up** switch (see below); the card in the stash item cards' look (icon, name in magic blue / rare yellow, the
  base name under a named rare, the base lines, the storage-limit notes in the warning colour, the stats in the chosen
  view, outdated affixes with a remove button, quality and item level); a long rare name wraps; the view's `notes`. The
  base lines (damage, defence, requirements, required level) are the final numbers, enhancements included, in both
  views (an item has one damage). A damage or Defense line whose number the item's stats changed (affixes, runeword, socket
  fillers or enhancements; `PlannedItemView.baseModified`) has its numbers in the stat blue after the white label, as in
  the game, here and in the narrow summary bar; ethereal alone does not count.
  - **By source** (`source`, the default): the item's own stat lines and text mods, a runeword as its own block between
    them and the socket fillers ("Runeword: Ice", its lines, the perk note; the item's own name stays its magic name: how
    the game titles a magic runeword is not known), the socket fillers with their lines (a planned jewel by its name in
    its quality colour, a named rare one with its base name muted after it, "Gloom Eye Jewel", with its own stat
    lines), the enhancements under one
    "Enhancements" heading with a small sub-heading per kind in the fixed order: each with its title, what it adds at its
    rolls (a D-stoning's uses summed: "Forging Hammer ×6 · +72% Enhanced Damage · +12 Level Required"), renderCraft's
    note (per-use steps and cap) and, in italics, what it does not add and why.
  - **Added up** (`total`): one stat list as the game would show it (own stats + runeword + socket fillers +
    enhancements, planned jewels, summed and sorted by the stash engine: `statLines(totalStats(…))`), the text-only bonuses (random
    class skills, "Socketed (3)" of an anointment), a runeword that adds nothing with its reason, then "Includes:" with
    the sources besides the own affixes ("Runeword Ice · Ko Rune · O Rune · Ri Rune · Forging Hammer ×2"; a repeated
    filler once with its count, "I Rune ×2"; a planned jewel by its name, "Gloom Eye"; only enhancements that add something), what the enhancements do not add
    (each with its source's name) and the perk note for a runeword.
  - The switch is remembered in the browser (settings `itemStatsView`, localStorage `itemStatsView`, like the builds'
    Compact / Full `buildGearView`); `PlannedItemTooltip` / `PlannedItemPreview` take `statsView` to fix the view (no
    switch then), so the build editor's dialog and the build page can choose. `PlannedItemSummary` shows the final
    numbers.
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
  rolledAs?: string; // transformed glove / belt / boot: the base the affixes were rolled on (see below)
  q: 'magic' | 'rare';
  ilvl: number; // 1..99
  eth?: true;
  def?: number; // chosen base defence (armour)
  affixes: PlannedAffix[]; // pick order; at most one automod (k 'a')
  extra?: true; // extra-affix perk
  sockets?: number; // omitted when 0
  socketed?: (string | PlannedJewel)[]; // filler codes and planned jewels in socket order, at most `sockets`
  crafts?: CraftAnnotation[]; // the builds' enhancement annotations (corruption / anointment with optional `rolls`)
  mapled?: true; // the level requirement the enhancements added was removed with Maple Leaves (see Rules and numbers)
  name?: string; // rare only, 1..60 characters
  rw?: PlannedRuneword; // magic only: a runeword made in the item (Power Overwhelming)
}
interface PlannedRuneword {
  key: string; // runes.txt key, runewords.json TxtRuneword.key ("Runeword651")
  name: string; // the name when picked
  rolls: number[]; // one per mod of the runeword's row, affix roll rules
}
// a PlannedItem on a jewel base: never eth, def, extra, sockets, socketed or rw (one level deep), rolledAs or mapled;
// its `crafts` hold only a `sanctification` (JEWEL_CRAFT_KINDS)
type PlannedJewel = Omit<PlannedItem, 'eth' | 'def' | 'extra' | 'sockets' | 'socketed' | 'rw' | 'rolledAs' | 'mapled'>;
```

A rare jewel on its own (the same shape in the library, a code or a socket):

```json
{
  "v": 1,
  "base": "jew",
  "q": "rare",
  "ilvl": 90,
  "affixes": [
    { "k": "p", "id": 846, "name": "Ruby", "sig": "66:dmg%|jewl|g14|r", "rolls": [80] },
    { "k": "p", "id": 220, "name": "Scintillating", "sig": "34:res-all|jewl|g116|r", "rolls": [15] },
    { "k": "s", "id": 73, "name": "of Fervor", "sig": "85:swing1|jewl|g7|r", "rolls": [30] }
  ],
  "name": "Gloom Eye"
}
```

The same jewel sanctified (roll 36: +1 to All Skills, +(2 to 3)% Bonus to All Attributes at 2, +1% to Maximum Fire
Resist; `rolls` one per outcome mod, as a corruption's), alone or in a socket:

```json
{
  "v": 1,
  "base": "jew",
  "q": "rare",
  "ilvl": 90,
  "affixes": ["…"],
  "crafts": [{ "kind": "sanctification", "roll": 36, "rolls": [1, 2, 1] }],
  "name": "Gloom Eye"
}
```

A magic Crystal Sword with a Ko Rune and that jewel in its two sockets (the filled sockets are the first ones, in
socket order):

```json
{
  "v": 1,
  "base": "crs",
  "q": "magic",
  "ilvl": 99,
  "affixes": [
    { "k": "p", "id": 60, "name": "Cruel", "sig": "51:dmg%|weap|g105|r", "rolls": [300] },
    { "k": "s", "id": 70, "name": "of Swiftness", "sig": "34:swing2|weap|g7|r", "rolls": [30] }
  ],
  "sockets": 2,
  "socketed": ["r19", { "v": 1, "base": "jew", "q": "rare", "ilvl": 90, "affixes": ["… as above"], "name": "Gloom Eye" }]
}
```

A magic Crystal Sword with Ice (runes in `socketed`, the socket count in `sockets`):

```json
{
  "v": 1,
  "base": "crs",
  "q": "magic",
  "ilvl": 99,
  "affixes": [
    { "k": "p", "id": 60, "name": "Cruel", "sig": "51:dmg%|weap|g105|r", "rolls": [300] },
    { "k": "s", "id": 70, "name": "of Swiftness", "sig": "34:swing2|weap|g7|r", "rolls": [30] }
  ],
  "sockets": 3,
  "socketed": ["r19", "r21", "r09"],
  "rw": { "key": "Runeword651", "name": "Ice", "rolls": [15, 20, 20, 15, 1, 30, 10] }
}
```

A transformed rare Gladiator Boots whose affixes rolled on a Military Belt (an "of Shielding" belt suffix), with a gloves
corruption, a belt rune forging and Perfect Ruby melds as gloves and as itself (boots):

```json
{
  "v": 1,
  "base": "ytb",
  "rolledAs": "atb",
  "q": "rare",
  "ilvl": 99,
  "affixes": [{ "k": "s", "id": 589, "name": "of Shielding", "sig": "…", "rolls": [5, 4] }],
  "crafts": [
    { "kind": "corruption", "slot": "gloves", "roll": 1 },
    { "kind": "forge", "forge": "rune", "key": "r19", "as": "belt" },
    { "kind": "meld", "material": "grb", "uses": 2, "as": "gloves" },
    { "kind": "meld", "material": "grb", "uses": 1 }
  ]
}
```

A corruption or anointment in `crafts` may carry `rolls` (FEATURE-BUILD-SHARING.md, "Rolls"): one entry per outcome
mod, a ranged mod's roll or, for a chance mod, 0 = did not roll. The owner's sword with its corruption at 175, and a
helm corruption whose 25% All Skills bonus rolled 3:

```json
[
  { "kind": "corruption", "slot": "weapon", "roll": 1, "rolls": [175] },
  { "kind": "dstone", "material": "hh2", "uses": 6 }
]
```

```json
[{ "kind": "corruption", "slot": "helm", "roll": 19, "rolls": [3] }]
```

The runeword's row is not stored: of the rows of the key without gems that fit the base's item types with the item's
`sockets` and its runes (`socketed` without its planned jewels, recipe order), file order, it is the first whose jewel
codes take the item's planned jewels in socket order (`rowForJewels`: the n-th planned jewel is of the row's n-th jewel
code), else the first: the order the game's runeword check is assumed to read runes.txt in (Grief has a two-handed sword
row before a sword / axe row). Without planned jewels that is the first fitting row, as before jewels were planned, so
stored items keep their row. Names
repeat in runewords.json (five runewords are called "Rain"), hence the key. `resolvePlannedRuneword`: the key with the
stored name, else (ESR moved the key) the only runeword with that name that has a row with these runes, else outdated.
`load` follows a moved key and realigns the rolls with the row (clamped, max where missing); an outdated or unfitting
runeword is kept for the problems list.

`asPlannedItem(unknown)` is the only way in: it checks shape and ranges (no game data), drops unknown keys and rebuilds
the item with a fixed key order, so its JSON is stable. A jewel item (base `jew` / `mjw`, `engine/plannerJewels.ts`
`JEWEL_BASE_CODES`, pinned to every base of type `jewl`) with Ethereal, a base defence, the extra-affix perk, sockets,
socketed items, a runeword or an enhancement kind outside `JEWEL_CRAFT_KINDS` (only `sanctification`) is malformed (rejected, like a
runeword on a rare item). A `socketed` entry is a filler code (1–32 characters) or a planned jewel, validated by the
same function (`asPlannedJewel`: valid and on a jewel base, so one level deep) and rebuilt in the same key order. One roll per mod (`rolls[i]` for `affix.mods[i]`), default
`mod.max`; the roll of a mod that is not rollable is stored but ignored. Affix identity is kind + id + the stored name +
the signature `sig` (`engine/affixResolve.ts` `affixSignature(affix, affixes)`):
`lvl:mods|itypes|g<group>[|r][|<class>]`, the affix level, its mods' property codes with their params, its item types
(`itypes`), its group, `|r` when rare items roll it and its class (`cls`) when class-specific, e.g.
`"48:ac%|armo|g101|r"` (`Awesome` p7), `"36:pierce-cold|arrm,boqm|g14|r"` (`of Sentence` s285),
`"90:ama|amul,circ,scrn|g125|r|ama#2"` (`Valkyrie's` +3 p391) (at most 110 characters in ESR 3.4; the validator
allows 200). Rows of one kind and name that are alike in all of that too get `#2`, `#3` … in file order after the first
(computed from the affix list, cached per list). Not in it: the roll ranges and the frequency, which a balance patch
changes (a rebalanced range keeps the affix: its stored roll is clamped and reported). 396 kind + name pairs repeat in
the data, some as different stats, tiers or item types under one name (`of Sentence` s277–s300: fire / cold / lightning
/ poison pierce; `Puncturing` p63–p69; `Vile` p847–p851; `Stout`, `Bronze`: one level and stat for other item types).
Measured on ESR 3.4's affixes.json (the same numbers as 3.3.04): with the level and mods alone 643 rows in 264 groups shared kind + name +
signature (inserting one prefix row made 11 stored affixes silently resolve to a sibling with other ranges or item
types); with the item types, group, rare flag and class 18 rows in 9 pairs remain, alike in all but their ranges and
frequency (the class skill prefixes `Valkyrie's`, `Arch-Angel's` … +2 / +3, `Fascinating`): the `#2` tells them apart,
so none is left (`affixResolve.data.test.ts`, which also inserts a prefix row in the middle and before each pair: every
stored affix resolves to its own moved row). The residual risk: ESR inserting a new row alike in all but its ranges
before an existing one (or removing or reordering one of a pair) renumbers the `#n`, and the stored affixes of those
look-alikes then silently resolve to the neighbouring look-alike (other ranges, same everything else); `npm run
esr:review`'s `planner.affixes` reports that as "resolve to another row". `resolvePlannedAffix`: the same kind and id
with the same name and signature is that affix; otherwise the only affix of that kind with that name and signature (ESR
inserted or removed a row, the id moved); otherwise the affix is outdated (shown, left out of the numbers, removable;
the signature is unique within a list, so several matching rows no longer happen). A changed level, mod list, item type
list, group, rare flag or class makes a stored affix outdated rather than silently a neighbour; that is the cost of the
stronger signature: an ESR edit to only the item types, group, rare flag or class of a row (which the old `lvl:mods`
signature ignored) now turns the planned items holding it outdated, and `planner.affixes` counts those apart. Every way
in normalises the ids once (the reducer's `load`): a library entry, a pasted code, a link and the draft restored from
this browser; duplicate checks compare resolved affixes.

## Share code and link (`engine/plannerCode.ts`)

- Code: `ESRI1-` + base64url (no padding) of the item's UTF-8 JSON. No dependency (TextEncoder, btoa / atob).
- Link: `/item-planner?item=<code>` under the app's base path (`copyItem.ts` `absoluteItemLink` uses
  `import.meta.env.BASE_URL`). The page reads it on arrival (core `useUrlArrival`: also when a link arrives while the
  page is open, the same link again included), asks first when work would be lost, and always removes the parameter
  (`replace`), whether the item is opened or kept.
- `decodePlannedItem(text)` trims, accepts a bare code or any pasted link containing `item=`, and returns
  `{ ok: false, reason }`: `format` (no `ESRI<n>-` prefix: "This is not an item code. A code starts with ESRI1-; …"),
  `damaged` (the prefix is there, the rest is bad base64 or JSON, or the text is over 8 000 characters: "This item code
  cannot be read: it may be cut off or mistyped. Copy the whole code again."; `codeErrorText` words every reason for
  the paste field, the library, the link loader and the build editor's slot and jewel searches; the worst case, a rare
  Phase Blade with 8 affixes, 8 enhancements, a 60-character name and six sanctified rare Mythical Jewels of the
  longest jewel affixes (each with a sanctification at roll 217 and three 4-digit rolls), is 7 729 characters,
  `plannerJewels.test.ts`; without the sanctifications 7 145), `newer` (`ESRI2-`… or
  `v` > 1), `invalid` (JSON that `asPlannedItem` rejects).

## Storage (localStorage)

| Key                               | Value                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `item-planner/library`            | `{ version: 1, entries: { id, label, createdAt, updatedAt, item }[] }`, newest first, ≤ 200 |
| `item-planner/library.unreadable` | a copy of a stored library that does not validate, kept once before a fresh one is written  |
| `item-planner/draft`              | the working item (`PlannedItem` or null), validated with `asPlannedItem` on read            |
| `item-planner/draft-entry`        | the id of the library entry the working item was loaded from or saved to (for Update)       |
| `itemStatsView`                   | the preview's `source` (By source) or `total` (Added up) view (settings slice)              |

The library is validated as a whole (`asPlannerLibrary`): one malformed entry (for example written by a newer version)
makes the stored value unreadable, which is backed up instead of being overwritten entry by entry.

## Rules and numbers

- Edits go through one pure reducer, `reducePlanner(state, action, rules)` (`engine/plannerReducer.ts`): it keeps the item
  well formed and within the slot limits and returns the same state for an action that would break `asPlannedItem`.
  One socket rule for every action (`syncSockets`): a Socketed affix sets the count, else the chosen count; either is
  capped at the planner's limit at the item level, and fillers past the count are dropped. The limit comes from one
  place, `engine/plannerSockets.ts` `plannerSocketCap` (no path aliases): the base's `socketCaps` at the item level
  (`socketCapAt`), except that a quiver (Arrows `aq2`, Bolts `cq2`: types under `bowq` / `xboq`) takes 1 socket at any
  item level, a planner rule: bases.json has `socketCaps [0, 0, 0]` for them, the cube adds one (cubemain "Adds
  Socket(1)": normal and magic quivers with a gem and a Socket Donut, rare and unique ones with Lucion's Essence `u17`),
  and the result is the base `aq0` / `cq0` "Magic Arrows (soc)" (weapons.txt `gemsockets` 1, gem apply type 0). The
  planner keeps the base `aq2` / `cq2` (same types; `aq0` / `cq0` are not in bases.json), and its fillers give their
  weapon column (the stash engine's default for a base without a gem apply type). The reducer, the socket count
  buttons, the runeword rules (`runewordRowReasons`), `affixSocketCount`, `itemProblems` and the user-data scan's
  `planned sockets` all read it, and the build editor uses the same rule (`plannerMaxSockets`: a runeword's base list
  and base line, a unique quiver's socket fillers). The save import plans a socketed `aq0` / `cq0` on `aq2` / `cq2` with
  its one socket (`SOCKETED_QUIVER_BASES`). So lowering the item level lowers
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
  `affixLevel` of the Affixes page. Slot limits (`slotLimits`): 1 + 1 / 3 + 3; a rare jewel at most 4 in total, at
  most 3 of a kind (`RARE_JEWEL_AFFIXES`; "Too many affixes: 5 (the planner allows a rare jewel at most 4 affixes: up to 3 prefixes
  and 3 suffixes)"); with the perk one affix past them in total. The reducer, `hasFreeSlot` / `canAddAffix`, the
  picker's `slots-full`, the blocks' free slots (`kindSlots`) and `itemProblems` all read `slotLimits`.
- Numbers (`engine/plannerItemText.ts`): the item becomes a synthetic saved item (`plannedToStashItem`) and the stash
  text engine writes the tooltip (`renderPlannedItem`): affix stats at their rolls (`engine/plannerStats.ts`), ethereal
  ×1.5 defence / damage and −10 requirements, enhanced and flat damage / defence, required level, sockets, socket fillers'
  stats for the base's gem apply type. Enhanced Defense sets the base defence to the base's maximum + 1 (checked against
  the fixture saves: every magic / rare / crafted armour with Enhanced Defense has it).
- **Enhancement target** (builds `utils/crafts.ts` `EnhancementTarget`, `baseEnhancementTarget(base, typeByCode,
lookups, plannedTargetOptions(item, base))`; undefined for a base without a gear slot): what the base's enhancements are chosen and summed by, from the
  base, not the gear slot: `corruptionSlot`, the enhance.json corruption slot whose item type is the base's most
  specific type (`quiver` for Arrows and Bolts, type `misl`; the Unique Charm table never), `families`, the crafting
  families whose forging, D-stoning and meld rows apply (the corruption slot's family; none for a quiver), and
  `anointmentPools`, the first pool the base's type is (none when no pool takes it: a quiver). The `base` itself picks a
  forging's bonus among crafting.json `subtypes` (`forgingBonus`; wand, staff, orb rune forging), no extra field. No anointment, forging,
  D-stoning or gem meld recipe of cubemain takes a quiver (forging is blocked by "Trap Quiver" rows). The picker
  (`craftPickerGroups`), the lines (`renderCraft`), the sums (`enhancementSources`) and the problems (`itemProblems`) all
  take it; the build editor builds it from the slot's item (FEATURE-BUILD-SHARING.md, "Enhancement target").
  `crafts.test.ts` checks every planner base: its corruption slot's type is one of its types, and every base but the
  quivers has the slot family's corruption slot and one crafting family.
- Enhancements (`engine/plannerEnhancementStats.ts` `enhancementSources`, with the base's enhancement target, its type
  ancestors, tier and the item's quality) add their saved stats to the item's own stats, the way the cube writes them
  into the item (the fixture item below has its Dragon Stone stats in its own list):
  - **Corruption / anointment**: the outcome's mods (enhance.json `stats`) at the annotation's `rolls`: a ranged mod at
    its roll (absent: the data's max), a chance mod only when its entry is not 0. A corruption outcome with quality
    `variants` uses the variant of the item's quality (magic `mag`, rare `rar`); in ESR 3.4 the only variants are for
    Superior / Normal / Low Quality items (body armour roll 15, belt roll 18), so magic and rare items get the main
    outcome, the one `renderCraft` shows. A text-only mod (an anointment's "Socketed (3)") is shown, not added. A
    corruption for another slot or an anointment the base cannot roll (`anointmentFits`) adds nothing.
  - **Forging**: `forgingBonus` (fixed values): for a known base the first of the option's `subtypes` that matches it
    (crafting.json, cubemain file order: a wand, staff or orb has its own rune forging bonus for 39 runes, I Rune +30
    Defense instead of +15% Enhanced Damage; the Mythical Arcane Staff's own `m11` rows give the weapon bonus), else
    `statsBySlot` of the target's family. That the cube takes the first matching row in file order is the standard cube
    behaviour the data relies on, not checked in game for these rows (game fact 30). An unknown base (a custom item in a build slot)
    gets the family's bonus, and its line says "Wands, staves and orbs get another bonus (the Mythical Arcane Staff does not)." when they do.
  - An enhancement that does not fit the target (`craftUnfitReason`: a corruption for another kind of item, a kind the
    base cannot take, a known forging, D-stoning or meld option without a row for the base's family) adds nothing and
    says why ("Made for another kind of item, so nothing is added.", "Cannot be applied to a quiver.", "Cannot be
    applied to a weapon."); `itemProblems`, given the enhancement data (its `enhancements` argument: the page's, the
    build card's and the build dialog's `PlannerTextData`), lists each such enhancement and an anointment of another
    pool as a problem ("Corruption: made for another kind of item, so nothing is added."). Stored items keep loading as
    they are (`asPlannedItem` unchanged).
  - **D-stoning / gem melding**: `stackingCraftStats` with the item (type ancestors, tier), in the item's craft order,
    each starting from the cap / counter state the earlier ones left: shared caps and the one meld counter (20 melds on
    a weapon, 10 elsewhere, all gems together) work across entries. Uses past the point where no cube row applies add
    nothing, level requirement included ("Only 20 of the 25 uses add anything: after that no cube recipe applies to this
    item."). The cap stats themselves (`item_fasterattackrate_cap` …, which a real item stores) are not added: they
    have no tooltip line.
  - **Maple Leaves** (`mapled`): the item's added level requirement was removed (cubemain `[SECRET50]`, see "Maple
    Leaves" below): the D-stonings' and melds' `item_levelreq` is left out of the sums (Required Level, Added up, the
    summary bar, the build cards), their "+12 Level Required" goes to what they do not add ("+12 Level Required: removed
    with Maple Leaves."), and the builds' stacking lines say so. All of it: neither a partial removal nor the leaf count
    is stored. No affix of affixes.json carries stat 92 (`levelreq`), so for a magic or rare item the added level
    requirement is the enhancements'.
  - **Sanctification** (a jewel's; a ring's or amulet's): the outcome's mods (enhance.json `sanctificationOutcomes`
    `stats`) at the annotation's `rolls`, like a corruption (no chance mods in ESR 3.4); a second one adds nothing
    ("An item can be sanctified once, so nothing is added.", builds `sanctificationOrderReason`); on any other base it
    is unfit ("Only jewels, rings and amulets can be sanctified, so nothing is added."); `itemProblems` lists both
    ("Sanctification: …"; a socketed jewel's with its socket). See "Sanctification" below.
  - **Second anointment** (the Blacksmith perk Sanctimonious): the second `anointment` entry adds its outcome at its own
    `rolls` like the first; a third one, a second one on a ring or amulet and a second Socketed outcome add nothing and
    say why (builds `anointmentOrderReason`); `itemProblems` lists them ("Anointment: an item can be anointed twice at
    most, so nothing is added.").
  - Each enhancement says what it does not add (`notAdded`): a chance bonus that did not roll, a text-only mod, unused
    uses, an annotation the data or the base does not take. Without the enhancement data (the builds' planner data) or
    for a base without a gear slot, a note says the enhancements are not included.
  - The base's Enhanced Defense rule (maximum + 1) reads the affixes only: an enhancement's Enhanced Defense does not
    change the base defence.
- **Storage limits** (`storedStats`; `PlannerTextData.statSave` is required, so every screen that draws a planned item
  applies them: the page, the build cards, the save import's tests): a save stores each stat in a fixed number of bits with an offset (stash.json
  `stats`: Save Bits and Save Add, the numbers the stash parser reads with), so one stat list holds values from −add to
  2^bits − 1 − add, one entry per stat and param. The item's own list (affixes + enhancements) and the runeword's list
  are summed and held within that; each held stat gets a note on the card ("Own stats: +500% Enhanced Damage, the most an
  item can store (the sum is +647% Enhanced Damage)."; `plannerAddedUp.test.ts`: a Bloodlust Dimensional Blade, +400%,
  with a corruption rolled at 175% and Forging Hammer ×6, +72%). Common limits (ESR 3.4 itemstatcost.txt): Enhanced Damage
  (`item_maxdamage_percent` / `item_mindamage_percent`, 9 bits, add 11) and Enhanced Defense (`item_armor_percent`, 9
  bits, add 11): −11 to 500; attack speed, Crushing Blow, Deadly Strike, all skills, damage to demons / undead (16 bits,
  add 1000): −1000 to 64 535; strength / dexterity (14 bits, add 1000); `item_levelreq` (10 bits, add 100). The mod author
  confirmed that weapons' Enhanced Damage is capped by save bits (the Forging Hammer's 500%); whether the game holds
  other stats at the limit or wraps them is not known (game facts list). Socket fillers are their own items, so their
  stats still add to a held line in the added-up list (+530% with two I Runes).

### Transformed gloves, belts and boots (`engine/plannerTransform.ts`)

**From the files.** cubemain `[SECRET31]`–`[SECRET36]` (ESR 3.4 lines 14892–15413, 522 rows), the Ancient Scrolls
31–36, turn gloves, belts and boots into each other, all six directions: #31 Belt → Gloves, #32 Boots → Gloves, #33
Gloves → Belt, #34 Boots → Belt, #35 Gloves → Boots, #36 Belt → Boots. `input 1` is `"<base code>,set|crf|rar|uni"` (rare,
set, crafted and unique items; no magic or white rows), with 2 Elixirs, a chipped gem and the scroll (`output b` gives
it back; the unique rows also take 2 Maple Leaves); the output `"<counterpart code>,mod"` is the base of the same tier
of the other kind (Sash `lbl` ↔ Leather Gloves `lgl` ↔ Boots `lbt` …, Muscle Wrap `msb` ↔ Iron Guards `irg` ↔ Crystal
Boots `dbt`), keeping the item's modifiers. Every row has the condition op 18 on `item_levelreq` = 0: the item must have
no added level requirement. bases.json lists the pairs as `transforms` (GAME-DATA.md); every pair is mutual and of one
qlvl and tier.

**What it means for a planned item.** The affixes of a transformed item come from one type: the one it was rolled as
(boots can carry belt affixes, never a mix). Each enhancement uses the type the item was when it was applied, and the
item can go back and forth, so one item can carry a gloves corruption, a belt anointment and boots melds.

- `rolledAs` (rare only): the base the affixes were rolled on, a rare counterpart of `base` (`rareCounterparts`: bases.json
  `transforms` whose `qualities` hold `rar`), or `base` itself: an item turned back to its own type that keeps
  enhancements made as another type ("Transformed item: its affixes are its own (gloves); its enhancements can be
  those of gloves, belts or boots."). Absent: not transformed. `asPlannedItem` checks the shape only (a code); `v`
  stays 1 and codes `ESRI1-` (an optional field; an older app drops it). The item counts as transformed only while
  `rolledAs` is valid (`isTransformedItem(item, base)`: a rare item, the base itself or a rare counterpart): an invalid
  one (a magic item, a sword code on gloves, a counterpart an ESR update removed) is its one transform problem and
  otherwise ignored: the affixes are judged on the item's own base and the enhancement target is the item's own type
  (`affixBaseOf`, `plannedTargetOptions(item, base)`; builds `itemEnhancementTarget` and the user-data scan the same).
- Affix rules (`affixBaseOf(item, base, bases)`): the affixes' item types and class, the affix level (qlvl, magicLvl) and
  the automod pool come from the rolled-as base: `affixStatuses`, `canAddAffix`, `affixPickerSource` take it as their
  last argument, `itemProblems` finds it through its `enhancements` data's `bases`, the crafter passes it. So "of
  Shielding" (helms, body armour, shields, belts, staves, wands) is legal on Gladiator Boots rolled as a Military Belt and
  a boots-only suffix then is not; Iron Guards rolled as a Muscle Wrap take the Wrap's Strength automods (group 307, the
  gloves' own is 320). Defence, requirements, sockets, the slot, the extra-affix perk and the tooltip's base lines stay
  the item's own base's.
- Reducer: `setRolledAs(code | null)` sets, changes or clears it for a rare item on a base with rare counterparts (another
  code does nothing) and keeps the affixes the picker would still offer, in pick order (`withFittingAffixes`, the base
  change's path; outdated ones dropped); the enhancements stay. A base change keeps `rolledAs` when it is the new base or
  one of its rare counterparts (Military Belt affixes on Gladiator Boots → Gladiator Gauntlets: kept; → the belt itself:
  rolled as itself), else clears it ("… and the transform (the affixes were rolled on a base it cannot be turned into)");
  the enhancements are cleared as on any base change. A switch to magic clears it and keeps the affixes that fit the own
  base, with the toast "Not transformed any more: the transform recipes take rare, set, crafted and unique items, not
  magic ones. Removed 1 affix that cannot roll on boots. 3 enhancements made as another type now add nothing."
  (`transformEndedMessage`; the affixes counted against those the magic quality keeps, the reducer's `magicAffixes`).
- Problems (`transformProblem`, in `itemProblems`): "Only rare items can be transformed (affixes rolled as another item
  type)", "Cap cannot be transformed", `Affixes rolled as "zzz": that base is not in the current game data`, and after an
  ESR update a base that is no rare counterpart any more: "Sash cannot be transformed into Heavy Boots".
- Enhancements: the item's target is `plannerEnhancementTarget(base, typeByCode, lookups, item)` (plannerLegality.ts, the planner's one call of `baseEnhancementTarget`, with `plannedTargetOptions(item, base)`: `{ transformed: true }` for a valid `rolledAs`, plus `runeword: 'magic'` for an item with `rw` and `mapled`)
  (FEATURE-BUILD-SHARING.md, "Transformed target"): the three types' corruption tables and anointment pools and the three
  crafting families, the item's own first. The Enhancements blocks' pickers group the options by type ("Corruption: as
  Gloves", "Anointment: as Belt", "Rune Forging: as Boots", "Gem melding: as Belt"; D-stoning once: the same rows for the
  three); a forging or meld of another type stores `as` (never the target's own family: a meld's `as` equal to it keys
  like no `as`, `craftIdentity(craft, target)`, so the same meld stored both ways is one entry). One corruption and one
  forging in all, and up to two anointments (the second with Sanctimonious, see "Second anointment");
  melds of the three types are separate entries on the one meld counter (cubemain 14221 gloves, 14237 boots, 14245 belt:
  each `meldflag` ≤ 9 and +1, so 10 melds in all, +4 level requirement each), applied in craft order. An entry of another
  type says so in its title ("Perfect Ruby ×2 · as Belt", "Corruption as Gloves" in the blocks; an unfit glove, belt or
  boot corruption keeps its type too) and in Added up's "Includes:" and notes ("Perfect Ruby ×2 as Belt", "Rune
  Forging: Ko Rune as Belt", "Corruption as Gloves"). The sums use each entry's type:
  a forging's bonus is its `as` family's row, a meld's rows its `as` family's (the cube rows of a meld are matched with
  the item's type swapped for that type, `stackingItemOf`).
- Preview notes: "Transformed: affixes rolled as a belt (Military Belt)." (`transformNote`); with a gem meld made as
  another type and no `mapled` the hint `meldBeforeTransformHint` (below); else with any D-stoning or meld
  also "The transform recipes need an item without added level requirement (Maple Leaves remove it)." (the rows'
  `item_levelreq` = 0 condition; D-stones and melds add to it), or with `mapled` "The transform recipes need an item
  without added level requirement: it was removed with Maple Leaves, so it is not counted."
- Hint, not a problem (`meldBeforeTransformHint`, only what is certain): a gem meld made as another type than the
  item's own (`as`) on an item without `mapled`: the item was transformed into its own type after that meld, and the
  transform rows need `item_levelreq` = 0, so that level requirement was removed; the item is possible, only the
  Required Level shown is too high: "A meld made as Boots means the item was transformed after it, which needs its
  added level requirement removed first: tick Maple Leaves to leave it out of the Required Level." (next to the Maple
  Leaves switch, in the planner and the build editor, and once among the preview notes; the build editor's item card
  leaves it out of its notes, `isMeldBeforeTransformHint`, so the editor shows it once, in the Maple Leaves box). Melds of the item's own type
  and D-stonings (no `as`: the same rows for the three types) can have come after the last transform, so they raise
  nothing; whether all of the level requirement was removed is the user's choice (`mapled` removes all of it).
- Tests: `plannerTransform.data.test.ts` (rules, reducer, problems, target, notes, share code), `plannerTransformJewels.data.test.ts` (with planned jewels: the one target, a jewel never transformed or mapled, a transformed host's and its jewel's problems, sockets kept by a rolled-as change, Maple Leaves leaving a jewel's required level), `crafts.test.ts` ("a
  transformed glove, belt or boot"), `plannedItems.data.test.ts` (the build card equals the page for transformed
  Sharkskin Gloves with enhancements of three types: Required Level 73 = 25 + 10 melds and 2 D-stone uses at +4),
  `bundleIntegrity.test.ts` (the pairs), the user-data scan (`planned transform`, a forging's or meld's `as`).

### Maple Leaves

cubemain `[SECRET50]` (ESR 3.4 lines 15479–15485), inputs `<type>` + `gem5` (a Perfect Gem) + `map` (Maple Leaf) +
`50a` (Ancient Scroll 50, given back as `output b`), output `useitem` with `levelreq` −1 or −2 and nothing else, any
quality: "Lvl Req -1" weapon (`weap`, op 15 `item_levelreq` ≥ 1), "Lvl Req -1" armour / ring / amulet (op 18 = 1), "Lvl
Req -2" armour / ring / amulet (op 15 ≥ 1, after the = 1 row). So one recipe removes 1 from a weapon and 2 from armour (1 when 1 is left, if the cube takes the first matching row: game fact 30)
(gloves, belts and boots are `armo`), rings and amulets; no row takes a quiver (`misl`, neither weapon nor armour),
charm or jewel. The only cube rows that add `item_levelreq` are the D-stonings and gem melds (+2 to +4 per use by item type) and
Tinkering (`[SECRET22]`, +2; not planned); no corruption, anointment or forging outcome and no affix (`levelreq` property, stat 92)
has it, and no other row lowers it. `PlannedItem.mapled` marks it as removed, all of it (Rules and numbers).

### Second anointment

The Blacksmith perk Sanctimonious ("You can anoint your weapon and armor an additional time.", docs/specializations.htm;
perk stat `blacksmithing_15`, 960). cubemain (ESR 3.4): 1902 "Check if Already Anointed - Sanctimonious" (`any` +
the orb, `item_anointed` ≥ 2 → void), 1903 "Check if Anointment Pending - Sanctimonious", 1904–1948 "Add Anointment
Dummy Stat - <type> Socketed - Sanctimonious" (`"<type>,nru,sock"`) and 1949–1993 the same without `sock`, each with the
condition op 3 `blacksmithing_15` ≥ 1 and the same `anointed_dummy` range as the plain rows (1995–2084), then 1994 "Check
if Already Anointed" (`item_anointed` = 1 → void) for everyone else. The Sanctimonious rows cover the 33 weapon types,
body armour, the 4 helmet and 4 shield types, gloves, belts and boots, not rings and amulets (enhance.json `secondPerk`
on those 45 pools). So: the second anointment rolls the same pool and range as the first; it needs no socket (both
variants exist; a socketed item rolls one less, so never the pool's last outcome, "Socketed (3)"); it is `nru` like the
first (every anointment row); nothing stops the same outcome twice, except Socketed (after it the item has sockets).
In the planner the second `anointment` entry of `crafts` is the second anointment (no new field); see Rules and
numbers and FEATURE-BUILD-SHARING.md ("Second anointment").

### Sanctification

**From the files** (ESR 3.4 cubemain.txt; Lucion's Relic of Sanctification `u18`):

- Jewels: 1658 "Check if already Sanctified - Jewel" (`jewl` + `u18`, op 18 `item_sanctification` (234) = 1 → `void`:
  once per jewel), 1659 "Add Sanctification Dummy Stat - Jewel" (`jewl` + `u18`, op 16 `item_sanctification_dummy` (236)
  = 0 → `useitem` with `sanctified-dummy` 1–217), 1660–1876 "Jewel Sanctification 1–217" (`jewl` alone, op 18 dummy =
  N → `useitem`: `sanctified` 1, the dummy −N and three bonus mods). The inputs carry no quality qualifier (any jewel,
  `jew` and `mjw` alike, unique ones included) and no `sock` / `nru`.
- Amulets 1218–1437 and rings 1438–1657: the same rows on `amul` / `ring` behind "Trap Amulet / Ring Sanctification -
  Requires Jewelcrafting 11" (op 6 on perk stat `jeweler_11` (971) = 0 → `void`), with the marker
  `item_sanctification_jewelry` (1057) instead; their 217 outcomes equal the jewels' (checked in the generator,
  `perkItems`). specializations.htm: Hallowed Accessories "You can sanctify rings and amulets." ESR 3.3.02 patch note:
  "Fixed a bug where rings and amulets socketed with sanctified jewels could not be sanctified (…)", so a sanctified
  jewel goes in a socket (the jewelry marker exists so that its marker does not count as the host's).
- Each outcome: 3 mods, no `chance`; 224 fixed and 427 ranged (`str` 15–25, `hp` 30–50, `all-speeds` 5–10, …).
  special_crafting_outcomes.htm: "Sanctifications are bonuses obtained through transmuting Lucion's Relic of
  Sanctification with any jewel. After transmuting a jewel with the relic, you need to transmute it again to
  effectively sanctify it. A jewel can only be sanctified once." No toml config of d2rloader names sanctification.

**In the planner**: a `sanctification` craft (`{ kind, roll, rolls? }`, FEATURE-BUILD-SHARING.md) in a jewel's `crafts`
(the only kind `JEWEL_CRAFT_KINDS` allows), a ring's or an amulet's. The crafter shows one block, Sanctification, with a
picker over the 217 outcomes (searchable by stat text) and a roll row per ranged mod; the intro reads "Sanctification is
added into the jewel's numbers. Set what each bonus rolled." `PlannedJewelDialog` shows it (it does not pass
`hideEnhancements`; ids use its `planner-jewel` prefix). A sanctified jewel in a socket adds its sanctification to its
host through `composeItem` (the nested jewel's own stats include it): the socket's lines, Added up and "Includes" (the
jewel's name) count it (`plannerSanctification.data.test.ts`). A base change keeps a sanctification among jewels, rings
and amulets (Jewel ↔ Mythical Jewel, Ring ↔ Amulet: the same outcomes; "removed 1 enhancement (they depend on the item
type; the sanctification stays)"), and the reducer refuses any other kind on a jewel. A stored corruption, anointment or
sanctification whose outcome the data no longer has, whose `rolls` count differs from the outcome's mods or whose roll
is out of range is listed by `itemProblems` ("Sanctification: not in the current game data, so nothing is added."). In a build the jewel keeps it (`plannedItemForBuild`
strips the host's crafts only) and `PlannedJewelFiller` lists it. No item of the fixture saves is sanctified (none of
3 797 items carries stat 234, 236 or 1057; `plannerItemText.fixture.integration.test.ts` says so), so there is no ground
truth yet.

### Jewels (`engine/plannerJewels.ts`)

- **On their own.** `jew` (Jewel, qlvl 0) and `mjw` (Mythical Jewel, qlvl 100), type `jewl` (magic and rare), are
  planner bases (`isPlannerBase`: gear or `isJewelBase`). 102 prefixes and 103 suffixes of affixes.json roll on jewels
  (`itypes` `jewl`), the same stats in any host; there is no jewel automod (the reducer refuses one). A jewel has no Ethereal, base defence,
  sockets, runeword, extra-affix perk (Hidden Potential is for rings and amulets) or gear slot (`baseSlot` undefined);
  its Enhancements section holds Sanctification only: `plannerEnhancementTarget` (plannerLegality.ts, the one place the
  crafter, the numbers and the problems ask) returns builds' `jewelEnhancementTarget` for it (see "Sanctification";
  never corrupted, anointed, forged, D-stoned or melded). The
  affix level is `affixLevel` with the base's qlvl (game fact 25). A jewel is never transformed or mapled (`PlannedJewel` omits `rolledAs` and `mapled`, `asPlannedItem` rejects them on a jewel base, the reducer refuses `setRolledAs` / `setMapled`, and the crafter shows neither the "Transformed item" section nor the Maple Leaves switch, also in `PlannedJewelDialog`); a planned jewel in a transformed host is judged on its own jewel base, never on the host's rolled-as base. A base change to a jewel drops everything a jewel
  cannot have (and a runeword); the build slot picker never offers a jewel (`plannedFitsSlot` false, `libraryMatches`
  leaves them out even with "show all", a pasted jewel code says "This code holds a jewel: a jewel goes in a socket, not
  in a gear slot.").
- **In a socket.** A planned item's `socketed` holds filler codes and planned jewels in socket order (no gaps). The
  reducer's `setSocketJewel(index, jewel)` puts one in (the socket-order rule of `setFiller`; validated by
  `asPlannedJewel`, its affix ids made current; nothing while a runeword holds the sockets), `clearFiller(index)`
  empties a socket of either kind, `load` makes the nested jewels' affix ids current too. `plannedToStashItem` composes
  each planned jewel as a full (non-compact) child with its own stats at their rolls and its affix ids, so the stash
  engine adds its stats (`socketStats`: a non-filler gives its own stats) and counts its required level (`requiredLevel`
  takes the highest of the item and its socketed items: a jewel's Ruby at required level 58 raises a Cruel sword's 46).
  The view (`PlannedItemView.socketed`, `PlannedSocketView`): `index`, `kind` (`filler` | `jewel`), `code` (the jewel's
  base code), `name` (the jewel's display name), `lines` (what it gives the item: a jewel's own stat lines and text
  bonuses), `jewel` (the jewel's own `PlannedItemView`), `problems` (the jewel's own `itemProblems`); `socketSlots`
  lists every socket, the empty ones as `{ index, kind: 'empty' }`. A jewel's storage hits and notes are the host's,
  prefixed "Socket 2, jewel" (in a runeword's jewel socket "Jewel socket 1": `socketJewelPrefix`, `socketPlace`).
  `itemProblems` (given `bases` in its check data, as every screen's `PlannerTextData` has) lists each planned jewel's
  problems with its socket: "Socket 2, jewel: Prefix "Ruby": Outdated affix: no longer in the game data".
- **The jewel picker** (`components/PlannedJewelDialog.tsx`, see "`PlannedJewelDialog` for other screens"): the
  three ways in of the build slot picker's planned items. A first view (a `Command` list) with the search field
  "Search my jewels or paste a jewel code…": **Craft a Jewel… / Craft a Mythical Jewel…** (only the kinds the socket
  takes), **My items** (the saved jewels of those kinds, searched by label and name; jewels of another kind are
  counted, "1 saved jewel is of another kind: this socket takes a Mythical Jewel."), and a pasted code or link
  (`decodePlannedItem`: the decode error texts, "This code holds a planned Crystal Sword, not a jewel: only a jewel
  goes in this socket.", "This code holds a Jewel; this socket takes a Mythical Jewel."; `engine/plannerJewelPicker.ts`,
  tested). Crafting opens `ItemCrafter` on the jewel base (`lock.base`, `idPrefix` `planner-jewel`) beside
  `PlannedItemPreview`, stacked with `PlannedItemSummary` on narrow screens; it edits a local draft: **Add jewel** /
  **Save changes** (with `initial` the crafter opens at once and Save changes needs a change), **Back** to the first
  view, **Save to my items** (the planner page's list follows through a `storage` event), leaving with changes asks
  first ("Discard your changes?"). The picked jewel's stored affix ids are made current (`load`) before `onPick`.
- **Runeword jewel sockets** (owner decision "Any matching jewel": a magic or rare planned jewel of the recipe's kind,
  Jewel for a `jew` socket, Mythical Jewel for an `mjw` one; its stats and required level count as in any socket, NOT
  VERIFIED in game). 14 runewords have jewel rows in ESR 3.4 (128 rows, 100 with an `mjw`): one jewel (Jewel or
  Mythical Jewel) up to four in every order of kinds (Shinigami, 31 rows per item type). Rows that differ only by jewel
  kind have the same mods and every order of kinds has a row (`plannerJewels.test.ts` "the data"), so the jewels choose
  the row's jewel codes, not the stats.
  - Layout: `socketed` holds the runes from socket 1 on (`setRuneword`), then the planned jewels of the recipe's jewel
    sockets (the last sockets), filled in order, no gaps: stored items (runes first, jewel sockets empty) need no
    change. The recipe (runes.txt) lists the jewels first, and the real Tourbillion of the fixture saves has its two
    rare jewels in sockets 1 and 2 (part 5 below): evidence that the game's order is the recipe's, not checked in
    game. The planner's views (the socket list, the preview's "Socketed with") show the recipe's order, the jewel
    sockets first, without moving the stored list.
  - **Positions per representation** (each hand-over keeps its own order, all of them tested):
    - a save: the recipe's order, the jewels first (`plannerItemText.fixture.integration.test.ts` part 5, the fixture
      Tourbillion);
    - a planned item with `rw` (this page, a build's `planned` ref made in the dialogs): the runes first, then the
      planned jewels in the recipe's jewel order (`plannerJewels.test.ts` "runeword jewel sockets"); the save import
      never makes one (a magic runeword becomes a runeword ref with a `magicBase`), so nothing reorders a save into it;
    - a build's runeword ref (normal, or magic with `magicBase`, which holds no fillers): `socketed` is its jewel
      sockets only, in the recipe's jewel order (the save's order of its jewels: `buildDraft.test.ts` "keeps a
      runeword's jewels in the save's socket order", `buildDraft.fixture.integration.test.ts` checks a fitting row with
      `jewelsFitRow`).
    - Every view names a runeword's jewel sockets the same way, "Jewel socket N" in the recipe's jewel order: the
      planner's socket list (jewel sockets first, then the runes, no item socket numbers), its problems and notes
      ("Jewel socket 2: …", `socketPlace`), the build page ("Jewel sockets:", each "Jewel socket N") and the build
      editor's rows. Both builds and the planner judge them with the same functions (`rowJewelChoices`,
      `jewelsFitRow`).
  - Which kinds a jewel socket takes (`runewordJewelChoices`, `runewordJewelSockets` for the editor): the n-th jewel
    codes of the fitting rows whose other jewel sockets take the item's other planned jewels; both kinds wherever the
    data has both rows (all 14 today). The dialog's `baseCodes` is that list.
  - `setSocketJewel(index, jewel)` with a runeword: only when the runeword applies (`ok`), into a jewel socket holding
    a jewel or the first empty socket (never a rune's), of a kind that socket takes; the row and the rolls follow
    (`plannedRunewordFor`). `setFiller` stays blocked (no rune or gem in a jewel socket); `clearFiller` removes a jewel
    (the later one moves up), never a rune.
  - `setRuneword` (pick or replace): the item's planned jewels go into the new recipe's jewel sockets after the runes
    when a row of it takes them all in their order, else they are dropped with a toast (`runewordJewelsMessage`:
    "Removed the 2 planned jewels: the recipe of Gold Scarab has no jewel sockets of their kind for them."); this also
    moves the jewels of an item without a runeword into the recipe's jewel sockets.
  - An item level or base change that lowers the socket limit cuts the sockets as for any item (the jewel sockets, the
    last stored ones, go first) and keeps the runeword on a shorter row of its recipe that fits what is left (Gold
    Scarab at an item level of 4 sockets: its 4-socket recipe, both jewels removed, said by `socketLossMessage`).
  - `removeRuneword`, a change to rare, an item level below the runeword's socket count or a base no row fits: every
    socket is emptied, jewels too, and the toast says so ("Removed the runeword Gold Scarab. The sockets are empty now
    (the 2 planned jewels were removed too)."; the base change: "…the sockets are empty now, its planned jewels too").
    A base change that keeps the runeword keeps the jewels; one with fewer sockets keeps the runeword's shorter recipe
    when it has one (Gold Scarab on Ring Mail: 5 sockets, the first jewel kept, "removed 1 socket past its limit with
    1 planned jewel").
  - `itemProblems`: a planned jewel of another kind than the applying row's code at its place ("Runeword "Sunlight":
    jewel socket 1 holds a Mythical Jewel, but its recipe takes a Jewel there": only when no row takes the jewels, a
    data change), a rune or gem in a jewel socket of a loaded item ("Runeword "Sunlight": jewel socket 1 holds a rune
    or gem (only a jewel goes there)"), and each jewel's own problems with its jewel socket ("Jewel socket 1: …").
- Ground truth (`plannerItemText.fixture.integration.test.ts`, part 5): the one runeword of the fixture saves with
  magic or rare jewels in its jewel sockets, a normal Tourbillion (`0gd`, SpinToWin.d2s, two rare Jewels in sockets 1
  and 2, then the runes), rebuilt as a magic item without affixes with the runeword, its runes and the two jewels
  (through the save import): the jewels choose the `jew,jew` row, and the runeword lines and each jewel's lines in its
  host match the stash engine's. Its 19 own stats are enhancements (+36 required level, cap stats …), so the required
  level and the added-up lines are not compared. The stash engine reads the save, not the game's rules: this shows the
  planner adds a jewel in a runeword's jewel socket as the stash page does, not that the game counts it.
- Ground truth (`plannerItemText.fixture.integration.test.ts`, part 4): the 261 magic and rare jewels of the fixture
  saves (2026-12-22, with the ESR 3.3.04 and the 3.4 shared stash side by side, so most stash jewels count twice; 122
  before the 3.4 stash; 228 rare: prefix + suffix counts 2+2, 3+1, 1+3, 1+2, 2+1, 3+0, 0+3; 5 in the sockets of uniques and runewords)
  are rebuilt by the save import under the real rules, have no problem and render like the stash engine (stat lines,
  magic name, required level); the socketed ones give their host the same lines and required level as the real ones.
  70 of them carry the throw damage stats 159 / 160 beside min / max damage: the save import leaves them out as other
  bonuses, and the stash engine shows no line for them.

### Runewords in magic items (`engine/plannerRuneword.ts`, `engine/plannerRunewordList.ts`)

The Archaeologist perk Power Overwhelming: ESR's `d2rloader/config/celestialrayone.archaeology.toml`,
`[magic_runewords]` (archaeology_13, perk stat 988): "The character can make runewords in magic items exactly as in
normal and superior ones: the game's runeword check (ITEMS_GetRunesTxtRecordFromItem) lets a magic item through while
this character socket items. The item keeps its magic modifiers and gains the runeword's. Once made, a magic runeword
stays one for everyone (saved, traded, shown)." `exclude_ingredient_types = ["gem"]`. The in-game perk text
(docs/specializations.htm) adds "You can socket magic weapons and armor as if they were of normal rarity."

- Magic only: `asPlannedItem` rejects `rw` on a rare; Rare removes it.
- Gem recipes are left out: a row with an ingredient that is neither a rune (`r01`…`r99`) nor a jewel (`isGemRow`):
  the gemwords and the mixed rune + gem helm recipes (16 rows of runewords.json in ESR 3.4).
- A row can be made when it fits the base's item types (`fitsItemTypes`: itypes / etypes against the base's
  ancestors), its socket count is at most the planner's limit at the item level (`plannerSocketCap`: the base's
  `socketCaps` at the item level, 1 for a quiver at any level; the perk's "as if of
  normal rarity" is the planner's socket rule already), and a Socketed affix, if any, sets that same count
  (`runewordRowReasons`: `type`, `sockets`, `socketed-affix`).
- `setRuneword(key, row)`: the socket count becomes the row's, the sockets hold its runes (a jewel recipe's jewel
  sockets after them: see "Runeword jewel sockets" under Jewels), the rolls start at max; it replaces any socket
  fillers and any runeword. While a runeword is set the socket count and the runes do not change (`setSockets` /
  `setFiller` do nothing, `clearFiller` only removes a planned jewel), and adding or
  replacing an affix that would change the count (a Socketed affix of another count) does nothing; the affix picker
  shows such an affix blocked: "Sets another socket count than the runeword's" (`runeword-sockets`). A Socketed affix
  of the same count is offered and the runeword stays.
- `removeRuneword`: the count stays, the sockets are emptied (planned jewels too). Remove, a change to rare, an item
  level whose socket limit is below the runeword's count, or a base that no row of it fits removes it the same way,
  with a toast (`runewordRemovedMessage`: "Removed the runeword Four: the base cannot have its 4 sockets at item level 30. The sockets are empty now.", with " (the planned jewel was removed too)" when there was one; the base change's
  message lists it). A base change that keeps it realigns the rolls with
  the row that applies on the new base. A runeword that did not fit before the change (loaded so) is left for the
  problems list.
- `itemProblems` (given `runewords`): "Outdated runeword: <name>", `Runeword "<name>" cannot be made in <base>`,
  `Runeword "<name>": the item's sockets and runes do not match its recipe (N sockets)` (a rune or gem in a jewel
  socket named as such), a roll out of range, a planned jewel of the wrong kind (see Jewels). The
  socket cap and a Socketed affix of another count are the socket checks' problems.
- Numbers: the row's saved stats at the rolls are the synthetic item's `runewordStats` (sorted by id and param): the
  stash engine adds them into damage, defence and the required-level stat like a real runeword's; the runes are the
  socket fillers, so their bonuses and level requirements count as on any socketed item. A runeword's Enhanced
  Defense does not set the base defence to max + 1 (only the item's own does). `runewordId` stays null (the planner
  has no string-table id; the base lines do not read it). `renderPlannedItem` returns `runeword`
  (`PlannedRunewordView`: status `ok` / `outdated` / `unfit` / `unknown` when the runeword data is not loaded; lines,
  mods, rolls, jewels, codes, rune names); only `ok` adds stats.
- Ground truth (`plannerItemText.fixture.integration.test.ts`, part 3): the two magic runewords of the fixture saves
  (SpinToWin.d2s, both on code `0fb`: Grand Leon and Hand of Justice, "hand of Justice" until ESR 3.4) rebuilt with `rw`, the rolls read off the
  saved runeword stats: the runeword lines match for both and `itemProblems` is empty; Grand Leon's own stat lines and
  base lines match exactly. Hand of Justice (Hellfire Sword) carries own stats no affix gives: `item_levelreq` 12,
  `item_fasterattackrate` 30 and its cap stat 584 at 30 are Dragon Stone ×6 on a weapon (+5 attack speed, +2 required
  level, +5 cap per use); rebuilt with that D-stoning (`ENHANCED` in the test), its own stat lines with the
  enhancement, its added-up lines and its base lines (Required Level 95) match the real item. Its
  `item_maxdamage_percent_perlevel` (219) 20, "+2.5% Enhanced Maximum Damage (Based on Character Level)", is in no
  corruption, anointment, forging, D-stoning or meld of the data and is left out of the comparison by name.
- Data test (`plannerRuneword.data.test.ts`): each of the 505 runeword rows without gems on every planner base it is
  for (62 339 pairs): wherever the base has the sockets at item level 99 (39 699 pairs, `plannerSocketCap`) the reducer
  makes it and `itemProblems` is empty; every row has such a base except the 17 charm recipes (`char`: charms are no
  planner bases). With the quiver socket, the 1-rune runewords whose item types include `misl` (Boar, Hare, Death) are
  offered on magic quivers; a second test makes each in Arrows and Bolts, with the runeword lines and the rune's weapon
  bonuses (the same lines as in a Crystal Sword).

## What the feedback round 1 changes for stored items

No stored shape changed and every item and build loads as before; these read differently:

- Rune forging on a wand, staff, orb or Mythical Arcane Staff (`m11`) now shows and sums the type's own cubemain row
  (crafting.json `subtypes`) instead of the generic weapon row, so the numbers of stored items of those types change.
- A stored forging, D-stoning or meld with no row for its item family now reads "Cannot be applied to …" instead of the
  stale-craft text (it adds nothing either way).
- A unique or set item on a unique-only base (Phase Blade, Shako …: not in bases.json) in a build now gets its own
  type's enhancement lists (`CraftLookups.typesByBaseName`): Azurewrath is offered the Sword anointment pool, and an
  anointment stored from another weapon pool now reads "Anointment outdated, pick again".

## What ESR 3.4 changes for stored items

No stored shape changed, nothing is migrated or rewritten (owner rule), and every item and build loads as before. These
read differently with the 3.4 data (checked with items stored under 3.3.04):

- Prefix `Bloodlust` p61 (+500% Enhanced Damage, 25% Deadly Strike, 25% Crushing Blow; stored signature
  `75:dmg%,deadly,crush|mele|g105`): magicprefix.txt row 61 is no longer spawnable (patch note "Removed the
  "Bloodlust" stat …"), so it is not in affixes.json. A stored one is listed as a problem, "Prefix "Bloodlust":
  Outdated affix: no longer in the game data", its stats are left out and the item's name loses the prefix. The other
  `Bloodlust`, p62 (+301 to 400%), is unchanged.
- Suffixes `of Acceleration` s373 and `of Transportation` s374 (boots): rare items roll them now (magicsuffix.txt
  `rare` 1), which is part of the signature (`…|g19` became `…|g19|r`), so a stored one shows as an outdated affix the
  same way. It has to be picked again.
- Runeword `Hand of Justice` (runes.txt `Runeword854`): its name string was "hand of Justice" until 3.4. A planned
  magic item stores the runeword's key and name, so one stored with the old name shows "Outdated runeword: hand of
  Justice" and its runeword stats are left out; picking the runeword again fixes it.
- Rune Forging with a Wo Rune (`rune:r46`, Indestructible): its cubemain rows are gone (patch note "Indestructibility
  can no longer be forged (2x Wo)"). A stored one stays listed as "Forging (rune r46)" with "Not in the current game
  data", adds nothing ("Not in the current game data for this item, so nothing is added." among what is not added) and
  can be removed; `itemProblems` does not list it (it lists outdated outcomes of corruption, anointment and
  sanctification only).
- All Skills or Stat Forging on a magic runeword (a planned item with `rw`, a build's runeword with a `magicBase`): now
  "Cannot be applied to a runeword.", adds nothing, and is a problem of the item ("Forging: cannot be applied to a
  runeword."), like Rune and Skill Forging before. See "Settled by the game files".

## Not modelled (shown under "What the planner does not model" or as the item's notes)

- ESR's own affix level formula (the vanilla one is used, as on the Affixes page).
- Whether an item always gets an automatic modifier (the pick is optional).
- Which socket counts each socketing method reaches (the count goes up to the base's limit at the item level).
- Whether a rare item can take each enhancement.
- The enhancements' cap / counter stats (stored on real items, no tooltip line); any limit on a stat other than what a
  save can store.
- Random class skills of class bases (staffmods), durability, inferior / superior quality, the class-specific required
  level of class affixes, per-level bonuses inside damage or defence, a quiver's quantity.
- A magic runeword's title (the magic name is kept).
- For a transformed item: what the transform does to the item besides the base (sockets, ethereal, defence, item level)
  and whether its enhancements could be made in that order (the level requirement condition is noted, and a meld of
  another type without `mapled` gets a hint to tick Maple Leaves).
- The Socketed anointment outcome on an item that already has sockets by other means (a Socketed affix, a socket
  recipe): the game rolls one less on a socketed item, so it never gets "Socketed (3)"; the planner only knows this
  for a second anointment after a Socketed first one.
- A partial Maple Leaves removal (some of the added level requirement removed): `mapled` removes all of it.
- Jewels: Brilliant Quality (the Jeweler perk that doubles a modifier), Primordial Jewels, Amplification and the
  gem-effect stats (1041 / 1044); what `item_jewelflag` (stat 484, on class-skill and all-skills jewels) limits; the
  sanctification marker stats (`item_sanctification`, not added by the planner).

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
9. How the game titles a magic runeword (magic name, runeword name, colour): the planner keeps the magic name and
   shows the runeword as its own block.
10. (Settled by the ESR 3.4 files: forging on a magic runeword, see "Settled by the game files" below. The number is
    kept so the other facts keep theirs.)
11. That the runeword's row is the first matching row in runes.txt order (rows of one key with the same runes and
    socket count but other item types and mods: Grief, Unlawful, Plague).
12. Whether a magic or rare jewel's own stats count in a runeword's jewel socket, also in a magic runeword made with
    Power Overwhelming (the planner adds them, owner decision; the socket editor says it is not verified). Whether the
    game wants the jewels in the recipe's order (jewels first, as runes.txt lists them; one real Tourbillion has them
    in sockets 1 and 2); the planner stores the jewels after the runes and shows the jewel sockets first, in the
    recipe's order.
13. That the cube writes corruption, anointment and forging stats into the item's own stat list like the D-stoning
    stats of the fixture item (assumed for all kinds), and that an enhancement's Enhanced Defense leaves the base
    defence alone.
14. Whether a stat summed past what a save stores is held at the limit (assumed, as the mod author said for weapons'
    Enhanced Damage) or wraps around, and whether the in-game tooltip shows the held value before the item is saved.
15. That every D-stoning and meld applies its rows as `stackingCraftStats` does (checked on one real item: Dragon
    Stone ×6).
16. Whether a socketed magic quiver can hold Boar, Hare or Death through Power Overwhelming (the perk text says "You
    can create runewords in magic items. You can socket magic weapons and armor as if they were of normal rarity.": a
    quiver is not a weapon or armour item type and its socket comes from the cube; the crafter offers them and says it
    is not verified), and whether a socketed quiver keeps its affixes (cubemain outputs `"aq0,mod"`).
17. That quivers cannot be anointed, forged, D-stoned or gem-melded on purpose (no cubemain recipe takes one; the
    planner offers only their corruptions).
18. Transformed items: what the `mod` output keeps besides the modifiers: sockets and their items, ethereal, the item
    level, the automod, the corrupted / anointed / meld / D-stone markers (the planner keeps them all as they are).
19. Whether the base defence is kept, re-rolled or set to the new base's maximum + 1 after a transform (the planner uses
    the item's own base's range).
20. Whether a Crucible forging flag (`item_craftflag` / `item_craftflag2`) from one type blocks forging, or its removal,
    after a transform (the planner keeps one forging per item, whatever its type).
21. Whether magic items are left out of the transform on purpose (no magic rows), and whether a set or unique item keeps
    its identity, its own properties and its set bonuses on the other base (builds place it in the other kind's slot and
    count its set pieces as worn there).
22. Whether a transformed glove, belt or boot can take its second anointment (Sanctimonious) from another type's pool
    than its first (the planner offers the three types' pools for the second). From the files: the Sanctimonious rows
    are keyed by the item's current type (`"<type>,nru[,sock]"` with `item_anointed` ≥ 2 → void), so a belt anointed
    once and transformed into boots matches the boots rows, if it still carries its anointed marker. Not from the
    files: that the marker (`item_anointed`) survives the `,mod` transform: what `mod` keeps is itself unverified (18).
23. That the Sanctimonious rows' perk condition (`op 3` on the character's `blacksmithing_15`) is checked for the
    character using the cube, like the other perk rows (assumed).
24. Transformed unique and set items in builds (see "In builds"): most unique gloves, belts and boots sit on
    unique-only bases (armor.txt `spawnable` 0: `2lg` … `5hb` named like the spawnable normal and exceptional bases,
    `ulg` … `uhc` like the elite ones), and the cubemain unique rows turn them into each other (`ulc` → `ulg` / `ulb`). The
    app finds a unique's base by its HTM base name in bases.json: the `2*` … `5*` ones resolve to the spawnable base of
    that name (Hand of Broc `2lg` → Leather Gloves `lgl`), the elite ones not at all (Spiderweb Sash `ulc`: no counterpart check; its
    enhancements go by its item type, `CraftLookups.typesByBaseName`). Whether those items behave like their namesakes is not verified.
25. The affix level of a Mythical Jewel (`mjw`, qlvl 100): the vanilla `affixLevel` with its qlvl is used; how magic
    and rare ones come about is not known.
26. A rare jewel's limit of 4 affixes, at most 3 of a kind (the vanilla rule; all 105 rare jewels of the fixture saves
    keep it).
27. That a socketed jewel's required level raises the host's (the vanilla rule, the stash engine's `requiredLevel`),
    and that its own stats count in the host as they are (no Amplification or gem-effect stats); also on a mapled item
    (Maple Leaves lower the item's own `item_levelreq`, so the planner keeps a jewel's or rune's required level).
28. Sanctification: whether Brilliant Quality can double a sanctification bonus (ESR 3.3.02 fixed it for "jewels that
    gained mod through cube recipes (other than recipes that returned the same jewel back)"; the sanctification rows
    return the same jewel), whether Amplification raises a sanctified jewel's bonuses in a socket, and whether a
    sanctified jewel's bonuses count in a runeword's jewel socket (see 12). That a sanctified jewel's bonuses count in
    its host like its affixes is the planner's rule (the 3.3.02 patch note shows it can be socketed).
29. That the Hallowed Accessories rows (op 6 on the character's `jeweler_11`) are checked for the character using the
    cube, like the other perk rows (assumed, see 23).
30. That the cube takes the first matching row in cubemain order where several rows take an item: a wand, staff or orb's
    own Rune Forging row before the weapon row (`forgingBonus`, "Forging" under Rules and numbers), and the Maple Leaves
    armour row "= 1 → −1" before "≥ 1 → −2" (so a requirement of 1 goes to 0, never below).

**Settled by the game files** (moved out of the list above; stated in the UI):

- Enhancements on a runeword (was fact 10). Corruption and anointment (every gear row that starts or rolls one has
  `nru`) and forging of every kind are rejected on any runeword, a magic one (Power Overwhelming) and a gemword
  included (a gemword is a completed runes.txt row like any runeword; that the game treats an item made from a
  completed runes.txt recipe as a runeword item is how `nru` works). D-stoning and gem melds (no `nru` row) are
  allowed. Forging, source: ESR 3.4 cubemain.txt, where every forging row for weapons and armour of a quality a
  runeword can have carries `nru`: "Rune Forging" and "<Weapon / Armor> Skill Forging" (as before), "All Skill
  Forging" and "<quality> Stat Forging" for Normal, High Quality and Low Quality (as before) and, new in 3.4, the
  magic rows "Mag Stat Forging …" (11 rows, 11589–11599: `weap,mag,nru`, `armo,mag,nru`, `any,mag,nru`) and "All
  Skill Forging Magic" (12590–12591: `weap,mag,nru`, `armo,mag,nru`), with their "Remove …" and "Crucible - …"
  versions: 59 rows gained `nru` in 3.4 (51 Mag Stat Forging: 11 add, 11 remove, 18 Crucible add, 11 Crucible remove;
  8 All Skill Forging Magic: weapon and armour, each of the four). The forging rows left without `nru` take rare, crafted, set
  and unique items, rings, amulets (Aura Forging, "All Skill Forging Magic" `ring,mag` / `amul,mag`) and unique
  charms, none of which a runeword can be (no runes.txt row takes a ring or amulet). ESR 3.4 patch note: "Fixed
  various forging/unforging bugs related to runewords. You can no longer forge or unforge runewords, regardless if
  they're magic or not." Until 3.4 the magic All Skills and Stat Forging rows had no `nru`, and the planner offered
  them on a magic runeword with "not verified". Not settled by the files: a magic item forged before the runes go in
  (the rows only check that the item is no runeword when it is forged); the planner has no order of steps and treats
  the item as the runeword it ends up as.

**Questions for the mod author** (what the files do not settle):

- Mythical uniques: no transform row takes a mythical base (Headhunter's Mythical Hemp Band `m10`): are mythical gloves,
  belts and boots left out of the Ancient Scrolls 31–36 on purpose? (Builds leave them out.)
- The unique-only gloves, belts and boots bases (`2lg` … `5hb`, `ulg` … `uhc`, not spawnable): the transform rows turn
  them into each other; is the result meant to behave like the spawnable base of the same name?
- Does a transformed set item keep its set bonuses (and count as a piece of its set) on the other base, and does a unique
  keep its name and properties?

## `ItemCrafter` for other screens

```ts
interface ItemCrafterProps {
  value: PlannedItem | null;
  onChange: (item: PlannedItem | null) => void;
  data: PlannerData; // usePlannerData()
  slot?: PickerSlot; // limits the bases to this gear slot's group (baseSlot)
  hideEnhancements?: boolean; // leaves out the Enhancements section (the build editor's dialog)
  lock?: { base?: boolean; quality?: PlannedQuality }; // base shown without picker / Clear; only this quality offered
  hideSockets?: boolean; // leaves out the Sockets section (a magic runeword base: the runeword sets the sockets)
  hideRuneword?: boolean; // leaves out the Runeword section (a magic runeword base)
  idPrefix?: string; // element id prefix, default 'planner': a crafter nested in another one's dialog needs its own
}
```

No store, route or Supabase dependency; the affix picker is its own dialog. `usePlannerData()` loads `affixes`, `bases`,
`types`, `itemtext`, `materials`, `runewords`, `stash` (`useGameData`) plus the enhancement data (`useCraftData(true)`, loaded
separately) and returns `PlannerData` (assembled by the pure `plannerDataOf`): a `PlannerRules` and `PlannerTextData` in
one, the storage limits, the types by code, the socket filler options. Socket fillers are named by `socketFillerName`
(`engine/plannerOptions.ts`): materials.json's name, else the item's string in itemtext.json (Ko Rune `r19` has no
materials.json row in ESR 3.4), else the code; the filler picker, the preview and the "Includes" line use it, and a
data test checks every socket filler has a real name. A
socket filler or base code the data does not know (also a crafted one such as `constructor`) renders without stats and
is noted ("No stats are known for the socket filler …", "This item's base … is not in the current game data"): the
stash text engine looks codes up as own properties only.

## `PlannedJewelDialog` for other screens

```ts
interface PlannedJewelDialogProps {
  open: boolean; // content mounted only while open: every opening starts fresh
  onOpenChange: (open: boolean) => void; // false after a pick or an agreed cancel
  onPick: (jewel: PlannedJewel) => void; // validated (asPlannedJewel), affix ids current, of an allowed base
  initial?: PlannedJewel; // edit this jewel ("Save changes"): the crafter at once, its base locked
  baseCodes?: readonly string[]; // the jewel bases the socket takes; default JEWEL_BASE_CODES (both)
  data: PlannerData; // usePlannerData()
  returnFocus?: () => HTMLElement | null; // focus target on close (the opening button may be gone)
}
```

No store, route or host draft; its crafter uses `idPrefix` `planner-jewel`. Nested dialogs (the affix picker, the
discard prompt) are Radix dialogs: Escape closes the top one only (checked on the planner page in a headless browser).
For a runeword's jewel socket pass `runewordJewelChoices` / `runewordJewelSockets(…).choices[n]` as `baseCodes`.

## In builds

A build slot can hold a planned item (`{ "type": "planned", "name", "item" }`), and a runeword can be made in a planned
magic item (`RunewordItemRef.magicBase`, the Archaeologist perk Power Overwhelming). The build stores the whole item, so
every viewer sees it without local data; the build's slot crafts are its enhancements (the item's own `crafts` are
stripped). Shapes, validation, refresh and diff: builds-feature-docs/FEATURE-BUILD-SHARING.md ("Planned item",
"`magicBase`"). The build page and the editor draw such items:

- `PlannedItemBuildCard` is `PlannedItemTooltip` (with the **By source | Added up** switch, without the editing buttons)
  for the item **plus its slot's crafts** (an alternative's own crafts), on the builds' planner data
  (`usePlannedItemData`: affixes, bases, types, itemtext, materials, runewords and stash, with the storage limits and
  the types by code, `plannerTextDataOf`) and the screen's craft lookups (`PlannedItemContext.craftLookups`). Its
  damage, defence, requirements and required level are the planner's final numbers for the same item and
  enhancements, storage limits included (`plannedItems.data.test.ts` holds the build card's view model equal to the
  page's, for a Bloodlust Dimensional Blade of Grand Mastery held at +500% Enhanced Damage, and with every kind of
  enhancement); D-stonings past their cap add nothing there either. The card lists the enhancements (By source), so
  the slot's read-only "Crafting:" box is left out under it (the editor keeps its `CraftsEditor` row: that is where they
  are edited). The other item kinds keep the box, whose D-stoning / meld lines (`renderCrafts`) stop at the cube's cap too.
- `MagicModifiersBlock` (a runeword's `magicBase`) lists the magic item's own stat lines with `renderPlannedItem` and
  `PlannedLines` (affixes only: a magic base has no enhancements or fillers of its own) and says the runeword card's base
  numbers do not include them; it claims no damage or defence of its own.
- **Planned jewels in the sockets of uniques, mythicals, set items and runewords** (`SocketFiller = string |
PlannedJewel` in the ref's `socketed`, owner decision: jewels everywhere; unique jewels stay names):
  `PlannedJewelFiller` lists a jewel's socket ("Socket 2", a runeword's "Jewel socket 1"), its name in its quality
  colour with the quality and kind in words ("Rare · Jewel"), its own stat lines (`renderPlannedItem` `stats` and
  `textMods`) and its `itemProblems` (outdated affixes included), on the build page's "Socketed:" box and in the
  editor's socket rows (with Edit and an icon Remove, named with the socket). An outdated affix or base of such a jewel
  makes the ref's version diff `changed` (`outdatedJewels`, the slot's Outdated badge), as for a planned item. Those cards have no totals: the lines are listed, not added up. A
  runeword's jewel sockets take the jewel base its recipe rows name for each socket (`builds/utils/socketJewels.ts`
  `runewordJewelBases`, the `baseCodes` of the jewel dialog); a mismatch is listed under the sockets. The filler
  picker takes a pasted jewel code; "Add a jewel…" and Edit are where `PlannedJewelDialog` plugs in.

The build editor's slot picker (every slot: player, weapon swap, mercenary, alternatives; Full and Compact view) has
three ways in (FEATURE-BUILD-SHARING.md, "Planned items in the picker"):

- **Craft an item**: `PlannedItemDialog` (builds) hosts `ItemCrafter` with `slot` and `hideEnhancements`, beside
  `PlannedItemPreview` (stacked with `PlannedItemSummary` on narrow screens). It loads `usePlannerData()` when it opens,
  edits a local draft and writes to the build only on "Add to build" / "Save changes"; leaving with changes asks first
  (no link in it leaves the page: the perk note opens a new tab, skill and modifier names in a dialog only open their
  peek). On close, focus returns to the control that opened it (`returnFocus`: the slot's "Edit item" or picker button,
  the magic base row's Edit or "Make it in a magic item…"); on the page, the runeword picker returns it to Replace or
  "Pick a runeword", and Remove runeword moves it to "Pick a runeword". The magic base mode's socket problem counts in
  the narrow screens' sticky summary too.
  "Save to my items" adds the draft to this library (the same `item-planner/library` as the page).
- **My items**: the library entries that fit the slot (`baseSlotGroups` of the base), searched by label and name.
- **A pasted code or link** in the picker's search (`decodePlannedItem`; the error text from `codeErrorText`).

A saved or pasted item is loaded like on the page (`plannerActions.load`: stored affix ids made current) and its own
enhancements become the slot's crafts. A planned item in a slot gets "Edit item", which opens the dialog with it.

**Magic runeword base.** A runeword in a slot with a chosen base gets a "Magic base" row (`ItemChoicesEditor`): "Make it in a
magic item…" opens `PlannedItemDialog` in its magic base mode, `ItemCrafter` with `lock: { base: true, quality: 'magic' }`,
`hideSockets`, `hideRuneword` and `hideEnhancements` (the base is the runeword's, the runeword sets the sockets, the
slot's crafts are the enhancements). The item is stored as the ref's `magicBase`; Edit and Remove follow; another base
removes it with a toast. A Socketed affix of another count than the runeword's is listed as a problem (the planner's
`runeword-sockets` rule). Details: FEATURE-BUILD-SHARING.md ("Magic base" under Item Selection; "Two representations of
a magic runeword").

**Transformed gloves, belts and boots in builds** (FEATURE-BUILD-SHARING.md, "Slot flags" and "Slot filtering"). The
gloves, belt and boots pickers offer the unique and set items of the other two kinds as transformed (own group after the
slot's own items); such an item is enhanced as the slot's kind, on the counterpart of its base, with the three types'
options. A unique or set glove, belt or boot in its own slot can be marked "This item was transformed"
(`SlotFlags.transformed`); a planned rare item is transformed by its own `rolledAs` (the dialog of a boots slot offers
boots bases, then "This item was transformed" and "Affixes rolled as"). Maple Leaves is the slot's flag
(`SlotFlags.mapled`): the build stores neither `crafts` nor `mapled` inside a planned item (`plannedItemForBuild`), and
`plannedCardView(item, crafts, data, lookups, mapled)` gives the card both (`plannedItems.data.test.ts`: the transformed
Sharkskin Gloves card reads Required Level 73 without the flag and 25 with it, the same as on the page). A library or
pasted item with `mapled` and enhancements moves both to the slot.

**Items from a save.** "Start from a save file" on `/builds/new` turns equipped magic and rare items into planned items, and a
magic runeword into a runeword with a `magicBase` (`src/features/character/engine/plannedFromSave.ts`; details and limits in
docs/features/CHARACTER-SAVE.md "Start a build from a save"). The rolls are read back from the saved stat values (a stat two
affixes roll into is split in affix order and flagged as estimated); bonuses that are not from the affixes (corruption,
anointment, forging, Dragon Stones, melds, a class base's random skills) are left out with a note, for the user to add as the
slot's enhancements. An enhancement's bonus to a stat an affix rolls cannot be told apart from the roll: when the item
carries an enhancement's marker stat (itemtext names `item_corrupted`, `item_anointed`, `item_craftflag` /
`item_craftflag2` for forging, `item_meldflag` and the `*_cap` stats for D-stoning and melds) and a rolled stat, the rolls
are flagged as estimated with the note "This item is corrupted: a rolled value may already include an enhancement's
bonus, …". The base defence is dropped only for an affix's Enhanced Defense (the planner's max + 1 rule), not an
enhancement's. A magic or rare jewel in a socket becomes a planned jewel in that socket (the same call on the jewel,
its notes named "Socket 2, jewel: …"), in a planned item and in the `socketed` of a unique, mythical, set item or
runeword alike; a unique jewel (or another non-filler) is not imported into a planned item and what follows it moves up
a socket (a planned item's fillers fill the first sockets), as its note says, while a named item keeps it by its name.
Crafted and tempered items, and items with an affix that `affixes.json` no longer has, stay custom
items. The same function rebuilds the real items of the ground-truth test (`plannerItemText.fixture.integration.test.ts`).

A saved rare glove, belt or boot whose affixes only fit one of its rare counterparts (boots with a belt-only "of
Shielding", Iron Guards with Muscle Wrap's Strength automod) is imported as transformed: `rolledAs` = that counterpart,
with the note "Read as a transformed item: its affixes are a belt's (Sash). The save does not record this; it is inferred
from the affixes." (`src/features/character/engine/rolledAsFromSave.ts`). Several fitting counterparts give a note naming
them and no `rolledAs`; affixes that fit the item's own base are never read as a transform (a turned-back item cannot be
detected). The import passes the planner data to `itemProblems`, so the item is judged on the inferred base.

A runeword's `magicBase` never carries an `rw` or socket fillers of its own (`asMagicBase` strips them with
`magicBaseForBuild`: the ref is the runeword and its runes; the socket count stays), the same shape the save import
stores. A `planned` ref's item may carry one (planned in the crafter's Runeword section); the builds' planner data
loads `runewords.json`, so such an item renders with its runeword lines. Both shapes stay as they are in a build.

`affixSignature` / `resolvePlannedAffix` live in `engine/affixResolve.ts` and `resolvePlannedRuneword` / `rowRunes` in
`engine/runewordResolve.ts` (no path aliases; `plannerRuneword.ts` re-exports them) so the user-data scan
(`npm run esr:user-data`) reports planned items in PROD builds (planned jewels in their sockets and in the `socketed` of
unique, mythical, set and runeword refs included) whose base, affixes or own runeword (`item.rw`) no longer resolve. It also checks the planner's own rules a data change can break, with the planner's logic re-done in
`scripts/lib/userData/resolve.ts` (`itemProblems` itself uses path aliases): socket filler codes itemtext.json no longer
has (`planned socket filler`), affix and runeword rolls outside the current ranges (`planned affix roll`,
`planned runeword roll`), a runeword no recipe row of fits the item any more (`planned runeword fit`; the row is chosen
by the planned jewels like `runewordRowFor`, `rowForJewels`), planned jewels in a runeword's jewel sockets that no row
takes socket by socket (`planned runeword jewels`, the app's "jewel socket 1 holds a Mythical Jewel, but its recipe
takes a Jewel there"; for a build's runeword ref `runeword jewels`, its fillers against the rows the app uses: the
ref's own variant, `matchRunewords` and `rowsForSockets`, narrowed to the chosen base's types and socket limit like
`rowsForBase`, `jewelsFitRow`), so an ESR update that drops a jewel kind or order
shows up instead of the first row being used silently, a quality the
base's type no longer allows (`planned quality`), more sockets than the planner's cap at the item level
(`planned sockets`, `plannerSocketCap`: a quiver's 1 included), a transformed item's `rolledAs` that is no rare
counterpart of its base any more or on a magic item (`planned transform`, `transformProblem`), a forging or meld made
`as` a type its crafting.json option has no row for (`craft`), and a corruption or anointment whose `rolls` count no longer matches its outcome's mods
(`craft rolls`, every item kind), and a planned jewel's own crafts (its sanctification's outcome roll, `craft`, and
`rolls` count, `craft rolls`, in a planned item's sockets and in a ref's socket fillers). It also judges each slot as the build does: a unique or set glove, belt or boot worn
as another kind whose base lost that counterpart (`transform`), a forging or meld made `as` a type on an item that is
not transformed (`craft as`), a craft a runeword cannot take (`craft runeword`) and a planned jewel in a gear slot
(`planned slot`, hand-edited JSON). Each is unchecked (counted) when its
bundle is not loaded.

The extra-affix perks (`EXTRA_AFFIX_PERKS` in `plannerLegality.ts`: Blacksmith `blacksmithing_7` Scribe's Blessing,
Jeweler `jeweler_7` Hidden Potential) are pinned against specializations.json (`plannerLegality.perks.test.ts`), like
Power Overwhelming (`builds/utils/powerOverwhelming.test.ts`).

## Files

| Path                                                                                           | What                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/item-planner/model/plannedItem.ts`                                               | `PlannedItem`, `asPlannedItem`, limits                                                                                                                                                                                                                                    |
| `src/features/item-planner/engine/plannerReducer.ts`                                           | `reducePlanner`, `plannerActions`, `newPlannedItem`, `PlannerRules`                                                                                                                                                                                                       |
| `src/features/item-planner/engine/plannerLegality.ts`                                          | `affixStatuses`, `itemProblems`, `affixBlockText`, perk, qualities, ethereal, sockets                                                                                                                                                                                     |
| `src/features/item-planner/engine/plannerStats.ts`                                             | rolls → saved stats, `isRollableMod`, `modRange`; re-exports the affix resolution                                                                                                                                                                                         |
| `src/features/item-planner/engine/affixResolve.ts`                                             | `affixSignature` (with `#n` among alike rows), `resolvePlannedAffix` (no path aliases: the user-data scan imports it)                                                                                                                                                     |
| `src/features/item-planner/engine/plannerItemText.ts`                                          | `plannedToStashItem`, `renderPlannedItem` (`PlannedItemView`), `modRollLines`                                                                                                                                                                                             |
| `src/features/item-planner/engine/plannerCode.ts`                                              | share code and link                                                                                                                                                                                                                                                       |
| `src/features/item-planner/engine/plannerAffixList.ts`                                         | the picker's entries and list (search, order, hidden types, page size), slot rows                                                                                                                                                                                         |
| `src/features/item-planner/engine/plannerOptions.ts`                                           | bases per slot, socket filler options                                                                                                                                                                                                                                     |
| `src/features/item-planner/engine/plannerPreview.ts`                                           | outdated affixes, decode error texts, the base-change, socket-loss, runeword-jewel and rolled-as messages                                                                                                                                                                 |
| `src/features/item-planner/engine/plannerEnhancementStats.ts`                                  | the enhancements' saved stats (`enhancementSources`), corruption variant by quality, chance rolls, `outcomeMods`                                                                                                                                                          |
| `src/features/item-planner/engine/plannerJewels.ts`                                            | jewel bases (`JEWEL_BASE_CODES`, `JEWEL_BASE_NAMES`, `isJewelCode`, `isJewelBase`), socket entries (`isJewelEntry`, `socketedFillers`, `socketedJewelBases`); no imports                                                                                                  |
| `src/features/item-planner/engine/plannerJewelPicker.ts`                                       | the jewel dialog's saved jewels (`jewelLibraryMatches`) and pasted code (`pastedJewel`, also the build editor's filler search), `jewelKindsText`                                                                                                                          |
| `src/features/item-planner/engine/plannerTransform.ts`                                         | transformed gloves, belts and boots: `rareCounterparts`, `affixBaseOf`, `transformProblem`, options, notes (no path aliases)                                                                                                                                              |
| `src/features/item-planner/engine/plannerSockets.ts`                                           | the planner's socket limit (`plannerSocketCap`, the quiver rule), `isQuiverBase` (no path aliases: the user-data scan imports it)                                                                                                                                         |
| `src/features/item-planner/engine/plannerRuneword.ts`                                          | runewords in magic items: rows, gem recipes, resolution, row reasons, state, rolls and stats                                                                                                                                                                              |
| `src/features/item-planner/engine/runewordResolve.ts`                                          | `resolvePlannedRuneword`, `rowRunes`, `rowJewels`, `jewelsFitRow`, `rowJewelChoices`, `rowForJewels` (the builds' runeword jewel sockets use them too) (no path aliases: the user-data scan imports it)                                                                   |
| `src/features/item-planner/engine/plannerRunewordList.ts`                                      | the runeword picker's entries (one per recipe variant) and list                                                                                                                                                                                                           |
| `src/features/item-planner/engine/plannerEnhancements.ts`                                      | enhancements by kind: fixed order, labels, the editor's blocks and pickers (the second anointment's, `anointmentReplacePicker`), entry titles, `setOutcomeRoll` / `setOutcomeChance`                                                                                      |
| `src/features/item-planner/store/plannerLibrary.ts`                                            | the library envelope, its read / write / change, unsaved-work checks                                                                                                                                                                                                      |
| `src/features/item-planner/hooks/usePlannerData.ts`                                            | the game data of the planner                                                                                                                                                                                                                                              |
| `src/features/item-planner/hooks/usePlannerLibrary.ts`                                         | the library in the page: re-read before each write, other tabs' writes followed                                                                                                                                                                                           |
| `src/features/item-planner/components/`                                                        | `ItemCrafter`, `AffixSlotPicker`, `AffixRollInputs`, `SocketEditor`, `PlannedJewelDialog`, `RunewordEditor`, `PerkNote`, `EnhancementsEditor`, `PlannedItemPreview` (on `PlannedItemTooltip`), `PlannedItemSummary`, `PlannerLibrary`, `copyItem.ts`, `MapleLeavesSwitch` |
| `src/features/item-planner/screens/ItemPlannerScreen.tsx`                                      | the page: draft, `?item=` links, layout                                                                                                                                                                                                                                   |
| `src/features/builds/utils/crafts.ts`                                                          | `EnhancementTarget` (`baseEnhancementTarget`, `itemEnhancementTarget`), `craftUnfitReason` (quivers, `nru` on runewords), `forgingBonus`, `mapleLeafStep`, `craftIdentity`                                                                                                |
| `src/features/builds/utils/slotFlags.ts`, `socketJewels.ts`                                    | builds: transformed and mapled slots (`SlotFlags`), a runeword's jewel socket bases (`runewordJewelBases`)                                                                                                                                                                |
| `src/features/builds/utils/sanctimonious.ts`, `hallowedAccessories.ts`, `powerOverwhelming.ts` | the perk ids the builds warn about (pinned against specializations.json by their tests)                                                                                                                                                                                   |
| `src/features/builds/components/PlannedJewelFiller.tsx`                                        | a planned jewel in a unique, set or runeword ref's sockets                                                                                                                                                                                                                |
| `src/features/character/engine/plannedFromSave.ts`, `rolledAsFromSave.ts`                      | the save import: planned items and jewels, transformed gloves, belts and boots inferred from the affixes                                                                                                                                                                  |
| `src/features/game-data/utils/baseOptions.ts`                                                  | base picker options (shared with the Affixes page)                                                                                                                                                                                                                        |

The data side (per-mod saved-stat ranges in `affixes.json`) is described in
[GAME-DATA.md](./GAME-DATA.md) ("Saved-stat ranges per mod").
