/**
 * The curated "tooltip vs game files" notes of skillnotes.json and the mod-author questions every note (curated and
 * automatic) belongs to. Hand-judged: combo logic, weapon limits, "every N levels" prose, text left behind by a rework,
 * engine claims no column holds, ESR's item / info page sentences, and the checks the automatic layer
 * (build/skillTextChecks.ts) cannot make exactly.
 *
 * Each curated note pins the cells it rests on (`cells`, the value as written) and the text it quotes (`quote`: a
 * substring of one line of the skill's skilldesc strings or info page text, or of `quoteFile` in the ESR clone).
 * build/bundleSkillNotes.ts drops a note whose cells or quote changed and warns (`skillnotes: …`), and
 * skillTextNotes.test.ts fails, so the note is re-checked after an ESR update. None of the notes is checked in game or
 * answered by the mod author yet: the card marks every note "Not checked in game yet".
 *
 * AUTO_NOTE_QUESTIONS maps an automatic note (`<skill>|<ref>`) to its question; AUTO_NOTE_EXCLUDED lists automatic notes
 * reviewed as not a disagreement. See docs/features/SKILLS.md ("Tooltip vs game files").
 */
import type { SkillNoteEvidence, SkillNoteKind } from '../engine/schema.ts';

export interface CuratedSkillNote {
  /** skills.txt id (a skilldetails.json skill) */
  skill: string;
  kind: SkillNoteKind;
  /** Pinned text: a substring of one line of the skill's strings / info page text, or of `quoteFile` */
  quote?: string;
  /** A file of the ESR clone the quote is from (patch notes, item pages); checked by the test only */
  quoteFile?: string;
  /**
   * false: not proven from the files (an engine reading, a plugin, an unclear unit): kept off the card, only on the
   * mod-author question list, and not stated as a mismatch there
   */
  card?: false;
  says: string;
  gives: string;
  cells: SkillNoteEvidence[];
  question: string;
}

/** The mod-author questions by id: what to ask, with the cells (scratchpad modauthor-notes.md is built from these) */
export const SKILL_NOTE_QUESTIONS: Readonly<Record<string, string>> = {
  Q01: "Spearstorm (spearstormbolt DmgCalc1), Inferno Fury and Hailstorm (ToHitCalc) read skill('Lightning Strike'.blvl), a class-less row, where the tooltips list Maelstrom Cascade. No formula in the files reads Maelstrom Cascade: should they read it, and does the synergy work in game?",
  Q02: "Fist of the Heavens EDmgSymPerCalc reads skill('Summon Grizzly'.blvl) (a Druid skill) where the tooltip lists Summon Holy Defender (calc3, the holy bolts, reads it). Was 'Summon Holy Defender' meant?",
  Q03: "Mirrored Blades calc3 = ln34 + skill('Blade Warp'.blvl)*par9 with Param9 blank, so \"Blade Warp: +15% Attack Speed per Level\" adds 0. Should Param9 be 15 (Cleave's identical term has Param9 = 1)?",
  Q04: 'Corpse Explosion lists "Bone Armor: +1% Maximum Damage per Level", but calc2 sums the other bone skills and not Bone Armor. Add Bone Armor to calc2, or drop the line?',
  Q05: 'Summon Skeleton King calc1 (life) reads Raise Skeletal Mage + the King\'s own hard points; the tooltip says "Skeleton, Magi: +2% Life" and damage / AR / defense read Raise Skeleton + Raise Skeletal Mage. Should calc1 read Raise Skeleton instead of the King?',
  Q06: 'Hailstorm combo calc5 = clc6?(16/10):1: 16/10 is 1 in integer math, so the "+50% area" never applies (and 1.6 would be +60%). Was 150/100 meant (aurarangecalc multiplies by clc5)?',
  Q07: "Dragon Fury combo: the tooltip says 25%, calc4 tests randomgenerator > 850 (15%; Execute's 25% uses > 750). Which one is intended?",
  Q08: 'Blade Nova: calc4 = ((Dragon Tail==20)+(Iaigiri==20)+(Dragon Talon==20)*(Blade Nova==20))>0 fires with Dragon Tail or Iaigiri alone. Was (…+…+…)*(Blade Nova==20) meant? And the "bonuses are doubled" text sits on the finishing-move combo while the (1+clc5) doubling reads calc5, the Dragon Blade combo: which combo should double the bonuses?',
  Q09: "Abyss calc4 = (1+skill('Abyss Passive'.lvl)>0)*2 is always 2 (+ binds before >), so the ×5 collapse damage and ×2 radius apply without the ascendancy. Was (1+(skill('Abyss Passive'.lvl)>0)) meant? And \"Abyss: +6% Magic Damage per Level\" names Abyss itself while the formula reads Enhanced Entropy: should the line name Enhanced Entropy?",
  Q10: 'Maelstrom Cascade (and its Proc copy) calc6 is 1 or 2, never 0, so calc4 = clc6?1:4 is always 1 with or without the combo. Should the test be clc6>1 (or calc6 0 / 1 like Magic Arrow)?',
  Q11: 'Sanctuary 3.3: calc1 / calc5 (magic resist) got the new ((lvl*70)+4290)/109 coefficient, aurastatcalc1 (movement speed) still uses lvl + …: −0.5% per 1000% at level 1 instead of −20%. Should movement speed get the new coefficient, as the "Magic Resist & Movement Speed" line says?',
  Q12: 'Thorns and Sanctuary synergies say "+1% … Coefficient … per 2 Levels"; the shown % rises 1 per 6 levels (Thorns calc4 /3) or 1 per 4 levels (Sanctuary calc5 /2). Is the text meant for the hidden coefficient, or should it give the shown rate?',
  Q13: 'Thunder Strike: "Plasma Rain: +0.5 Seconds Duration per Level" (string +0.%d fed Param7 = 5), but calc2 adds 5 frames = 0.2 s per level. 0.5 s (Param7 ≈ 12) or 0.2 s (fix the text)?',
  Q14: 'Hex Bane / Purge / Siphon: "Eldritch Blast: Hex Duration +%d seconds per level" is line function 79 fed 10/25 = 0.4 and 5/25 = 0.2 seconds; a %d format shows +0. Is the bonus meant to be 10 / 5 frames (then the string needs a decimal) or 10 / 5 seconds?',
  Q15: 'Smite "Life Regen while Smiting" shows Vigor/2 % (10% at 20 Vigor); aurastatcalc3 = maxhp·Vigor/10000 hpregen gives 0.25%·Vigor of life per second (5%), as the synergy text says. Which one is intended?',
  Q16: 'Iron Golem "Damage Returned per Element" prints pst4 = irongolemthornscontrol, the element bit mask (14 with all three golems at 20). Is pst5 (irongolemthornscontrolvalue = pnma) the intended value?',
  Q17: 'Rule lines vs formulas: Blessed Hammer "One extra hammer per 15 levels" (dsc2calca1 = 15) vs calc1 = 1+lvl/20; Hatchet Flurry "One additional main axe every 15 levels" vs 2+lvl/10; Hurricane "+0.6 Yard per 3 Base Points" vs aurarangecalc par5+lvl/4 (+0.67 yd per 4 levels, +skills count). Text or formula?',
  Q18: 'Durations: Call of the Wild and Undead Frenzy show 3 s (a constant 75 frames) while their state lasts auralencalc 25 (1 s); Scorch / Fire Bolt "Firestarter duration: 6 seconds" is written into the string while the stacks\' state has auralencalc 200 (8 s); Blood Golem\'s Life Tap line is 100+lvl*5 while Life Tap Golem lasts ln34 (0.2 s shorter). Which value applies in each case? (Skills with srvstfunc 39 use calc2 and match their tooltips.)',
  Q19: 'Magic Arrow: "Extra cosmic shards per 15 levels, up to level 60", but (24/max(2,6-lvl/15))*2 stays at 8 shards until level 30 (24/5 truncates). Intended?',
  Q20: 'Pyre / Plague / Frost Javelin and Lightning Fury say "Requires a javelin" but use itypea1 = thro (throwing knives, axes and shuriken qualify too), while Splintering Javelin, Inferno Fury, Hailstorm and Maelstrom Cascade use jave. Which is intended?',
  Q21: 'Lightning Fury\'s "Attack Rating: %+d%%" line prints calc1 (the Final Hunt / javelin mastery multiplier) and the skill has no ToHitCalc. Is the line meant to stay, or should it show something else?',
  Q22: 'Valkyrie: 3.3 made descline1 a second "Defense" line (pst2, like descline4), and the hidden "Damage" line reads pst3 = curse_resistance. Intended?',
  Q23: 'Wisdom of Athulua: since 3.3.03 passivecalc1..5 add a flat +10 to every speed; the current-value lines include it, the per-attribute rate lines ("+X% per N Energy") do not mention it. Add it to the description?',
  Q24: 'Combo effects: Inferno Fury "up to 50% more fire bolts" vs calc4 4 → 3 (+33%; +50% only with Alaziel Passive); Dance of Death "4 times more damage instead" vs clc3 + clc5 (×3 unless the double-damage roll also hits). Intended?',
  Q25: 'Radius lines in range units shown as yards (most ESR radius lines show rng×2/3): Plague Javelin rng/3 (Frost Javelin uses rng·2/3 for the same 6+lvl/8), Cloak of Shadows (and its aura) rng, Sigil Lethargy / Rancor / Death and Apocalypse type 74 rng (calcb ignored), Bone Wave calc4, Enhanced Entropy lvl/4; and the synergy texts "+1 yards every 4 levels" (Terror, Confuse, Shock Web) that add 1 range unit (0.67 yd). Which conversion is right?',
  Q26: 'Eagle Eye "improve aim": the skill sets no attack rating stat (attackrate, damagepercent, crushing blow). Is the text still current?',
  Q27: 'Blizzard: "Orb of Winter: +6% Cold and Freeze Length per Level" vs ×5 in auralencalc / ELenSymPerCalc. 5% or 6%?',
  Q28: 'Blizzard "Chance to freeze: 10+lvl/2 %": the row\'s only roll is calc4 = randomgenerator > 900−2·lvl (10.2% at 1, 14% at 20). Is calc4 the freeze roll, and which chance is intended?',
  Q29: 'Permafrost "Enemy Cold Resist up to" uses (lvl+29)*10/15 (−20% / −32% at 1 / 20), the stat is −stacks·(lvl+14)/10 (−15% / −34% at 10 stacks). Which is intended?',
  Q30: 'Enchant (3.3 note "50% + 15% per level"): ToHitCalc = lvl*15 is set; is ToHit = 50 added in game? Our reading of the engine says no (+15% at level 1).',
  Q31: "Elemental Nova: Fire Synergies counts Elemental Nova's own points (+5% per level, fire only) and leaves out Meteor Shower, Enchant and Fanatic Swing; Cold Synergies counts Monsoon twice and reads Frost Javelin by .lvl. Intended?",
  Q32: 'Lightning Hydra "Max Hydras: 5" (a constant) vs petmax 15: does one cast make 3 pets?',
  Q33: 'Meteor Shower "Fire Bolts Weapon Damage: 15%": the skill\'s SrcDam is 13 (10%) and the secondary bolt has no SrcDamage. Where does the 15% come from?',
  Q34: 'Soul Reaper Mastery "Poison Weapon Bonus Duration: +5% per level": only the item skill Poison Dagger Proc has an ELenSymPerCalc reading it; the class skill Poison Weapon has none. Does the class skill get the bonus?',
  Q35: 'Poison Weapon and Judgement combos: the resist reductions (aurastatcalc1..3) have no combo gate in skills.txt, and the combo calc5 changes calc4, the spawn frequency of the livecheck missiles (poisondaggernecrolivecheck / judgementlivecheck, pSrvDoFunc 28) that spawn the debuff bolts. Is that how the combo gates the debuff?',
  Q36: "Hell's Gate's radius line is written as 21+lvl/3 in skilldesc; nothing in its rows grows with level. Does the radius grow in game?",
  Q37: 'Raise Skeleton "Has a 50% chance to deal area of effect damage": no 50 on the skill, Skeleton Bite or monprop. Engine / AI?',
  Q38: '"Can spawn with auras at equipment level 70 / 85 and above" (Valkyrie, Shadow Warrior, Shadow Master): no column holds it. Engine-side, and still current?',
  Q39: 'Redemption: "Prayer / Meditation: +10% Life / Mana Recovered per Level", calc2 / calc3 add a flat 10 per level. Drop the "%"?',
  Q40: 'Prayer "+5 Life Healed Every 2 Seconds" = par8 × 51 (≈1 life) per aura tick: is the tick 10 frames (perdelay 10)?',
  Q41: 'Trinity\'s combo subtracts 1 from calc4 (max(2,6-lvl/12)-clc5), which is "double the bolts" only at the level-48+ floor. Intended?',
  Q42: 'Vengeance calc4 = 6−3·A+B+C gives 6 / 3 / 4 / 5 novas as life drops below 75 / 50 / 25%. Was "one more nova per 25% missing life" meant as 3+A+B+C?',
  Q43: 'Wording: Blessed Aim "total attack speed" (it grants attackrate, which its own line calls "Base Attack Speed"); Holy Freeze "aura freezes nearby monsters" (the aura slows and adds cold damage, no freeze stat; holy-freeze-damage.toml mentions the engine\'s 20% shatter roll). Update the descriptions?',
  Q44: 'Synergy headers name the wrong skill: Leap\'s dsc3textb1 = skillname143 ("Leap Attack Receives Bonuses From:"), Shuriken Trap\'s = Skillname393 ("Ricochet …"). Should they be skillname132 / shurikentrap1?',
  Q45: 'Whirlwind combo with Vigor of the Ancients (+50% splash area): no formula reads both skills and the d2rloader whirlwind config has no splash setting. Hard-coded, or missing?',
  Q46: 'Warpath "chance to spawn 4 twisters": only the chance is data. Is the count engine code?',
  Q47: '"Enemies Get Hit 1 More Time / +1 Additional War Cry Nova per 20 Levels" (Leap Attack, Blade Warp, War Cry): calc4 drops 7 → 4 → 3 → 2 / 5 → 3 → 2 at exactly 20 hard points, no formula reads it, and each skill has a pSrvDoFunc 28 livecheck missile whose Param4 equals calc4\'s default. Does the engine read calc4 as the hit / nova interval, and what count does that give?',
  Q48: "Frenzy's Mana Cost line is usmc×2 (2 + 0.5 per level), the 3.3 note says 1 + 0.25. Is the doubled cost (both weapons) intended?",
  Q49: 'Passives with a weapon type: Combat Mastery (aura = 1, passive = 1, itypea1 = mele; bows, crossbows, orbs and throwing potions are not melee in itemtypes.txt) and Warpath (itypea1 = 1hsw). passiveitype is blank on both: does itypea1 limit them?',
  Q50: 'Cyclone Armor always shows "Cooldown: 10 seconds" (calc6), but localdelay only applies with Rain Passive (clc1). Hide the line without Rain?',
  Q51: 'Lycanthropy: the Defense bonus (passivecalc1, no form gate) seems to apply outside shapeshift forms too, while the description says "while in any shapeshifting form". Which?',
  Q52: 'Werebear "Werewolf: +1% Base Run/Walk Speed" is +1% per Werewolf hard point (aurastatcalc6): add "per Level"?',
  Q53: 'Shock Wave combo "4 times more damage": calc4 switches 7 → 1. What does calc4 control, and is the multiplier 4×?',
  Q54: 'Shuriken Trap: 3.3 swapped the labels ("Max shurikens" = 16/clc4, "Shuriken waves" = 5+lvl/2), and the combo ("an additional wave") changes 16/clc4. Also calc4 = (clc2<=3)?…:(8-clc3) with clc2 = the cooldown (≥ 25 frames) always takes the second branch. Are the labels, the combo text or calc4\'s test right?',
  Q55: 'Command Mastery "Total Damage for Shadows: +(15+lvl)%": the shadows read (100 + CM + 14)% and also passive_summ_mastery = ln12 from Command Mastery. Intended double bonus, and should the line show 14+lvl?',
  Q56: 'Weapon Block\'s description says "provies a chance to block": should it read "provides"? (celestialrayone.weapon-block-rules.toml implements the two claws / two-handed sword rule.)',
  Q57: "Shock Web's Spikes line adds Cold Blast blvl/3 spikes, but srvdofunc 43 reads only Param1 / Param2. Does Cold Blast add spikes in game (then the synergy line could say so)?",
  Q58: "Death Sentry: the radius line has no min(30, …) of mon death sentry's aurarangecalc (10.3 vs 10 yards from level 22), and the corpse explosion caps at 1000% on the skill, 400% on the monster skill. Which caps are current?",
  Q59: 'Bind Monster: "Death Mark: +0% Chance to Bind Demon per level" (par8 blank, and the bind chance dm34 reads no other skill). Should Death Mark raise the chance, or should the line go?',
  Q60: 'Bind Monster: calc2..4 add Extra Strong / Extra Fast / Aura Enchanted at skill levels 5 / 10 / 15 (summon-enhancements.toml), while the tooltip lines use lvl/5, lvl/10 and lvl/20 with strings without a number. When does each line show, and should the aura line be lvl/15?',
  Q61: 'Bind Monster: is "below 50% life" still hard-coded, and can it bind non-demons ("Force an injured demon", while the skill is Bind Monster)?',
  Q62: 'Bind Monster 3.3.04: the note says "~50% less damage"; in skills.txt max and spell damage drop by a third (passivecalc10 /10 → /15, passivecalc11 /50 → /75) and min damage is unchanged, and bound-demon-scaling.toml takes the demons\' damage from a pseudo monstats row. Where is the rest of the reduction?',
  Q63: 'Summon Goatman "Uses Cleave and Frenzy. Gains Berserk at level 10": the skill\'s sumsk3calc gives Frenzy Goat only from level 5 and sumsk1calc Berserk Goat from 10, while the monstats row wargoatman already has Frenzy Goat, Cleave Goat and Berserk Goat at level 1. Which applies?',
  Q64: 'Sigil Lethargy "Enemy Total Defense up to: -10-lvl/2 %" vs aurastatcalc2 −5 − control/20 with control ≤ (9+lvl)×10: one point less at every even level (−19% at 20). Which is intended?',
  Q65: 'Hex Bane conversion line 50+lvl has no min(100, …) of calc2 (the line passes 100% from level 51). Add the cap to the line?',
  Q66: 'Echoing Strike "echoes of your melee weapon" uses itypea1 = weap (any weapon, bows too); Cleave uses mele. Should Echoing Strike be melee only?',
  Q67: 'Flame Wave "Width: N yards" prints clc1×2+1, a count of fire columns. Is that the intended unit?',
  Q68: 'Weapon damage lines vs SrcDam: Iron Salvo "50% Weapon Damage" vs SrcDam 128 (100%); Fire Swarm "150%" vs SrcDam 32 (25% per bolt: is 150% the total of 6 bolts?). Which is right?',
  Q69: 'Fire Enhanced Fury "One extra hit per 15 levels" vs calc1 3+lvl/5 (+1 per 5 levels; Primal Savagery is only read by ToHitCalc). Intended?',
  Q70: 'Blink Strike "Extra hit every 10 levels, up to level 40": hits = 9/clc4+1 gives 2 / 3 / 4 / 5 at 1 / 10 / 20 / 30 and 10 at 40. Intended jump?',
  Q71: 'Permafrost Storm "One additional branch every 25 levels": 8/clc4 gives 1 / 2 / 4 / 8 branches at 1 / 7 / 14 / 28. And "100%% Physical Damage …" prints the %% literally. Fix text or formula?',
  Q72: 'Maelstrom Cascade Proc shares the class description ("up to 12 javelins per second"), its calc1 = 1 makes the javelins line show 25. Hide the line for the proc?',
  Q73: 'Energy Shield Aura shares "down to a minimum of 20%", its calc5 floor is 25 (75 − …), and Param3 / Param4 are blank (bonus mana 0). Intended?',
  Q74: 'Eagle Eye Aura (Hawk, Humble): Param1–4 are blank, so damage and crushing blow are 0 and only the attack speed penalty applies. Is that intended?',
  Q75: 'Elemental Surge and Word of God print "Cold Damage" (StrSkill6) while EType is fire / magic. Use the right string?',
  Q76: "Mythical Decrepify's item text says it slows like Decrepify and lowers physical resist like Amplify Damage; Param5 is 40 (Decrepify 75) and the resist is min(35+lvl/2, 60) (Amplify 30+lvl/2). Which is intended?",
  Q77: 'Blood Empowerment\'s item text says "Lasts 3 seconds", auralencalc is 100 frames (4 s). Which one?',
  Q78: 'Scosglen Resonance\'s item text: "5% spell damage of that element per level"; the fire / cold phases set pierce stats. Text or data?',
  Q79: 'Death Walk / Wraithstep "gain synergy bonus damage from magic spells": EDmgSymPerCalc multiplies Magic Synergies by par8, which is blank. Should Param8 be set?',
  Q80: "Warshrike's Cooldown line prints calc6, which is blank, while localdelay gives 5 s. Point the line at localdelay?",
  Q81: 'Long Shot (skill information page): "up to 200% more total damage at maximum range"; longshot DmgCalc1 = 100 + fnum·5·… with Range 20 gives about 200% total (+100%). Which reading is meant?',
  Q82: 'Plague Javelin descmissile1 = plaguejavsplash, which missiles.txt does not have (the tooltip shows 0-0). Should it be plaguejavnormalsplash?',
  Q83: 'Missing strings: shurikennumber (Flurry of Shurikens desc4) and physicaldamagewhilewwdesc (Fire Whirlwind desc3) exist nowhere; StrSkillManaCostPerSecond (Bind Monster) is only in strings-legacy. Add them?',
  Q84: 'Lines that always print 0: Feral Rage desc6 and Maul desc5 / desc6 are line function 74 with the formula in desccalcb (74 prints calca); Spearstorm dsc2line3 has no calc. Move the formulas to calca?',
  Q85: "Hatchet Flurry calc1 / calc3 read skill('Lumberjack Passive'.lvl), which is no skills.txt row. If the engine falls back to row 0 (Attack, level 1), the axes get a permanent +2. Which row was meant, and how many axes does the game show?",
  Q86: "Meteor Sentry's average fire line divides by 25 (m1eo*25*3*(mael+100)/25/256) where vanilla's Meteor-style lines divide by 100: 4× higher. Intended?",
  Q87: 'Miasma Chains "Average Magic Damage … per second" shows m1nm (per frame with HitShift 4: 0-1 at level 1). Should the line convert to per second?',
  Q88: "Overseer Volley's Lightning line uses me3o, which the original engine maps to descmissile2 (coldbolt). Writing miss('overseervolleylightbolt'.edns) would avoid relying on that code. Change it?",
};

