# esr-update reference

Read by the `/esr-update` skill before step 4. Background docs: `docs/features/GAME-DATA.md` (Regenerating),
`docs/features/GUIDE.md` (Body syntax, Staleness), `docs/features/LOOT-FILTER.md`, `docs/features/STASH.md`,
`docs/features/ITEM-PLANNER.md`.

**Asking the owner**: wherever this file says "ask", "report", "the owner's OK" or "owner question", write the item
into the owner todo (`owner-notes/esr-<new>-owner-todo.md`, SKILL step 6) with what the files say, the options and a
recommendation, and go on; only the stops SKILL.md names block the run. Code the release makes necessary for the app
to read the new version (page parsers, save format, a moved source file, a new descfunc) is done on the update branch
and reported (SKILL step 5.0); rules and behaviour (planner legality, generator constants that word game facts, a
plugin version bump, saved-data handling) wait for the owner's decision.

## Tools

| Command                           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run game-data:update`        | Pull the clone (`--tag`, `--no-pull`), keep `test-fixtures/previous/`, generate bundles + icons + guide + sitemap, refresh fixtures (`--no-fixtures`), `game-data --check`, `guide:check`, full test suite, summary. Never commits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `npm run esr:diff`                | What changed in the clone between two revisions: launcher versions (metadata.json, the save format mode, the loot filter plugin, and what `d2rloader-install/D2RCore.dll` itself says: its `D2RCore v<version>` string and the extended save revision it writes), patch notes, changelog, tables (marked "read by the app"), strings, docs (once per page with its locales), launcher configs, `LootFilters/`, everything else; files the app follows get an `app [kind]: …` line; a binary prints its sizes or, at the same size, how many bytes differ, and section 6 starts with one `binaries:` line (rebuilt vs really changed); diff lines over 400 characters are cut in the text output. `--from/--to`, `--json`, `--out`. |
| `npm run esr:review`              | Read-only review of the regenerated working tree against `HEAD` (the previous version), the clone and the live sites; every check below. `--out x.md` (+ `x.json`), `--json`, `--offline`, `--from <rev>`. Exit 0 when it ran (findings included), 2 when it cannot run.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `npm run esr:user-data`           | Read-only GET scan of PROD (publishable key from `.env.production`): public builds (every variant and alternative item, the specialization tree and perks), `favorite_counts`, public loot filters; lists references that no longer resolve in the new data (planned items: `planned base` by bases.json code, `planned affix` and `planned runeword` through the Item Planner's own resolution, and the planner's rules: "Item Planner" below lists every kind). `--review <review.json>` also lists ids the review's findings mention. Exit 2 without env or network.                                                                                                                                                            |
| `npm run esr:changelog`           | The shareable PDF: every patch-note line against what the files show. `--init --diff <esr:diff json> --out <json>` writes the file to fill in; `--in <json> --diff <esr:diff json> --out <pdf>` validates and renders it (headless Chrome, `CHROME_PATH`; HTML only without Chrome). See "Patch-note check".                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `npm run esr:changes`             | The shareable "what changed for players" PDF: every changed unique, mythical, set item, runeword, gemword, socketable, ascendancy, skill, affix, cube recipe family, perk, mercenary, enhance outcome, forging, map boss and elixir with its old → new lines, a verdict and one sentence. `--init --from <old rev> --to <tag> [--app-ref <ref>] [--old-pages-json <dump>] [--carry <earlier.json>] [--esr <dir>] --out <json>` writes the file to fill in; `--in <json> --out <pdf>` repeats the diff, validates and renders it (`--no-verify` skips the repeat). No network. See "Change report".                                                                                                                                 |
| `npm run guide:report` / `:check` | Guide freshness report / the committed guide is current.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

The review derives every baseline from `HEAD`, so this file holds no counts to keep in sync. The integrity test
(`src/features/game-data/bundleIntegrity.test.ts`) and `src/features/game-data/runtimeConstants.test.ts` pin the
numbers and ids that matter.

## Review checks: what a finding means and what to do

| Check id                                             | A finding means                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Action                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `versions.manifest`                                  | the working tree is not at the new tag                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | rerun step 1 with `--tag`                                                                                                                                                                                                                                                                                  |
| `versions.clone-tag`                                 | the clone's HEAD is untagged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | update to a tag unless the owner asked for `main`                                                                                                                                                                                                                                                          |
| `versions.mod-version`                               | `d2rloader/metadata.json` `modVersion` ≠ tag; the app labels data (and builds, filters, `guide:verify`) with it                                                                                                                                                                                                                                                                                                                                                                                                                                         | **stop and ask** (SKILL step 3.3)                                                                                                                                                                                                                                                                          |
| `versions.launcher`                                  | the D2RLoader version / game version / game build / save mode of metadata.json and d2rloader.toml changed, **or** `D2RCore.dll` says another version or writes another save revision than at the old revision, **or** metadata.json `d2rloader.version` disagrees with the DLL (3.4: metadata 1.3.1, DLL 1.4.2-beta, save revision 5 → 6). The summary starts with "HIGH PRIORITY" when the DLL writes a revision `SUPPORTED_SAVE_REVISIONS` (`src/features/stash/parser/saveRevision.ts`) does not list: every upload from the new version is rejected | "Launcher and saves" below: saves from the new version are needed (owner todo, SKILL step 3.4); with them run `npx vitest run src/features/stash src/features/character` before anything is called done; a new revision is parser work (SKILL step 5.0). Without the saves report "save format unverified" |
| `manifest.counts`, `manifest.warnings`               | counts moved / warnings appeared (ESR 3.4 ships 56, listed in `public/game-data/manifest.json` `warnings`: 25 `lootfilter skills:`, 7 `skillcalc:`, 6 `bases:`, 6 `masteries:`, 3 `affixes:`, 3 `skilldetails:`, 3 `itemtext:`, 2 `skillfacts:`, 1 `stash:`)                                                                                                                                                                                                                                                                                            | explain each with the release diff (e.g. "+2 runewords: patch note adds X, Y"); a new warning class is a red flag; unexplained → investigate the table diff, report                                                                                                                                        |
| `bundle.<file>`                                      | entries added / removed / changed by name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | spot-check against the patch notes; renamed names break guide directives and saved builds                                                                                                                                                                                                                  |
| `skills.ids`                                         | skill ids renamed or removed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | builds store points by id and `/skills?skill=<id>` links break: report with the user-data scan's numbers                                                                                                                                                                                                   |
| `sources.unknown`                                    | new items with no known source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | report; the Drop Finder / guide may need a note                                                                                                                                                                                                                                                            |
| `ids.lootfilter`, `ids.stashnames`, `ids.itemtext`   | an id now names another row (a row inserted mid-table)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | players' saved filters and old stash files silently point at other items: report as high priority with the user-data scan                                                                                                                                                                                  |
| `ids.stash`                                          | a stat's save width changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | old stash files parse differently: the stash fixture test must still pass; ask for a fresh save                                                                                                                                                                                                            |
| `builds.crafts`                                      | a corruption / anointment / sanctification / forging outcome changed at the same `slot:roll` / `kind:key`                                                                                                                                                                                                                                                                                                                                                                                                                                               | saved builds silently show another outcome: report with the user-data scan                                                                                                                                                                                                                                 |
| `cube.fallback`                                      | rows no cube family regex matched grew                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | a cubemain `description` changed shape: follow-up for `src/features/game-data/build/cube/cubeFamilies.ts`                                                                                                                                                                                                  |
| `cube.ops`                                           | a cube condition `op` the app does not know (ESR 3.3 added `op 4`; ops 3 / 4 / 6 on a specialisation perk stat are worded "Needs / Only without the <Tree> perk <Title>", `cube/perks.ts`)                                                                                                                                                                                                                                                                                                                                                              | the Cube page skips it silently: follow-up (`STAT_OPS` in `bundleCube.ts`); a perk stat outside `alchemy_` / `blacksmithing_` / `jeweler_` / `archaeology_` 1–15 is a new tree                                                                                                                             |
| `mapbosses.page`                                     | the files' map boss rewards newly differ from the Endgame Maps page figures kept in `campaign-map/data/mapBosses.ts` (`page`)                                                                                                                                                                                                                                                                                                                                                                                                                           | if `docs/endgame_maps.htm` changed too (`refs.followed`): update `page` and the fight notes from it; else the files moved: a question for the mod author. Gone differences: check `endgame-bosses.md`                                                                                                      |
| `icons.cube`                                         | a cube.json `icons` token (item code, unique or set name) newly resolves to no icons.json entry                                                                                                                                                                                                                                                                                                                                                                                                                                                         | a renamed item or art the icon generator missed: rerun `game-data:icons`; otherwise list it for the owner                                                                                                                                                                                                  |
| `guide.recipes`                                      | a `::recipes` block newly hit its cap or lost rows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | a finding to report, never to hide; check the expected shapes below                                                                                                                                                                                                                                        |
| `guide.data-blocks`, `guide.patch-notes`             | notes whose data changed / notes naming patch-note terms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | the guide agent rereads them                                                                                                                                                                                                                                                                               |
| `icons.missing`, `icons.vanilla-art`, `icons.inputs` | items without an icon / no vanilla art folder / changed art inputs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | list names so the owner can ask the mod author for art; without the folder see SKILL step 1                                                                                                                                                                                                                |
| `variants.runewords`, `variants.gemwords`            | a `name:variant` now has another recipe or vanished (variants are page order). "N → 0" is no finding about recipes: the parser read no row of the new page ("Docs layout change" below). The check parses the **old** revision's page with the **current** parser, so across a layout change it has no "before" rows either                                                                                                                                                                                                                             | favourites (`runeword:Name:N`) and build slots point elsewhere: report with the user-data scan                                                                                                                                                                                                             |
| `lootfilter.plugin`                                  | the loot-filter DLL version ≠ `LOOT_FILTER_PLUGIN_VERSION` (`src/features/loot-filter/utils/template.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                               | propose the bump (owner todo, SKILL step 6) and list what to re-verify in game: the evaluator rules, `STAT_QUIRKS`, JSONC parsing; also re-read the changed DLL toml / PDF guide in the release diff                                                                                                       |
| `lootfilter.sources`                                 | `LootFilters/sources.json` changed (the filters the launcher pulls live)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | report; a new or replaced template repo is a follow-up                                                                                                                                                                                                                                                     |
| `lootfilter.template`, `lootfilter.assets`           | Sully's upstream QoL filter is newer / its icon or sound names differ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | refresh (below)                                                                                                                                                                                                                                                                                            |
| `lootfilter.validate`                                | the bundled template or example filter gained diagnostics against the new data                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | a rule's code, id or stat is gone or (after an id shift) means another item: report; never edit Sully's copy by hand                                                                                                                                                                                       |
| `docs.lag`                                           | a table behind the parsed docs pages (`runes.txt`, `gems.txt`, `uniqueitems.txt`) changed but none of the pages the app parses did (finding), or only that table's pages did not (info: maybe columns the page does not show)                                                                                                                                                                                                                                                                                                                           | the docs were probably not regenerated: the runeword, gemword, socketable and unique pages show old data next to new bundle pages; ask the mod author to regenerate the docs                                                                                                                               |
| `refs.followed`                                      | a docs page or D2RLoader config that hand-written app data follows (`ESR_REFERENCES` in `scripts/lib/esrReferences.ts`) or a `content/` note cites by file name changed                                                                                                                                                                                                                                                                                                                                                                                 | re-read its diff (esr:diff sections 5 and 6, under `app [hand-kept]`) and update or confirm each item ("Hand-kept data" below); info only: generator, test or runtime readers, the bundle diffs show the effect                                                                                            |
| `net.docs-site`                                      | a live HTM page differs from the clone's `docs/` (the site lags or was regenerated later)                                                                                                                                                                                                                                                                                                                                                                                                                                                               | report; if the docs change after the version bump, recommend a patch release so cached users refetch                                                                                                                                                                                                       |
| `net.links`, `net.discord`                           | an official or community URL is not 200 / the invite expired                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | fix official URLs (below); report community tools and the invite                                                                                                                                                                                                                                           |
| `docs.old-version`                                   | files quoting the old version                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | update them (below)                                                                                                                                                                                                                                                                                        |
| `self.coverage`, `self.commits`                      | data the review does not know / feature commits since the skill changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | SKILL step 8                                                                                                                                                                                                                                                                                               |
| `planner.affixes`                                    | a stored planned affix (kind + id + name + signature) no longer resolves (`outdated`; a changed item type list, group, rare flag or class on a kept row counts here and is counted apart), or resolves to another row (`resolve to another row`, silent: a look-alike row renumbered the `#n`); info: moved ids, other roll ranges, saved stats or rules                                                                                                                                                                                                | "Item Planner" below: explain each with the affix table diff; report the count with the user-data scan's `planned affix` lines; never rewrite stored items                                                                                                                                                 |
| `planner.runewords`                                  | a magic runeword recipe (key + name + runes + socket count) no longer resolves or lost its row; info: moved key, other mods (rolls realign by index), item types, gem rows                                                                                                                                                                                                                                                                                                                                                                              | "Item Planner": report with the scan's `planned runeword` lines                                                                                                                                                                                                                                            |
| `planner.enhancements`                               | a corruption / anointment / sanctification outcome changed its number of mods (stored `rolls` are read by index); info: other ranges, forging stats (the wand / staff / orb `subtypes` included) or stacking totals (uses to the cap, stats at the cap)                                                                                                                                                                                                                                                                                                 | "Item Planner": re-pin `plannerEnhancementStats.test.ts` / `stackingCraft.test.ts` from the cubemain diff                                                                                                                                                                                                  |
| `planner.storage`                                    | a stat's save range changed (info): the planner holds summed stats at it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | "Item Planner": re-pin `plannerAddedUp.test.ts` and the docs' 500% numbers from the itemstatcost.txt diff                                                                                                                                                                                                  |
| `planner.bases`                                      | a planner base is gone, no longer plannable or lost a quality, a glove / belt / boot lost a rare, unique or set counterpart (bases.json `transforms`), or a socket filler is gone; info: other socket caps, automods, numbers, new bases, a gained counterpart                                                                                                                                                                                                                                                                                          | "Item Planner": report; new item types and quality flags are owner questions, not code changes                                                                                                                                                                                                             |
| `planner.perks`                                      | Power Overwhelming (`archaeology_13`), Scribe's Blessing or Hidden Potential moved or is gone; info: a perk text changed. Sanctimonious and Hallowed Accessories are not in it (their unit tests pin them)                                                                                                                                                                                                                                                                                                                                              | "Item Planner": the rules are hand-coded; report and ask the owner                                                                                                                                                                                                                                         |

