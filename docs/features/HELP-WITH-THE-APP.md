# Help with the app

`/help` lists everything the app shows or hides that is not confirmed in game, and the open questions about ESR's game
data, so any player can check one and report it in the ESR Discord. Owner request 2026-11-15: "all the questions
regarding the skills or anything else as a list available for everyone … telling people that you can give me updates
about this on Discord".

## Page

`src/features/help/` (`HelpScreen`, lazy route, a static-bundle route: no HTM sync needed).

```
PageShell "Help with the app"                       meta: what it is, Discord
  HelpIntro            what the page is · "How to report" (4 steps) · [Report on Discord] (DISCORD_URL)
  ToolbarCard          search (all tabs, ?search=) · tab row (role="tablist", ?tab=, match counts)
  tab panel            tab intro · sections (SectionHeader + count) · item cards (1 / 2 / 3 columns)
```

- **Tabs** (`engine/helpTabs.ts`, `HELP_TABS`; the first is the default and has no `?tab=`): Skill tooltips (`skills`),
  Skill facts (`facts`), Skill text vs game files (`skill-text`), My Character (`character`), Items & sources
  (`items`), Mechanics (`mechanics`), Loot filter (`loot-filter`), Ascendancies & endgame (`endgame`), Game data
  questions (`data`), Stash & other (`other`). The tab row is the My Character pattern (`SUBTAB_*`, roving tabindex,
  arrow keys / Home / End); a switch pushes a history entry, typing in the search replaces it. The row wraps from `md`
  up; on phones it scrolls sideways with a fade on the right edge while tabs are hidden there. Each tab's accessible name
  carries its count ("Skill facts, 43 items"). The counts are there from the start: the two skill tabs take their totals
  from the manifest (`skillNotes`, `skillQuestionsQuestionOnly`, `skillQuestionsHiddenLines`) until their bundles load.
- **Item card** (`components/HelpEntryCard.tsx`): title, a status badge (open / partly answered) with an optional note
  ("Shown on the skill card", "Not shown in the app", "In-game test"), the skills it is about (`SkillNameLink` with the
  skill peek, exact skilldetails.json ids), the fields (Setup, What to look for, Question, The app shows, Known so far)
  and a folded "Details for data folks" (`<details>`: game file columns and cells, the question id). A small link
  button copies the item's own URL (its tab and `#<id>`, without the search), so a Discord report can point at it; the
  page scrolls to the `#<id>` card once the tab has rendered it, and the card gets a ring (`:target`).
- **Search** (`engine/helpEntries.ts`, `filterHelpView`): every word or "quoted phrase" in the item's text (title,
  fields, details, skill ids); each tab button shows its number of matches, the panel the current tab's.
- **Loading**: the hand-written lists ship in the page chunk (`?raw`, small). skillnotes.json and skillquestions.json load
  only on the Skill tooltips and Skill text tabs or while searching (`useGameData` with an empty list otherwise); the
  skill names (skilldetails.json) load when the browser is idle, like every skill link (`useSkillRefIndex`), and the
  links are plain text until then.
