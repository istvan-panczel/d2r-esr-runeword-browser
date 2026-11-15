# My Character

The [My Character](/character) page rebuilds the character screen from a save file. Without buffs it matched the game exactly on several characters; the rules below are not confirmed yet. Buffs are not stored in the save, so a buffed check needs screenshots taken in the same session (and the skill tooltip of each buff, which shows its level).

## Skill levels

The page adds skill levels the way the game's code is known to. Check the level in the skill tree tooltip (the blue number) or on the character screen.

### Item skill of your own class: capped at +3?

id: char-own-class-oskill-cap
status: open
skills: [Strafe](skill:id:Strafe)
setup: An Amazon with 11 hard points in Strafe and an item with "+20 to Strafe".
look: The Strafe level in the tooltip, and its attack rating on the character screen.
app: Level 14 (11 + the capped +3), not 31.

### An own-class item skill with gear bonuses

id: char-own-class-oskill-bonuses
status: open
skills: [Battle Command](skill:id:Battle Command)
setup: A Barbarian with 1 hard point in Battle Command, an item with "+10 to Battle Command", plus +all skills, +Barbarian skills and +Warcries gear.
look: Is the item skill capped, or counted in full?
app: 1 + all skills + class skills + tab skills + 3 (the item skill capped at +3).

### An own-class item skill with no hard points

id: char-own-class-oskill-zero
status: open
skills: [Battle Command](skill:id:Battle Command)
setup: A Barbarian with no point in Battle Command and an item with "+3 to Battle Command".
look: Is the level the item skill plus +all / class / tab skills, or only the item skill?
app: 3 + all skills + class skills + Warcries tab skills.

### Another class's item skill: Call to Arms

id: char-other-class-oskill
status: open
skills: [Battle Orders](skill:id:Battle Orders), [Battle Command](skill:id:Battle Command)
setup: A non-Barbarian with Call to Arms (or another Battle Orders item) on weapon set II, before casting.
look: The Battle Orders and Battle Command levels.
app: The item's level + your +all skills only (no class or tab bonus, no cap).

### Buffs cast on weapon set II

id: char-buffs-weapon-set-two
status: open
skills: [Battle Orders](skill:id:Battle Orders), [Battle Command](skill:id:Battle Command)
setup: Swap to set II, cast Battle Command, then Battle Orders, swap back to set I.
look: Life, mana, stamina and +all skills on set I after the swap.
app: The buffs keep the level they were cast at on set II, and Battle Command's +skills count on set I.

### Teleport from an item on a non-Sorceress

id: char-teleport-oskill
status: open
skills: [Teleport](skill:id:Teleport)
setup: A Barbarian with "+1 to Teleport" and +10 to all skills.
look: The Teleport level in its tooltip.
app: 11 (1 + 10 all skills).

### "+2 to Fire Skills" on Paladin skills

id: char-element-skills
status: open
skills: [Resist Fire](skill:id:Resist Fire), [Holy Fire](skill:id:Holy Fire), [Crucify](skill:id:Crucify)
setup: A Paladin with "+2 to Fire Skills" gear.
look: Are Resist Fire, Holy Fire and Crucify two levels above his other skills with the same hard points?
app: +2 on all three, also on Resist Fire, which deals no damage (any skill with a fire element counts).

### Skill levels above 110

id: char-level-cap
status: open
skills: [Energy Shield](skill:id:Energy Shield)
setup: A skill whose hard points and bonuses add up to more than 110 (for example Energy Shield with Soul Stealer).
look: Does the tooltip stop at 110?
app: 110; the Skills tab says "level capped at 110".

### Skill shrines

id: char-skill-shrine
status: open
setup: A skill shrine in Hell (optional check).
look: How much does the shrine raise each skill?
app: Not counted on the page; ESR's shrine settings say +2 / +4 / +6 by difficulty.

### "+3 to Fire Ball" without points

id: char-single-skill-no-points
status: open
skills: [Fire Ball](skill:id:Fire Ball)
setup: A Sorceress with 0 points in Fire Ball and an item with "+3 to Fire Ball".
look: Is Fire Ball usable at level 3?
app: Yes.

## Buffs and the character screen

### Battle Orders: added or multiplied?

id: char-battle-orders-life
status: open
skills: [Battle Orders](skill:id:Battle Orders), [Shout](skill:id:Shout)
setup: A Barbarian with +% maximum life gear. Screenshot the character screen, cast Shout, Battle Orders, Battle Command, then all three again.
look: Life, mana, stamina and defense after each cast.
app: Battle Orders' life % is added to the gear's maximum life %. Shout's defense bonus applies as its tooltip says.