**Review coverage**: `self.coverage` also runs as a unit test (`scripts/lib/esrReview/coverageGuard.test.ts`) on
the committed `public/game-data/` files, so a feature that adds a bundle file, section, count key or warning class
without registering it (`BUNDLE_SPECS`, `KNOWN_COUNT_PREFIXES`, `KNOWN_WARNING_CLASSES` plus an explanation here) fails
`npm run test` when it is built, not at the next ESR update.

**Docs layout change** (ESR 3.4: every official page went from `<table>` / `<tr>` / `<td>` to `<div class="dg">` grids:
`.dg-t` title, `.dg-h` header, `.dg-r` rows of `.dg-c` cells with `data-label`; recipe rows carry `data-runes`,
`data-itypes`, `data-etypes`; `docs/esr.css`). How it shows: `game-data:update` ends with page-parser warnings in bulk
(`enhance: … no … rows`, `killledger:`, `mercenaries: … on no row`, `skilldetails: … has no "Oskills" table`; since the
3.4 readers `<page>: … has no rows` / `no item notes` / `no perks`), `skillInfo*` / `mercenary*` counts at 0, warnings
49 → 243, about 50 failing test files (every data-sync parser test, the icon and runeword matching tests, the
`bundleIntegrity` page readers), `variants.runewords` / `variants.gemwords` "N → 0", and a user-data scan that says
"0 runewords" parsed with nearly every favourite and build affected. All of that is **parser failure, not data**:

- The bundles in the tree are damaged (3.4: mercenaries.json 17 KB → 22 bytes, skilldetails.json without the info-page
  and mercenary texts, meaningless `pageDiffs`). **Do not commit them**, do not re-pin a count on them.
- On PROD the old parsers read nothing from the new pages: returning visitors keep their cache with a warning (the
  sanity check), a visitor without a cache gets no data. Not an emergency (SKILL intro): no hotfix.
- Fix the readers (SKILL step 5.0). Runtime: `src/features/data-sync/parsers/` (`shared/parserUtils.ts` `labelledCell`,
  `extractCellLines`, `expandRepeatMarkers`; `shared/recipeRowBonuses.ts`, `shared/socketableBlocks.ts`,
  `shared/uniqueRows.ts`, `ascendanciesParser.ts`; docs/features/CORE-DATA.md "Page markup"). Generator:
  `src/features/game-data/build/docsGrid.ts` (one DOM-free grid reader) under `skillInfoPage.ts`,
  `specialCraftPage.ts`, `vesselPage.ts`, `killLedgerPage.ts`, `masteryPage.ts`, `skillItemTexts.ts`; the
  `bundleIntegrity.test.ts` readers of weapons.htm / armors.htm, quality_affixes.htm, the Cube Recipes page and
  sets.htm. Select by class and `data-label`, never by cell position. Drop the old markup (the site serves only the
  new pages; the sanity check protects caches). Then regenerate, rerun `esr:review` and `esr:user-data`.
