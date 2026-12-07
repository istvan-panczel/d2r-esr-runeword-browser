# esr-update reference

Read by the `/esr-update` skill before step 4. Background docs: `docs/features/GAME-DATA.md` (Regenerating),
`docs/features/GUIDE.md` (Body syntax, Staleness), `docs/features/LOOT-FILTER.md`, `docs/features/STASH.md`,
`docs/features/ITEM-PLANNER.md`.

## Tools

| Command                           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run game-data:update`        | Pull the clone (`--tag`, `--no-pull`), keep `test-fixtures/previous/`, generate bundles + icons + guide + sitemap, refresh fixtures (`--no-fixtures`), `game-data --check`, `guide:check`, full test suite, summary. Never commits.                                                                                                                                                                                                                                                                                                                                     |
| `npm run esr:diff`                | What changed in the clone between two revisions: launcher versions, patch notes, changelog, tables (marked "read by the app"), strings, docs (once per page with its locales), launcher configs, `LootFilters/`, everything else; files the app follows get an `app [kind]: …` line. `--from/--to`, `--json`, `--out`.                                                                                                                                                                                                                                                  |
| `npm run esr:review`              | Read-only review of the regenerated working tree against `HEAD` (the previous version), the clone and the live sites; every check below. `--out x.md` (+ `x.json`), `--json`, `--offline`, `--from <rev>`. Exit 0 when it ran (findings included), 2 when it cannot run.                                                                                                                                                                                                                                                                                                |
| `npm run esr:user-data`           | Read-only GET scan of PROD (publishable key from `.env.production`): public builds (every variant and alternative item, the specialization tree and perks), `favorite_counts`, public loot filters; lists references that no longer resolve in the new data (planned items: `planned base` by bases.json code, `planned affix` and `planned runeword` through the Item Planner's own resolution, and the planner's rules: "Item Planner" below lists every kind). `--review <review.json>` also lists ids the review's findings mention. Exit 2 without env or network. |
| `npm run esr:changelog`           | The shareable PDF: every patch-note line against what the files show. `--init --diff <esr:diff json> --out <json>` writes the file to fill in; `--in <json> --diff <esr:diff json> --out <pdf>` validates and renders it (headless Chrome, `CHROME_PATH`; HTML only without Chrome). See "Patch-note check".                                                                                                                                                                                                                                                            |
| `npm run guide:report` / `:check` | Guide freshness report / the committed guide is current.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

The review derives every baseline from `HEAD`, so this file holds no counts to keep in sync. The integrity test
(`src/features/game-data/bundleIntegrity.test.ts`) and `src/features/game-data/runtimeConstants.test.ts` pin the
numbers and ids that matter.

## Review checks: what a finding means and what to do

| Check id                                             | A finding means                                                                                                                                                                                                                                                                                                                                          | Action                                                                                                                                                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `versions.manifest`                                  | the working tree is not at the new tag                                                                                                                                                                                                                                                                                                                   | rerun step 1 with `--tag`                                                                                                                                                                                       |
| `versions.clone-tag`                                 | the clone's HEAD is untagged                                                                                                                                                                                                                                                                                                                             | update to a tag unless the owner asked for `main`                                                                                                                                                               |
| `versions.mod-version`                               | `d2rloader/metadata.json` `modVersion` ≠ tag; the app labels data (and builds, filters, `guide:verify`) with it                                                                                                                                                                                                                                          | **stop and ask** (SKILL step 3.3)                                                                                                                                                                               |
| `versions.launcher`                                  | D2RLoader / game version / game build / save mode changed: the stash `.d2i` parser's format constants may be stale                                                                                                                                                                                                                                       | ask the owner for a fresh `ModernSharedStashSoftCoreV2.d2i` in `test-fixtures/stash/`, run `npx vitest run src/features/stash`; otherwise report "stash format unverified"                                      |
| `manifest.counts`, `manifest.warnings`               | counts moved / warnings appeared                                                                                                                                                                                                                                                                                                                         | explain each with the release diff (e.g. "+2 runewords: patch note adds X, Y"); a new warning class is a red flag; unexplained → investigate the table diff, report                                             |
| `bundle.<file>`                                      | entries added / removed / changed by name                                                                                                                                                                                                                                                                                                                | spot-check against the patch notes; renamed names break guide directives and saved builds                                                                                                                       |
| `skills.ids`                                         | skill ids renamed or removed                                                                                                                                                                                                                                                                                                                             | builds store points by id and `/skills?skill=<id>` links break: report with the user-data scan's numbers                                                                                                        |
| `sources.unknown`                                    | new items with no known source                                                                                                                                                                                                                                                                                                                           | report; the Drop Finder / guide may need a note                                                                                                                                                                 |
| `ids.lootfilter`, `ids.stashnames`, `ids.itemtext`   | an id now names another row (a row inserted mid-table)                                                                                                                                                                                                                                                                                                   | players' saved filters and old stash files silently point at other items: report as high priority with the user-data scan                                                                                       |
| `ids.stash`                                          | a stat's save width changed                                                                                                                                                                                                                                                                                                                              | old stash files parse differently: the stash fixture test must still pass; ask for a fresh save                                                                                                                 |
| `builds.crafts`                                      | a corruption / anointment / sanctification / forging outcome changed at the same `slot:roll` / `kind:key`                                                                                                                                                                                                                                                | saved builds silently show another outcome: report with the user-data scan                                                                                                                                      |
| `cube.fallback`                                      | rows no cube family regex matched grew                                                                                                                                                                                                                                                                                                                   | a cubemain `description` changed shape: follow-up for `src/features/game-data/build/cube/cubeFamilies.ts`                                                                                                       |
| `cube.ops`                                           | a cube condition `op` the app does not know (ESR 3.3 added `op 4`; ops 3 / 4 / 6 on a specialisation perk stat are worded "Needs / Only without the <Tree> perk <Title>", `cube/perks.ts`)                                                                                                                                                               | the Cube page skips it silently: follow-up (`STAT_OPS` in `bundleCube.ts`); a perk stat outside `alchemy_` / `blacksmithing_` / `jeweler_` / `archaeology_` 1–15 is a new tree                                  |
| `mapbosses.page`                                     | the files' map boss rewards newly differ from the Endgame Maps page figures kept in `campaign-map/data/mapBosses.ts` (`page`)                                                                                                                                                                                                                            | if `docs/endgame_maps.htm` changed too (`refs.followed`): update `page` and the fight notes from it; else the files moved: a question for the mod author. Gone differences: check `endgame-bosses.md`           |
| `icons.cube`                                         | a cube.json `icons` token (item code, unique or set name) newly resolves to no icons.json entry                                                                                                                                                                                                                                                          | a renamed item or art the icon generator missed: rerun `game-data:icons`; otherwise list it for the owner                                                                                                       |
| `guide.recipes`                                      | a `::recipes` block newly hit its cap or lost rows                                                                                                                                                                                                                                                                                                       | a finding to report, never to hide; check the expected shapes below                                                                                                                                             |
| `guide.data-blocks`, `guide.patch-notes`             | notes whose data changed / notes naming patch-note terms                                                                                                                                                                                                                                                                                                 | the guide agent rereads them                                                                                                                                                                                    |
| `icons.missing`, `icons.vanilla-art`, `icons.inputs` | items without an icon / no vanilla art folder / changed art inputs                                                                                                                                                                                                                                                                                       | list names so the owner can ask the mod author for art; without the folder see SKILL step 1                                                                                                                     |
| `variants.runewords`, `variants.gemwords`            | a `name:variant` now has another recipe or vanished (variants are page order)                                                                                                                                                                                                                                                                            | favourites (`runeword:Name:N`) and build slots point elsewhere: report with the user-data scan                                                                                                                  |
| `lootfilter.plugin`                                  | the loot-filter DLL version ≠ `LOOT_FILTER_PLUGIN_VERSION` (`src/features/loot-filter/utils/template.ts`)                                                                                                                                                                                                                                                | propose the bump (SKILL question 3) and list what to re-verify in game: the evaluator rules, `STAT_QUIRKS`, JSONC parsing; also re-read the changed DLL toml / PDF guide in the release diff                    |
| `lootfilter.sources`                                 | `LootFilters/sources.json` changed (the filters the launcher pulls live)                                                                                                                                                                                                                                                                                 | report; a new or replaced template repo is a follow-up                                                                                                                                                          |
| `lootfilter.template`, `lootfilter.assets`           | Sully's upstream QoL filter is newer / its icon or sound names differ                                                                                                                                                                                                                                                                                    | refresh (below)                                                                                                                                                                                                 |
| `lootfilter.validate`                                | the bundled template or example filter gained diagnostics against the new data                                                                                                                                                                                                                                                                           | a rule's code, id or stat is gone or (after an id shift) means another item: report; never edit Sully's copy by hand                                                                                            |
| `docs.lag`                                           | a table behind the parsed docs pages (`runes.txt`, `gems.txt`, `uniqueitems.txt`) changed but none of the pages the app parses did (finding), or only that table's pages did not (info: maybe columns the page does not show)                                                                                                                            | the docs were probably not regenerated: the runeword, gemword, socketable and unique pages show old data next to new bundle pages; ask the mod author to regenerate the docs                                    |
| `refs.followed`                                      | a docs page or D2RLoader config that hand-written app data follows (`ESR_REFERENCES` in `scripts/lib/esrReferences.ts`) or a `content/` note cites by file name changed                                                                                                                                                                                  | re-read its diff (esr:diff sections 5 and 6, under `app [hand-kept]`) and update or confirm each item ("Hand-kept data" below); info only: generator, test or runtime readers, the bundle diffs show the effect |
| `net.docs-site`                                      | a live HTM page differs from the clone's `docs/` (the site lags or was regenerated later)                                                                                                                                                                                                                                                                | report; if the docs change after the version bump, recommend a patch release so cached users refetch                                                                                                            |
| `net.links`, `net.discord`                           | an official or community URL is not 200 / the invite expired                                                                                                                                                                                                                                                                                             | fix official URLs (below); report community tools and the invite                                                                                                                                                |
| `docs.old-version`                                   | files quoting the old version                                                                                                                                                                                                                                                                                                                            | update them (below)                                                                                                                                                                                             |
| `self.coverage`, `self.commits`                      | data the review does not know / feature commits since the skill changed                                                                                                                                                                                                                                                                                  | SKILL step 8                                                                                                                                                                                                    |
| `planner.affixes`                                    | a stored planned affix (kind + id + name + signature) no longer resolves (`outdated`; a changed item type list, group, rare flag or class on a kept row counts here and is counted apart), or resolves to another row (`resolve to another row`, silent: a look-alike row renumbered the `#n`); info: moved ids, other roll ranges, saved stats or rules | "Item Planner" below: explain each with the affix table diff; report the count with the user-data scan's `planned affix` lines; never rewrite stored items                                                      |
| `planner.runewords`                                  | a magic runeword recipe (key + name + runes + socket count) no longer resolves or lost its row; info: moved key, other mods (rolls realign by index), item types, gem rows                                                                                                                                                                               | "Item Planner": report with the scan's `planned runeword` lines                                                                                                                                                 |
| `planner.enhancements`                               | a corruption / anointment / sanctification outcome changed its number of mods (stored `rolls` are read by index); info: other ranges, forging stats (the wand / staff / orb `subtypes` included) or stacking totals (uses to the cap, stats at the cap)                                                                                                  | "Item Planner": re-pin `plannerEnhancementStats.test.ts` / `stackingCraft.test.ts` from the cubemain diff                                                                                                       |
| `planner.storage`                                    | a stat's save range changed (info): the planner holds summed stats at it                                                                                                                                                                                                                                                                                 | "Item Planner": re-pin `plannerAddedUp.test.ts` and the docs' 500% numbers from the itemstatcost.txt diff                                                                                                       |
| `planner.bases`                                      | a planner base is gone, no longer plannable or lost a quality, a glove / belt / boot lost a rare, unique or set counterpart (bases.json `transforms`), or a socket filler is gone; info: other socket caps, automods, numbers, new bases, a gained counterpart                                                                                           | "Item Planner": report; new item types and quality flags are owner questions, not code changes                                                                                                                  |
| `planner.perks`                                      | Power Overwhelming (`archaeology_13`), Scribe's Blessing or Hidden Potential moved or is gone; info: a perk text changed. Sanctimonious and Hallowed Accessories are not in it (their unit tests pin them)                                                                                                                                               | "Item Planner": the rules are hand-coded; report and ask the owner                                                                                                                                              |

