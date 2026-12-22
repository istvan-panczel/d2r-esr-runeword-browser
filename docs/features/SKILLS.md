# Skills Feature

Every class skill tree and every item-granted skill from the ESR game files, with each skill's description, scalar
fields, synergies and the uniques, set items and runewords that grant it (`/skills`, `src/features/skills/`).

## Purpose

- Browse the 8 class trees (Amazon … Warlock) as the in-game grid: 3 tabs of 6 rows × 3 columns
- See what a skill does (description text, fixed values), its mana cost, level requirements, prerequisites and
  synergies
- Answer "which item gives me this skill?": every unique, set item, runeword, set bonus, affix, cube recipe,
  ascendancy tier, mercenary, perk and scroll that grants it, and how (usable skill, +levels, aura, charges, chance to
  cast on …, hidden), linked to that source's page; the random skill properties of the class; the hidden item powers
  its formulas read ("Modified by")
- Look up skills no class has: procs and item-only spells such as Rift Shot, Fire Surge or Mythical Decrepify
- Search every skill by name; share a view by URL
- Point to the official Frame Table (`FRAME_TABLE_URL` in `navConfig.ts`, `ias-calculator.html`; also an `OFFICIAL_LINKS`
  entry) for IAS and FCR breakpoints in the intro; the app does not compute breakpoints

Per-level values (damage, radius, duration, mana, aura and synergy bonuses at any skill level, with synergy points and a
character level) come from `skillcalc.json` and the calculator in `engine/skillCalc/` (see "Skill levels"). The
skilldetails.json `lines` stay the formula-free fixed lines (see "Text").

## Data

Four bundles under `public/game-data/` (see [Game Data](./GAME-DATA.md)):

| File                  | Built by                          | Used for                                                                                                                                     |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `skills.json`         | `build/bundleSkills.ts`           | Tree layout (tabs, row / column), also the builds feature                                                                                    |
| `skilldetails.json`   | `build/bundleSkillDetails.ts`     | Details per skill and the granting items (also builds)                                                                                       |
| `skillcalc.json`      | `build/bundleSkillCalc.ts`        | Per-level values: line definitions, formulas, the rows they read                                                                             |
| `skillnotes.json`     | `build/bundleSkillNotes.ts`       | "Tooltip vs game files" notes per skill, lazily loaded by the detail card (see below)                                                        |
| `skillquestions.json` | `build/bundleSkillQuestions.ts`   | The question texts, the question-only notes and the hidden `uncertain` lines, for the [Help with the app](./HELP-WITH-THE-APP.md) page only  |
| `icons/skills/*`      | `scripts/generate-skill-icons.ts` | 64 px WebP cels cropped from the mod's HD skill icon sheets (the same script crops the specialisation perk icons, `icons/specializations/*`) |

