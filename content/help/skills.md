# Skill tooltips

The Skills page computes every tooltip line from the game files. None of the numbers has been compared with the game yet, and a few lines are hidden until someone confirms them. Unless an item says otherwise: a bare character (no items, no ascendancy, no points in synergies). The tooltip shows the current and the next level, so a low-level character is usually enough.

## Hidden until confirmed

These tooltip lines are hidden on the Skills page because the app cannot tell which value the game shows. One confirmed summon settles all summon life lines at once.

### Summon life: the low or the high end of the range?

id: tip-summon-life
status: open
skills: [Raise Skeleton](skill:id:Raise Skeleton), [Valkyrie](skill:id:Valkyrie), [Summon Holy Defender](skill:id:Summon Holy Defender), [Summon Skeleton King](skill:id:Summon Skeleton King), [Blood Golem](skill:id:Blood Golem)
setup: Any summoner; note the skill level and the difficulty. Raise Skeleton at levels 1 and 10 is a good start.
look: The "Life" line of the summon's tooltip.
app: Raise Skeleton 240 at level 1 and 600 at level 10; Valkyrie 480 at level 1 (the game files give a range of 400–480, so 576 would mean the high end plus the bonus); Summon Holy Defender 715; Summon Skeleton King 793 / 2,340 at levels 1 / 10; Blood Golem 372 / 1,260.
details: Line function 13: the life of the summon's monstats.txt row with the skill's bonus as a life %. monstats.txt gives a minHP–maxHP range; the app assumes minHP. Every hidden summon life line is listed below.

### Summon life by difficulty

id: tip-summon-life-difficulty
status: open
skills: [Shadow Warrior](skill:id:Shadow Warrior), [Shadow Master](skill:id:Shadow Master), [Bone Wall](skill:id:Bone Wall), [Bone Prison](skill:id:Bone Prison)
setup: The same character in Normal, Nightmare and Hell.
look: Does the tooltip's life follow the difficulty?
app: Shadow Warrior at level 1: 249 / 374 / 499 in Normal / Nightmare / Hell. Bone Wall at level 10: 83 / 684 / 2,685. Bone Prison at level 1: 20 in Normal, 647 in Hell.
details: The base life of these monsters differs per difficulty in monstats.txt (for example 20 / 165 / 647 for the bone walls).

### Hatchet Flurry: how many axes?

id: tip-hatchet-flurry-axes
status: open
skills: [Hatchet Flurry](skill:id:Hatchet Flurry)
setup: Levels 1 and 10.
look: The number of axes in the tooltip.
app: Hidden. 4 axes at level 1 (5 at level 10) would mean the game reads the Attack skill in place of a missing skill; 2 would mean it reads nothing.
details: The formula reads `skill('Lumberjack Passive'.lvl)`, a name skills.txt does not have. Also question Q85 on the Skill text vs game files tab.

### Bind Demon: the mana line

id: tip-bind-demon-mana
status: open
skills: [Bind Demon](skill:id:Bind Demon)
setup: Level 1; also try the modern and the legacy graphics.
look: Does the tooltip read "Mana Cost: 9 per second", or a raw text key such as `StrSkillManaCostPerSecond`?
app: Hidden. It would show "Mana Cost: 9 per second".
details: The string exists only in the legacy strings, not in the current ones.

### Overseer Volley: average lightning damage

id: tip-overseer-volley
status: open
skills: [Overseer Volley](skill:id:Overseer Volley)
setup: Shenk's Mask (the item gives the skill at level 10–30), skill level 10.
look: The Average Lightning Damage, Cold, Fire and Mana Cost lines.
app: Lightning hidden; Cold 225–375; Fire 225–375; Mana Cost 38. The lightning line is either 412–600 or 225–375.
details: The lightning line uses the code `me3o`; which missile it reads (descmissile2 or descmissile3) decides the value.

## Calculator lines to compare

These lines are shown on the Skills page. A screenshot of the tooltip at the given level settles each one.

### Fire Ball: half mana cost

id: tip-fire-ball-mana
status: open
skills: [Fire Ball](skill:id:Fire Ball)
setup: Levels 2 and 20.
look: Mana Cost: does the tooltip show the half point?
app: 5.5 at level 2, 14.5 at level 20.

### Multiple Shot: mana cost rounding

id: tip-multiple-shot-mana
status: open
skills: [Multiple Shot](skill:id:Multiple Shot)
setup: Level 10.
look: Mana Cost: 3.3, 3.33 or 3?
app: 3.3.

### Multiple Shot: number of arrows

id: tip-multiple-shot-missiles
status: open
skills: [Multiple Shot](skill:id:Multiple Shot)
setup: Level 10 (the next level, 11, shows 14).
look: The number of missiles at level 10: 13 or 14?
app: 13.
details: Whole-number division in the formula decides between 13 and 14.

### Fade: curse duration

id: tip-fade-curse-duration
status: open
skills: [Fade](skill:id:Fade)
setup: Level 1 (the next level shows 42%).
look: The curse duration line: 34% or 35%?
app: 34%.

### Blizzard: radius decimals

id: tip-blizzard-radius
status: open
skills: [Blizzard](skill:id:Blizzard)
setup: Level 1.
look: Radius: 5.3, 5.33 or 5 yards?
app: 5.3 yards.

### Blizzard: "1 second" and "1 seconds"

id: tip-blizzard-seconds
status: open
skills: [Blizzard](skill:id:Blizzard)
setup: Level 1.
look: The Cooldown and the Cold and Freeze Length lines.
app: "1 second" for the cooldown and "1 seconds" for the freeze length (the game files use the plural text for both forms of the second line).

