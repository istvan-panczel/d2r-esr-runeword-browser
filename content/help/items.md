# Items & sources

Every skill card lists what grants the skill ("Granted by") and the item powers that change it ("Modified by"), read from the item, set, affix, cube and ascendancy tables. These grants are not confirmed in game yet. A tooltip screenshot of the item (or the character screen with it equipped) settles each one.

## Granted by

### Guardian Angel: one Resist Shrine aura

id: src-guardian-angel-shrine
status: open
setup: Several copies of Guardian Angel (or re-roll one).
look: Exactly one Resist Shrine aura on each copy's tooltip, and all four kinds over several copies.
app: One of the Fire, Cold, Lightning or Poison shrine auras, 25% each.

### Full set bonus procs

id: src-set-procs
status: open
skills: [Judgement Proc](skill:id:Judgement Proc), [Freezing Claws](skill:id:Freezing Claws), [Fury of Creation](skill:id:Fury of Creation), [Arcane Poison Nova](skill:id:Arcane Poison Nova)
setup: A full Cow King's Steels, Borik's Deceit, Wrathamon's Omens, Raistlin's Salvation or Jade Accoutrement set.
look: The full set bonus on the tooltip, and whether it fires.
app: Cow King's: 25% chance to cast level 40 Judgement on attack. Borik's / Wrathamon's: 33% Freezing Claws on attack (level 60 / 40). Raistlin's: 5% level 1 Fury of Creation on kill. Jade: +20 to Arcane Poison Nova (usable).

### Nature's Rule full set

id: src-natures-rule
status: open
skills: [Cold Enhanced Fury](skill:id:Cold Enhanced Fury)
setup: The full Nature's Rule set.
look: The full set bonus.
app: 10% chance to cast level 60 Cold Enhanced Fury on attack.

### Ascendancy tier 5 skills

id: src-ascendancy-tier-five
status: open
skills: [Annihilation](skill:id:Annihilation), [Scurry](skill:id:Scurry), [Life Pact](skill:id:Life Pact), [Ravage](skill:id:Ravage), [Fury of Creation](skill:id:Fury of Creation)
setup: Tier 5 of Awakened, Nomad, Lifebreaker, Berserker or Worldshaper.
look: The skill on the character, and whether it fires.
app: Awakened: 10% level 60 Annihilation when struck. Nomad: 20% level 1 Scurry when struck. Lifebreaker: +10 Life Pact (usable). Berserker: 25% level 1 Ravage on attack. Worldshaper: 2% level 1 Fury of Creation on hit.

### Skill Master amulets and anointments

id: src-skill-master
status: open
skills: [Venom Veil](skill:id:Venom Veil), [Wind Walk](skill:id:Wind Walk)
setup: An amulet with the "of Skill Master" suffix, or an amulet or charm anointed with Venom Veil or Wind Walk.
look: A usable skill on the item, on any class.
app: +10 to +20 to the skill.

### "of Axes": Poison Enhanced Axe

id: src-poison-enhanced-axe
status: open
skills: [Poison Enhanced Axe](skill:id:Poison Enhanced Axe)
setup: An axe with the "of Axes" suffix.
look: The chance to cast on striking.
app: 10–14% chance to cast level 10–20 (three tiers).

### Raise Kor'nac