/** Automatic notes (`<skill>|<ref>` of build/skillTextChecks.ts) → question */
export const AUTO_NOTE_QUESTIONS: Readonly<Partial<Record<string, string>>> = {
  'Spearstorm|synergy:Maelstrom Cascade': 'Q01',
  'Spearstorm|reads:Lightning Strike': 'Q01',
  'Inferno Fury|synergy:Maelstrom Cascade': 'Q01',
  'Inferno Fury|reads:Lightning Strike': 'Q01',
  'Hailstorm|synergy:Maelstrom Cascade': 'Q01',
  'Hailstorm|reads:Lightning Strike': 'Q01',
  'Fist of the Heavens|reads:Summon Grizzly': 'Q02',
  'Mirrored Blades|synergy:Blade Warp': 'Q03',
  'Corpse Explosion|synergy:Bone Armor': 'Q04',
  'Hailstorm|division:Hailstorm:calc5': 'Q06',
  'Dragon Fury|combo:If both Dragon Fury and Dragon Talon have 20 levels': 'Q07',
  'Abyss|gate:Abyss:calc4': 'Q09',
  'Abyss|self:Abyss': 'Q09',
  'Maelstrom Cascade|gate:Maelstrom Cascade:calc4': 'Q10',
  'Maelstrom Cascade Proc|gate:Maelstrom Cascade Proc:calc4': 'Q10',
  'Thunder Strike|synergy:Plasma Rain:dsc3-3': 'Q13',
  'Hex Bane|fraction:dsc3-2': 'Q14',
  'Hex Purge|fraction:dsc3-2': 'Q14',
  'Hex Siphon|fraction:dsc3-2': 'Q14',
  'Smite|line:desc5': 'Q15',
  'Call of the Wild|line:dsc2-1': 'Q18',
  'Undead Frenzy|line:dsc2-1': 'Q18',
  'Blood Golem|line:dsc2-1': 'Q18',
  'Plague Javelin|radius:desc3': 'Q25',
  'Cloak of Shadows|radius:dsc2-3': 'Q25',
  'Cloak of Shadows Aura|radius:dsc2-3': 'Q25',
  'Sigil Lethargy|radius:desc3': 'Q25',
  'Sigil Rancor|radius:desc3': 'Q25',
  'Sigil Death|radius:desc3': 'Q25',
  'Apocalypse|radius:desc2': 'Q25',
  'Blizzard|synergy:Orb of Winter:dsc3-5': 'Q27',
  'Permafrost|line:desc2': 'Q29',
  'Redemption|synergy:Prayer:dsc3-2': 'Q39',
  'Redemption|synergy:Meditation:dsc3-3': 'Q39',
  'Cyclone Armor|line:dsc2-2': 'Q50',
  'Shuriken Trap|gate:Shuriken Trap:calc4': 'Q54',
  'Death Sentry|line:desc2': 'Q58',
  'Bind Demon|synergy:Death Mark': 'Q59',
  'Hex Bane|line:desc5': 'Q65',
};

/**
 * Automatic notes kept off the card (owner rule 2026-11-15: hard to tell = not shown): every note of these kinds (the
 * radius and %d unit notes rest on a convention or on how the game prints line function 79) and these keys (a state
 * that a missile may apply with its own length, a radius on the tooltip's own scale). They stay on the question list.
 */
export const AUTO_QUESTION_ONLY_KINDS: readonly SkillNoteKind[] = ['unit'];
export const AUTO_NOTE_QUESTION_ONLY: readonly string[] = [
  'Call of the Wild|line:dsc2-1',
  'Undead Frenzy|line:dsc2-1',
  'Death Sentry|line:desc2',
  'Smite|line:desc5',
];

/** What an automatic no-op note means for the player (reviewed per note; appended to its gives) */
export const NO_OP_MEANINGS: Readonly<Partial<Record<string, string>>> = {
  'Hailstorm|division:Hailstorm:calc5':
    "so the combo's area factor (calc5, which aurarangecalc multiplies by) stays 1: the combo never enlarges the area",
  'Maelstrom Cascade|gate:Maelstrom Cascade:calc4': 'so calc4 is 1 whether the combo triggers or not (calc6 is 1 or 2, never 0)',
  'Maelstrom Cascade Proc|gate:Maelstrom Cascade Proc:calc4': 'so calc4 is 1 whether the combo triggers or not (calc6 is 1 or 2, never 0)',
  'Shuriken Trap|gate:Shuriken Trap:calc4':
    'so calc4 always takes 8 − clc3 (clc2 is the cooldown, at least 25 frames): the 12 − 3·clc3 branch is never used',
  'Abyss|gate:Abyss:calc4':
    'so calc4 is always 2, with or without Abyss Passive: the ×5 collapse damage (EDmgSymPerCalc) and the ×2 radius the ascendancy should add apply to every Abyss',
};

