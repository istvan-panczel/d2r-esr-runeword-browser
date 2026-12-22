import type { HtmUniqueItem, HtmUniqueItemPage } from '@/core/db';
import { extractCellLines, mergeWrappedCellLines } from './shared/parserUtils';
import { elementText, parseUniqueStats, readUniqueNameCell, readUniqueRows } from './shared/uniqueRows';

/**
 * Parses HTM unique items from ESR documentation HTML pages (unique_weapons / unique_armors / unique_others.htm; all
 * three use the same markup, see `UniqueRow`): one `section.esr-uniq` grid per category, one `.dg-r` row per item
 * with a name cell and the "Stats", "Properties" and "Notes" cells.
 */
export function parseHtmUniqueItems(html: string, page: HtmUniqueItemPage): HtmUniqueItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const items: HtmUniqueItem[] = [];

  for (const row of readUniqueRows(doc)) {
    const { name, baseItem, baseItemCode, isAncientCoupon, gambleItem } = parseNameCell(row.nameCell);
    if (!name) continue;

    const { itemLevel, reqLevel } = parseUniqueStats(row.statsCell);

    items.push({
      name,
      baseItem,
      baseItemCode,
      page,
      category: row.category,
      itemLevel,
      reqLevel,
      properties: row.propertiesCell ? parsePropertiesCell(row.propertiesCell) : [],
      isAncientCoupon,
      gambleItem,
      // Usually empty
      notes: row.notesCell ? parseNotesCell(row.notesCell) : '',
    });
  }

  return items;
}

interface ParsedNameCell {
  name: string;
  baseItem: string;
  baseItemCode: string;
  isAncientCoupon: boolean;
  gambleItem: string;
}

/**
 * Parses the name cell:
 *
 *   <b>Krok's Basher</b><br><a href="weapons.htm#hax">Hand Axe (hax)</a>
 *   <div class="gamble">Gamble Item:<br><b>Hand Axe (hax)</b></div>
 *
 * The base is a link, or plain text for the bases without a page entry (`<span class="esr-muted">Large Charm (cm2)</span>`).
 * Instead of the gamble block, an Ancient Coupon unique has
 * `<div class="coupon">Ancient Coupon Unique<br>(Cannot be Gambled)</div>`.
 */
function parseNameCell(cell: Element): ParsedNameCell {
  const { name, baseText } = readUniqueNameCell(cell);
  const result: ParsedNameCell = {
    name,
    baseItem: baseText,
    baseItemCode: '',
    isAncientCoupon: false,
    gambleItem: '',
  };
  if (!name) return result;

  // Extract base item name and code from "Base Item (code)" format
  const codeMatch = /^(.+?)\s*\((\w+)\)\s*$/.exec(baseText);
  if (codeMatch) {
    result.baseItem = codeMatch[1].trim();
    result.baseItemCode = codeMatch[2];
  }

  // Check for Ancient Coupon Unique
  if (cell.textContent.includes('Ancient Coupon Unique')) {
    result.isAncientCoupon = true;
  }

  // Check for Gamble Item
  const gambleMatch = /Gamble Item:\s*(.*)$/i.exec(elementText(cell.querySelector('.gamble')));
  if (gambleMatch) {
    const gambleText = gambleMatch[1].trim();
    // Remove trailing code in parens if present: "Hand Axe (hax)" -> "Hand Axe"
    const gambleNameMatch = /^(.+?)\s*\([^)]+\)\s*$/.exec(gambleText);
    result.gambleItem = gambleNameMatch ? gambleNameMatch[1].trim() : gambleText;
  }

  return result;
}

/**
 * Parses the "Notes" cell (`<div class="note">text</div>`). Usually empty; ESR 3.12–3.2 put the weapon mastery
 * variant here ("Blessed Edge Variant"), which ESR 3.3 prints as a "Weapon Mastery (Blessed Edge Variant)" property
 * line instead (kept as a property). Multi-line notes are joined with a space.
 */
function parseNotesCell(cell: Element): string {
  return extractCellLines(cell)
    .map((line) => line.text)
    .filter((text) => text.length > 0)
    .join(' ');
}

/**
 * Splits the properties cell into one entry per property. Long properties that the
 * source hard-wraps with <br> are re-joined (see mergeWrappedCellLines).
 */
function parsePropertiesCell(cell: Element): string[] {
  return mergeWrappedCellLines(extractCellLines(cell))
    .map((line) => line.text)
    .filter((text) => text.length > 0);
}
