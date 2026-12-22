/**
 * ESR's official Special Crafting Outcomes page (docs/special_crafting_outcomes.htm in the clone, the same file as
 * https://easternsunresurrected.com/special_crafting_outcomes.htm) → the page's side of enhance.json `pageDiffs`.
 *
 * The page has four sections (corruption, anointment, sanctification, Standard of Heroes). Each is a section title
 * (`<h2 class="esr-group-t">Corruption Outcomes</h2>`) followed by a two-column grid "Input(s) | Possible Outcome(s)"
 * (`docsGrid.ts`): the item and the reagents on the left, "Same Item", the marker line and the bonus lines on the right.
 * The generator only compares these with the game files; nothing from the page is shown.
 */
import { docsGrids } from './docsGrid.ts';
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

export function parseSpecialCraftPage(html: string): SpecialCraftPage {
  const warnings: string[] = [];
  const sections: Record<SpecialCraftSection, SpecialCraftPageRow[]> = {
    corruption: [],
    anointment: [],
    sanctification: [],
    standardOfHeroes: [],
  };
  for (const grid of docsGrids(html)) {
    const title = cellParagraphs(grid.heading).join(' ').toLowerCase();
    const section = Object.hasOwn(SECTION_TITLES, title) ? SECTION_TITLES[title] : undefined;
    if (section === undefined) continue;
    for (const cells of grid.rows) {
      if (cells.length !== 2) continue;
      const [left, right] = cells.map(cellParagraphs);
      sections[section].push({ inputs: left, lines: right.filter((line) => !MARKER_LINE.test(line)) });
    }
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