- Silent failures a row count does not catch: lines that run together (each line its own `<div class="s">`), LoD runes
  printed as plain text (read the ingredients from `data-runes`), a repeated bonus printed once with "×N"
  (`<span class="rws-x">`, expanded by the parser so stored rows keep one line per socketable), a "▲" back-to-top link
  inside category titles, renamed categories (3.4: "Hand to Hand 1 / 2" → "Claws",
  `htm-unique-items/constants/htmCategoryGroups.ts`). The per-row completeness tests catch them; keep their minimum
  row counts (a test generated per row passes with no rows).
- Variant identity: `esr:review`'s variant check has no "before" rows across the change. Compare page order with a
  one-off script instead: old page rows by a throwaway extractor for the old markup (name + ingredients, in order)
  against the new parser's rows. ESR 3.4 result: every surviving row kept its variant number; the page folded 25
  per-jewel-count rows of 10 runewords into their range rows (409 → 384: Moonlight, Storm, Earth and Fire, Dragon
  Master 2–4, Gold Scarab and Tourbillion 2–3, Wooden Colossus, Might of the Earth, Sunlight and Work of God 2,
  Shinigami 3–10); runes.txt still has every row. Tourbillion and Wooden Colossus differ with a jewel in runes.txt and
  the page prints only the no-jewel bonuses (docs/features/RUNEWORDS.md "Known gap"). Renames: runeword `hand of
Justice` → `Hand of Justice`, unique `Master of Puppets` → `The Crimson Toll` (same uniqueitems.txt row 397, other
  stats). 734 gemwords, 178 socketables, uniques 559 / 393 / 113 and 41 → 42 mythicals otherwise unchanged in order.
  Saved ids of removed rows show as missing (no alias table, no migration): count them with the rerun scan.
- Page defects are data: quote them as printed in reports ("Level 1 Unknown Skill", "stun for %d seconds"), ask the mod
  author, do not paper over them.

**Launcher and saves**: `d2rloader/metadata.json` `d2rloader.version` can be stale (3.4 still said 1.3.1 while
`d2rloader-install/D2RCore.dll` holds "D2RCore v1.4.2-beta (Release) loaded." and the new plugin configs say "Built
for D2RLoader 1.4.1"), so `scripts/lib/launcherInfo.ts` also reads the DLL: `readCoreVersion` (the `D2RCore v…` string)
and `readSaveRevisions` (every `0x445200NN` that is the immediate of a `mov` / `cmp` instruction; the highest is the
one it writes). Both are in the launcher-versions line of `esr:diff` and in `versions.launcher`. The save-format
revision is the low half of the version field D2RLoader's extended format writes (`0x4452` = "RD" in the high half):
3.2.10–3.3.04 revision 5, 3.4 revision 6 (one extra bit per item after the 8-bit item revision, plus a 32-byte block
on Charm Inventory items; the `.d2rl` sidecar's second string now holds the game build). The app reads the revisions
`SUPPORTED_SAVE_REVISIONS` lists (`src/features/stash/parser/saveRevision.ts`; the item's own revision picks the
layout in `parseItem.ts`), not one hard-coded format. A changed launcher binary means, before anything is called done:

- Ask the owner (todo, top item) for one character (`.d2s` + `.d2rl`) and the shared stash
  (`ModernSharedStashSoftCoreV2.d2i`) **saved by the new version**; he can also let the session fetch them from his
  game PC. They must hold a charm in the Charm Inventory and an item with something socketed in it (the two places
  revision 6 differs) and something in every new stash tab (3.4: a few coupons in each of the Normal / Exceptional /
  Elite coupon tabs); magic and rare items and a runeword make the planner's ground truth count too. Keep the previous version's files beside them
  (`ModernSharedStashSoftCoreV2-<old>.d2i`, `test-fixtures/character/ground-truth/<name>-<version>/`): the same
  character under both revisions is the best check (3.4: its 82 items decode field for field alike).
- Run `npx vitest run src/features/stash src/features/character
src/features/item-planner/engine/plannerItemText.fixture.integration.test.ts` and read the printed counts. Fixture
  tests that pass on old saves say nothing about the new revision.
- An unknown revision: find what moved by comparing the two saves of the same character bit by bit; add the revision to
  `SUPPORTED_SAVE_REVISIONS` and the layout to `parseItem.ts` (SKILL step 5.0), document it in
  docs/features/STASH.md and CHARACTER-SAVE.md with VERIFIED / INFERRED marks.
- New stash tabs or stackable rows (3.4: `*stash tab` / `AdvancedStashStackable` 391 → 773 misc rows, three coupon
  tabs inside the one advanced stash section): check the coupon counts and what All Items lists against the save.
- Plugin binaries: ESR rebuilds every `d2rl-celestialrayone-*.dll` on a release, so "changed" says nothing. The
  `binaries:` line of `esr:diff` section 6 tells the rebuilt ones (same size, a few differing bytes: the build
  timestamp) from the really changed ones (3.4.01: 116 modified, 115 rebuilt, only `extra-stash-tabs` changed; the loot
  filter DLL was a rebuild, still 1.8.4). For each really changed one compare `strings` of both blobs
  (`git -C <clone> show <rev>:<path>`): its log lines usually name the fix and its version. A changed plugin that
  touches saves is a reason to ask for a save even when `D2RCore.dll` and the revision did not move, as a
  recommendation, not a blocker.
- Stash section size (ESR 3.4.01, `extra-stash-tabs` 1.0.0 → 1.0.1, the "items vanish" fix): the room for one section's
  items went from the game's stock 16,320 bytes to 65,471, 65,535 with the 64-byte header, the largest value of the u16
  size `parseStash.ts` reads. No layout change; `parseStash.test.ts` reads a synthetic section of that size, and the
  largest real one in the fixtures is 9,497 bytes. A later release that raises the room again would need a wider size
  field: read the plugin's strings ("a stash page saves up to %u bytes of items (stock %u)") when it changes.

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
`m2eo`/`m2ey`/`me3o`/`me3y` codes, the mastery code `mael`, Plague Javelin's missing descmissile `m1en`/`m1ex`, in 3.3.04 `skill:Lumberjack Passive` (Hatchet Flurry read a skill that does not exist); plus the
missing strings `shurikennumber`, `StrSkillManaCostPerSecond`, `physicaldamagewhilewwdesc`; ESR 3.4 ships 7: `StrSkillManaCostPerSecond` only in
strings-legacy, `physicaldamagewhilewwdesc` on Fire Whirlwind and the new Magic Whirlwind, `ambiguous:me3o` / `me3y`
(Overseer Volley), `descmissile:m1en` / `m1ex` (Plague Javelin); the Lumberjack token is gone, Hatchet Flurry reads
`stat('hatchetflurryaxebonus')` since 3.4, and so is `shurikennumber`): a new one is a follow-up
for the owner, never a code mapped by guess. `skillcalc: the cut rows change …` means the row cutting lost a column: a generator bug, report it.
"Weaker without hard points" (`noHardPoints` on a line, `weakerWithoutHardPoints` on the skill, `build/bundleSkillCalc.ts`):
a line whose value steps at the first hard point and is lower in every number with 0 hard points;
`skillCalcWeakerWithoutHardPoints` 14 at 3.4 (15 at 3.3.04: the reworked Energy Shield lost its duration), the list pinned in `src/features/skills/utils/skillFacts.test.ts`. A
`skillcalc: … differs with 0 hard points but is not lower in every number there` warning (none at 3.4) is a step the
tag cannot word: report it, never tag by guess.
The integrity test pins Fire Ball, Blizzard, Fanaticism, Might, Raise Skeleton, Whirlwind, Hellfire Lance, Rift Shot,
Cloak of Shadows and Sharpened Focus (compiler quirks), Weaken and Werewolf (unlisted synergies, ESR 3.4: 62 skills /
212 inputs; 3.3.04: 64 / 214) and `skillcalc.json` < 450 KB (ESR 3.4: 435,650 bytes; 3.3.04: 432,503). Counts at 3.4:
`skillCalcSkills` 508, `skillCalcLines` 2857, `skillCalcLevelLines` 1320, `skillCalcSynergyLines` 1028,
`skillCalcHiddenGated` 93, `skillCalcHiddenUncertain` 24, `skillCalcFacts` 173 on 87 skills (206 on 95 at 3.3.04). A changed value needs the release diff's formula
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
  No on 41 auras at 3.4, 42 at 3.3.04: `skillFactsCastOnCast`, `skillFactsCastOnCastAura`, pinned in `skillFacts.test.ts`; 3.4's item-aura
  copies of class skills, Burst of Speed Aura, Fade Aura, Shade Armor Aura and Venom Aura, get no such fact: `isItemAuraOnly`) moves
  with skills.txt `anim` / `aura` / `mana` / `lvlmana`; it vanishes when `enabled` or `cast_trigger` is off or the file
  is gone. `skillfacts:` warnings: a skill gone from skills.txt (rename), an
  unknown `ItemTarget` (owner), a summon without a name string (left out; 3.3.04 and 3.4: Wake of Destruction Sentry),
  a `restrict` 2 / 4 rule naming a state no skill sets (form rule left out; 3.4: Fanatic Swing, `dragonstaff`).
