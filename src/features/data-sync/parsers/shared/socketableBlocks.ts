import type { Affix, SocketableBonuses } from '@/core/db';
import { parseAffixes, parseReqLevel } from './parserUtils';

/**
 * One socketable of gems.htm (gem, rune or crystal). ESR 3.4 markup, one grid per socketable:
 *
 *   <div class="dg esr-gem">
 *     <h2 class="dg-t"><span class="esr-gem-name"><FONT COLOR="RED">Chipped Ruby</FONT></span><span class="esr-sub">Req Lvl: 1</span></h2>
 *     <div class="dg-h">(three item-type headers)</div>
 *     <div class="dg-r">(three `.dg-c` cells: <div class="lbl">item types</div><div>bonus<br>bonus</div>)</div>
 *   </div>
 *
 * The name's <font> colour tells the kinds apart: ESR runes use the seven tier colours, Kanji runes another colour,
 * LoD runes (and diamonds) have no font at all.
 */
export interface SocketableBlock {
  /** The name as printed, whitespace-normalised */
  readonly name: string;
  /** The uppercased colour of the name's <font>; null for an uncoloured name */
  readonly color: string | null;
  readonly reqLevel: number;
  readonly bonuses: SocketableBonuses;
}

const SOCKETABLE_SELECTOR = '.esr-gem';

/** The bonus lines of one column cell: its content without the item-type label. */
function columnBonuses(cell: Element | undefined): Affix[] {
  if (!cell) return [];
  const content = cell.cloneNode(true) as Element;
  content.querySelector('.lbl')?.remove();
  return parseAffixes(content);
}

/** The three bonus columns of a block, in page order: weapons / gloves, helms / boots, armor / shields / belts. */
function blockBonuses(block: Element): SocketableBonuses {
  const cells = Array.from(block.querySelectorAll('.dg-r .dg-c'));
  return {
    weaponsGloves: columnBonuses(cells[0]),
    helmsBoots: columnBonuses(cells[1]),
    armorShieldsBelts: columnBonuses(cells[2]),
  };
}

/** Every socketable block of gems.htm in page order; blocks without a name are skipped. */
export function readSocketableBlocks(doc: Document): SocketableBlock[] {
  return Array.from(doc.querySelectorAll(SOCKETABLE_SELECTOR)).flatMap((block): SocketableBlock[] => {
    const nameElement = block.querySelector('.esr-gem-name');
    const name = (nameElement?.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!nameElement || !name) return [];

    const color = nameElement.querySelector('font[color]')?.getAttribute('color')?.trim().toUpperCase() ?? null;
    // "Req Lvl: N" sits in the title's sub line; the whole title is read so a moved level is still found
    const title = block.querySelector('.dg-t') ?? block;
    return [{ name, color, reqLevel: parseReqLevel(title.textContent), bonuses: blockBonuses(block) }];
  });
}

/** Parses gems.htm and returns its socketable blocks. */
export function parseSocketableBlocks(html: string): SocketableBlock[] {
  return readSocketableBlocks(new DOMParser().parseFromString(html, 'text/html'));
}
