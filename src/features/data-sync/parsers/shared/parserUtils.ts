import type { Affix, BonusPool, SocketableBonusGroup, SocketableBonusGroupType } from '@/core/db';

/** The entity decoder lives in `@/lib/html` (shared with the Node scripts); re-exported for the parsers. */
export { decodeHtmlEntities } from '@/lib/html';

export interface NormalizedRuneName {
  name: string;
  points?: number;
}

/**
 * Normalizes a rune name by stripping "(X points)" suffix if present.
 * Returns the clean name and extracted points value.
 *
 * Examples:
 *   "I Rune (1 points)" -> { name: "I Rune", points: 1 }
 *   "I Rune"            -> { name: "I Rune", points: undefined }
 *   "Ru Rune"           -> { name: "Ru Rune", points: undefined }
 */
export function normalizeRuneName(rawName: string): NormalizedRuneName {
  const match = /^(.+?)\s*\((\d+)\s*points?\)$/i.exec(rawName.trim());
  if (match) {
    return { name: match[1].trim(), points: parseInt(match[2], 10) };
  }
  return { name: rawName.trim(), points: undefined };
}

/**
 * Extracts required level from text containing "Req Lvl: N"
 */
export function parseReqLevel(text: string): number {
  const match = /Req Lvl:\s*(\d+)/i.exec(text);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Extracts numeric value from affix text.
 * Handles ranges (e.g., "10-20") and single numbers.
 */
export function extractValue(text: string): number | readonly [number, number] | null {
  // Range pattern: "Adds 10-20 Fire Damage"
  const rangeMatch = /(\d+)-(\d+)/.exec(text);
  if (rangeMatch) {
    return [parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10)] as const;
  }

  // Single number pattern
  const singleMatch = /[+-]?(\d+)/.exec(text);
  if (singleMatch) {
    return parseInt(singleMatch[1], 10);
  }

  return null;
}

/**
 * Detects the value type of an affix based on its text.
 */
export function detectValueType(text: string): 'flat' | 'percent' | 'range' | 'none' {
  if (/\d+-\d+/.test(text)) return 'range';
  if (/%/.test(text)) return 'percent';
  if (/[+-]?\d+/.test(text)) return 'flat';
  return 'none';
}

/**
 * Parses the affixes of a cell: its visual lines (see {@link extractCellLines}), hard-wrapped lines re-joined
 * (see {@link mergeWrappedCellLines}), one Affix per non-empty line.
 */
export function parseAffixes(cell: Element): Affix[] {
  return mergeWrappedCellLines(extractCellLines(cell))
    .map((line) => line.text)
    .filter((text) => text.length > 0)
    .map(toAffix);
}

function toAffix(rawText: string): Affix {
  return {
    rawText,
    pattern: rawText.replace(/[+-]?\d+/g, '#'),
    value: extractValue(rawText),
    valueType: detectValueType(rawText),
  };
}

/**
 * The cell of a docs grid row (`.dg-r`) under a column, by the column name the cell carries in `data-label`
 * ("Bonuses", "Stats", ...). The ESR 3.4 pages are grids of `<div class="dg-c" data-label="...">` cells; the label
 * is a steadier hook than the cell's position or nesting. Null when the row has no such cell.
 */
export function labelledCell(row: Element, label: string): Element | null {
  return row.querySelector(`[data-label="${label}"]`);
}

/**
 * Normalizes whitespace in text by collapsing multiple spaces/newlines to single space.
 */
function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * ESR 3.3's docs pages print the bleed string's printf format unfilled ("Adds 25%-50% Bleed Damage over %.2f seconds":
 * 84 lines on the runeword and unique pages). The duration differs per item (0.60 to 20 seconds in the txt-generated
 * bundles) and the page gives no hint of it, so the line reads "over time" rather than a guessed number.
 */
export function fillUnformattedBleedDuration(text: string): string {
  return text.replace(/ over %\.\d*f seconds\b/g, ' over time');
}