- **Menu**: a top-level `NAV_ENTRIES` link (`/help`, label "Help with the app", `keywords` for the global search:
  "open questions", "in-game checks", "confirm", "report", …). On the desktop nav row it is an icon button
  (`desktop: 'icon'`, `MessageCircleQuestionMark`, `aria-label` and `title` "Help with the app") right of the search,
  because a ninth text entry does not fit the header (see [NAVIGATION.md](../technical/NAVIGATION.md#header-components)); the
  GitHub icon gave it its place and moved into the ESR links menu there. The hamburger sheet, the home section cards
  and the global search list it like any plain link. In the sitemap.
- **Global search**: the home search and the search dialog have a Help group over the card titles of the hand-written
  tabs and Mechanics (`helpSearchNames` in `src/features/home/utils/homeSearch.ts`, the content imported on demand);
  a row opens `/help?tab=<tab>#<id>`. The generated Skill text cards and hidden lines are not in it (their titles are
  skill names, which the Skills group already lists).

## Data

| Tab                      | Source                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Skill tooltips           | `content/help/skills.md` + skillquestions.json `hiddenLines` ("Every hidden tooltip line", generated)     |
| Skill text vs game files | skillnotes.json (the card notes) + skillquestions.json `questionOnly` and `questions` (generated)         |
| Mechanics                | `content/modifiers/open-questions.md`, parsed with the Modifiers page's `parseOpenQuestions` (Test / Ask) |
| the other seven          | `content/help/<tab>.md`                                                                                   |

**skillquestions.json** (`build/bundleSkillQuestions.ts`, `SkillQuestionsBundle`, ≈ 67 KB): the question texts of
`SKILL_NOTE_QUESTIONS` (build/skillTextNotes.ts) that a card note or a question-only note uses, the reviewed notes kept
off the skill cards (`questionOnly`, skilldetails.json order) and the calculator lines hidden as `uncertain`
(`hiddenLines`: skill, line key, its text with the placeholders, the reason; bundleSkillCalc's `uncertainLines`). Built
by `game-data:generate` from the same results as skillnotes.json and skillcalc.json, so it follows every ESR release
(manifest counts `skillQuestions*`; `bundleIntegrity.test.ts` checks it against the notes and the hidden-line count).
ESR 3.4: 85 questions, 77 question-only notes, 24 hidden lines (3.3.04: 88, 81, 25).

A card note reads "The tooltip says … / The game files give … / Which one is right in game?"; a question-only note says
"A reading of the game files" instead (it is not proven), as the skill card's rules want. The question text and the cells
are in the details.

### Content

`content/help/<tab>.md`, one per hand-written tab (`engine/helpContent.ts`, `parseHelpContent`):

```
# <Tab title>
<intro paragraph>

## <Section title>
<section intro>

### <Item title>
id: <unique slug>
status: open | partly answered
skills: [Fire Ball](skill:id:Fire Ball), …
setup: …
look: …            (an item needs look or question)
question: …
app: …
known: …           (needed for "partly answered")
details: …         (may repeat)
```

One line per field; inline markup as in the modifier content (`code`, **bold**, `[text](/path)`, `skill:` links).
Skill links are always `skill:id:<id>`. The files are part of `skillLinkFiles` (scripts/lib/skillLinkContent.ts), so a
renamed skill is a manifest warning at `game-data:generate`.

**Public page rules** (the lists were built from the owner's private check lists): no personal names or handles (the mod
author is "CelestialRay"), no Discord user names, no e-mail, no private file paths, no save file or character names
(describe the setup: "an Amazon with Call to Arms on weapon set II"), no internal notes, and neutral wording about the
mod's data ("The tooltip says X; the game files give Y: which one is right in game?"). Questions the mod author answered
are not listed (or are "partly answered" with what is known). `helpContent.test.ts` fails on a parse error, a duplicate
id, a skill link that is not an exact skilldetails.json id, a content file without a tab (or a tab without a file) and
on private markers (case-insensitive) in the content, in skillquestions.json, in open-questions.md, in the page's own
source strings (`src/features/help`, imports and comments left out) and in the menu entry: `owner-notes`, "owner",
`.d2s` / `.d2rl`, personal names, the test characters' names, "orchestrator", "agent" (not "Agent of the Light" or the
loot filter agent pack), Discord-style `name#1234` handles and local paths; the content also no `@` and no link other
than the Discord invite. Each item appears on one tab only (a related one is named in a line: "… are on the
Ascendancies & endgame tab").

## Tests

- `engine/helpContent.test.ts`: the content rules above.
- `screens/HelpScreen.test.tsx`: the intro and its Discord link, a render of every tab with its cards, the generated
  groups, no skill bundle on a hand-written tab, the search across tabs.
- `navConfig.test.ts` (menu order, the icon entry), `pageSearch.test.ts` (keywords), `bundleIntegrity.test.ts`
  (skillquestions.json).

## After an ESR release

The generated tabs update themselves. Re-read the hand-written lists against the new files and patch notes: a fixed
question or a confirmed check leaves the list, a changed value is updated (`.claude/skills/esr-update/reference.md`
"Help with the app"). When a player confirms an item on Discord, apply it in the app (show the hidden line or fact, fix
the text) and delete the item.

## Item counts (2026-12-22, ESR 3.4)

| Tab                      | Items                                              |
| ------------------------ | -------------------------------------------------- |
| Skill tooltips           | 27 hand-written + 24 hidden lines (generated)      |
| Skill facts              | 43                                                 |
| Skill text vs game files | 59 card notes + 77 question-only notes (generated) |
| My Character             | 26                                                 |
| Items & sources          | 19                                                 |
| Mechanics                | 17 (from open-questions.md)                        |
| Loot filter              | 17                                                 |
| Ascendancies & endgame   | 12                                                 |
| Game data questions      | 16                                                 |
| Stash & other            | 8                                                  |
