import type { MythicalUnique } from '@/core/db';
import { extractCellLines, mergeWrappedCellLines } from './shared/parserUtils';
import { elementText, parseUniqueStats, readUniqueNameCell, readUniqueRows } from './shared/uniqueRows';

/**
 * Parses Mythical Unique items from the ESR unique_mythicals.htm page: the markup of the unique item pages (see
 * `UniqueRow`), one `section.esr-uniq` grid per category (4 on the one page).
 *
 * Key differences from htmUniqueItemsParser:
 * - Properties contain orange-highlighted special properties (<FONT COLOR="ORANGE">)
 * - Name cell contains an image and the base item without an item code
 * - Notes are kept as separate lines
 */
export function parseMythicalUniques(html: string): MythicalUnique[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const items: MythicalUnique[] = [];

  for (const row of readUniqueRows(doc)) {
    const { name, baseItem, baseItemLink, imageUrl } = parseNameCell(row.nameCell);
    if (!name) continue;

    const { itemLevel, reqLevel } = parseUniqueStats(row.statsCell);

    // Separates orange special properties from regular ones
    const { properties, specialProperties } = row.propertiesCell
      ? parsePropertiesCell(row.propertiesCell)
      : { properties: [], specialProperties: [] };

    items.push({
      name,
      baseItem,
      baseItemLink,
      category: row.category,
      itemLevel,
      reqLevel,
      properties,
      specialProperties,
      notes: row.notesCell ? parseNotesCell(row.notesCell) : [],
      imageUrl,
    });
  }

  return items;
}

interface ParsedNameCell {
  name: string;
  baseItem: string;
  baseItemLink: string;
  imageUrl: string;
}

/**
 * Parses the name cell:
 *
 *   <b>Doomfletch's Prism</b><br><a href="weapons.htm#m01">Mythical Marksman Bow</a>
 *   <img class="myth-img" src="./images/mythical-uniques/doomfletchsprism.png" alt="Doomfletch's Prism">
 *
 * The base is a link, or plain text for the dedicated drops (`<span class="esr-base-plain">Amulet</span>`).
 */
function parseNameCell(cell: Element): ParsedNameCell {
  const { name, baseText, baseLink } = readUniqueNameCell(cell);

  return {
    name,
    baseItem: baseLink ? elementText(baseLink) : baseText,
    baseItemLink: baseLink?.getAttribute('href') ?? '',
    imageUrl: cell.querySelector('img')?.getAttribute('src') ?? '',
  };
}

interface ParsedProperties {
  properties: string[];
  specialProperties: string[];
}

/**
 * Splits the properties cell into regular and special (orange) properties.
 *
 * The orange state is tracked per visual line by walking the DOM, because a single
 * <FONT COLOR="ORANGE"> element usually spans several <br>-separated lines (and may even
 * start with a <br>). Hard-wrapped lines are re-joined within each colour run.
 */
function parsePropertiesCell(cell: Element): ParsedProperties {
  const properties: string[] = [];
  const specialProperties: string[] = [];

  for (const line of mergeWrappedCellLines(extractCellLines(cell))) {
    if (line.text.length === 0) continue;
    if (line.orange) {
      specialProperties.push(line.text);
    } else {
      properties.push(line.text);
    }
  }

  return { properties, specialProperties };
}

/** The lines of the "Notes" cell (`<div class="note">line<br>line</div>`); [] for an empty one. */
function parseNotesCell(cell: Element): string[] {
  return extractCellLines(cell)
    .map((line) => line.text)
    .filter((text) => text.length > 0);
}