/** Header line that starts a random bonus pool, e.g. "1-2 of the following:". */
const BONUS_POOL_HEADER = /\bof the following:?$/i;

/** The non-empty <br><br> groups of a cell, hard-wrapped lines re-joined. */
function cellTextGroups(cell: Element): string[][] {
  return splitCellLineGroups(extractCellLines(cell))
    .map((group) =>
      mergeWrappedCellLines(group)
        .map((line) => line.text)
        .filter((text) => text.length > 0)
    )
    .filter((group) => group.length > 0);
}

const isPoolGroup = (group: readonly string[]): boolean => group.length > 0 && BONUS_POOL_HEADER.test(group[0]);

const toPool = ([label, ...lines]: readonly string[]): BonusPool => ({ label, affixes: lines.map(toAffix) });

export interface RecipeBonusesCell {
  readonly affixes: Affix[];
  readonly pools: BonusPool[];
}

/**
 * Parses the "Bonuses" cell of a runewords.htm / gemwords.htm row (`<div class="s">line<br>line</div>`): only the
 * recipe's own bonuses (the rune / gem bonuses are in the "Socketable Bonuses" cell), so no group is dropped. Groups
 * starting with an "N-M of the following:" header are random bonus pools (gemwords); every other group is the
 * recipe's own bonuses, e.g. Able's "+500% Enhanced Defense ...<br><br>Requirements -100%".
 */
export function parseRecipeBonusesCell(cell: Element): RecipeBonusesCell {
  const groups = cellTextGroups(cell);
  return {
    affixes: groups.filter((group) => !isPoolGroup(group)).flatMap((group) => group.map(toAffix)),
    pools: groups.filter(isPoolGroup).map(toPool),
  };
}

/**
 * Splits a socketable bonus group label into its item types, e.g.
 * "Weapon (except Orb, Staff, Wand) / Missile / Mythical Arcane Staff" →
 * Weapon (except Orb, Staff, Wand), Missile (no exceptions), Mythical Arcane Staff (no exceptions).
 * The "/" separators inside the "(except ...)" parentheses (none so far) are not split on.
 */
export function parseSocketableGroupLabel(label: string): SocketableBonusGroupType[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of label) {
    if (char === '(') depth++;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === '/' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);

  return parts
    .map((part) => normalizeWhitespace(part))
    .filter((part) => part.length > 0)
    .map((part) => {
      const match = /^(.*?)\s*\(\s*except\s+(.*?)\s*\)$/i.exec(part);
      if (!match) return { name: part, except: [] };
      return {
        name: match[1].trim(),
        except: match[2]
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name.length > 0),
      };
    });
}

/** The repeat count of a "×N" marker (`<span class="rws-x">&times;2</span>`); 1 when it has no number. */
function repeatCount(marker: Element): number {
  const count = parseInt(/\d+/.exec(marker.textContent)?.[0] ?? '1', 10);
  return count > 0 ? count : 1;
}

/**
 * Writes the "×N" repeat markers of a socketable bonus group back out as N lines. Since ESR 3.4 the page prints a
 * bonus that several socketables give once, followed by `<span class="rws-x">&times;N</span>`; before, it printed the
 * line N times. The stored data keeps one line per socketable, so search, the folding of variants and saved
 * snapshots do not change. A marker outside a `<div class="s">` line is only taken out of the text (the line is then
 * read once). Works on (and changes) the given copy of the group.
 */
function expandRepeatMarkers(group: Element): void {
  for (const marker of Array.from(group.querySelectorAll('.rws-x'))) {
    const line = marker.closest('.s');
    const count = repeatCount(marker);
    marker.remove();
    if (!line || line === group || !group.contains(line)) continue;
    for (let copy = 1; copy < count; copy++) line.after(line.cloneNode(true));
  }
}

/** The bonus lines of one socketable bonus group: its content without the label, repeat markers written out. */
function socketableGroupAffixes(group: Element): Affix[] {
  const content = group.cloneNode(true) as Element;
  content.querySelector('.rws-label')?.remove();
  expandRepeatMarkers(content);
  return parseAffixes(content);
}

