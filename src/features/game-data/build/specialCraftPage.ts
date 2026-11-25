/**
 * ESR's official Special Crafting Outcomes page (docs/special_crafting_outcomes.htm in the clone, the same file as
 * https://easternsunresurrected.com/special_crafting_outcomes.htm) → the page's side of enhance.json `pageDiffs`.
 *
 * The page has four sections (corruption, anointment, sanctification, Standard of Heroes). Each is an intro table (one
 * cell), a title table ("Corruption Outcomes") and a two-column table "Input(s) | Possible Outcome(s)": the item and
 * the reagents on the left, "Same Item", the marker line and the bonus lines on the right. The generator only compares
 * these with the game files; nothing from the page is shown.
 */
import { cellParagraphs } from './skillInfoPage.ts';

/** Path of the page inside the ESR clone */
export const SPECIAL_CRAFT_PAGE_FILE = 'docs/special_crafting_outcomes.htm';

export const SPECIAL_CRAFT_SECTIONS = ['corruption', 'anointment', 'sanctification', 'standardOfHeroes'] as const;
export type SpecialCraftSection = (typeof SPECIAL_CRAFT_SECTIONS)[number];

const SECTION_TITLES: Record<string, SpecialCraftSection> = {
  'corruption outcomes': 'corruption',
  'anointment outcomes': 'anointment',
  'sanctification outcomes': 'sanctification',
  'standard of heroes outcomes': 'standardOfHeroes',
};

export interface SpecialCraftPageRow {
  /** The left cell: the item first ("Unique/Set/Crafted/Rare/Magic/Normal Weapon", "Any Amulet"), then the reagents */
  inputs: string[];
  /** The bonus lines: the right cell without "Same Item" and the marker lines (Corrupted, *** Anointed ** …) */
  lines: string[];
}

export interface SpecialCraftPage {
  /** "All items have a 25% chance to be turned into a rare (brick)"; undefined when the sentence is missing */
  brickPercent?: number;
  /** "The chance of getting a successful corruption (bonus) is 75% (66% for Unique Charms)" */
  successPercent?: number;
  charmSuccessPercent?: number;
  sections: Record<SpecialCraftSection, SpecialCraftPageRow[]>;
  /** The whole page as text (to check whether it names something at all) */
  text: string;
  /** Problems with the page itself (a section missing) */
  warnings: string[];
}

/** Lines of the right cell that are not bonuses */
const MARKER_LINE = /^(same item|corrupted|sanctified|sanctified \(jewelry\)|\**\s*(anointed|upgraded)\s*\**)$/i;

/** The cells of every row of a table, as paragraphs (`<td>` and `<th>`) */
function rowsOf(table: string): string[][][] {
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
    [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => cellParagraphs(cell[1]))
  );
}

/** Every table of a page's HTML in document order */
export function pageTables(html: string): string[][][][] {
  return [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map((match) => rowsOf(match[1]));
}

export function parseSpecialCraftPage(html: string): SpecialCraftPage {
  const warnings: string[] = [];
  const sections: Record<SpecialCraftSection, SpecialCraftPageRow[]> = {
    corruption: [],
    anointment: [],
    sanctification: [],
    standardOfHeroes: [],
  };
  let current: SpecialCraftSection | null = null;
  for (const rows of pageTables(html)) {
    const first = rows.length === 1 ? rows.at(0) : undefined;
    const title = first?.length === 1 ? (first.at(0) ?? []).join(' ').toLowerCase() : '';
    if (Object.hasOwn(SECTION_TITLES, title)) {
      current = SECTION_TITLES[title] ?? null;
      continue;
    }
    if (current === null) continue;
    for (const [left = [], right = []] of rows.filter((cells) => cells.length === 2)) {
      if (left.join(' ') === 'Input(s)') continue;
      sections[current].push({ inputs: left, lines: right.filter((line) => !MARKER_LINE.test(line)) });
    }
    if (rows.length > 1) current = null;
  }
  for (const section of SPECIAL_CRAFT_SECTIONS)
    if (sections[section].length === 0) warnings.push(`${SPECIAL_CRAFT_PAGE_FILE}: no ${section} rows found`);

  const text = cellParagraphs(html).join(' ');
  const brick = /(\d+)% chance to be turned into a rare/i.exec(text);
  const success = /successful corruption \(bonus\) is (\d+)%(?: \((\d+)% for Unique Charms\))?/i.exec(text);
  return {
    ...(brick === null ? {} : { brickPercent: Number(brick[1]) }),
    ...(success === null ? {} : { successPercent: Number(success[1]) }),
    ...(success?.[2] === undefined ? {} : { charmSuccessPercent: Number(success[2]) }),
    sections,
    text,
    warnings,
  };
}
