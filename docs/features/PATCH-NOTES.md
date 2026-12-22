# Patch Notes

The `/patch-notes` page shows what changed in each ESR release: the mod author's patch notes and, where we made them,
our own reports. `/patch-notes/<version>` opens one release (`/patch-notes` alone opens the newest), `?view=items` or
`?view=check` one of its reports. A timeline lists the releases grouped by minor version (ESR 3.3, ESR 3.2); on narrow
pages it becomes a select. The home page's version line links "What changed in <version>" for the game files' version,
and the menu lists it last in the Items group (a ninth top-level entry does not fit the header).

## Views

| View                   | Source                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| Patch notes            | `patchnotes/<version>.md` in the ESR repository, rendered in the app's theme                   |
| Item and skill changes | our change report (`npm run esr:changes`, HTML + PDF): old → new per item, skill, recipe … [1] |
| Patch-note check       | our patch notes vs game files check (`npm run esr:changelog`, HTML + PDF)                      |

[1] Up to ESR 3.3.04 the report was written by hand and covers uniques and runewords (3.3.04 also ascendancies and
the Kill Ledger). The view keeps its URL value `?view=items`.

The reports are A4 print layouts with their own light colours. The page shows them in a sandboxed frame (no scripts,
same origin so the page reads their height and adds a screen margin) as a white sheet, also in dark mode; under ~46rem
the sheet scrolls sideways instead of squeezing the tables. "Open full page" opens the HTML file, "Download PDF" the
PDF. Releases older than the patch-note files (before 3.2.04) are only linked: the official changelog page. That page
stopped at 3.2.02 and uses an older numbering too (it has a 3.3.04 from April 2025), so versions are never matched
against it.

## Data

`public/patch-notes/`, written by `npm run patch-notes:generate` (also run by `game-data:generate`; `game-data:check`
checks `patch-notes.json`):