/**
 * Parses the "Socketable Bonuses" cell of a runewords.htm / gemwords.htm row: the combined rune / gem bonuses, one
 * `<div class="rws-set">` per group of bases. A set starts with its item-type label (`<div class="rws-label">`),
 * or has none when every allowed base gets the same bonuses; each bonus is its own `<div class="s">` line, a
 * repeated one marked "×N" (see {@link expandRepeatMarkers}). Groups without any bonus line are dropped; a cell
 * without any returns []. A cell without sets is read as one unlabelled list.
 */
export function parseSocketableBonusGroups(cell: Element): SocketableBonusGroup[] {
  const groupElements = Array.from(cell.querySelectorAll('.rws-set'));
  if (groupElements.length === 0) {
    const affixes = socketableGroupAffixes(cell);
    return affixes.length > 0 ? [{ label: '', itemTypes: [], affixes }] : [];
  }

  return groupElements.flatMap((groupElement): SocketableBonusGroup[] => {
    const label = normalizeWhitespace(groupElement.querySelector('.rws-label')?.textContent ?? '');
    const affixes = socketableGroupAffixes(groupElement);
    if (affixes.length === 0) return [];
    return [{ label, itemTypes: parseSocketableGroupLabel(label), affixes }];
  });
}

/**
 * One visual line of a cell (the text between two line breaks).
 */
export interface CellLine {
  /** Whitespace-normalised text of the line ('' for an empty line). */
  readonly text: string;
  /** True when the line's text sits inside a <font color="orange"> element. */
  readonly orange: boolean;
}

function isOrangeFont(node: Node): boolean {
  return node instanceof Element && node.tagName === 'FONT' && node.getAttribute('color')?.trim().toLowerCase() === 'orange';
}

function hasOrangeAncestor(node: Node, root: Node): boolean {
  for (let current = node.parentNode; current && current !== root; current = current.parentNode) {
    if (isOrangeFont(current)) return true;
  }
  return isOrangeFont(root);
}

/** Elements that stand on a line of their own: text before, inside and after one never shares a line. */
const BLOCK_TAGS: ReadonlySet<string> = new Set(['DIV', 'P', 'LI']);

/**
 * Splits an element into its visual lines by walking the DOM: text nodes are accumulated until a line break ends
 * the line. A line break is a <br> element or the edge of a block element: the ESR 3.4 pages print some lists as
 * one `<div class="s">` per line instead of <br>-separated text, and those must not run together. Walking the DOM
 * (instead of splitting innerHTML) keeps track of which lines are inside a <font color="orange"> element even when
 * the font spans several lines.
 *
 * Empty lines are kept (as text '') so callers can detect <br><br> group separators — see
 * {@link splitCellLineGroups}. Only a <br> makes an empty line: a block edge ends a line that has text and
 * otherwise does nothing, so blocks next to each other (or a <br> just inside one) are not read as separators.
 * A line counts as orange when any of its non-whitespace text is inside an orange font (attribute value is
 * matched case-insensitively, quoted or not).
 */
export function extractCellLines(root: Node): CellLine[] {
  const lines: CellLine[] = [];
  let text = '';
  let orange = false;

  const endLine = (): void => {
    lines.push({ text: fillUnformattedBleedDuration(normalizeWhitespace(text)), orange });
    text = '';
    orange = false;
  };
  const endLineWithText = (): void => {
    if (text.trim().length > 0) endLine();
  };

  const walk = (node: Node): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const value = child.textContent ?? '';
        text += value;
        if (value.trim().length > 0 && hasOrangeAncestor(child, root)) orange = true;
      } else if (child instanceof Element) {
        if (child.tagName === 'BR') {
          endLine();
        } else if (BLOCK_TAGS.has(child.tagName)) {
          endLineWithText();
          walk(child);
          endLineWithText();
        } else {
          walk(child);
        }
      }
    }
  };

  walk(root);
  endLine();
  return lines;
}

