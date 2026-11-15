# Ascendancies & endgame

Questions about the ascendancies, endgame maps, the Standard of Heroes and the Kill Ledger where the game files, the official pages and the app's reading do not quite agree. Some can be answered by playing, others only by someone who knows the mod's data well.

## Ascendancies

### Primordial Soulstone drops after ten

id: end-soulstone-drops
status: open
question: The soulstone drop is still limited by the old stone's counter (fewer than 10), while the ascendancy panel now counts soulstones on a new stat. By the files the soulstones keep dropping after ten. Is that intended?
app: The [Ascendancies](/ascendancies) page shows the drop as the files give it.
details: treasureclassex.txt `Primordial Soulstone`: `stat('ascendancy_tier_4_count_new'.accr)<10` (stat 919); the panel counts `ascendancy_soulstones` (1066).

### Stance Dancer tier 4

id: end-stance-dancer-tier-four
status: open
question: The old tier 4 recipe also added the hidden aura "Stance Dancer Ascendancy Tier 4"; the new ascendancy config no longer grants it, while the official page still promises +25% to all stance bonuses. Which one is right in game?
details: `celestialrayone.ascendancies.toml` tier4 has strength, dexterity and energy percent only; the skills.txt row "Stance Dancer Ascendancy Tier 4" exists, and it is the only tier 4 aura row no ascendancy grants (every other ascendancy has one on tier 4).

### Soul Warden and Mana Warden poison resist

id: end-warden-poison-resist
status: open
question: Soul Warden tier 4 lost "+1% maximum magic and poison resist" (not on the page), and Mana Warden tier 5 now grants +75% poison resist (on the page, not in the old recipe). Are both intended?
details: `celestialrayone.ascendancies.toml`: no `max-magic-pois-res` on Soul Warden tier4; `res-pois = 75` on Mana Warden tier5.

### Blacksmithing perk multipliers

id: end-blacksmith-multipliers
status: open
question: The Famine, Dreamflange, Agent of the Light and Barbaric Devastator auras multiply by 11 or 10 (with the Blacksmithing perks) without dividing back by 10, where Voidforge and Gargoyle's Bite do divide. Read literally that is 10× (100× for some lines) the old values. What does the game do?
look: The aura's numbers on one of these items, with and without the Blacksmithing perk.
details: skills.txt auras of these items: `((blacksmithing_1)?11:10)` / `((blacksmithing_9)?11:10)` with no `/10`.

### The ascendancy bonus state

id: end-bonus-state
status: open
question: The ascendancy config sets `bonus_state = 697`, which is the row `thescalper` in states.txt; `ascendancy` is row 698. Which state is meant?
details: `celestialrayone.ascendancies.toml` `bonus_state`; states.txt rows 697 / 698.

### Dark Knight's Dread

id: end-dark-knights-dread
status: open
skills: [Hatchet Flurry](skill:id:Hatchet Flurry), [Phantom Hatchets](skill:id:Phantom Hatchets)
question: The item gained a hidden power with no stats in skills.txt, and a new string says Hatchet Flurry and Phantom Hatchets convert all physical damage to cold. Does it? Neither the item text nor the official page says so.
look: Hatchet Flurry's damage type with the item equipped.

### Storm Seeker's hidden aura

id: end-storm-seeker
status: open
question: Storm Seeker has a hidden level 50 Stormseeker Lightning aura that the official page does not list. What does it do?
details: uniqueitems.txt `aura-hidden Stormseeker Lightning 50`.

### Auto-waypoint

id: end-auto-waypoint
status: open
question: The auto-waypoint plugin is no longer shipped (its config file is still there), without a patch note. Is that intended?
look: Do waypoints still activate on their own?

### The in-game wiki's ascendancies page

id: end-wiki-overlay-page
status: open
question: The in-game wiki overlay still ships the old ascendancies page (it mentions the Ascendancy Stone throughout, the current official page does not). Will it be updated?

### Ascendancy Stone outside the Charm Inventory

id: end-stone-conversion
status: open
look: Is an Ascendancy Stone held outside the Charm Inventory (stash, inventory) converted on login too?
app: The config only says "enters a game holding an Ascendancy Stone".

## Endgame maps

### Eternal Ancient boss: Pandemonium key

id: end-eternal-ancient-key
status: open
question: The Eternal Ancient boss's table gives the Pandemonium Key Set at 50%, while the official Endgame Maps page says "Random Pandemonium Key (100% chance each)". Which one is right?
look: What the boss drops over a few kills.
details: treasureclassex.txt `Eternal Ancient Boss` → `Endgame Map Tier 5 Boss Key Set`.

### The two tier 1 bosses of the Chaos Rift

id: end-chaos-rift-bosses
status: open
look: Which two tier 1 bosses spawn in the Chaos Rift?
app: The [Campaign Map](/campaign-map) lists all three candidates: the files only name the area "Double T1 Bosses".

## Standard of Heroes and Kill Ledger

### The "upg" mark on Standard of Heroes recipes

id: end-standard-upg
status: open
question: Eight of the 12 Standard of Heroes recipes put `upg` on the charm (Perfect Cell, Deviant Cell, Lothar's Will, Vlad, Unknown Hero, Gheed's, Annihilus, Rathma's Skull). Does it limit anything?
app: Ignored.

### Who drops the Standard of Heroes?

id: end-standard-drops
status: open
question: Which bosses drop the Standard of Heroes, and how often? The configs mention the three ubers per player, but no treasure class holds it.
look: Where did your Standard of Heroes drop?

### Kill Ledger: summon and party kills

id: end-kill-ledger-credit
status: partly answered
look: Do kills by your summons and by other players count? What happens when two bosses die within 60 seconds of each other?
known: By the ascendancy config every living player in the level of the dead monster gets the kill credit for 60 seconds, so party and summon kills should count. All bosses share one state with different values, so a second boss within the 60 seconds probably replaces the first.
details: `celestialrayone.ascendancies.toml` `[[kill_credit]]`: 1500 frames, state 292 / stat 508.