/** Automatic notes reviewed as not a disagreement, with the reason */
export const AUTO_NOTE_EXCLUDED: Readonly<Record<string, string>> = {
  'Soul Reaper Mastery|synergy:Pierce Flesh and Bone':
    "read by Reap Souls' bone nova missiles (killerscythespiral*), the nova the mastery adds: not a dead synergy",
};

export const CURATED_SKILL_NOTES: readonly CuratedSkillNote[] = [
  {
    skill: 'Magic Arrow',
    kind: 'rule',
    quote: 'Extra cosmic shards per %d levels, up to level 60',
    says: 'Extra cosmic shards per 15 levels, up to level 60',
    gives:
      "the tooltip's shard line, (24 / calc4) × 2 with calc4 = max(2, 6 − lvl/15): 8 at levels 1–29, 12 at 30, 16 at 45, 24 at 60, and no extra shard at level 15",
    cells: [
      {
        file: 'skills.txt',
        row: 'Magic Arrow',
        column: 'calc4',
        value: 'clc6?29:max(2,6-lvl/15)',
      },
      {
        file: 'skilldesc.txt',
        row: 'magic arrow',
        column: 'desccalca4',
        value: '(24/clc4)*2',
      },
      {
        file: 'skilldesc.txt',
        row: 'magic arrow',
        column: 'dsc2calca2',
        value: '15',
      },
    ],
    question: 'Q19',
  },
  {
    skill: 'Pyre Javelin',
    kind: 'weapon',
    quote: 'Requires a javelin',
    says: 'Requires a javelin',
    gives:
      'itypea1 = thro (every throwing weapon: also throwing knives, throwing axes and shuriken); Splintering Javelin, Inferno Fury, Hailstorm and Maelstrom Cascade use jave',
    cells: [
      {
        file: 'skills.txt',
        row: 'Pyre Javelin',
        column: 'itypea1',
        value: 'thro',
      },
      {
        file: 'skills.txt',
        row: 'Inferno Fury',
        column: 'itypea1',
        value: 'jave',
      },
    ],
    question: 'Q20',
  },
  {
    skill: 'Plague Javelin',
    kind: 'weapon',
    quote: 'Requires a javelin',
    says: 'Requires a javelin',
    gives:
      'itypea1 = thro (every throwing weapon: also throwing knives, throwing axes and shuriken); Splintering Javelin, Inferno Fury, Hailstorm and Maelstrom Cascade use jave',
    cells: [
      {
        file: 'skills.txt',
        row: 'Plague Javelin',
        column: 'itypea1',
        value: 'thro',
      },
      {
        file: 'skills.txt',
        row: 'Inferno Fury',
        column: 'itypea1',
        value: 'jave',
      },
    ],
    question: 'Q20',
  },
  {
    skill: 'Frost Javelin',
    kind: 'weapon',
    quote: 'Requires a javelin',
    says: 'Requires a javelin',
    gives:
      'itypea1 = thro (every throwing weapon: also throwing knives, throwing axes and shuriken); Splintering Javelin, Inferno Fury, Hailstorm and Maelstrom Cascade use jave',
    cells: [
      {
        file: 'skills.txt',
        row: 'Frost Javelin',
        column: 'itypea1',
        value: 'thro',
      },
      {
        file: 'skills.txt',
        row: 'Inferno Fury',
        column: 'itypea1',
        value: 'jave',
      },
    ],
    question: 'Q20',
  },
  {
    skill: 'Lightning Fury',
    kind: 'weapon',
    quote: 'Requires a javelin',
    says: 'Requires a javelin',
    gives:
      'itypea1 = thro (every throwing weapon: also throwing knives, throwing axes and shuriken); Splintering Javelin, Inferno Fury, Hailstorm and Maelstrom Cascade use jave',
    cells: [
      {
        file: 'skills.txt',
        row: 'Lightning Fury',
        column: 'itypea1',
        value: 'thro',
      },
      {
        file: 'skills.txt',
        row: 'Inferno Fury',
        column: 'itypea1',
        value: 'jave',
      },
    ],
    question: 'Q20',
  },
  {
    skill: 'Lightning Fury',
    kind: 'display-formula',
    quote: 'Attack Rating: %+d%%',
    says: 'Attack Rating: +1%',
    gives: 'calc1, the Final Hunt / javelin mastery damage multiplier (1 to 3), in that line; the skill has no ToHitCalc',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'lightning fury',
        column: 'desctexta3',
        value: 'StrSkill22',
      },
      {
        file: 'skilldesc.txt',
        row: 'lightning fury',
        column: 'desccalca3',
        value: 'clc1',
      },
      {
        file: 'skills.txt',
        row: 'Lightning Fury',
        column: 'calc1',
        value:
          "(((((stat('hitpoints'.accr)*3)<stat('maxhp'.accr))*(skill('Athulua Final Hunt Passive'.lvl)>0))?2:1)*(((stat('pierce_idx'.accr)/3*3)==stat('pierce_idx'.accr))?(((stat('weaponmastery'.accr)==6)+(stat('weapon_mastery_maiden_javelin'.accr)>0))?3:1):1))",
      },
      {
        file: 'skills.txt',
        row: 'Lightning Fury',
        column: 'ToHitCalc',
        value: '',
      },
    ],
    question: 'Q21',
  },
  {
    skill: 'Valkyrie',
    kind: 'display-formula',
    quote: 'Defense: %d',
    says: 'Defense: N',
    gives:
      'pst2 on both descline1 and descline4, so the tooltip shows the Defense line twice, and pst3 = curse_resistance in the hidden "Damage" line 5',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'valkyrie',
        column: 'desctexta1',
        value: 'StrSkillDefense',
      },
      {
        file: 'skilldesc.txt',
        row: 'valkyrie',
        column: 'desccalca1',
        value: 'pst2',
      },
      {
        file: 'skilldesc.txt',
        row: 'valkyrie',
        column: 'desctexta4',
        value: 'StrSkillDefense',
      },
      {
        file: 'skilldesc.txt',
        row: 'valkyrie',
        column: 'desccalca4',
        value: 'pst2',
      },
      {
        file: 'skilldesc.txt',
        row: 'valkyrie',
        column: 'desccalca5',
        value: 'pst3',
      },
      {
        file: 'skills.txt',
        row: 'Valkyrie',
        column: 'passivestat3',
        value: 'curse_resistance',
      },
    ],
    question: 'Q22',
  },
  {
    skill: 'Valkyrie',
    kind: 'engine-claim',
    quote: 'Can spawn with auras at equipment level 70 and above',
    says: 'Can spawn with auras at equipment level 70 and above',
    gives: 'no column of the skill or its monster that holds the auras or the 70 (summon item logic in the engine)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Valkyrie',
        column: 'summon',
        value: 'valkyrie',
      },
      {
        file: 'skills.txt',
        row: 'Valkyrie',
        column: 'srvdofunc',
        value: '16',
      },
    ],
    question: 'Q38',
    card: false,
  },
  {
    skill: 'Wisdom of Athulua',
    kind: 'stale',
    quote: 'Faster Cast Rate per %d Energy',
    says: '+X% Faster Cast Rate per N Energy (and the other three speeds)',
    gives:
      'since 3.3.03 every speed also gets a flat +10 (passivecalc1..5 end in +10: "Now starts with 10% to all speeds"); no line shows it',
    cells: [
      {
        file: 'skills.txt',
        row: 'Wisdom of Athulua',
        column: 'passivecalc1',
        value: "(stat('dexterity'.accr)*clc1)/(10875/(14+lvl)+275)+10",
      },
      {
        file: 'skills.txt',
        row: 'Wisdom of Athulua',
        column: 'passivecalc5',
        value: "(stat('strength'.accr)*clc1)/(10875/(14+lvl)+275)+10",
      },
    ],
    question: 'Q23',
    card: false,
  },
  {
    skill: 'Eagle Eye',
    kind: 'engine-claim',
    quote: 'sacrifices attack speed in order to improve',
    says: 'sacrifices attack speed in order to improve aim',
    gives: 'no attack rating stat: aurastat1..3 are attackrate (the penalty), damagepercent and item_crushingblow',
    cells: [
      {
        file: 'skills.txt',
        row: 'Eagle Eye',
        column: 'aurastat1',
        value: 'attackrate',
      },
      {
        file: 'skills.txt',
        row: 'Eagle Eye',
        column: 'aurastat2',
        value: 'damagepercent',
      },
      {
        file: 'skills.txt',
        row: 'Eagle Eye',
        column: 'aurastat3',
        value: 'item_crushingblow',
      },
    ],
    question: 'Q26',
    card: false,
  },
  {
    skill: 'Inferno Fury',
    kind: 'combo-logic',
    quote: 'Main projectile generates up to 50% more fire bolts',
    says: 'Main projectile generates up to 50% more fire bolts',
    gives:
      "an interval of 4 → 3 with the combo (+33%; calc4 = (((IF + Athulua's Power) > 39) ? 3 : 4) − (Alaziel Passive > 0)), +50% (3 → 2) only with Alaziel Passive too",
    cells: [
      {
        file: 'skills.txt',
        row: 'Inferno Fury',
        column: 'calc4',
        value: "(((skill('Inferno Fury'.blvl)+skill('Power of Athulua'.blvl))>39)?3:4)-(skill('Alaziel Passive'.lvl)>0)",
      },
    ],
    question: 'Q24',
    card: false,
  },
  {
    skill: 'Dance of Death',
    kind: 'combo-logic',
    quote: 'Dance of Death has a 15% chance to deal 4 times more damage instead',
    says: 'Dance of Death has a 15% chance to deal 4 times more damage instead',
    gives:
      '×3 when only the combo roll hits and ×4 only when the double-damage roll hits too (the multiplier is clc3 + clc5: clc3 1 or 2, clc5 0 or 2)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Dance of Death',
        column: 'calc1',
        value:
          "((stat('weaponmastery'.accr)==4)+(stat('weapon_mastery_maiden_spear'.accr)>0))?0:(((stat('weaponmastery'.accr)==5)+(stat('weapon_mastery_maiden_pike'.accr)>0))?(clc3*(1+clc6*(1-min(1,stat('pierce_idx'.accr)-(stat('pierce_idx'.accr)/5)*5)))):(clc3+clc5))",
      },
      {
        file: 'skills.txt',
        row: 'Dance of Death',
        column: 'calc3',
        value: "1+(stat('randomgenerator'.accr)>(900-lvl*5-skill('Spearstorm'.blvl)*5))",
      },
      {
        file: 'skills.txt',
        row: 'Dance of Death',
        column: 'calc5',
        value: "clc6*(stat('randomgenerator'.accr)>850)*2",
      },
    ],
    question: 'Q24',
    card: false,
  },
  {
    skill: 'Plague Javelin',
    kind: 'dead-synergy',
    quote: 'Instant Poison Damage: %d-%d',
    says: 'Instant Poison Damage: 0-0',
    gives:
      'descmissile1 = plaguejavsplash, a missile missiles.txt does not have (plaguejavnormalsplash exists): nothing for the line to show',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'plague javelin',
        column: 'descmissile1',
        value: 'plaguejavsplash',
      },
      {
        file: 'skilldesc.txt',
        row: 'plague javelin',
        column: 'desccalca5',
        value: 'm1en',
      },
    ],
    question: 'Q82',
    // The calculator hides the line (descmissile m1en): what the game prints for the missing missile is not proven
    card: false,
  },
  {
    skill: 'Spearstorm',
    kind: 'display-formula',
    says: '% Physical Damage Converted to Lightning (fixed line 3)',
    gives:
      'line function 74 on dsc2line3 with no calca (the game prints 0; hidden here); the formula sits in dsc2calca4, which has no line function',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'spearstorm',
        column: 'dsc2line3',
        value: '74',
      },
      {
        file: 'skilldesc.txt',
        row: 'spearstorm',
        column: 'dsc2texta3',
        value: 'phystolightningdesc',
      },
      {
        file: 'skilldesc.txt',
        row: 'spearstorm',
        column: 'dsc2calca3',
        value: '',
      },
      {
        file: 'skilldesc.txt',
        row: 'spearstorm',
        column: 'dsc2calca4',
        value: "min(100,skill('Lightning Strike'.blvl)*5)",
      },
      {
        file: 'skilldesc.txt',
        row: 'spearstorm',
        column: 'dsc2line4',
        value: '',
      },
    ],
    question: 'Q84',
    card: false,
  },
  {
    skill: 'Scorch',
    kind: 'display-formula',
    quote: 'Firestarter duration: 6 seconds',
    says: 'Firestarter duration: 6 seconds',
    gives: '8 seconds: the stacks come with aurastate firecontrolprogressive and auralencalc 200 (the 6 is written into the string)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'fire wall',
        column: 'dsc2texta1',
        value: 'scorchstacks',
      },
      {
        file: 'skills.txt',
        row: 'Scorch',
        column: 'aurastate',
        value: 'firecontrolprogressive',
      },
      {
        file: 'skills.txt',
        row: 'Scorch',
        column: 'auralencalc',
        value: '200',
      },
    ],
    question: 'Q18',
    card: false,
  },
  {
    skill: 'Fire Bolt',
    kind: 'display-formula',
    quote: 'Firestarter duration: 6 seconds',
    says: 'Firestarter duration: 6 seconds',
    gives: '8 seconds: the stacks come with aurastate firecontrolprogressive and auralencalc 200 (the 6 is written into the string)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'fire bolt',
        column: 'dsc2texta1',
        value: 'fireboltstacks',
      },
      {
        file: 'skills.txt',
        row: 'Fire Bolt',
        column: 'aurastate',
        value: 'firecontrolprogressive',
      },
      {
        file: 'skills.txt',
        row: 'Fire Bolt',
        column: 'auralencalc',
        value: '200',
      },
    ],
    question: 'Q18',
    card: false,
  },
  {
    skill: 'Blizzard',
    kind: 'display-formula',
    quote: 'Chance to freeze: %d%%',
    says: 'Chance to freeze: 10% / 20% / 30% at levels 1 / 20 / 40',
    gives:
      "the row's only roll is calc4, randomgenerator > 900 − 2·lvl: 10.2% at level 1, 14% at 20, 18% at 40 (what reads calc4 is not traced)",
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'blizzard',
        column: 'desccalca4',
        value: '10+lvl/2',
      },
      {
        file: 'skills.txt',
        row: 'Blizzard',
        column: 'calc4',
        value: "(stat('randomgenerator'.accr)>(900-lvl*2))?1:4",
      },
    ],
    question: 'Q28',
    card: false,
  },
  {
    skill: 'Enchant',
    kind: 'stale',
    quote: 'Increased attack rating from 20% \\+ 10% per level to 50% \\+ 15% per level',
    quoteFile: 'patchnotes/3.3.md',
    says: 'attack rating 50% + 15% per level (patch note 3.3)',
    gives: 'ToHitCalc = lvl*15, which the engine uses instead of ToHit (50): +15% at level 1, +300% at 20',
    cells: [
      {
        file: 'skills.txt',
        row: 'Enchant',
        column: 'ToHit',
        value: '50',
      },
      {
        file: 'skills.txt',
        row: 'Enchant',
        column: 'ToHitCalc',
        value: 'lvl*15',
      },
    ],
    question: 'Q30',
    card: false,
  },
  {
    skill: 'Lightning Hydra',
    kind: 'display-formula',
    quote: 'Max Hydras: %d',
    says: 'Max Hydras: 5',
    gives: 'a constant 5 in the line and petmax 15 (one cast may spawn 3 heads)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'hydra',
        column: 'dsc2calca2',
        value: '5',
      },
      {
        file: 'skills.txt',
        row: 'Lightning Hydra',
        column: 'petmax',
        value: '15',
      },
    ],
    question: 'Q32',
    card: false,
  },
  {
    skill: 'Meteor Shower',
    kind: 'display-formula',
    quote: 'Fire Bolts Weapon Damage: %d%%',
    says: 'Fire Bolts Weapon Damage: 15%',
    gives:
      'SrcDam 13 (10%) for the skill and no SrcDamage on the secondary bolt; "Meteor Weapon Damage: 50%" matches meteorshowerprimarybolt SrcDamage 64',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'meteor shower',
        column: 'dsc2calca2',
        value: '15',
      },
      {
        file: 'skills.txt',
        row: 'Meteor Shower',
        column: 'SrcDam',
        value: '13',
      },
      {
        file: 'missiles.txt',
        row: 'meteorshowerprimarybolt',
        column: 'SrcDamage',
        value: '64',
      },
    ],
    question: 'Q33',
    card: false,
  },
  {
    skill: 'Elemental Nova',
    kind: 'dead-synergy',
    quote: 'Any Fire Damage Dealing Skill',
    says: 'Any Fire / Cold Damage Dealing Skill: +5% per Level',
    gives:
      "Fire Synergies calc2, which counts Elemental Nova's own hard points (+5% per level, fire nova only) and leaves out Meteor Shower, Enchant and Fanatic Swing; Cold Synergies, which counts Monsoon twice (calc2 and calc3) and reads Frost Javelin by .lvl",
    cells: [
      {
        file: 'skills.txt',
        row: 'Fire Synergies',
        column: 'calc2',
        value:
          "skill('Scorch'.blvl)+skill('Blaze'.blvl)+skill('Conflagrate'.blvl)+skill('Elemental Nova'.blvl)+skill('Fire Bolt'.blvl)+skill('Fire Ball'.blvl)+skill('Rain of Fire'.blvl)+skill('Firestorm'.blvl)+skill('Volcano'.blvl)+skill('Molten Focus'.blvl)*2",
      },
      {
        file: 'skills.txt',
        row: 'Cold Synergies',
        column: 'calc2',
        value:
          "skill('Ice Bolt'.blvl)+skill('Glacial Spike'.blvl)+skill('Blizzard'.blvl)+skill('Permafrost'.blvl)+skill('Orb of Winter'.blvl)+skill('Frost Javelin'.lvl)+skill('Freezing Arrow'.blvl)+skill('Monsoon'.blvl)+skill('Raging Gale'.blvl)",
      },
      {
        file: 'skills.txt',
        row: 'Cold Synergies',
        column: 'calc3',
        value:
          "skill('Blades of Ice'.blvl)+skill('Phoenix Strike'.blvl)+skill('Cold Blast'.blvl)+skill('Ice Fangs'.blvl)+skill('Cold Wave'.blvl)+skill('Frozen Blast'.blvl)+skill('Hurricane'.blvl)+skill('Monsoon'.blvl)+skill('Glacial Focus'.blvl)*2",
      },
    ],
    question: 'Q31',
    card: false,
  },
  {
    skill: 'Summon Skeleton King',
    kind: 'dead-synergy',
    quote: 'Skeleton, Magi',
    says: 'Skeleton, Magi: +2% Life per Level',
    gives:
      "calc1 (life) reading Raise Skeletal Mage + Summon Skeleton King's own hard points, while damage, attack rating and defense read Raise Skeleton + Raise Skeletal Mage",
    cells: [
      {
        file: 'skills.txt',
        row: 'Summon Skeleton King',
        column: 'calc1',
        value:
          "(100+lvl*20)*(100+(skill('Raise Skeletal Mage'.blvl)+skill('Summon Skeleton King'.blvl))*par8)/100*(100+stat('passive_summ_life'.accr))/100*(100+200*(skill('Arm of King Leoric Passive'.lvl)>0))/100-100",
      },
      {
        file: 'skills.txt',
        row: 'Summon Skeleton King',
        column: 'DmgSymPerCalc',
        value:
          "(100+(skill('Raise Skeleton'.blvl)+skill('Raise Skeletal Mage'.blvl))*par6)*(100+stat('passive_summ_mastery'.accr))/100*(100+200*(skill('Arm of King Leoric Passive'.lvl)>0))/100-100",
      },
    ],
    question: 'Q05',
  },
  {
    skill: 'Terror',
    kind: 'unit',
    quote: 'yards every 4 levels',
    says: 'Any Other Curse: +1 yards every 4 levels',
    gives: "1 range unit per 4 curse levels in aurarangecalc: 0.67 yard on the ×2/3 scale of the skill's own Radius line",
    cells: [
      {
        file: 'skills.txt',
        row: 'Terror',
        column: 'aurarangecalc',
        value: "(ln12+skill('Attack'.clc1)-blvl)/4",
      },
      {
        file: 'skilldesc.txt',
        row: 'terror',
        column: 'desccalca2',
        value: 'rng*2',
      },
      {
        file: 'skilldesc.txt',
        row: 'terror',
        column: 'desccalcb2',
        value: '3',
      },
    ],
    question: 'Q25',
    card: false,
  },
  {
    skill: 'Confuse',
    kind: 'unit',
    quote: 'yards every 4 levels',
    says: 'Any Other Curse: +1 yards every 4 levels',
    gives: "1 range unit per 4 curse levels in aurarangecalc: 0.67 yard on the ×2/3 scale of the skill's own Radius line",
    cells: [
      {
        file: 'skills.txt',
        row: 'Confuse',
        column: 'aurarangecalc',
        value: "(ln12+skill('Attack'.clc1)-blvl)/4",
      },
      {
        file: 'skilldesc.txt',
        row: 'confuse',
        column: 'desccalca2',
        value: 'rng*2',
      },
      {
        file: 'skilldesc.txt',
        row: 'confuse',
        column: 'desccalcb2',
        value: '3',
      },
    ],
    question: 'Q25',
    card: false,
  },
  {
    skill: 'Iron Golem',
    kind: 'display-formula',
    quote: 'Damage Returned per Element: %d',
    says: 'Damage Returned per Element: 14 (all three golems at 20)',
    gives:
      'pst4 = irongolemthornscontrol in that line, a bit mask of the golems at 20 hard points (2 + 4 + 8); the damage value is passivestat5 (pnma)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'irongolem',
        column: 'dsc2calca1',
        value: 'pst4',
      },
      {
        file: 'skills.txt',
        row: 'Iron Golem',
        column: 'passivestat4',
        value: 'irongolemthornscontrol',
      },
      {
        file: 'skills.txt',
        row: 'Iron Golem',
        column: 'passivecalc4',
        value: "(skill('Clay Golem'.blvl)>19)*2+(skill('Blood Golem'.blvl)>19)*4+(skill('Fire Golem'.blvl)>19)*8",
      },
      {
        file: 'skills.txt',
        row: 'Iron Golem',
        column: 'passivestat5',
        value: 'irongolemthornscontrolvalue',
      },
      {
        file: 'skills.txt',
        row: 'Iron Golem',
        column: 'passivecalc5',
        value: 'pnma',
      },
    ],
    question: 'Q16',
  },
  {
    skill: 'Soul Reaper Mastery',
    kind: 'dead-synergy',
    quote: 'Poison Weapon Bonus Duration: %+d%%',
    says: 'Poison Weapon Bonus Duration: +5% per level',
    gives: 'no ELenSymPerCalc on Poison Weapon; only the item skill Poison Dagger Proc reads Soul Reaper Mastery for its length',
    cells: [
      {
        file: 'skills.txt',
        row: 'Poison Weapon',
        column: 'ELenSymPerCalc',
        value: '',
      },
      {
        file: 'skills.txt',
        row: 'Poison Dagger Proc',
        column: 'ELenSymPerCalc',
        value: "skill('Soul Reaper Mastery'.lvl)*skill('Soul Reaper Mastery'.par7)",
      },
    ],
    question: 'Q34',
    card: false,
  },
  {
    skill: 'Hells Gate',
    kind: 'rule',
    quote: 'Radius: %d yards',
    says: 'Radius: 7 → 9 yards (levels 1 → 20)',
    gives: 'a radius written as 21 + lvl/3 in skilldesc, while no skills.txt or missile column grows with the level (no aurarangecalc)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'hells gate',
        column: 'desccalca3',
        value: '21+lvl/3',
      },
      {
        file: 'skills.txt',
        row: 'Hells Gate',
        column: 'aurarangecalc',
        value: '',
      },
      {
        file: 'missiles.txt',
        row: 'hellsgatenecrobolt',
        column: 'Range',
        value: '22',
      },
    ],
    question: 'Q36',
    card: false,
  },
  {
    skill: 'Bone Wave',
    kind: 'unit',
    quote: 'Radius: %d yards',
    says: 'Radius: 5 yards',
    gives:
      'calc4, the spawn frequency of the teethnecro livecheck missiles (pSrvDoFunc 28, Param1 0 = the frequency from the skill), not a radius; it drops from 5 to 2 once Bone Mastery has any level',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'teeth',
        column: 'dsc2calca1',
        value: 'clc4',
      },
      {
        file: 'skills.txt',
        row: 'Bone Wave',
        column: 'calc4',
        value:
          "(skill('Bone Mastery'.lvl)>0)?((min(1,(stat('weaponmastery'.accr)==12)+(stat('weapon_mastery_wretched_scythe'.accr)>0))*clc6)?1:2):((min(1,(stat('weaponmastery'.accr)==12)+(stat('weapon_mastery_wretched_scythe'.accr)>0))*clc6)?3:5)",
      },
      {
        file: 'missiles.txt',
        row: 'teethnecrodamagelivecheck',
        column: 'pSrvDoFunc',
        value: '28',
      },
      {
        file: 'missiles.txt',
        row: 'teethnecrodamagelivecheck',
        column: 'Param1',
        value: '0',
      },
    ],
    question: 'Q25',
    card: false,
  },
  {
    skill: 'Poison Weapon',
    kind: 'combo-logic',
    quote: 'Affected enemies also have their physical and magic resist reduced',
    says: 'If both Poison Weapon and Bone Armor have 20 levels: … physical and magic resist reduced',
    gives: 'the resist stats (aurastatcalc1 / 2) have no combo gate; only the tooltip lines multiply them by the combo flag calc5',
    cells: [
      {
        file: 'skills.txt',
        row: 'Poison Weapon',
        column: 'aurastatcalc1',
        value: '-10-lvl/3',
      },
      {
        file: 'skills.txt',
        row: 'Poison Weapon',
        column: 'aurastatcalc2',
        value: '-10-lvl/3',
      },
      {
        file: 'skilldesc.txt',
        row: 'poison dagger',
        column: 'desccalca4',
        value: 'clc5*ast1',
      },
      {
        file: 'skills.txt',
        row: 'Poison Weapon',
        column: 'calc5',
        value: "(skill('Poison Weapon'.blvl)+skill('Bone Armor'.blvl))>39",
      },
      {
        file: 'skills.txt',
        row: 'Poison Weapon',
        column: 'calc4',
        value: 'clc5?1:4',
      },
      {
        file: 'missiles.txt',
        row: 'poisondaggernecrolivecheck',
        column: 'pSrvDoFunc',
        value: '28',
      },
      {
        file: 'missiles.txt',
        row: 'poisondaggernecrolivecheck',
        column: 'Param1',
        value: '0',
      },
    ],
    question: 'Q35',
    card: false,
  },
  {
    skill: 'Raise Skeleton',
    kind: 'engine-claim',
    quote: 'Has a 50% chance to deal area of effect damage',
    says: 'Has a 50% chance to deal area of effect damage',
    gives: 'no 50 on the skill, its monster skill (Skeleton Bite) or monprop: perhaps monster AI in the engine',
    cells: [
      {
        file: 'monstats.txt',
        row: 'necroskeleton',
        column: 'Skill1',
        value: 'Skeleton Bite',
      },
      {
        file: 'skills.txt',
        row: 'Skeleton Bite',
        column: 'calc1',
        value: '1+lvl/30',
      },
    ],
    question: 'Q37',
    card: false,
  },
  {
    skill: 'Blessed Hammer',
    kind: 'rule',
    quote: 'One extra hammer per %d levels',
    says: 'One extra hammer per 15 levels',
    gives: 'the tooltip\'s hammer line, calc1 = 1 + lvl/20: one extra hammer per 20 levels ("Up to 1 hammers" until level 19)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'blessed hammer',
        column: 'dsc2calca1',
        value: '15',
      },
      {
        file: 'skills.txt',
        row: 'Blessed Hammer',
        column: 'calc1',
        value: '1+lvl/20',
      },
    ],
    question: 'Q17',
  },
  {
    skill: 'Sanctuary',
    kind: 'stale',
    quote: 'Enemy Magic Resist & Movement Speed',
    says: 'per 1000% Damage to Undead/Demons: Enemy Magic Resist & Movement Speed',
    gives:
      'the new ((lvl*70)+4290)/109 coefficient only for the magic resist (calc1 / calc5); movement speed (aurastatcalc1) still uses lvl + …: −0.5% per 1000% at level 1 instead of −20%',
    cells: [
      {
        file: 'skills.txt',
        row: 'Sanctuary',
        column: 'calc1',
        value:
          "-5-((((lvl*70)+4290)/109+skill('Holy Bolt'.blvl)/2+skill('Fist of the Heavens'.blvl)/2+skill('Blessed Hammer'.blvl)/2)*(stat('item_demondamage_percent'.accr)+stat('item_undeaddamage_percent'.accr)))/2000",
      },
      {
        file: 'skills.txt',
        row: 'Sanctuary',
        column: 'calc5',
        value: "(((lvl*70)+4290)/109+skill('Holy Bolt'.blvl)/2+skill('Fist of the Heavens'.blvl)/2+skill('Blessed Hammer'.blvl)/2)/2",
      },
      {
        file: 'skills.txt',
        row: 'Sanctuary',
        column: 'aurastatcalc1',
        value:
          "-5-((lvl+skill('Holy Bolt'.blvl)/2+skill('Fist of the Heavens'.blvl)/2+skill('Blessed Hammer'.blvl)/2)*(stat('item_demondamage_percent'.accr)+stat('item_undeaddamage_percent'.accr)))/2000",
      },
    ],
    question: 'Q11',
  },
  {
    skill: 'Sanctuary',
    kind: 'synergy-value',
    quote: 'Magic Resist and Movement Speed Coefficient from DU/D per 2 Levels',
    says: 'Holy Bolt: +1% Magic Resist and Movement Speed Coefficient from DU/D per 2 Levels',
    gives: '+1 per 2 levels for the hidden coefficient only; the shown "% per 1000%" (calc5 = coefficient / 2) rises 1 per 4 levels',
    cells: [
      {
        file: 'skills.txt',
        row: 'Sanctuary',
        column: 'calc5',
        value: "(((lvl*70)+4290)/109+skill('Holy Bolt'.blvl)/2+skill('Fist of the Heavens'.blvl)/2+skill('Blessed Hammer'.blvl)/2)/2",
      },
      {
        file: 'skilldesc.txt',
        row: 'sanctuary',
        column: 'dsc3texta2',
        value: 'magicresistcoefficientsynergy',
      },
    ],
    question: 'Q12',
    card: false,
  },
  {
    skill: 'Thorns',
    kind: 'synergy-value',
    quote: 'Physical Damage Coefficient from ATD per 2 Levels',
    says: 'Zeal: +1% Physical Damage Coefficient from ATD per 2 Levels',
    gives: '+1 per 6 synergy levels for the shown "Physical Damage Bonus per 100 ATD Stat" (calc4 = (lvl + synergies/2) / 3)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Thorns',
        column: 'calc4',
        value: "(lvl+skill('Zeal'.blvl)/2+skill('Smite'.blvl)/2+skill('Crucify'.blvl)/2)/3",
      },
      {
        file: 'skills.txt',
        row: 'Thorns',
        column: 'aurastatcalc2',
        value: "stat('item_attackertakesdamage'.accr)*(lvl+skill('Zeal'.blvl)/2+skill('Smite'.blvl)/2+skill('Crucify'.blvl)/2)/300",
      },
    ],
    question: 'Q12',
    card: false,
  },
  {
    skill: 'Prayer',
    kind: 'synergy-value',
    quote: 'Life Healed Every 2 Seconds',
    says: 'Holy Bolt: +5 Life Healed Every 2 Seconds',
    gives: 'par8 × 51 = 255 (≈1 life) per aura tick in aurastatcalc1: +5 per 2 seconds only with a 10-frame tick (perdelay 10)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Prayer',
        column: 'aurastatcalc1',
        value: "edns+(skill('Holy Bolt'.blvl)+skill('Fist of the Heavens'.blvl)+skill('Redemption'.blvl))*par8*51",
      },
      {
        file: 'skills.txt',
        row: 'Prayer',
        column: 'Param8',
        value: '5',
      },
      {
        file: 'skills.txt',
        row: 'Prayer',
        column: 'perdelay',
        value: '10',
      },
    ],
    question: 'Q40',
    card: false,
  },
  {
    skill: 'Trinity',
    kind: 'combo-logic',
    quote: 'Trinity has a 10% chance to release double the amount of holy bolts',
    says: 'Trinity has a 10% chance to release double the amount of holy bolts',
    gives:
      'one bolt more, not double: the combo subtracts 1 from the bolt interval (calc4 = max(2, 6 − lvl/12) − clc5), 3 → 4 bolts at levels 1–11, 4 → 5 at 20; double only at the level-48+ floor',
    cells: [
      {
        file: 'skills.txt',
        row: 'Trinity',
        column: 'calc4',
        value: 'max(2,6-lvl/12)-clc5',
      },
      {
        file: 'skills.txt',
        row: 'Trinity',
        column: 'calc5',
        value: "((skill('Trinity'.blvl)+skill('Holy Armor'.blvl))>39)*(stat('randomgenerator'.accr)>900)",
      },
    ],
    question: 'Q41',
    card: false,
  },
  {
    skill: 'Vengeance',
    kind: 'rule',
    quote: 'Release an additional nova for every 25% missing life',
    says: 'Release an additional nova for every 25% missing life',
    gives: '6 / 3 / 4 / 5 novas as life drops below 75 / 50 / 25% (calc4 = 6 − 3·A + B + C), not one more per 25% missing',
    cells: [
      {
        file: 'skills.txt',
        row: 'Vengeance',
        column: 'calc4',
        value:
          "6-3*(200*(stat('hitpoints'.accr)/256)<(150+51*clc5)*(stat('maxhp'.accr)/256))+(200*(stat('hitpoints'.accr)/256)<(100+51*clc5)*(stat('maxhp'.accr)/256))+(200*(stat('hitpoints'.accr)/256)<(50+51*clc5)*(stat('maxhp'.accr)/256))",
      },
    ],
    question: 'Q42',
    card: false,
  },
  {
    skill: 'Judgement',
    kind: 'combo-logic',
    quote: 'Judgement lowers the elemental resists of affected enemies for 6 seconds',
    says: 'Judgement lowers the elemental resists of affected enemies for 6 seconds',
    gives: 'the resist stats (aurastatcalc1..3) have no combo gate; only the tooltip line multiplies them by the combo flag calc5',
    cells: [
      {
        file: 'skills.txt',
        row: 'Judgement',
        column: 'aurastatcalc1',
        value: '-20-lvl/2',
      },
      {
        file: 'skilldesc.txt',
        row: 'judgement',
        column: 'desccalca3',
        value: 'ast1*clc5',
      },
      {
        file: 'skills.txt',
        row: 'Judgement',
        column: 'calc5',
        value: "((skill('Judgement'.blvl)+skill('Conviction'.blvl))>39)",
      },
      {
        file: 'skills.txt',
        row: 'Judgement',
        column: 'calc4',
        value: 'max(1,(5-clc5*3-clc3*2))',
      },
      {
        file: 'missiles.txt',
        row: 'judgementlivecheck',
        column: 'pSrvDoFunc',
        value: '28',
      },
      {
        file: 'missiles.txt',
        row: 'judgementlivecheck',
        column: 'Param1',
        value: '0',
      },
    ],
    question: 'Q35',
    card: false,
  },
  {
    skill: 'Holy Freeze',
    kind: 'engine-claim',
    quote: 'aura freezes nearby monsters',
    says: 'when active, aura freezes nearby monsters',
    gives: 'a slow (velocitypercent / attackrate / other_animrate −ln34) and cold damage, but no freeze stat',
    cells: [
      {
        file: 'skills.txt',
        row: 'Holy Freeze',
        column: 'aurastat1',
        value: 'velocitypercent',
      },
      {
        file: 'skills.txt',
        row: 'Holy Freeze',
        column: 'aurastatcalc1',
        value: '-ln34',
      },
    ],
    question: 'Q43',
    card: false,
  },
  {
    skill: 'Blessed Aim',
    kind: 'engine-claim',
    quote: 'and total attack speed for you and and your party',
    says: 'increases the crushing blow chance and total attack speed',
    gives: 'attackrate, which the aura\'s own line calls "Base Attack Speed", not total attack speed',
    cells: [
      {
        file: 'skills.txt',
        row: 'Blessed Aim',
        column: 'aurastat2',
        value: 'attackrate',
      },
      {
        file: 'skilldesc.txt',
        row: 'blessed aim',
        column: 'desctexta2',
        value: 'baseattackspeed',
      },
    ],
    question: 'Q43',
    card: false,
  },
  {
    skill: 'Hatchet Flurry',
    kind: 'rule',
    quote: 'One additional main axe every 15 levels',
    says: 'One additional main axe every 15 levels',
    gives: 'one main axe per 10 levels: the axe count is 2 + lvl/10 (calc1 / calc3), as the Phantom Hatchets line says',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'hatchet flurry',
        column: 'dsc2texta2',
        value: 'whirlwindaxeincrease',
      },
      {
        file: 'skills.txt',
        row: 'Hatchet Flurry',
        column: 'calc1',
        value: "2+lvl/10+skill('Phantom Hatchets'.blvl)/10+(skill('Lumberjack Passive'.lvl)>0)*2",
      },
    ],
    question: 'Q17',
  },
  {
    skill: 'Hatchet Flurry',
    kind: 'no-op',
    quote: '%d Axes',
    says: "N Axes (2 more than the formula's base)",
    gives:
      "calc1 / calc3 read skill('Lumberjack Passive'.lvl), which names no skills.txt row: the game reads row 0 (Attack, level 1), so (…>0)*2 always adds 2 axes",
    cells: [
      {
        file: 'skills.txt',
        row: 'Hatchet Flurry',
        column: 'calc1',
        value: "2+lvl/10+skill('Phantom Hatchets'.blvl)/10+(skill('Lumberjack Passive'.lvl)>0)*2",
      },
      {
        file: 'skills.txt',
        row: 'Hatchet Flurry',
        column: 'calc3',
        value: "2+lvl/10+skill('Phantom Hatchets'.blvl)/10+(skill('Lumberjack Passive'.lvl)>0)*2",
      },
    ],
    question: 'Q85',
    card: false,
  },
  {
    skill: 'Leap',
    kind: 'stale',
    quote: 'Receives Bonuses From:',
    says: 'Leap Attack Receives Bonuses From:',
    gives: "Leap Attack's name in the header of Leap's own tooltip (dsc3textb1 = skillname143; Leap is skillname132)",
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'leap',
        column: 'dsc3textb1',
        value: 'skillname143',
      },
    ],
    question: 'Q44',
  },
  {
    skill: 'Whirlwind',
    kind: 'engine-claim',
    quote: "Increase the area of effect of Whirlwind's splash damage by 50%",
    says: "Increase the area of effect of Whirlwind's splash damage by 50%",
    gives: 'no formula that reads Whirlwind and Vigor of the Ancients together, and no splash setting in the d2rloader whirlwind config',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'whirlwind',
        column: 'dsc3texta6',
        value: 'whirlwindaoesynergy',
      },
    ],
    question: 'Q45',
    card: false,
  },
  {
    skill: 'Warpath',
    kind: 'engine-claim',
    quote: 'chance to spawn 4 twisters',
    says: 'grants you a chance to spawn 4 twisters',
    gives: 'only the spawn chance in the data (calc1 = 100 + 4·lvl, /10 %), no twister count',
    cells: [
      {
        file: 'skills.txt',
        row: 'Warpath',
        column: 'calc1',
        value: '100+lvl*4',
      },
    ],
    question: 'Q46',
    card: false,
  },
  {
    skill: 'War Cry',
    kind: 'synergy-value',
    quote: 'Additional War Cry Nova per 20 Levels',
    says: 'Wrath / Shout of the Ancients: +1 Additional War Cry Nova per 20 Levels',
    gives:
      'exactly-20-hard-point switches that lower calc4 5 → 3 → 2; by analogy with Overwhelm (30/calc4) calc4 is an interval, giving 6 → 10 → 15 novas, not +1 / +2',
    cells: [
      {
        file: 'skills.txt',
        row: 'War Cry',
        column: 'calc4',
        value: "((skill('Shout of the Ancients'.blvl)==20)+(skill('Wrath of the Ancients'.blvl)==20)==2)?2:clc5",
      },
      {
        file: 'skills.txt',
        row: 'War Cry',
        column: 'calc5',
        value: "((skill('Shout of the Ancients'.blvl)==20)+(skill('Wrath of the Ancients'.blvl)==20)==1)?3:5",
      },
    ],
    question: 'Q47',
    card: false,
  },
  {
    skill: 'Leap Attack',
    kind: 'synergy-value',
    quote: 'Enemies Get Hit 1 More Time per %d Levels',
    says: 'Combat Mastery / Strength of the Ancients: Enemies Get Hit 1 More Time per 20 Levels',
    gives: 'exactly-20 switches that move calc4 7 → 4 → 3 → 2 (an interval, not a +1 hit count); no line shows the hits',
    cells: [
      {
        file: 'skills.txt',
        row: 'Leap Attack',
        column: 'calc4',
        value: '(clc5==0)?7:((clc5==1)?4:((clc5==2)?3:2))',
      },
      {
        file: 'skills.txt',
        row: 'Leap Attack',
        column: 'calc5',
        value: "(skill('Leap Attack Enhancement'.lvl)>0)+(skill('Combat Mastery'.blvl)==20)+(skill('Strength of the Ancients'.blvl)==20)",
      },
    ],
    question: 'Q47',
    card: false,
  },
  {
    skill: 'Blade Warp',
    kind: 'dead-synergy',
    quote: 'Enemies Get Hit 1 More Time per %d Levels',
    says: 'Echoing Strike / Eldritch Mastery: Enemies Get Hit 1 More Time per 20 Levels',
    gives:
      'calc4 (5 − 2·(Echoing Strike > 19) − 2·(Eldritch Mastery > 19) + …) is read by no skills.txt or missiles.txt formula, and it tests 20 hard points, not "per 20 levels"',
    cells: [
      {
        file: 'skills.txt',
        row: 'Blade Warp',
        column: 'calc4',
        value:
          "5-2*(skill('Echoing Strike'.blvl)>19)-2*(skill('Eldritch Mastery'.blvl)>19)+(skill('Echoing Strike'.blvl)>19)*(skill('Eldritch Mastery'.blvl)>19)",
      },
    ],
    question: 'Q47',
    card: false,
  },
  {
    skill: 'Frenzy',
    kind: 'display-formula',
    says: 'Mana Cost: 2 at level 1 (+0.5 per level)',
    gives: 'usmc × 2 in the Mana Cost line, while the 3.3 patch note says 1 + 0.25 per level (mana 4, lvlmana 1, manashift 6)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'frenzy',
        column: 'dsc2calca2',
        value: 'usmc*2',
      },
      {
        file: 'skills.txt',
        row: 'Frenzy',
        column: 'mana',
        value: '4',
      },
      {
        file: 'skills.txt',
        row: 'Frenzy',
        column: 'lvlmana',
        value: '1',
      },
      {
        file: 'skills.txt',
        row: 'Frenzy',
        column: 'manashift',
        value: '6',
      },
    ],
    question: 'Q48',
    card: false,
  },
  {
    skill: 'Combat Mastery',
    kind: 'weapon',
    quote: 'improves your general fighting skills',
    says: 'passive - improves your general fighting skills',
    gives: 'itypea1 = mele on a passive (no passiveitype), and aura = 1 with passive = 1: may be off with throwing weapons or bows',
    cells: [
      {
        file: 'skills.txt',
        row: 'Combat Mastery',
        column: 'itypea1',
        value: 'mele',
      },
      {
        file: 'skills.txt',
        row: 'Combat Mastery',
        column: 'aura',
        value: '1',
      },
      {
        file: 'skills.txt',
        row: 'Combat Mastery',
        column: 'passive',
        value: '1',
      },
    ],
    question: 'Q49',
    card: false,
  },
  {
    skill: 'Warpath',
    kind: 'weapon',
    quote: 'passive - grants you a chance to spawn 4 twisters while',
    says: 'passive (no weapon named)',
    gives: 'itypea1 = 1hsw (one-handed melee weapon) on a passive',
    cells: [
      {
        file: 'skills.txt',
        row: 'Warpath',
        column: 'itypea1',
        value: '1hsw',
      },
    ],
    question: 'Q49',
    card: false,
  },
  {
    skill: 'Hurricane',
    kind: 'rule',
    quote: '+0.6 Yard per 3 Base Points',
    says: '+0.6 Yard per 3 Base Points',
    gives: '+1 range unit (0.67 yard) per 4 levels of any kind (+skills count) in aurarangecalc = Param5 + lvl/4, not per 3 base points',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'hurricane',
        column: 'dsc2texta2',
        value: 'StrSkill245',
      },
      {
        file: 'skills.txt',
        row: 'Hurricane',
        column: 'aurarangecalc',
        value: 'par5+lvl/4',
      },
      {
        file: 'skills.txt',
        row: 'Hurricane',
        column: 'Param5',
        value: '8',
      },
    ],
    question: 'Q17',
  },
  {
    skill: 'Lycanthropy',
    kind: 'engine-claim',
    quote: 'while in any shapeshifting form',
    says: 'improves various stats while in any shapeshifting form',
    gives: 'a Defense bonus as a plain passive stat (passivestat1 skill_armor_percent) with no form gate: it may apply in human form too',
    cells: [
      {
        file: 'skills.txt',
        row: 'Lycanthropy',
        column: 'passivestat1',
        value: 'skill_armor_percent',
      },
      {
        file: 'skills.txt',
        row: 'Lycanthropy',
        column: 'passivecalc1',
        value: '6*lvl*(100+blvl*3)/100',
      },
      {
        file: 'skills.txt',
        row: 'Lycanthropy',
        column: 'passiveitype',
        value: '',
      },
    ],
    question: 'Q51',
    card: false,
  },
  {
    skill: 'Werebear',
    kind: 'synergy-value',
    quote: '%s: %+d%% Base Run/Walk Speed',
    says: 'Werewolf: +1% Base Run/Walk Speed',
    gives: '+1% per Werewolf hard point (aurastatcalc6 = Werewolf blvl × par7), +20% at 20; the text has no "per Level"',
    cells: [
      {
        file: 'skills.txt',
        row: 'Werebear',
        column: 'aurastatcalc6',
        value: "skill('Werewolf'.blvl)*par7",
      },
      {
        file: 'skills.txt',
        row: 'Werebear',
        column: 'Param7',
        value: '1',
      },
    ],
    question: 'Q52',
    card: false,
  },
  {
    skill: 'Shock Wave',
    kind: 'combo-logic',
    quote: 'You have a 20% chance to deal 4 times more damage against the main target',
    says: 'You have a 20% chance to deal 4 times more damage against the main target',
    gives: 'the 20% roll (randomgenerator > 800), but no 4 in any column: calc4 switches 7 → 1',
    cells: [
      {
        file: 'skills.txt',
        row: 'Shock Wave',
        column: 'calc4',
        value: "(((skill('Shock Wave'.blvl)+skill('Werebear'.blvl))>39)*(stat('randomgenerator'.accr)>800))?1:7",
      },
    ],
    question: 'Q53',
    card: false,
  },
  {
    skill: 'Feral Rage',
    kind: 'display-formula',
    quote: 'Up to +%d%% Physical Damage',
    says: 'Up to +N% Physical Damage',
    gives: 'line function 74 on descline6 with its formula in desccalcb6 and no desccalca6: the game prints 0 (hidden here)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'feral rage',
        column: 'descline6',
        value: '74',
      },
      {
        file: 'skilldesc.txt',
        row: 'feral rage',
        column: 'desccalca6',
        value: '',
      },
      {
        file: 'skilldesc.txt',
        row: 'feral rage',
        column: 'desccalcb6',
        value: 'par2*clc2*clc3',
      },
    ],
    question: 'Q84',
    card: false,
  },
  {
    skill: 'Maul',
    kind: 'display-formula',
    quote: 'Up to %d%% Life Steal',
    says: 'Up to N% Life Steal / Up To N% Base Run/Walk Speed',
    gives: 'line function 74 on desclines 5 and 6 with their formulas in desccalcb and no desccalca: the game prints 0 (hidden here)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'maul',
        column: 'descline5',
        value: '74',
      },
      {
        file: 'skilldesc.txt',
        row: 'maul',
        column: 'desccalca5',
        value: '',
      },
      {
        file: 'skilldesc.txt',
        row: 'maul',
        column: 'desccalcb5',
        value: 'par2*clc2*clc3',
      },
      {
        file: 'skilldesc.txt',
        row: 'maul',
        column: 'desccalcb6',
        value: 'par2*clc2*clc3',
      },
    ],
    question: 'Q84',
    card: false,
  },
  {
    skill: 'Blade Nova',
    kind: 'combo-logic',
    quote: 'Blade Nova duration is reduced to 1 second, but bonuses are doubled',
    says: 'If both Blade Nova and Any Finishing Move have 20 levels: duration reduced to 1 second, but bonuses are doubled',
    gives:
      'a condition that fires with Dragon Tail or Iaigiri alone (calc4 = ((Dragon Tail==20)+(Iaigiri==20)+(Dragon Talon==20)*(Blade Nova==20))>0), and the doubling (1+clc5) from calc5, the Blade Nova + Dragon Blade combo',
    cells: [
      {
        file: 'skills.txt',
        row: 'Blade Nova',
        column: 'calc4',
        value:
          "((skill('Dragon Tail'.blvl)==20)+(skill('Iaigiri'.blvl)==20)+(skill('Dragon Talon'.blvl)==20)*(skill('Blade Nova'.blvl)==20))>0",
      },
      {
        file: 'skills.txt',
        row: 'Blade Nova',
        column: 'calc5',
        value: "(skill('Blade Nova'.blvl)+skill('Dragon Blade'.blvl))>39",
      },
      {
        file: 'skills.txt',
        row: 'Blade Nova',
        column: 'aurastatcalc1',
        value:
          "(stat('blade_nova_max_res'.accr)>0)?(((1+clc5)*(10+lvl/2+skill('Iaigiri'.blvl)/2)*(stat('blade_nova_max_res'.accr)+10))/10):((1+clc5)*(10+lvl/2+skill('Iaigiri'.blvl)/2))",
      },
    ],
    question: 'Q08',
  },
  {
    skill: 'Shuriken Trap',
    kind: 'stale',
    quote: 'Receives Bonuses From:',
    says: 'Ricochet Receives Bonuses From:',
    gives: "Ricochet's name in the header of Shuriken Trap's tooltip (dsc3textb1 = Skillname393)",
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'shuriken trap',
        column: 'dsc3textb1',
        value: 'Skillname393',
      },
    ],
    question: 'Q44',
  },
  {
    skill: 'Shuriken Trap',
    kind: 'stale',
    quote: 'The trap releases an additional wave of shurikens',
    says: 'The trap releases an additional wave of shurikens',
    gives:
      'a combo that changes 16/clc4, which the tooltip labels "Max shurikens"; "Shuriken waves" is calc1 = 5 + lvl/2 and does not read the combo',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'shuriken trap',
        column: 'desctexta4',
        value: 'shurikentrapshurikens',
      },
      {
        file: 'skilldesc.txt',
        row: 'shuriken trap',
        column: 'desccalca4',
        value: '16/clc4',
      },
      {
        file: 'skilldesc.txt',
        row: 'shuriken trap',
        column: 'desccalcb4',
        value: 'clc1',
      },
      {
        file: 'skills.txt',
        row: 'Shuriken Trap',
        column: 'calc4',
        value: '(clc2<=3)?(12-3*clc3):(8-clc3)',
      },
    ],
    question: 'Q54',
  },
  {
    skill: 'Command Mastery',
    kind: 'display-formula',
    quote: 'Total Damage for Shadows: %+d%%',
    says: 'Total Damage for Shadows: +16% (level 1)',
    gives:
      '(100 + Command Mastery + 14)% on the shadows (15 at level 1, 34 at 20) and passive_summ_mastery = ln12 (10 + 2 per level) from Command Mastery; the line (15 + lvl) shows neither',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'wake of fire sentry',
        column: 'desccalca1',
        value: '15+lvl',
      },
      {
        file: 'skills.txt',
        row: 'Shadow Warrior',
        column: 'aurastatcalc4',
        value: "lvl*5*(100+stat('passive_summ_mastery'.accr))*(100+skill('Command Mastery'.lvl)+(skill('Command Mastery'.lvl)>0)*14)/10000",
      },
      {
        file: 'skills.txt',
        row: 'Command Mastery',
        column: 'passivestat1',
        value: 'passive_summ_mastery',
      },
      {
        file: 'skills.txt',
        row: 'Command Mastery',
        column: 'passivecalc1',
        value: 'ln12',
      },
    ],
    question: 'Q55',
    card: false,
  },
  {
    skill: 'Weapon Block',
    kind: 'stale',
    quote: 'provies a chance to block when',
    says: 'provies a chance to block when',
    gives: 'a typo in the description ("provies")',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'weapon block',
        column: 'str long',
        value: 'Skillld264',
      },
    ],
    question: 'Q56',
    card: false,
  },
  {
    skill: 'Shock Web',
    kind: 'synergy-value',
    quote: 'Spikes: %d',
    says: 'Cold Blast: +6% Lightning Damage per Level (only)',
    gives:
      "a Spikes line that adds Cold Blast blvl/3 spikes (16 → 22 at 20), while the skill's own count prgcalc1 = par1 + lvl/par2 does not read Cold Blast",
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'shock field',
        column: 'desccalca3',
        value: "par1+lvl/par2+skill('Cold Blast'.blvl)/3",
      },
      {
        file: 'skills.txt',
        row: 'Shock Web',
        column: 'Param1',
        value: '10',
      },
      {
        file: 'skills.txt',
        row: 'Shock Web',
        column: 'Param2',
        value: '3',
      },
      {
        file: 'skills.txt',
        row: 'Shock Web',
        column: 'prgcalc1',
        value: 'par1+lvl/par2',
      },
    ],
    question: 'Q57',
    card: false,
  },
  {
    skill: 'Shock Web',
    kind: 'unit',
    quote: 'yards every 4 levels',
    says: 'Death Sentry: +1 yards every 4 levels',
    gives: '+1 range unit (0.67 yard on the ×2/3 scale) per 4 levels in aurarangecalc = 4 + Death Sentry blvl/4',
    cells: [
      {
        file: 'skills.txt',
        row: 'Shock Web',
        column: 'aurarangecalc',
        value: "4+skill('Death Sentry'.blvl)/4",
      },
      {
        file: 'skilldesc.txt',
        row: 'shock field',
        column: 'dsc3calca3',
        value: '1',
      },
    ],
    question: 'Q25',
    card: false,
  },
  {
    skill: 'Death Sentry',
    kind: 'display-formula',
    quote: 'Corpse Explosion Damage: %d-%d%% of corpse Life as Fire',
    says: 'Corpse Explosion Damage: N-M% of corpse Life as Fire',
    gives:
      "a cap of 1000 on the skill's calc1 / calc2 and of 400 on the monster skill that explodes (mon death sentry): they differ only with high fire mastery",
    cells: [
      {
        file: 'skills.txt',
        row: 'Death Sentry',
        column: 'calc1',
        value: "min(((40+lvl/2)*(100+stat('passive_fire_mastery'.accr))/100),1000)",
      },
      {
        file: 'skills.txt',
        row: 'mon death sentry',
        column: 'calc1',
        value: "min(((par1+lvl/2)*(100+stat('passive_fire_mastery'.accr))/100),400)",
      },
    ],
    question: 'Q58',
  },
  {
    skill: 'Shadow Warrior',
    kind: 'engine-claim',
    quote: 'Can spawn with auras at equipment level 85 and above',
    says: 'Can spawn with auras at equipment level 85 and above',
    gives: 'no column that holds the auras or the 85 (srvdofunc 119; calc2 = 30 + 2·lvl/3 is only the equipment level)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Shadow Warrior',
        column: 'srvdofunc',
        value: '119',
      },
      {
        file: 'skills.txt',
        row: 'Shadow Warrior',
        column: 'calc2',
        value: '30+2*lvl/3',
      },
    ],
    question: 'Q38',
    card: false,
  },
  {
    skill: 'Shadow Master',
    kind: 'engine-claim',
    quote: 'Can spawn with auras at equipment level 85 and above',
    says: 'Can spawn with auras at equipment level 85 and above',
    gives: 'no column that holds the auras or the 85 (srvdofunc 119; calc2 = 30 + 2·lvl/3 is only the equipment level)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Shadow Master',
        column: 'srvdofunc',
        value: '119',
      },
      {
        file: 'skills.txt',
        row: 'Shadow Master',
        column: 'calc2',
        value: '30+2*lvl/3',
      },
    ],
    question: 'Q38',
    card: false,
  },
  {
    skill: 'Enhanced Entropy',
    kind: 'unit',
    quote: 'Bonus Abyss Radius: +%d Yards',
    says: 'Bonus Abyss Radius: +N Yards / Miasma Radius: N Yards (lvl/4)',
    gives: 'range units shown as yards: the Abyss radius gains lvl/4 units ×2 (Abyss clc4), the Miasma cloud lvl/4 units',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'enhanced entropy',
        column: 'desccalca1',
        value: 'lvl',
      },
      {
        file: 'skilldesc.txt',
        row: 'enhanced entropy',
        column: 'desccalcb1',
        value: '4',
      },
      {
        file: 'missiles.txt',
        row: 'abysscenter',
        column: 'Radius',
        value: "(par3+skill('Enhanced Entropy'.lvl)/4)*skill('Abyss'.clc4)",
      },
      {
        file: 'missiles.txt',
        row: 'miasmaboltcloud',
        column: 'Radius',
        value: "2+skill('Enhanced Entropy'.lvl)/4",
      },
    ],
    question: 'Q25',
    card: false,
  },
  {
    skill: 'Bind Demon',
    kind: 'rule',
    quote: 'Bound demons gain Extra Strong',
    says: 'Bound demons gain Extra Strong / Extra Fast / Aura Enchanted (from level 1)',
    gives: 'calc2..4 give them at skill levels 5 / 10 / 15 ((lvl >= 5)?5:0, …); the aura line uses lvl/20',
    cells: [
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'calc2',
        value: '(lvl >= 5)?5:0',
      },
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'calc3',
        value: '(lvl >= 10)?6:0',
      },
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'calc4',
        value: '(lvl >= 15)?30:0',
      },
      {
        file: 'skilldesc.txt',
        row: 'bind demon',
        column: 'dsc2calca4',
        value: 'lvl/20',
      },
    ],
    question: 'Q60',
    card: false,
  },
  {
    skill: 'Bind Demon',
    kind: 'engine-claim',
    quote: 'Target must be below 50% life to be bindable',
    says: 'Target must be below 50% life to be bindable',
    gives:
      'no 50 in any column (Params 25, 25, 100, 40, 8; srvdofunc 158); the description says "an injured demon", while the skill is named Bind Monster and 3.2.10 lets it bind non-demons',
    cells: [
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'srvdofunc',
        value: '158',
      },
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'Param5',
        value: '40',
      },
    ],
    question: 'Q61',
    card: false,
  },
  {
    skill: 'Bind Demon',
    kind: 'stale',
    quote: 'Reduced damage by \\~50%',
    quoteFile: 'patchnotes/3.3.04.md',
    says: 'Bind Monster - Reduced damage by ~50% (patch note 3.3.04)',
    gives: 'max and spell damage −33% (passivecalc10 /10 → /15, passivecalc11 /50 → /75) and min damage (passivecalc9 /20) unchanged',
    cells: [
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'passivecalc9',
        value: "ln43*ln43/20*(100+stat('passive_summ_mastery'.accr))/100",
      },
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'passivecalc10',
        value: "ln43*ln43/15*(100+stat('passive_summ_mastery'.accr))/100",
      },
      {
        file: 'skills.txt',
        row: 'Bind Demon',
        column: 'passivecalc11',
        value: "ln43*ln43/75*(100+stat('passive_summ_mastery'.accr))/100",
      },
    ],
    question: 'Q62',
    card: false,
  },
  {
    skill: 'Summon Goatman',
    kind: 'rule',
    quote: 'Uses Cleave and Frenzy. Gains Berserk at level 10',
    says: 'Uses Cleave and Frenzy. Gains Berserk at level 10',
    gives: 'Frenzy Goat only from skill level 5 (sumsk3calc = (lvl<5)?0:(lvl/2)); Berserk at 10 matches',
    cells: [
      {
        file: 'skills.txt',
        row: 'Summon Goatman',
        column: 'sumskill3',
        value: 'Frenzy Goat',
      },
      {
        file: 'skills.txt',
        row: 'Summon Goatman',
        column: 'sumsk3calc',
        value: '(lvl<5)?0:(lvl/2)',
      },
      {
        file: 'skills.txt',
        row: 'Summon Goatman',
        column: 'sumsk1calc',
        value: '(lvl<10)?0:(lvl/2)',
      },
      {
        file: 'monstats.txt',
        row: 'wargoatman',
        column: 'Skill1',
        value: 'Frenzy Goat',
      },
      {
        file: 'monstats.txt',
        row: 'wargoatman',
        column: 'Skill3',
        value: 'Berserk Goat',
      },
    ],
    question: 'Q63',
    card: false,
  },
  {
    skill: 'Sigil Lethargy',
    kind: 'display-formula',
    quote: 'Enemy Total Defense up to: %+d%%',
    says: 'Enemy Total Defense up to: -20% (level 20)',
    gives:
      '−19% at level 20 (aurastatcalc2 = −5 − control/20, the control at most (9+lvl)×10), one point less than the line at every even level',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'sigil lethargy',
        column: 'desccalca5',
        value: '-10-lvl/2',
      },
      {
        file: 'skills.txt',
        row: 'Sigil Lethargy',
        column: 'aurastatcalc2',
        value: "-5-stat('sigillethargyskillcontrol'.accr)/20",
      },
      {
        file: 'skills.txt',
        row: 'Sigil Lethargy',
        column: 'aurastatcalc1',
        value: "min(((9+lvl)*10),(stat('sigillethargyskillcontrol'.accr)+2))",
      },
    ],
    question: 'Q64',
  },
  {
    skill: 'Echoing Strike',
    kind: 'weapon',
    quote: 'Create echoes of your melee weapon',
    says: 'Create echoes of your melee weapon',
    gives: 'itypea1 = weap with requiresweapon: any weapon, bows included; Cleave is the one with mele',
    cells: [
      {
        file: 'skills.txt',
        row: 'Echoing Strike',
        column: 'itypea1',
        value: 'weap',
      },
      {
        file: 'skills.txt',
        row: 'Cleave',
        column: 'itypea1',
        value: 'mele',
      },
    ],
    question: 'Q66',
  },
  {
    skill: 'Flame Wave',
    kind: 'unit',
    quote: 'Width: %d yards',
    says: 'Width: 7 yards … 15 yards',
    gives: 'the line prints clc1×2 + 1, a count of fire columns, not a distance',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'flame wave',
        column: 'desccalca2',
        value: 'clc1*2+1',
      },
      {
        file: 'skills.txt',
        row: 'Flame Wave',
        column: 'calc1',
        value: 'min(10,(3+lvl/5))*(1+clc3)*(1+clc4)',
      },
    ],
    question: 'Q67',
    card: false,
  },
  {
    skill: 'Iron Salvo',
    kind: 'display-formula',
    quote: '%d%% Weapon Damage',
    says: '50% Weapon Damage',
    gives: 'SrcDam 128 (100%); the ironsalvo / ironsalvobolt missiles have no damage share of their own',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'iron salvo',
        column: 'dsc2calca1',
        value: '50',
      },
      {
        file: 'skills.txt',
        row: 'Iron Salvo',
        column: 'SrcDam',
        value: '128',
      },
    ],
    question: 'Q68',
    card: false,
  },
  {
    skill: 'Fire Enhanced Fury',
    kind: 'rule',
    quote: 'One extra hit per %d levels',
    says: 'One extra hit per 15 levels',
    gives:
      'the skill\'s own "%d hits" line, calc1 = 3 + lvl/5 + Feral Rage blvl/10: one extra hit per 5 levels; Primal Savagery is read only by ToHitCalc',
    cells: [
      {
        file: 'skills.txt',
        row: 'Fire Enhanced Fury',
        column: 'calc1',
        value: "3+lvl/5+skill('Feral Rage'.blvl)/10",
      },
      {
        file: 'skilldesc.txt',
        row: 'fire enhanced fury',
        column: 'dsc2calca3',
        value: '15',
      },
    ],
    question: 'Q69',
  },
  {
    skill: 'Blink Strike',
    kind: 'rule',
    quote: 'Extra hit every 10 levels, up to level 40',
    says: 'Extra hit every 10 levels, up to level 40',
    gives:
      "the tooltip's hits line, 9/clc4 + 1 with calc4 = max(1, 5 − lvl/10): 2 / 3 / 4 / 5 hits at levels 1 / 10 / 20 / 30, then 10 at 40+",
    cells: [
      {
        file: 'skills.txt',
        row: 'Blink Strike',
        column: 'calc4',
        value: 'max(1,5-lvl/10)',
      },
    ],
    question: 'Q70',
  },
  {
    skill: 'Permafrost Storm',
    kind: 'rule',
    quote: 'One additional branch every 25 levels',
    says: 'One additional branch every 25 levels',
    gives: "the tooltip's branch line, 8/clc4 with calc4 = max(1, 8/(1+lvl/7)): 1 branch at levels 1–6, 2 at 7–13, 4 at 14–27, 8 from 28",
    cells: [
      {
        file: 'skills.txt',
        row: 'Permafrost Storm',
        column: 'calc4',
        value: 'max(1,8/(1+lvl/7))',
      },
    ],
    question: 'Q71',
  },
  {
    skill: 'Maelstrom Cascade Proc',
    kind: 'display-formula',
    quote: 'up to a maximum of 12 javelins per second',
    says: 'up to a maximum of 12 javelins per second',
    gives: '25 in the proc\'s "Javelins per Second" line (25/clc1 with the proc row\'s calc1 = 1); the class row uses max(2, 15 − clc2)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Maelstrom Cascade Proc',
        column: 'calc1',
        value: '1',
      },
      {
        file: 'skills.txt',
        row: 'Maelstrom Cascade',
        column: 'calc1',
        value: 'max(2,15-clc2)',
      },
    ],
    question: 'Q72',
  },
  {
    skill: 'Energy Shield Aura',
    kind: 'rule',
    quote: 'down to a minimum of 20%',
    says: 'down to a minimum of 20%',
    gives:
      "a floor of 25% (the aura row's calc5 = max(25, 75 − clc4/10); the class skill: 20 / 70), and 0 bonus mana (Param3 / Param4 blank)",
    cells: [
      {
        file: 'skills.txt',
        row: 'Energy Shield Aura',
        column: 'calc5',
        value: 'max(25,(75-clc4/10))',
      },
      {
        file: 'skills.txt',
        row: 'Energy Shield',
        column: 'calc5',
        value: 'max(20,(70-clc4/10))',
      },
      {
        file: 'skills.txt',
        row: 'Energy Shield Aura',
        column: 'Param3',
        value: '',
      },
      {
        file: 'skills.txt',
        row: 'Energy Shield Aura',
        column: 'Param4',
        value: '',
      },
    ],
    question: 'Q73',
  },
  {
    skill: 'Eagle Eye Aura',
    kind: 'dead-synergy',
    quote: 'greatly increase damage',
    says: 'greatly increase damage',
    gives:
      '0 damage and crushing blow: Param1–4 are blank on the aura row (the class skill: 180 / 10 / 5 / 1), so only the attack speed penalty applies',
    cells: [
      {
        file: 'skills.txt',
        row: 'Eagle Eye Aura',
        column: 'Param1',
        value: '',
      },
      {
        file: 'skills.txt',
        row: 'Eagle Eye Aura',
        column: 'Param2',
        value: '',
      },
      {
        file: 'skills.txt',
        row: 'Eagle Eye',
        column: 'Param1',
        value: '180',
      },
    ],
    question: 'Q74',
    card: false,
  },
  {
    skill: 'Elemental Surge',
    kind: 'display-formula',
    quote: 'Cold Damage: %d-%d',
    says: 'Cold Damage: N-M',
    gives: 'StrSkill6 "Cold Damage" for the line, while EType is not cold',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'elemental surge',
        column: 'desctexta2',
        value: 'StrSkill6',
      },
      {
        file: 'skills.txt',
        row: 'Elemental Surge',
        column: 'EType',
        value: 'fire',
      },
    ],
    question: 'Q75',
  },
  {
    skill: 'Word of God',
    kind: 'display-formula',
    quote: 'Cold Damage: %d-%d',
    says: 'Cold Damage: N-M',
    gives: 'StrSkill6 "Cold Damage" for the line, while EType is not cold',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'word of god',
        column: 'desctexta2',
        value: 'StrSkill6',
      },
      {
        file: 'skills.txt',
        row: 'Word of God',
        column: 'EType',
        value: 'mag',
      },
    ],
    question: 'Q75',
  },
  {
    skill: 'Mythical Decrepify',
    kind: 'info-page',
    quote: 'It slows as much as regular decrepify and reduces physical resist as much as regular amplify damage',
    quoteFile: 'docs/unique_mythicals.htm',
    says: 'It slows as much as regular decrepify and reduces physical resist as much as regular amplify damage',
    gives: 'Param5 = 40 (Decrepify 75), and a resist of min(35 + lvl/2, 60) (Amplify Damage 30 + lvl/2)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Mythical Decrepify',
        column: 'Param5',
        value: '40',
      },
      {
        file: 'skills.txt',
        row: 'Decrepify',
        column: 'Param5',
        value: '75',
      },
    ],
    question: 'Q76',
    card: false,
  },
  {
    skill: 'Blood Empowerment',
    kind: 'info-page',
    quote: 'Lasts 3 seconds',
    quoteFile: 'docs/unique_mythicals.htm',
    says: 'Lasts 3 seconds',
    gives: '4 seconds: auralencalc = 100 frames',
    cells: [
      {
        file: 'skills.txt',
        row: 'Blood Empowerment',
        column: 'auralencalc',
        value: '100',
      },
    ],
    question: 'Q77',
    card: false,
  },
  {
    skill: 'Scosglen Resonance',
    kind: 'info-page',
    quote: '5% spell damage of that element per level',
    quoteFile: 'docs/unique_mythicals.htm',
    says: 'you also gain 5% spell damage of that element per level',
    gives:
      'pierce stats for the fire and cold phases (passive_fire_pierce / passive_cold_pierce), not spell damage; only the wind phase sets a mastery (passive_wind_mastery = lvl×5)',
    cells: [
      {
        file: 'skills.txt',
        row: 'Scosglen Resonance',
        column: 'aurastat1',
        value: 'scosglenresonance',
      },
      {
        file: 'skills.txt',
        row: 'Scosglen Resonance',
        column: 'aurastat2',
        value: 'passive_fire_pierce',
      },
    ],
    question: 'Q78',
  },
  {
    skill: 'Marrow Walking',
    kind: 'dead-synergy',
    quote: 'gain synergy bonus damage from magic spells',
    quoteFile: 'docs/unique_armors.htm',
    says: 'gain synergy bonus damage from magic spells',
    gives: "no magic synergy bonus: EDmgSymPerCalc multiplies skill('Magic Synergies'.clc1) by par8, and Param8 is blank",
    cells: [
      {
        file: 'skills.txt',
        row: 'Marrow Walking',
        column: 'EDmgSymPerCalc',
        value: "((100+skill('Magic Synergies'.clc1)*par8)*(100+stat('passive_mag2_mastery'.accr))/100*(100+skill('Attack'.clc3))/100)-100",
      },
      {
        file: 'skills.txt',
        row: 'Marrow Walking',
        column: 'Param8',
        value: '',
      },
    ],
    question: 'Q79',
  },
  {
    skill: 'Wraithstep Damage',
    kind: 'dead-synergy',
    quote: 'gain synergy bonus damage from magic spells',
    quoteFile: 'docs/unique_armors.htm',
    says: 'gain synergy bonus damage from magic spells',
    gives: "no magic synergy bonus: EDmgSymPerCalc multiplies skill('Magic Synergies'.clc1) by par8, and Param8 is blank",
    cells: [
      {
        file: 'skills.txt',
        row: 'Wraithstep Damage',
        column: 'EDmgSymPerCalc',
        value: "((100+skill('Magic Synergies'.clc1)*par8)*(100+stat('passive_mag2_mastery'.accr))/100*(100+skill('Attack'.clc3))/100)-100",
      },
      {
        file: 'skills.txt',
        row: 'Wraithstep Damage',
        column: 'Param8',
        value: '',
      },
    ],
    question: 'Q79',
  },
  {
    skill: 'Warshrike',
    kind: 'display-formula',
    quote: 'Cooldown cannot be reduced by any means',
    says: 'Cooldown: N seconds',
    gives: 'calc6, which is blank (0; hidden here), in the Cooldown line, while localdelay gives a 5-second cooldown',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'warshrike',
        column: 'dsc2calca2',
        value: 'clc6',
      },
      {
        file: 'skills.txt',
        row: 'Warshrike',
        column: 'calc6',
        value: '',
      },
      {
        file: 'skills.txt',
        row: 'Warshrike',
        column: 'localdelay',
        value: "(stat('no_cooldown'.accr)>0)?0:125",
      },
    ],
    question: 'Q80',
  },
  {
    skill: 'Long Shot',
    kind: 'info-page',
    quote: 'up to 200% more total damage at maximum range',
    says: 'up to 200% more total damage at maximum range',
    gives: 'missile longshot DmgCalc1 = 100 + fnum·5·…/100 with Range 20: about 200% total, i.e. +100%',
    cells: [
      {
        file: 'missiles.txt',
        row: 'longshot',
        column: 'DmgCalc1',
        value: "100+fnum*5*skill('Missile Speed Aura'.clc1)/100",
      },
      {
        file: 'missiles.txt',
        row: 'longshot',
        column: 'Range',
        value: '20',
      },
    ],
    question: 'Q81',
    card: false,
  },
  {
    skill: 'Flurry of Shurikens',
    kind: 'display-formula',
    says: '(shuriken count line, desc 4)',
    gives: 'desctexta4 = shurikennumber, a string that exists nowhere: the game may show the key (hidden here)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'flurry of shurikens',
        column: 'desctexta4',
        value: 'shurikennumber',
      },
      {
        file: 'skilldesc.txt',
        row: 'flurry of shurikens',
        column: 'desccalca4',
        value: 'clc1/clc6',
      },
    ],
    question: 'Q83',
    card: false,
  },
  {
    skill: 'Fire Whirlwind',
    kind: 'display-formula',
    says: '(physical damage line, desc 3)',
    gives: 'desctexta3 = physicaldamagewhilewwdesc, a string that exists nowhere (hidden here)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'fire whirlwind',
        column: 'desctexta3',
        value: 'physicaldamagewhilewwdesc',
      },
      {
        file: 'skilldesc.txt',
        row: 'fire whirlwind',
        column: 'desccalca3',
        value: 'ast2',
      },
    ],
    question: 'Q83',
    card: false,
  },
  {
    skill: 'Bind Demon',
    kind: 'display-formula',
    says: 'Mana Cost: N per second',
    gives: 'desctexta1 = StrSkillManaCostPerSecond, a string only in strings-legacy: modern graphics may show the key',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'bind demon',
        column: 'desctexta1',
        value: 'StrSkillManaCostPerSecond',
      },
    ],
    question: 'Q83',
    card: false,
  },
  {
    skill: 'Meteor Sentry',
    kind: 'display-formula',
    quote: 'Average Fire Damage: %d-%d per second',
    says: 'Average Fire Damage: N-M per second',
    gives: "the line divides by 25 (m1eo*25*3*(mael+100)/25/256) where vanilla's Meteor lines divide by 100: 4× higher",
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'inferno sentry',
        column: 'desccalca3',
        value: 'm1eo*25*3*(mael+100)/25/256',
      },
    ],
    question: 'Q86',
    card: false,
  },
  {
    skill: 'Miasma Chains',
    kind: 'display-formula',
    quote: 'Average Magic Damage: %d-%d per second',
    says: 'Average Magic Damage: N-M per second',
    gives: 'm1nm in a "per second" line: a per-frame value with HitShift 4 (0-1 at level 1)',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'miasma chains',
        column: 'desccalca2',
        value: 'm1nm',
      },
      {
        file: 'skilldesc.txt',
        row: 'miasma chains',
        column: 'desccalcb2',
        value: 'm1xm',
      },
    ],
    question: 'Q87',
    card: false,
  },
  {
    skill: 'Overseer Volley',
    kind: 'display-formula',
    quote: 'Average Lightning Damage: %d-%d',
    says: 'Average Lightning Damage: N-M',
    gives:
      "me3o maps to descmissile2 (coldbolt) in the original engine, not descmissile3 (lightbolt): 225-375 or 412-600 at level 10 (hidden here); miss('overseervolleylightbolt'.edns) would avoid it",
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'overseer volley',
        column: 'desccalca2',
        value: 'me3o*75/256',
      },
      {
        file: 'skilldesc.txt',
        row: 'overseer volley',
        column: 'descmissile2',
        value: 'overseervolleycoldbolt',
      },
      {
        file: 'skilldesc.txt',
        row: 'overseer volley',
        column: 'descmissile3',
        value: 'overseervolleylightbolt',
      },
    ],
    question: 'Q88',
    card: false,
  },
  {
    skill: 'Fire Swarm',
    kind: 'display-formula',
    card: false,
    quote: '%d%% Weapon Damage',
    says: '150% Weapon Damage',
    gives: 'SrcDam 32 (25%) per bolt',
    cells: [
      {
        file: 'skilldesc.txt',
        row: 'fire swarm',
        column: 'dsc2calca1',
        value: '150',
      },
      {
        file: 'skills.txt',
        row: 'Fire Swarm',
        column: 'SrcDam',
        value: '32',
      },
    ],
    question: 'Q68',
  },
];

