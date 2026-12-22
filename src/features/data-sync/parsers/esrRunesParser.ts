import type { EsrRune } from '@/core/db';
import { normalizeRuneName } from './shared/parserUtils';
import { parseSocketableBlocks } from './shared/socketableBlocks';
import { isGemName } from './gemsParser';
import { isCrystalName } from './crystalsParser';
import { ESR_COLOR_TO_TIER } from '../constants/constants.ts';

/**
 * Checks if a color is one of the ESR rune tier colors (WHITE, RED, ..., PURPLE).
 * Colored runes in any other color are Kanji runes.
 */
export function isEsrTierColor(color: string): boolean {
  return Object.hasOwn(ESR_COLOR_TO_TIER, color.toUpperCase());
}

/**
 * Checks if a name is an ESR rune.
 * ESR runes: have a name colored in one of the ESR tier colors, end with " Rune",
 * and are not gems or crystals.
 * Note: Some rune names (like "Ko") exist in both ESR and LoD - the color distinguishes them.
 */
export function isEsrRuneName(name: string, color: string | null): boolean {
  if (!name.endsWith(' Rune')) return false;
  if (!color) return false;
  if (!isEsrTierColor(color)) return false; // Kanji runes use a non-tier color
  if (isGemName(name)) return false;
  if (isCrystalName(name)) return false;
  return true;
}

export function parseEsrRunesHtml(html: string): EsrRune[] {
  const esrRunes: EsrRune[] = [];
  let order = 0;

  for (const block of parseSocketableBlocks(html)) {
    // ESR runes must have a colored name
    const { color } = block;
    if (color === null) continue;

    // Normalize name to strip "(X points)" suffix if present
    const { name, points } = normalizeRuneName(block.name);
    if (!isEsrRuneName(name, color)) continue;

    order += 1;
    esrRunes.push({
      name,
      order,
      // Derive tier from color
      tier: ESR_COLOR_TO_TIER[color] ?? 1,
      color,
      reqLevel: block.reqLevel,
      points,
      bonuses: block.bonuses,
    });
  }

  console.log(`Parsed ${String(esrRunes.length)} ESR runes`);
  return esrRunes;
}
