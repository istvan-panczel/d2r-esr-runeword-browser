import type { KanjiRune } from '@/core/db';
import { parseSocketableBlocks } from './shared/socketableBlocks';
import { isEsrTierColor } from './esrRunesParser';

/**
 * Checks if a name is a Kanji rune.
 * Kanji runes: end with " Rune" and have a name colored in something other than an ESR tier color.
 * The exact color is not matched because the site has changed it before (BLUE until ESR 3.12, #EED68D since 3.2).
 */
export function isKanjiRuneName(name: string, color: string | null): boolean {
  if (!name.endsWith(' Rune')) return false;
  if (!color) return false;
  return !isEsrTierColor(color);
}

export function parseKanjiRunesHtml(html: string): KanjiRune[] {
  const kanjiRunes: KanjiRune[] = [];

  for (const { name, color, reqLevel, bonuses } of parseSocketableBlocks(html)) {
    if (!isKanjiRuneName(name, color)) continue;

    kanjiRunes.push({
      name,
      reqLevel,
      bonuses,
    });
  }

  console.log(`Parsed ${String(kanjiRunes.length)} Kanji runes`);
  return kanjiRunes;
}
