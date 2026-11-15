# Skill facts

The "From the game files" block of each skill card shows what skills.txt says and the tooltip does not: cooldowns, forms, summon skills, stats. The values are for a bare character. Facts whose meaning was unsure were taken off the cards; they come back once someone confirms them in game.

## Shown on the skill cards

### Fire Ball as an item skill in Werewolf

id: fact-fire-ball-werewolf
status: open
skills: [Fire Ball](skill:id:Fire Ball), [Werewolf](skill:id:Werewolf)
setup: A Druid with an item that gives Fire Ball, in Werewolf form.
look: Can Fire Ball be cast while shapeshifted?
app: "Not in Werewolf, Werebear, Elemental Form".
details: skills.txt `restrict` is blank for Fire Ball.

### Fanaticism works in town

id: fact-fanaticism-town
status: open
skills: [Fanaticism](skill:id:Fanaticism)
setup: Level 1, in town.
look: Does the aura's bonus apply in town?
app: Active in town: Yes.
details: skills.txt `InTown` = 1.

### Werewolf: delay after shifting

id: fact-werewolf-cooldown
status: open
skills: [Werewolf](skill:id:Werewolf)
setup: Level 1.
look: Is there a 1 second delay before you can cast again after shifting?
app: Cooldown 1 s.
details: skills.txt `localdelay` = 25 frames.

### Valkyrie dodges

id: fact-valkyrie-dodge
status: open
skills: [Valkyrie](skill:id:Valkyrie)
setup: Valkyrie at level 20.
look: Does the Valkyrie dodge attacks as with Dodge at level 4?
app: Summon skill: Dodge, level 4.
details: `sumsk1calc` = skill level / 5.

### Fire Mastery as an item skill

id: fact-fire-mastery-item
status: open
skills: [Fire Mastery](skill:id:Fire Mastery)
setup: An item that gives Fire Mastery at level 20, on any class.
look: Fire Spell Damage on the character screen, or the damage of a fire skill.
app: +60% to Fire Spell Damage.
details: `passivecalc1`, the ln12 branch.

### Kick ignores +All Skills

id: fact-kick-all-skills
status: open
skills: [Kick](skill:id:Kick)
setup: Any character with +All Skills items.
look: Does Kick's level stay the same?
app: +All Skills: Not raised.
details: skills.txt `enhanceable` = 0.

### Whirlwind is not interrupted by hits

id: fact-whirlwind-interrupt
status: open
skills: [Whirlwind](skill:id:Whirlwind)
setup: Any level, among monsters that hit hard.
look: Getting hit does not stop the spin.
app: Interrupted by hits: No.
details: skills.txt `interrupt` is blank.

### Bind Demon on the right mouse button only

id: fact-bind-demon-button
status: open
skills: [Bind Demon](skill:id:Bind Demon)
setup: A Warlock with Bind Demon.
look: Can Bind Demon be put on the left mouse button?
app: Mouse button: Right only.
details: skills.txt `leftskill` = 0.

### Raise Skeleton with Raise Skeletal Mage points

id: fact-raise-skeleton-mage-skill
status: open
skills: [Raise Skeleton](skill:id:Raise Skeleton), [Raise Skeletal Mage](skill:id:Raise Skeletal Mage)
setup: Raise Skeleton at level 20 with 5 hard points in Raise Skeletal Mage.
look: Do the skeletons cast the mage skill at level 5?
app: Summon skill: Raise Skeletal Mage, level 5.

### Fanaticism pulse

id: fact-fanaticism-pulse
status: open
skills: [Fanaticism](skill:id:Fanaticism)
setup: Only if a tool shows aura ticks; a low-value check.
look: How often the aura refreshes.
app: Pulse interval: 0.4 s.
details: skills.txt `perdelay` = 10 frames.

### Teleport from an item proc

id: fact-teleport-proc
status: open
skills: [Teleport](skill:id:Teleport)
setup: An item with a chance to cast Teleport.
look: Where does the proc's Teleport land you?
app: A random location within a radius of 20.
details: skills.txt `ItemTarget` = 2.

### Casting delays without cooldown items

id: fact-casting-delays
status: open
skills: [Hurricane](skill:id:Hurricane), [Eternal Winter](skill:id:Eternal Winter), [Travel to the Underworld](skill:id:Travel to the Underworld)
setup: Level 20, no cooldown reduction.
look: The delay before you can cast the skill again.
app: Hurricane 3 s, Eternal Winter 4 s, Travel to the Underworld 15 s.

### Weapon Block on any class

id: fact-weapon-block
status: open
skills: [Weapon Block](skill:id:Weapon Block)
setup: A character that is not an Assassin, with two swords (or two claws, or one two-handed sword).
look: Does the character block with the weapons?
app: Blocks with a claw in each hand, a sword in each hand or one two-handed sword, on any class.
details: `weapon-block-rules.toml` in ESR's loader configs.

### Mercenary aura levels