/**
 * The d2rloader plugin configs (d2rloader/config/*.toml) that name a skill with notes on the card, as reviewed: each was
 * read for behaviour that overrides the txt data before the notes were kept (skillTextNotes.test.ts fails on a new
 * mention: re-check that skill's notes against the plugin, then update this list)
 */
export const PLUGIN_MENTIONS_REVIEWED: Readonly<Record<string, readonly string[]>> = {
  Valkyrie: ['celestialrayone.summon-enhancements.toml', 'celestialrayone.summon-resist-cap.toml'],
  'Lightning Fury': ['celestialrayone.lf-caster-priority.toml'],
  Blizzard: ['celestialrayone.damage-overflow-fix.toml', 'd2rloader.toml'],
  'Corpse Explosion': ['celestialrayone.trap-owner-credit.toml', 'celestialrayone.whirlwind.toml'],
  'Blood Golem': ['celestialrayone.summon-enhancements.toml'],
  'Iron Golem': ['celestialrayone.summon-enhancements.toml'],
  'Summon Skeleton King': ['celestialrayone.summon-enhancements.toml'],
  Sanctuary: [
    'celestialrayone.immunity-dot-clear.toml',
    'celestialrayone.monster-affixes.toml',
    'celestialrayone.summon-enhancements.toml',
  ],
  Leap: ['celestialrayone.armageddon-aura.toml', 'celestialrayone.skill-line-merge.toml'],
  'Cyclone Armor': ['celestialrayone.absorb-all-damage.toml'],
  Hurricane: ['celestialrayone.armageddon-aura.toml'],
  'Death Sentry': ['celestialrayone.trap-owner-credit.toml'],
  'Bind Demon': [
    'celestialrayone.bound-baal-ai.toml',
    'celestialrayone.bound-demon-scaling.toml',
    'celestialrayone.monster-life-cap.toml',
    'celestialrayone.summon-enhancements.toml',
    'd2rloader.toml',
  ],
  'Mirrored Blades': [
    'celestialrayone.crossbow-charges.toml',
    'celestialrayone.sequence-skill-stat.toml',
    'celestialrayone.soaring-strike-convert.toml',
  ],
  Abyss: ['celestialrayone.summon-enhancements.toml'],
  'Energy Shield Aura': ['celestialrayone.shrine-rework.toml'],
};
