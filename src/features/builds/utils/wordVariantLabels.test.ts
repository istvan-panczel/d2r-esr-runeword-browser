import { describe, expect, it } from 'vitest';
import { jewelCountText, recipeText, socketCountText, wordVariantDetails, type WordVariant } from './wordVariantLabels';

const scarab = (sockets: number, socketsMax: number | undefined, jewelInfo: string): WordVariant => ({
  name: 'Gold Scarab',
  allowedItems: ['Body Armor'],
  sockets,
  ...(socketsMax !== undefined && { socketsMax }),
  ingredients: ['Ko Rune', 'Metal Rune', 'Mu Rune', 'Shi Rune'],
  jewelInfo,
});

const holy = (count: number, gem: string, allowedItems: readonly string[] = ['Weapon']): WordVariant => ({
  name: 'Holy',
  allowedItems,
  sockets: count,
  ingredients: Array.from({ length: count }, () => gem),
});

describe('socketCountText / recipeText / jewelCountText', () => {
  it('formats counts, ranges and recipes', () => {
    expect(socketCountText({ sockets: 1 })).toBe('1 socket');
    expect(socketCountText({ sockets: 6 })).toBe('6 sockets');
    expect(socketCountText({ sockets: 4, socketsMax: 6 })).toBe('4-6 sockets');
    expect(recipeText(['Ko Rune', 'Metal Rune'])).toBe('Ko Metal');
    expect(recipeText(['Chipped Diamond', 'Chipped Diamond', 'Chipped Diamond'])).toBe('Chipped Diamond ×3');
    expect(jewelCountText('(0-2) Jewels')).toBe('0-2 jewels');
    expect(jewelCountText('(1) Jewel')).toBe('1 jewel');
    expect(jewelCountText('Jewel')).toBe('jewel');
    expect(jewelCountText(undefined)).toBe('');
  });
});

describe('wordVariantDetails', () => {
  it('gives a single-variant name nothing', () => {
    const only: WordVariant = { name: 'Spirit', allowedItems: ['Sword'], sockets: 4, ingredients: ['Tal Rune'] };
    expect(wordVariantDetails([only], [only]).size).toBe(0);
  });

  it('keeps the allowed items alone when they tell the shown rows apart', () => {
    const helm = { ...holy(1, 'Diamond'), allowedItems: ['Helm'] };
    const weapon = holy(1, 'Diamond');
    const details = wordVariantDetails([weapon], [helm, weapon]);
    expect(details.get(weapon)).toBe('Weapon');
  });

  it('adds the socket count and the jewel count to Gold Scarab variants (same runes)', () => {
    const rows = [scarab(4, 6, '(0-2) Jewels'), scarab(5, 6, '(1-2) Jewels'), scarab(6, undefined, '(2) Jewels')];
    const details = wordVariantDetails(rows, rows);
    expect(rows.map((row) => details.get(row))).toEqual([
      'Body Armor · 4-6 sockets · 0-2 jewels',
      'Body Armor · 5-6 sockets · 1-2 jewels',
      'Body Armor · 6 sockets · 2 jewels',
    ]);
  });

  it('adds the socket count and the gem recipe to Holy variants', () => {
    const rows = [holy(3, 'Chipped Diamond'), holy(3, 'Perfect Diamond'), holy(4, 'Chipped Diamond')];
    const details = wordVariantDetails(rows, rows);
    expect(rows.map((row) => details.get(row))).toEqual([
      'Weapon · 3 sockets · Chipped Diamond ×3',
      'Weapon · 3 sockets · Perfect Diamond ×3',
      'Weapon · 4 sockets · Chipped Diamond ×4',
    ]);
  });

  it('only extends rows that share the label among the given rows', () => {
    const shown = holy(3, 'Diamond');
    const hidden = holy(4, 'Diamond');
    const details = wordVariantDetails([shown], [shown, hidden]);
    expect(details.get(shown)).toBe('Weapon');
  });
});