id: src-raise-kornac
status: open
skills: [Raise Kor'nac](skill:id:Raise Kornac)
setup: The item from the "Rathma's Eternal Skull Uber Challenge" cube recipe.
look: The skill on the item.
app: +10 to +20 Raise Kor'nac, on any class.

### Kick, Throw and Unsummon for everyone

id: src-every-character
status: open
skills: [Kick](skill:id:Kick), [Throw](skill:id:Throw), [Unsummon](skill:id:Unsummon)
setup: Characters of several classes.
look: Do these skills appear on every class's skill selection?
app: Listed as "Every character".

### Eastern Sorcerer: Conduit and Whirlpool

id: src-eastern-sorcerer
status: open
skills: [Conduit Hireling](skill:id:Conduit Hireling), [Whirlpool Hireling](skill:id:Whirlpool Hireling)
setup: The Eastern Sorcerer hireling (Lightning casts Conduit, Cold casts Whirlpool), at a known hireling level.
look: The mercenary's damage compared to the skill card at that level.
app: Conduit levels 5–25 and Whirlpool levels 6–28 over the hireling's level bands.

### Mass Dig from the Archaeologist perk

id: src-mass-dig
status: open
skills: [Mass Dig](skill:id:Mass Dig)
setup: The Archaeologist specialization with the perk that grants Mass Dig.
look: A usable level 1 Mass Dig.
app: Yes.

### Alien Artefacts

id: src-alien-artefacts
status: open
setup: An Archaeologist with the Alien Artefacts perk (nobody else can use them since ESR 3.4): use each of the five.
look: What each one does.
app: The first freezes nearby enemies for 4 s, the second makes you invincible for 3 s, the third gives +200% total damage for 3 s, the fourth casts novas, the fifth resets cooldowns; 300 s cooldown each.

### Redemption item text

id: src-redemption
status: open
skills: [Redemption Buff](skill:id:Redemption Buff)
setup: The item with the Redemption cast-skill power, level 1.
look: The item text.
app: "You gain 10% magic damage on casting a skill for 2 seconds, up to 50%".

### Asheara's Iron Wolf Division by difficulty

id: src-iron-wolf-division
status: open
skills: [Fire Mastery](skill:id:Fire Mastery)
setup: The full set found in Normal, Nightmare and Hell.
look: Which copy gives which Fire Mastery level.
app: +1 / +2 / +3 Fire Mastery on the Normal / Nightmare / Hell versions.

## Skill text on items and cards

### Hex synergy: "+%d seconds per level"

id: src-hex-synergy
status: open
skills: [Hex Bane](skill:id:Hex Bane), [Hex Purge](skill:id:Hex Purge), [Hex Siphon](skill:id:Hex Siphon)
setup: Level 1.
look: The printed line "Eldritch Blast: Hex Duration +… seconds per level": "+0", "+0.4" or "+10"?
app: +0.4 s (Hex: Bane), +0.2 s (Hex: Purge and Hex: Siphon).

### Combat Mastery: passive or aura?

id: src-combat-mastery
status: open
skills: [Combat Mastery](skill:id:Combat Mastery)
setup: Any level, with a melee weapon, then with throwing weapons or a bow.
look: No aura icon and no effect on the party; does it work with throwing weapons and bows?
app: A passive with passive stats only.

### Blade Nova combo

id: src-blade-nova-combo
status: open
skills: [Blade Nova](skill:id:Blade Nova), [Dragon Tail](skill:id:Dragon Tail)
setup: Dragon Tail at 20, Blade Nova below 20.
look: Does Dragon Tail (or Iaigiri) alone switch on "duration 1 second, bonuses doubled", or only Dragon Talon and Blade Nova both at 20?
app: As the formula is written: Dragon Tail or Iaigiri alone switches it on.

### Corpse Explosion, Sanctuary and Zeal synergies

id: src-multi-synergies
status: open
skills: [Corpse Explosion](skill:id:Corpse Explosion), [Sanctuary](skill:id:Sanctuary), [Zeal](skill:id:Zeal)
setup: Any level; spot-check one value.
look: The synergy lines.
app: Corpse Explosion: Bone Spear, Bone Spirit, Bone Wave, Bone Prison and the mastery +1% maximum damage per level. Sanctuary: Zeal, Crucify, Vengeance, Judgement, Holy Rain and Trinity +6% magic damage per level. Zeal: Crucify, Vengeance and Judgement +15% attack rating per level.

### Fist of the Heavens weapon damage

id: src-fist-of-the-heavens
status: open
skills: [Fist of the Heavens](skill:id:Fist of the Heavens), [Holy Bolt](skill:id:Holy Bolt), [Blessed Hammer](skill:id:Blessed Hammer)
setup: Level 1 with the synergies at their maximum.
look: The Weapon Damage line.
app: 80–120 Magic Damage.

### "Modified by" powers

id: src-modified-by
status: open
skills: [Amplify Damage](skill:id:Amplify Damage)
setup: An item with Faith's Curse Enhancement; Mordenkainen's Dagger with a golem out.
look: Spot-check that the powers do what their texts say.
app: "The Curses you inflict, Inner Sight and Petrify are 50% more effective"; Summon Curse Immunity on the golem.
