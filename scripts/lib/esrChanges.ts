/**
 * The "what changed for players" report of an /esr-update (`npm run esr:changes`): items, skills, affixes, recipes and
 * the other things a release changes, each with its `old → new` lines. This module is the pure part: matching the
 * things of two releases (identity, renames), diffing their lines, the collapsing rules that keep a mass change from
 * becoming hundreds of entries, and the validation of the file a person or agent fills in (a verdict and a one-sentence
 * summary per entry). The sources are in esrChangesSources.ts, the page in esrChangesRender.ts.
 */

export const VERDICTS = ['nerf', 'buff', 'mixed', 'rework', 'fix', 'new', 'removed'] as const;
export type Verdict = (typeof VERDICTS)[number];

/** One line of a thing's part: a stat line, a recipe, a tier row */
export interface ThingPart {
  /** '' for the main lines; else a short heading ("2 pieces", "Synergies") */
  label: string;
  lines: string[];
}

/** Something a release can change, reduced to what a player reads: a unique, a skill, a recipe family */
export interface Thing {
  /** Stable identity inside its section (name + base code, skill id, …) */
  key: string;
  name: string;
  /** Under the name: the base item, the class and tree, … */
  sub: string;
  /** What a renamed thing keeps (the base code, the recipe): a rename is reported when exactly one old and one new thing share it */
  renameKey?: string;
  /** Single values, diffed by label ("Required level" → "60") */
  facts?: [label: string, value: string][];
  /**
   * Labels of facts the source states only when it is sure: one that is missing on a side says nothing, so only a
   * change of value is reported, never "added" or "removed"
   */
  softFacts?: string[];
  parts: ThingPart[];
  /** The scale rule's group of the thing ("3 sockets"): see `foldScaled` */
  scaleGroup?: string;
}

export interface ChangeLine {
  kind: 'changed' | 'added' | 'removed' | 'info';
  /** `changed`: the old text; the other kinds: the text */
  old?: string;
  new?: string;
  text?: string;
  /** A fact's label, or the item of a folded entry: printed before the line */
  label?: string;
  /** The part heading the line stands under ('' or missing = the main lines) */
  part?: string;
}

export type EntryStatus = 'changed' | 'new' | 'removed' | 'renamed';

export interface ChangeEntry {
  /** `<section>/<thing key>`, or `<section>/group:<rule>` for a folded entry */
  id: string;
  section: string;
  name: string;
  sub: string;
  status: EntryStatus;
  /** `renamed`: the old name */
  oldName?: string;
  lines: ChangeLine[];
  verdict: Verdict | 'pending';
  summary: string;
  /** Written or corrected by hand: its lines are not checked against a fresh diff, and it need not be in one */
  manual?: true;
}

/** A change left out of the entries on purpose, with its count */
export interface CollapsedNote {
  rule: string;
  section: string;
  count: number;
  /** What was collapsed and why, ready to print */
  text: string;
  /** A wording rule's note: the same rewording in several sections becomes one note for the whole report */
  wording?: { from: string; to: string };
}

export interface ChangeSection {
  id: string;
  label: string;
  /** Small text after the heading ("daggers, javelins, …") */
  hint?: string;
  /** A paragraph under the heading */
  intro?: string;
}

export interface ChangesFile {
  /** The release names ("3.3.04", "3.4") */
  from: string;
  to: string;
  /** What `--init` compared: kept so the render phase can repeat the diff */
  inputs: ChangesInputs;
  /** The page title; `--init` proposes one */
  title: string;
  /** One line under the title: what was compared */
  source: string;
  /** The caveat paragraph of the cover */
  note: string;
  sections: ChangeSection[];
  entries: ChangeEntry[];
  collapsed: CollapsedNote[];
  /** The text printed for a section without entries, by section id (default: "No changes.") */
  noChanges: Partial<Record<string, string>>;
  /** "Other changes": things the files show that are no entry (title, text) */
  other: { title: string; text: string }[];
}