**Review coverage**: `self.coverage` also runs as a unit test (`scripts/lib/esrReview/coverageGuard.test.ts`) on
the committed `public/game-data/` files, so a feature that adds a bundle file, section, count key or warning class
without registering it (`BUNDLE_SPECS`, `KNOWN_COUNT_PREFIXES`, `KNOWN_WARNING_CLASSES` plus an explanation here) fails
`npm run test` when it is built, not at the next ESR update.

**Terror zones**: `terrorzones.json` regenerates from `data/hd/global/excel/desecratedzones.json` (not a `.txt` table,
so `esr:diff` lists it under "other files"; names from levels.txt / levelgroups.txt / areas.json). A changed seed, start,
duration, zone list or zone order (`bundle.terrorzones.json` `config` / `zones`) changes **every** slot of the schedule:
say so in the release summary, check the ESR ground truth in `src/features/terror-zones/engine/schedule.test.ts`
(it fails then: re-check the zones in game and replace the dated ESR slots) and note that players' watched groups
(`terrorZones.watched`, zone ids in localStorage) are ignored for ids that no longer exist; since ESR 3.3 a stored
`zoneSetFingerprint` clears every star once when any group's areas change, because ESR reuses ids (3.3: 22 → 20 groups,
every zone in a group with one Endgame Map each, `ESR-Zone19` / `ESR-Zone20` reused for Act 1 groups; the dated ESR
slots in `schedule.test.ts` are the owner's 3.3 in-game observations). **More than one config** in
desecratedzones.json makes `game-data:generate` fail (`terrorzones: … configs, the app schedules only one`): the app
schedules only one. Ask the owner; supporting it means choosing the config covering each time (the game uses the first
in file order with `start <= t < end`) in `src/features/terror-zones/engine/schedule.ts` and the bundle shape. An
unreadable `start_time_utc` / `end_time_utc` (not `YYYY-MM-DD HH:MM:SS`) fails it too. The rotation itself is a port
of d2r-arcane-tracker (`engine/rotation.ts`, recovered from the game executable): when zones seen in game disagree
with the schedule although desecratedzones.json did not change, the game's algorithm changed (a game build in
`versions.launcher`); check d2r-arcane-tracker upstream and report, never tune the port by guess. See
`docs/features/TERROR-ZONES.md`.

