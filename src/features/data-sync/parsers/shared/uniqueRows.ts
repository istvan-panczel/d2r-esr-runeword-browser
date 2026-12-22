import { labelledCell } from './parserUtils';

/**
 * One item row of a unique items page (unique_weapons / unique_armors / unique_others / unique_mythicals.htm).
 * ESR 3.4 markup, one grid per category:
 *
 *   <section class="dg dg-mid esr-uniq">
 *     <h2 class="dg-t"><a class="esr-top-link" href="#esr-content">▲</a>Axe</h2>
 *     <div class="dg-h"><div>Name</div><div>Stats</div><div>Properties</div><div>Notes</div></div>
 *     <div class="dg-r">
 *       <div class="dg-c k">(name cell)</div>
 *       <div class="dg-c" data-label="Stats"><div>Item Level: 4<br>Required Level: 5</div></div>
 *       <div class="dg-c w" data-label="Properties"><div class="s">line<br>line</div></div>
 *       <div class="dg-c w" data-label="Notes"><div class="note">text</div></div>
 *     </div>
 *   </section>
 *
 * Rows of the exceptional and elite tiers carry `t2` / `t3` next to `dg-r`; the parsers do not read the tier.
 */
export interface UniqueRow {
  /** The category title without its "back to top" link */
  readonly category: string;
  readonly nameCell: Element;
  /** Null when the row has no cell of that column */
  readonly statsCell: Element | null;
  readonly propertiesCell: Element | null;
  readonly notesCell: Element | null;
}

const CATEGORY_SELECTOR = '.esr-uniq';

/** The "▲" of the title's back-to-top link, should the link element itself ever go */
const TOP_LINK_MARK = /^[\s▲]+/;

/** The category name: the grid title without the back-to-top link in front of it. */
function categoryTitle(section: Element): string {
  const title = section.querySelector('.dg-t')?.cloneNode(true) as Element | undefined;
  if (!title) return '';
  for (const link of Array.from(title.querySelectorAll('.esr-top-link'))) link.remove();
  return title.textContent.replace(TOP_LINK_MARK, '').replace(/\s+/g, ' ').trim();
}

/** The name cell of a row: the key cell (`.k`), which is the one cell without a column label. */
function nameCellOf(row: Element): Element | null {
  return row.querySelector('.k') ?? Array.from(row.children).find((cell) => !cell.hasAttribute('data-label')) ?? null;
}

/** Every item row of the page in page order, with its category; categories without a title are skipped. */
export function readUniqueRows(doc: Document): UniqueRow[] {
  return Array.from(doc.querySelectorAll(CATEGORY_SELECTOR)).flatMap((section): UniqueRow[] => {
    const category = categoryTitle(section);
    if (!category) return [];

    return Array.from(section.querySelectorAll('.dg-r')).flatMap((row): UniqueRow[] => {
      const nameCell = nameCellOf(row);
      if (!nameCell) return [];
      return [
        {
          category,
          nameCell,
          statsCell: labelledCell(row, 'Stats'),
          propertiesCell: labelledCell(row, 'Properties'),
          notesCell: labelledCell(row, 'Notes'),
        },
      ];
    });
  });
}

export interface UniqueStats {
  readonly itemLevel: number;
  readonly reqLevel: number;
}

/** "Item Level: N" and "Required Level: N" of a Stats cell; 0 for a missing one. */
export function parseUniqueStats(cell: Element | null): UniqueStats {
  const text = cell?.textContent ?? '';
  const itemLevelMatch = /Item Level:\s*(\d+)/i.exec(text);
  const reqLevelMatch = /Required Level:\s*(\d+)/i.exec(text);

  return {
    itemLevel: itemLevelMatch ? parseInt(itemLevelMatch[1], 10) : 0,
    reqLevel: reqLevelMatch ? parseInt(reqLevelMatch[1], 10) : 0,
  };
}

/** The blocks under the name and base: the gamble item and the Ancient Coupon marker. */
const NAME_CELL_EXTRAS = '.gamble, .coupon';

/**
 * The item name element of a name cell: its first <b> outside the gamble / coupon blocks
 * (`<b>Krok's Basher</b><br>...`; a mythical's variant is part of the name,
 * `<b>Tathamet's Awakening (<span>Fire Variant</span>)</b>`).
 */
function nameElementOf(nameCell: Element): Element | null {
  return Array.from(nameCell.querySelectorAll('b')).find((bold) => bold.closest(NAME_CELL_EXTRAS) === null) ?? null;
}

/** Whitespace-normalised text of an element ('' for none). */
export function elementText(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export interface UniqueNameCell {
  /** '' when the cell has no name */
  readonly name: string;
  /** The text between the name and the gamble / coupon blocks: the base item, as printed ("Hand Axe (hax)") */
  readonly baseText: string;
  /** The link around the base item; null for a base printed as plain text */
  readonly baseLink: Element | null;
}

/** The item name and the base item of a name cell: `<b>Name</b><br><a href="weapons.htm#hax">Hand Axe (hax)</a>...`. */
export function readUniqueNameCell(nameCell: Element): UniqueNameCell {
  const nameElement = nameElementOf(nameCell);
  if (!nameElement) return { name: '', baseText: '', baseLink: null };

  // What is left of the cell without the name, the extra blocks and the picture is the base item
  const rest = nameCell.cloneNode(true) as Element;
  nameElementOf(rest)?.remove();
  for (const extra of Array.from(rest.querySelectorAll(`${NAME_CELL_EXTRAS}, img`))) extra.remove();

  return { name: elementText(nameElement), baseText: elementText(rest), baseLink: rest.querySelector('a') };
}
