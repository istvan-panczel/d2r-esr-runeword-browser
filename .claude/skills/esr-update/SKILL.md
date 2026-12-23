---
name: esr-update
description: Update the app to a new Eastern Sun Resurrected (ESR) release end to end — regenerate every bundle, run the full test suite, read the release diff, review every feature's data with esr:review and parallel review agents, scan players' saved data, adapt the page parsers and save readers when the release changed the docs layout or the save format, apply guide/doc/template edits, commit on the update branch, publish the patch-note check and the change report, and hand the owner one list of what needs him in game or a decision. Also keeps this skill current when the repo has new features it does not cover. Use when the owner says "ESR released a new version", "update the game data", "bump ESR", "new ESR patch" or runs /esr-update.
---

# ESR release update

You update the app to a new ESR release and review every change. Do everything that can be done without the owner;
what needs him in game or a decision is collected in one todo file (step 6), not asked mid-run. A live site broken by
a new ESR release is **not an emergency** (owner, 2026-12-22): no hotfix, no interim release, no shortcut; players can
wait, the update is done properly and shipped when it is ready. Argument: an
optional ESR tag (`/esr-update 3.2.25`; tags have no `v` prefix). Work from the repo root. The ESR clone is
`../Eastern_Sun_Resurrected` unless `ESR_SOURCE_DIR` / `--esr <dir>` says otherwise. **Read
[reference.md](./reference.md) before step 4**: it explains every review check, the agent briefs, the guide rules, the
commit plan and what to do when something goes wrong.

Scratch folder `$S`: the session scratchpad if one is listed, else `$TMPDIR/esr-update`. All reports go there, never
into the repo.

## 0. Preflight

1. `git status --porcelain` must be empty; otherwise stop and ask (stash, commit or abort). Never discard anything.
2. Old version: `esrVersion`, `esrTag`, `esrCommit` from `public/game-data/manifest.json`.
3. New version: the requested tag, else the newest tag of the ESR remote
   (`git -C <clone> ls-remote --tags origin`, highest version). **Require a tag**: if `main` has commits after the
   newest tag, say so and update to the tag; use `main` only when the owner explicitly asks for it.
4. Same version as the manifest → say so and ask whether to continue (e.g. to pick up a re-tag); otherwise stop.
5. On `master`: create and switch to `chore/esr-<new version>`.

## 1. Regenerate and test

`npm run game-data:update -- --tag <tag> 2>&1 | tee "$S/update.log"` (several minutes). It pulls the clone, keeps the
previous HTM fixtures in `test-fixtures/previous/`, generates every bundle (and with them the loot filter agent pack,
`public/loot-filters/agent/`), the item and skill icons, the guide and the sitemap, refreshes the fixtures, runs
`game-data --check` (it covers the pack), `guide:check` and the **full** test suite, and prints a summary. It never
commits.

- Generation itself failed (clone, manifest, generator crash) → stop, show the step, diagnose with reference.md
  "When things go wrong", ask before changing anything.
- Checks or tests failed → do not stop: continue read-only through steps 2–4; the review usually explains them
  (count pins in `bundleIntegrity.test.ts` fail on most releases). Fix only in step 5.
- The summary's note says icons.json kept the old version (vanilla art folder missing) → stop and ask the owner to run
  `npm run game-data:icons` on the machine with `../d2r-vanilla-art`, or to point `--vanilla` at it.
- Page-parser warnings in bulk (`enhance: … no … rows`, `killledger:`, `mercenaries: … on no row`, `skilldetails: … has
no "Oskills" table`, `<page>: … has no rows`), `skillInfo*` / `mercenary*` counts at 0, or dozens of failing
  data-sync tests → the official pages changed markup (ESR 3.4 did: tables → `dg` grids). These are parser failures,
  not data: **the bundles in the tree are damaged and must not be committed**. Continue read-only through steps 2–4,
  then fix the readers first (step 5.0, reference.md "Docs layout change").

## 2. Release diff