- `patch-notes.json` (`PatchNotesIndex`, `src/features/patch-notes/engine/schema.ts`): releases newest first, each with its
  date (the ESR release tag's date; a release without a tag has none, and a date stays once known because shallow
  clones only fetch the newest tags), the GitHub URL of its markdown file, the notes parsed into blocks
  (`patchNoteMarkdown.ts`: bold-only lines are headings, `*` bullets nest by indent, `**bold**` runs, escapes; the
  notes' own "Eastern Sun Resurrected x.y" title line is dropped) and its reports.
- `reports/<version>-item-changes.{html,pdf}` and `reports/<version>-patch-note-check.{html,pdf}`: copied from the
  local, gitignored `owner-notes/` when it exists (`ESR-<version>-unique-runeword-changes.*` and
  `esr-<version>-changelog-check.*`). Flat file names so no public folder shadows a `/patch-notes/<version>` route. A
  report is listed when its HTML exists; the PDF is optional. A report without patch notes still gets a release.

Publishing a new report: put both files in `owner-notes/` under those names, run `npm run patch-notes:generate`, read
the HTML for anything that should not be public, commit `public/patch-notes/`. The `/esr-update` skill does this at
its end (step 9).

## The change report (`npm run esr:changes`)

Two phases, like `esr:changelog`. Run it after `game-data:generate` and before the regenerated bundles are committed:
the old bundle side is `git show <app ref>:public/game-data/*.json` (default `HEAD`), the new side the working tree.

```bash
npm run esr:changes -- --init --from <old ESR rev> --to <new tag> --out <changes.json>
npm run esr:changes -- --in <changes.json> --out owner-notes/ESR-<version>-unique-runeword-changes.pdf
```

- `--init` writes one `pending` entry per changed thing: its section, name, sub-label and computed lines (`changed`
  old → new, `added`, `removed`). Deterministic, no network, writes only `--out`. It also prints the substitutions
  that explain many changed lines: candidates for a collapsing rule. `--carry <earlier.json>` keeps the verdicts of
  an earlier file for entries whose lines are the same (after a source or rule fix).
- A person or agent fills `verdict` (`nerf`, `buff`, `mixed`, `rework`, `fix`, `new`, `removed`) and a one-sentence
  `summary` per entry, `note` (the cover's caveat paragraph), optionally `noChanges` texts per section, `other`
  (changes that are no entry) and a section's `hint` / `intro`. An entry corrected or added by hand gets
  `"manual": true`.
- The second phase refuses pending or unknown verdicts and empty summaries, repeats the diff and refuses entries
  that are missing, stale or unknown (`--no-verify` skips the repeat), then writes the HTML and prints the PDF with
  headless Chrome (HTML only without Chrome). The file name stays `…-unique-runeword-changes.*`: the publishing
  step expects it.

Sources (`scripts/lib/esrChangesSources.ts`):

| Sections                                                                                                                                                         | Old side / new side                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Unique weapons / armors / others, mythicals, runewords, gemwords, socketables, ascendancies                                                                      | `docs/*.htm` of the ESR clone at both revisions, the app's runtime parsers under jsdom |
| Sets, class skills, item skills, affixes, cube recipes, specialization perks, mercenaries, enhance outcomes, forging and stacking, areas and map bosses, elixirs | `public/game-data/*.json` at the app ref / in the working tree                         |

- The runtime parsers read one page markup. When they return 0 rows for the old revision (ESR 3.4 rebuilt the docs
  pages), `--init` stops and asks for `--old-pages-json <file>`: a JSON dump of what the previous parsers returned
  for the old pages (the keys of `PagesDump`). Make it before the parsers are rewritten, or from the previous commit's
  `src/` run on the old pages.
- Skill values per level come from the app's skill calculator on `skillcalc.json` of both sides (levels 1, 10, 20,
  30, no synergies). A value the generator stops emitting (a constant that became a formula) shows as a removed
  line: read those entries against skills.txt before giving a verdict, and correct them by hand (`manual`).
- Things are matched by identity (unique name + base code, recipe + sockets + item types, skill id, affix kind +
  name, cube family); a rename is reported only when exactly one old and one new leftover share the base code or
  recipe, or the name differs only in letter case.

Noise control, all in data (`CHANGE_RULES`) or generic folds (`scripts/lib/esrChanges.ts`), each counted in the
report's "Not listed one by one" box:

| Rule            | What it does                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------ |
| wording rules   | a line pair that differs only by a listed substitution is no change ("Physical Damage Resist" → "Physical Resist") |
| group rules     | things whose every changed line is one listed substitution (a proc trigger move) become one entry                  |
| scaled sections | rows that changed only in numbers, all in one direction, become one entry with a factor per group (gemwords)       |
| same change     | three or more things with exactly the same changed lines become one entry (every map boss)                         |
| unprinted rows  | runeword rows the page stopped printing while runes.txt still has that socket count become one note                |
| soft facts      | a skill fact the bundle states only when sure is never "added" or "removed", only changed                          |

## Files

| Path                                               | What                                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| `scripts/generate-patch-notes.ts`                  | the command (`--esr <dir>`, `--check`)                                     |
| `scripts/esr-changes.ts`                           | the change report command (reads the clone, the bundles, runs the parsers) |
| `scripts/lib/esrChanges.ts`                        | pure: matching, renames, line diff, folds, validation, carry-over          |
| `scripts/lib/esrChangesSources.ts`                 | pure: pages and bundles → things, the sections, `CHANGE_RULES`             |
| `scripts/lib/esrChangesRender.ts`                  | the report page (A4 print layout)                                          |
| `scripts/lib/reportPdf.ts`                         | shared with `esr:changelog`: HTML escaping, headless Chrome print          |
| `scripts/lib/patchNotesFiles.ts`                   | fs side: patch-note files, tag dates, owner-notes copy, write/check        |
| `src/features/patch-notes/build/`                  | pure: markdown parser, `buildPatchNotesIndex`, report file names           |
| `src/features/patch-notes/screens/`                | `PatchNotesScreen` (release, views, toolbar)                               |
| `src/features/patch-notes/components/`             | `ReleaseTimeline` / `ReleasePicker`, `PatchNoteBody`, `ReportSheet`        |
| `src/features/patch-notes/utils/patchNotesView.ts` | views, paths, grouping, dates                                              |