id: fact-mercenary-skill-levels
status: open
setup: One hireling at two different levels (for example an Act 2 mercenary's aura).
look: The aura level at both hireling levels.
app: "+N per merc level": the game files count in 32nds, so 15 is about +0.47 and 20 about +0.63 per mercenary level.
details: hireling.txt `LvlPerLvl`; does D2R keep the old 32nds rounding?

## Hidden until confirmed

These facts were taken off the skill cards because the files alone do not say what they mean in game.

### Fire Ball: resist debuff duration

id: fact-fire-ball-debuff
status: open
skills: [Fire Ball](skill:id:Fire Ball)
setup: Level 20.
look: How long the fire resist debuff lasts on a monster.
app: 2.2 s.
details: `auralencalc` 50 + lvl/5 frames.

### Mythical Decrepify: effect and length

id: fact-mythical-decrepify
status: open
skills: [Mythical Decrepify](skill:id:Mythical Decrepify)
setup: The item skill at level 20.
look: The curse's effect and how long it lasts.
app: −40% run/walk speed, attack speed and damage for 23 s.

### Short states of Zeal, Magic Arrow and Bone Spear

id: fact-short-states
status: open
skills: [Zeal](skill:id:Zeal), [Magic Arrow](skill:id:Magic Arrow), [Bone Spear](skill:id:Bone Spear)
setup: Level 20.
look: Do these skills put a visible state on you (a buff icon, a change on the character screen)?
app: Lengths of 15 s, 1.6 s and 1.4 s in the files.
details: srvstfunc 39 `calc2`: mostly the length of ESR's skilldamagestate / pierce states.

### Effect durations of sigils, Miasma Chains, Abyss, Apocalypse

id: fact-effect-durations
status: open
skills: [Miasma Chains](skill:id:Miasma Chains), [Abyss](skill:id:Abyss), [Apocalypse](skill:id:Apocalypse)
setup: Any level.
look: How long the effect lasts compared to the tooltip's Duration line.
app: 0.5 s, 10 s and 5 s in the files, which can differ from the tooltip.

### Frenzy: effect radius

id: fact-frenzy-radius
status: open
skills: [Frenzy](skill:id:Frenzy)
setup: Level 20.
look: What area the skill's range covers.
app: 14 yards.
details: `aurarangecalc`.

### Aura radius in yards

id: fact-aura-radius
status: open
skills: [Fanaticism](skill:id:Fanaticism), [Conviction](skill:id:Conviction)
setup: Level 20.
look: The in-game radius of the aura.
app: The range value × 2/3, as the tooltips print it.

### Weapon damage share of Iaigiri, Berserk and Iron Salvo

id: fact-weapon-damage-share
status: open
skills: [Iaigiri](skill:id:Iaigiri), [Berserk](skill:id:Berserk), [Iron Salvo](skill:id:Iron Salvo)
setup: Any level.
look: How much of the weapon damage one hit deals.
app: Iaigiri 125%, Berserk 199.2%, Iron Salvo 100% (its tooltip says 50%).
details: skills.txt `SrcDam` (255 = 199.2%).

### Fire Surge and Wind Surge procs

id: fact-surge-procs
status: open
skills: [Fire Surge](skill:id:Fire Surge), [Wind Surge](skill:id:Wind Surge)
setup: The procs at level 20.
look: The damage of one hit.
app: 440–640 fire / physical from the skill row; the missile may scale it.

### Judgement: resist reduction

id: fact-judgement-resists
status: open
skills: [Judgement](skill:id:Judgement), [Judgement Proc](skill:id:Judgement Proc)
setup: Level 20, with and without the Judgement + Conviction combo.
look: Does the −30% Fire / Cold / Lightning Resist on targets need the combo?
app: −30% Fire, Cold and Lightning Resist.

### Pierce auras on enemies

id: fact-pierce-auras
status: open
skills: [Cold Pierce Aura](skill:id:Cold Pierce Aura), [Fire Pierce Aura](skill:id:Fire Pierce Aura), [Lightning Pierce Aura](skill:id:Lightning Pierce Aura)
setup: Level 20.
look: The resist of enemies in the radius.
app: −20% on the targets.

### Summon skill stats on the pet

id: fact-summon-stats
status: open
skills: [Raise Skeleton](skill:id:Raise Skeleton), [Valkyrie](skill:id:Valkyrie), [Blood Golem](skill:id:Blood Golem)
setup: Level 20.
look: Does the summon get the stats the summon skill sets?
app: The summon skill's aura and passive stats.

### Bind Demon: the demon's speed

id: fact-bind-demon-speed
status: open
skills: [Bind Demon](skill:id:Bind Demon)
setup: Level 20.
look: The bound demon's attack and run speed.
app: +15% attack and run speed on the demon.
details: `bound-demon-scaling.toml`.

### Maul and Feral Rage charges

id: fact-charge-stacks
status: open
skills: [Maul](skill:id:Maul), [Feral Rage](skill:id:Feral Rage)
setup: Level 20, fully charged.
look: What one charge gives compared to the tooltip's per-charge lines.
app: +1500% enhanced damage / +160% run speed in the files.
details: `aurastatcalc` of a stacking skill.

### Warm Up: per cast or per stack

id: fact-warm-up
status: open
skills: [Warm Up](skill:id:Warm Up)
setup: Level 20.
look: Is the bonus per cast or per stack?
app: +40% attack, run and cast speed, +200% mana regeneration.

### Cleansing: poison length

id: fact-cleansing
status: open
skills: [Cleansing](skill:id:Cleansing)
setup: Level 20.
look: How the tooltip's poison length reads compared to the stat.
app: The tooltip prints 100 minus the stat ("+34%").

### "100% Chance to Pierce Enemies"

id: fact-pierce-state
status: open
skills: [Bone Spear](skill:id:Bone Spear), [Holy Bolt](skill:id:Holy Bolt), [War Cry](skill:id:War Cry)
setup: Any level.
look: Does casting put a short pierce state on you?
app: A short-lived pierce state in the files.

### Lightning Hydra: how many hydras stay

id: fact-lightning-hydra
status: open
skills: [Lightning Hydra](skill:id:Lightning Hydra)
setup: Level 20, cast several times.
look: How many hydras are out at once.
app: The files allow 15; the tooltip says "Max Hydras: 5".

### Bloodraven Charge Raven: summon limit

id: fact-bloodraven-raven
status: open
skills: [Bloodraven Charge Raven](skill:id:Bloodraven Charge Raven)
setup: Any level.
look: How many ravens can be out.
app: 250 in the files, probably a technical cap.

### Passive aura pulses

id: fact-passive-aura-pulse
status: open
skills: [Wild Airs of the Elements](skill:id:Wild Airs of the Elements), [Wyrm Wrap Chain Lightning](skill:id:Wyrm Wrap Chain Lightning)
setup: Any level.
look: What the pulse drives and how often it fires.
app: 22.2 s and 0.2 s.

### Raven: the ravens' Thunderclaws level

id: fact-raven-thunderclaws
status: open
skills: [Raven](skill:id:Raven)
setup: Level 20, with points in Thunderclaws.
look: The Thunderclaws level of the ravens.
app: Your Thunderclaws level + 1.

### Summon Grizzly and Summon Defiler limits

id: fact-summon-limits
status: open
skills: [Summon Grizzly](skill:id:Summon Grizzly), [Summon Defiler](skill:id:Summon Defiler)
setup: Level 20, with points in the other summons.
look: The summon limit.
app: It reads other summons' values (Summon Grizzly) and Demonic Mastery (Summon Defiler).

### Concentrate with Berserk points

id: fact-concentrate-berserk
status: open
skills: [Concentrate](skill:id:Concentrate), [Berserk](skill:id:Berserk)
setup: Level 20, with and without points in Berserk.
look: The magic resist bonus.
app: It reads Berserk's hard points.

### Item procs and the skill's weapon or form

id: fact-proc-restrictions
status: open
skills: [Fire Surge](skill:id:Fire Surge), [Judgement Proc](skill:id:Judgement Proc)
setup: An item proc with a weapon the skill normally needs (or a form it is not usable in).
look: Does an item cast check the skill's weapon, range or form?
app: The skill row's weapon, range and form limits.

### Who do item procs target?

id: fact-proc-target
status: open
skills: [Fire Ball](skill:id:Fire Ball), [Battle Orders](skill:id:Battle Orders)
setup: Items that cast these as procs.
look: Does the proc hit the struck enemy or yourself?
app: "the attacker".
details: skills.txt `ItemTarget` 4 / 0.

### Mercenary Conduit and Whirlpool

id: fact-hireling-skills
status: open
skills: [Conduit Hireling](skill:id:Conduit Hireling), [Whirlpool Hireling](skill:id:Whirlpool Hireling)
setup: An Eastern Sorcerer hireling.
look: The hireling's cast speed, and whether forms or town limit the skills.
app: The player and monster animation rows differ.

### Devastating Overwhelm cooldown with strength

id: fact-devastating-overwhelm
status: open
skills: [Devastating Overwhelm](skill:id:Devastating Overwhelm)
setup: Level 20, at two strength values.
look: The cooldown.
app: 6 s minus 1 frame per 35 strength.
details: `max(0,150-strength/35)` frames.

### Which weapon a skill really needs

id: fact-attack-range
status: open
skills: [Kick](skill:id:Kick), [Find Treasure](skill:id:Find Treasure), [Conduit](skill:id:Conduit)
setup: Traps, Conduit, Kick, Find Treasure, the wereform attacks (110 skills).
look: Which weapon does the skill need: a melee or a ranged one?
app: Not shown: the skills.txt `range` column (h2h / rng) does not seem to mean a weapon requirement.

### Cyclone Armor: mana regeneration

id: fact-cyclone-armor-mana
status: open
skills: [Cyclone Armor](skill:id:Cyclone Armor)
setup: Any level, with and without its enhancement.
look: Mana regeneration while the armor is up.
app: +1%.

### Consume and Eldritch Blast pulses

id: fact-warlock-pulses
status: open
skills: [Consume](skill:id:Consume), [Eldritch Blast](skill:id:Eldritch Blast)
setup: Any level.
look: What ticks every second (Consume) and every 0.4 s (Eldritch Blast).
app: 1 s and 0.4 s.
details: skills.txt `perdelay`; Warlock skill functions that the community Data Guide does not describe.