`npm run esr:diff -- --from <old esrCommit> --to <tag> --out "$S/diff.txt"` and the same with `--json --out
"$S/diff.json"`. Read all of it: the launcher-versions line (it ends with the real `D2RCore.dll` version and the save
revision the DLL writes; `d2rloader.version` of metadata.json can be stale), the `binaries:` line of section 6 (ESR
rebuilds every plugin DLL on a release: only the ones it names as really changed carry a fix), patch notes (the primary source), tables (marked "read by
the app"), strings, docs pages, launcher configs, loot filters, everything else. Write `$S/summary.md`: new systems /
items / recipes, removed things, renamed things (old → new), balance changes the app shows. Say where a patch note is
ambiguous or contradicts the tables; never resolve it by guessing.

## 3. Review and user-data scan

1. `npm run esr:review -- --out "$S/review.md"` (writes `review.json` too; `--offline` skips the network checks).
2. `npm run esr:user-data -- --review "$S/review.json" --out "$S/user-data.txt"`: read-only GET scan of PROD's public
   builds, favourites and shared loot filters against the new data (needs network; shows counts and public names only).
3. **Stop and ask now** if `versions.mod-version` is a finding (the tag and `d2rloader/metadata.json` disagree: the
   data would get the old version label). Options: wait for upstream, or continue knowing the label is wrong.
4. `versions.launcher` is a finding (a new `D2RCore.dll` version or save revision, or metadata.json disagreeing with
   the DLL) → saves written by the new version are needed. Put it at the top of the owner todo (step 6) right away: one
   character (`.d2s` + `.d2rl`) and the shared stash (`.d2i`), and what they must contain (reference.md "Launcher and
   saves"); the owner can also let the session fetch them from his game PC. "HIGH PRIORITY" in the finding = the DLL
   writes a revision the app's parsers do not list: every upload from the new version is rejected until step 5.0.
5. `variants.runewords` / `variants.gemwords` "N → 0", or the scan reports nearly every favourite affected with "0
   runewords" parsed → the docs layout changed (step 1), not the recipes: ignore both until the parsers read the pages
   again, then rerun 3.1 and 3.2. Across a layout change the variant check has no "before" rows (reference.md "Docs layout
   change" says how to compare instead).

## 4. Parallel review agents

Start the three review agents from reference.md ("Review agents") **in one message**, model Opus, read-only, each
with its brief and the `$S` paths. While they run, do nothing that writes to the repo. Merge their findings with
`review.md` into `$S/findings.md`: every finding with its evidence and the proposed action.

## 5. Apply the edits in the working tree

Apply what the findings call for; reference.md says how for each kind. Commit on the update branch as each piece is
finished (step 7).

0. **Code the release makes necessary for the app to read the new version**: the page parsers and generator page
   readers after a docs layout change (runtime `src/features/data-sync/parsers/`, generator `build/docsGrid.ts` and the
   page readers), the stash / character parsers after a save-format change (`src/features/stash/parser/`,
   `saveRevision.ts`; needs the owner's new saves), generator readers for a moved source file (a config that replaced a
   patch), a stat id or descfunc the constants pin. This **is** part of the update (owner, 2026-12-22: do whatever can
   be done, then hand over one list): do it on the update branch with tests, drop support for markup the site no longer
   serves, regenerate (`npm run game-data:update -- --tag <tag>`), rerun steps 3.1 and 3.2, and report what changed.
   What is not this: rule and behaviour decisions (item 10).
1. Guide note edits proposed by the guide agent (and any guide build errors); glossary and new draft stubs.
2. Integrity-test pins and other pinned numbers, only where the release diff explains the change (the skill pins:
   reference.md "Skill pins").
3. Docs quoting the old version (`docs.old-version`): update the version and every count you can derive from the new
   manifest or bundles; list the ones you cannot.
4. Sully's template, when upstream differs (`lootfilter.template` / `lootfilter.assets`): run
   `npm run loot-filter:template` and bundle any new icon or sound it reports (icons shrunk to 128 px); the app loads
   his live file anyway, the copy is the fallback. The validation must not gain diagnostics.
5. Official links (`net.links`, `net.docs-site`): fix moved or dead official URLs in `navConfig.ts`,
   `guideHome.ts` and the guide's `docs:` links. Community tools are out of scope: only report them, including a
   changed bundled wiki overlay (`refs.followed` lists `d2rloader/plugins/d2rl-esr-wiki-overlay.dll`: players get a
   newer in-game wiki; reference.md "Applying edits").
6. Campaign map (`src/features/campaign-map/campaignMapIntegrity.test.ts` failures, or new/renamed/removed areas in
   the release diff): place new areas in the act grids (`data/grids.ts`), update `data/names.ts`, curated links and facts
   (`data/links.ts`, `data/areas.ts`) and the official Maps page notes and special areas' `place` size / location
   lines (`data/areas.ts`); see docs/features/CAMPAIGN-MAP.md. Also check the areas build warnings (`REMOVED_LEVELS`,
   `EXPECTED_ONE_WAY_VIS`, `SUPERUNIQUE_LEVELS`, unknown LevelType, missing comment columns).
   Map bosses: a new or renamed boss fails the integrity test (`data/mapBosses.ts`, keyed by monstats Id); when
   `docs/endgame_maps.htm` changes, re-read it and update the fight notes, the `abilities` names (and `minions`) and the
   `page` figures there (the panel and `content/guide/notes/endgame-bosses.md` compare the figures with the files'
   rewards in areas.json `mapBosses`).
7. Ascendancy orb table (`src/features/ascendancies/data/orbLocations.ts`, hand-maintained, checked in game): when
   `orbLocations.test.ts` fails or the release diff touches the orbs (misc.txt u11–u15), their superuniques or those
   areas, propose the fix and ask the owner to re-check the spots in game; keep `content/guide/notes/ascendancies.md` in step.
8. Hand-kept data (`refs.followed`, `mapbosses.page`, a new `pageDiffs` entry, new `masteries:` / `areas:` /
   `crafting:` / `enhance:` / `skillnotes:` warnings): official pages and launcher configs the app keeps hand-written
   copies of (map boss page figures, fight notes and ability names, special area lines, weapon mastery group rules,
   cube section notes, skill fact plugin rules, modifier prose) changed, or the files moved away from them. Edit the
   data files and `content/`; propose generator constants (`GROUP_RULES`, `HIDDEN_MOD_LABELS`, `CUBE_SECTIONS`,
   `FAMILY_NOTES`, `TYPE_NAMES`, `NAME_ALIASES`, `NAME_OVERRIDES`, `SUPERUNIQUE_LEVELS`). Upstream data bugs and
   page-vs-files differences become questions for the mod author (reference.md "Hand-kept data").
9. Item Planner (`planner.*` checks, the scan's `planned …` lines, the planner tests; reference.md "Item Planner"):
   re-pin its tests only from the release diff (an old save reading shifted affix ids is a stale fixture: ask for new
   saves, never add a known mismatch), refresh the counts and examples of `docs/features/ITEM-PLANNER.md` and
   GAME-DATA.md "Saved-stat ranges per mod", and list the patch-note lines that answer one of its "Game facts not
   verified" or change a magic / rare / runeword / enhancement rule (affix limits, the perks, corruption, Enhanced Damage
   caps). Read the cubemain rows the planner and builds hand-code (reference.md "Rules read from cubemain by hand":
   quiver corruption and socket rows, rune forging subtypes, `nru`, the transform, Maple Leaves, Sanctimonious and
   sanctification rows) and report what moved. Never rewrite stored planned items, rolls or affix ids, or add a
   migration: outdated affixes, runewords and enhancements stay shown as outdated.
10. Do **not** apply on your own; write each into the owner todo (step 6) with the options and your recommendation:
    rule and behaviour decisions (Item Planner legality rules, what builds or the planner allow after a patch note,
    new notes or warnings on a page), a `LOOT_FILTER_PLUGIN_VERSION` bump, any migration or rewrite of saved data,
    generator constants that word game facts (step 5.8), a new feature. Code that only makes the app read the new
    release is item 0 and needs no question.

Then `npx prettier --write` on the touched files, `npm run guide:generate`, `npm run guide:check` and `npm run test`;
all must pass.

## 6. Owner todo (no question round)

Nothing in steps 1–5 waits for an answer, except the stops named there (a dirty tree, generation failed, the vanilla
art folder, `versions.mod-version`). Everything that needs the owner **in game** or a **decision** goes into
`owner-notes/esr-<new>-owner-todo.md` (gitignored; write it as you go, plain words, most blocking first) and is
summarised in the final report:

1. **In game / from the game PC**: saves from the new version when `versions.launcher` asked for them (which character,
   which stash, what they must contain), each in-game check with what to look at and what each outcome means, guide
   notes to verify.
2. **Decisions**: every item of step 5.10 and every unresolved finding, each with what the files say, the options and a
   recommendation; the loot filter plugin bump with what to re-verify in game.
3. **Applied edits** he may want to drop: the numbered list from `$S/findings.md` with the commit of each.
4. **Questions for the mod author**, ready to paste.
5. **To ship**: merge, release, deploy (step 10).

When the owner has done his part (new saves in `test-fixtures/`, answers), run the fixture tests and the decisions'
edits, and update the todo file.

## 7. Commit on the update branch

Commit as the work is finished, on `chore/esr-<new version>` only, following reference.md "Commits": the code the
release made necessary (step 5.0) with its tests, `chore(game-data): update to ESR <version>` (never while a page
reader returns nothing: step 1), `docs(guide): …`, then one commit per other topic. Pre-commit hooks run the staged-file guard, Prettier/ESLint, the
exiftool check and gitleaks; a hook failure is a finding to fix, never a reason for `--no-verify`. **Never merge, push
or release**: those are the owner's.

`esr:review` compares the working tree with `HEAD` and has no other baseline: once the bundles are committed it sees
no change. Make the `chore(game-data)` commit only after the last review and scan of this update are read and copied
to the archive (step 9d); code commits (step 5.0) and content commits do not disturb it. `esr:changes` takes its
baseline from `--app-ref` and is not affected.

## 8. Skill self-update

From `self.coverage` (bundles, count keys or warning classes esr:review does not know) and `self.commits` (feature
commits since this skill or the review script last changed): read the commits and decide whether they add ESR-dependent
data, pages or saved user data this procedure does not cover. Make concrete edits to `SKILL.md`, `reference.md` or
the review scripts: a new bundle section → `BUNDLE_SPECS` (`scripts/lib/esrReview/bundles.ts`), a
new count or warning class → `KNOWN_COUNT_PREFIXES` / `KNOWN_WARNING_CLASSES` (`selfCheck.ts`) with an explanation in
reference.md, an official page or launcher config a feature follows → `ESR_REFERENCES` (`scripts/lib/esrReferences.ts`).
Also write down what this run taught: a check the procedure lacked, a fact with its version that moved (counts and
line numbers "at <old>" in reference.md), a failure mode and how it was told apart. Keeping the skill's facts and
checks current is applied as a separate `chore(esr-update): …` commit and reported; a change to what the procedure
decides without the owner goes into the owner todo first.

## 9. Patch-note check and change report (two PDFs, every update)

Two shareable reports, both published on the Patch Notes page. Make both on every update, also when the data update
itself is not committed yet.

### 9a. Patch-note check

The answer to "does the ESR changelog match the actual changes?"; follow reference.md "Patch-note check".

1. `npm run esr:changelog -- --init --diff "$S/diff.json" --out "$S/changelog-check.json"` (one `pending` entry per
   patch-note line).
2. Fill it from the release diff and the data review: a verdict and evidence for every line, the changes no patch note
   mentions, the official pages behind the files, what could not be checked.
3. `npm run esr:changelog -- --in "$S/changelog-check.json" --diff "$S/diff.json" --out owner-notes/esr-<new>-changelog-check.pdf`
   (refuses a file with a line left out; also writes the `.html`). `owner-notes/` is gitignored. Look at the result
   before reporting it.

### 9b. Change report (everything else that changed for players)

The patch notes name few items ("reworked certain unique items and most runewords"). The change report lists what
changed for players, entry by entry with its old → new lines: unique weapons / armors / others, mythicals, set items,
runewords, gemwords, socketables, ascendancies, class skills, item and mercenary skills, affixes, cube recipes,
specialization perks, mercenaries, enhance outcomes, forging and D-stoning, areas and map bosses, elixirs. Do this
whether or not the data update is committed; follow reference.md "Change report".

1. `npm run esr:changes -- --init --from <old esrCommit> --to <tag> --app-ref <app commit before the update> --out "$S/changes.json"`
   (one `pending` entry per changed thing; it prints the entry count per section, what it collapsed and the
   substitutions that explain many changed lines). Always pass `--app-ref` (the last commit with the old bundles, e.g.
   `master`): the default `HEAD` stops being the old data once the bundles are committed. The page sections need the
   runtime parsers to read both revisions: after a docs layout change add `--old-pages-json <dump>` (reference.md
   says how to make it). Run it after the last regeneration.
2. Read the printed substitutions: one rewording or one change on many items becomes a rule in `CHANGE_RULES`
   (`scripts/lib/esrChangesSources.ts`), not hundreds of entries; rerun `--init`.
3. Fill every entry: `verdict` (`buff`, `nerf`, `mixed`, `rework`, `fix`, `new`, `removed`) and a one-sentence
   `summary` a player understands; also `note` (the cover paragraph), `noChanges` texts for sections without entries
   and `other` (changes that are no entry). Keep the fill as a re-appliable script (entry id → verdict, summary) in
   `$S`, not as hand edits: when the bundles are regenerated or a rule changes, rerun `--init` and re-apply it, or
   pass `--carry <earlier filled json>` (keeps the verdicts of entries whose lines did not change). An entry whose
   computed lines are wrong (a skill value the generator stopped emitting) is corrected by hand and marked
   `"manual": true`. It is public: no app internals, no names, page defects quoted as printed.
4. `npm run esr:changes -- --in "$S/changes.json" --out owner-notes/ESR-<new>-unique-runeword-changes.pdf` (repeats
   the diff and refuses pending or unknown verdicts, empty summaries and missing or stale entries; `--no-verify`
   skips the repeat and is for a layout check only; also writes the `.html`; HTML only without Chrome). The file name
   is fixed: the publishing step expects it. Look at the PDF before reporting it.

### 9c. Publish both

`npm run patch-notes:generate` copies `owner-notes/esr-<new>-changelog-check.*` and
`owner-notes/ESR-<new>-unique-runeword-changes.html/.pdf` to `public/patch-notes/reports/` and lists them under
`/patch-notes/<new>` as the "patch-note check" and "item changes" views (docs/features/PATCH-NOTES.md). Read both HTML
files for anything that should not be public (personal names, questions for the mod author) first; commit
`public/patch-notes/` on the update branch. A regeneration after this step (new saves, a decision) can change both
reports: rerun 9a.3, 9b.1–4 and this step before the final report.

### 9d. Archive the working files

The scratch folder does not survive a reboot. Copy what the reports were made from to
`owner-notes/esr-<new>-reports/` (gitignored): `update.log`, `diff.txt` / `diff.json`, `summary.md`, `review.md` /
`review.json`, the three review agents' reports, `user-data.txt`, `findings.md`, the filled `changelog-check.json`,
the filled `changes.json` with its fill script, and the old-pages dump when one was needed. Name the folder in the
final report. Later questions ("why is this item a nerf?", a re-render after a fix) start from these files.

## 10. Final report

ESR old → new; what changed for players; bundles (count deltas with their explanations, warnings, icons, renamed skills
or ids, variant shifts, user-data impact); Item Planner impact (the `planner.*` counts, PROD builds with outdated
planned items, that browser libraries and shared codes cannot be scanned, the ground-truth counts or "saves from the new
version needed", the game-fact and rule questions); guide and doc edits; template, links and plugin; whether the vanilla
art folder, `metadata.json` and the docs site were at the new version; the launcher line (`D2RCore.dll` version, save
revision, whether saves from the new version were tested); code written for the release (step 5.0) with its tests;
commits on the update branch (hashes) and anything left uncommitted; everything deferred. The owner todo
(`owner-notes/esr-<new>-owner-todo.md`, full path) with its in-game and decision items summarised. Next steps for the
owner, in order: his todo items, then merge into `master`, `npm run release`, `git push --follow-tags`, then the
Deploy workflow. Until the deploy players see the old data (or, after a docs layout change, a warning or no data), new
item codes fail stash uploads, and the loot filter editor flags new codes as unknown: say so, but it is no reason to
ship early. Questions for the mod author: new ones ready to paste and the ones in the owner's
latest `owner-notes/owner-checks-*.md` (gitignored) this release answers. Both PDFs' full paths: the patch-note check
with its verdict counts (lines that are partly true, differ or are not found) and the change report with its entry
counts per section and verdict, whether both are published under `/patch-notes/<new>`, and the archive folder
(`owner-notes/esr-<new>-reports/`). Guide notes still needing in-game checks: the `draft` / `review`
/ `old` lists of `npm run guide:report`; the owner runs `npm run guide:verify -- <slug>` after checking.

## Do not

- Edit `public/game-data/**` or `public/guide/**` by hand; only the generators write them.
- Run `npm run guide:verify` or touch `verified:` / `content/guide/.verify-lock.json`.
- Invent facts; type numbers into notes that a directive or data link can provide.
- Decide rules or behaviour for the owner (planner legality, a plugin version bump, new notes on a page, generator
  constants that word game facts): owner todo. Code the release makes necessary for reading the new version (step 5.0)
  is done on the update branch and reported.
- Migrate, rewrite or "repair" saved planned items, builds or affix ids; outdated stays visible as outdated.
- Commit damaged bundles (a page reader that returned nothing), or anywhere but the update branch.
- Merge, push or release at all; hotfix or ship an interim release because the new ESR release broke the live site.
- Stop to ask what the owner todo can carry; block on in-game checks.