**Skill levels**: `skillcalc.json` regenerates from skills.txt, skilldesc.txt and missiles.txt (the formulas behind the
Skills page's per-level values, `docs/features/SKILLS.md` "Skill levels"). Explain changes of the `skillCalc*` counts:
`skillCalcHidden*` going up means lines the calculator now refuses. A `skillcalc: <token> in N lines` warning names a
formula code, function, skill or missile it cannot evaluate (ESR 3.3: `clc0` in 4 lines (Tornado Shot and Legendary
Arrow joined Frenzy and Mirrored Blades), `ln43`, `ps10` / `ps11` (Bind Demon), `m1nm`/`m1xm`, `rad`, the ambiguous
`m2eo`/`m2ey`/`me3o`/`me3y` codes, the mastery code `mael`, Plague Javelin's missing descmissile `m1en`/`m1ex`, since 3.3.04 `skill:Lumberjack Passive` (Hatchet Flurry reads a skill that does not exist; a question for the mod author); plus the
missing strings `shurikennumber`, `StrSkillManaCostPerSecond`, `physicaldamagewhilewwdesc`): a new one is a follow-up
for the owner, never a code mapped by guess. `skillcalc: the cut rows change …` means the row cutting lost a column: a generator bug, report it.
"Weaker without hard points" (`noHardPoints` on a line, `weakerWithoutHardPoints` on the skill, `build/bundleSkillCalc.ts`):
a line whose value steps at the first hard point and is lower in every number with 0 hard points;
`skillCalcWeakerWithoutHardPoints` 15 at 3.3.04, the list pinned in `src/features/skills/utils/skillFacts.test.ts`. A
`skillcalc: … differs with 0 hard points but is not lower in every number there` warning (none at 3.3.04) is a step the
tag cannot word: report it, never tag by guess.
The integrity test pins Fire Ball, Blizzard, Fanaticism, Might, Raise Skeleton, Whirlwind, Hellfire Lance, Rift Shot,
Cloak of Shadows and Sharpened Focus (compiler quirks), Weaken and Werewolf (unlisted synergies, ESR 3.3: 72 skills /
234 inputs) and `skillcalc.json` < 450 KB (ESR 3.3: 396,951 bytes). A changed value needs the release diff's formula
change as its source. data-review: in the `skillcalc.json` entry diff, list every skill whose `hiddenOtherLines` /
`hiddenStatLines` rose or that lost a `desc*` line (a class skill must keep per-level lines), and every new
`skillcalc:` warning token (incl. `mastery:`); never map a token by guess. Near 450 KB: report, do not raise the cap.

**Skill pins** (`docs/features/SKILLS.md`): re-pin each only when the release diff explains the move.

- Links: `skillRefs.integration.test.ts` pins the linked item lines per surface (HTM fixtures, bundle lines, mercenary
  slots, mastery sentences); `scripts/lib/skillLinkContent.test.ts` the content files' `skill:` links. A line that stops
  linking because ESR reworded it is a finding; `STAT_MENTIONS` (`skillRefs.ts`) holds the curated stat lines naming one
  skill: a reworded string drops its link, a new skill-specific stat string may need an entry.
- Facts: `skillDetailsWithFacts`, `skillCalcFact*` and the `skillFacts.test.ts` pins move with skills.txt / states.txt
  and the loader TOMLs in `SKILL_FACT_PLUGIN_FILES` (`esrSources.ts`): re-read their diffs (esr:diff section 6); a new
  key or switch is a generator change for the owner. The generator reads only their switches; the rules are hand-coded
  in `build/skillFacts.ts` from the header comments, so `refs.followed` lists them as hand-kept: a reworded rule (e.g.
  cast-on-cast.toml's "cast animation (mode 10) / not an aura / pays its cost", quoted in SKILLS.md "ESR's loader
  plugins") is a generator change for the owner too, and the quote is updated with it. `castOnCast` (Yes on 166 casts,
  No on 42 auras at 3.3.04: `skillFactsCastOnCast`, `skillFactsCastOnCastAura`, pinned in `skillFacts.test.ts`) moves
  with skills.txt `anim` / `aura` / `mana` / `lvlmana`; it vanishes when `enabled` or `cast_trigger` is off or the file
  is gone. `skillfacts:` warnings: a skill gone from skills.txt (rename), an
  unknown `ItemTarget` (owner), a summon without a name string (left out; 3.3.04: Wake of Destruction Sentry).
- Anointment grants (SKILLS.md "Anointments"): each `Anointment` cube row is its own item, named from the description's
  last `( … )`, its grants on the item type (`slots`) of the Enhance pool whose outcome rows take the row's input cell
  (`anointmentPoolCells`, `build/bundleEnhance.ts`; grouped by `compactSlots`). `skillGrantsAnointment` 240,
  `skillDetailsWithAnointments` 163 and `skillGrantsAnointmentNoSlot` 0 at 3.3.04: above 0 means rows whose input cell
  is no pool's (a reshaped pool or description), a generator follow-up; never guess a type.
- Item text: a new item skill without a description shows no text until `ITEM_TEXT_STRINGS` (its mythicaldesc key) or
  `ITEM_TEXT_NOTES` (its docs item note) in `skillItemTexts.ts` names it (`skillDetailsWithItemText`); "has a
  description now" → drop the entry; "item text of …" → the key or note moved.
- Hidden lines and removed facts: re-check the `uncertainLines` and the removed facts (SKILLS.md "Removed after the
  2026-11-15 review") against the owner's list `owner-notes/skills-audit-2026-11.md` (gitignored, local); a changed
  one goes back to the owner, never shown by guess.
- `GAME_LEVEL_CAP` (`constants/levelCap.ts`) is experience.txt `MaxLvl`: `runtimeConstants.test.ts` fails when it moves;
  change the constant and check the 110-level texts (docs, guide) with the owner.

**Modifiers**: `modifiers.json` regenerates from itemstatcost.txt, properties.txt, propertygroups.txt, every item list
(uniques, set items and bonuses, runewords, gemwords, affixes, qualityitems.txt, gems.txt, cubemain.txt),
difficultylevels.txt, charstats.txt, monstats.txt, misc.txt (the utility potion `len` / `calc1` formulas), skills.txt (the
Attack row's crossbow reload `calc4`) and the D2RLoader plugin configs / patches listed in
`ESR_MODIFIER_CONFIGS` / `ESR_MODIFIER_PATCHES` (`build/esrSources.ts`; `esr:diff` section 6 shows their diffs). The
`facts` are what the /modifiers explanations, the guide's difficulty-penalties table and the calculators quote: **a
changed `facts` entry (a difficultylevels.txt value such as LifeStealDivisor / ResistPenalty, or a TOML value such as
crushing-blow `[targets]`, `cast-rate-cap` `fcr_cap`, `dodge-avoid-evade-cap`, `magic-find-soft-tail`, the
`attack-rating` curve, `crossbow-charges` `damage_base` / `standing_reload_bonus`, the `jeweler` `[[gem_effect]]` stats) means every explanation text quoting it must be re-checked** (`content/modifiers/modifiers.md`:
its `{placeholders}` show the new value on their own, but the prose around them, hard-coded numbers in `facts:` lines
and `open-questions.md` may now be wrong; and the guide notes; list them for the owner). `modifierContent.test.ts`
fails when a placeholder no longer resolves, a content key has no `CONTENT_KINDS` entry or a key kind has no text
(`src/features/modifiers/utils/modifierContentKinds.ts`) and the pinned values in `bundleIntegrity.test.ts` ("committed modifiers
bundle") updated with the release diff as the source. A new `modifiers:` warning is a finding: a key kind naming a stat
ESR removed, an unknown item event function, a missing or changed config key, or a config comment that disagrees with
its value (the value wins; when ESR fixes either side the warning disappears, say which). Expected at 3.3: none (ESR
3.3 corrected the crushing-blow.toml comment to "25 -> 6.25 %", which ended the one 3.2.24 warning). A changed `attack-rating.toml` table or curve
must still pass `modifierMath.test.ts` (it reproduces the table). data-review: in the `modifiers.json` entry diff, list
changed facts with old → new values and the kinds whose stats or item counts changed a lot. The modifier peek's
templates (`src/features/modifiers/data/modifierRefs.json`) regenerate from modifiers.json and modifiers.md with
`game-data:update` / `npm run modifiers:refs`; `modifierRefs.test.ts` fails when they are stale, and
`modifierRefs.integration.test.ts` when an ESR rewording drops a page's linked lines below its bound or links prose (a
new string for a key kind: check the "Modifier peek" coverage). See `docs/features/MODIFIERS.md`.

**Skill information page**: `docs/skill_information.htm` (the official "Mercenary and Oskill Information" page) feeds
skilldetails.json's `infoPage` (hand-written oskill descriptions), `infoPageOrder` (the described skills' ids in the
page's order, the Item skills tab's Oskills list; `bundle.skilldetails` lists added and removed ids) and `mercenaries` (`build/skillInfoPage.ts`,
`docs/features/SKILLS.md` "ESR skill information page"). Explain changes of the `skillInfo*` counts (Entries, Names, Skills,
OnlyDescription, MercenaryRows / Skills / Links, Unmatched) with the page's diff (`esr:diff` docs section). A `skilldetails: skill_information.htm … names "<name>": no such skill` warning is a
renamed skill or a new entry whose name differs from the game's: find the skill in skills.txt / the strings and, only
when the match is certain, add it to `NAME_ALIASES` (otherwise report it to the owner); `skillInfoUnmatched` is 0 at
3.3 and the integrity test pins it. "a skills.txt skill not in skilldetails.json" means no item grants that skill
any more: report, no fix.

**Superior affixes**: `bases.json` `superior` / `superiorRows` / `superiorPools` regenerate from qualityitems.txt
(since ESR 3.3 the weights are its `frequency` column; `d2rloader/config/celestialrayone.superior-affixes.toml` keeps the
rules, and its weights table is only the fallback without the column; `build/bundleSuperior.ts`,
`docs/features/GAME-DATA.md` "Superior affixes"). The integrity test checks every row's text and item types and every
item type section against `docs/quality_affixes.htm` (`refs.followed` lists it as `tested`) and pins the 3.3 pools (15,
e.g. Weapon (other types) 37 rows / total 5362). It does not compare the weights: the 3.3 page's Rarity column still
prints the 3.2.24 toml weights by row number (an upstream page issue, asked of the mod author). When ESR fixes the page,
compare the weights again.

**Icons** (`questIcons`, `itemCodeIcons`, `typeIcons`): icons.json `quest` (campaign map quest items), `items` (every
other item by code: Cube, Materials and Enhance cells, the loot filter item browser) and `types` (type ingredients;
broad types have no art by design) grow with new items. A drop means items lost their art: `icons.missing` and
`icons.cube` name them. cube.json `icons` maps each cell text to a token (`i:` code, `t:` type, `u:` / `s:` names).

**Sanctification and D-stoning caps**: enhance.json `sanctification` / `sanctificationOutcomes` /
`sanctificationBonuses` come from cubemain (the `sanctified-dummy` roll row and its `op 18` outcome rows, Lucion's
Relic `u18` on a jewel, since ESR 3.3 also on amulets and rings with the Jeweler perk Hallowed Accessories as
`perkItems`, compared without the marker mods because amulets and rings set `sanctified-jewelry` since 3.3.02;
`build/bundleEnhance.ts`); an `enhance:` warning that the outcome count differs from the roll range, or
another perk / outcome set, is a finding. Anointments are pooled per item type since ESR 3.3 (63 pools, 4,793
equipment outcomes; the 3.2 per-slot pools are gone and saved builds' 3.2 anointments show as outdated, owner decision:
no migration): a new or vanished pool shows in `bundle.enhance` and `builds.crafts`. Since ESR 3.3.03 the Vessel of Souls has no pool of its
own: its tier 4 row sets a fixed `anointed_dummy` (200, enhance.json `storesAnointment`), the "Transform to Mythical … - Anointed" rows turn that into the
weapon's own pool range. Corruption since 3.3.03: one roll row per slot group without a quality (`weap,nru`, `armo,nru`, …) shared by all 8 qualities,
one `op 15` brick row per slot, Body Armor 15 / Belts 18 keep a Low/Normal/Superior variant; `Corruption Legacy Roll` rows are maintenance, hidden. Sanctifications are stored by roll (a planned jewel's, also in build socket fillers; a ring's or amulet's slot crafts): an outcome inserted or removed before others shifts every later roll (`builds.crafts`, `planner.enhancements`; "Item Planner" below). The D-stoning caps (crafting.json `stacking` `cap` /
`capLines`, cube.json rows `dstoneCaps`, the `::dstone-caps` directive) are applied from the rows' `op 16` cap
conditions (`op 15` for light radius) and the earlier `void` `op 15` blockers with the same first input and ingredients (the elemental
Void Shard stops at 300 on those, its own condition reads a stat nothing raises; since 3.3.03 a chain can end on blockers with a last row without a condition,
Blackmoor + Key on armor; `build/cube/dstoneCaps.ts`): a changed cap shows in `bundle.crafting` and
`builds.crafts` (saved builds show the cap next to their D-stoning). A cap condition with another op, or one that
never stops, leaves the D-stoning uncapped with a `crafting: D-stoning "…": …` warning (a finding to explain). The official `docs/special_crafting_outcomes.htm` (corruptions, anointments,
sanctifications, Standard of Heroes) and `docs/vessel_of_souls.htm` are parsed and compared: enhance.json `pageDiffs`
(`build/enhancePageDiffs.ts`, the files win) lists every difference, the Enhance page shows them under the tab and on the
row, `esr:review` keys them by subject. `bundleIntegrity.test.ts` pins the 6 of 3.3.04 (charm anointment roll 3, the
unnamed Hallowed Accessories perk, the uncapped tier 3 magic damage recipe, Cannot Be Frozen 2 vs 1 souls, "1 out of 8"
bases, the Balanced Dagger's gems): a new one fails the pin (a question for the mod author; re-read the row first), a
gone one means the page or the files caught up. `enhance:` warnings "matches no recipe / slot / charm / transform" or
"no … row for" → the page reworded or reshaped a row the parser cannot pair (check `specialCraftPage.ts` /
`vesselPage.ts`), never a difference by itself.

**Standard of Heroes**: enhance.json `standardOfHeroes` / `standardOfHeroesOutcomes` come from the two-input cubemain
rows with output `useitem` adding the hidden `item-upgraded` (`std` plus a unique charm, 12 rows). An `enhance:` warning
about another reagent or a row no longer gated on `item_upgraded` (`op 17`) is a finding; so is a new charm upgrade
outside that shape (Tyrael's Might's four-input rows set the same marker on purpose and are not listed).

**Item Planner** (`/item-planner`, docs/features/ITEM-PLANNER.md; in builds `planned` refs and a runeword's `magicBase`,
builds-feature-docs/FEATURE-BUILD-SHARING.md). A planned item stores its base and socket fillers by code, each affix as
kind + row id + name + signature (`affixSignature(affix, affixes)`: `lvl:mods|itypes|g<group>[|r][|<class>]`, the affix
level, its mods' property codes with params, its item types, group, rare flag and class, `"51:dmg%|weap|g105|r"` for
Cruel; rows alike in all of that, differing only in ranges and frequency, get `#2`, `#3` … in file order: 9 pairs at
3.3.04, the class skill prefixes +2 / +3 and `Fascinating`), a magic runeword as runes.txt key + name (its runes are the
socket fillers) and its enhancements as the builds' craft keys with optional `rolls` (one per outcome mod, by index).
After an update it is re-resolved on load (`resolvePlannedAffix`: same kind and id with the same name and signature,
else the only row of that kind with them; `resolvePlannedRuneword`: the same key with the same name, else the only
runeword with that name and these runes) or shown as "Outdated affix: <name>" / "Outdated runeword" with its stats left
out. **There is no saved-id migration and none is to be added**: an outdated planned item is shown as outdated, never
silently rewritten (owner rule, as for the ESR 3.3 anointments). Planned items live in three places: the browser
(localStorage `item-planner/library` and `item-planner/draft`), share codes and `?item=` links posted on Discord, and
PROD builds. Only the PROD builds can be scanned; say so whenever you give a number.

- What a release can break, and where the review shows it: affix rows inserted, removed or reordered in
  magicprefix.txt / magicsuffix.txt / automagic.txt (ids shift: `planner.affixes` moved, followed by name + signature;
  `ids.itemtext` for the stash name tables), a renamed affix (strings), a changed level, mod list, item type list,
  group, rare flag or class (signature: `outdated`); roll ranges, required / max level, frequency, class requirement
  and excluded types of the same row (`planner.affixes` info: stored rolls outside a new range show "roll … is outside
  its range", other rules show legality problems). The signature tells every row apart (`#n` for the 9 look-alike pairs
  of 3.3.04), so an inserted or removed unrelated row only moves ids: a big `moved` count with 0 outdated is expected
  (inserting one prefix row in the middle of 3.3.04 moves 800 and nothing else). Two outcomes are new costs to explain:
  an edit to only the item types, group, rare flag or class of an otherwise kept row turns the stored affix outdated
  (the counts line says how many "by item types, group, rare flag or class alone"; the old `lvl:mods` signature kept
  them), and a look-alike row inserted before, removed from or reordered among existing look-alikes renumbers the `#n`,
  so the stored affixes of that pair silently take the neighbour's ranges (`resolve to another row`, the residual risk;
  the line names the row it now resolves to and where its own row went). Report both with the scan's numbers and leave
  the resolution alone (a change there is app code, ask).
- Runewords (`planner.runewords`): a renamed or re-keyed runeword, a changed recipe or socket count, rows that became gem
  rows (a rune + gem recipe cannot be made in a magic item, `isGemRow`), new rows of the same key with other item types
  (the planner takes the first matching row in file order: Grief, Unlawful, Plague), changed mods (stored rolls realign
  by index, clamped). A runeword ref's `magicBase` is a planned item too (its base and affixes), but its runeword is the
  ref's (`variants.runewords`). Jewel rows: the planned jewels in a magic runeword's jewel sockets choose among the rows
  that differ only by jewel kind (`jew` / `mjw`, every order: `rowForJewels`); `plannerJewels.test.ts` ("the data")
  pins that those rows have the same mods and that every order of kinds has a row. When it fails, a jewel kind now
  changes the stats or a socket takes only one kind: the planner handles both (the row follows the jewels, the dialog
  offers only the kinds a row takes), so report it for the docs and the owner, do not loosen the test.
- Bases (`planner.bases`, with the planner's own `isPlannerBase` / `baseQualities`): a removed or renamed code, quality
  flags in itemtypes.txt (Magic / Rare / Normal: which bases can be magic or rare), socket caps (`socketCaps` by item
  level, `gemSockets`; a stored socket count above the new cap is listed as a problem, "N sockets: <base> allows up to
  M"), automod pools (`autoGroup`), a removed socket filler (itemtext.json `socketables`: "No stats are known for the
  socket filler"). New item types or bases appear on their own when the flags allow; check that a new type of gear has a
  `baseSlot` (builds `slotFit.ts`), else its enhancements show "not included".
- Enhancement numbers (`planner.enhancements`; `builds.crafts` compares the shown lines and keys): corruption and
  anointment outcome mods (roll ids, ranges, chances, quality `variants`), forging `statsBySlot`, D-stoning steps and
  caps and the gem-meld limit (`stackingRows`, applied with `stackingCraftStats` as the planner does: "24 uses add
  93:120" is Dragon Stone on a weapon). A changed number of mods misaligns stored `rolls`: report it as a finding.
- Storage limits (`planner.storage`, `ids.stash`): stash.json save bits / add; the planner holds summed stats at them
  (Enhanced Damage and Enhanced Defense −11 to 500 at 3.3.04, the mod author's "500% weapon cap is the save bits").
- Perks (`planner.perks`): Power Overwhelming is pinned as `archaeology_13` (`builds/utils/powerOverwhelming.ts`, its
  test); Scribe's Blessing (Blacksmith, weapons and armour) and Hidden Potential (Jeweler, rings and amulets) are
  hard-coded in `plannerLegality.ts` `extraAffixPerk` and `ItemCrafter.tsx`. A moved perk or a reworded rule (two
  affixes, other item types) is an owner question; never change the rule from a perk text alone.
- Rules read from cubemain by hand (the 2026-12 feedback round; ITEM-PLANNER.md and FEATURE-BUILD-SHARING.md
  "Enhancement target"). For each: what breaks it, what catches it, what needs your eyes in the cubemain diff.
  - Enhancement target (`builds/utils/crafts.ts` `EnhancementTarget`): the corruption slot is the enhance.json slot
    whose `typeCode` is the base's most specific ancestor (`quiver` for `misl`). A new or retyped corruption slot fails
    `crafts.test.ts` "judges every planner base by its own types" when a base's slot is not one of its types and shows
    in `bundle.enhance.json` / `builds.crafts`; read which bases move tables (`OWN_KIND_NAMES`, the "Quivers can only be
    corrupted." text). Quivers: only their 30 corruptions (`bundleIntegrity.test.ts` pins the slot), no anointment,
    forging, D-stoning or meld (no row takes `misl`; forging blocked by the "Trap Quiver" rows): a new quiver row in the
    diff is a rule change to report.
  - Quiver sockets (hand-coded, `plannerSockets.ts`): 1 socket at any item level from the "Adds Socket(1)" rows (gem +
    Socket Donut for normal / magic, Lucion's Essence `u17` for rare / unique), saved as `aq0` / `cq0`
    (`SOCKETED_QUIVER_BASES`, the save import). Nothing compares these rows: read them, and weapons.txt `aq0` / `cq0`
    (`gemsockets` 1). Boar, Hare and Death on magic quivers: `plannerRuneword.data.test.ts` "makes the 1-rune quiver
    runewords" fails when runes.txt drops `misl`. `planner.bases` info on quiver `socketCaps` means the cap-1 rule may
    now be the data's.
  - Rune forging subtypes (crafting.json `subtypes`: wand / staff / orb rows and the Mythical Arcane Staff `m11`, before
    the weapon rows): the planner takes the first matching row in file order (game fact 30). New or reordered rows show
    in `planner.enhancements` info and `builds.crafts` (`forging …` value with `subtypes`); a subtype row after the weap
    row or without one warns (`crafting: rune forging "…": cubemain line N (…) comes after …, never used`, `… has a …
row but no weapon row`, the generator's wording). `crafts.test.ts` "gives a wand, a staff and an orb their own rune forging bonus" pins I
    Rune; re-pin from the rows.
  - `nru` (not a runeword): every corruption and anointment row (the Dummy Stat rows, the Sanctimonious ones, every
    outcome row), the Rune and Skill Forging rows, the normal / superior / low quality All Skills and Stat Forging rows.
    The app hard-codes this (`craftUnfitReason`, `forgingBlocksRuneword`; a gemword counts as a runeword); only the
    anointment roll rows are checked from data (`enhance.json` `anointment.noRunewords`, pinned true in
    `bundleIntegrity.test.ts`). Read the diff for a row of those kinds added or changed without `nru`, or `nru` added to
    the magic All Skills / Stat rows, D-stoning or melds: the runeword block is then wrong (report; app code). Stored
    builds that break it: the scan's `craft runeword`.
  - Transforms (`[SECRET31]`–`[SECRET36]` with the `item_levelreq` = 0 condition, generator `attachTransforms` →
    bases.json `transforms`): renumbered secrets, a dropped or other condition, a new base pair or quality.
    `planner.bases` (finding: a counterpart lost for rare, unique or set; info: gained), `bundleIntegrity.test.ts` (54
    bases, mutual pairs of one tier and level, qualities exactly `uni,set,rar,crf`), the generator warning `bases:
cubemain line N has an unknown quality …`. A magic quality (`mag`) fails that pin: the planner only transforms rare
    items and tells magic ones the recipes do not take them (owner question before code). Scan: `planned transform`
    (a `rolledAs` no longer valid), `transform` (a unique / set worn as another kind whose base lost the counterpart),
    `craft as` (a forging or meld made as a type on an item not transformed), `craft` (an `as` family the option has no
    row for). `rolledAsFromSave.data.test.ts` reads the fixture saves' gloves, belts and boots.
  - Maple Leaves (`[SECRET50]`, hand-coded `baseMapleLeafStep`: −1 on `weap`, −2 on `armo` / `ring` / `amul`, none on a
    quiver or jewel; the only `item_levelreq` adders the D-stonings and melds): other amounts, item types or a new row
    that adds or removes level requirement show only in `bundle.cube.json` and the diff; `crafts.test.ts` "Maple
    Leaves" pins the steps. Not scanned (a stored `mapled` where no row applies is a visible problem).
  - Second anointment (Sanctimonious rows 1875–1966: `"<type>,nru[,sock]"`, op 3 on `blacksmithing_15`): enhance.json
    `secondPerk` per pool; `sanctimonious.test.ts` pins the perk id against specializations.json and that only the ring
    and amulet pools lack a second anointment. A pool type gaining or losing its rows, the socketed variant gone (the
    "never Socketed (3) on a socketed item" rule) or another perk stat: read the rows, report.
  - Sanctification (`enhance.json` `sanctification`, `sanctificationOutcomes`; jewels, and rings / amulets behind
    Hallowed Accessories `jeweler_11`, `hallowedAccessories.test.ts` pins the perk, `perkItems` `amul,ring` and `once`):
    `bundleIntegrity.test.ts` pins 217 outcomes of 3 mods without chance. A changed count or an outcome inserted mid-list
    renumbers the stored `roll`s: `builds.crafts` (`sanctification N` lines), `planner.enhancements` (mod counts),
    scan `craft` (a roll the data no longer has) and `craft rolls`. Never renumber stored rolls. The fixture test
    "finds no sanctified item in the saves yet" fails once a save brings one: add it as ground truth (stats 234 / 236 /
    1057), do not delete the test.
  - Jewels: their affixes are ordinary affix rows (`planner.affixes`, scan `planned affix` inside sockets).
    `JEWEL_BASE_CODES` is pinned to every `jewl` base (`plannerJewels.test.ts` "are every base of type Jewel"); a new
    jewel base fails it. The rare limit of 4 affixes, 3 of a kind (`RARE_JEWEL_AFFIXES`) is hand-coded: a patch note on
    jewel affix counts is an owner question. Runeword jewel rows: `plannerJewels.test.ts` "the data" (above); scan
    `planned runeword jewels`, `runeword jewels` (the ref's own variant's rows the chosen base can hold, as the app's
    `rowsForBase`), `planned runeword fit`; `planned slot` a planned jewel in a gear slot (hand-edited JSON).
  - Share code length: the decoder rejects codes over 8 000 characters; `plannerJewels.test.ts` "the share code of a
    6-socket item full of the longest sanctified rare jewels decodes within the limit" (7 729 at 3.3.04) fails when
    affix rows, signatures or outcomes grow. Raising the limit is app code: ask.
  - Stored builds carry slot flags (`SlotFlags.transformed`, `mapled`), planned jewels in sockets and sanctified jewels:
    report the scan's lines above with the counts. Not scanned: enhancements a build saved on an off-hand weapon or
    quiver from the old shield lists (the app shows them as not applicable) and `mapled` on an item no row takes.
- Generator warnings for the planner's saved-stat data (`build/savedStatMods.ts`, "Affix mod stat ranges" under "When
  things go wrong"): `affixes:` / `runewords:` / `enhance:` / `crafting:` "… saves a X-Y range, the mod rolls …" (a mod
  whose saved stats no longer follow its roll: the planner's numbers for it are wrong), "… unknown stat / skill /
  property" (a new property or stat the reader does not know: the mod has no numbers), "… property group … rolls a
  random pool, kept as text" (shown as text, not added), and the `crafting:` stacking-row warnings (a D-stoning or meld
  row changed shape: new blocker, qualifier, op or level requirement step). None at 3.3.04; each new one is a finding:
  explain it with the properties.txt / cubemain.txt diff, fix only with the owner's OK (generator code).
- Pinned tests: what a failure after an update means and how to re-pin it honestly (the expected value follows the
  release diff; never loosen an assertion, widen a bound or add a "known" entry to make it pass):
  - `bundleIntegrity.test.ts` "give every affix text, every mod saved-stat ranges or text, and the names itemtext.json
    stores at id + 1": a mod with neither stats nor text or a stat id itemtext.json lacks → a property the reader does
    not know (generator follow-up); `affixesNoTextDropped` (2: s1466, p9) moved → read the dropped rows in the
    generator log, re-pin only for genuinely empty rows; a name at `id + 1` that differs → the save name tables and
    affixes.json disagree (the save import and stash names would read other affixes): a generator bug, never re-pin. The
    runeword, enhance and forging / stacking blocks after it fail the same way for their bundles.
  - `plannerItemText.fixture.integration.test.ts` (skipped without the owner's gitignored saves in `test-fixtures/stash/`
    and `test-fixtures/character/`): its counts are printed, not pinned (at 3.3.04: 835 of 860 checked items with every
    predicted stat in range, 464 of 562 simple items rendering exactly, the two magic runewords, "hand of Justice" with
    Dragon Stone ×6); the assertions are lower bounds and "no new kind of mismatch". The saves are from the old version
    and store affix ids (save id − 1), so after an id shift they read other affixes: a new mismatch kind then means the
    fixtures are stale, not that the planner broke. Say so, compare with the `planner.affixes` moved list, and ask the
    owner for saves from the new version; never add the mismatch kind to `KNOWN_STAT_CLASSES` / `KNOWN_LINE_CLASSES`.
    Counts move only when the fixtures or the affix data change; report the new numbers in the final report.
  - `plannerAddedUp.test.ts` (Enhanced Damage held at 500 by 9 save bits, add 11; the owner's sword at 747%) →
    `planner.storage` or a changed corruption / Forging Hammer: re-derive the numbers from the itemstatcost.txt /
    cubemain diff and update the docs' examples with them.
  - `plannerEnhancementStats.test.ts` (the owner's sword: corruption, anointment, rune forging, D-stonings, a meld; the
    20 / 10 meld counter; corruption variants only for Superior / Normal / Low Quality) and
    `game-data/engine/stackingCraft.test.ts` (Dragon Stone 24 uses to +120% IAS, Spider's Silk 40 × 12 then 12 and 8,
    Holy Symbol, Forging Hammer uncapped, shared strength cap, meld counter, tiers): a changed cubemain row → re-pin from
    the row (`planner.enhancements` lists the totals); a new op, qualifier or blocker shape → `stackingCraft.ts`
    follow-up (ask).
  - `plannerRuneword.data.test.ts` (every runeword row without gems made on every planner base it is for; only the
    `char` recipes have no base): a failing pair is a new item type, socket cap or gem row; read it, do not exclude it.
  - `builds/utils/powerOverwhelming.test.ts`: the perk moved (`planner.perks`); change `POWER_OVERWHELMING_PERK` only
    with the owner's OK (stored builds' perks are ids too: report the scan's specialization lines).
  - The save import (`src/features/character/engine/plannedFromSave.ts`, `buildDraft.fixture.integration.test.ts`,
    `characterItems.fixture.integration.test.ts`; CHARACTER-SAVE.md "Start a build from a save"): reads affixes by save
    id − 1, so the same stale-fixture rule applies; "an affix affixes.json no longer has" keeps the item custom.
- New saves: when the owner supplies saves written by the new version (`test-fixtures/stash/*Modern*.d2i`,
  `test-fixtures/character/*.d2s`, gitignored), run
  `npx vitest run src/features/item-planner/engine/plannerItemText.fixture.integration.test.ts src/features/character`
  and read the printed counts. A new magic runeword or an item with enhancements in its own stats becomes a new case:
  add it to `ENHANCED` only with the crafts that explain it (from the save's cap stats, as Dragon Stone ×6 was) and list
  what stays unexplained by stat id; a new mismatch kind is a planner bug or an unmodelled rule to report, not a known
  class. Update the counts in ITEM-PLANNER.md and CHARACTER-SAVE.md.
- Game facts: re-read the release's patch notes and changed loader configs (`celestialrayone.archaeology.toml`
  `[magic_runewords]`, the blacksmith / jeweler perk tomls, `docs/specializations.htm`) for anything that answers an
  item of ITEM-PLANNER.md "Game facts not verified" (affix level formula, automods, Ethereal, sockets per method,
  enhancements on rare items and magic runewords, class affix levels, the extra affix, the magic runeword's title, row
  order, jewel sockets, how the cube writes enhancement stats, stats past the save limit, D-stoning rows, quivers,
  transforms, Maple Leaves, the second anointment, rare jewels, sanctification, first-matching cube rows) and for
  anything that changes magic / rare / runeword / enhancement rules (affix count limits, the perks, corruption on new
  qualities, Enhanced Damage caps, new socketing methods). Report each to the owner with the patch-note line; never
  change a planner rule from it without asking. The owner's in-game list is `owner-notes/item-planner-in-game-checks.md`
  (gitignored): name the items a release answers or makes urgent.
- Docs to refresh: ITEM-PLANNER.md (affix / runeword / pair counts in "Data model" and the data test, the "at most 110
  characters" signature length, the look-alike pair count and the `"sig"` examples (take them from affixes.json with
  `affixSignature`), examples whose ids or rolls moved, the ground-truth counts, the 16 gem rows, the Ko `r19` note),
  GAME-DATA.md "Saved-stat ranges per mod" (mod counts, text-only mods, file sizes of affixes.json, runewords.json,
  enhance.json, the 361 `stackingRows`), CHARACTER-SAVE.md (save import counts). Counts that come straight from the
  bundles are edits in step 5; the ground-truth counts need the owner's saves.

Known genuine data, not findings: Sully's template has long validated with few or no warnings (`docs/features/LOOT-FILTER.md`; up to v0.7.0 6 for `item_addskill_tab`, gone since its `statMax` formulas), and the parser's single-number `activeInLevels` warning on his Ancient Scroll hide rule is expected (`npm run loot-filter:template` prints the current counts); the official `changelogs.html` stopped at 3.2.02 (patch notes live in the
repo's `patchnotes/`); `modinfo.json` in the clone is stale upstream (3.2.09), ignore it.

### Hand-kept data (SKILL step 5.8)

`refs.followed` lists the changed files below; `mapbosses.page` and the integrity tests catch most data moves. Data
files (`src/features/*/data/*.ts`, `content/`) may be edited in step 5; generator constants (under `build/`) only after
the owner's OK.

- **Map bosses** (`docs/endgame_maps.htm`): areas.json `mapBosses` come from levels.txt bosses, monstats and the
  treasure classes (`build/bundleMapBosses.ts`, `build/treasureClassOdds.ts`; `NAME_OVERRIDES` in
  `build/treasureClasses.ts` names ids without a string, such as `diabloclone`), the set drop from
  `celestialrayone.boss-set-unique-drop.toml`. Hand-written in `src/features/campaign-map/data/mapBosses.ts`: fight,
  damage and uber notes, the page's `page` figures and its ability names (`abilities`, with `minions` under the page's
  heading for each; names only, in the page's order, typos "Meteor Spirtal" / "Withering Efigies" fixed; the All map
  bosses list, CAMPAIGN-MAP.md). A new or renamed boss fails `campaignMapIntegrity.test.ts` (also when a boss has no
  ability names); a renamed, added or removed ability on the page is a data edit; an
  `areas:` map boss warning (no monstats row, no generic loot roll, a set-drop unique not in uniqueitems.txt) is a
  finding. ESR 3.3.03 and 3.3.04: 30 known differences (3.3: 49; 3.2.24: 32, owner-checks questions 24–28; 3.3 added the 19 "Alien Artefact
  2% in the files, page: Archaeologist perk only" lines and fixed Herald of Doom's orb and map and Lucion's missing
  terrorized table; 3.3.03 moved the Tier 2–4 key chances and Rathma's and Lucion's map chance in the files). The page's terror
  paragraph is gone since 3.3.03, so the app no longer quotes it: tier 5 shows the files' shards and `terrorUnconfirmed`
  only marks a boss with no terrorized table.
- **Weapon masteries** (`docs/weapon_mastery.html`): masteries.json comes from the cubemain "Apply Awaken Weapon Mastery
  Token" / "Remove Weapon Mastery" rows (grouped by their `weapon-mastery-<weapon>` property since ESR 3.3; "True
  Master" any-weapon rows give the bundle's `anyWeaponPerk`) and the awakened tokens' `u24desc` … `u41desc` strings
  (`build/bundleMasteries.ts`); the Bases page (`codes`), the skill cards and the skill peek read it. Hand-kept:
  `GROUP_RULES` (skills lines naming a group), `LOWER_CASE_MENTIONS`, `HIDDEN_MOD_LABELS` (mods without item text). New
  `masteries:` warnings: "names no <class> skill" → a new group heading (propose a rule); "has no item text" → a label
  (propose); "takes <code>, which cannot get this mastery", "no awaken / remove row takes", a description naming other
  weapons or ingredients → genuine data, a question for the mod author. `bundleIntegrity.test.ts` pins the 20
  specialisations of the page (ESR 3.3 lists the Warlock Void Blade too), the Orb "Spells" skills (the skills whose
  formulas read `weapon_mastery_orb_1`), the 17 families, the knuckle gap and the 6 warnings of 3.3.03 (unchanged in 3.3.04). The
  `/weapon-masteries` page reads the same bundle; `build/masteryPage.ts` parses the official page into `pageRules`
  (drop odds), `pageNotes` (footnotes) and `pageDiffs` (the files win; 3 in 3.3.02: Stag Bow, Fend, Orb heading), so a
  reworded page shows in the bundle diff and on the cards: re-read each new difference. Warnings "the formulas of …
  read <stat>, the text does not name them" / "the text names …, whose formulas do not read <stat>" are the mastery's
  skills.txt formulas disagreeing with its text (the page shows the text): a question for the mod author, not a fix here.
  A new page row or heading the parser cannot pair is a `Row "…"` difference. New class weapons without apply rows land
  in `noMasteryBases` (the page's knuckle note).
- **Skill text notes** ("Tooltip vs game files", skillnotes.json): automatic notes are recomputed
  (`build/skillTextChecks.ts`), curated ones (`build/skillTextNotes.ts`) pin their cells and quoted text.
  `skillnotes:` warnings and `skillTextNotes.test.ts` failures mean: a curated note's cell or quote changed (re-read the
  note: fixed upstream → delete it and its question, else update the pinned values), a new automatic note has no
  question (add one to `AUTO_NOTE_QUESTIONS`, or `AUTO_NOTE_EXCLUDED` with the reason when it is not a disagreement), an
  automatic note or question disappeared (fixed upstream: drop the map entry, tell the owner). Before keeping a note on
  the card, read the d2rloader plugin configs naming its skill (`PLUGIN_MENTIONS_REVIEWED`; the test fails on a new
  mention) and SKILLS.md's engine rules (srvstfunc 39 → calc2, sumskill reads, helper rows, livecheck missiles); not
  proven → `card: false` (question only). The `skillNotes*` counts move with them. Edits to the notes file are data
  edits; check changes need the owner's OK.
- **Kill Ledger** (`docs/kill_ledger.htm`, `celestialrayone.ascendancies.toml`): killledger.json comes from cubemain
  (tiers, the boss rows by `kill-ledger-*` marker), which monster sets which `kill_check` value and the 60 second window,
  areas.json `mapBosses` and the `leddesc` string (`build/bundleKillLedger.ts`). Since ESR 3.3.04 the ascendancies plugin
  credits boss kills: the toml's `[[kill_credit]]` tables (`monsters` = monstats.txt row index, `value`, `value_above`)
  and `kill_credit_frames`; without the toml the generator falls back to the monprop `death-skill` rows and the
  `Just Killed …` skills (3.3.03 and older; 3.3.04 removed those death skills, which emptied the bundle until the
  generator read the toml). The page is parsed and compared: `pageDiffs` lists every difference (a question for the mod
  author; the files win). `killledger:` warnings: "matches no monster" for every boss at once → the crediting moved
  again (read the toml / monprop diff); one boss: "unknown boss label", "not in the areas.json map bosses", an
  `ascendancies.toml kill credit` index not in monstats.txt, a page row with no boss → a renamed, moved or new boss;
  check the rows and add it to `bundleIntegrity.test.ts`.
- **Specializations** (`docs/specializations.htm`): specializations.json comes from
  `celestialrayone.specializations.toml` (rules, perk stats and string keys per tree), the strings, misc.txt / cubemain
  (Tesseract, Token of Absolution), the treasure classes (shard drops, perk-gated drops) and the perk plugin configs
  (`celestialrayone.alchemy` / `blacksmith` / `jeweler` / `archaeology.toml`, sections by `perk_stat`)
  (`build/bundleSpecializations.ts`); the perk icons come from `hd/global/ui/specializations/<tree>.sprite`
  (`npm run game-data:icons`). The page is parsed and compared: `bundle.specializations.json` `pageDiffs` lists every
  difference (a question for the mod author; the files win). `PERK_ITEMS` is hand-kept (perks promising an item).
  `specializations:` warnings: "no table or launcher config reads it", "no cubemain row makes", "drop from N monsters
  with no perk condition", "the description says N %, the files …" → genuine data, a question for the mod author; a
  missing config, string or icon sheet → a rename to follow. `bundleIntegrity.test.ts` pins 4 trees × 15 perks, the
  rules, the 9 cube-linked perks, no `pageDiffs` (`docs/specializations.htm` caught up in 3.3.03; a new difference fails the pin: a
  question for the mod author) and no warnings (3.3.02 fixed the
  Elixir of Reincarnation recipe and the Alien Artefacts gate; `PERK_DROPS` stays, because the map boss table prints the
  2% for everyone: the gate sits one treasure class down). Deep Pockets is read by nothing in the files but
  granted by the plugin (mod author), so its `plugin` answer keeps it from warning. The `?tree=&perk=` slugs are linked from the guide and other pages: a renamed perk changes
  its slug (check `content/guide` for `page:/specializations` links).
- **Mercenaries** (`docs/skill_information.htm`, `excel/hireling.txt`): mercenaries.json joins the page's Mercenaries
  table (variants, names) to the Version 100 rows (`build/bundleMercenaries.ts`). Hand-kept: `HIRE_DESC` (page type
  label → `HireDesc`), `FILE_HIRELING` ("Sorcerer" / "Sorceror"), `SUSPECT_DEXTERITY`, and in the page's `mercenariesView.ts` `VANILLA_WEAPONS` and `HIRELING_SETS`.
  A slot hireling.txt names `<Skill> Hireling` is the hireling's own copy (`origin: 'mercenary'`, own formulas) and the
  slot links it, not the class skill (Conduit / Whirlpool Hireling, pinned in `skillPeekValues.test.ts`).
  `mercenaries:` warnings: "only on the page / only in hireling.txt" → a genuine difference, a question for the mod
  author; "unknown type label", "no hireling.txt row", "is on no row of the page", "matches no skill" → a rename to
  follow; "differs between difficulties" → the file stopped repeating a band's stats, so the merge in `buildVariant`
  needs a look; "the suspect dexterity … is gone" → ESR fixed it, drop the `SUSPECT_DEXTERITY` entry.
  `bundleIntegrity.test.ts` pins the 16 variants, hirelings, acts and types, and no warnings. Slugs (`desert-mercenary`,
  `combat`) are linked from the skill cards and the guide.
- **Character sheet** (`celestialrayone.archaeology.toml`, `celestialrayone.charm-dedup.toml`, `charm-inv.toml`,
  `celestialrayone.ascendancies.toml`, the resistance floor display patch): charsheet.json (`build/bundleCharSheet.ts`)
  reads them. Ascendancies (ESR 3.3.04+: no stone, the plugin applies the tiers and the save keeps only stats 1064–1067):
  charsheet.json `ascendancies` (the toml's `[[ascendancy]]` in window order, which is the saved 1-based index: a
  reordered toml changes every save's ascendancy) and `ascendancyRules` (saved stats, class skill properties, Lich King
  properties, the old stone conversion keys); the generator throws on other saved-stat names, another
  `class_skill_properties` order, a property it cannot read, a `class-skills` range or a missing tier list. New tier
  properties or skills show in the `bundle.charsheet` diff (`ascendancies`, `skills`); compare the toml tiers with the
  Ascendancies page text and report differences to the mod author (3.3.04: Soul Warden T4, Stance Dancer T4, Mana Warden
  T5). It throws when the Runic
  Insight perk stat is no longer `archaeology_3`, the patch no longer says `min(75+maxresist, 95)`,
  `allow_inventory_charms` is gone or a class passive gets a `passiveitype`: follow the change in
  `src/features/character/engine/sheet/`. It also throws when the experience.txt class columns differ, charstats.txt is not
  the 8 classes in order, or a weapons.txt row is neither a weapon nor a quiver (a `misl` descendant) by its item type: read
  the change (a new class, a new quiver type) before touching the engine. `skills.txt` `weapsel` drives the off-hand attack
  rating line and states.txt `transform` / `gfxtype` the shape-shift group: a changed value there changes the page. Hand-kept
  engine constants: resist cap 75 / ceiling 95, physical cap 50, Anya +10. With fresh ground-truth saves, re-run
  `sheet.fixture.integration.test.ts` (and `buildDraft.fixture.integration.test.ts`: the build stats from the same save);
  it also reads the owner's 3.3.04 save (`test-fixtures/character/ground-truth/spintowin-3.3.04/`, Blademaster tiers 1–4)
  to check the saved-stat ascendancy, and the 3.3.03 pair to check the old stone conversion.
- **Character buffs, forms and What if** (same bundle, docs/features/CHARACTER-SAVE.md "Buffs", "Shape-shifted forms",
  "What if"): three more skills.txt columns decide what the Buffs card offers, so a changed value changes the page without
  any warning. `range` (`h2h` / `rng` / `both` = an attack, `none` / `loc` = cast) with `weapsel` and `passiveitype`:
  which buffs can be "cast on weapon set II" (`engine/sheet/otherSet.ts` `castOnSwap`). `restrict` (blank = unshifted
  only, 1 = any form, 2 = only the `State1-3` forms) and a shape-shift's `aurastate`: which skills a form allows
  (`engine/sheet/forms.ts`). After a release that touches skills.txt, diff those columns for the class skills
  (`git diff` of charsheet.json, or the txt diff) and read a new shape-shift, a new form state or a skill that moved
  between cast and attack against the docs' lists. The sheet tests name skills by skills.txt row (`BATTLE_ORDERS = 570`,
  `FRENZY = 574`, `WEREWOLF = 595`, `FERAL_RAGE = 608` … at the top of `buffs.test.ts`, `whatIf.test.ts`,
  `sheetView.test.ts`) and by name (`castOnSwap`'s cast / attack lists): inserted or renamed skill rows fail there; fix
  the constants, not the engine. What if: the stat picker's `STAT_OPTIONS` in `engine/sheet/whatIf.ts` is a hand-kept
  list of itemstatcost names (a renamed or removed stat drops out of the picker silently; `whatIf.test.ts` "offers only
  stats the sheet applies" and the label checks catch most), the skill tabs and single skills are derived from the
  class skills' `tab`, and the skill list from every skill's formulas (`listWhatIfSkills`). The docs quote numbers from
  the owner's saves (SpinToWin: Battle Orders level 20 → life 8,363; Javazon: Battle Orders 25 cast on set II → life
  2,893), pinned by `whatIf.fixture.integration.test.ts` and `sheet.fixture.integration.test.ts`, which are skipped
  without the gitignored saves in `test-fixtures/character/`: a rebalanced warcry or aura changes them, so run those two
  files locally and update the docs with the new numbers. Buffed and what-if numbers have no in-game ground truth yet.
- **Combat tab** (`combat.json`, `build/bundleCombat.ts`, after areas.json and modifiers.json): monster defense and attack
  rating per area, map and boss from levels.txt / monstats.txt / monlvl.txt / monumod.txt and the attack-rating curve of
  `celestialrayone.attack-rating.toml`. A missing curve fact throws; `combat:` warnings (a curated boss or pool monster
  missing from monstats.txt, a map zone mixing levels, a missing monumod constant, a worked example that no longer
  reproduces) fail `bundleIntegrity.test.ts`. A rebalance shows as changed pinned numbers: re-derive the worked examples in
  docs/features/CHARACTER-SAVE.md "Combat tab" and update `WORKED_EXAMPLES` rather than silencing the warning.
  Hand-kept rules no file holds (`combat/monsterStats.ts`, `combat/combatRows.ts`): the Players setting (`withPlayerCount`:
  +8/128 of the monster's attack rating per extra player in Nightmare and Hell, nothing in Normal, nothing on monster
  defense; the original game's rule, which CelestialRay confirmed for ESR 3.3.03 "except the loot"), −% Target Defense
  at half strength on uniques and superuniques (the attack-rating.toml `live_monster_defense` comment) and on act and map
  bosses (owner-confirmed), and Ignore Target's Defense on bosses (unknown, flagged on the page). A patch note or a
  loader plugin about `/players`, monster scaling per player or target defense → re-read these and the Combat notes in
  `HitChanceView.tsx`.
- **Enhance pages** (`docs/special_crafting_outcomes.htm`, `docs/vessel_of_souls.htm`): parsed and compared into
  enhance.json `pageDiffs` ("Sanctification and D-stoning caps" above; 6 pinned at 3.3.04): a new difference is a
  question for the mod author, a gone one means the page or the files caught up. The Vessel transforms' mods come from
  cubemain, also through propertygroups.txt groups whose entries all apply (PickMode 0; 3.3.04:
  `vessel-transform-crossbow` / `-throwing` on the Marksman Crossbow, Balanced Hatchet and Balanced Dagger rows):
  `tinkering` is the `tinkerflag2` min..max, compared with the page's "+(50 to 75) Tinkering Points" and pinned on all 29
  transforms in `bundleIntegrity.test.ts`. A renamed group or another PickMode drops the group's mods without a
  warning; the pin or a new `pageDiffs` entry shows it.
- **Elixirs** (`docs/specializations.htm` Alchemist perks): elixirs.json comes from misc.txt type `upot`, the
  `Utility Elixir` treasure classes, the Gem Infusion cube rows and `celestialrayone.alchemy.toml`
  (`build/bundleElixirs.ts`; `ESR_ALCHEMY_FILE`, `shrines` in `TABLES`). A changed formula, drop chance or perk fact
  shows in the `elixirs.json` diff; re-read the guide's `elixirs` note and docs/features/ELIXIRS.md against it. New
  `elixirs:` warnings: a line that renders without its value (a stat whose descfunc divides or hides it), a
  ConditionCalc that is no perk check, a missing root class or config → read the change, then propose a rule.
- **Cube page** (`docs/Eastern Sun Resurrected Cube Recipes.html`): `CUBE_SECTIONS` in `build/cube/cubeCatalog.ts` (the
  page's anchors, `notes` rewritten from its footnotes, guide slugs) and `FAMILY_NOTES`; `TYPE_NAMES` in
  `build/cube/cubeRows.ts` gives itemtypes.txt types the page's words (`tors` "Body Armor", `mmap` "Endgame Map" for
  the string-less "Mythical Map"; `bundleIntegrity.test.ts` pins "Any Endgame Map + Key"). A renamed anchor breaks the
  "Official: <section>" links. The page lagged the files in about 31 places at 3.2.24 (cube audit 2026-11-07), so read
  a page change against the cubemain diff before editing the notes.
- **Modifiers**: `ESR_MODIFIER_CONFIGS` / `ESR_MODIFIER_PATCHES` are `hand-kept` (the prose quotes them); configs that
  `content/modifiers/modifiers.md` cites without the generator reading them (damage-overflow-fix, immunity-dot-clear,
  summon-resist-cap, skill-line-merge, …) show up through the citations.
- **Campaign Maps page, ascendancies**: SKILL steps 5.6 and 5.7. From `docs/Eastern Sun Resurrected Maps.html`, besides
  the notes and links sourced `official`: the special areas' `place` lines in `data/areas.ts` (17 page cards on 24
  levels; the page's words, "Kurast Bazzar" spelled right, Nihlathak's "Level 1" size left out; the integrity test keeps
  them on special areas only and the same on every level) and `SUPERUNIQUE_LEVELS` in `build/bundleAreas.ts` (levels
  where only a superunique stands, which get their `MonLvlEx` area level: Dimensional Gate 121 Pindleskin; the files place
  superuniques per act only). Its `areas:` warnings (the superunique or level is gone, no `MonLvlEx`, monsters of its
  own) and a page card moving a superunique → propose the constant. Since ESR 3.3.04 `docs/ascendancies.htm` has no recipe
  tables: the parser keeps the tier challenges and every other `<h3>` with a description table as a section (the Lich
  King Bonus); the how-to panel's summary (orb → panel → tiers on the kills) is hand-written in
  `AscendancyHowToPanel.tsx`, and the cube family `ascendancy` is the one Orb of Creation row. A page that brings
  recipes back, or a section the parser drops, shows in `ascendanciesParser.test.ts`.

- **Help with the app** (`/help`, docs/features/HELP-WITH-THE-APP.md): the Skill text and hidden-line lists come from
  skillquestions.json and skillnotes.json and follow the release by themselves (the `skillQuestions*` counts move). The
  hand-written lists in `content/help/*.md` do not: after the release, re-check that each open item still applies
  against the new files and patch notes (a cell or value the item quotes, a recipe or treasure class it names, a
  "The app shows" prediction that moved with a calculator change). A fixed or answered item leaves the file, a changed one
  is updated, a new open question from this release (the mod-author questions below) may be added in the same neutral
  public wording; `npx vitest run src/features/help` checks the format, the skill ids and the private markers.

A new feature that follows an official page or launcher config adds it to `ESR_REFERENCES` (SKILL step 8).

**Questions for the mod author**: page-vs-files differences (`mapbosses.page`, the cube page, new `pageDiffs` entries of
enhance, killledger, specializations and masteries), genuine data warnings
(`masteries:`, `superior:`, `modifiers:`) and other upstream data bugs are not fixed in the app. The owner keeps them in
"Questions for the mod author" of the latest `owner-notes/owner-checks-*.md` (gitignored) (the owner's file: do not edit it). In the
final report, list new questions ready to paste and the existing ones this release answers (the difference or warning
is gone).

## Review agents (SKILL step 4)

Spawn all three in one message, `model: opus`, `subagent_type: general-purpose`. Each brief starts with: "READ-ONLY
review for the /esr-update of the D2R ESR Runeword Browser at <repo path>, ESR <old> → <new>. Do not edit, stage or
commit anything in the repo or the ESR clone at <clone path>. Write your result to <$S>/<file>. Return findings as
`severity | claim | evidence (file:line, command output) | proposed action`, most severe first; say what you could
not check." Then:

1. **data-review** → `data-review.md`. Read `$S/summary.md`, `$S/diff.txt`, `$S/review.md`, `$S/update.log`,
   `$S/user-data.txt`. Explain every count change, warning, bundle change, id shift, variant shift, craft change and
   test failure with the release diff (table rows, patch notes), and every `refs.followed` and `mapbosses.page` line:
   which hand-kept item needs an edit (file, old → new, the page or config line it comes from). Name what breaks for
   players or saved data and how many public builds / favourites / filters the scan found. Propose the exact integrity-test pin changes and the
   doc-count updates (file, old → new, source of the new number). **Item Planner** (the "Item Planner" block above):
   explain every `planner.*` line with the table diff (magicprefix / magicsuffix / automagic.txt rows inserted, removed,
   renamed or re-levelled; runes.txt keys and recipes; itemtypes.txt quality flags; cubemain corruption / anointment /
   forging / D-stoning / meld rows; itemstatcost.txt save bits); count the PROD builds with scan lines of the kinds
   `planned base`, `planned affix`, `planned runeword` and `craft`, and say that browser libraries, drafts and shared
   codes cannot be counted; list every new `affixes:` / `runewords:` / `enhance:` / `crafting:` warning with its meaning; for
   each failing planner test (`plannerItemText.fixture.integration.test.ts`, `plannerAddedUp`, `plannerEnhancementStats`,
   `plannerRuneword.data`, `stackingCraft`, `powerOverwhelming`, the save-import fixture tests) say whether the data
   moved (propose the re-pin with its source) or the fixtures are stale (old saves after an id shift: ask for new
   saves); and list the patch-note lines that answer or touch an ITEM-PLANNER.md "Game facts not verified" item or a
   magic / rare / runeword / enhancement rule, as owner questions.
2. **guide-review** → `guide-edits.md` plus a unified diff `guide-edits.patch` against `content/guide/`. Read
   `$S/summary.md`, the review's `guide.*` checks, `npm run guide:report`, and every note named there or touching a
   changed system (`grep -rn -i '<term>' content/guide`), and every note whose `<!-- verify: … -->` comment names a
   table the release diff marks as changed (`grep -ln 'runes.txt' content/guide/notes/*.md`; socketing.md rests on
   the runes.txt `unsocketable` rows and the cubemain "Unsocketable Trap" row): no staleness check reads those
   comments. Follow "Guide rules" below. Number every edit with a
   one-line description. Do not apply the patch.
3. **external-review** → `external-review.md`. Read the review's `lootfilter.*`, `net.*` and `versions.launcher`
   checks and the release diff's launcher and `LootFilters/` sections. For a newer Sully template: list the upstream
   version, changed rules, new or removed icons and sounds. For dead or moved official URLs: find the new URL on the
   official site (its navigation, `docs/` in the clone) and propose the edit. For a plugin version change: read the
   changed toml / PDF guide and list the evaluator or quirk rules to re-verify in game.

## Applying edits (SKILL step 5)

- **Guide**: `git apply "$S/guide-edits.patch"`, then fix build errors in `content/guide` (never by loosening the
  generator). Keep notes ≤ ~250 words (build warns above 400); new stubs are drafts (no `verified:`), slugs must not be
  reserved (`RESERVED_SLUGS` in `src/features/guide/build/parseNote.ts`: `map`).
- **Pins**: edit the expected numbers in `bundleIntegrity.test.ts` (and other pinned tests the full suite flagged) only
  where the data agent explained them.
- **Docs quoting the old version**: in the files `docs.old-version` lists, replace the version and update the counts
  that come straight from the new manifest or bundles; leave historical statements ("added in 3.2.20") alone; list
  what you could not derive.
- **Sully's template**: run `npm run loot-filter:template` (it writes the upstream `Sullys-QoL-Filter.json` verbatim to
  `public/loot-filters/sullys-qol-filter.json` when it passes the app's `checkTemplateText`, and prints the version
  change, the counts and the icons / sounds the site does not bundle). Bundle any new icon or sound it reports (icons
  shrunk to 128 px, registered in `src/features/loot-filter/utils/bundledAssets.ts`; see LOOT-FILTER.md "Bundled
  sounds and icons"). No constant, test or agent-pack edit is needed: the app reads the version from the file and
  loads his live file first anyway (the copy is the fallback). Then rerun `npm run esr:review -- --offline`
  (`lootfilter.validate` must not gain diagnostics) and `npx vitest run src/features/loot-filter`.
- **Loot filter agent pack** (`public/loot-filters/agent/`: README.md plus the AI help page's FORMAT.md, examples.md,
  assets.md and full game data tables, for AI agents writing filters; `docs/features/LOOT-FILTER.md` "AI help"):
  `game-data:generate` rewrites it from the new `lootfilter.json` / `types.json` and the manifest's ESR version, and
  `game-data --check` and `scripts/lib/lootFilterAgentPack.test.ts` fail when it is stale. After a template, plugin
  version or prompt change run `npm run loot-filter:agent-pack` (a Sully template refresh alone does not change it); commit the pack with the bundles (it carries the ESR
  version, so every release changes it).
- **Official links**: `OFFICIAL_LINKS` / URL constants in `src/core/navigation/navConfig.ts`, `OFFICIAL_REFERENCES` in
  `src/features/guide/utils/guideHome.ts`, `docs:` links in `content/guide`. Community tools: report only. ESR bundles
  Sully's ESR Wiki Overlay (`d2rloader/plugins/d2rl-esr-wiki-overlay.dll` and its data in `esr-wiki-overlay/`; v1.5.1
  from 3.3 to 3.3.04 by DLL hash, upstream github.com/Thisisnotsully/ESR-Wiki-Overlay): a changed DLL is a
  `refs.followed` line (the `wiki-overlay` card in `COMMUNITY_TOOLS`, `navConfig.ts`). Tell the owner players get a
  newer in-game wiki, with the version when the DLL hash matches an upstream release, and the files added to the folder
  (esr:diff section 6); the card text stays as it is unless the owner asks (decision 2026-11-25).

### Guide rules

- Every fact comes from the release diff, the game files or an existing `_sources.yml` source; no invention.
- Never type a number a directive can provide (`::recipes`, `::source`, `::vendor`, `::secret-recipes`,
  `::difficulty-penalties`, `::dstone-caps`, `::card`); link to the data instead.
- Prose telling the player to farm or find an item may carry one `[label](<dropfinder:Item Name>)` link per paragraph.
- Launcher facts: notes cite launcher plugins and patches (`esr-loader` in `_sources.yml`, e.g.
  `d2rloader/patches/auto-collect-corpse.json`); a changed patch/config changes the note
  (`grep -ln esr-loader content/guide/notes/*.md`).
- Leave `verified:` and `content/guide/.verify-lock.json` untouched.
- Expected `::recipes` shapes: `rune-conversion` (rune-families) has one "Ancient Decal (X -> Y) + X Rune → Y Rune"
  row and one "An LoD rune … → The ES rune and the Ancient Decal" row; `rune-forging` (forging) 3 rows;
  `legendary-consumables` (enhancement-order) shows the Halo as "The same item + A copy of the item (Branded)". At
  3.3 the coupons, noobs-charm, rune-families and socketing (`socket`, 10 → 12 rows with the Archaeologist perk rows)
  blocks sit at the 12-row cap.

## Patch-note check (SKILL step 9)

One entry per line of the release's patch notes (`--init` lists them; the renderer refuses a file that leaves one out).
The output is meant to be passed on, including to the mod author, so write it for someone without this repo: file names
and values, no app internals, no player or account names.

| Verdict         | Use it when                                                                             |
| --------------- | --------------------------------------------------------------------------------------- |
| `confirmed`     | the tables, strings or configs show the change (name the file, row and old → new value) |
| `partial`       | something changed, but less, more or other than the line says                           |
| `differs`       | the files show something else                                                           |
| `not-found`     | the files that should carry it did not change                                           |
| `not-checkable` | it lives in plugin binaries or the game client, or the line cannot be read; say why     |

Compare file hashes before calling a plugin fix unverifiable or confirmed (`git diff --stat <old> <new> -- 'd2rloader/plugins/*.dll'`).
`unlisted`: player-relevant table, string or config changes no line explains, from the data review; skip disabled rows.
`docsLag`: official pages still showing old values (`docs.lag`, `pageDiffs`, `mapbosses.page`). `notChecked`: at least
"not tested in game" and any changed binaries. Never resolve a patch note ambiguity by guessing; report it.

## Commits (SKILL step 7)

1. `chore(game-data): update to ESR <version>`: `public/game-data/`, `public/guide/`, `public/sitemap.xml`, the
   integrity-test and other pin updates, the doc version/count updates.
2. `docs(guide): <what changed> for ESR <version>`: `content/guide/` and the regenerated `public/guide/`.
3. `chore(loot-filter): refresh Sully's QoL template to v<x>`: the bundled copy and any new assets.
4. `fix(nav): update moved official ESR links`: link fixes.
5. `chore(loot-filter): bump the loot filter plugin version to <x>`: only after approval.
6. `chore(esr-update): …`: skill or review-script edits, only after approval.

The game-data commit stages ~1,700 icon files at most; the hooks skip `public/game-data` for Prettier, the size guard
and gitleaks, and the exiftool check takes a few seconds.

## When things go wrong

- **ESR clone dirty or on another branch**: the update aborts. Show `git -C <clone> status`; ask before cleaning or
  checking out. Untracked `.DS_Store` files are ignored.
- **Tag not found**: confirm the name (`git ls-remote --tags origin` in the clone; no `v` prefix).
- **Release diff empty or a revision missing**: the clone is shallow; esr:diff and esr:review fetch the old revision
  on demand. If that fails, ask before `git fetch --unshallow`.
- **Vanilla art folder missing**: icons.json keeps the old `esrVersion`, so `game-data --check`, the icon check and
  `bundleIntegrity.test.ts` fail. Only `npm run game-data:icons` with the folder fixes it; never hand-edit icons.json.
- **New generator warnings** (string conflicts, duplicate bases, unresolved stats, `affix stats: property … is not
mapped`, `lootfilter skills:`, `stash:`, `itemtext:`, `skillcalc:` missing strings, `skilldetails: skill_information.htm`): find the rows in the table diff and explain
  them; a parser gap is a follow-up, not a silent code fix.
- **Affix mod stat ranges** (`affixes.json` mod `stats`, the Item Planner's rolls; the same reader,
  `build/savedStatMods.ts`, fills `runewords.json` row `mods`, `enhance.json` corruption / anointment outcome `mods` and
  `crafting.json` forging `statsBySlot` and `stackingRows`): an `affixes:` / `runewords:` / `enhance:` / `crafting:`
  `… saves a X-Y range, the mod rolls …` warning, an `… unknown stat / skill / property` warning or a `… property group
"…" rolls a random pool, kept as text` warning means a mod's saved stats no longer follow its roll; the integrity test
  also fails when a mod has neither `stats` nor `text`, or a stat id has no itemtext.json `stats` entry. `crafting:`
  warnings about stacking rows (`the rows stop at X after N uses, the step's cap is Y`, `one use of the rows adds level
requirement …`, `condition op N is not read`, `item qualifiers … are not read`, `a use rolls X-Y`) mean a D-stoning or
  meld row changed shape (a new blocker, qualifier or op): check the cubemain diff, `build/bundleCrafting.ts`
  `stackingRowIndex` and `engine/stackingCraft.ts`. Explain with the properties.txt / cubemain.txt diff.
- **Item Planner tests fail** (`src/features/item-planner/engine/*`, `stackingCraft.test.ts`, `powerOverwhelming.test.ts`,
  the save-import fixture tests): the "Item Planner" block above says per test what moved and how to re-pin from the
  release diff; old saves after an affix id shift are stale fixtures, not a planner bug.
- **The scan's planned-item lines** (`planned base`, `planned affix`, `planned runeword` in `$S/user-data.txt`): each is
  a PROD build slot whose planned item (or a runeword's `magicBase`) now shows "not in the current game data", "Outdated
  affix" or "Outdated runeword". The scan does not check socket filler codes, rolls against new ranges, quality flags,
  socket caps or an affix that resolves to another row (a renumbered `#n` look-alike: it resolves, to the neighbour):
  take those from `planner.*`. Browser libraries, drafts and shared codes are never scanned.
- **Integrity test fails**: if the release diff explains the new count, update the pin (step 5); otherwise
  investigate. It also pins `r48` Fu Rune as the only spawnable item that never drops, disabled uniques 0 and 690–695,
  the five map tiers at 4 zones on the 100–108 ladder, The Hidden Vault, the five towns, and every cube family keeping
  a row; it compares all bundles with a fresh build.
- **runtimeConstants.test.ts fails**: a stat id or descfunc the stash parser, stat text or loot filter hard-codes
  moved: report it with the release diff; the fix is app code (ask).
- **Other tests fail** (data-sync parsers on the new HTM fixtures, loot filter, builds, stash, guide): compare with
  `test-fixtures/previous/` (the pre-3.3 layout tests read the frozen `test-fixtures/layout-3.2.24/` instead, which
  `npm run test:fixtures` writes once and the update never rotates); a renamed item in the docs vs the tables is a data mismatch to report, not to hide. Stash
  fixture tests skip without the owner's `.d2i` in `test-fixtures/stash/`: say so.
- **`game-data --check` / `guide:check` fails after a rerun**: non-deterministic output; report it.
- **Guide build errors**: unknown `rw:`/`unique:`/`socketable:`/`base:`/`dropfinder:` target or `::source` name → use
  the new name from the strings diff (add `{item=…}` when ambiguous); unknown `::recipes` family → the cubemain
  description changed, report it; dead `docs:` anchor → find the new anchor in the changed docs page; unknown `:term`
  → add it to `_glossary.yml` or fix the spelling.
- **A pre-commit hook fails**: fix the cause (formatting, a flagged secret, metadata, a file over 2 MB outside
  `public/game-data`); never `--no-verify`.
- **esr:user-data exits 2**: no network or `.env.production`; say "user-data impact not checked".
