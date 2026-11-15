# Game data questions

Places where ESR's game files look inconsistent or leave something open. They are questions about the mod's data: anyone who knows the answer (or can test it) is welcome to reply. The skill tooltip questions have their own tab, Skill text vs game files.

## Skills and item powers

### Soul Tide: the life drain stat

id: data-soul-tide
status: open
skills: [Soul Tide](skill:id:Soul Tide)
question: Soul Tide's second aura stat is `hpgeren`, which is not a stat of the game; was `hpregen` meant? As written, its Blood Magic life drain cannot apply.
look: Does Soul Tide drain life in game?
details: skills.txt Soul Tide `aurastat2` = `hpgeren`.

### Triumvirate Orb: 10,000 mana

id: data-triumvirate-orb
status: open
skills: [Triumvirate Orb](skill:id:Triumvirate Orb)
question: The skill costs 10,000 mana at every level. Is that intended?
details: skills.txt `mana` 10000, `lvlmana` 0, `manashift` 8.

### Holy Ward reads Necromancer curse modifiers

id: data-holy-ward
status: open
skills: [Holy Ward](skill:id:Holy Ward)
question: Holy Ward's calc6 reads Curse Enhancement and the Ritualistic Dagger mastery, both Necromancer modifiers. Intended for a Paladin skill?
details: skills.txt Holy Ward `calc6`: `skill('Curse Enhancement'.lvl)`, weaponmastery 11, `weapon_mastery_ritualistic_dagger`.

### Wind Surge area

id: data-wind-surge
status: open
skills: [Wind Surge](skill:id:Wind Surge), [Fire Surge](skill:id:Fire Surge)
question: Wind Surge scales its area with `aurarangecalc` and has no calc1; the other surges have calc1 `6+lvl/10` and no `aurarangecalc`. Does one of the two sets not grow its area?
look: The area of Wind Surge and Fire Surge at a low and a high level.

### Run speed in aura formulas

id: data-velocity-percent
status: open
question: Shadow Dancer, Cranebeak and the Nomad ascendancy multiply by `velocitypercent`, which the game starts at 100 on a player. Their texts read as if it started at 0 ("1% for every 10% base run/walk speed bonus"). With the 100 base, Shadow Dancer gives +10% dodge, avoid and evade per level and Cranebeak +2,000 lightning max damage before any run speed. Intended, or should the formulas use `velocitypercent-100`?
look: The dodge on the character screen with Shadow Dancer and no run speed gear.
app: The My Character sheet follows the engine (100 + modifiers).

### Lance Guard's buff name

id: data-lance-guard
status: open
question: Lance Guard grants `Lanceguard Buff`, but the skill row is named "Lance Guard Buff". An unknown name resolves to nothing, so the buff may never cast. Does it?
look: Does the Lance Guard buff ever appear when you are hit?

### Ember of Creation: Axe Swarm

id: data-ember-of-creation
status: open
question: One variant of Ember of Creation has "oskill Axe Swarm", but there is no skill of that name (only its missiles and texts). Was it renamed or removed? As it stands the item gives no skill.
look: Does that Ember of Creation show an Axe Swarm skill?

### Stance Dancer tier 4 aura row

id: data-stance-dancer-aura
status: open
question: "Stance Dancer Ascendancy Tier 4" is the only tier 4 aura row the ascendancy config does not grant (every other ascendancy has one on tier 4). Missing on purpose?

### Hidden powers without any text

id: data-powers-without-text
status: open
question: Six hidden item powers have no text anywhere: Corruption Debuff, Dark Knight Dread Passive, Fire Whirlwind Fire Trails and Fire Whirlwind Splash (Hellslayer), Stormseeker Lightning and Wolfhowl Aura. What do they do, and should the items say so?

### Fortune: Time Lapse at 0%

id: data-fortune-time-lapse
status: open
skills: [Time Lapse](skill:id:Time Lapse)
question: The Fortune runeword has "Time Lapse when struck" with a 0% chance at level 0. A placeholder or a slip?
app: Left out of the runeword's grants.

### Guardian Angel's shrine aura

id: data-guardian-angel
status: open
question: Guardian Angel's random Resist Shrine is a pick-one group of four auras. One random shrine per item, as the app reads it?
app: One of four, 25% each (also an in-game check on the Items & sources tab).

### Alien Artefacts and Redemption: skill names

id: data-unnamed-skills
status: open
skills: [Redemption Buff](skill:id:Redemption Buff)
question: The five Alien Artefact skills and Redemption Buff have no skill name of their own; the app shows the items' texts. Could they get a name? And the five artefacts share one display name: intended?

### Commander's Medallions

id: data-commanders-medallion
status: open
skills: [Ice Fangs](skill:id:Ice Fangs)
question: Commander's Medallion 1–3 cannot spawn and are in no cube recipe or treasure class, yet their magic groups give Ice Fangs and Shade Armor procs. Can they be obtained at all?
app: Left out.

### Item skills without a description

id: data-undescribed-skills
status: open
skills: [Fire Mastery](skill:id:Fire Mastery), [Annihilation](skill:id:Annihilation), [Scurry](skill:id:Scurry), [Ravage](skill:id:Ravage), [Fury of Creation](skill:id:Fury of Creation), [Poison Enhanced Axe](skill:id:Poison Enhanced Axe)
question: Several item skills have no description text (only their name): the elemental masteries, Devastating Shock Wave, Fire Enhanced Fury, Ice Explosion, Poison Enhanced Arrow, Annihilation, Scurry, Ravage, Fury of Creation, Poison Enhanced Axe and the Resist Shrines. Could they get one? Anyone who knows what they do in game can help too.

## Weapon masteries

### Claw + Chipped Skull token text

id: data-claw-token-text
status: open
question: The Claw + Chipped Skull block of the token description names a Crushed Gem, but the recipe takes a Dragon Stone (the official Weapon Mastery page says Dragon Stone too). Is the token text outdated?
details: strings `u39desc` vs cubemain.txt (inputs `ppp`, `qqq`, `skc`).

### Which skills the mastery text names

id: data-mastery-skills
status: open
skills: [Zeal](skill:id:Zeal), [Crucify](skill:id:Crucify), [Judgement](skill:id:Judgement), [Contagion](skill:id:Contagion), [Terror](skill:id:Terror), [Confuse](skill:id:Confuse)
question: The mastery texts and skills.txt disagree. Crucify, Vengeance and Judgement read the Blessed Edge stat but only Zeal is named; Twin Fangs, Ferocious Bite and Thunderclaws read Oak Branch unnamed, Contagion is named but does not read it; Terror and Confuse are named for the Ritualistic Dagger but do not read it (Holy Ward does). Which is right in game?
app: The [Weapon Masteries](/weapon-masteries) page lists the skills that read the stat.

### Assassin knuckles

id: data-knuckle-masteries
status: open
question: The official page says any class weapon gets a mastery, but the nine Assassin knuckle bases (a hand-to-hand type, not a claw) have no mastery recipes. Intended?

## Mercenaries

### Desert Mercenary dexterity

id: data-desert-merc-dexterity
status: open
question: The Offensive Desert Mercenary in Nightmare has 98 / 97 dexterity at levels 50 / 85, where the other two types have 97 / 158. A slip for 97 / 158?
app: The [Mercenaries](/mercenaries) page shows the files' values.
details: hireling.txt, the Nightmare Offensive rows.

### Hireling weapons and hire price

id: data-hireling-weapons
status: open
look: Do hirelings use the same weapon types as in the original game? Is the hire price the `Gold` value of hireling.txt?
