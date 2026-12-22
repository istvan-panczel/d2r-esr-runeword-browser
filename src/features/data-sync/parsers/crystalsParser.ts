import type { Crystal, CrystalType, CrystalQuality } from '@/core/db';
import { parseSocketableBlocks } from './shared/socketableBlocks';
import { CRYSTAL_TYPES, CRYSTAL_QUALITIES } from '../constants/constants.ts';

/**
 * Checks if a name contains a crystal type.
 */
export function isCrystalName(name: string): boolean {
  return CRYSTAL_TYPES.some((type) => name.includes(type));
}

/**
 * Extracts crystal type and quality from a crystal name.
 */
export function extractCrystalTypeAndQuality(name: string): { type: CrystalType; quality: CrystalQuality } | null {
  for (const crystalType of CRYSTAL_TYPES) {
    if (name.includes(crystalType)) {
      // Check for quality prefix
      for (const quality of CRYSTAL_QUALITIES) {
        if (quality === 'Standard') {
          // Standard has no prefix - it's just the crystal type name
          if (name === crystalType) {
            return { type: crystalType, quality: 'Standard' };
          }
        } else if (name.startsWith(quality)) {
          return { type: crystalType, quality };
        }
      }
    }
  }
  return null;
}

export function parseCrystalsHtml(html: string): Crystal[] {
  const crystals: Crystal[] = [];

  for (const { name, color, reqLevel, bonuses } of parseSocketableBlocks(html)) {
    if (!isCrystalName(name)) continue;

    const typeQuality = extractCrystalTypeAndQuality(name);
    if (!typeQuality) continue;

    crystals.push({
      name,
      type: typeQuality.type,
      quality: typeQuality.quality,
      color: color ?? '',
      reqLevel,
      bonuses,
    });
  }

  console.log(`Parsed ${String(crystals.length)} crystals`);
  return crystals;
}
