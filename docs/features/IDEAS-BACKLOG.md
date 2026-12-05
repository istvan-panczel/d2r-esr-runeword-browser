# Ideas backlog

Open feature ideas that are not planned yet, and ideas we decided against. They came from reviewing other ESR sites in
October 2026; the ideas from that review that have shipped (grouped header, home page, cube and enhancement pages,
materials, sets, build model, item icons, bases families view and others) are documented in their feature docs and not
repeated here. Sizes: S = a day or less, M = a few days, L = a week or more. Checked against the code on 2026-11-04.

## Open ideas

### Quest-route notes (M, S per act)

Guide notes for the Act 2, 3 and 5 quest lines: where each quest area is in ESR (some are moved or changed), what the
quest needs, and what to skip. New players lose time on these more than on anything the data pages answer. Written in
our own words, with our own diagrams, and checked in game before they leave draft. The in-game ESR Wiki Overlay's
Welcome tab has a short campaign route ("Campaign Progression"), which is the first step of this idea: one short note
with the route and links to the Campaign Map.

Touches: `content/guide/notes/` (new notes), `content/guide/spine.yml` (a spine step), the `/guide` overview,
and links to the Areas page (`/area-levels`) for area levels and connections. Needs an owner decision on scope and
someone to verify the routes in game.

### Icon-tile category pickers (M)

Show item type and category filters as tiles with an item icon and a label instead of a plain checkbox list: the
runeword and gemword item type filter, the Unique Items categories and the Bases type filter. Tiles are quicker to scan
and easier to tap on a phone.

Touches: `RunewordFilters`, `GemwordFilters`, `HtmCategoryFilter` (Unique Items), `BasesScreen`, and the shared icon
store (`useItemIcons`, `<ItemIcon>`, `icons.json`). Needs one representative icon per item type or category, picked
from a base of that type. The runeword cards themselves stay without icons (decided: too crowded); this idea is about
the filter controls only.

### Recipe-diagram cards (M)