### Raise Skeleton: "1 skeleton total"

id: tip-raise-skeleton-count
status: open
skills: [Raise Skeleton](skill:id:Raise Skeleton)
setup: Level 1.
look: The skeleton count line at exactly one skeleton.
app: "1 skeleton total".

### Fire Ball: order of the lines

id: tip-fire-ball-order
status: open
skills: [Fire Ball](skill:id:Fire Ball)
setup: Level 1.
look: The order of the tooltip lines.
app: The description, Radius 4, Resist −10%, Fire Damage 10-20, Mana Cost 5 last.
details: The app reads the level block from the bottom up.

### Reap Souls: order of the second block

id: tip-reap-souls-order
status: open
skills: [Reap Souls](skill:id:Reap Souls)
setup: Level 1.
look: The order of the lines below the description.
app: "Requires Polearm or Knife", "0% … Magic", "50% Weapon Damage", "Up to -0% Enemy Poison Resist".

### Cloak of Shadows: minus, not plus

id: tip-cloak-of-shadows
status: open
skills: [Cloak of Shadows](skill:id:Cloak of Shadows)
setup: Levels 1 and 2.
look: Enemy Physical Resist.
app: −10% at level 1, −11% at level 2.

### Sharpened Focus: resist values

id: tip-sharpened-focus
status: open
skills: [Sharpened Focus](skill:id:Sharpened Focus)
setup: Level 5 with 5 hard points, then level 8 with the same 5 hard points (+3 from items).
look: The physical and the elemental resist lines.
app: −6% / −12% at level 5; −6% / −13% at level 8.

### Vigor of the Ancients: vitality and run speed

id: tip-vigor-of-the-ancients
status: open
skills: [Vigor of the Ancients](skill:id:Vigor of the Ancients)
setup: Level 1, then level 6 with 5 hard points.
look: The Vitality line (no "percent" after it) and the run speed line.
app: "+10 to Vitality" and +10% run speed at level 1; "+23 to Vitality" and +14% at level 6.

### Feral Rage: the synergy line

id: tip-feral-rage-synergy
status: open
skills: [Feral Rage](skill:id:Feral Rage)
setup: Any level.
look: The Lycanthropy synergy line.
app: "Lycanthropy: +1 Second per Level".

### Raise Skeleton: physical damage

id: tip-raise-skeleton-damage
status: open
skills: [Raise Skeleton](skill:id:Raise Skeleton)
setup: Levels 1 and 2.
look: Physical Damage: the same number twice, or a range?
app: 4-4 at level 1, 12-12 at level 2 (the game files use the same value for both ends).

### Hellfire Lance: a cooldown line?

id: tip-hellfire-lance-cooldown
status: open
skills: [Hellfire Lance](skill:id:Hellfire Lance)
setup: A Warlock, level 1.
look: Does the tooltip show a cooldown?
app: No cooldown line.

### Maelstrom Cascade: javelins per second

id: tip-maelstrom-cascade-javelins
status: open
skills: [Maelstrom Cascade](skill:id:Maelstrom Cascade)
setup: Level 40.
look: Javelins per Second.
app: 1 (not 0).

### Fire Ball with Fire Bolt points

id: tip-fire-ball-synergy
status: open
skills: [Fire Ball](skill:id:Fire Ball), [Fire Bolt](skill:id:Fire Bolt)
setup: Fire Ball at levels 1 and 2 with 5 hard points in Fire Bolt.
look: Fire Damage: is the synergy applied as the app computes it?
app: 13-26 at level 1, 15-31 at level 2 (without the synergy 10-20 and 12-24). This confirms the maths behind every "Receives bonuses from" value.

### Frenzy and Warpath combo bonus

id: tip-frenzy-warpath-combo
status: open
skills: [Frenzy](skill:id:Frenzy), [Warpath](skill:id:Warpath)
setup: Frenzy at level 20 from 19 hard points and +1 from an item, Warpath at 20.
look: Frenzy's weapon damage: is the +25% combo bonus on?
app: Off: the combo needs 20 hard points in both skills.

### Conviction: synergy text

id: tip-conviction-synergy
status: open
skills: [Conviction](skill:id:Conviction)
setup: Any level.
look: The Holy Fire synergy line.
app: "Holy Fire: -1% Fire resist per level".

### Frenzy: weapon damage

id: tip-frenzy-weapon-damage
status: open
skills: [Frenzy](skill:id:Frenzy), [Warpath](skill:id:Warpath)
setup: Levels 1 and 20; at 20 also with Warpath at 20.
look: The Weapon Damage line.
app: 125% at level 1, 150% at level 20.

### Bind Demon: damage lines

id: tip-bind-demon-damage
status: open
skills: [Bind Demon](skill:id:Bind Demon)
setup: Levels 1 and 10.
look: Base Physical Damage and Spell Damage Bonus.
app: 11-15 and +3% at level 1; 54-72 and +14% at level 10.

### Miasma Chains: radius

id: tip-miasma-chains-radius
status: open
skills: [Miasma Chains](skill:id:Miasma Chains)
setup: Level 1, with 0 and with 20 points in Enhanced Entropy.
look: Miasma Radius.
app: 2 yards without Enhanced Entropy, 7 yards with 20 points.

### Meteor Sentry: average fire damage

id: tip-meteor-sentry-fire
status: open
skills: [Meteor Sentry](skill:id:Meteor Sentry)
setup: Levels 1 and 10.
look: Average Fire Damage per second.
app: 4-9 at level 1, 56-103 at level 10.
details: The game files divide this line by 25 where similar lines divide by 100; a question on the Skill text tab covers it.