- Anointment grants (SKILLS.md "Anointments"): each `Anointment` cube row is its own item, named from the description's
  last `( … )`, its grants on the item type (`slots`) of the Enhance pool whose outcome rows take the row's input cell
  (`anointmentPoolCells`, `build/bundleEnhance.ts`; grouped by `compactSlots`). `skillGrantsAnointment` 240,
  `skillDetailsWithAnointments` 163 and `skillGrantsAnointmentNoSlot` 0 at 3.4 (as 3.3.04): above 0 means rows whose input cell
  is no pool's (a reshaped pool or description), a generator follow-up; never guess a type.
- Skill details at 3.4: `skillDetails` 508 (497), item skills 222, mercenary 3, internal names 9 (the Alien Artefacts,
  Redemption Buff and 3.4's Bolt Cascade, Harmony Buff, Lionheart Buff), `skillItemPowers` 417, `skillIcons` 336;
  `skilldetails:` warnings at 3.4: Ember of Creation's unknown `oskill Axe Swarm`, Stance Dancer Ascendancy Tier 4, and
  the hidden item powers without an official text (5: Dark Knight Dread Passive, Fire Whirlwind Fire Trails / Splash,
  Stormseeker Lightning, Wolfhowl Aura). The linked-line pins of `skillRefs.integration.test.ts` at 3.4: uniques 1,634,
  mythicals 83, runewords 1,536 (1,664 while the page had a row per jewel count), gemwords 1,508, ascendancies 20.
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
`ESR_MODIFIER_CONFIGS` / `ESR_MODIFIER_PATCHES` (`build/esrSources.ts`; `esr:diff` section 6 shows their diffs). ESR 3.4
moved three facts from memory patches into configs: the list gained `d2rloader` (`d2rloader/config/d2rloader.toml`
`[d2rcore.game_rules]` `running_block_percent` / `running_defense_percent` → `block.noRunPenalty`),
`engine-improvements` (`resistance_floor` → `resist.floor`; the patch `esr-resistance-floor-minus-1000.json` is deleted)
and `max-physical-resist`; the only patch still read is `pet-damage-vs-prime-evil`. A fact whose source file is gone
must fail the generator or warn, never fall back silently (3.4's first run left the floor facts out with a warning). The
`facts` are what the /modifiers explanations, the guide's difficulty-penalties table and the calculators quote: **a
changed `facts` entry (a difficultylevels.txt value such as LifeStealDivisor / ResistPenalty, or a TOML value such as
crushing-blow `[targets]`, `cast-rate-cap` `fcr_cap`, `dodge-avoid-evade-cap`, `magic-find-soft-tail`, the
`attack-rating` curve and since 3.4 its `[defense_curve]` (`attackRating.defenseCurve`: monsters attacking a player, hireling or summon), `crossbow-charges` `damage_base` / `standing_reload_bonus`, the `jeweler` `[[gem_effect]]` stats) means every explanation text quoting it must be re-checked** (`content/modifiers/modifiers.md`:
its `{placeholders}` show the new value on their own, but the prose around them, hard-coded numbers in `facts:` lines
and `open-questions.md` may now be wrong; and the guide notes; list them for the owner). `modifierContent.test.ts`
fails when a placeholder no longer resolves, a content key has no `CONTENT_KINDS` entry or a key kind has no text
(`src/features/modifiers/utils/modifierContentKinds.ts`) and the pinned values in `bundleIntegrity.test.ts` ("committed modifiers
bundle") updated with the release diff as the source. A new `modifiers:` warning is a finding: a key kind naming a stat
ESR removed, an unknown item event function, a missing or changed config key, or a config comment that disagrees with
its value (the value wins; when ESR fixes either side the warning disappears, say which). Expected at 3.4: none (ESR
3.3 corrected the crushing-blow.toml comment to "25 -> 6.25 %", which ended the one 3.2.24 warning; 3.4's new item
event `dorangedattack`, "on Ranged Attack", first warned as unknown and is known now: stats 1073 / 1089, property
`rangedatt-skill`, `celestialrayone.ranged-attack-event.toml`). Counts at 3.4: `modifierStats` 559, `modifierKinds`
459, `modifierFacts` 83, `modifierConfigFacts` 43. A changed `attack-rating.toml` table or curve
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
3.4 and the integrity test pins it. At 3.4: `skillInfoEntries` 39 (38 + Barrage), Names 69, Skills 70,
OnlyDescription 65, MercenaryRows 16 / Skills 44 / Links 70. All of them at 0 with a `skill information: … has no
rows` warning is the page's markup, not its content ("Docs layout change" above). "a skills.txt skill not in skilldetails.json" means no item grants that skill
any more: report, no fix.

**Superior affixes**: `bases.json` `superior` / `superiorRows` / `superiorPools` regenerate from qualityitems.txt
(since ESR 3.3 the weights are its `frequency` column; `d2rloader/config/celestialrayone.superior-affixes.toml` keeps the
rules, and its weights table is only the fallback without the column; `build/bundleSuperior.ts`,
`docs/features/GAME-DATA.md` "Superior affixes"). The integrity test checks every row's text and item types and every
item type section against `docs/quality_affixes.htm` (`refs.followed` lists it as `tested`; 51 sections at 3.4, 52
before: the page shows the two claw types `h2h1` / `h2h2` as one "Claws" section) and pins the 3.3 pools (15,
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
row, `esr:review` keys them by subject. `bundleIntegrity.test.ts` pins the 4 of 3.4 (charm anointment roll 3, the
unnamed Hallowed Accessories perk, the uncapped tier 3 magic damage recipe, Cannot Be Frozen 2 vs 1 souls; 3.3.04 had 6:
the 3.4 page fixed "1 out of 8" bases, now 30, and the Balanced Dagger's gems): a new one fails the pin (a question for the mod author; re-read the row first), a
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
3.4 as at 3.3.04, the class skill prefixes +2 / +3 and `Fascinating`), a magic runeword as runes.txt key + name (its runes are the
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
  of 3.3.04 and 3.4), so an inserted or removed unrelated row only moves ids: a big `moved` count with 0 outdated is expected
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
  (Enhanced Damage and Enhanced Defense −11 to 500 at 3.4 as at 3.3.04, the mod author's "500% weapon cap is the save
  bits"). A stat that becomes saved (3.4: 66 `stunlength`, 10 bits, add 200) or an id that now names another stat
  (3.4 removed placeholder276: 276 is fire thorns, 337 critical strike) shows in `ids.stash` / `ids.lootfilter`.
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
    outcome row) and, since ESR 3.4 ("You can no longer forge or unforge runewords, regardless if they're magic or
    not"), every forging row for weapons and armour of a quality a runeword can have (normal, superior, low quality
    and magic: Rune, Skill, All Skills and Stat Forging with their remove and Crucible rows; 59 rows gained `nru` in
    3.4). The rows without it take rare, crafted, set and unique items, rings, amulets (Aura Forging) and charms, which
    no runeword is. The app hard-codes this in `craftUnfitReason` (`builds/utils/crafts.ts`: any corruption, anointment
    or forging on `target.runeword`, magic ones included, is "Cannot be applied to a runeword."; a gemword counts as a
    runeword; the 3.3.04 special case for forgings on magic runewords is gone); only the anointment roll rows are
    checked from data (`enhance.json` `anointment.noRunewords`, pinned true in `bundleIntegrity.test.ts`). Read the
    diff for a row of those kinds added or changed without `nru`, or `nru` added to D-stoning or melds (they have
    none, a runeword takes them): the runeword block is then wrong (report; a rule change is the owner's). Stored
    builds that break it: the scan's `craft runeword` (3.4: 25 lines on PROD, forgings saved on runewords before the
    rule; they show the reason and add nothing, no migration). A forging the files removed is the scan's `craft … not
in crafting.json forgings` (3.4: Wo Rune `rune:r46`, Indestructible).
  - Transforms (`[SECRET31]`–`[SECRET36]`, cubemain lines 14892–15413 at 3.4, with the `item_levelreq` = 0 condition, generator `attachTransforms` →
    bases.json `transforms`): renumbered secrets, a dropped or other condition, a new base pair or quality.
    `planner.bases` (finding: a counterpart lost for rare, unique or set; info: gained), `bundleIntegrity.test.ts` (54
    bases, mutual pairs of one tier and level, qualities exactly `uni,set,rar,crf`), the generator warning `bases:
cubemain line N has an unknown quality …`. A magic quality (`mag`) fails that pin: the planner only transforms rare
    items and tells magic ones the recipes do not take them (owner question before code). Scan: `planned transform`
    (a `rolledAs` no longer valid), `transform` (a unique / set worn as another kind whose base lost the counterpart),
    `craft as` (a forging or meld made as a type on an item not transformed), `craft` (an `as` family the option has no
    row for). `rolledAsFromSave.data.test.ts` reads the fixture saves' gloves, belts and boots.
  - Maple Leaves (`[SECRET50]`, lines 15479–15485 at 3.4, hand-coded `baseMapleLeafStep`: −1 on `weap`, −2 on `armo` / `ring` / `amul`, none on a
    quiver or jewel; the only `item_levelreq` adders the D-stonings and melds): other amounts, item types or a new row
    that adds or removes level requirement show only in `bundle.cube.json` and the diff; `crafts.test.ts` "Maple
    Leaves" pins the steps. Not scanned (a stored `mapled` where no row applies is a visible problem).
  - Second anointment (Sanctimonious rows, cubemain lines 1902–1993 at 3.4, 1875–1966 at 3.3.04: `"<type>,nru[,sock]"`, op 3 on `blacksmithing_15`): enhance.json
    `secondPerk` per pool; `sanctimonious.test.ts` pins the perk id against specializations.json and that only the ring
    and amulet pools lack a second anointment. A pool type gaining or losing its rows, the socketed variant gone (the
    "never Socketed (3) on a socketed item" rule) or another perk stat: read the rows, report.
  - Sanctification (`enhance.json` `sanctification`, `sanctificationOutcomes`; jewels, and rings / amulets behind
    Hallowed Accessories `jeweler_11`, `hallowedAccessories.test.ts` pins the perk, `perkItems` `amul,ring` and `once`):
    `bundleIntegrity.test.ts` pins 217 outcomes of 3 mods without chance (the Sanctification rows are cubemain lines
    1218–1876 at 3.4). A changed count or an outcome inserted mid-list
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
    6-socket item full of the longest sanctified rare jewels decodes within the limit" (7 729 at 3.4 as at 3.3.04) fails when
    affix rows, signatures or outcomes grow. Raising the limit is app code: ask.
  - Stored builds carry slot flags (`SlotFlags.transformed`, `mapled`), planned jewels in sockets and sanctified jewels:
    report the scan's lines above with the counts. Not scanned: enhancements a build saved on an off-hand weapon or
    quiver from the old shield lists (the app shows them as not applicable) and `mapled` on an item no row takes.
- Generator warnings for the planner's saved-stat data (`build/savedStatMods.ts`, "Affix mod stat ranges" under "When
  things go wrong"): `affixes:` / `runewords:` / `enhance:` / `crafting:` "… saves a X-Y range, the mod rolls …" (a mod
  whose saved stats no longer follow its roll: the planner's numbers for it are wrong), "… unknown stat / skill /
  property" (a new property or stat the reader does not know: the mod has no numbers), "… property group … rolls a
  random pool, kept as text" (shown as text, not added), and the `crafting:` stacking-row warnings (a D-stoning or meld
  row changed shape: new blocker, qualifier, op or level requirement step). None at 3.4; each new one is a finding:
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
    and `test-fixtures/character/`): its counts are printed, not pinned (2026-12-22, with the 3.3.04 and the 3.4 shared stash side by side and
    SpinToWin saved under 3.4: 1,744 of 1,806 checked items with every predicted stat in range, 6 more with an affix
    affixes.json no longer has, 957 of 1,165 simple items rendering exactly, 261 jewels, the two magic runewords,
    "Hand of Justice" with Dragon Stone ×6; with the 3.3.04 saves alone: 835 of 860 and 464 of 562); the assertions
    are lower bounds and "no new kind of mismatch". Saves from the old version
    store affix ids (save id − 1), so after an id shift they read other affixes (3.4: p61 Bloodlust no longer spawns,
    items carrying it report "an affix not in affixes.json"): a new mismatch kind then means the
    fixtures are stale, not that the planner broke. Say so, compare with the `planner.affixes` moved list, and ask the
    owner for saves from the new version; never add the mismatch kind to `KNOWN_STAT_CLASSES` / `KNOWN_LINE_CLASSES`.
    Counts move only when the fixtures or the affix data change; report the new numbers in the final report.
  - `plannerAddedUp.test.ts` (Enhanced Damage held at 500 by 9 save bits, add 11; pinned to 3.4's prefix p62
    Bloodlust, +301 to 400%: the test sword sums +647% held at 500, 75 to 185 damage from the affixes alone; the
    +500% Bloodlust p61 of 3.3.04 no longer spawns, when the sum was 747%) →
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

**New data in ESR 3.4 that later releases can move** (each with where the app reads it):

- Descfunc 26 (`celestialrayone.descfunc-seconds.toml`; only stat 66 `stunlength`): the stat counts frames, the line
  shows seconds (`engine/stats/sprintf.ts` `sprintfSeconds`, `descfunc.ts`; `runtimeConstants.test.ts` pins the known
  descfuncs, so a new one fails there first). The official pages print the placeholder unfilled ("stun for %d
  seconds").
- "on Ranged Attack" procs: item event `dorangedattack`, stats 1073 `item_skillonrangedattack` / 1089 (hidden),
  property `rangedatt-skill` (`celestialrayone.ranged-attack-event.toml`). Read by the modifier kinds
  (`cast-on-strike`), the skill grants (`how` `rangedatt-skill`), the stat text and the loot filter's
  `STAT_LAYER_KINDS`; a new item event shows first as `modifiers: unknown item event` and `lootfilter skills: stat N`
  warnings.
- Skill ids above 1023 in proc params (`lootfilter skills: … does not fit a stat param (skill << 6 | level)`): 25
  warnings at 3.4 (Poison Enhanced Arrow 1581 on 11 "of Arrows" suffixes and Hands of the Assassin, Long Shot 1555,
  Barrage 1685, Vengeful Spirit 1148, Thor Hammer Chain Lightning 1627, property groups 1541 / 1666 / 1686 / 1687).
  Genuine data; whether the plugin reads such a rule was an owner question at 3.4.
- itemtext.json `skills` lists every skills.txt row whose name has a string (`itemTextSkills` 891 → 1028), not only
  the skills items grant now: a save keeps the skill of an item a release changed (3.4: no item grants Cold Damage
  Aura 876 or Poison Immunity Aura 1402 any more; `skills.ids` and the stash names still resolve them).
- Proc cooldowns: skills.txt `ItemEffectCooldown` (frames; `celestialrayone.proc-cooldowns.toml`), cited by
  `content/modifiers/modifiers.md` (the proc kinds) and the guide's `endgame-bosses` note (3.4: boss empowerments on a
  10 s cooldown); no bundle reads the column.
- `uniqueitems.txt` `equip1` (`celestialrayone.equip-once.toml`: a unique limited to one worn copy per character and
  per mercenary; set on 1 unique at 3.4): no bundle reads it; builds that wear two copies and a line on the unique
  cards are owner decisions when a release sets it on more.
- magicsuffix.txt `isAnointable` (354 rows at 3.4; anointments apply on the first transmute since 3.4): read by
  nothing, asked of the mod author.
- Not followed by any app data, but named in patch notes: energy-shield-after-resistances.toml (stat 1084),
  monster-target-defense.toml, shrine-rework.toml `damage_reduction_stat` 1075, cast-rate-cap.toml `fcr_floor` −300.
  `content/modifiers/modifiers.md` cites the ones it explains (`refs.followed` lists a cited file that changes).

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
  finding. ESR 3.3.03, 3.3.04 and 3.4: the same 30 known differences (3.3: 49; 3.2.24: 32, owner-checks questions 24–28; 3.3 added the 19 "Alien Artefact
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
  formulas read `weapon_mastery_orb_1`), the 17 families, the knuckle gap and the 6 warnings of 3.3.03 (unchanged through 3.4). The
  `/weapon-masteries` page reads the same bundle; `build/masteryPage.ts` parses the official page into `pageRules`
  (drop odds), `pageNotes` (footnotes) and `pageDiffs` (the files win; 3 from 3.3.02 through 3.4: Stag Bow, Fend, Orb heading;
  20 at once means the page's grid titled "Specializations" was not found: "Docs layout change"), so a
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
  check the rows and add it to `bundleIntegrity.test.ts`. 3.4: 7 tiers, 17 bosses, 3 `pageDiffs` (the names "Lucion
  Whisper" / "Fallen Ancient Angel" and "Flawed Tourmaline"), as 3.3.04. monstats.txt rows inserted before a credited
  boss shift the toml's row indexes: check them after a release that adds monsters (3.4 appended its 38).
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
  granted by the plugin (mod author), so its `plugin` answer keeps it from warning. Perk item locks (ESR 3.4,
  `celestialrayone.unusable-items.toml`): the fifth-column perks became exclusive: items made with True Master,
  Secret Crucible or Sanctimonious, Perfect Form charms, magic runewords of Power Overwhelming (which now takes only
  one-affix magic items), the Elixir of Reincarnation and the Alien Artefacts are unusable without the perk. The app
  reads none of it: the guide's `specializations` note, the cube family notes (`build/cube/cubeFamilies.ts`, the
  "Remove Blacksmith Weapon Mastery" rows) and the modifier prose cite it. A changed rule list → re-read those texts;
  whether the planner or builds should enforce or warn is an owner decision (3.4: asked, SKILL step 5.10). The `?tree=&perk=` slugs are linked from the guide and other pages: a renamed perk changes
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
  `celestialrayone.ascendancies.toml`, since ESR 3.4 `celestialrayone.engine-improvements.toml` and
  `celestialrayone.max-physical-resist.toml`, the resistance floor display patch): charsheet.json
  (`build/bundleCharSheet.ts`) reads them. The resistance floor (`rules.resistFloor`) is engine-improvements.toml
  `resistance_floor` (−1000) when its `enabled` is true, no longer the deleted patch
  `esr-resistance-floor-minus-1000.json`; a missing file or key throws (no silent fallback to the engine's −100).
  `rules.maxPhysicalResistStat` is max-physical-resist.toml `[stat] stat_id` (1091 `maxdamageresist`: the physical cap
  is 50 + the stat, ceiling 95; null without the file). charm-inv.toml gained `size` (default 10x4) in 3.4: compare the Charm Inventory grid with a save. Ascendancies (ESR 3.3.04+: no stone, the plugin applies the tiers and the save keeps only stats 1064–1067):
  charsheet.json `ascendancies` (the toml's `[[ascendancy]]` in window order, which is the saved 1-based index: a
  reordered toml changes every save's ascendancy) and `ascendancyRules` (saved stats, class skill properties, Lich King
  properties, the old stone conversion keys); the generator throws on other saved-stat names, another
  `class_skill_properties` order, a property it cannot read, a `class-skills` range or a missing tier list. New tier
  properties or skills show in the `bundle.charsheet` diff (`ascendancies`, `skills`); compare the toml tiers with the
  Ascendancies page text and report differences to the mod author (3.3.04: Soul Warden T4, Stance Dancer T4, Mana Warden
  T5). It throws when the Runic
  Insight perk stat is no longer `archaeology_3`, the display patch (when present) no longer says `min(75+maxresist, 95)`,
  `allow_inventory_charms` is gone or a class passive gets a `passiveitype`: follow the change in
  `src/features/character/engine/sheet/`. It also throws when the experience.txt class columns differ, charstats.txt is not
  the 8 classes in order, or a weapons.txt row is neither a weapon nor a quiver (a `misl` descendant) by its item type: read
  the change (a new class, a new quiver type) before touching the engine. `skills.txt` `weapsel` drives the off-hand attack
  rating line and states.txt `transform` / `gfxtype` the shape-shift group: a changed value there changes the page. Hand-kept
  engine constants: resist cap 75 / ceiling 95, physical cap 50 (plus stat 1091 since 3.4), Anya +10. With fresh ground-truth saves, re-run
  `sheet.fixture.integration.test.ts` (and `buildDraft.fixture.integration.test.ts`: the build stats from the same save);
  it also reads the owner's 3.3.04 save (`test-fixtures/character/ground-truth/spintowin-3.3.04/`, Blademaster tiers 1–4)
  to check the saved-stat ascendancy, the same character saved under 3.4 (`spintowin-3.4/`, save revision 6) and the
  3.3.03 pair to check the old stone conversion. An ascendancy tier whose text changed fails a pinned line there (3.4:
  "aura effects" → "stat scaling effects"): re-pin from the toml diff.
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
  rating per area, map and boss from levels.txt / monstats.txt / monlvl.txt / monumod.txt and the two attack-rating
  curves of `celestialrayone.attack-rating.toml`: `curve` (`[curve]`, your attacks) and since ESR 3.4 `monsterCurve`
  (`[defense_curve]`, modifiers.json `attackRating.defenseCurve`, pivot 5 / steepness 0.75 at 3.4: a monster attacking
  a player, hireling or summon, so every "chance to be hit" number; the vanilla formula has 1 / 1). A missing curve
  fact (either one) throws; `combat:` warnings (a curated boss or pool monster
  missing from monstats.txt, a map zone mixing levels, a missing monumod constant, a worked example that no longer
  reproduces) fail `bundleIntegrity.test.ts`. A rebalance shows as changed pinned numbers: re-derive the worked examples in
  docs/features/CHARACTER-SAVE.md "Combat tab" and update `WORKED_EXAMPLES` rather than silencing the warning (3.4, "the
  campaign is much harder": monstats.txt 1449 → 1487 rows, 756 changed; the Death Knight example's attack rating
  52,189 → 65,923, `blackknight5` `A1TH(H)` 190 → 240; `combatPoolsWithCasters` 110 → 107; no map boss moved).
  Hand-kept rules no file holds (`combat/monsterStats.ts`, `combat/combatRows.ts`): the Players setting (`withPlayerCount`:
  +8/128 of the monster's attack rating per extra player in Nightmare and Hell, nothing in Normal, nothing on monster
  defense; the original game's rule, which CelestialRay confirmed for ESR 3.3.03 "except the loot"), −% Target Defense
  at half strength on uniques and superuniques (the attack-rating.toml `live_monster_defense` comment) and on act and map
  bosses (owner-confirmed), and Ignore Target's Defense on bosses (unknown, flagged on the page). A patch note or a
  loader plugin about `/players`, monster scaling per player or target defense → re-read these and the Combat notes in
  `HitChanceView.tsx`. The pools are levels.txt `mon` in Normal and `nmon` in Nightmare and Hell, also for the
  Champion / Unique rows. Which slot the game takes champions and uniques from is
  `d2rloader/patches/umon-all-difficulties.json` (`refs.followed`): at 3.4 `umon` on every difficulty (another monster
  than `mon` in 776 slots of 106 of 177 areas, so the Normal rows were off for one release), since 3.4.01 the same slot
  of `mon` in Normal and `umon` in Nightmare and Hell, where `umon` equals `nmon` in all 1,254 slots. When the patch or
  those columns change, recount with a one-off script and report; another pool rule is the owner's decision.
- **Enhance pages** (`docs/special_crafting_outcomes.htm`, `docs/vessel_of_souls.htm`): parsed and compared into
  enhance.json `pageDiffs` ("Sanctification and D-stoning caps" above; 4 pinned at 3.4, 6 at 3.3.04): a new difference is a
  question for the mod author, a gone one means the page or the files caught up. The Vessel transforms' mods come from
  cubemain, also through propertygroups.txt groups whose entries all apply (PickMode 0;
  `vessel-transform-crossbow` on the Marksman Crossbow rows, `-throwing` on the Balanced Hatchet and Balanced Dagger
  rows and since 3.4 on the Whale Hunter, Kagekiri and the new Matriarchal Javelin rows):
  `tinkering` is the `tinkerflag2` min..max, compared with the page's "+(50 to 75) Tinkering Points" and pinned on all 30
  transforms (29 before 3.4 added the Mythical Matriarchal Javelin) in `bundleIntegrity.test.ts`. Enhance pages that
  return no rows at all (about 80 `enhance: … no … rows` warnings, `pageDiffs` 6 → 1) are the markup, not the data:
  "Docs layout change". A renamed group or another PickMode drops the group's mods without a
  warning; the pin or a new `pageDiffs` entry shows it.
- **Elixirs** (`docs/specializations.htm` Alchemist perks): elixirs.json comes from misc.txt type `upot`, the
  `Utility Elixir` treasure classes, the Gem Infusion cube rows and `celestialrayone.alchemy.toml`
  (`build/bundleElixirs.ts`; `ESR_ALCHEMY_FILE`, `shrines` in `TABLES`). A changed formula, drop chance or perk fact
  shows in the `elixirs.json` diff; re-read the guide's `elixirs` note and docs/features/ELIXIRS.md against it. Drop
  sources leave out the zone drop-bias classes (`ZONE_BIAS_TC` in `build/bundleElixirs.ts`: ESR 3.4's per-zone
  "Moonshine Elixirs N" treasure classes, part of the endgame zones' drop biases, not a place a player farms elixirs;
  `elixirDropSources` stays 10, it read 16 while they were counted). When a release adds or renames zone bias classes,
  re-check that pattern against treasureclassex.txt: a new name it misses inflates the sources, a real elixir class
  it catches hides one. New
  `elixirs:` warnings: a line that renders without its value (a stat whose descfunc divides or hides it), a
  ConditionCalc that is no perk check, a missing root class or config → read the change, then propose a rule.
- **Cube page** (`docs/Eastern Sun Resurrected Cube Recipes.html`): `CUBE_SECTIONS` in `build/cube/cubeCatalog.ts` (the
  page's anchors, `notes` rewritten from its footnotes, guide slugs) and `FAMILY_NOTES`; `TYPE_NAMES` in
  `build/cube/cubeRows.ts` gives itemtypes.txt types the page's words (`tors` "Body Armor", `mmap` "Endgame Map" for
  the string-less "Mythical Map"; `bundleIntegrity.test.ts` pins "Any Endgame Map + Key"). A renamed anchor breaks the
  "Official: <section>" links. The page lagged the files in about 31 places at 3.2.24 (cube audit 2026-11-07), so read
  a page change against the cubemain diff before editing the notes. ESR 3.4: the section notes took the page's new
  footnotes (no Wo Rune forging, no forging on runewords, no tinkering on runewords); new families
  `perfect-form-reshape` (2 rows, with Secret Recipes 47 / 48) and the "Remove Blacksmith Weapon Mastery" rows in
  `weapon-mastery` (`cubeFamilies` 66 → 67, `cubeFallbackRows` back to 0: rows no family matches show as
  `cube.fallback` first). Since 3.4 the cubemain `mod n param` cells hold **skill names** where they held skills.txt
  row numbers (the `skill-name-params` plugin; the `*mod n skillname` comment columns are gone): `build/skillHints.ts`
  reads a number or a name in any case, and a test pinning a param re-pins to the name ("Axe Swarm", "Shuriken Trap").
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
  tables: the parser keeps the tier challenges and every other `<h3>` with a description block (`.dg-note` since the
  3.4 markup) as a section (the Lich King Bonus; 15 cards, 5 challenges, 1 section at 3.4); the how-to panel's summary (orb → panel → tiers on the kills) is hand-written in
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
   checks and the release diff's launcher and `LootFilters/` sections. Compare `d2rloader-install/` binaries by hash
   and by their version strings (`strings D2RCore.dll | grep 'D2RCore v'`), never by metadata.json alone, and say
   what saves the owner must supply. For a newer Sully template: list the upstream
   version, changed rules, new or removed icons and sounds. For dead or moved official URLs: find the new URL on the
   official site (its navigation, `docs/` in the clone) and propose the edit. For a plugin version change: read the
   changed toml / PDF guide and list the evaluator or quirk rules to re-verify in game.

A release without table, string or docs changes (3.4.01: two bug fixes, one patch file, one plugin) still gets the
three agents, with briefs cut to what changed: what is already established (the review's OK lines, the unchanged
scan), then the questions the files leave open (which app text or number rests on the changed patch or plugin, which
binaries really changed, whether a save is needed). They finish in a few minutes. The change report then has 0
entries: give it a `note` saying so and an `other` entry per fix that changes how the game plays.

## Applying edits (SKILL step 5)

- **Guide**: `git apply "$S/guide-edits.patch"`, then fix build errors in `content/guide` (never by loosening the
  generator). Keep notes ≤ ~250 words (build warns above 400); new stubs are drafts (no `verified:`), slugs must not be
  reserved (`RESERVED_SLUGS` in `src/features/guide/build/parseNote.ts`: `map`).
- **Pins**: edit the expected numbers in `bundleIntegrity.test.ts` (and other pinned tests the full suite flagged) only
  where the data agent explained them.
- **Docs quoting the old version**: in the files `docs.old-version` lists, replace the version and update the counts
  that come straight from the new manifest or bundles; leave historical statements ("added in 3.2.20") alone; list
  what you could not derive. Derive every number with a one-off script on the bundles or the parsers (a count that
  did not move becomes "ESR <new> (as <old>)"; one that moved keeps the old value in brackets), and when a docs
  layout or save-format change replaced code, rewrite the passages that describe it (CORE-DATA.md "Page markup",
  RUNEWORDS.md "Source layout", UNIQUE-ITEMS.md "Source HTML structure", STASH.md / CHARACTER-SAVE.md format tables).
  The check counts mentions, so a file stays listed while it keeps history lines: read what is left, do not chase 0.
  A release that changes no table, string or docs page (3.4.01) changes no mention: "ESR 3.4" then names the release
  a number or rule was established in. Write the new version only on the facts that are new with it.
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
  from 3.3 to 3.4 by DLL hash, upstream github.com/Thisisnotsully/ESR-Wiki-Overlay): a changed DLL is a
  `refs.followed` line (the `wiki-overlay` card in `COMMUNITY_TOOLS`, `navConfig.ts`). Tell the owner players get a
  newer in-game wiki, with the version when the DLL hash matches an upstream release, and the files added to the folder
  (esr:diff section 6); the card text stays as it is unless the owner asks (decision 2026-11-25). ESR 3.4 still ships
  v1.5.1 (same blob; upstream is at v1.8.0) and added a ruRU page set to the folder; whether 1.5.1 reads the rebuilt
  official pages is an in-game check for the owner todo. 3.4.01: the same DLL; only the folder's IAS calculator page
  and data were refreshed (claw weapons listed as "Claws" instead of "Hand to Hand 1 / 2", no speed value changed).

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
  blocks sit at the 12-row cap. ESR 3.4 (`guide.recipes`): `rune-forging` 3 → 2 rows, `coupon-tiers` 12 → 10,
  `ancient-scrolls` 5 → 4, `weapon-mastery` 8 → 9; at the cap: `charm-reroll`, `rune-conversion`, `socket`. Explain each
  moved block with the cubemain diff before accepting it.

## Patch-note check (SKILL step 9a)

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

Compare file hashes before calling a plugin fix unverifiable or confirmed (`git diff --stat <old> <new> -- 'd2rloader/plugins/*.dll'`),
and read the `binaries:` line of `esr:diff` section 6 first: a fix in a plugin is `confirmed` from the files only when
that plugin really changed and its strings or constants show the fix (3.4.01: the stash fix, in `extra-stash-tabs`);
a fix whose plugin was only rebuilt is `not-found`, one in a binary that cannot be read `not-checkable`.
`unlisted`: player-relevant table, string or config changes no line explains, from the data review; skip disabled rows.
`docsLag`: official pages still showing old values (`docs.lag`, `pageDiffs`, `mapbosses.page`). `notChecked`: at least
"not tested in game" and any changed binaries. Never resolve a patch note ambiguity by guessing; report it.

## Change report (SKILL step 9b)

`npm run esr:changes` (`scripts/esr-changes.ts`, `scripts/lib/esrChanges.ts`, `esrChangesSources.ts`,
`esrChangesRender.ts`; docs/features/PATCH-NOTES.md "The change report"). The patch-note check answers "is the
changelog true?"; this answers "what happened to my item / skill?". It is **public** (the Patch Notes page's "item
changes" view) and written for players: plain words, the game's own names, no app internals, no file paths beyond
what a player knows, no player or account names.

**Sources** (`CHANGE_SECTIONS`, 19 sections). From the official pages, parsed with the app's runtime parsers at both
ESR revisions (`git show <rev>:docs/*.htm`): unique weapons / armors / others, mythicals, runewords, gemwords,
socketables, ascendancies. From the bundles, old side `git show <--app-ref>:public/game-data/*.json`, new side the
working tree: sets, class skills and item / mercenary skills (skilldetails.json, with values at skill level 1 / 10 /
20 / 30 from the app's skill calculator on both skillcalc.json), affixes, cube recipes, specialization perks,
mercenaries, enhance outcomes, forging and stacking crafts, areas and map bosses, elixirs. Consequences:

- Run `--init` after the last `game-data:generate`; a regeneration afterwards makes the filled file stale (the render
  phase repeats the diff and refuses it). Rerun `--init` and re-apply the fill script, or `--carry` the earlier file.
- `--app-ref` must name a commit that still has the **old** bundles (default `HEAD`: wrong as soon as the bundles are
  committed on the update branch). The file stores its inputs and the render phase reuses them.
- A missing bundle on either side skips its section with the reason printed in the report ("Not compared: …").
- Docs layout change: the current parsers read 0 rows from the old revision and `--init` stops, asking for
  `--old-pages-json <file>`: a JSON dump of what the **previous** parsers returned for the old pages (keys of
  `PagesDump`: runewords, gemwords, uniqueWeapons, uniqueArmors, uniqueOthers, mythicals, gems, esrRunes, lodRunes,
  kanjiRunes, crystals, ascendancies). Make it before the parsers are rewritten, or from a worktree of the commit
  before the rewrite run on `git show <old rev>:docs/*.htm`; archive it (SKILL step 9d): the render phase needs it
  again. It also stops when the parsers read 0 rows of the **new** pages: fix the parsers first.

**Verdicts** (lowercase in the file, printed as badges):

| Verdict   | Use it when                                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `buff`    | plainly stronger for the player                                                                                                    |
| `nerf`    | plainly weaker                                                                                                                     |
| `mixed`   | some lines up, some down, or a stat swapped for another kind (Chance of Crushing Blow → Crushing Blow Damage is no nerf by itself) |
| `rework`  | it does something else now (other procs, another role); stronger or weaker cannot be said from the lines                           |
| `fix`     | a bug fix or a corrected value or text, as the patch notes or the files show                                                       |
| `new`     | did not exist before                                                                                                               |
| `removed` | gone, or no longer obtainable                                                                                                      |

The summary is one sentence saying what changed and what it means in play, with the numbers that matter. When the
lines do not settle the direction, say what moved and use `mixed` or `rework`; never guess a verdict. Check the patch
notes for intent ("Fixed …" → `fix`). A renamed thing keeps one entry (status `renamed`, the old name shown).

**Noise rules** (each counted in the report's "Not listed one by one" box, so nothing disappears silently):

- Wording rules (`CHANGE_RULES.wording`): a line pair that differs only by a listed substitution is no change (3.4:
  "Physical Damage Resist" → "Physical Resist", "Melee Attacks and Base Smite Damage" → "Melee Swings …").
- Group rules (`CHANGE_RULES.groups`): things whose every changed line is one listed substitution become one entry
  (3.4: procs moved from "on Striking" to "on Ranged Attack").
- Scaled sections: rows that changed only in numbers, all in one direction, fold into one entry with a factor per
  group (3.4: 480 gemword rows, the tier step 35% → 25%).
- Same change: three or more things with exactly the same changed lines become one entry (3.4: every map boss).
- Unprinted rows: runeword rows the page stopped printing while runes.txt still has that socket count become one note,
  not "removed" entries (3.4: the 25 per-jewel-count rows).
- Soft facts: a skill fact the bundle states only when sure is never "added" or "removed", only changed.

`--init` prints the substitutions that explain five or more changed lines: decide for each whether it is a rewording
(wording rule), one change on many items (group rule) or real per-item changes (leave them). A new rule is code in
`esrChangesSources.ts` with a test; rerun `--init` after it.

**By hand** (`"manual": true`: not checked against the repeat diff, kept by `--carry`): an entry whose computed
lines mislead (a skill value the generator stopped emitting shows as a removed line: read skills.txt first), or a
change no source section carries. Things that are no entry go into `other` (title + text; 3.4: "Runewords can no
longer be forged", the anointment timing, area levels and monster density). `noChanges` gives a section without
entries its sentence ("No gem, rune or crystal bonus changed.").

**Page defects** the official pages print are quoted as printed ("Level 1 Unknown Skill", "stun for %d seconds"), with
a note that the page shows it so; never replaced by what the files probably mean. Differences between the pages and
the files belong to the patch-note check's `docsLag` and the questions for the mod author, not to a verdict.

Before reporting: look at the PDF (cover note, a long section, the boxes at the end), and read the HTML once for
anything not meant for players. ESR 3.4: 290 entries (165 unique weapons, 36 class skills, 31 runewords, 28 item
skills, 10 cube families, 7 perks, …): 88 buff, 75 rework, 69 mixed, 23 nerf, 17 fix, 15 new, 3 removed.

## Commits (SKILL step 7)

On the update branch (`chore/esr-<version>`), as each piece is finished; never merge, push or release. A commit must
leave `npm run test` and `game-data --check` passing, so code the release made necessary goes in before or with the
bundles it produces.

1. Code the release made necessary (SKILL step 5.0), one commit per topic with its tests:
   `fix(data-sync): read the ESR <version> docs pages`, `fix(game-data): read the ESR <version> page grids`,
   `feat(stash): read save revision <n>`, …
2. `chore(game-data): update to ESR <version>`: `public/game-data/`, `public/guide/`, `public/sitemap.xml`, the
   loot filter agent pack, the integrity-test and other pin updates, the doc version/count updates. Never while a
   page reader returns nothing ("Docs layout change").
3. `docs(guide): <what changed> for ESR <version>`: `content/guide/` and the regenerated `public/guide/`; help and
   modifier content the same way (`docs(help): …`, `docs(modifiers): …`).
4. `chore(loot-filter): refresh Sully's QoL template to v<x>`: the bundled copy and any new assets.
5. `fix(nav): update moved official ESR links`: link fixes.
6. `chore(patch-notes): publish the ESR <version> notes and reports`: `public/patch-notes/` after SKILL step 9c
   (commitlint refuses a subject that starts with a capital, so not "ESR <version> reports"; a refused commit leaves
   its files staged: check `git status` before the next `git commit`).
7. `chore(esr-update): …`: skill and review-script upkeep (SKILL step 8).
8. Only after the owner's decision (todo file): `chore(loot-filter): bump the loot filter plugin version to <x>`, a
   changed planner or builds rule, a new note on a page.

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
  moved, or the release uses a descfunc the renderer does not know (3.4: descfunc 26, frames shown as seconds): read
  the plugin config that defines it and add it with tests (SKILL step 5.0); a changed meaning of a known id is
  reported with the release diff.
- **Dozens of data-sync / matching tests fail at once, page readers return nothing**: the official pages changed
  markup, see "Docs layout change" near the top. Do not re-pin anything on that tree.
- **Other tests fail** (data-sync parsers on the new HTM fixtures, loot filter, builds, stash, guide): compare with
  `test-fixtures/previous/` (the pages of the previous version, kept by `game-data:update`; the frozen
  `test-fixtures/layout-3.2.24/` pages and the old-layout tests that read them are gone since the ESR 3.4 parser
  rewrite, and the parsers read only the current markup); a renamed item in the docs vs the tables is a data mismatch to report, not to hide. Stash
  and character fixture tests skip without the owner's saves in `test-fixtures/stash/` and `test-fixtures/character/`: say so, and after a
  `versions.launcher` finding they prove nothing until saves from the new version are there ("Launcher and saves").
  `stash/engine/items/itemText.fixture.integration.test.ts` "writes the owned uniques like the docs pages" is a lower
  bound on the share of owned uniques whose lines match the pages; a release that reworks uniques the saves hold
  lowers it honestly (lower the bound with the count of reworked owned uniques in its comment, never mask lines).
- **`game-data --check` / `guide:check` fails after a rerun**: non-deterministic output; report it.
- **Guide build errors**: unknown `rw:`/`unique:`/`socketable:`/`base:`/`dropfinder:` target or `::source` name → use
  the new name from the strings diff (add `{item=…}` when ambiguous); unknown `::recipes` family → the cubemain
  description changed, report it; dead `docs:` anchor → find the new anchor in the changed docs page; unknown `:term`
  → add it to `_glossary.yml` or fix the spelling.
- **A pre-commit hook fails**: fix the cause (formatting, a flagged secret, metadata, a file over 2 MB outside
  `public/game-data`); never `--no-verify`.
- **esr:user-data exits 2**: no network or `.env.production`; say "user-data impact not checked".