/**
 * Splits visual lines into groups separated by <br><br> (an empty line between
 * two <br> elements). A leading empty line (cell starting with a single <br>) is
 * not a separator. Separator lines are dropped; a leading or trailing empty line
 * stays in its group (callers filter empty text anyway).
 */
export function splitCellLineGroups(lines: readonly CellLine[]): CellLine[][] {
  const groups: CellLine[][] = [[]];
  lines.forEach((line, index) => {
    const isSeparator = line.text.length === 0 && index > 0 && index < lines.length - 1;
    if (isSeparator) {
      groups.push([]);
    } else {
      groups[groups.length - 1].push(line);
    }
  });
  return groups;
}

/**
 * Lowercase function words that, when they end a line, mean the sentence continues on
 * the next line: conjunctions, prepositions and articles/determiners. Deliberately NOT
 * extended with verbs or other content words: a few upstream wraps after a verb
 * ("...attacks deal⏎10 additional damage") stay split rather than growing a tuned list.
 * Matched case-sensitively so Title Case affix endings ("+1 To All") never trigger it.
 */
const CONTINUATION_WORDS: ReadonlySet<string> = new Set([
  // conjunctions / subordinators
  'and',
  'or',
  'but',
  'when',
  'while',
  'if',
  'than',
  'that',
  'as',
  // prepositions
  'with',
  'per',
  'to',
  'of',
  'for',
  'from',
  'by',
  'in',
  'on',
  'at',
  'into',
  'during',
  'after',
  'before',
  'until',
  'against',
  'upon',
  'over',
  'under',
  'within',
  'without',
  // articles / determiners (not 'you': it often ends a complete line, e.g. "...and return to you")
  'the',
  'a',
  'an',
  'your',
  'all',
  'each',
  'every',
  'no',
  'not',
]);

/**
 * Decides whether `next` is a hard-wrapped continuation of `previous`.
 *
 * The ESR pages hard-wrap long (usually orange) affixes with <br> mid-sentence.
 * A line continues the previous one when:
 * - it starts with a lowercase letter, or
 * - the previous line ends with a comma, or
 * - the previous line ends with a lowercase function word (and, or, per, for, ...).
 *
 * A line ending in a full stop followed by a capitalised line is never merged, so two
 * separate sentences stay separate.
 */
export function isWrappedContinuation(previous: string, next: string): boolean {
  if (previous.length === 0 || next.length === 0) return false;
  if (/^[a-z]/.test(next)) return true;
  if (previous.endsWith(',')) return true;
  const lastWord = /(?:^|[^A-Za-z'])([a-z]+)$/.exec(previous)?.[1];
  return lastWord !== undefined && CONTINUATION_WORDS.has(lastWord);
}

/**
 * Re-joins hard-wrapped visual lines (see {@link isWrappedContinuation}).
 * Lines are only merged when both have the same colour (orange vs non-orange),
 * and never across an empty line (<br><br> group separator). Merged text is
 * joined with a single space. Empty lines are preserved in the output.
 */
export function mergeWrappedCellLines(lines: readonly CellLine[]): CellLine[] {
  const merged: CellLine[] = [];
  for (const line of lines) {
    const previous = merged.at(-1);
    if (previous && previous.orange === line.orange && isWrappedContinuation(previous.text, line.text)) {
      merged[merged.length - 1] = { text: normalizeWhitespace(`${previous.text} ${line.text}`), orange: previous.orange };
    } else {
      merged.push(line);
    }
  }
  return merged;
}

/**
 * Plain-text variant of {@link mergeWrappedCellLines} for lines without colour
 * information. Empty strings act as group separators and are dropped from the result.
 */
export function mergeWrappedLines(lines: readonly string[]): string[] {
  return mergeWrappedCellLines(lines.map((text) => ({ text: normalizeWhitespace(text), orange: false })))
    .map((line) => line.text)
    .filter((text) => text.length > 0);
}