### Battle Command recast

id: char-battle-command-recast
status: open
skills: [Battle Command](skill:id:Battle Command)
setup: Cast Battle Command, then cast it (and Battle Orders, Shout) again while it is active.
look: Are the second casts stronger than the first?
app: Yes: a warcry cast while Battle Command is active is cast at the higher level.

### A bow with a magic quiver

id: char-bow-quiver
status: open
setup: An Amazon with a bow and a magic quiver, no buffs.
look: Increased Attack Speed and the attack rating of each bow skill.
app: One attack rating line per skill; the quiver is not counted as a second weapon.

### Nightmare resist penalty

id: char-nightmare-resists
status: open
setup: A character in Nightmare.
look: The resists on the character screen, compared to the same character in Normal.
app: The Nightmare penalty is subtracted from the gear's resists.

### Block chance with a shield

id: char-block-chance
status: open
setup: A character with a shield; hover Defense on the character screen.
look: The block chance in the tooltip.
app: The original game's block formula.

### Mercenary level

id: char-mercenary-level
status: open
setup: A character with a living mercenary.
look: The level on the mercenary's screen.
app: Worked out from the mercenary's experience.

### An item whose level requirement is not met

id: char-unmet-requirement
status: open
setup: An item that needs a higher level than the character has (equipped while still allowed, for example after a reset).
look: Does the character screen count the item's stats?
app: Counted, with a warning.

### Fade and Burst of Speed together

id: char-fade-burst
status: open
skills: [Fade](skill:id:Fade), [Burst of Speed](skill:id:Burst of Speed)
setup: An Assassin with both skills.
look: Can both be active at once, or does one replace the other?
app: The page lets you switch both on.

### Primal Savagery and Feral Rage need a form

id: char-druid-forms
status: open
skills: [Primal Savagery](skill:id:Primal Savagery), [Feral Rage](skill:id:Feral Rage)
setup: A Druid, unshifted, as Werewolf and as Werebear.
look: Are the skills greyed out on the mouse buttons when unshifted? The physical resist while Primal Savagery is active in a form.
app: Counted only in a form. Physical resist 50% while active (10% without), which looks high.

### Call of the Wild's defense

id: char-call-of-the-wild
status: open
skills: [Call of the Wild](skill:id:Call of the Wild)
setup: A Druid with Call of the Wild active.
look: Does its enhanced defense reach the character's defense?
app: Not counted; the page warns about it.

### Monster levels and hit chance in a map

id: char-map-hit-chance
status: open
setup: A tier 1 endgame map. Note the `/players` setting, the monster's level (its health bar) and the buffs at each screenshot. The game shows the chance after a hit, against that monster.
look: The chance to hit and to be hit (hover Attack Rating and Defense on the character screen) against a regular monster, a champion, a unique and the map boss.
app: Regular monsters level 100, champions +2 and uniques +3 levels, the map boss level 110; the Combat tab shows the chances.

### Ignore Target's Defense on map bosses

id: char-ignore-defense-bosses
status: open
setup: A weapon with Ignore Target's Defense, against a tier 1 map boss.
look: Is your chance to hit the boss the same as against a regular monster?
app: Not known; the Combat tab assumes the bosses are not affected.

### The off-hand weapon's −% Target Defense

id: char-off-hand-target-defense
status: open
setup: Two weapons, only the off-hand one with −% Target Defense, against a unique monster or a boss.
look: Hit chance after a main-hand hit and after an off-hand hit.
app: The off-hand's −% Target Defense counts for its own hits only.

### More players

id: char-players-setting
status: open
setup: One regular monster type with `/players 1`, then a new monster of the same type with `/players 8`.
look: Both chances and the monster's level.
app: The monster's level and your chance to hit stay the same; its chance to hit you rises in Nightmare and Hell.

### Other open engine questions

id: char-engine-questions
status: open
look: Any of: the same aura from two items (or from an item and the skill); the off-hand weapon's per-level attack speed, deadly strike and crushing blow; one attack rating line or two for a dual-wielding character's plain Attack; a character above the dodge cap.
app: The page counts each item as the game files describe and warns where it is unsure.

### Rare save contents

id: char-rare-saves
status: open
look: Saves with something the app has never seen: a corpse on the ground, an Iron Golem alive at Save and Exit, a bound demon or saved summons, a mercenary with gear in every slot.
app: The page reads these parts by the format alone. If you have such a save and are happy to share it, say so in Discord.