The details are a sibling bundle so `skills.json` (the trees, level cap and names the builds model validates against)
stays small (31 KB). The three bundles are generated in one run; the first two are joined by skill id in the browser
(`utils/skills.ts` `buildSkillsView`), and `skillcalc.json` loads lazily only where the calculator is shown (a detail
card, the skill peek: `hooks/useSkillCalc.ts`). The builds pages (a build's Skills tab, the create / edit form) load
the first two too, only when they draw a tree (`builds/hooks/useSkillTree.ts`), and reuse this page's tiles, layout and
detail card.

### skilldetails.json

`SkillDetailsBundle` (`engine/schema.ts`): `items` (the grant sources, `{ kind, name, detail?, href? }`, sorted by kind
and name; same-name rows such as the 20 Ember of Creation variants, or the tiers of an affix, share one entry),
`skills`, `randomGrants` and `powers` (both below):

- **Which skills** (scope: everything a player can get, owner 2026-11-14): every class skill of the trees (skills.txt
  `charclass` set, a skilldesc row on page 1..3), in class / tab / row / column order, then every **class-less** row
  that a source grants **visibly** (not only through a hidden property or a random skill range), by name. ESR 3.4:
  280 + 228 = 508 (222 item skills, 3 basic, 3 mercenary; 3.3.04: 280 + 217 = 497). A row without a skilldesc row or name string is named by its
  skills.txt id with `internalName: true` (the Alien Artefacts 1–5, Redemption Buff and, since ESR 3.4, Bolt Cascade, Harmony Buff and Lionheart Buff; the page labels it "internal
  name"). A row whose id says DEFUNCT is never listed (a grant of one is a warning). The 2026-11 additions: the set-wide
  bonus skills (Judgement Proc, Freezing Claws Proc, Fury of Creation, Arcane Poison Nova, Cold Enhanced Fury), the
  ascendancy tier 5 skills (Annihilation, Scurry, Life Pact, Ravage), Venom Veil, Wind Walk and Poison Enhanced Axe
  (affixes, anointments), Raise Kor'nac (cube), Guardian Angel's four Resist Shrines (a random pool), Redemption Buff,
  Mass Dig (archaeology perk), the five Alien Artefacts (skill scrolls), Kick / Throw / Unsummon and the two mercenary
  copies.
- **origin**: omitted for item skills; `basic` (charstats.txt Skill 1..10 that every class row lists: Kick, Throw,
  Unsummon; the scroll / tome skills and Move Only are plumbing, `BASIC_PLUMBING`: a scroll item casts them, Move Only is
  a movement mode; Attack is no charstats skill and stays out), `mercenary` (a row only hireling.txt grants: Conduit
  Hireling, Whirlpool Hireling).
- **variantOf**: a class-less entry that shares its skilldesc row (name, icon, texts) with a class skill: the mercenary
  copies and the item copies (Conduit Proc, Holy Bolt Weapon Damage, Shout Aura, …; 27 in ESR 3.4, 23 in 3.3.04). hireling.txt names
  the mercenary copies by id, so the Mercenaries page links them (their own formulas), not the class skill.
- **Scalars**: `reqLevel` (`reqlevel`), `maxLevel` (`maxlvl`), `reqSkills` (`reqskill1..3`), `type` (`aura` column = 1 →
  aura, else `passive` = 1 → passive; a row with both flags is a passive when only its passive columns are filled:
  Combat Mastery's passivestat1-2 are its damage and attack speed, so it is a passive, `skillType`), `element` (`EType` as a label: fire → Fire, ltng → Lightning, …), `mana`
  = `[mana, lvlmana] × 2^manashift / 256` (cost at level 1 and per extra level; Fire Bolt 8 / 2 / shift 6 → 2 + 0.5 per
  level). `minmana` and calc-modified costs (`usmc`) are not applied.
- **Text**: `name` = skilldesc `str name`, `description` = `str long` split into lines (`str short` is identical for
  every ESR row and is not stored). A stub description that only repeats the name (Lightning Flash) is dropped.
  The page joins hand-broken lines into sentences (a line starting in lower case continues the one above).
- **lines**: descline1..6 and dsc2line1..5 entries whose values need no formula: the text (`desctexta*`) resolves, there
  is no second text (`textb`, used for singular / plural pairs and two-part lines), and every placeholder is fed by a
  calc that is an integer, a skill param (`par8`) or `+ - * /` of those. Lines that are a bare label ending in ":" are
  left out ("Attack Rating:" whose value is another line). Line functions 3-6 print calca outside the string, as the
  calculator does (`VALUE_OUTSIDE_LINES`: 6 is "+" calca + text): such a line needs that calc to be simple too, else it
  is left out (Strength of the Ancients' function 6 line "to Strength" reads a passive stat, `pst1`: only the
  calculator shows it, "+76 to Strength", never the bare text). Multi-line strings of these lines read bottom-up in game
  ("cast rate to a minimum of 0.2 seconds\nTick rate goes down…" is shown reversed); the page keeps the line breaks.
  Mana cost, damage, duration and other formula lines are left out. The lines are in tooltip order, as the calculator
  returns them (see "Line order"): the dsc2 lines bottom-up, then the desc lines bottom-up, so they do not reorder when
  skillcalc.json loads (pinned in `bundleIntegrity.test.ts`).
- **synergies**: dsc3 lines after the `Sksyn` header ("%s Receives Bonuses From:"): textb is the synergy skill's name,
  texta the bonus format ("%s: %+d%% Fire Damage per Level"); `text` is the format without the name, with constants /
  params filled in and `?` for formulas ("+12% Fire Damage per Level", "+?% …"). Line function 79 prints calca / calcb:
  Hex: Bane's "Eldritch Blast: Hex Duration +%d seconds per level" (par9 10 / 25 frames) reads "+0.4 seconds" (until
  2026-11 "+10"). A dsc3 text "A, B, C: bonus" without textb lists several synergies with one bonus (`splitSynergyList`):
  Zeal's "Crucify, Vengeance, Judgement: +15% Attack Rating per Level", Corpse Explosion's "Bone Spear, Spirit, Wave,
  Prison, Mastery" (a part that is no skill takes the first name's leading words: Bone Spirit, …), Sanctuary's two-line
  "Zeal, Crucify, Vengeance, Judgement,\nHoly Rain, Trinity: …" (read bottom-up, joined); each name is its own entry,
  so the calculator lists them as synergies (they were `unlistedSynergies` before). `id` links to the skill when the name
  resolves (class skills first: same class, then any class skill, then an item skill, as the combo names; until 2026-11
  an item skill's synergy "Holy Bolt" linked the item skill Holy Bolt Weapon Damage, whose points its formula never
  reads) and differs from the name; the page links `id ?? name` when the bundle has that skill
  ("Any Other Curse" and "All sentries" stay plain text). A dsc3 line that is just a skill name is a synergy without a
  bonus. The old synergy layouts are synergies too, with texta = the skill name and textb the bonus: line function 63
  ("Fists of Fire: +6% All Damage per Level", Phoenix Strike), 67 ("Lycanthropy: +1 Second per Level", Feral Rage, Maul,
  Hurricane) and 25 (a + b: "Inner Sight" + ": +0.20 Seconds per Level", Petrify; "Holy Ward", Summon Holy Defender);
  until 2026-11 they were read as bare-name `notes` and lost their bonus. A one-line text "Skill: bonus" whose name is
  a skill is a synergy written out (Dance of Death's type-18 "Spearstorm: +0.5% Chance to Deal Double Damage"). A dsc3
  line without a line function (blank or 0) is not shown in game and is skipped (Skeleton Mastery's orphan "Magi,
  Skeleton King").
- **comboBonuses**: the dsc3 texts (read bottom-up like the lines) split at each condition line "If both A and B have 20
  levels:" (or "If All Elemental Armors have 20 levels:"): `{ condition, skills: [{ name, id? }], level, text: [lines] }`
  (`splitComboBonuses`). "If both" names two skills, any other wording one group as written. `id` is the skill whose
  display name it is (same class first, then a class skill, so the Proc copies link the class skill: Ricochet →
  `Shuriken`, Levitation Mastery → `Levitate`). A group name is replaced by the skills its formula reads
  (`COMBO_GROUPS`: "All Elemental Armors" → Fire / Shiver / Shock Armor, Fanatic Swing); "Any Finishing Move" (Blade
  Nova) stays as written without an id: its formula, `((skill('Dragon Tail'.blvl)==20)+(skill('Iaigiri'.blvl)==20)+
(skill('Dragon Talon'.blvl)==20)*(skill('Blade Nova'.blvl)==20))>0`, does not match the text (Dragon Tail or Iaigiri
  at 20 alone would do; the multiplication only binds Dragon Talon to Blade Nova). Such a bonus carries `formula:
{ calc, anyOf }`: the skills.txt calc as written (`calc4: …`) and its groups (`readComboFormula`: a sum of products of
  `skill('X'.blvl)==N` tests; any group with every skill at the level switches it on). The builds' combo status follows
  `anyOf` (Dragon Tail 20 alone: active, "by the skill's formula"); the text stays as the game shows it, and the `calc`
  is there for a later "the tooltip says X, the formula Y" note. One text can hold two conditions (Fanatic Swing); a skill can have two texts (Meteor Shower,
  Overwhelm, Storm of the Old Gods, Dragon Fury, Execute, Blade Nova). ESR 3.4 (as 3.3.04): 65 bonuses on 58 skills (four are the
  item skills Freezing Claws Proc, Judgement Proc, Maelstrom Cascade Proc and Reap Souls Proc, which share the class
  skill's skilldesc row). **What "have 20
  levels" means**: ESR's formulas test the sum of both skills' hard points, `(skill('Splintering Javelin'.blvl)+
skill('Eagle Eye'.blvl))>39` (91 such cells on 79 skills.txt rows, none uses `.lvl`; Fanatic Swing's armors: `(skill('Fire Armor'.blvl)+
skill('Shiver Armor'.blvl)+skill('Shock Armor'.blvl))==60`). `blvl` is the base level, the points spent (the
  calculator's "hard points"), capped at `maxlvl` 20, so both need 20 hard points: +skills from items do not count.
  Other dsc3 texts without placeholders are `notes` (none in ESR 3.3).
- **icon**: `<class prefix>-<IconCel>` or `gen-<IconCel>` (see "Icons").
- **grantedBy**: `{ item, how, level, chance?, charges?, partial?, pieces?, full?, tier?, hidden?, pool?, merc?, slots? }` per
  grant (deduplicated):

| `how`                                                                                                                                                                                                               | Columns                      | Shown as                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------- |
| `oskill`                                                                                                                                                                                                            | par = skill, min–max = level | "+N levels (any class)" (usable skill)                  |
| `skill`                                                                                                                                                                                                             | par = skill, min–max = level | "+N levels (class only)"                                |
| `aura`                                                                                                                                                                                                              | par = skill, min–max = level | "Level N aura when equipped"                            |
| `charged`                                                                                                                                                                                                           | min = charges, max = level   | "Level N, C charges"                                    |
| `hit-skill`, `att-skill`, `gethit-skill`, `kill-skill`, `death-skill`, `levelup-skill`, `cast-skill`, `takedmg-skill`, `rangedatt-skill` (ESR 3.4, "on Ranged Attack": stats 1073 / 1089, ranged-attack-event.toml) | min = % chance, max = level  | "C% chance to cast level N on striking / …"             |
| `mercenary`                                                                                                                                                                                                         | hireling.txt SkillN / LevelN | "Level 5-25 · Lightning, Normal · +0.63 per merc level" |
| `basic`                                                                                                                                                                                                             | charstats.txt Skill 1..10    | "Every character has this skill"                        |
| `scroll`                                                                                                                                                                                                            | archaeology `skill_scrolls`  | "Using the item casts level N"                          |

The hidden property variants (`oskill-hidden`, `aura-hidden`, `hit-skill-hidden`, …) are their base `how` with
`hidden: true` (shown with a small muted "hidden" badge). A grant whose level is 0 or below is skipped (the "Remove
Aura Forging" / "Remove Merc Only Conversion" recipes write −10; Fortune's `gethit-skill Time Lapse 0 0`). The `par` is
a skills.txt `skill` name (exact, then case-insensitive, then a numeric row id).

Sources (`readGrantSources` in bundleSkillDetails.ts, the rest in `build/skillGrantSources.ts`), by `items[].kind`:

| Kind         | Source                                                                                                                                                                                                                                                                                                                                   | Name / extra fields                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unique`     | uniqueitems.txt `prop1..12` (rows with an `index`, not `disabled`)                                                                                                                                                                                                                                                                       | the unique                                                                                                                                                                                                                                                                                                                                                                                         |
| `set`        | setitems.txt `prop1..9`, partial bonuses `aprop1..5 a/b` (`partial: true`)                                                                                                                                                                                                                                                               | the set item                                                                                                                                                                                                                                                                                                                                                                                       |
| `runeword`   | runes.txt `T1Code1..7` (a recipe with a rune code; else `gemword`)                                                                                                                                                                                                                                                                       | the recipe                                                                                                                                                                                                                                                                                                                                                                                         |
| `setBonus`   | sets.txt `PCode2..5 a/b` (`pieces`), `FCode1..8` (`full: true`); the `_old` sets left out                                                                                                                                                                                                                                                | the set; the hireling sets' difficulty rows (`-N` / `-NM` / `-H`: Asheara's Iron Wolf Division, …) are items of their own, `detail` "Normal" / "Nightmare" / "Hell"                                                                                                                                                                                                                                |
| `affix`      | affixes.json (spawnable rows): magic prefixes / suffixes on an item type some base has (Monster Ring, Morph Charm affixes out); automagic rows only through the `auto prefix` group of an obtainable base (bases.json `autoGroup`), never by itype: the nameless Commander's Medallion groups 322 / 323 (md0–md5, not spawnable) are out | the affix name (a nameless automagic row: its bases); `detail` the kind and the row's own item types, "Magic / rare suffix · Amulet, Ring" (more than 4: "25 item types"), or "Automagic · <bases>"; rows of one name and detail merge into one level range, rows on other types are other items (ESR's "of Fire Armor" also holds Shiver Armor rows on other types)                               |
| `cube`       | cubemain.txt outputs (enabled rows; the bookkeeping rows the Cube page hides are out)                                                                                                                                                                                                                                                    | the family: enhance rows "Anointment" / "Vessel of Souls" / "Corruption" (`href` `/enhance?tab=…`), else the Cube page family (`/cube-recipes?family=…`); rows merged. A row whose family says nothing about the skill is named by its description (`ROW_NAMED`: "Rathma's Eternal Skull Uber Challenge", Raise Kor'nac's only source, filed under "Opening map portals")                          |
| `ascendancy` | celestialrayone.ascendancies.toml `tier1..5` (`tier`; `class-skills` is no skill) and `lich_king`                                                                                                                                                                                                                                        | the ascendancy title ("Awakened") or "Lich King"                                                                                                                                                                                                                                                                                                                                                   |
| `mercenary`  | hireling.txt Version 100 `Skill1..6` / `Level1..6` / `LvlPerLvl1..6`                                                                                                                                                                                                                                                                     | the hireling as the Mercenaries page names it; `merc { type, difficulty, perLevel? }`, the level bands' `LevelN` merged; `perLevel` = `LvlPerLvlN`, the level gain per hireling level in 32nds (Data Guide; confirmed in D2MOO `MonsterAI.cpp`: `nLevel[i] + (nLevelUps * nSLvlPerLvl[i] >> 5)`, levels above the hireling.txt base level, clamped to 0..32 in 1.14d; 20 → "+0.63 per merc level") |
| `perk`       | celestialrayone.archaeology.toml `[mass_dig]` (`perk_stat` → the perk, `skill_id` as a usable skill)                                                                                                                                                                                                                                     | the perk title, `detail` its tree                                                                                                                                                                                                                                                                                                                                                                  |
| `scroll`     | celestialrayone.archaeology.toml `[skill_scrolls]` ("item code,skill id,level")                                                                                                                                                                                                                                                          | the misc item; `detail` its misc.txt `name` when the display name is shared (the five Alien Artefacts are all "Alien Artefact": "Alien Artefact 1" … 5); its `spelldescstr` is the skill's `itemText`                                                                                                                                                                                              |
| `basic`      | charstats.txt (see `origin`)                                                                                                                                                                                                                                                                                                             | "Every character"                                                                                                                                                                                                                                                                                                                                                                                  |

**Anointments** (owner request 2026-11-25, the gap the ESR Wiki Overlay comparison found): each anointment is its own
item, `{ kind: 'cube', name: 'Anointment', detail: 'of Berserk', href: '/enhance?tab=anointment' }` (the name in the
row's description, "Anointment - Bow 3 (of Berserk)", as the Enhance page labels it), and its grants carry `slots`:
the item types it is on. A row's item type is the pool whose outcome rows take the row's input cell (`amul,nru` →
Amulet; bundleEnhance.ts `anointmentPoolCells`, the Enhance page's own pools); a row whose cell is no pool's gets no
`slots` rather than a guessed type (none in ESR 3.4: `skillGrantsAnointmentNoSlot` 0). The rows of one anointment
with the same grant (how, chance, level) are one grant with their types joined (`mergeGrants`); a different level is
another grant ("of Damage Amplification" gives Amplify Damage at level 30 on rings, 40 on bows, crossbows, missile potions and amulets, 50 on the other weapons except wands, staves and orbs, and on gloves). For display the generator writes a whole Enhance page slot group of more than two types as
"all 9 ring item types", more than half of one as "all 33 weapon item types (except Amazon Bow, Wand, …)", else the
types (`compactSlots`, in the Enhance page's order). ESR 3.4 (as 3.3.04): 240 anointment grants on 163 skills
(`skillGrantsAnointment`, `skillDetailsWithAnointments`) from 195 anointment items; before, one "Anointment" item with
one level range per skill (225 grants).

A propertygroups.txt code in any of these is resolved (`expandGroups`): PickMode 0 adds every entry, 1 / 2 pick one
(weighted by `Chance`), and a numeric ParMin < ParMax picks one param of the range, also inside a PickMode 0 group
(Guardian Angel's `random-resist-shrine`: aura 1577–1580 = one of the four Resist Shrines, `pool: 25`, the % chance one
roll gives it; the shared `stats/propertyGroups.ts` `resolveGroups` keeps only ParMin in PickMode 0 groups).

- **randomGrants** (top level): the random skill properties (`skill-rand` = one skill of a skills.txt row range at a
  fixed level; `oskill-rand` has 0 uses), one `{ item, how, level, cls }` per source instead of one grant per skill:
  `cls` is the class whose tree the range is, `any` when it covers every tree (Robes of Power, The Stone of Jordan, …:
  418–697). A range that is not whole class trees is a warning and left out (the unspawnable class-less "Skillful"
  prefix range 362–396 never gets here: affixes.json only has spawnable rows). The page shows them on every skill of the
  class under "Random skill". ESR 3.4 (as 3.3.04): 21 (8 class Skillful prefixes, the uniques).
- **powers** / **modifiedBy**: a row only hidden properties grant is an item power, not an entry (417 in ESR 3.4, 402 in 3.3.04,
  plumbing left out: `* Counter`, `* Control`, Kill Tracker, the DamageAugment rows, Tyrael's Might's stat swaps, and
  every hidden grant of the Kill Ledger, whose own text only says how to transmute it). When a listed skill's formulas
  read one (`skill('X'.lvl)` / `sklvl('X'…` in its skills.txt cells, or in the missiles.txt cells of a missile whose
  `Skill` is that skill), the power is in `powers` `{ id, sources: [{ item, text }] }` and its id in the skill's
  `modifiedBy`. `text` is the source's official text, one entry per paragraph: the item's `mythicaldesc` properties
  (param = a monstats.txt row; its NameStr string, read bottom-up) or the ascendancy tier's panel text (`text<tier>`).
  Mythicaldesc properties inside the source's propertygroups count too (Opalvein's `opalvein-ed` / `opalvein-spell`).
  Formulas in `*` comment columns are no reads. The page shows the paragraphs that name the skill (an item with two
  powers, Faith, explains each in its own), else all. ESR 3.4 (as 3.3.04): 56 powers on 138 skills (Aegis of Corruption Passive on 36, Summon Curse Immunity 22, Curse
  Enhancement 16, …). Every such text is also on the item's own page (checked against the docs pages and sets.json /
  runewords.json): no item card change was needed.
- **itemText**: the official text of a granting item that explains a skill without a description of its own
  (`build/skillItemTexts.ts`, a reviewed list from the 2026-11-14 audit, the text itself always read from the files):
  `{ name, item?, source, page?, text }`. `source: 'string'`: an item tooltip string (`ITEM_TEXT_STRINGS`: the granting
  item is the one whose mythicaldesc uses the key, else the listed `label`: Lilith's Crystallized Tear's misc.txt
  description; Redemption Buff ← Redemption's `redemptiondesc`), and every skill scroll's own misc.txt `spelldescstr`
  (the Alien Artefacts, read from the scroll sources, no list entry); `source: 'skill'`: the tooltip of a skill the item
  gives (`skillTooltip`, top-down: Djinn Slayer's attunement text for Fire Swarm and Chain Lightning Djinn);
  `source: 'docs'`: the notes column of the item's row on `docs/unique_mythicals.htm` (`ITEM_TEXT_NOTES`, the
  paragraphs that name the skill). 28 skills in ESR 3.4, as in 3.3.04 (Blizzard Cannon, Blood Empowerment, Eternal Winter, Spell
  Mastery, Word of God, Wraithstep, Redemption Buff, the five Alien Artefacts, …). A missing string or note, or a skill
  that got a description of its own, is a warning. The page shows it as the description, labelled "From <item>'s
  description:" / "From <item>'s skill tooltip:" / "From the note on <item> (ESR item page):"; never text of our own.

- **facts** / **restrictedForms** (top level): the fixed facts from skills.txt the tooltip does not show (speed,
  weapon, town, forms, flags, item proc target, summon), see "Facts from the game files". `restrictedForms` = the forms
  a `human` skill is not usable in (Werewolf, Werebear, Elemental Form).

Counts (manifest, ESR 3.4; in brackets the 3.3.04 value where it moved): `skillDetails` 508 (497), `skillDetailsItemSkills` 222 (212; class-less without `origin`),
`skillDetailsBasic` 3, `skillDetailsMercenary` 3 (2), `skillDetailsInternalNames` 9 (6), `skillDetailsWithGrants` 498 (485),
`skillDetailsWithSynergies` 239 (235), `skillComboBonuses` 65, `skillDetailsWithoutDescription` 118 (112; mostly item skills: ESR's
surges, masteries, trophies; 65 get the skill information page's text, see below, 28 an `itemText`),
`skillDetailsWithItemText` 28, `skillDetailsWithFacts` 363 (357; the others are passives and proc-only skills without fixed facts), `skillFactsCastOnCast` 166, `skillFactsCastOnCastAura` 41 (42), `skillDetailsModifiedBy` 138, `skillGrantItems` 1627 (1624), `skillGrants` 4492 (4469)
(`skillGrantsSetBonus` 91, `skillGrantsAffix` 426, `skillGrantsCube` 567, `skillGrantsAnointment` 240, `skillGrantsAnointmentNoSlot` 0, `skillDetailsWithAnointments` 163, `skillGrantsAscendancy` 27,
`skillGrantsMercenary` 138, `skillGrantsPool` 36, `skillGrantsHidden` 5), `skillGrantsRandom` 21, `skillItemPowers` 417 (402),
`skillItemPowersRead` 56, `skillItemPowersUnexplained` 5 (6), `skillIcons` 336 (331). Before 2026-11-14: 468 skills, 1194 items,
3170 grants. Size: 642,207 bytes, 92,154 bytes gzip -6 at ESR 3.4 (635,054 / 90,456 at 3.3.04; 588,003 / 85,650 before the anointment rows, 2026-11-25;
584,217 / 85,262 before `castOnCast`;
559,042 / 83,056 before the facts, 2026-11-15; 430,397 /
66,928 bytes before 2026-11-14: mostly the grants of the new kinds and the items list; not split: the peek index loads
it once on idle, and a split would be a peek-only slice of id / name / cls / grantedBy).

Warnings (manifest): `skilldetails: unknown skill in <prop> "<par>" (<kind> <source>)` (ESR 3.4: Ember of
Creation's `oskill Axe Swarm`; 3.3.04 also had Lance Guard's `gethit-skill-hidden Lanceguard Buff`, fixed in 3.4), a
grant of a DEFUNCT row, a random skill range that is not whole class trees, an ascendancy tier row ("… Ascendancy Tier
N") no tier grants (ESR 3.4, as 3.3.04: Stance Dancer Ascendancy Tier 4), the hidden item powers without an official text (ESR
3.4: Dark Knight Dread Passive (only its missiles read it), Fire Whirlwind Fire Trails / Splash
(Hellslayer), Stormseeker Lightning, Wolfhowl Aura; 3.3.04 also listed Corruption Debuff), a missing item text,
missing name / description / dsc3 strings, duplicate skills.txt ids.

### ESR skill information page

ESR's official "Mercenary and Oskill Information" page (`docs/skill_information.htm` in the clone, the same file as
https://easternsunresurrected.com/skill_information.htm, also tracked by `esr:diff`) adds two fields
(`build/skillInfoPage.ts`, applied after the skills are built; the generator reads the file through `esrSources.ts`):

- **`infoPage`** `{ heading, text }`: the Oskills table's hand-written description (paragraphs split at `<br>` / `<p>`,
  tags stripped, entities decoded, whitespace collapsed: the page's source line breaks are only wrapping). `heading`
  is the Skill cell as written. A heading names several skills: comma-separated parts, and slash groups whose last
  member carries the shared suffix: "Fire/Cold/Lightning/Poison/Magic/Wind Surge" → Fire Surge … Wind Surge, "Axe
  Throw, Fire/Cold/Lightning/Magic Enhanced Axe" → Axe Throw + four Enhanced Axes. The last member's own prefix has as
  many words as the first member ("Blades of Ice/Claws of Thunder/Fists of Fire Discharge" → suffix "Discharge"), or
  one word when that would leave no suffix ("Dragon Fury/Execute Discharge").
- **`infoPageOrder`** (bundle level, owner 2026-11-25): the ids of the skills that got `infoPage`, in the page's order
  (Oskills row, then the heading's names; same-name variants in bundle order), each once. Only the Item skills tab's
  list view reads it. A top-level list rather than a field per skill, so a regenerated bundle changes one block.
- **`mercenaries`** `[{ hireling, subtype }]`: the Mercenaries table (hireling, subtype as written, e.g. "Comb -
  Nightmare", and a comma-separated skill list), one entry per row naming the skill.
- **Name resolution**: every skill whose display name matches (case-insensitive; same-name variants such as Empowered
  Enchant all get the entry), else the skill whose skills.txt id matches ("Super Nova" → Supernova, "Cold Pierce Aura"),
  else a small alias table for names the page writes differently (`NAME_ALIASES`: Axe Throw → Thrown Axe, Fire / Cold /
  Lightning / Magic Spike Nova → "… Enhanced Spike Nova", Non-Elemental Spike Nova → Spike Nova, Trophy of Skills →
  Trophy of All Skills, and the Barbarian Offensive hireling's "Ancients' Presence" → Shout of the Ancients, which is
  what hireling.txt lists in that slot). Mercenary names prefer the class skills: a hireling's Conduit, Whirlpool and
  Shout resolve to the class skills, never the item skills "Conduit Proc", "Whirlpool Proc" and "Shout Aura" of the
  same name; item skills match when no class skill has the name (Fire / Cold / Lightning Damage Aura). Then, when
  hireling.txt gives that hireling its own copy of the class skill (a `mercenary` grant of "Conduit Hireling" /
  "Whirlpool Hireling" from the item of the hireling's name, `hirelingCopy`), the entry goes on the copy, whose formulas
  the game uses: the "Used by mercenaries" line is on the Conduit Hireling card, not on the Sorceress card.
- Only skills in skilldetails.json can carry the fields. A name that resolves to nothing is a manifest warning
  (`skilldetails: skill_information.htm Oskills "<heading>" names "<name>": no such skill`, or `…: a skills.txt
skill not in skilldetails.json` when no item grants it); a missing table, an empty row, a skill described by two
  entries and a missing file are warnings too.

Counts (manifest, ESR 3.3): `skillInfoEntries` 38 (Oskills rows), `skillInfoNames` 68 (names they expand to),
`skillInfoSkills` 68, `skillInfoOnlyDescription` 63 (skills whose only description is the page's), `skillInfoMercenaryRows` 16,
`skillInfoMercenarySkills` 44, `skillInfoMercenaryLinks` 70, `skillInfoUnmatched` 0.

### Icons

The mod ships each class's skill icons as one horizontal sheet: `data/hd/global/ui/spells/<class>/<xx>skillicon.sprite`
(the sprite header's frame count is the number of 132 × 130 cels; Sorceress 100, Amazon 72, …). skilldesc.txt
`IconCel` is the cel; even cels are the icon, the odd cel after it the pressed variant. Skills without a class use
`spells/submenu/skillicon.sprite` (123 cels: Attack 2, Kick 0, Unsummon 4, Throw 6, and from cel 88 on ESR's
red-framed item skill icons such as Rift Shot 90). The `skillicon2` / `skillicon3` sheets (60 cels each) and the
`.lowend` copies are not used: skilldesc has no sheet column and every class `IconCel` fits the first sheet.

The mapping was checked by rendering cels (Fire Bolt 0 = the comet, Ice Bolt 6, Static Field 12, Teleport 36,
Blizzard 46, Whirlwind 50, Bone Spear 36, Werewolf 20, Summon Goatman 2, Attack / Unsummon / Throw on the generic
sheet). Many item skills share placeholder cels (generic cel 42 for Lightning Flash, Cold Flash, Shackles, …): that is
what the game files reference.

`npm run game-data:skill-icons` (also the last step of `npm run game-data:icons`) reads the icon keys of the committed
`skilldetails.json`, crops each cel, scales it to 64 × 63 and writes `icons/skills/<key>.webp` (WebP quality 80;
ESR 3.4: 336 files, 468,342 bytes; 3.3.04: 331 files, 451,184 bytes). The key names the file, so there is no separate index; the manifest count
`skillIcons` is the number of keys. `--check` (part of `npm run game-data:check`) fails on a changed, missing or
orphaned file and on a key whose cel is outside its sheet. No vanilla art is needed.

### Tooltip vs game files (skillnotes.json)

Owner decision 2026-11-14: where ESR's skill text (tooltip, description, the skill information page, an item page)
and the game data disagree, the card says so with a note "The tooltip says X; the game files give Y", the cells it
rests on and "Not checked in game yet"; every note belongs to a question for the mod author. No own prose beyond the
two halves: X quotes the text, Y (a noun phrase, so the sentence reads) names the columns and values. Owner rule
2026-11-15: "if something is hard to tell / risky / high chance of not being right, we don't want that". The card shows
only notes the files prove and no plugin, srvstfunc, sumskill or class-less helper row mechanism overrides; anything
hedged, convention-based or unsure (radius units, how line function 79 prints a fraction, a calc4 that only a missile
may read, an engine claim, a hidden line's printout) lives only in the mod-author question list, as a question. The
"Not checked in game yet" mark stays on every shipped note (none is checked in game); it is not a reason to ship a
doubtful one. `build/bundleSkillNotes.ts` builds
`SkillNotesBundle { skills: { [id]: SkillTextNote[] } }` (`{ kind, source: 'auto' | 'curated', says, gives,
evidence: [{ file, row, column, value }], question }`, skilldetails.json order, automatic notes first). A separate
bundle (≈ 46 KB / 8 KB gzip) so skillcalc.json stays under its cap.

**Automatic notes** (`build/skillTextChecks.ts`, recomputed at every generation; only the checks that are exact from
the files):

| Kind              | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dead-synergy`    | A listed synergy (class skills) no formula reads: the skill's row, its missiles (srvmissile…, descmissile, the sub-missile chain), the rows its formulas call (`skill('Fire Synergies'.clc1)`) and its summon's skills, a `sumskillN` naming it counting as a read; every read multiplied by a blank Param (Mirrored Blades `par9`); the skill naming itself without any `blvl` read (Abyss); the own row or own missiles reading the hard points of another class's skill or a class-less row (FotH → Summon Grizzly, Maelstrom → 'Lightning Strike'). A bare-name synergy (Summon Resist) claims nothing |
| `unit`            | A line function 79 value between 0 and 1 printed with `%d` (Hex durations 10/25); a "yard" line reading `rng` whose value is not `rng` × 2/3, the scale of ESR's other radius lines                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `synergy-value`   | "+N[%] Noun per [M] Level(s)": 20 hard points in the synergy at skill level 20 with no own hard points (the skill's own multipliers stay out), measured on the shown lines naming the noun ("Duration" also matches "Length"): a value printed as % adds N, a plain value grows by N%, a flat bonus adds N. Summon life lines are skipped                                                                                                                                                                                                                                                                  |
| `display-formula` | `DISPLAY_CHECKS`, a hand map line → real column (`DURATION` = calc2 or auralencalc, `localdelay`, `calc2`, `aurastatcalc*`; another row for summons; a line's `clcN` cells join the evidence) with a scale, stats and synergy points, compared at levels 1..110                                                                                                                                                                                                                                                                                                                                            |
| `combo-chance`    | A combo's "N% chance" against the `randomgenerator > K` of a formula gated like a combo (`>39`, `==20`) naming the combo's skills: N = (1000 − K) / 10                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `no-op`           | A division of two constants that truncates (`16/10`); a comparison or ternary condition whose truth value is the same for every level, hard points and stat, decided by value ranges (`rangeOf`: `lvl` 0..110 since a skill read through another one is at level 0, `blvl` 0..maxlvl, params exact, calcs recursively, stats unbounded)                                                                                                                                                                                                                                                                    |

Each automatic note has a key `<skill>|<ref>` (`synergy:<id>`, `reads:<id>`, `self:<id>`, `fraction:<line>`,
`radius:<line>`, `line:<line>`, `combo:<condition>`, `division:` / `gate:<row>:<column>`) that `AUTO_NOTE_QUESTIONS`
maps to its question; `AUTO_NOTE_EXCLUDED` holds the reviewed non-disagreements (Soul Reaper Mastery's Pierce Flesh &
Bone synergy, read by Reap Souls' bone nova missiles). A new automatic note without a map entry is not reviewed yet: it
is left out of the bundle with a `skillnotes:` warning. `AUTO_QUESTION_ONLY_KINDS` (`unit`: the radius notes rest on
ESR's usual rng × 2/3, the %d notes on how the game prints line function 79) and `AUTO_NOTE_QUESTION_ONLY` (Call of
the Wild and Undead Frenzy, whose state a missile may apply with its own length; Death Sentry's radius on the tooltip's
own scale; Smite's regen line, whose % per second rests on the hpregen unit) keep reviewed automatic notes on the
question list only. A `no-op` note is about a formula, not a tooltip line: the card reads "In the game files, `<row>
<column> = <formula>` gives …", and `NO_OP_MEANINGS` (reviewed per note) adds what it means for the player; a no-op note
without one is left out with a warning.

What the checks know about the engine (each confirmed in the data):

- **State durations**: srvstfunc 39 skills apply their aurastate for **calc2** frames (41 rows in ESR 3.4, 48 in 3.3.04; where
  auralencalc is set too it equals calc2 on 15 of 21, and the tooltips of Smite, Thunder Strike, Berserk, Psychic Hammer,
  Blade Nova, Iaigiri and Dragon Talon print clc2 as the duration); the others use auralencalc (`durationColumn`,
  `DURATION` in `DISPLAY_CHECKS`). Dragon Talon's 5 s (calc2 125) is therefore right, not its auralencalc 100.
- **Summon skills**: a `sumskillN` column naming the synergy is a read (the Valkyrie gets Penetrate, Critical Strike,
  Dodge and Sway at `sumskNcalc` = (Valkyrie + Valkyrie Mastery levels) / 3; / 5 before ESR 3.4).
- **Helper rows**: weapon damage can sit on a class-less helper row (Whirlwind Splash / Fire Whirlwind Splash SrcDam 96
  = 75%); calc4 is often the spawn frequency of a pSrvDoFunc 28 "livecheck" missile (Param1 0 = take the frequency
  from the skill), so a combo that changes calc4 can gate a debuff bolt (Poison Weapon, Judgement) and a calc4 that no
  formula reads may still be read by a missile (War Cry, Leap Attack, Blade Warp: questions only).
- **Plugins** (`d2rloader/config/*.toml`): ESR's loader plugins change behaviour the txt files cannot show:
  converted-poison.toml (converted weapon poison is damage per frame: Poison Weapon's SrcDam 10 = 195% per second),
  weapon-block-rules.toml (any class blocks with two claws or a two-handed sword), holy-freeze-damage.toml,
  bound-demon-scaling.toml, summon-enhancements.toml (Bind Monster's calc2..5 add mods). Before a note stays on the
  card, the plugins naming its skill are read; `PLUGIN_MENTIONS_REVIEWED` in skillTextNotes.ts lists them and
  `skillTextNotes.test.ts` fails when a config starts naming a skill with card notes (re-check that skill's notes).

**Curated notes** (`build/skillTextNotes.ts` `CURATED_SKILL_NOTES`): hand-judged combo logic, weapon limits, "every N
levels" prose, text left behind by a rework, engine claims no column holds, item / info page sentences and the
calculator's data-bug lines (missing strings, type-74 lines with only a calcb). `card: false` marks the question-only
items: kept (and pinned) for the mod-author list, not in the bundle. Each pins its `cells` (value as written)
and a `quote` (a substring of one line of the skill's skilldesc strings or info page text, or of `quoteFile`: patch
notes, `docs/unique_*.htm`). The builder leaves out a note whose cells or quote changed, with a `skillnotes:` warning.
`SKILL_NOTE_QUESTIONS` holds the questions (`Q01`…; a question can cover several notes).

ESR 3.3.04 (manifest `skillNotes*`): 56 card notes on 46 skills; automatic 25 (dead-synergy 11, synergy-value 4,
display-formula 4, combo-chance 1, no-op 5), curated 31; 81 question-only items; 88 questions.
ESR 3.4: 59 card notes on 44 skills; automatic 30 (dead-synergy 15, synergy-value 5), curated 29; 77 question-only
items; 85 questions. Fixed upstream and deleted: Summon Skeleton King (Q05), Raise Skeleton (Q37: monprop.txt `necroskeleton` now has
the 50% Skeleton Cleave), Hatchet Flurry's Lumberjack no-op (Q85), Energy Shield Aura (Q73), Eagle Eye Aura (Q74) and the
War Cry part of Q47. Re-pinned to moved cells: Valkyrie (Q22), Poison Weapon and Judgement (Q35), Vengeance (Q42),
Hatchet Flurry (Q17), Long Shot (Q81), Q06 (calc7), the Hailstorm division note (calc7). New: Q89 (Splintering
Javelin listed as a synergy by Pyre / Plague / Frost Javelin and Lightning Fury without a formula reading it) and Q90
(Thunder Strike's Storm of the Old Gods line prints par8 = 15 where the formula uses par7 = 5).

**Card**: `components/SkillTextNotes.tsx` (one line in `SkillDetailCard`, under the combo bonuses, above the tabs; not
in the peek): a dashed box "Tooltip vs game files", per note "The tooltip says “X”; the game files give Y" with two
small buttons, **Cells** (a popover: file · row · column: value, "Found by a check of the game files" / "Hand-checked
note" and the question id) and `NotCheckedMark` (the reason with the question id); more than three notes fold behind
"Show all N". `hooks/useSkillNotes.ts` loads the bundle with the first card; nothing shows while it loads.

**After an ESR release** (`/esr-update`, reference.md "Hand-kept data"): `skillTextNotes.test.ts` and the manifest's
`skillnotes:` warnings show what moved. A curated note whose cell or quote changed is re-read: fixed upstream → delete
it (and its question when no note is left), else update the pinned values. A new automatic note gets a question (or an
exclusion with the reason) after a check of the engine rules above and the plugins; a vanished one (fixed upstream)
loses its map entry. A changed `PLUGIN_MENTIONS_REVIEWED` list means reading the new plugin text for that skill. The
mod-author question list is rebuilt from `SKILL_NOTE_QUESTIONS`, the bundle and the question-only items.

## Skill levels

The calculator evaluates a skill's tooltip lines at any skill level (1–110) from the game's own formulas, shipped in `skillcalc.json`. It is pure TypeScript (`src/features/game-data/engine/
skillCalc/`), shared by the bundle builder (Node) and the browser, which loads the bundle lazily where the calculator
is shown.

110 is the game's skill level cap, not a community estimate: the engine clamps a skill's effective level (hard points
plus every +skills bonus) to experience.txt `MaxLvl` (D2MOO `SKILLS_GetSkillLevel` → `DATATBLS_GetMaxLevel`), the
character level cap, which ESR raises to 110 (vanilla: 99). Higher totals count as 110. The value lives in one constant
(`game-data/constants/levelCap.ts` `GAME_LEVEL_CAP`, behind the calculator's `MAX_LEVEL`, the item-line peek's
`LEVEL_CAP`, builds' `LEVEL_MAX`, Best Base's character level and My Character's buff and what-if levels);
`runtimeConstants.test.ts` checks it against skills.json `maxLevel` and charsheet.json's experience table, so a new
`MaxLvl` fails the update. Only charge and chance-to-cast levels are lower (1–63: a 6-bit param field).

### skillcalc.json

`SkillCalcBundle` (`engine/schema.ts`), built by `build/bundleSkillCalc.ts`:

- **skills**: one record per skilldetails.json skill, same order. `lines` = the shown skilldesc lines in file order
  (`evaluateSkill` / `skillTable` return them in tooltip order, see "Line order"):
  `desc1..6` (the per-level block), `dsc2-1..5` (pinned lines, may still vary), `dsc3-1..7` (the synergy block), each
  with its line function `type`, texts `a` / `b` (indexes into `texts`), formulas `ca` / `cb`, the flags `ulvl` /
  `blvl`, `noHardPoints` (see "Which lines are shown"), `summonLife` (line function 13: the summon's monstats.txt `minHP` in Normal / Nightmare / Hell) and `check`
  (a short reason when the line's semantics are not checked in game yet, see "Which lines are shown"). `maxHardPoints` = skills.txt `maxlvl` for class skills, 0 for item skills (items never give hard points).
  `synergies` = the skills.txt ids of the skills the dsc3 "Receives Bonuses From" lines name (skilldetails.json
  `synergies` that resolve to a skills.txt row other than the skill itself; `*Passive` / `*Control` rows excluded).
  `unlistedSynergies` = other skills of the same class tree whose points the shown lines read without the tooltip
  listing them (Weaken reads every curse's hard points through Attack's `calc1`; Werewolf reads Lycanthropy), kept only
  when that skill alone at its cap (the other inputs at 0, ascendancy gates at 0) changes a shown line at a sample
  level: Fire Ball reads Zap, Conduit, Storm Nexus and Static Focus only behind `skill('Eschuta Temper Passive'.lvl)>0`,
  so it has none. ESR 3.4: 62 skills, 212 inputs (3.3.04: 64 / 214; 69 / 231 while the summon life lines were shown: they added Blood Oath, Bone Mastery and Call of the
  Wild; Legendary Arrow's Weapon Damage line Pierce). Other classes' skills are left out
  (only Elemental Nova and Fist of the Heavens read any), as are `*Passive` / `*Control` rows and item skills. Flags: `scalesWithCharLevel`, `scalesWithHardPointsOnly`, `weakerWithoutHardPoints`, `hiddenStatLines`, `hiddenOtherLines`, `itemEffect`.
- **rows** / **missiles**: the skills.txt / missiles.txt rows the shown lines' formulas can read on any branch
  (`collectFormulaRefs`: formula columns, `skill()` / `sklvl()` / `miss()` targets and skilldesc descmissiles,
  transitively), each cut to those columns; numbers as numbers, formulas as text, blank / 0 cells left out. Synergy
  rows (listed and unlisted) also carry `maxlvl` (the input cap). descmissile1..3 are copied from skilldesc onto the skill row.
- **texts**: every line text once (format strings and skill names through the strings).
- **unknownStats**: `stat('x')` names of the bundle's formulas that itemstatcost.txt lacks (read as stat 0, strength);
  left out when there are none (ESR 3.4).
- **facts** (per record) / **factStats**: the per-level facts, the values from skills.txt the tooltip does not show,
  and the itemstatcost.txt rows their stat facts render with (see "Facts from the game files"). Their formulas are
  part of the row cut (`collectFormulaRefs`), the self-check and the formula warnings like the lines'.

Size: 432,503 bytes, 58,418 bytes gzip -6 (431,738 / 58,323 before `noHardPoints`, 2026-11-25; 419,151 / 56,860 before the facts, 2026-11-15; within the 450,000
`bundleIntegrity` cap).

A self-check at build time evaluates the shown lines again from the cut rows and warns
(`skillcalc: the cut rows change …`) on any difference. The builder also warns on every formula cell in the bundle
where the game's compiler ignores part of the formula (`stopped at "&"`, an unclosed `(`, left-over values) and on
`stat('x'.…)` names that are not in itemstatcost.txt (a trailing space: `'item_demondamage_percent '` on the DEFUNCT
ballistas, not in the bundle; the game resolves an unknown link name to index 0, and so does the calculator:
strength).

### Evaluator

`engine/skillCalc/parse.ts` (a port of the game's Fog compiler that builds a tree, cached per text), `evaluate.ts` (`CalcRun`: the code
tables, damage helpers, reads), `lines.ts` (line functions), `text.ts` (printf with marked numbers, `bottomUp`),
`index.ts` (public API). Semantics follow D2MOO (`SKILLS_GetSpecialParamValue`, `SKILLS_GetMin/MaxElemDamage`,
`SKILLS_GetElementalLength`, `SKILLS_GetManaCosts`, `D2Common_11033`, `MISSILE_GetSpecialParamValue`, Fog `Calc.cpp`) and
the D2R Data Guide's SkillCalc / MissCalc code lists:

- 32-bit integer math, `/` truncates toward 0, `x / 0` = 0, `^` repeated multiply (exponent ≤ 0 → 1), comparisons
  give 1 / 0, `cond ? a : b`, `min` / `max`.
- **Parsing = the game's compiler** (D2MOO `DATATBLS_CompileExpression`, `DATATABLS_CheckPrecendence`,
  `DATATBLS_Evaluate_HandleNewOp`), ported in `parse.ts`, not a conventional grammar. Arithmetic and comparisons bind as
  usual (left-associative, `-2^2` = `(-2)^2`), but the ternary (precedence 22) is pushed above anything pending, `?`
  pops only a previous ternary, `:` pops nothing, and any operator after the else-operand applies the ternary first:
  `a < b ? c : d` = `a < (b ? c : d)`, `-(x) ? 0 : y` = `-(x ? 0 : y)` (Cloak of Shadows: Enemy Physical Resist −10%
  at level 1), `(c ? 5 : 0 + lvl/5)` = `(c ? 5 : 0) + lvl/5` (Sharpened Focus: −14% / −24% at level 20), and the
  Spirit / Dire Wolf `petmax` chain. `-` is a negation only when no value precedes it (`?`, `:`, `,`, `(`, `)` and `^`
  keep that state, so `c ? 1 : -x` subtracts). An operator with too few values on the stack fails the formula (shown
  as `parse`); an unknown character (`&`, `_`, a lone `=`) ends the formula; an unclosed `(` stops the evaluation there.
  Tests pin these cases (`evaluate.test.ts`, `bundleIntegrity.test.ts`); a second independent port agrees on all 1029
  bundle formulas. D2MOO's evaluator has no `break` after `AST_Ternary`, which would return right after the first
  ternary; this is most likely a transcription slip (ESR's formulas would then mostly show the ternary alone), not
  verified, so the calculator evaluates the whole formula.
- Codes (D2R's own skillcalc.txt / misscalc.txt tables, blizzhackers/d2data `skillcalc.json` / `misscalc.json`):
  `lvl`, `blvl`, `ulvl`, `par1..par9` / `pa10..pa20`, `ln12/34/56/78/91/21/43/65/87/92` (`a + (lvl-1)·b`, 0 at level
  ≤ 0; 43 = Param13/14 … 92 = Param19/20), `dm12…` the same pairs (`a + (b-a)·(110·lvl/(lvl+6))/100`, capped at b, so
  every dm value stops at level 60), `clc1..9` and `clc0` (= calc10), `ast1..6`, `pst1..9` and `ps10..ps14`
  (passivecalc10..14), `len`, `rng`, `pets`, `skpt`, `toht`, `usmc` / `mana` / `mps`, `edmn` / `edmx` / `edns` /
  `edxs` / `enma` / `exma` / `enms` / `exms`, `edln` / `edma`, `pnma` / `pxma` / `pnms` / `pxms`, `m1en..m3el`,
  `m1rn..m3rn`, `m1eo` / `m1ey`, `m1nm..m3xm` ("with Elemental Mastery": = `m1en` / `m1ex` for a bare character, like
  `enma`), `mael` (the caster's elemental mastery %, 0); missile codes add `rad` (the `Radius` column, a formula in
  D2R: Miasma Chains' cloud). **Codes are matched on their first 4 characters** (D2MOO `sub_6FD49990` packs
  `szCode[4]`): `par34` (Bone Wall calc2) reads `par3`, `clc10` / `pst10` read `clc1` / `pst1`. `m2eo` / `m2ey` /
  `me3o` / `me3y`: D2MOO picks descmissile1 / 2 (`(code-43)/3`, its own TODO calls it a copy-paste error), the Data
  Guide descmissile2 / 3; the calculator evaluates both and uses the value when they agree (Overseer Volley's cold line:
  firebolt = coldbolt), else refuses it (its lightning line: coldbolt ≠ lightbolt). Refused mastery codes: `math` /
  `madm` / `macr` evaluate the skill's own passivecalc whose passivestat is a melee / throwing mastery stat
  (`D2Common_11032`; ESR uses none), `mapi` / `manc` are D2R codes D2MOO does not cover (ESR uses neither).
  Functions: `skill('X'.code)` (X's code at X's level), `sklvl('X'.a.b)` (X's b at this skill's a), `sksrc('X'.lvl)`,
  `stat('x'.accr|base)`, `miss('m'.code)` (missile code at this skill's level), `min`, `max`, `rand`.
- **Unknown link names compile to index 0** (Fog `DATATBLS_ResolveConstantLink`: not found → constant 0):
  `skill('Unknown'.x)` reads skills.txt row 0, Attack (assumed level 1 on every character, as the base skills: an
  in-game check), `stat('unknown'.accr)` stat 0, strength (`unknownStats`). Both are recorded (`reads.unknown`) and the
  line gets a `check`. For `skill()` / `sklvl()` the game first tries the name's first 4 characters as a skillcalc code
  (D2MOO `sub_6FD49990` falls through to the code linker) and reads row 0 only when that fails; a name starting with a
  code ("lvl…", "mana…") would read that code. Not modelled: ESR 3.3.04's one unknown name, "Lumb…", was no code (Hatchet
  Flurry's `skill('Lumberjack Passive'.lvl)`, no such row, always 1: a permanent +2 axes). ESR 3.4 replaced it with
  `stat('hatchetflurryaxebonus'.accr)`, so no formula names an unknown skill any more and the axes line is shown.
- Damage: per-level damage for levels 2-8, 9-16, 17-22, 23-28 and 29+ (`L1..L5`, linear from 29 on); skill elemental
  damage `(EMin + bonus) << HitShift`, then `EDmgSymPerCalc` % (for the minimum only when above 256 or `EMinLev1` ≠ 0);
  missiles apply their synergy % before the shift. Elemental length: `ELevLen1` for 2-8, `ELevLen2` for 9-16,
  `ELevLen3` from 17, + `ELen`, + `ELenSymPerCalc` % (frames, 25 per second). Mana `(mana + (lvl-1)·lvlmana) <<
manashift` in 256ths (minmana applies when casting, not in the tooltip). Skill-only physical damage `pnma` / `pxma`:
  `MinDam` + bonus, + `DmgSymPerCalc` %, `<< HitShift`; skills with `Kick` use strength + dexterity.
- Every read is recorded (stats, `ulvl`, own and other skills' points, `rand`, refused tokens). A refused token gives
  0 and makes the line `unavailable`: the calculator never shows a number it cannot stand behind.

### The character

- `level` = skill level with +skills; own hard points `blvl` default `min(level, maxHardPoints)` (0 for item skills).
- `charLevel` (`ulvl`) default 110.
- Other skills: hard points from the synergy inputs (default 0); their level (`.lvl`, which in game includes +skills,
  D2MOO `SKILLS_GetSkillLevel(…, TRUE)`) = their hard points + `skillBonus` for those with ≥ 1 hard point, or the
  caller's `skillLevels`. Builds pass the "+Skills from gear" as `skillBonus` and My Character the sheet's levels with
  every bonus, both only while the synergies are the build's / character's own points (with "Max all" or edited
  points, `.lvl` = those points). Builds apply the one gear number to every learned skill, whether the gear gives +all,
  +class, +tab or +single skills (an approximation). The Skills page passes neither: `.lvl` = hard
  points, a simplification (26 class skills are read with `.lvl`: Curse Enhancement, Scosglen Empowerment, Trap
  Augmentation, Command Mastery, Demonic Mastery …). The base
  skills Attack, Kick, Throw, Unsummon, Left Hand Throw / Swing are at least 1. `skill('X'.clc3)` of a skill the
  character lacks is evaluated at level 0 (params and calcs still evaluate, `ln12` / damage / mana give 0), as in the
  engine.
- Every stat is 0 (no items, no ascendancy, no passive masteries, `playermode` 0) except the unit stats the game starts
  at 100 (`BARE_CHARACTER_STATS`: `attackrate`, `velocitypercent`, `otheranimrate`): Attack's `calc5` reads
  `stat('attackrate'.accr)-100`, which made Maelstrom Cascade's javelins per second drop to 0 at level 40 with 0. ESR
  uses many stats as 0/1 toggles or gear counters (`weaponmastery`, `item_corrupted`, `item_skill_cooldown`,
  `randomgenerator`, `skillcontrol*`); at 0 the value is the bare character's tooltip.
- `difficulty` (summon life only) default Hell (`DEFAULT_DIFFICULTY` 2, the endgame): only Bone Wall / Bone Prison and
  Shadow Warrior / Master differ by difficulty. Their results and table rows carry `difficulty`, and the UI labels the
  value "(Hell)" (`difficultySuffix`: "Life (Hell)", "Life: 2685 (Hell)" in the headlines); their `check` gives the
  Normal / Nightmare base life.

### Which lines are shown

The builder evaluates every line at levels 1..110 in three states: no synergies, every listed synergy at its `maxlvl`,
and every class-tree skill the line reads (of any class, repeated while new reads appear) at its `maxlvl`. ESR's
ascendancy / item passives (`*Passive`), `*Control` rows and item skills stay at 0 in every state, so their gated lines
stay hidden. The third state keeps Fire Claws' and Fury's resist lines, Poison Weapon's and Bone Armor's bonus lines,
Reap Souls' poison resist, and Werewolf / Werebear's Max Life (+96% with Lycanthropy at 20). A line is left out (counted in the manifest, `skillCalcHidden*`, and on the skill) when:

| Reason        | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine`      | line function 31 (difficulty divisor), 34 (summon damage), 56 (book quantity); 13 (summon life) without a `noRatio` monstats.txt row for the skill's `summon` (none in ESR 3.4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `type`        | a line function the calculator does not format                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `string`      | texta / textb missing from the strings and from strings-legacy (the fallback)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `format`      | the text has more placeholders than the line function fills                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `parse`       | a formula it reaches does not parse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `unsupported` | a formula it reaches uses an unknown code / function / missile, text in a numeric column, a recursion (a formula column read again while it is being evaluated, or 40 levels deep), more than 200,000 formula nodes in one formula (`steps`), or an ambiguous code whose two missiles differ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `random`      | it reaches `rand(a, b)` with a < b (the engine rolls; a tooltip value would be one roll). `rand(a, a)` = a                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `stat`        | **its value changes when the character stats are set**: strength, dexterity, vitality, energy, life, mana, stamina (pools full), level, experience, defense, attack rating are set to two probe value sets at 14 sample levels; if any value differs from the all-0 state the line is about the character, not the skill (Righteous Fire's damage from max life, Wisdom of Athulua's per-attribute bonuses). Those stats are never 0 on a real character, unlike gear / toggle stats. A stat read that the line does not depend on (Might's `maxhp/25600` behind an ascendancy gate, `hitpoints·3 < maxhp` at full life) keeps the line. `hiddenStatLines` on the skill tells the UI how many lines depend on character stats                                                                       |
| `gated`       | every number in it is 0 at every level in all three states: ESR's ascendancy / item gates (a 0-second cooldown without the item effect)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `uncertain`   | owner rule 2026-11-15 ("if something is hard to tell / risky / high chance of not being right, we don't want that"): every summon life line (line function 13: the formula is the Data Guide's, but whether the tooltip shows monstats `minHP` or `maxHP` is unknown: 23 lines), a text only in strings-legacy (Bind Demon's "Mana Cost: %d per second": the game may show the key), a formula that reads an unknown skill or stat name (ESR 3.3.04: Hatchet Flurry's axes, `'Lumberjack Passive'` reads Attack like the game, or 0; fixed in 3.4). ESR 3.3.04: 25 lines (`skillCalcHiddenUncertain`), ESR 3.4: 24; the build result lists them with the reason (`uncertainLines`), and they are on the owner's check list. `keepUncertain: true` keeps them with their `check` (the fixture tests) |     |

Kept lines get `ulvl` when the value differs between character level 1, 55 and 110 at a sample level (only 3 skills:
Venom, Hex Purge, Eldritch Blast), `blvl` when it differs between the default hard points and 1 hard point at a sample
level (ESR passives that scale with hard points only: Lycanthropy, Molten Focus, Critical Strike, …).
`noHardPoints` when the line is not `blvl` but differs between 0 hard points and the default at a sample level (a
step at the first hard point, `(blvl<1)?(750+500*lvl):(3000+500*lvl)`: levels only from items or an oskill), class
skills only, and only when every number is lower with 0 (absolute values) and the text is no mana cost, cooldown or
delay; any other difference is a `skillcalc: … differs with 0 hard points …` warning (none in ESR 3.4). The record
then gets `weakerWithoutHardPoints`. ESR 3.4: 14 skills (`skillCalcWeakerWithoutHardPoints`; 15 at 3.3.04, with Energy
Shield, which has no duration since the 3.4 rework), all on one line:
the Duration of Fire Armor, Enchant, Meteor Shower, Shock Armor, Shiver Armor, Holy Armor, Shout,
Battle Orders, Battle Command, Burst of Speed, Fade, Shade Armor and Venom (50 s instead of 140 s at level 1), and Soul
Reaper Mastery's Bone Nova Chance (0% instead of 10%).

With `keepUncertain` a kept line gets `check` (a short reason; the UI shows "Not checked in game yet" with it) for the
`uncertain` reasons above; the generator hides those lines instead, so ESR 3.4 ships none (`skillCalcChecks` 0,
`skillCalcSummonLifeLines` 0, `skillCalcLegacyStrings` 0). Everything shown is well-founded but not compared in game
yet ("About these values"). Also hidden: Overseer Volley's lightning
line (ambiguous `me3o`), Plague Javelin's descmissile `plaguejavsplash` (not in missiles.txt), the string that
exists nowhere (`physicaldamagewhilewwdesc`, on Fire Whirlwind and since ESR 3.4 Magic Whirlwind; the `shurikennumber`
warning of 3.3.04 is gone), 10 stat lines and 93 gated ones (83 at 3.3.04).

### Line functions

`lines.ts` formats the line functions ESR uses: 74 `printf(a, calca)`, 75 `printf(a, calca, calcb)`, 76
`printf(a, b, calca)` (synergy lines), 77 `printf(a, b, calca, calcb)`, 79 `printf(a, b, calca / calcb)`, 36
`calca / calcb` (calcb blank = 1) with texta when the shown value is exactly 1 and textb otherwise (texta when there is
no textb), 40 header `printf(a, b)` with `calca` = colour, 18 text, 78 `printf(a, b)`, 25 `a + b`, the old 3
(`a + value + b`), 4 (`a + "+" value`), 5 (`a + value`), 6 (`"+" value + a`), 63 (`a: +value% b`) and 67
(`a: +value b`), and 13 summon life (`printf(a, life)`, life = `summonLife[difficulty] × (100 + calca) / 100 +
calcb`, integer math; the Data Guide: "multiplies this value with [desccalca] as a Life Percent bonus or adds …
[desccalcb] as a Life Add"; the 22 summon life lines (22 skills, 20 monstats rows) all read `noRatio` rows, so monstats `minHP` is used without a monster level
and no pet level is needed). printf knows the `+` and `-` flags (`%-d`: Conviction's "Holy Fire: -1% Fire resist per
level"). 3-6 and 63 follow the Phrozen Keep SkillDesc.txt File Guide (`4 '%s+%d',desctexta,desccalca`,
`6 '+%d%s',desccalca,desctexta`): types 4 and 6 print no textb, so Vigor of the Ancients shows "+76 to Vitality" (its
textb " percent" is dropped). The guide's 67 (`'%s+%d%s'`) would print "Lycanthropy+1Second per Level", so 67 keeps the
63 layout. Multi-line strings read bottom-up, like skilldetails.json's lines.

### Line order

`evaluateSkill` and `skillTable` return the lines top to bottom as the tooltip draws them: the dsc2 block bottom-up
(the last dsc2line first), the desc block bottom-up (descline1 last), then the dsc3 block top-down. Evidence: the
Phrozen Keep SkillDesc.txt File Guide ("desc and dsc2 add their lines to the description from bottom to top while
dsc3 goes from top to bottom"; layout: name, long description, dsc2 lines, current / next level desc lines, dsc3
lines) and the data: descline1 is the Mana Cost line of most skills, which the game shows last in the level block.
skilldetails.json `lines` (the fallback without the calculator) use the same order.

### Public API (`engine/skillCalc/index.ts`)

```ts
const index = indexSkillCalc(bundle); // cached per bundle object
const skill = index.record('Fire Ball'); // SkillCalcSkill | undefined
defaultContext(skill, { level, hardPoints?, charLevel?, synergyPoints?, skillBonus?, skillLevels?, difficulty? }); // a bare character
evaluateSkill(skill, index, ctx); // SkillLineResult[]: key, block, type, text, values, before/span/after, color?, unavailable?, check?
skillTable(skill, index, [1, 20, 30, 50, 110], { synergyPoints, charLevel }); // SkillTableRow[]: label, cells, varies, check?
synergyInputs(skill, index); // [{ id, max, listed }]: listed synergies, then unlistedSynergies, once per skill id
maxSynergyPoints(skill, index); // every synergy input (listed and unlisted) at its cap
tooltipOrder(skill.lines); // lines top to bottom as the tooltip draws them
itemTriggerInfo(skill); // { value: 'yes' | 'unknown', reason }
```

`itemTriggerInfo`: skills.txt `ItemEffect` is the server function the game runs when an item event (chance to cast on
striking, when struck, …) triggers the skill (Data Guide). Set → yes (352 of 497, `skillCalcItemEffect`). Blank → unknown, not no: ESR grants
Maelstrom Cascade Proc as a chance-to-cast with a blank ItemEffect. Whether _using_ a skill fires on-striking procs has no
column: it depends on the skill's server function and damage path in the engine, so the calculator does not say.

### In-game checks

The calculator's numbers come from the game files and the community's descriptions of the engine; none of the lines
below has been compared with the game yet. The in-game tooltip shows the current and the next level, so a low-level
character (or one with known +skills) can check them. Bare character (no items, no ascendancy), no synergies unless
stated; "Level (hard pts)" gives the skill level and, in brackets, the hard points when they differ. Fill in "Result"
after checking.

| Skill                                              | Level (hard pts)  | Line                              | We show                                                                                         | Look for                                | Result |
| -------------------------------------------------- | ----------------- | --------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------- | ------ |
| Blizzard                                           | 1                 | Radius                            | 5.3 yards                                                                                       | type-36 decimals: 5.3 vs 5.33           |        |
| Fire Ball                                          | 2 / 20            | Mana Cost                         | 5.5 / 14.5                                                                                      | half-mana display                       |        |
| Multiple Shot                                      | 10                | Mana Cost                         | 3.3                                                                                             | rounding of 3.33                        |        |
| Raise Skeleton                                     | 1                 | skeleton count                    | "1 skeleton total"                                                                              | singular text at exactly 1              |        |
| Blizzard                                           | 1                 | Cooldown / Cold and Freeze Length | "1 second" / "1 seconds"                                                                        | the second is ESR data (textb = texta)  |        |
| Multiple Shot                                      | 10 (next 11 = 14) | Missiles                          | 13                                                                                              | dm integer math: 13 vs 14               |        |
| Fade                                               | 1 (next 2 = 42%)  | curse duration                    | 34%                                                                                             | dm: 34 vs 35                            |        |
| Fire Ball                                          | 1                 | line order                        | text, Radius 4, Resist −10%, Fire Damage 10-20, Mana Cost 5 last                                | bottom-up desc block                    |        |
| Reap Souls                                         | 1                 | dsc2 order                        | "Requires Polearm or Knife", "0% … Magic", "50% Weapon Damage", "Up to -0% Enemy Poison Resist" | dsc2 bottom-up                          |        |
| Cloak of Shadows                                   | 1 / 2             | Enemy Physical Resist             | −10% / −11%                                                                                     | a conventional parser would give +10%   |        |
| Sharpened Focus                                    | 5 (5) / 8 (5)     | Phys / Elem resists               | −6% / −12%; at 8: −6% / −13%                                                                    | old parse gave −5% / −11%               |        |
| Vigor of the Ancients                              | 1 / 6 (5)         | Vitality                          | "+10 to Vitality" / "+23"; run speed +10% / +14%                                                | no "percent" in the text                |        |
| Feral Rage                                         | any               | synergy                           | "Lycanthropy: +1 Second per Level"                                                              | type-67 layout                          |        |
| Raise Skeleton                                     | 1 / 2             | Physical Damage                   | 4-4 / 12-12                                                                                     | min-min as the data says?               |        |
| Hellfire Lance                                     | 1                 | Cooldown                          | not shown                                                                                       | is a cooldown line shown?               |        |
| Overseer Volley (Shenk's Mask, oskill 10-30)       | 10                | Avg Lightning / Cold              | Lightning hidden; Cold 225-375; Fire 225-375, Mana 38                                           | Lightning 412-600 or 225-375 (`me3o`)   |        |
| Maelstrom Cascade                                  | 40                | Javelins per Second               | 1 (base attackrate 100)                                                                         | 1, not 0                                |        |
| Fire Ball + 5 Fire Bolt                            | 1 / 2             | Fire Damage                       | 13-26 / 15-31 (no synergy 10-20 / 12-24)                                                        | synergy % applied                       |        |
| Frenzy + Warpath (combo bonus)                     | 20 (19) + 1 gear  | Frenzy's weapon damage            | the combo needs 20 hard points in both: not active at 19 + 1                                    | the +25% bonus off until 20 hard points |        |
| Fire Ball (oskill) in Werewolf                     | any               | Forms (fact)                      | "Not in Werewolf, Werebear, Elemental Form" (restrict blank)                                    | not castable while shapeshifted         |        |
| Fanaticism                                         | 1                 | Active in town (fact)             | Yes (InTown 1)                                                                                  | the aura works in town                  |        |
| Werewolf                                           | 1                 | Cooldown (fact)                   | 1 s (localdelay 25)                                                                             | a 1 s casting delay after the shift     |        |
| Valkyrie                                           | 20                | Summon skill (fact)               | Dodge level 4 (lvl/5)                                                                           | the Valkyrie dodges as with Dodge 4     |        |
| Fire Mastery (oskill)                              | 20                | Fire Spell Damage (fact)          | +60% (passivecalc1 ln12)                                                                        | the character sheet / damage            |        |
| Kick                                               | any               | +All Skills (fact)                | Not raised (enhanceable 0)                                                                      | +All Skills items leave it at its level |        |
| Whirlwind                                          | any               | Interrupted by hits (fact)        | No (interrupt blank)                                                                            | hits do not stop the spin               |        |
| Raise Skeleton + 5 Raise Skeletal Mage             | 20                | Summon skill (fact)               | Raise Skeletal Mage, level 5                                                                    | the skeletons use the mage's skill at 5 |        |
| Unsummon (0 mana) + on-casting proc item           | any               | Triggers “on Casting a Skill”     | not said (0 mana: does a cost of 0 "pay its cost"?); Fire Ball: Yes                             | the proc fires on Unsummon or not       |        |
| Fire Ball from item charges + on-casting proc item | any               | Triggers “on Casting a Skill”     | Yes for the skill; not said for a cast that spends a charge instead of mana                     | the proc fires on a charge cast or not  |        |

What the rows test: type-36 decimals (one decimal at most, rounded) and the singular text at exactly 1 are from vanilla
memory and the Data Guide; the line functions 5 / 6 / 67 and the line order (dsc2 / desc bottom-up, dsc3 top-down) from
one community guide and the Mana Cost convention; the compiler quirks (ternary, minus) from D2MOO's port of Fog;
Raise Skeleton (and Fire Golem) "Physical Damage" use `pnma` for both values in ESR's skilldesc (shown as the data says:
4-4, 204-204); summon life (type 13) follows the Data Guide's one-line description and D2MOO's monstats reading
(`noRatio`: minHP / maxHP as written); whether the tooltip uses minHP and the current difficulty is open.

Other assumptions, not checked yet:

- The D2R codes come from D2R's own code tables (d2data `skillcalc.json` / `misscalc.json`: `clc0` "The calc10 field
  value", `ln43` "pa13 + (lvl - 1) * pa14", `m1nm` "… with Elemental Mastery", `rad` "The Radius field value"), not from
  engine code; `dm43…` use the `dm12` integer math (the table's description has one division). `sksrc('X'.lvl)` is
  read like `skill('X'.lvl)`, `sklvl('X'.a.b)` by its name. missiles.txt `Range` and `Radius` hold formulas in ESR
  ("90+25*lvl", no `LevRange`): evaluated as a missile formula at the skill level.
- The old line functions 3 / 4 / 63 (one community guide, "a first pass") and the D2R 79 (inferred from its texts).
- Meteor Sentry's average fire damage divides by 25 where vanilla's Meteor lines divide by 100 (4×): shown as ESR writes
  it (a question for the mod author).

## Facts from the game files

Owner decision 2026-11-14: every skill gets a labelled "From the game files" block of what skills.txt says and the
tooltip does not, also skills that have a description. Field labels and values from the files only, never prose of
ours; stats use the official item texts (itemstatcost descfunc, `engine/stats/descfunc.ts`). Built by
`build/skillFacts.ts` (A7 research, 2026-11-14). **Owner rule 2026-11-15: "if something is hard to tell / risky /
high chance of not being right, we don't want that"**: after the facts review (R-facts, 2,308 verdicts) every fact
whose meaning is uncertain was removed rather than shipped with a mark; the removed ones that can be checked in game
are on the owner's check list. The values that stay are for a bare character (item stats at 0: cooldown reduction,
trap limit, faster cast rate), the same convention as every calculator line.

### Fixed facts (skilldetails.json `facts`)

| Field              | Columns                                                  | Shown as (About tab)                                                                                                                                                            | Skills |
| ------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `speed`            | `anim`, `seqtrans`                                       | Speed: Cast rate (FCR) · Attack speed (IAS) [, throw / kick / sequence] · Cast rate (FCR), sequence · Special animation, with the official Frame Table link (`FRAME_TABLE_URL`) | 302    |
| `weapon`           | `itypea1-3`, `etypea1-2` (not), `itypeb1-3` (other hand) | Weapon: Melee Weapon / Polearm or Knife · not Missile Potion; Other hand (types.json names)                                                                                     | 101    |
| `inTown`           | `InTown`                                                 | Usable in town (an aura: Active in town): Yes / No                                                                                                                              | 344    |
| `forms`            | `restrict`, `State1-3`, states.txt `restrict`            | Forms: Not in Werewolf, Werebear, Elemental Form (`human`, restrict 0) / Any form (1) / Only in Werebear (2) / Ends the form (3) / not while (4, see the plugins)               | 302    |
| `button`           | `leftskill`, `rightskill`                                | Mouse button: Right only / Left only                                                                                                                                            | 5      |
| `notInterruptible` | `interrupt` blank / 0                                    | Interrupted by hits: No                                                                                                                                                         | 28     |
| `alwaysHits`       | `alwayshit`                                              | Always hits: Yes                                                                                                                                                                | 12     |
| `targets`          | `TargetCorpse`, `TargetAlly`                             | Can target: Corpses, Allies                                                                                                                                                     | 20     |
| `notAllSkills`     | `enhanceable` 0                                          | +All Skills: Not raised                                                                                                                                                         | 4      |
| `summon`           | `summon` → monstats.txt `NameStr` (not pettype `none`)   | Summons: Valkyrie                                                                                                                                                               | 31     |
| `procTarget`       | `ItemTarget` 1-3 (with an ItemEffect or a proc grant)    | Items tab: "Item procs target: You (the caster)" (1) / A random location within a radius of 20 (2) / A random nearby corpse (3)                                                 | 42     |
| `castOnCast`       | `anim`, `aura`, `mana`, `lvlmana` + cast-on-cast.toml    | Triggers “on Casting a Skill”: Yes (cast animation, pays a mana cost; cast-on-cast.toml) / No (auras never do; cast-on-cast.toml)                                               | 208    |

ESR 3.4, of 508 skills; 363 have at least one (the others: passives, and skills only item procs cast, have none
and say "No other fixed facts in skills.txt."). Left out on purpose:

- **Passives**: speed, town, forms. **Auras**: speed and forms (restrict-state-block.toml: "Auras and passives
  are never blocked: the game classifies them as an aura or a passive before it reads the restrict column").
- **Skills only item procs cast** (class-less, every grant a chance to cast, `isProcOnly`): speed, town, button,
  interrupt and weapon (whether an item-triggered cast checks them is not known), forms unless `ItemUseRestrict`
  = 1 (none sets it).
- **Hireling copies** (`origin: 'mercenary'`): speed, town, forms, button, interrupt (a monster plays `monanim`; town
  and shapeshift are player rules).
- skills.txt `range` (h2h / rng / both): the Data Guide says "requires a melee / ranged weapon", but traps, Conduit,
  Kick, Find Treasure and the wereform attacks show it is not that in game (round-2 review 2026-11-15).
- **`castOnCast`** only where the config settles it (see "ESR's loader plugins"): `true` on 166 skills (anim SC = the
  cast animation, mode 10; not an aura or passive; a mana cost above 0 at every level 1..110), `false` on the 42 auras
  (class and item auras; 41 at ESR 3.4, where no item grants Cold Damage Aura any more). ESR 3.4's item-aura copies of
  class skills (Burst of Speed Aura, Fade Aura, Shade Armor Aura, Venom Aura: rows without `aura` 1 that only the
  Treachery runeword grants, as auras) get no speed, button, forms or `castOnCast` fact (`isItemAuraOnly` in
  `build/skillFacts.ts`): the item keeps them on, nothing casts them. A `restrict` 2 / 4 rule that names a state no
  skill sets is left out with a `skillfacts:` warning (3.4: Fanatic Swing, restrict 4 with `dragonstaff`). No line for a 0-mana cast (Unsummon, Omnipotence, Life Pact, the skill scrolls: whether a
  cost of 0 "pays its cost" is open, an in-game check), a cost that reaches 0 (Teleport: mana 80, lvlmana −1, 0 from
  level 81; `minmana` is not read), sequences (anim SQ, also seqtrans SC: the caster plays the sequence mode, not
  mode 10), attacks, throws, kicks and special animations (the config only names the cast animation; MODIFIERS.md keeps
  attack skills as a caveat), passives, skills only item procs cast ("item procs … never trigger it") and hireling
  copies. Only the "on casting" half: whether using a skill fires on-striking procs stays unsaid (see `itemTriggerInfo`).
  Charges are not told apart: a charged cast spends a charge, not mana, and the fact is per skill.
- `ItemTarget` 0 / blank and 4 ("the attacker"): for an on-striking proc it reads as yourself. Bone Wall / Bone
  Prison's `summon` (pettype `none`, "an evil force" is a placeholder). Not `UseAttackRate` (it only updates the attack
  speed after the skill). A form is named by the skill whose `aurastate` the state is (wolf → Werewolf).

### Per-level facts (skillcalc.json `facts`)

Evaluated with the calculator like a tooltip line; they follow the level bar, the quick levels, synergy points,
character level and "All levels":

| Kind       | Columns                                                           | Unit                       | Shown as                                   | Facts / skills |
| ---------- | ----------------------------------------------------------------- | -------------------------- | ------------------------------------------ | -------------- |
| `stat`     | `aurastat1-6` / `aurastatcalc`, `passivestat1-14` / `passivecalc` | the stat's units, ValShift | the item text: "+60% to Fire Spell Damage" | 93 / 28        |
| `cooldown` | `localdelay`                                                      | frames / 25 → s            | Cooldown: 1 s                              | 13 / 13        |
| `pulse`    | `perdelay` of an active aura / periodic skill                     | frames / 25 → s            | Pulse interval: 0.4 s                      | 29 / 29        |
| `summons`  | `petmax` (`pets`)                                                 | count                      | Summon limit: 1                            | 7 / 7          |
| `sumskill` | `sumskill1-5` at `sumsk1-5calc`, on a skill with `summon`         | skill level                | Summon skill: Dodge, level 4               | 64 / 22        |

ESR 3.4: 173 facts on 87 skills (20 of the 118 skills without tooltip lines: the masteries, the shrines, …), 27 stats
in `factStats`; ESR 3.3.04: 206 facts on 95 skills (28 of 112), 45 stats. The record stores `{ kind, ca, stat?, name?, ulvl?, blvl?, check? }`; the key
is `fact<position>` (`factKey`). `localdelay`, `perdelay` and `sumsk1calc..sumsk5calc` are in `SKILL_FORMULA_COLUMNS`
(formula columns without a calc code). Size: skillcalc.json 435,650 bytes, 58,754 gzip at ESR 3.4 (432,503 / 58,403 at 3.3.04; the 450,000 cap holds).

Which candidates are kept (`factCandidates` in skillFacts.ts, `keptFacts` in bundleSkillCalc.ts):

- **Classified like the lines**: left out when the value depends on character stats (Devastating Overwhelm's cooldown
  reads strength), reaches an unsupported formula, rolls a random number or is 0 at every level in every state.
- **0 on the page**: 0 at every level with no synergies and with every synergy input at its cap. `factTable` also
  drops a row that is 0 at every requested level (Raise Skeleton's "Raise Skeletal Mage, level N" shows once its
  synergy stepper has points).
- **Another class skill the page has no input for** (`skillCalcFactsHiddenInputs`): a fact whose formula reads a
  class skill that is not one of the record's synergy inputs is frozen at 0 points in it and is left out (Raven's
  Thunderclaws, Summon Grizzly's and Summon Defiler's limits, Concentrate's Berserk).
- **An internal counter** (`skillCalcFactsHiddenInternal`): a stat fact whose formula reads a stat without item text
  (a control / attunement / ramp counter: Primal Savagery's skillcontrol4, Djinn Slayer's attunement, Scosglen
  Resonance, Sigil Lethargy) gives the value at 0 counts.
- **Already in the tooltip** (`shownByLine`, `skillCalcFactsHiddenShown`): a shown level or pinned line has, at one
  value position, the fact's number at every level 1..110 (as shown, truncated, rounded or raw, sign ignored). A
  constant series also needs a related word: the fact's label, or for a summon limit "traps", "ballistas", "total",
  "maximum" and the skill's name ("Traps: 3", "Valkyries: 1"), for a pulse "ticks every" (Holy Fire's "Ticks every 1
  second"). An earlier fact with the same text at every level is a duplicate.
- **Stats**: only the caster's. Not on a skill that summons (`summon` or `pettype` set: a summon skill's stats are
  its pet's; Bind Demon's passivestats go to the bound demon, bound-demon-scaling.toml), not the aurastats of a skill
  with a target state (`auratargetstate`) or of an offensive aura (srvdofunc 66 / 81, aura-zero-results.toml), not on a
  charge / stack skill (srvstfunc 56: Maul, Feral Rage), not of ESR's bookkeeping caster states `pierce` /
  `skilldamagestate` ("100% Chance to Pierce Enemies" for 1.4 s), not the reviewed uncertain ones (`UNCERTAIN`: Warm
  Up's stacking buff, Cleansing, whose tooltip prints 100 minus the stat, Cyclone Armor's +1% mana regen from the
  formula's non-enhanced branch, a stand-in). Not the control and bookkeeping stats
  (`*control*`, `exclusiveskill*`, `progressive_*`, `generictotalmultiplier`, `randomgenerator`,
  `skill_concentration`), a stat without a descfunc / string or with a descfunc that needs a param, nor the poison /
  bleed damage and length stats (per frame in 256ths). ValShift is applied, op 2 / 4 / 5 stats show per level.
- **Pulse**: not of a passive aura (Wild Airs, Wyrm Wrap Chain Lightning: srvdofunc 124, what perdelay drives is
  unclear), not Consume's or Eldritch Blast's (Warlock skill functions the Data Guide does not describe; `UNCERTAIN`). **Summon limit**: not the hydras' (SorDoHydra, srvdofunc 144, reads no petmax: the tooltip's "Max Hydras"),
  not a proc's or Bloodraven Charge Raven's (250, a technical cap). **Summon skill**: only on a skill with `summon`
  (Consume, Hex Purge, Hex Siphon, Sigil Death cast subskills), only by a display name (no `sentry lightning`,
  `HydraMissile`).

**Removed after the 2026-11-15 review** (uncertain meaning; the checkable ones are owner checks): effect durations
(`auralencalc`; srvstfunc 39's `calc2` is mostly the lifetime of ESR's `skilldamagestate` / `pierce` states, and
several contradicted `Duration:` lines), effect radii (search ranges and missile areas contradicted `Radius:` lines;
the aura / curse `rng*2/3` yards are a convention), weapon damage % (SrcDam, also skill-srcdam-calc's calc10: whether
the function uses it varies; Iron Salvo, Pulverize, Dragon Fury contradicted the tooltip), the damage of tooltip-less
skills (the missile may scale or replace the row's damage; with it the peek's damage fallback), stats on summons and
targets (Judgement's resist drop needs the Judgement + Conviction combo), and the fixed facts listed above.

### ESR's loader plugins

ESR's d2rloader plugins (`d2rloader/config/*.toml`) change what some of these columns do. The generator reads three
(`SKILL_FACT_PLUGIN_FILES` in esrSources.ts, `readSkillFactPlugins`; also tracked by `esr:diff` through
esrReferences.ts); a missing file or `enabled = false` is the stock rule:

| Config                      | What it changes                                                                                                                                 | The facts                                                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `restrict-state-block.toml` | restrict 4 = not while a State1-3 state is on; auras and passives are never blocked; item procs follow restrict only with `ItemUseRestrict` = 1 | `forms` `{ notWhile }` (no row uses 4 yet); no `forms` on auras or on skills only item procs cast                  |
| `weapon-block-rules.toml`   | any class weapon blocks with a claw in each hand, a sword in each hand or one two-handed sword                                                  | no `weapon` fact on a skill that sets `passive_weaponblock` (Weapon Block's Hand to Hand columns do not decide it) |
| `cast-on-cast.toml`         | a finished cast fires the `doactive` item event (stat 422 "on Casting a Skill"); `enabled` and `cast_trigger` must both be on                   | `castOnCast` (Yes / No, see "Fixed facts"); none without the file or with either switch off                        |

cast-on-cast.toml states the rule in its header comment, quoted as written: "A cast triggers doactive only when all of
these hold: - the caster is in the cast animation (mode 10) - the skill is not an aura - it is a real cast that pays its
cost, so item procs and aura pulses never trigger it and a proc cannot chain into itself". Mode 10 is the player cast
mode, skills.txt `anim` SC. Owner decision 2026-11-25: shipped from the config before the in-game check (see "In-game
checks", Unsummon).

Read as documentation (rules in the code): `bound-demon-scaling.toml` (Bind Demon's calc1 and passivestats are added
to the bound demon: no stat facts on Bind Demon), `aura-zero-results.toml` (srvdofunc 65 sets aurastat on the caster
and the targets, 66 / 81 passivestat on the caster and aurastat on the targets, 82 passivestat on the caster).
Checked and left as they are: `whirlwind.toml` (`whirlwind_with_bows` only gives a bow a sequence; Whirlwind's itypea
still asks for a melee weapon), `left-click-auras.toml` (the button fact is for active skills only), `petmax-lock.toml`
(a 0 limit is left out anyway), `cooldown-reset.toml` and `crossbow-charges.toml` (localdelay stays the cooldown),
`converted-poison.toml` (poison is left out), `skill-srcdam-calc.toml` and `dynamic-etype.toml` (they changed the
weapon damage and damage facts, which are gone), `forever-states.toml`, `frenzy-speed.toml`, `cast-rate-cap.toml`,
`summon-enhancements.toml`, `sequence-skill-stat.toml`.

### On the page

- **About** starts with "From the game files" (`components/SkillFacts.tsx`, rows by `utils/skillFacts.ts`
  `factRows`), above Skill / Required level.
- **Values**: under the "At level N" lines a muted sub-heading "From the game files (not in the tooltip)" with the
  per-level facts in the same list style; a skill without tooltip lines (Fire Mastery, the Headhunter buffs) gets a
  Values tab through them, and "All levels" includes them. A row label is the stat text around the value without its
  connecting "to" (`rowLabel`: "+60% to Fire Spell Damage" → "Fire Spell Damage").
- **Items**: "Item procs target: …" under the proc note (ItemTarget 1-3 only).
- **Peek**: see "Skill peek on item lines".

## Page

Route `/skills` (`SkillsScreen`, lazy-loaded), nav: Character ▾ → Skills (first), also a chip on the home
page's Character card. The home search lists every skill name (class and item skills from `skilldetails.json`,
same-named variants suffixed like "Amplify Damage (Aura)") and links to `/skills?skill=<id>`.

- **Class pills**: the 8 classes in types.json order plus "Item skills" (with the count of every class-less skill).
- **Trees**: each tab is a card with a 6 × 3 CSS grid; a tile (icon, name, required level) sits at its skilldesc row /
  column. From `lg` (1024 px) the three tabs are side by side and the detail card is a sticky column on the right;
  below that one tab is shown at a time (tab pills) and the card follows the tree (a tap scrolls to it).
  **Column widths** (`SkillTreesLayout`, owner request 2026-11-15: the fixed 22rem card was too narrow, also on wider
  pages): the trees keep about their natural width, `minmax(0,51rem)` from `lg` and `minmax(0,56rem)` from a 1536 px
  page (`@8xl/page`), shrinking first between `lg` and a 1280 px page; the card is `minmax(22rem,1fr)`, the rest of the
  row, so it follows the Page width setting. Card width in px (before → after): 1280 px window 352 → 416 (every mode);
  1920 px Wide / Full 352 → 976; 2560 px Standard 352 → 448, Wide 448 → 1008, Full 640 → 1616 (a build's Skills tab
  on a Standard page breaks out to 1920 px: 352 → 1040 at a 1920 px window). Tiles have 2 px side
  padding, so at 51rem (≈ 73 px of name) only the longest words hyphenate (Overwhelming, Concentration, Thunderclaws,
  Omnipotence, Rejuvenation), as at the old width. Item skill and search result tiles auto-fill the trees' column
  (`minmax(5.5rem,1fr)`). The card is the `skillcard` size container: the text above the tabs keeps `max-w-3xl`;
  grant lists (Granted by, Random skill, Modified by) go to 2 columns from 48rem and 3 from 72rem
  (`@3xl/skillcard`, `@6xl/skillcard`); Values puts the synergies beside "At level" from 56rem (`@4xl/skillcard`);
  About puts the game-file facts beside the skill's facts from 48rem, the notes, mercenaries and masteries below
  across both.
- **Prerequisite lines** (`SkillTreeTab`, owner 2026-11-25, from the in-game wiki overlay gap analysis): a thin line
  from each prerequisite (`reqSkills`) to every skill that needs it, behind the tiles, on `/skills`, the builds pages
  and My Character (they share `SkillTreeTab`). One SVG per tab grid, positioned from the grid alone, nothing
  measured: the rows are `minmax(5.5rem, 1fr)` (all as tall as the tallest tile; they were `auto` before) and the
  columns `1fr`, with a 0.25rem column gap and a 0.75rem row gap (0.25rem before: the line between two tiles of a
  column needs room). The SVG reaches half a gap past each grid edge, so each cell plus its gap is exactly 1 × 1 of
  the `0 0 3 6` viewBox (`preserveAspectRatio="none"`, `vector-effect: non-scaling-stroke`, 1.5 px), and a line runs
  from cell centre to cell centre (`prerequisiteLinks`). Each tile sits on an opaque `bg-card` backing (the marks'
  colours are translucent), so a line shows in the gaps and the empty cells only. Colour `stroke-muted-foreground/50`
  (light and dark), `pointer-events: none`, `aria-hidden` (Requires / Unlocks are in the card). A prerequisite in
  another tab would get no line (none in ESR 3.3: all 173 prerequisites are in their skill's own tab).
- **Selection**: the selected tile is ringed; its prerequisites (transitively) are amber, the skills it unlocks
  directly sky blue.
- **Detail card** (`components/SkillDetailCard.tsx`): a header (48 px icon, name with a muted "(internal name)" when
  the game files give it none, class · tab, "Item skill", "Every character" or "Mercenary skill", one muted facts line
  "Req 12 · Max 20 · Mana 5 (+0.5 per level) · Fire · Aura"; no "Max" for maxlvl 0: Kick, Throw, Unsummon), the builds pages' point controls, the description (a `variantOf`
  copy shows its class skill's text under a muted "Description of Conduit (the class skill):", `sharedDescriptionSource`:
  the copies share the skilldesc row, and Conduit Hireling's fixed 5 bolts do not grow with cast rate; or the
  **ESR skill information page** text when skilldesc has none, with "From the ESR skill information page" under it; or
  the granting item's official text, `itemText`, "From Stormshield's description:" / "From the note on Buriza-Do Kyanon
  (ESR item page):" with the item linked; else a muted "No description in the game files." Owner 2026-11-14: only
  official text, never our own), the **combo bonuses** (`SkillComboBonuses.tsx`, owner request 2026-11-07: the tooltip's "If both A
  and B have 20 levels:" rules matter, so they sit above the tabs instead of muted in About): one amber box (no icon or
  heading, owner 2026-11-07: "too much"; `border-amber-500/50 bg-amber-500/10` like the app's other amber boxes,
  amber-900 / -200 condition), per bonus the condition with the other skills as links that select them (the
  card's own skill bold, a name without an id plain) and the bonus lines (hand-broken lines joined like the
  description), then "Hard points only: +skills from items do not count." Only the skill whose tooltip lists the bonus
  shows it (Eagle Eye's card has none for Splintering Javelin's), as in game. Then three **tabs** (Radix Tabs; the tab is card state, not in the URL, and starts at Values for
  every skill):
  - **Values** (default; left out when the skill has no calculator lines, no per-level facts, no fixed lines and no
    synergies: the card opens on Items; Fire Mastery and the surges have one through their facts since 2026-11-15): see
    "Values per level" below.
  - **Items N** (grants plus random skill properties): "Item procs can cast this skill." / "Unknown whether …" with the
    reason (`itemTriggerInfo`), "Item procs target: …" (skills.txt ItemTarget, see "Facts from the game files"), then **Granted by**, grouped into Usable skill, +Skill levels, Aura when equipped,
    Charges, Chance to cast, Skill scrolls, Mercenaries and Every character; 8 per group, then "Show all N". Each entry
    is the source (linked when it has a page: uniques, sets and set bonuses `?name=`, affixes `/affixes?search="…"`,
    cube families their `href`, ascendancies `/ascendancies?search=`, mercenaries `/mercenaries?hireling=`, perks
    `/specializations?tree=&perk=`; scrolls and "Every character" plain), its kind ("Set bonus", "Affix", "Cube
    recipe", "Ascendancy", …) and `detail`, a small muted "hidden" badge for a hidden property (the badges,
    "(internal name)" and "(by the skill's formula)" are `InfoMark` buttons: the explanation opens in a popover, so
    touch and keyboard reach it, as `NotCheckedMark`), and the grant text with
    its condition ("(2 set pieces)", "(full set)", "(tier 5)", "(25% of the random pool rolls)", "Level 5-25 ·
    Lightning, Normal"); an anointment ("Anointment · Cube recipe · of Berserk") adds a muted line with its item types,
    "On: all 33 weapon item types (except Amazon Bow, Wand, …)" (`slots`). Then **Random skill (N)** on class skills (`randomGrantsOf`: the class's and the any-class
    `randomGrants`, "+5 to a random Sorceress skill (class only)") and **Modified by (N)**: the hidden item powers of
    `modifiedBy`, per source the item, the power's skills.txt id as a muted badge and the item's text (the paragraphs
    that name the skill, `paragraphsAbout`), or "No text in the game files explains it". "Nothing in the game files
    grants this skill." when there is nothing. Every grant except "+N levels (class only)" (a bonus on top of the character's points,
    not a level) gets a muted line with the skill's headline values at the item's level (a range's maximum, no hard
    points: items never give any): the first one or two per-level lines that vary, mana left out, damage lines first,
    then attack rating / defense / life lines, then the others in tooltip order (`headlineKeys`): "Lvl 40 – Fire
    Damage: 260-348 · Radius: 6.7 yards". The line ends in "(no hard points)" when those values differ from the ones
    at the default hard points (`min(level, max level)`, what the calculator uses): both are evaluated per row
    (`grantHeadline`; Venom, Lycanthropy, the masteries …, 34 skills at level 20), not taken from the skill's
    `scalesWithHardPointsOnly` flag. The values follow the current synergy points and character level (no cache across
    renders: the React Compiler would keep one). The level is a button: it sets the calculator's level, switches to
    Values, scrolls the card's top into view (`scrollToTop`: the sticky detail column from `lg`, the page below) and
    shows "Level 40 from Hellmouth · Back to items" under the level bar until another level is picked; "Back to
    items" returns to the Items tab at the scroll position it had (`saveScroll` / `restoreScroll` in
    `useDetailScroll.ts`; the Items tab stays mounted while hidden, so expanded "Show all" groups survive too). Builds: a level below the allocated points is plain text, "Below this build's N points".
    Item links: uniques → `/uniques?name=`, or `/mythicals?name=` when the HTM mythicals list in IndexedDB has the
    name; set items → `/sets?name=`; runewords → `/runewords?name=`; gemwords → `/gemwords?name=`.
  - **About**: first the "From the game files" fixed facts (see "Facts from the game files"), then the facts as a list (skill, required / max level, mana, damage element, aura / passive, Requires and
    Unlocks links, "Hireling copy of" / "Tooltip of" the class skill for a `variantOf` entry, the skills.txt id when it
    differs from the name), the calculator's scaling tags written out ("Scales
    with character level", "Scales with hard points only": +skills do not raise that part; "Weaker without hard points:
    Duration is lower with 0 points in the skill (levels only from items or an oskill) than with 1 or more", the
    `noHardPoints` lines named by their table label, `weakerWithoutHardPointsLabels` in utils/skillFacts.ts), the ESR skill information
    page block when skilldesc has a description too (labelled with the link; the entry's heading is shown when it names
    more skills), "Used by mercenaries: Desert Mercenary (Comb – Normal, …)" (`mercenaries` grouped by hireling, with a
    Source link), the dsc3 `notes` (none in ESR 3.3; the combo bonuses moved above the tabs) and **Weapon mastery** (`SkillMasteries.tsx`; masteries.json, loaded lazily by
    `useMasteries` with the first card): per specialisation whose effect names the skill, the weapon (base icon, link to
    every base it applies to on the Bases page: `?codes=` for a base family, `?type=` for Orb / Claw / Void Blade), the recipe icons, the effect (with the skills line when it is a group such as "Curses") and
    the apply rows' other mods; Spearstorm, Fend and Dance of Death have two (Maiden Spear and Maiden Pike), the
    Assassin charge-ups two (Claw + Chipped Ruby / Skull). The note under it links the guide and the [Weapon Masteries page](./WEAPON-MASTERIES.md). Builds share the card. Mapping: GAME-DATA.md "Weapon mastery".

  The tab list and, on Values, the **level bar** under it are `sticky top-0` inside the card (the detail column scrolls
  from `lg`, the page below), so the level stays in reach while the values scroll. Fire Ball's card is about 780 px
  high at 1440 × 900 (1,735 px before the tabs).

- **Item skills**: the class-less skills as tile grids by name in three sections: the item skills (212; the subtitle is
  the number of grants), "Every character" (Kick, Throw, Unsummon) and the mercenary copies (Conduit, Whirlpool, with
  the "Hireling" id suffix). Same-name skills (Empowered Enchant × 6, Chain Lightning × 2, Judgement / Judgement Proc,
  …) also show the id suffix (`disambiguation`: the id without the shared name at its start or end, "Cold", "Djinn",
  "Proc", "Stormshield"; else the whole id), as do the peek and the home search.
  **Tiles | Oskills list** (a toggle in the first section's header, owner 2026-11-25, from the in-game wiki overlay's
  Mercenary/O-Skill tab; tiles stay the default; the choice is page state for the visit, not in the URL): the list
  shows only the skills the ESR skill information page describes (`infoPageSkills`, 70 in ESR 3.4), one row each
  in the page's order (`infoPageOrder`): 32 px icon, name with the same id suffix as the tiles, the page's heading
  when it differs from the name ("Fire/Cold/Lightning/Poison/Magic/Wind Surge" on each surge, "Axe Throw,
  Fire/Cold/Lightning/Magic Enhanced Axe" on Thrown Axe), and the page's text paragraphs unchanged. A row selects the
  skill like a tile (ringed while selected). The "Every character" and mercenary sections are not in the list (the
  page's Oskills table does not describe them).
- **Search**: name search over all class and item skills (every word or "quoted phrase" must occur, case-insensitive); results replace
  the trees, picking one opens its class.
- **Values per level** (`components/SkillLevelValues.tsx`): `skillcalc.json` loads lazily the first time a card
  is shown (`hooks/useSkillCalc.ts`, kept for the page's lifetime); until then (a small "Loading the values per level…"
  line), on a load error and for a skill without a calc record or lines, the Values tab shows skilldetails.json's fixed
  `lines` and the synergy texts. With the calculator, the fixed lines come from its `fixed` block instead (no
  duplicates). In order:
  - the pinned **level bar** (`SkillLevelBar`): "Lvl" − [20] + (1..110, default 20) and the quick buttons 1 / 20 / 30 /
    50 / 110 (110 has the tooltip "110 is the game's skill level cap (the same as the character level cap); higher
    totals count as 110", `SKILL_LEVEL_CAP_TEXT`). Hidden for a skill without
    varying lines (also the builds pages' gear control); a line "varies" when its quick-level values differ
    (`quickRows`: the selected level's extra column does not count, so the list, the bar and the Granted by headline
    lines do not change with the level). The number inputs commit after a 250 ms pause, on Enter or on blur, so the URL is not rewritten on
    every keystroke (browsers throttle `replaceState`: Safari throws after ~100 calls in 10 s); − / + commit one step
    and are `aria-disabled` (not `disabled`) at a bound, so a keyboard user keeps the focus.
    There is no slider (dropped in the card redesign: imprecise over 110 levels, and a row of height).
  - **Character level** − / + (1..110, default 110; only for skills with `scalesWithCharLevel`).
  - **Receives bonuses from**, next to the values they change: each synergy linked, with the computed bonus text
    instead of `+?%` and a − / + hard-points stepper 0..cap per synergy the calculator knows; a skill listed twice
    (Blizzard's two Orb of Winter bonuses) gets the stepper on its first line only (`synergyLineInputs`); then "Also
    affected by (not listed in the tooltip):" with the record's `unlistedSynergies`. **Max all** (checkbox in the
    heading row; every synergy input at its own cap, skills.txt `maxlvl`) and the builds pages' "Reset to build".
    On `/skills` the points form one **plan** for the visit (owner 2026-11-25, from the in-game wiki overlay gap
    analysis): hard points by skill id in the screen's state (`SkillsBrowser`, not the URL, not localStorage), so the
    points typed for Fire Bolt on Fire Ball's card are there again on Fire Ball later and on every other skill that
    reads Fire Bolt (Meteor, …). Leaving a skill (another tile, a skill link, Close, another class) saves its points
    into the plan (`foldSynergyPlan`; an input at 0 drops out) and the next skill opens with its own inputs' points
    from the plan (`planSynergyList`, clamped to each cap). Max all is a mode on top: it stays on across skills as
    before, and unticking it returns to the plan's points. "Reset" (next to Max all while the plan or the URL has
    points) clears the plan and Max all. The skill ids come from the calculator (`synergyInputs`), read in the event
    handlers through `loadedSkillCalc()` (no load of its own; before the first card has loaded skillcalc.json nothing
    can be typed).
  - **At level N**: one list in tooltip order (`level` and `fixed` blocks, synergy block left out, from
    `skillTable` at `valueTableLevels(level)`: the quick levels plus the selected level when it is not one of them). A
    line that changes between those levels shows its label with the current value (bold, blue) and the five quick-level
    values under it (the selected one bold; a header row "Lvl 1 … Lvl 110" over the first such line, the cap's column with the cap tooltip); the other lines
    are the tooltip text (blue). A trailing text every value shares moves into the label ("Radius (yards)", "Average
    Fire Damage (per second)"), "%" stays in the values (`tableRow`). A line with a `check` gets a muted "Not checked
    in game yet" under its label or after its text (`NotCheckedMark`: a button that opens the reason in a popover, so
    mouse, keyboard and touch reach it and a screen reader reads it once; in the All levels column headers only the short
    button name is part of the header; also in the "Granted by" headline values and the skill peek). Then muted notes "N lines depend on character
    stats and are not shown" (`hiddenStatLines`) and "N other lines are not shown: the game engine computes them … or
    the calculator does not support their formulas yet" (`hiddenOtherLines`).
  - **All levels** (a button): a wide dialog (`sm:max-w-5xl`, computed only while open) with rows = levels 1..20, then
    every 5th to 110, plus the selected level; columns = the varying lines; sticky header and level column, the selected
    row highlighted and kept in view. A level number is a button that shows that level in the card (the dialog stays
    open; builds: levels below the allocated points are plain text). Focus returns to the button on close.
  - **About these values** (`<details>`): a character without items or ascendancy bonuses, levels above 20 need
    +skills, the cap text above, formulas from the game files, not all verified in game.

  Every value (the list, the dialog, synergy texts, the Granted by values) uses the current synergy points and
  character level. Below `lg` the card is full width under the trees; the list fits 375 px.

- **URL state**: `class` (class code or `items`), `tab` (1..3, narrow screens; omitted for 1), `skill` (skills.txt id),
  `search`, and the calculator's `lvl` (skill level, omitted at 20), `clvl` (character level, omitted at 110) and `syn`
  (`max`, or the selected skill's synergy points in `synergyInputs` order, the listed synergies then the unlisted ones,
  joined with "." such as `syn=5.0.20`, trailing zeros cut, at most 40 entries of 0..99; omitted when none). The level and character level stay when another skill is picked (compare skills at the
  same level). `syn` carries only the selected skill's points (format unchanged, owner 2026-11-25): picking another
  skill writes that skill's points from the synergy plan (see "Receives bonuses from" above), or keeps `syn=max`. A
  link's `syn` applies to its skill and joins the plan when the reader moves on; the back button restores a URL's own
  points for its skill. A link with only `skill` opens
  the skill's class and tab. "Copy Link" shares the view.
- **Builds**: a build's Skills tab and the create / edit form reuse the card through `BuildSkillTrees`, which passes a
  `levels` config (`SkillLevelsConfig`: state, hard points, onChange, plus slots for its own level control, a note and
  a synergy action, and `minPickLevel`). Level = the build's allocated points + a "+Skills from gear" − / + stepper in the pinned
  level bar (default 0, up to 110 − points, local, not saved; "(the cap)" after the level at 110);
  hard points = the allocated points; synergy points default to the build's own points in each synergy skill (editable,
  "Reset to build"; reset on another skill unless Max all is on). A skill with 0 points shows the normal level
  bar, and the Values tab starts with "Not learned in this build: the level is not tied to the build." The character level input is
  local too (default 110, not the build's level). `comboPoints` (the allocated points) adds a status line to each
  combo bonus (`comboStatus`): "Active in this build" (green check) when every named skill has the level in hard
  points, else "Not active in this build", with "Splintering Javelin 20/20 · Eagle Eye 12/20"; a bonus with a
  `formula` (Blade Nova's "Any Finishing Move") follows the formula's groups, "(by the skill's formula)", with every
  skill the formula tests; any other name that is not one skill gives "Not checked (… is not one skill)". +Skills from gear do not count (the formulas
  read `blvl`). The tree tiles carry no combo marker (owner decision).

## Skill peek on item lines

Skill names in item property lines are links with a peek (`utils/skillRefs.ts`, `components/SkillRefText.tsx`): hover
(mouse), focus (keyboard) or a first tap (touch) opens a small card with the skill's icon, name (+ the id suffix of
same-name skills), class or "Item skill", a muted facts line (`peekFactsLine`: element · Aura / Passive · speed ·
mana at the peek's level, "Fire · Cast (FCR) · Mana 14.5 at L20"; the mana from the calculator's Mana Cost line only,
never skilldetails.json `mana` (a channelled skill's "per second" line may be hidden, and the per-level cost would then
read as a cost per cast), so a skill without that line shows no mana; no speed and no mana for a chance-to-cast line, which plays no animation and spends no mana),
what the line gives, the first sentence of the description (`peekSentence`: the official description, else the ESR
skill information page, else the granting item's text, `itemText`; `firstSentence`), up to four per-level values that
vary (`PEEK_VALUES`, as in "Granted by": mana left out, no synergies, character level 110; a skill whose tooltip has
none falls back to its per-level facts: Fire Mastery "+60% to Fire Spell Damage"; a proc without either, such as Fire
Surge, shows no value) and "Open in Skills →". The sentence skips a heading line ("Charge-up Skill", "Finishing
Move": no full stop, three words at most) and joins an item text's lines (`itemTextParagraphs`: a line continues onto
the next when the next starts in lower case or when it ends in a number or %, "Each Stack of Underworld Empowerment
grants 5%" / "Poison, Magic …"; any other line starts a new sentence, so "… when you pick them up" / "This effect
stacks …" do not run together). A headline text shows once (Valkyrie's tooltip has its Defense line twice). A channelled skill's mana reads "Mana 9 per second at
L20". No combo bonus (owner decision). Owner 2026-11-14: "richer
but compact". A click (or a second tap on the same name) opens `/skills?skill=<id>&lvl=<N>` (`lvl` omitted at 20). The
values are picked like "Granted by"'s (`headlineKeys`: damage lines first).

**Keyboard and screen readers** (decision of 2026-11-06): the names are not tab stops (`tabIndex={-1}`): a uniques
page has ~1,560 of them, which made it ~70% more Tab presses to get through the items. They stay real links (mouse,
touch, screen readers' link lists and their link navigation), marked `aria-haspopup="dialog"`; the peek's popover
(Radix `role="dialog"`) is named by the skill (`aria-label`). Keyboard users reach a skill through the Skills page or
its search instead of the peek.

The rule is about item lines (orchestrator decision 2026-11-14, within the owner's rule): low-count surfaces whose
names were tab stops before or have no other way to the skill keep normal focusability (`focusable` on
`SkillNameLink` / `SkillRefAnchor`; focus opens the peek, Enter follows the link): My Character's Skills tab, the
Mercenaries card and table, the weapon mastery headings and skill lists, guide and content/modifiers `skill:` links, and
the buffs' (i) buttons (`SkillInfoButton`, always a tab stop: it has no link to fall back on). Item lines, mastery
effect sentences on the Bases panel and the Weapon masteries page (their effect heading links the same skills), the cube / guide recipe outputs and My Character's "Where it
comes from" rows stay out of the Tab order. On a skill card's About tab the effect heading is plain text, so its
sentences' links to the other skills are tab stops (`SkillMentionText focusable`).

**Templates** (whole line, case-insensitive, trailing footnote `*` marks allowed; nothing else is matched, so skill names
in prose such as "Your Teleport now automatically casts …" stay plain text; an enhance line's own "(25% chance)", the
chance the cube adds the property with, is matched without it and stays in the text):

| Kind      | Template                                                          | Level shown                                                           |
| --------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `chance`  | `C% Chance to Cast Level L <skill> <event>`                       | L                                                                     |
| `aura`    | `Level L <skill> Aura When Equipped` (L may be `(a to b)`)        | L (a range's maximum)                                                 |
| `charges` | `Level L <skill> (C/C Charges)`                                   | L                                                                     |
| `plus`    | `+N to <skill>`, `… (All Classes)`, `… (<Class> Only)` (`To` too) | "+N skill levels": item skills at N, class skills at 20 for reference |

Events: on Striking, on Melee Attack, on Attack, when Struck, when you Kill an Enemy, When you Die, on Casting a Skill,
when Taking Damage, when you Level Up, on Ranged Attack (ESR 3.4) (`hit-skill`, `att-skill`, `gethit-skill`,
`kill-skill`, `death-skill`, `cast-skill`, `takedmg-skill`, `levelup-skill`, `rangedatt-skill`). Curated stat lines
(`MENTIONS` in `skillRefs.ts`) follow the release's wording: 3.4 prints "Melee Swings and Base Smite Damage" and "Adds
N additional targets to Strafe". The same templates cover the HTM pages and the game-data strings
(descfunc 15 / 16 / 24 / 27 / 28). ESR's HTM pages print `+N to X (All Classes)` as the item's oskill and skill levels
summed (Reason: oskill 3 + skill 17 = "+20 to Soul Shiver"), so a plus line's level is never matched against the grants.

**Curated stat lines** (`STAT_MENTIONS`, owner decision 2026-11-14): a short list of skill-specific stat strings that
name one skill link it as a `mention` (no level: the peek shows level 20 for reference): "Increase Twister Count by
+N%", "Increase the bonuses granted by Blade Nova by N%", "+N Hatchet Flurry Axes", "Melee Attacks and Base Smite
Damage +N", "Increase the Raise Skeletal Mage's Spell Level by N", "Increase Cataclysm's total damage and cooldown by
N%", Strafe's two target / magic conversion lines and "Bonuses are based on your current Bone Armor / Shout of the
Ancients level". Whole lines only, each with its exact skill id (the test checks every id and that one skill carries
its name); a skill link wins over the modifier peek those lines would otherwise get. No automatic prose matching.

**Names and ambiguity**: the name must equal a skilldetails.json skill name exactly (case-insensitive; a `Map` by
lower-case name). Non-skill targets ("All Skills", "Fire Skills", "Trap Limit", "Random Class Skill") and
skills without a skilldetails.json entry stay plain text. When several skills share the name (Amplify Damage / Amplify
Damage Aura, Conduit / Conduit Proc, Holy Bolt / Holy Bolt Weapon Damage, Empowered Enchant × 6, …):

1. a `(<Class> Only)` hint keeps that class's skill; a hint naming another class (or a non-class word) gives no link;
2. the exact skills the line's properties name (`hints`, `SkillHint` = skills.txt id + property, owner decision
   2026-11-14): the one candidate a hint names with the line's property; several → no link. Sources: an affix's mods
   (`param` = the skill id; `game-data/utils/skillHints.ts` `affixSkillHints`), an enhance outcome's or recipe's mods
   (cubemain params are skills.txt rows; enhance.json `skills` maps row → id, `enhanceSkillHints`; also the builds'
   crafting lines), a set's set-wide bonuses (sets.json `skills`, property groups such as Darien's Glory's
   `darien-full-set` read) and a cube row's skill lines (cube.json `outputSkills`). A hint never changes a line that
   already links (the integration test checks every bundle line);
3. the line's item (the renderer passes `{ kind, name }`, matched by kind + normalised name against the bundle's
   `items`): the one candidate that item grants the same way (`aura`, `charged`, the event property, `skill` / `oskill`);
   several → no link;
4. without the item (or when it grants none of them, e.g. ESR's random auras): the one candidate any item grants the same
   way at that level (and chance; plus lines: any level);
5. otherwise no link. A wrong link is worse than none.

**Data**: the first `SkillRefText` that renders starts loading skilldetails.json on idle (`requestIdleCallback`,
3 s timeout; 1 s timer without it), cached for the page's lifetime (`hooks/useSkillRefIndex.ts`); lines render as plain
text until then and after a failed load. The popover (Radix Popover, floating-ui) and the cards with the calculator
code are lazy chunks (`SkillPeekHost`, `SkillPeekCard`, `ModifierPeekCard`; the app shell keeps only the delegation hook),
prefetched on idle once either ref index has loaded (`components/peekChunks.ts`, called by both index loaders), so the
first peek opens without a "Loading…" step; skillcalc.json loads with the first skill peek. `skillRefs.ts` imports neither `skills.ts` nor `skillLevels.ts` (they pull in the
calculator); it copies their route, params and default / max level, and the test checks the copies. Matching costs ~1 µs
per line (32k fixture lines in ~22 ms).

**Skills named by id** (`components/SkillLink.tsx`): outside item lines the page knows the exact skill, so it links it
directly. `SkillNameLink { id, level?, hardPoints?, className?, focusable? }` (one shared anchor, `SkillRefAnchor`, with
SkillRefText) opens the Skills page at the level shown and the peek there: reference kind `level` (`namedSkillRef`: one
level or the [min, max] of several; the peek says "Level N" and shows values "At level N", a range at its highest,
"(the highest shown)"); no level → `mention` (level 20 for reference). **Hard points** (`SkillRef.hardPoints`,
`skillRefHardPoints`): item grants (aura, charges, chance to cast) evaluate with 0; a `level` reference with the hard
points it carries, so the peek matches the page: My Character passes the character's own points (the Skills tab's
points, the sheet's `state.hard` for passives and buffs, as `sheet.ts` `passiveStats` / `buffStats` use; 0 for item
auras and item-granted skills), Mercenaries the band level (the game assigns hireling.txt's skill level as the skill's
base level: D2MOO D2Skills.cpp `SKILLS_AssignSkill` sets `nSkillLevel`, what `blvl` reads; merc Battle Orders at 10 →
duration 320 s, not 230 s). Without hard points (`+N` lines, mentions) the calculator's default applies (the level up to
the skill's hard-point cap). The Skills page's URL has no hard-point parameter, so "Open in Skills" shows the level with
the default hard points: a character with fewer hard points than the cap (levels from items) sees other values there
(`skillPeekValues.test.ts` pins Critical Strike 25 with 20 hard points +64% / with 0 +40%, merc Battle Orders). Plain text once the skill names are loaded when the id is not a
skilldetails.json skill (Attack: no class, item or hireling grants it). `SkillInfoButton` is the same anchor as a small
(i) button, for a name inside a switch's `<label>` (a link there would toggle the switch): hover, click or tap opens the
peek (a button anchor has no link to follow). `SkillMentionText { text, skills }` links only the given skills' names in
a sentence (`findSkillMentions`: whole words, case-sensitive, longest first); `OutputDetailsText` links the skill lines
of a recipe output's parenthesised details ("The same item (Level 10 Blessed Aim Aura When Equipped)",
`splitOutputDetails`); `SkillTargetLink` resolves a hand-written `skill:` target. The hand-written `skill:` link scheme
(`[Teleport](skill:Teleport)`, `utils/skillTargets.ts`: a skilldetails.json id, or a name only one skill carries; an id
that is also a name several skills share, such as the curse "Lower Resist" next to Lower Resist Aura, resolves with a
warning unless written `skill:id:Lower Resist`) is
used by the guide notes (resolved at build time, docs/features/GUIDE.md) and content/modifiers/*.md
([MODIFIERS.md](./MODIFIERS.md) "Content"); `npm run game-data:generate` lists unresolved targets as manifest warnings
and `scripts/lib/skillLinkContent.test.ts` pins the reviewed links.

**One popover, shared with the modifier peek**: `SkillPeekLayer` (mounted once in `AppLayout` around the whole shell:
the routed page, the header, the terror zone widget and the drawers; it was the routed page only until 2026-11-14)
delegates pointer / focus / click events from anchors marked `data-skill-ref` (the reference as JSON,
`utils/skillRefData.ts`) or `data-mod-ref` (a modifier line, `features/modifiers/utils/modifierRefData.ts`; a `PeekRef`
union `{ type: 'skill' | 'modifier', ref }`) and renders one shared `PeekPopover` (`hooks/useSkillRefPeek.ts`, the
stash table's useItemPeek pattern) through the lazy `SkillPeekHost`, which lazy-loads `SkillPeekCard` or
`ModifierPeekCard`. `SkillRefText` renders both: a line whose skill name resolves links the name; otherwise a whole line
that is a modifier template links the line (fainter underline). Everything below applies to both; see
[MODIFIERS.md](./MODIFIERS.md) "Modifier peek".
Anchors inside another popover (the stash table's item peek) keep only their link, unless that popover's content is
marked `data-skill-peeks` (`NESTED_PEEKS_ATTRIBUTE`): My Character's click-opened "Where it comes from" popover, which
stays open while its peek is used (`onInteractOutside` ignores `isInSkillPeek` targets; the peek's content is marked
`data-skill-peek-card`). Modal dialogs (the loot filter browsers, the global search) are not handled: the peek would
open outside the dialog's focus trap, so no anchor is placed there. Inside a `<form>` (the build editor)
a click, tap or Enter opens the peek instead of navigating, so edits are not lost, and the peek's "Open in Skills"
link opens a new tab (`target="_blank"`). Ctrl / Cmd / Shift / Alt clicks and other mouse buttons are never
intercepted (open in a new tab or window). A peek belongs to the page (path + query) its name was picked on: after a
navigation (Enter on a name, a tap on the peek's link) it is not rendered, and Radix `hideWhenDetached` hides it while
its name is scrolled out or removed from the page.

**Surfaces** (item context or exact skills passed where known):

| Surface                                                                                                    | Item context / exact skills                       |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Runewords / gemwords (`RecipeAffixes`: bonuses, gemword random pools; also builds, guide)                  | runeword / gemword name                           |
| Socketable bonuses on runeword / gemword cards, Socketables page                                           | none                                              |
| Uniques (`HtmUniqueItemCard`: Uniques page, builds, guide, stash coupons), Mythicals                       | unique name                                       |
| Sets page: item lines and item partial bonuses (`BonusLines`); set-wide boxes                              | set item name; set-wide: sets.json `skills`       |
| Builds: saved snapshots (`ItemRefDisplay`), set item cards, set bonus summaries                            | snapshot / set item name; set-wide: `skills`      |
| Builds: crafting annotations (`CraftsDisplay`, one line each)                                              | the outcome's mods (enhance.json `skills`)        |
| Stash and My Character item cards (`ItemCards` Lines, also the item table's peek)                          | the item's unique / set item / runeword / gemword |
| Ascendancy tier bonuses (Ascendancies page, My Character `AscendancySummary`)                              | none                                              |
| Affixes (`AffixCard`)                                                                                      | the affix's mods                                  |
| Enhance outcomes and Vessel recipes (`BonusLines`)                                                         | the outcome's mods                                |
| Cube outputs: raw recipes' bonus lines; merged rows' skill lines (`outputSkillLines`, split at build time) | none; `outputSkills`                              |
| Best Base "Game-file stats" (`BestBaseScreen` `GameFileStats`)                                             | the runeword                                      |
| Mercenaries skills (card and table, `MercenarySkillName`)                                                  | exact id, the bands' levels                       |
| My Character Skills tab (skill levels, granted by items, mouse buttons and hotkeys)                        | exact id, the skill's level                       |
| My Character "Where it comes from" (passives, item auras, buffs: `SheetParts`)                             | exact id, the level counted                       |
| My Character buffs (`BuffsPanel`: an (i) button next to each switch label)                                 | exact id, the buff's level                        |
| Weapon mastery names and effect sentences (Weapon Masteries page, Bases, the Skills page's About tab)      | exact ids (the effect's skills)                   |
| Guide notes (`skill:` links) and recipe block outputs (`OutputDetailsText`); content/modifiers (`skill:`)  | exact id; none                                    |

Not covered: base automods (`BaseCard` joins the lines with " · "; 179 lines, none names a skill: "+1 to Bow and
Crossbow Skills" is a tab), the loot filter browsers and pickers and the global search (modal dialogs, see above), the
Skills page's synergy / prerequisite / combo buttons (they select the skill in the card; owner decision 2026-11-14: no
peek), the skill trees' tiles, builds' "Other skills" and free-text notes, patch notes and their item-change reports,
campaign map monster abilities (monster copies) and other prose (no automatic prose matching). Still plain on purpose:
Lich King's Essence "+(5 to 15) To Empowered Enchant" (all six variants share the name). Venom Veil, Fury of
Creation, Cold Enhanced Fury, Arcane Poison Nova, Raise Kor'nac and Annihilation are skilldetails.json entries and
link.

**Linked lines** (ESR 3.4; `utils/skillRefs.integration.test.ts` pins them, an ESR update that moves them is reviewed
and re-pinned): HTM pages: uniques 1,634, mythicals 83, runewords 1,536 (all affix rows; 1,664 at 3.3.04, when the
page still had a row per jewel count), gemwords 1,508, ascendancies 20; of these 51 are curated stat lines (75 at
3.3.04: the 24 fewer were on the per-jewel-count rows). Bundles (without / with exact skills): affixes 692 / 725,
anointments 3,524 / 3,524, Vessel recipes 306 / 306, corruptions 1 / 1, set-wide bonuses 90 / 91, cube skill lines
44 / 44; set items 202, Best Base game-file stats 917, My Character ascendancy lines 20, the guide's recipe outputs
12, mastery sentences 10 mentions, mercenary skills 70. Checked against skilldetails.json grants: every linked chance-to-cast / charges line and
all but ESR's random auras (Ars Tor'Baalos) match a grant of that item with the same property, level and chance.

## Code

```
src/features/game-data/build/bundleSkillDetails.ts   builder (+ readGrantSources, evalSimpleCalc; re-exports bottomUp)
src/features/game-data/build/skillGrantSources.ts    the other grant sources: set bonuses, affixes, cube families, ascendancies, hirelings, basic skills, archaeology
src/features/game-data/build/skillItemTexts.ts       itemText: the reviewed string keys / docs notes per skill, the unique_mythicals.htm notes reader
src/features/game-data/build/skillInfoPage.ts        ESR skill information page: parse, heading expansion, names → infoPage / mercenaries
src/features/game-data/build/bundleSkillCalc.ts      skillcalc.json builder: line and fact classification, row cutting, self-check
src/features/game-data/build/skillFacts.ts           "From the game files": fixed facts, per-level fact candidates, the tooltip dedupe
src/features/game-data/build/bundleSkillNotes.ts     skillnotes.json: automatic + curated notes, cell / quote validation, question map
src/features/game-data/build/skillTextChecks.ts      the automatic tooltip vs game files checks (DISPLAY_CHECKS, value ranges)
src/features/game-data/build/skillTextNotes.ts       curated notes, the mod-author questions, AUTO_NOTE_QUESTIONS / AUTO_NOTE_EXCLUDED
src/features/game-data/engine/skillCalc/             calculator: parse.ts, evaluate.ts, lines.ts, text.ts, facts.ts (per-level facts), index.ts
src/features/game-data/build/skillIcons.ts           sheet listing, icon keys, cel crop
scripts/generate-skill-icons.ts                      CLI: crop + WebP + --check
src/features/skills/
  screens/SkillsScreen.tsx         loads skills + skilldetails, URL state, synergy plan, search, item skills
  components/SkillTreesLayout.tsx  the two-column layout: content-sized trees (or what replaces them) + sticky detail column taking the rest
  components/SkillClassTrees.tsx   one class: tab pills (below lg) + the three SkillTreeTab cards (side by side from lg)
  components/SkillTreeTab.tsx      one tab grid with the prerequisite lines behind the tiles (optional point count in the title)
  components/SkillTile.tsx         one tile (optional corner badge, dimmed state)
  components/SkillDetailCard.tsx   the card: header, combo bonuses, Values / Items / About tabs, pinned level bar (optional slot after the header, optional `levels` config, optional `comboPoints`)
  components/InfoMark.tsx          a small label whose explanation opens in a popover (hidden badge, internal name, by the formula)
  components/SkillComboBonuses.tsx the amber combo bonus box (card only, not the peek: owner 2026-11-07; a build's active / not active line)
  utils/comboBonuses.ts            comboSegments (condition around the skill names), comboStatus (a build's hard points)
  components/SkillLevelValues.tsx  the Values tab: level bar, character level, synergies slot, values list, All levels dialog
  components/SkillTextNotes.tsx    the "Tooltip vs game files" box above the tabs (skillnotes.json, hooks/useSkillNotes.ts)
  components/NotCheckedMark.tsx    the muted "Not checked in game yet" button of a line with a `check` (reason in a popover)
  components/LevelInput.tsx        compact integer input and the − / + LevelStepper (levels, synergy points, +skills from gear)
  components/SkillIcon.tsx         icon <img> with a reserved square
  hooks/useDetailScroll.ts         scrolls the card into view after a tap below lg; scrollToTop for the card; saveScroll / restoreScroll (Back to items)
  hooks/useMythicalNames.ts        HTM mythical names from IndexedDB (item links)
  hooks/useSkillCalc.ts            lazy skillcalc.json + index (cached for the page's lifetime)
  hooks/useSkillRefIndex.ts        skill names for item lines (skilldetails.json on idle, cached)
  hooks/useSkillRefPeek.ts         the delegated peek of skill names and modifier lines in item lines (PeekRef)
  components/SkillRefText.tsx      an item line with its skill name (data-skill-ref) or the whole modifier line
                                   (data-mod-ref) linked
  components/SkillLink.tsx         the shared skill anchor (SkillRefAnchor), SkillNameLink (exact id + level),
                                   SkillInfoButton, SkillSegments, SkillMentionText, OutputDetailsText, SkillTargetLink
  components/SkillPeekLayer.tsx    app-shell wrapper: delegation, lazy-loads the popover host with the first peek
  components/SkillPeekHost.tsx     the one shared PeekPopover (lazy chunk: Radix Popover; lazy skill / modifier card)
  components/SkillPeekCard.tsx     the peek's content (with the calculator)
  components/SkillFacts.tsx        the About tab's "From the game files" list, the Items tab's proc target line
  utils/skillFacts.ts              the fixed facts as label / value rows, the peek's facts line, mana at a level
  utils/skillPeekValues.ts         the peek's headline values (facts fallback), mana and sentence
  utils/skills.ts                  view model, URL state, search, selection marks, prerequisite lines, grant texts, item links
  utils/skillLevels.ts             calculator state: lvl / clvl / syn params, synergy points and plan, table levels and labels,
                                   synergy texts, grant headline values, builds level (points + gear)
  utils/skillRefs.ts               item line templates → skill references, ambiguity rules, peek texts / level / URL
  utils/skillRefData.ts            the reference type and its data-skill-ref attribute form (no imports)
  utils/skillTargets.ts            the `skill:` link scheme: resolve a target, read and check a markdown file's links
src/features/game-data/utils/skillHints.ts   exact skills of affix / enhance mods (SkillRefText hints)
src/features/game-data/build/skillHints.ts   build side: skillHintsOf (property groups), skillRowIds (enhance.json skills)
scripts/lib/skillLinkContent.ts              the content files' skill: links → manifest warnings
```

The builds feature imports the components, hooks and utils by deep path (`@/features/skills/components/SkillTile`);
`index.ts` only exports the lazy route screen. The builds-specific parts (point badges, the point controls in the
card's slot, local selection state) live in `src/features/builds/components/BuildSkillTrees.tsx`.

Tests: `build/bundleSkillDetails.test.ts`, `build/bundleSkillCalc.test.ts` and `build/skillIcons.test.ts` (fixture rows),
`build/skillInfoPage.test.ts` (a page snippet: grouped headings, mercenary rows, name resolution, determinism),
`engine/skillCalc/evaluate.test.ts` (parser, integer math, codes, damage / length / mana helpers, references) and
`lines.test.ts` (line functions, contexts, table), `bundleIntegrity.test.ts` (committed bundle vs. trees, counts, Fire
Bolt / Teleport / Rift Shot examples, one icon file per key; skillcalc.json: Fire Ball 10-20 / 80-128 / 160-228 /
360-468 and 960-1188 at 110, with synergies 58-116 / … / 2088-2714, mana, radius, resist, Blizzard, Fanaticism, Might,
Raise Skeleton, Whirlwind, Hellfire Lance, Rift Shot; the compiler quirks Cloak of Shadows (−10% / −20%) and Sharpened
Focus (−5% / −14%, −24%); unlisted synergies Weaken (−115% at 20) and Werewolf (+96% at 20), 64 skills / 214 inputs;
the D2R codes (Frenzy / Tornado Shot / Legendary Arrow / Mirrored Blades Weapon Damage, Bind Demon 11-15 … 266-355,
Miasma Chains, Abyss, Meteor Sentry), Overseer Volley Cold 225-375 at 10, the 25 uncertain lines hidden (summon life,
Hatchet Flurry's axes, Bind Demon's mana per second), Maelstrom Cascade, Conviction `%-d`;
the fixed-line order; skillcalc.json < 450,000 bytes; the skill information page: Warm Up, Fire Surge, Thrown Axe,
Fanaticism ← Desert Mercenary Comb - Nightmare, Conduit not Conduit Proc, no unmatched names),
`features/skills/utils/skillFacts.test.ts` (the facts of Fire Ball, Whirlwind, Raise Skeleton, Fanaticism, Fire
Mastery, Valkyrie, the cooldowns, the new entries Kick, Conduit Hireling, Judgement Proc, Annihilation, Fire Surge, and
the review's removals: hydras, traps, subskills, Bind Demon, Maul, Raven, Cleansing; the peek's facts line),
`build/skillFacts.test.ts` (the plugin reader), `skillPeekValues.test.ts` (four values, the facts fallback, mana per
second, sentence with headings and item texts), `components/SkillDetailCard.test.tsx` /
`SkillDetailCard.facts.test.tsx` (About first, the Values tab of Fire Mastery and Fanaticism),
`features/skills/utils/skills.test.ts` (incl. the `lvl` / `clvl` / `syn` URL state), `skillLevels.test.ts` and
`skillRefs.test.ts` (templates on real lines with the committed skilldetails.json, ambiguity rules on a small bundle,
peek texts / levels / URLs, the attribute round trip, the class names against skills.json); `build/skillTextNotes.test.ts`
(every curated note's cells and quote against the clone, quote files, the question map) and the skillnotes.json block of
`bundleIntegrity.test.ts` (order, counts, no warnings, the pinned disagreements); `components/SkillTextNotes.test.tsx`.

## Known gaps

- Skill calculator: on the Skills page other skills' `.lvl` are their hard points (no +skills input; builds and My
  Character pass theirs); mastery codes (`enma`, `m1nm`, `mael`) use 0 mastery, also with a character; summon life, the
  strings-legacy text and the unknown-name line are hidden until checked in game (the `uncertain` reason).
- My Character's own aura / passive formulas read the speed stats as 100 + modifiers too (CHARACTER-SAVE.md, "Rules"),
  as D2MOO does; ESR's Shadowdancer / Nomad texts ("per 10% base run/walk speed bonus") suggest the author assumed
  `velocitypercent` starts at 0, so Shadowdancer's 10% dodge / avoid / evade and Cranebeak's +2000 lightning damage from
  the base may not match the game (an in-game check and a mod-author question).
- Facts from the game files: only facts whose meaning is certain are shown (owner rule 2026-11-15); durations, radii,
  weapon damage %, the damage of tooltip-less skills and stats on summons / targets are not (see "Facts from the game
  files"), nor facts that depend on character stats or on class skills the page offers no input for. The aura target
  filter (`aurafilter`), `globaldelay` (ESR's crossbow reload), summon base stats and missile fields are not shown.
- skilldetails.json synergy texts still show `?` for formula bonuses; the page replaces them with the calculator's
  values once skillcalc.json is loaded (a synergy line the calculator hides keeps the `?`).
- Hidden item powers are not entries (owner 2026-11-14): only the ones a skill formula reads are shown, under
  "Modified by" on that skill. A power read only by engine code (its stats, states or missiles) is not linked to any
  skill. The 6 without any official text (`skillItemPowersUnexplained`) are listed in the manifest warning (mod-author
  question).
- Random skill properties are shown per class (`randomGrants`), not on the item skills; `oskill-rand` has no uses.
- Merged sources lose their per-row detail: an affix lists the level range over its tiers (not per item level), a cube
  family the range over its rows (vessel tiers), a mercenary the range over its level bands. The pages they link show
  the rows. Anointments are listed per anointment and item type (see "Anointments").
- Pool chances (`pool`) are per roll of the pool; a pool rolled more than once ("1-2 of the following") is not summed.
- A grant with level 0 is dropped (Fortune's `gethit-skill Time Lapse 0 0`, probably a data slip; mod-author question).
- The "Used by mercenaries" line comes from the ESR skill information page (which hireling uses which skill) and links
  to the hireling on the [Mercenaries page](./MERCENARIES.md), which has the skill levels per band from hireling.txt.
  No `hireables/hrskillicon.sprite` icons: both pages use the class skill icons. The page's subtype labels
  ("Comb - Nightmare") are shown as written on the skill card.
- The skill information page is hand-written: its numbers ("2% attack speed per level") are not checked against the
  game files, and the alias table (`NAME_ALIASES`) needs a look when ESR renames a skill (an unmatched name is a
  manifest warning).
- A unique and a runeword with the same name (Enigma) are separate entries; the unique links to the Uniques page
  unless the HTM mythicals list knows it.
- Combo bonuses: Blade Nova's "If both Blade Nova and Any Finishing Move have 20 levels" is checked on builds by its
  formula (`formula.anyOf`), which does not match the text (see "comboBonuses"; the card shows the text as the game
  does, a "the tooltip says X, the formula Y" note can use `formula.calc` later). A group name other than "All
  Elemental Armors" needs a `COMBO_GROUPS` entry.
- `itemText` is a reviewed list (`skillItemTexts.ts`): a new item skill without a description gets none until it is
  added (`skillDetailsWithoutDescription` minus the info page and item text skills shows "No description in the game
  files").
