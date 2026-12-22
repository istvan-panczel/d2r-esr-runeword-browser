import type { Gem, GemType, GemQuality } from '@/core/db';
import { parseSocketableBlocks } from './shared/socketableBlocks';
import { GEM_TYPES, GEM_QUALITIES } from '../constants/constants.ts';

export function extractGemTypeAndQuality(name: string): { type: GemType; quality: GemQuality } | null {
  for (const gemType of GEM_TYPES) {
    if (name.includes(gemType)) {
      // Check for quality prefix
      for (const quality of GEM_QUALITIES) {
        if (quality === 'Standard') {
          // Standard has no prefix - it's just the gem type name
          if (name === gemType) {
            return { type: gemType, quality: 'Standard' };
          }
        } else if (name.startsWith(quality)) {
          return { type: gemType, quality };
        }
      }
    }
  }
  return null;
}

export function isGemName(name: string): boolean {
  return GEM_TYPES.some((type) => name.includes(type));
}

export function parseGemsHtml(html: string): Gem[] {
  const gems: Gem[] = [];

  for (const { name, color, reqLevel, bonuses } of parseSocketableBlocks(html)) {
    if (!isGemName(name)) continue;

    // Extract type and quality
    const typeQuality = extractGemTypeAndQuality(name);
    if (!typeQuality) continue;

    gems.push({
      name,
      type: typeQuality.type,
      quality: typeQuality.quality,
      // Diamonds are printed without a colour
      color: color ?? '',
      reqLevel,
      bonuses,
    });
  }

  console.log(`Parsed ${String(gems.length)} gems`);
  return gems;
}