A compact "input + input → result" layout for mechanics that are a single cube recipe (for example "item + gem → same
item with a random affix"), as an alternative to the table rows. It reads faster than a table for one or two recipes.

Touches: the guide recipe directives (`::recipes`, `::recipe-output`, `::secret-recipe` in `src/features/guide/`) and
possibly the Cube and Enhance pages (`/cube-recipes`, `/enhance`). Value is low while the tables work.

### Charm grid for builds (M)

Partly done: the build page and the editor have a Compact gear view (a paperdoll of item tiles with art and one panel
for the selected slot, per variant, following the picked alternatives), and the build page lists the charms under the
gear with their stats in columns. See `builds-feature-docs/FEATURE-BUILD-SHARING.md` ("Equipment Grid Layout").

Left: charms as an inventory grid with the real charm sizes (1×1, 1×2, 1×3) and art. Charms are still free-text
entries (`CharmsEditor`, `splitCharmLine`), so the grid needs structured charm entries (an additive optional field on
`build_data`, per variant, as for the earlier build model changes). Inventory sizes are in the game files
(`invwidth` / `invheight`).

Touches: `src/features/builds/` (`buildData`, `CharmsEditor`, `BuildCharms`), the item icons, and
`builds-feature-docs/FEATURE-BUILD-SHARING.md`. Value is low for the effort.

### Multi-language support (L)

Show item names, stat lines and the UI in the languages the game ships (the ESR string tables hold them). Steps, in
order:

1. keep the other languages' strings in the game-data generator (`src/features/game-data/build/strings.ts`) instead
   of only English;
2. render the bundles per language at build time;
3. feed the HTM-parsed browse pages (runewords, gemwords, uniques, mythicals, socketables) in other languages. The
   official docs pages exist in 12 more languages since ESR 3.3.04 (`docs/<code>/` in the ESR repository: deDE, esES,
   esMX, frFR, itIT, jaJP, koKR, plPL, ptBR, ruRU, zhCN, zhTW; each folder has every English page except
   `changelogs.html`), but our HTM parsers (`src/features/data-sync/parsers/`) match English words such as
   `(N Socket)` and `Req Lvl`. Using the translated pages needs parsers that read the page structure instead of
   English words; the other route is to move these pages to txt bundles, a migration of its own that the Sets and
   Cube pages already show can be done. This is the blocker;
4. add a small UI string dictionary;
5. build per-language search text at build time;
6. put the language in the URL so links keep it.

Guide notes would stay English; translating them is the largest and fastest-ageing cost. No non-English users are known
today, so the value is low.

### Per-page document titles (S)

Every page has the same browser tab title from `index.html`. A title per page ("Runewords", "Bases", a guide note's
title, a build's name) helps tabs, bookmarks, history and search results. React 19 renders `<title>` from components,
so each screen can set its own.

Touches: the screens under `src/features/*/screens/`, `index.html` (the fallback title), and
[NAVIGATION.md](../technical/NAVIGATION.md).

### Stat text in the global search (M)

The global search (Ctrl+K) matches names only; stat text is reached only through its "Search runewords for …" row. Add
a group after the name groups for runewords, uniques, mythicals and set items whose stat lines hold every word, each row
showing the matching line, at most 6 per group like the others, opening the item with `?name=`. Names stay first.
"Which item has Cannot Be Frozen" is a common question that today is answered page by page. From the comparison with
the in-game ESR Wiki Overlay in November 2026, whose search shows the matching line.

Touches: `src/features/home/utils/homeSearch.ts`, `src/features/home/hooks/useHomeSearchSources.ts`,
`src/features/home/components/HomeSearchRows.tsx`, `src/features/global-search/components/GlobalSearchDialog.tsx` and
`homeSearch.test.ts`.

### Exclusions in every search box (M)

Let `-word` and `-"phrase"` leave items out, for example `fire -cold` on the runewords or uniques page. Today every
search box splits the query with `parseSearchTerms` and then checks each term with `includes`, in 22 files. One shared
matcher (`parseSearchTerms` returning required and excluded terms, plus a `matchesSearch(text, query)`) would replace
that pattern everywhere, and the search help popover gets a line for the new syntax. Once the shared matcher exists,
the empty states can say which word failed ("No runeword has all of: x, y"), a small follow-up. From the comparison with
the in-game ESR Wiki Overlay in November 2026.

Touches: `src/core/utils/searchTerms.ts`, `src/components/SearchHelpButton.tsx`, the 22 files that import
`searchTerms`, and for the follow-up the screens' empty-state lines.

### Skills search beyond the name (S)

The Skills page search matches skill names only, and its results replace the trees. Match the description, the tree
name, Passive / Aura and the names of the items that grant the skill too, and inside a class dim the tiles that do not
match instead of replacing the trees, so the tree stays in view. From the comparison with the in-game ESR Wiki Overlay
in November 2026.

Touches: `src/features/skills/utils/skills.ts` (`searchSkills`), `src/features/skills/screens/SkillsScreen.tsx`,
`components/SkillTile.tsx`, `components/SkillTreeTab.tsx` and [SKILLS.md](./SKILLS.md).

### Highlighted matches and a result count in the search dialog (S)

The global search dialog's rows show plain names, and each group stops at 6 rows without saying how many matched. Mark
the matched part of each row and show the number of results, so a reader sees why a row matched and that more exist.
From the comparison with the in-game ESR Wiki Overlay in November 2026.

Touches: `src/features/home/components/HomeSearchRows.tsx`, `src/features/global-search/components/GlobalSearchDialog.tsx`
and `src/features/global-search/utils/pageSearch.ts`.

### Every level in the skill "All levels" table (S)

The skill card's All levels dialog lists levels 1 to 20, then every 5th level up to 110, plus the chosen level. A toggle
for every level from 1 to 110 shows the levels in between without stepping the level bar one by one. From the comparison
with the in-game ESR Wiki Overlay in November 2026.

Touches: `src/features/skills/components/SkillLevelValues.tsx` and [SKILLS.md](./SKILLS.md) ("All levels").

### +skills inputs for skills that other skills read by level (M)

Some skill formulas read another skill's level (`.lvl`), which in game includes +skills. On the Skills page that level
is the other skill's hard points, with no +skills input (builds and My Character pass their real levels). Add a +skills
value for each skill the shown lines read by level. Already a known gap: [SKILLS.md](./SKILLS.md#known-gaps), first
bullet. From the comparison with the in-game ESR Wiki Overlay in November 2026.

Touches: `src/features/game-data/engine/skillCalc/index.ts` (`skillLevels`),
`src/features/skills/components/SkillLevelValues.tsx` and `src/features/game-data/build/bundleSkillCalc.ts` (mark which
inputs are read by `.lvl`).

### Synergy inputs on item skills that read class skills (M)

Only class skills get inputs for the skills their formulas read (`unlistedSynergies` takes same-class skills only), but
some item skills read class skills too: the item copies of Phoenix Strike (`Phoenix Strike Discharge`, `Phoenix Strike
Cold Discharge`) read the Assassin's Fists of Fire, Claws of Thunder, Blades of Ice and Blade Nova points, and the
comparison found the same for the item Amplify Damage, Weaken, Mythical Decrepify and Shout. Give those item skills the same point inputs, so their values can be set like a class skill's. From the
comparison with the in-game ESR Wiki Overlay in November 2026.

Touches: `src/features/game-data/build/bundleSkillCalc.ts` (`unlistedSynergies` for item skills, reads of class
skills), `src/features/game-data/engine/skillCalc/index.ts` (`synergyInputs`) and [SKILLS.md](./SKILLS.md).

### My Character and build stats: left out on purpose (2026-11-11)

What the computed sheet ([CHARACTER-SAVE.md](./CHARACTER-SAVE.md#computed-sheet)) and the build stats deliberately do not do
yet, each waiting on evidence or a decision:

- **Buffed numbers stay "not yet checked in game"** until the owner sends a buffed screen with its save (Battle Orders +
  Battle Command + Shout, cast in that order): the recast rule and the buff % on life / mana / defense are INFERRED.
- **Weapon block** (block chance without a shield) and a shield's block on any screenshot: not computed / not verified.
- **The `total_*` multipliers** (op 11 `total_fire_resist`, `totalmaxhp`, `totalattackspeed` …) are a warning, not applied.
- **Mercenary auras** on the character (and the mercenary's own sheet): out of scope; only its type, act and level are shown.
- **Damage**: no damage numbers at all (buff damage is named in a note only).
- **Quest and waypoint lists** from the save (`Woo!` beyond the words the sheet reads, `WS`): not interpreted.
- **Stats on build list cards and as build filters** (S/M): the stats block shows only on the detail page.
- **A bow character's ground truth**: PhysMagicBowazo (IAS 88 with the quiver's 29) and EleBowazon (attack rating with the
  quiver's +39, no off-hand line) are consistent but not compared with an in-game screen.

## Open checks

- **Guide notes are all draft.** None of the 34 notes has a `verified:` stamp and `content/guide/.verify-lock.json`
  does not exist yet. Verify notes in game and record them with `npm run guide:verify` ([GUIDE.md](./GUIDE.md)).

## Decided against

| Idea                                                                   | Why not                                                                                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copying the official ESR docs pages into the app (iframes or copies)   | The docs have no licence, copies fall behind the mod, and iframes break routing, theming and search. We link to the official pages instead.                               |
| Hand-maintained translated copies of guide pages                       | They fall behind quickly. Linking to the official pages in other languages is cheaper.                                                                                    |
| A community slang glossary in another language                         | It means nothing to English readers.                                                                                                                                      |
| Hard-coded forge tables and success rates                              | They go stale without anyone noticing. Derive them from the game files or leave them out.                                                                                 |
| Storing rendered (translated) text in builds                           | Viewers would see the author's language and values would never update. Builds store ids and arguments.                                                                    |
| Translating rendered English text with a lookup map and fuzzy matching | Large and fragile. Keyed strings from the game files make it unnecessary.                                                                                                 |
| Dropping URL state, Copy Link or `?name=` links                        | Guide links, Best Base and shared links depend on them.                                                                                                                   |
| Replacing the cross-section home page with a static landing page       | The current home page already gives the overview, and `/?…` links keep working.                                                                                           |
| One record per socket count, exact-only socket input, unsummed lines   | All are worse than our single card per runeword, the socket range input and summed bonuses.                                                                               |
| Dropping Warlock, gemwords in builds, the snapshot diff or validation  | Ours is better on each; keep them.                                                                                                                                        |
| Email-only sign-in                                                     | We already offer the sign-in providers we need.                                                                                                                           |
| Taking art or page content from other fan sites                        | Icons come only from the mod files and the vanilla game art through our own generator, with credit. Other sites' pages are used at most as a signal of what readers want. |
| A finer text-size slider; a decorative nav tile                        | No gain over the four text-size steps; the tile adds nothing.                                                                                                             |
| Fetching every string table up front for search                        | Only relevant with multi-language support, and then build-time search text is cheaper.                                                                                    |