export interface ChangesInputs {
  esrFrom: string;
  esrTo: string;
  /** The app's git ref the old bundles are read from */
  appRef: string;
  /** `--old-pages-json`, when the old pages were not parsed from the clone */
  oldPagesJson?: string;
  /** Sections whose source could not be read, with the reason */
  skipped: Partial<Record<string, string>>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rules

/** A pure rewording: `from` → `to` inside a line changes nothing for the player. Lines are compared after it. */
export interface WordingRule {
  id: string;
  from: string;
  to: string;
}

/**
 * A real change that hits many things the same way (a proc trigger renamed and moved): things whose every changed line
 * is `old.replace(from, to) === new` are folded into one entry per section.
 */
export interface GroupRule {
  id: string;
  from: RegExp;
  to: string;
  /** The folded entry's name */
  title: string;
}

export interface ChangeRules {
  wording: readonly WordingRule[];
  groups: readonly GroupRule[];
  /** Sections whose numbers-only changes are folded by `Thing.scaleGroup` */
  scaled: readonly string[];
}

export function applyWording(line: string, rules: readonly WordingRule[]): string {
  let text = line;
  for (const rule of rules) if (text.includes(rule.from)) text = text.split(rule.from).join(rule.to);
  return text;
}

// ---------------------------------------------------------------------------------------------------------------------
// Line diffing

const NUMBER = /\d+(?:\.\d+)?/g;

/** The line with its numbers replaced by `#`: two lines with the same template differ only in values */
export function lineTemplate(line: string): string {
  return line.replace(NUMBER, '#');
}

/**
 * The stat a line is about, whatever its roll shape: ranges, signs and "(Based on Character Level)" are dropped, so
 * "+(25 to 50)% Deadly Strike" and "+0.75% Deadly Strike (Based on Character Level)" share a key.
 */
export function statKey(line: string): string {
  return lineTemplate(line)
    .replace(/\(# to #\)/g, '#')
    .replace(/#\s*-\s*#/g, '#')
    .replace(/\s*\(Based on Character Level\)/gi, '')
    .replace(/[+-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** The skill of a "chance to cast" line, or null: a proc that keeps its skill but changes trigger, level or chance is one line */
export function procSkill(line: string): string | null {
  return /Chance to Cast Level [\d.]+ (.+?) (?:on|when) /i.exec(line)?.[1] ?? null;
}

/** The text before the first ": " ("Roll 5", "Level 10", a synergy's skill): structured lines pair by it */
export function lineHead(line: string): string | null {
  const at = line.indexOf(': ');
  return at > 0 ? line.slice(0, at) : null;
}

type Keyer = (line: string) => string | null;

const PAIRING_PASSES: readonly Keyer[] = [lineTemplate, statKey, (line) => procSkill(line)?.toLowerCase() ?? null, lineHead];

/** Sentences shorter than this many words are not paired by similarity (stat lines share too many words) */
const SIMILAR_MIN_WORDS = 6;
/** Share of the words two sentences must have in common to be one reworded line */
const SIMILAR_MIN_SHARE = 0.6;

function words(line: string): string[] {
  return line.toLowerCase().match(/[a-z0-9%]+/g) ?? [];
}

/** How alike two sentences are, 0 to 1: shared words over all words (each word once) */
export function similarity(a: string, b: string): number {
  const first = new Set(words(a));
  const second = new Set(words(b));
  if (first.size === 0 || second.size === 0) return 0;
  let shared = 0;
  for (const word of first) if (second.has(word)) shared++;
  return shared / (first.size + second.size - shared);
}

export interface LineDiff {
  lines: ChangeLine[];
  /** Lines that differed only by a wording rule, by rule id */
  reworded: Record<string, number>;
}

/**
 * Old lines vs new lines of one part, order-insensitive. Lines equal after the wording rules are no change. The rest is
 * paired old → new by template, then by stat, then by proc skill, then by head, then long sentences by shared words;
 * what is left is added or removed.
 * Output: the new lines in their order (changed and added), then the removed ones.
 */
export function diffLines(oldLines: readonly string[], newLines: readonly string[], wording: readonly WordingRule[] = []): LineDiff {
  const reworded: Record<string, number> = {};
  const remainingNew = new Map<string, number>();
  for (const line of newLines) remainingNew.set(line, (remainingNew.get(line) ?? 0) + 1);
  const take = (line: string): boolean => {
    const left = remainingNew.get(line) ?? 0;
    if (left === 0) return false;
    remainingNew.set(line, left - 1);
    return true;
  };
  const afterExact = oldLines.filter((line) => !take(line));
  const leftOld: string[] = [];
  for (const line of afterExact) {
    const normalised = applyWording(line, wording);
    if (normalised !== line && take(normalised)) {
      const rule = wording.find((candidate) => line.includes(candidate.from));
      if (rule !== undefined) reworded[rule.id] = (reworded[rule.id] ?? 0) + 1;
    } else leftOld.push(line);
  }
  // The new lines nothing matched, at their positions
  const unmatchedNew: { index: number; line: string; old?: string }[] = [];
  const pending = new Map(remainingNew);
  newLines.forEach((line, index) => {
    const left = pending.get(line) ?? 0;
    if (left > 0) {
      pending.set(line, left - 1);
      unmatchedNew.push({ index, line });
    }
  });
  let oldLeft = leftOld.map((line) => ({ line, normalised: applyWording(line, wording) }));
  for (const keyOf of PAIRING_PASSES) {
    const stillOld: typeof oldLeft = [];
    for (const old of oldLeft) {
      const key = keyOf(old.normalised);
      const match =
        key === null ? undefined : unmatchedNew.find((candidate) => candidate.old === undefined && keyOf(candidate.line) === key);
      if (match === undefined) stillOld.push(old);
      else match.old = old.line;
    }
    oldLeft = stillOld;
  }
  // Last: a long sentence that was reworded (a description, a row with many details) pairs with its closest match
  const stillOld: typeof oldLeft = [];
  for (const old of oldLeft) {
    let best: (typeof unmatchedNew)[number] | undefined;
    let bestShare = SIMILAR_MIN_SHARE;
    if (words(old.normalised).length >= SIMILAR_MIN_WORDS)
      for (const candidate of unmatchedNew) {
        if (candidate.old !== undefined) continue;
        const share = similarity(old.normalised, candidate.line);
        if (share > bestShare) [best, bestShare] = [candidate, share];
      }
    if (best === undefined) stillOld.push(old);
    else best.old = old.line;
  }
  oldLeft = stillOld;
  const lines: ChangeLine[] = unmatchedNew.map((entry): ChangeLine =>
    entry.old === undefined ? { kind: 'added', text: entry.line } : { kind: 'changed', old: entry.old, new: entry.line }
  );
  for (const old of oldLeft) lines.push({ kind: 'removed', text: old.line });
  return { lines, reworded };
}

function withPart(lines: ChangeLine[], part: string): ChangeLine[] {
  return part === '' ? lines : lines.map((line) => ({ ...line, part }));
}

function diffFacts(
  oldFacts: readonly [string, string][],
  newFacts: readonly [string, string][],
  wording: readonly WordingRule[],
  soft: ReadonlySet<string>
): ChangeLine[] {
  const lines: ChangeLine[] = [];
  const before = new Map(oldFacts);
  const after = new Map(newFacts);
  for (const [label, value] of newFacts) {
    const old = before.get(label);
    if (old === undefined) {
      if (!soft.has(label)) lines.push({ kind: 'added', label, text: value });
    } else if (applyWording(old, wording) !== value) lines.push({ kind: 'changed', label, old, new: value });
  }
  for (const [label, value] of oldFacts) if (!after.has(label) && !soft.has(label)) lines.push({ kind: 'removed', label, text: value });
  return lines;
}

/** Every line of a thing as one kind (a new or removed thing) */
function allLines(thing: Thing, kind: 'added' | 'removed'): ChangeLine[] {
  return [
    ...(thing.facts ?? []).map(([label, text]): ChangeLine => ({ kind, label, text })),
    ...thing.parts.flatMap((part) =>
      withPart(
        part.lines.map((text): ChangeLine => ({ kind, text })),
        part.label
      )
    ),
  ];
}

/** The changed lines of a thing present in both releases; empty when nothing a player reads changed */
export function diffThing(old: Thing, next: Thing, wording: readonly WordingRule[], reworded: Record<string, number>): ChangeLine[] {
  const soft = new Set([...(old.softFacts ?? []), ...(next.softFacts ?? [])]);
  const lines = diffFacts(old.facts ?? [], next.facts ?? [], wording, soft);
  const labels = [...new Set([...next.parts.map((part) => part.label), ...old.parts.map((part) => part.label)])];
  for (const label of labels) {
    const linesOf = (thing: Thing) => thing.parts.filter((part) => part.label === label).flatMap((part) => part.lines);
    const diff = diffLines(linesOf(old), linesOf(next), wording);
    for (const [rule, count] of Object.entries(diff.reworded)) reworded[rule] = (reworded[rule] ?? 0) + count;
    lines.push(...withPart(diff.lines, label));
  }
  return lines;
}

/**
 * One line for a value at several levels: the text the levels share once, the part that differs joined with " | "
 * ("Fire Damage: 10-20 | 55-70 | 105-120"). The differing part never starts or ends inside a number. Texts that are
 * all the same give that text.
 */
export function mergeLevelTexts(texts: readonly string[]): string {
  if (texts.length === 0) return '';
  if (new Set(texts).size === 1) return texts[0];
  const shortest = Math.min(...texts.map((text) => text.length));
  let prefix = 0;
  while (prefix < shortest && texts.every((text) => text[prefix] === texts[0][prefix])) prefix++;
  let suffix = 0;
  while (suffix < shortest - prefix && texts.every((text) => text[text.length - 1 - suffix] === texts[0][texts[0].length - 1 - suffix]))
    suffix++;
  // Not inside a number: "10%" and "20%" share "0%", "1-10" and "1-120" share "1-1"
  const numeric = /[\d.+-]/;
  while (prefix > 0 && numeric.test(texts[0][prefix - 1])) prefix--;
  while (suffix > 0 && /[\d.]/.test(texts[0][texts[0].length - suffix])) suffix--;
  const middles = texts.map((text) => text.slice(prefix, text.length - suffix).trim());
  return `${texts[0].slice(0, prefix)}${middles.join(' | ')}${texts[0].slice(texts[0].length - suffix)}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Matching

export interface ThingMatch {
  pairs: { old: Thing; next: Thing; renamed: boolean }[];
  added: Thing[];
  removed: Thing[];
}

function unique<T>(items: readonly T[], keyOf: (item: T) => string | undefined): Map<string, T> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    if (key !== undefined) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const result = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    if (key !== undefined && counts.get(key) === 1) result.set(key, item);
  }
  return result;
}

/**
 * Pairs the things of two releases: by key; then leftovers with the same name when the name has as many on both sides
 * (in order: a recipe whose item types changed); then renames, conservatively: a leftover pair that shares a `renameKey`
 * no other leftover has, or whose names differ only in letter case.
 */
export function matchThings(oldThings: readonly Thing[], newThings: readonly Thing[]): ThingMatch {
  const pairs: ThingMatch['pairs'] = [];
  const newByKey = new Map(newThings.map((thing) => [thing.key, thing]));
  const usedNew = new Set<Thing>();
  let leftOld: Thing[] = [];
  for (const old of oldThings) {
    const next = newByKey.get(old.key);
    if (next === undefined || usedNew.has(next)) leftOld.push(old);
    else {
      usedNew.add(next);
      pairs.push({ old, next, renamed: false });
    }
  }
  let leftNew = newThings.filter((thing) => !usedNew.has(thing));

  const byName = (things: readonly Thing[]) => {
    const groups = new Map<string, Thing[]>();
    for (const thing of things) groups.set(thing.name, [...(groups.get(thing.name) ?? []), thing]);
    return groups;
  };
  const oldNames = byName(leftOld);
  const newNames = byName(leftNew);
  const paired = new Set<Thing>();
  for (const [name, olds] of oldNames) {
    const news = newNames.get(name);
    if (news?.length !== olds.length) continue;
    olds.forEach((old, index) => {
      pairs.push({ old, next: news[index], renamed: false });
      paired.add(old).add(news[index]);
    });
  }
  leftOld = leftOld.filter((thing) => !paired.has(thing));
  leftNew = leftNew.filter((thing) => !paired.has(thing));

  for (const keyOf of [(thing: Thing) => thing.renameKey, (thing: Thing) => thing.name.toLowerCase()]) {
    const olds = unique(leftOld, keyOf);
    const news = unique(leftNew, keyOf);
    for (const [key, old] of olds) {
      const next = news.get(key);
      if (next === undefined) continue;
      pairs.push({ old, next, renamed: old.name !== next.name });
      paired.add(old).add(next);
    }
    leftOld = leftOld.filter((thing) => !paired.has(thing));
    leftNew = leftNew.filter((thing) => !paired.has(thing));
  }
  return { pairs, added: leftNew, removed: leftOld };
}

// ---------------------------------------------------------------------------------------------------------------------
// Sections

export interface SectionDiff {
  entries: ChangeEntry[];
  collapsed: CollapsedNote[];
}

const pending = { verdict: 'pending', summary: '' } as const;

function wordingText(count: number, wording: { from: string; to: string }, where: string): string {
  return `${String(count)} ${count === 1 ? 'line now reads' : 'lines now read'} “${wording.to}” instead of “${wording.from}”${where}: a rewording, not listed.`;
}

/** The section of a note that covers the whole report */
export const ALL_SECTIONS = '';

/** One note per wording rule for the whole report, with the count per section; the other notes as they are */
export function mergeWordingNotes(notes: readonly CollapsedNote[], sections: readonly ChangeSection[]): CollapsedNote[] {
  const labels = new Map(sections.map((section) => [section.id, section.label]));
  const merged: CollapsedNote[] = [];
  for (const note of notes) {
    const same = note.wording === undefined ? [] : notes.filter((other) => other.wording !== undefined && other.rule === note.rule);
    if (note.wording === undefined || same.length < 2) merged.push(note);
    else if (same[0] === note) {
      const total = same.reduce((sum, other) => sum + other.count, 0);
      const where = ` (${same.map((other) => `${labels.get(other.section) ?? other.section} ${String(other.count)}`).join(', ')})`;
      merged.push({
        rule: note.rule,
        section: ALL_SECTIONS,
        count: total,
        text: wordingText(total, note.wording, where),
        wording: note.wording,
      });
    }
  }
  return merged;
}

/** From this many things with exactly the same changed lines on, they are one entry */
const SAME_CHANGE_MINIMUM = 3;

function entryId(section: string, key: string): string {
  return `${section}/${key}`;
}

/** Whether every line of the entry is a changed line one group rule explains; the rule then */
function groupRuleOf(lines: readonly ChangeLine[], rules: readonly GroupRule[]): GroupRule | undefined {
  return rules.find(
    (rule) =>
      lines.length > 0 &&
      lines.every((line) => line.kind === 'changed' && line.label === undefined && line.old?.replace(rule.from, rule.to) === line.new)
  );
}

function numbersOf(line: string): number[] {
  return (line.match(NUMBER) ?? []).map(Number);
}

/** The value pairs of an entry whose lines changed only in numbers, or null when a line changed otherwise */
export function numberPairs(lines: readonly ChangeLine[]): [number, number][] | null {
  const pairs: [number, number][] = [];
  for (const line of lines) {
    if (line.kind !== 'changed' || line.old === undefined || line.new === undefined || line.label !== undefined) return null;
    if (lineTemplate(line.old) !== lineTemplate(line.new)) return null;
    const before = numbersOf(line.old);
    numbersOf(line.new).forEach((value, index) => {
      if (before[index] !== value) pairs.push([before[index], value]);
    });
  }
  return pairs.length === 0 ? null : pairs;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Values below this are left out of a factor: rounding moves them too much (3 → 3, 4 → 3) */
const SCALE_MIN_VALUE = 10;

/**
 * The scale rule: in a section listed in `rules.scaled`, the changed things whose lines differ only in numbers that all
 * move the same way are folded into one entry: a line per `scaleGroup` with the median factor (new ÷ old) and the row
 * count, then the first row's lines as the example. Things with any other change keep their own entry.
 */
export function foldScaled(
  section: string,
  changed: readonly { thing: Thing; entry: ChangeEntry }[]
): { folded: ChangeEntry | null; kept: ChangeEntry[]; note: CollapsedNote | null } {
  const scaled: { thing: Thing; entry: ChangeEntry; pairs: [number, number][] }[] = [];
  const kept: ChangeEntry[] = [];
  for (const item of changed) {
    const pairs = item.entry.status === 'changed' ? numberPairs(item.entry.lines) : null;
    if (pairs === null) kept.push(item.entry);
    else scaled.push({ ...item, pairs });
  }
  const direction = (pairs: readonly [number, number][]) =>
    pairs.every(([a, b]) => b <= a) ? -1 : pairs.every(([a, b]) => b >= a) ? 1 : 0;
  const directions = new Set(scaled.map((item) => direction(item.pairs)));
  // One direction for all of them, and enough rows to be a pattern; else nothing is folded
  if (scaled.length < 4 || directions.size !== 1 || directions.has(0))
    return { folded: null, kept: changed.map((item) => item.entry), note: null };
  const groups = new Map<string, { rows: number; factors: number[] }>();
  for (const item of scaled) {
    const group = groups.get(item.thing.scaleGroup ?? '') ?? { rows: 0, factors: [] };
    group.rows += 1;
    const ratios = item.pairs.filter(([a]) => a >= SCALE_MIN_VALUE).map(([a, b]) => b / a);
    if (ratios.length > 0) group.factors.push(median(ratios));
    groups.set(item.thing.scaleGroup ?? '', group);
  }
  const lines: ChangeLine[] = [...groups].map(([group, { rows, factors }]): ChangeLine => {
    const factor = factors.length === 0 ? 'small values only' : `values × ${median(factors).toFixed(2)}`;
    return { kind: 'info', label: group === '' ? 'All rows' : group, text: `${factor} (${String(rows)} rows)` };
  });
  const example = scaled.at(-1);
  if (example !== undefined)
    lines.push(
      ...example.entry.lines
        .slice(0, 6)
        .map((line): ChangeLine => ({ ...line, part: `Example: ${example.entry.name} (${example.entry.sub})` }))
    );
  const names = [...new Set(scaled.map((item) => item.entry.name))];
  const folded: ChangeEntry = {
    id: entryId(section, 'group:scaled'),
    section,
    name: 'Values scaled',
    sub: `${String(scaled.length)} rows: ${names.join(', ')}`,
    status: 'changed',
    lines,
    ...pending,
  };
  const note: CollapsedNote = {
    rule: 'scaled',
    section,
    count: scaled.length,
    text: `${String(scaled.length)} rows (${names.join(', ')}) changed only in their numbers, all in the same direction: they are one entry with the factor per group instead of one entry per row.`,
  };
  return { folded, kept, note };
}

/**
 * The entries of one section: a thing per entry, then the folds. Things that differ only by wording rules are counted
 * in a note; things explained by one group rule become one entry per rule; numbers-only rows of a scaled section become
 * one entry.
 */
export function diffSection(section: string, oldThings: readonly Thing[], newThings: readonly Thing[], rules: ChangeRules): SectionDiff {
  const match = matchThings(oldThings, newThings);
  const reworded: Record<string, number> = {};
  const changed: { thing: Thing; entry: ChangeEntry }[] = [];
  const order = new Map(newThings.map((thing, index) => [thing, index]));
  for (const { old, next, renamed } of match.pairs) {
    const lines = diffThing(old, next, rules.wording, reworded);
    if (lines.length === 0 && !renamed) continue;
    changed.push({
      thing: next,
      entry: {
        id: entryId(section, next.key),
        section,
        name: next.name,
        sub: next.sub,
        status: renamed ? 'renamed' : 'changed',
        ...(renamed ? { oldName: old.name } : {}),
        lines,
        ...pending,
      },
    });
  }
  changed.sort((a, b) => (order.get(a.thing) ?? 0) - (order.get(b.thing) ?? 0));

  const collapsed: CollapsedNote[] = [];
  // Several rules may share an id (the same rewording in another letter case): one note per id
  for (const rule of rules.wording.filter((candidate, index, all) => all.findIndex((other) => other.id === candidate.id) === index)) {
    const count = reworded[rule.id] ?? 0;
    if (count > 0)
      collapsed.push({ rule: rule.id, section, count, text: wordingText(count, rule, ''), wording: { from: rule.from, to: rule.to } });
  }

  // Group rules: one entry per rule for the things it explains completely
  let rest = changed;
  const groupEntries: ChangeEntry[] = [];
  for (const rule of rules.groups) {
    const hit = rest.filter((item) => item.entry.status === 'changed' && groupRuleOf(item.entry.lines, [rule]) !== undefined);
    if (hit.length < 2) continue;
    rest = rest.filter((item) => !hit.includes(item));
    groupEntries.push({
      id: entryId(section, `group:${rule.id}`),
      section,
      name: rule.title,
      sub: `${String(hit.length)} items`,
      status: 'changed',
      lines: hit.flatMap((item) => item.entry.lines.map((line): ChangeLine => ({ ...line, label: item.entry.name }))),
      ...pending,
    });
    collapsed.push({
      rule: rule.id,
      section,
      count: hit.length,
      text: `${String(hit.length)} items whose only change is “${rule.title}” are one entry.`,
    });
  }

  // The same change on several things (every map boss gets the same new drop chance) is one entry
  const bySignature = new Map<string, typeof rest>();
  for (const item of rest) {
    if (item.entry.status !== 'changed') continue;
    const signature = JSON.stringify(item.entry.lines);
    bySignature.set(signature, [...(bySignature.get(signature) ?? []), item]);
  }
  for (const [, same] of bySignature) {
    if (same.length < SAME_CHANGE_MINIMUM) continue;
    const first = same[0];
    const names = same.map((item) => item.entry.name);
    const at = rest.indexOf(first);
    rest = rest.filter((item) => !same.includes(item));
    rest.splice(at, 0, {
      thing: first.thing,
      entry: {
        ...first.entry,
        id: entryId(section, `same:${first.thing.key}`),
        name: `${String(same.length)} with the same change`,
        sub: names.join(', '),
      },
    });
    collapsed.push({
      rule: 'same-change',
      section,
      count: same.length,
      text: `${String(same.length)} entries with exactly the same changed lines are one entry (${names.slice(0, 3).join(', ')}${same.length > 3 ? ', …' : ''}).`,
    });
  }

  let entries = rest.map((item) => item.entry);
  if (rules.scaled.includes(section)) {
    const { folded, kept, note } = foldScaled(section, rest);
    if (folded !== null && note !== null) {
      entries = [folded, ...kept];
      collapsed.push(note);
    }
  }

  const added = match.added.map((thing): ChangeEntry => ({
    id: entryId(section, thing.key),
    section,
    name: thing.name,
    sub: thing.sub,
    status: 'new',
    lines: allLines(thing, 'added'),
    ...pending,
  }));
  const removed = match.removed.map((thing): ChangeEntry => ({
    id: entryId(section, thing.key),
    section,
    name: thing.name,
    sub: thing.sub,
    status: 'removed',
    lines: allLines(thing, 'removed'),
    ...pending,
  }));
  return { entries: [...groupEntries, ...entries, ...added, ...removed], collapsed };
}

/**
 * The substitutions that explain many changed lines ("X" became "Y" in the same place): candidates for a wording or a
 * group rule, most frequent first. `--init` prints them so a new release's mass rewording is seen before it is filled in.
 */
export function substitutionCandidates(entries: readonly ChangeEntry[], minimum = 5): { from: string; to: string; count: number }[] {
  const counts = new Map<string, { from: string; to: string; count: number }>();
  for (const entry of entries)
    for (const line of entry.lines) {
      if (line.kind !== 'changed' || line.old === undefined || line.new === undefined) continue;
      if (lineTemplate(line.old) === lineTemplate(line.new)) continue;
      const a = line.old.split(' ');
      const b = line.new.split(' ');
      let start = 0;
      while (start < a.length && start < b.length && a[start] === b[start]) start++;
      let end = 0;
      while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
      const from = a.slice(start, a.length - end).join(' ');
      const to = b.slice(start, b.length - end).join(' ');
      if (from === '' || to === '' || lineTemplate(from) === lineTemplate(to)) continue;
      const key = `${from}\u0000${to}`;
      const candidate = counts.get(key) ?? { from, to, count: 0 };
      candidate.count += 1;
      counts.set(key, candidate);
    }
  return [...counts.values()].filter((candidate) => candidate.count >= minimum).sort((a, b) => b.count - a.count);
}

// ---------------------------------------------------------------------------------------------------------------------
// The file

/** The file `--init` writes: every entry pending */
export function changesSkeleton(
  names: { from: string; to: string },
  inputs: ChangesInputs,
  sections: readonly ChangeSection[],
  diffs: Readonly<Partial<Record<string, SectionDiff>>>
): ChangesFile {
  const entries = sections.flatMap((section) => diffs[section.id]?.entries ?? []);
  return {
    from: names.from,
    to: names.to,
    inputs,
    title: `ESR ${names.to} – Item and Skill Changes`,
    source: `Compared ESR ${names.from} vs ${names.to} game files and official docs pages.`,
    note: '',
    sections: [...sections],
    entries,
    collapsed: mergeWordingNotes(
      sections.flatMap((section) => diffs[section.id]?.collapsed ?? []),
      sections
    ),
    noChanges: {},
    other: [],
  };
}

/**
 * What is wrong with a filled-in file; empty when it can be rendered. With `fresh` (the diff repeated now) every entry
 * the diff finds must be in the file with the same lines, and the file may hold no other entry unless it is `manual`.
 */
export function changesErrors(file: ChangesFile, fresh: readonly ChangeEntry[] | null): string[] {
  const errors: string[] = [];
  const sections = new Set(file.sections.map((section) => section.id));
  const seen = new Set<string>();
  for (const entry of file.entries) {
    const what = `${entry.section}: ${entry.name}`;
    if (seen.has(entry.id)) errors.push(`${what}: id ${entry.id} is used twice`);
    seen.add(entry.id);
    if (!sections.has(entry.section)) errors.push(`${what}: unknown section`);
    if (entry.verdict === 'pending') errors.push(`${what}: verdict is pending`);
    else if (!(VERDICTS as readonly string[]).includes(entry.verdict)) errors.push(`${what}: unknown verdict "${entry.verdict}"`);
    if (entry.summary.trim() === '') errors.push(`${what}: no summary`);
  }
  if (file.note.trim() === '') errors.push('note (the cover paragraph with the caveats) is empty');
  if (file.title.trim() === '') errors.push('title is empty');
  if (fresh !== null) {
    const byId = new Map(file.entries.map((entry) => [entry.id, entry]));
    const freshIds = new Set(fresh.map((entry) => entry.id));
    for (const entry of fresh) {
      const mine = byId.get(entry.id);
      if (mine === undefined) errors.push(`${entry.section}: ${entry.name}: in a fresh diff but not in the file (${entry.id})`);
      else if (mine.manual !== true && JSON.stringify(mine.lines) !== JSON.stringify(entry.lines))
        errors.push(`${entry.section}: ${entry.name}: its lines differ from a fresh diff (${entry.id}); re-run --init or pass --no-verify`);
    }
    for (const entry of file.entries)
      if (entry.manual !== true && !freshIds.has(entry.id))
        errors.push(`${entry.section}: ${entry.name}: not in a fresh diff (${entry.id}); mark it "manual": true if it was written by hand`);
  }
  return errors;
}

/**
 * Carries the verdicts and summaries of an earlier file over to a new skeleton (same id and same lines), so a re-run of
 * `--init` after a source fix does not lose the work. Manual entries are kept.
 */
export function carryOver(skeleton: ChangesFile, earlier: ChangesFile): ChangesFile {
  const byId = new Map(earlier.entries.map((entry) => [entry.id, entry]));
  const ids = new Set(skeleton.entries.map((entry) => entry.id));
  return {
    ...skeleton,
    title: earlier.title,
    source: earlier.source,
    note: earlier.note,
    noChanges: earlier.noChanges,
    other: earlier.other,
    sections: skeleton.sections.map((section) => ({ ...section, ...earlier.sections.find((candidate) => candidate.id === section.id) })),
    entries: [
      ...skeleton.entries.map((entry) => {
        const old = byId.get(entry.id);
        if (old === undefined) return entry;
        if (old.manual === true) return old;
        return JSON.stringify(old.lines) === JSON.stringify(entry.lines) ? { ...entry, verdict: old.verdict, summary: old.summary } : entry;
      }),
      ...earlier.entries.filter((entry) => entry.manual === true && !ids.has(entry.id)),
    ],
  };
}
