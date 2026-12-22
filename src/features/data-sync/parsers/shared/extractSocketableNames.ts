import { normalizeRuneName } from './parserUtils';
import { parseSocketableBlocks } from './socketableBlocks';

export interface ExtractedSocketable {
  readonly name: string;
  readonly color: string | null;
  readonly isRune: boolean;
}

/**
 * Extracts all socketable names from the gems HTML.
 * This is used for completeness verification - ensuring no socketables are missed by parsers.
 *
 * Every socketable is one `.esr-gem` block (see `SocketableBlock`) whose name may sit in a coloured <font>:
 * - No colour → LoD rune
 * - Coloured → ESR or Kanji rune (see categorizeSocketables)
 * - Non-runes → gems or crystals
 */
export function extractAllSocketableNames(html: string): ExtractedSocketable[] {
  return parseSocketableBlocks(html).map((block): ExtractedSocketable => {
    // Normalize name to strip "(X points)" suffix if present
    const { name } = normalizeRuneName(block.name);
    return { name, color: block.color, isRune: name.endsWith(' Rune') };
  });
}

/**
 * Groups extracted socketables by their expected parser category.
 *
 * Deliberately uses page order instead of colors, so it stays an independent check of the
 * color-based parsers: gems.htm lists ESR runes, then the uncolored LoD runes, then Kanji runes.
 * A colored rune is therefore ESR before the first LoD rune and Kanji after it.
 */
export function categorizeSocketables(socketables: ExtractedSocketable[]): {
  lodRunes: string[];
  kanjiRunes: string[];
  esrRunes: string[];
  nonRunes: string[]; // gems and crystals
} {
  const lodRunes: string[] = [];
  const kanjiRunes: string[] = [];
  const esrRunes: string[] = [];
  const nonRunes: string[] = [];

  for (const { name, color, isRune } of socketables) {
    if (isRune) {
      if (color === null) {
        // No color = LoD rune
        lodRunes.push(name);
      } else if (lodRunes.length > 0) {
        // Colored rune after the LoD runes = Kanji rune
        kanjiRunes.push(name);
      } else {
        // Colored rune before the LoD runes = ESR rune
        esrRunes.push(name);
      }
    } else {
      // Non-runes are gems or crystals
      nonRunes.push(name);
    }
  }

  return { lodRunes, kanjiRunes, esrRunes, nonRunes };
}
