import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  extractName,
  extractSockets,
  extractSocketRange,
  extractIngredients,
  classifyIngredients,
  extractAllowedItems,
  parseRunewordsHtml,
  calculateReqLevel,
  isLodRuneword,
  runewordIsLod,
  calculateTierPointTotals,
  type RuneReqLevelLookup,
  type RunePointsLookup,
  type RunePriorityLookup,
  type GemReqLevelLookup,
} from './runewordsParser';
import { parseEsrRunesHtml } from './esrRunesParser';
import { parseLodRunesHtml } from './lodRunesParser';
import { parseKanjiRunesHtml } from './kanjiRunesParser';
import { DEFAULT_ESR_RUNE_POINTS, DEFAULT_LOD_RUNE_POINTS } from '../constants/defaultRunePoints';

// Helper to create a DOM element from HTML string
function createElementFromHtml(html: string): Element {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const element = doc.body.firstElementChild?.firstElementChild;
  if (!element) throw new Error('no element');
  return element;
}

/** A name cell of the ESR 3.4 recipe grid. */
const nameCell = (content: string): Element => createElementFromHtml(`<div class="dg-c k"><div>${content}</div></div>`);

/** A recipe row with the given `data-runes` list (null: no attribute) and "Runes" cell content. */
function recipeRow(dataRunes: string | null, runesCell: string): Element {
  const attribute = dataRunes === null ? '' : ` data-runes="${dataRunes}"`;
  return createElementFromHtml(
    `<div class="dg-r recipeRow"${attribute} data-itypes="weap" data-etypes="">` +
      '<div class="dg-c k"><div><span class="gold rw-name">Test</span><br>(2 Socket)<br>Req Lvl: 4</div></div>' +
      `<div class="dg-c ingredients" data-label="Runes"><div class="gold">${runesCell}</div></div>` +
      '</div>'
  );
}

describe('extractName', () => {
  it('should extract runeword name from cell', () => {
    const cell = nameCell('<span class="gold rw-name">Stone</span><br>(2 Socket)<br>Req Lvl: 4');
    expect(extractName(cell)).toBe('Stone');
  });

  it('should return empty string for cell without name', () => {
    expect(extractName(nameCell(''))).toBe('');
    expect(extractName(nameCell('<span class="gold">Stone</span><br>(2 Socket)'))).toBe('');
  });

  it('should find the name from the row and collapse whitespace in it', () => {
    const row = recipeRow('I Rune', '<FONT COLOR="WHITE">I Rune</FONT>');
    expect(extractName(row)).toBe('Test');
    expect(extractName(nameCell('<span class="rw-name">Storm, Earth\n   and Fire</span>'))).toBe('Storm, Earth and Fire');
  });
});

describe('extractSockets', () => {
  it('should extract socket count from cell', () => {
    const cell = nameCell('<span class="gold rw-name">Stone</span><br>(2 Socket)<br>Req Lvl: 4');
    expect(extractSockets(cell)).toBe(2);
  });

  it('should handle single socket', () => {
    expect(extractSockets(nameCell('(1 Socket)'))).toBe(1);
  });

  it('should handle multi-digit socket counts', () => {
    expect(extractSockets(nameCell('(6 Socket)'))).toBe(6);
  });

  it('should return 0 if no socket count found', () => {
    expect(extractSockets(nameCell('No sockets here'))).toBe(0);
  });

  it('should return the minimum of a socket range', () => {
    const cell = nameCell('<span class="gold rw-name">Void</span><br>(2-3 Socket)<br>Req Lvl: 60');
    expect(extractSockets(cell)).toBe(2);
  });
});

describe('extractSocketRange', () => {
  it('should return only sockets for a fixed socket count', () => {
    const cell = nameCell('<span class="gold rw-name">Stone</span><br>(2 Socket)<br>Req Lvl: 4');
    expect(extractSocketRange(cell)).toEqual({ sockets: 2 });
  });

  it('should return sockets and socketsMax for a range', () => {
    const cell = nameCell('<span class="gold rw-name">Moonlight</span><br>(3-6 Socket)<br>Req Lvl: 60');
    expect(extractSocketRange(cell)).toEqual({ sockets: 3, socketsMax: 6 });
  });

  it('should handle wide ranges', () => {
    expect(extractSocketRange(nameCell('(2-6 Socket)'))).toEqual({ sockets: 2, socketsMax: 6 });
  });

  it('should tolerate whitespace around the range separator', () => {
    expect(extractSocketRange(nameCell('(3 - 6 Socket)'))).toEqual({ sockets: 3, socketsMax: 6 });
  });

  it('should omit socketsMax when the range bounds are equal', () => {
    expect(extractSocketRange(nameCell('(4-4 Socket)'))).toEqual({ sockets: 4 });
  });

  it('should return 0 sockets when no socket count is found', () => {
    expect(extractSocketRange(nameCell('No sockets here'))).toEqual({ sockets: 0 });
  });
});

describe('extractIngredients: runes', () => {
  it('should extract single rune', () => {
    const row = recipeRow('I Rune', '<FONT COLOR="WHITE">I Rune</FONT>');
    expect(extractIngredients(row).runes).toEqual(['I Rune']);
  });

  it('should extract multiple runes', () => {
    const row = recipeRow('I Rune|Shi Rune', '<FONT COLOR="WHITE">I Rune</FONT><br><FONT COLOR="WHITE">Shi Rune</FONT>');
    expect(extractIngredients(row).runes).toEqual(['I Rune', 'Shi Rune']);
  });

  it('should handle mixed color runes', () => {
    const row = recipeRow(
      'Hi Rune|Ko Rune|U Rune',
      '<FONT COLOR="GREEN">Hi Rune</FONT><br><FONT COLOR="YELLOW">Ko Rune</FONT><br><FONT COLOR="WHITE">U Rune</FONT>'
    );
    expect(extractIngredients(row).runes).toEqual(['Hi Rune', 'Ko Rune', 'U Rune']);
  });

  it('should read LoD runes, which the cell prints as plain text without a font', () => {
    const row = recipeRow('Jah Rune|Ith Rune|Ber Rune', 'Jah Rune<br>Ith Rune<br>Ber Rune');
    expect(extractIngredients(row).runes).toEqual(['Jah Rune', 'Ith Rune', 'Ber Rune']);
  });

  it('should take the data-runes list over the cell and trim its entries', () => {
    const row = recipeRow(' I Rune | Shi  Rune ||', '<FONT COLOR="WHITE">Ka Rune</FONT>');
    expect(extractIngredients(row).runes).toEqual(['I Rune', 'Shi Rune']);
  });

  it('should fall back to the lines of the "Runes" cell for a row without data-runes', () => {
    const coloured = recipeRow(null, '<FONT COLOR="WHITE">I Rune</FONT><br>\n<FONT COLOR="WHITE">Shi Rune</FONT><br>');
    expect(extractIngredients(coloured).runes).toEqual(['I Rune', 'Shi Rune']);
    const plain = recipeRow('', 'Jah Rune<br>Ith\n   Rune<br>Ber Rune');
    expect(extractIngredients(plain).runes).toEqual(['Jah Rune', 'Ith Rune', 'Ber Rune']);
  });

  it('should return empty array for a row without runes', () => {
    expect(extractIngredients(recipeRow(null, 'No runes')).runes).toEqual([]);
    expect(extractIngredients(createElementFromHtml('<div class="dg-r recipeRow"></div>')).runes).toEqual([]);
  });
});

describe('extractIngredients', () => {
  it('should extract runes only when no gems present', () => {
    const result = extractIngredients(
      recipeRow('I Rune|Shi Rune', '<FONT COLOR="WHITE">I Rune</FONT><br><FONT COLOR="WHITE">Shi Rune</FONT>')
    );
    expect(result.runes).toEqual(['I Rune', 'Shi Rune']);
    expect(result.gems).toEqual([]);
    expect(result.ingredients).toEqual(['I Rune', 'Shi Rune']);
  });

  it('should extract gems and runes in original order (Richesdotcom pattern)', () => {
    const result = extractIngredients(
      recipeRow(
        'Perfect Topaz|Ru Rune|Perfect Topaz',
        '<FONT COLOR="YELLOW">Perfect Topaz</FONT><br><FONT COLOR="ORANGE">Ru Rune</FONT><br><FONT COLOR="YELLOW">Perfect Topaz</FONT>'
      )
    );
    expect(result.runes).toEqual(['Ru Rune']);
    expect(result.gems).toEqual(['Perfect Topaz', 'Perfect Topaz']);
    expect(result.ingredients).toEqual(['Perfect Topaz', 'Ru Rune', 'Perfect Topaz']);
  });

  it('should return empty arrays for a row without ingredients', () => {
    const result = extractIngredients(recipeRow(null, 'No ingredients'));
    expect(result.runes).toEqual([]);
    expect(result.gems).toEqual([]);
    expect(result.ingredients).toEqual([]);
    expect(result.jewelInfo).toBeUndefined();
  });

  it('should extract jewel info from Kanji runeword ingredients', () => {
    const result = extractIngredients(
      recipeRow(
        '(0-3) Jewels|Moon Rune|Ko Rune|U Rune',
        '(0-3) Jewels<br><FONT COLOR="#EED68D">Moon Rune</FONT><br><FONT COLOR="YELLOW">Ko Rune</FONT><br><FONT COLOR="WHITE">U Rune</FONT>'
      )
    );
    expect(result.runes).toEqual(['Moon Rune', 'Ko Rune', 'U Rune']);
    expect(result.gems).toEqual([]);
    expect(result.ingredients).toEqual(['Moon Rune', 'Ko Rune', 'U Rune']);
    expect(result.jewelInfo).toBe('(0-3) Jewels');
  });

  it('should read the jewel info from the cell lines of a row without data-runes', () => {
    const result = extractIngredients(
      recipeRow(null, '<FONT COLOR="WHITE">(0-3)</FONT><FONT COLOR="BLUE"> Jewels</FONT><br><FONT COLOR="#EED68D">Moon Rune</FONT><br>')
    );
    expect(result.ingredients).toEqual(['Moon Rune']);
    expect(result.jewelInfo).toBe('(0-3) Jewels');
  });

  it('should count required "Jewel" lines (per-socket-count rows)', () => {
    const result = extractIngredients(
      recipeRow(
        'Jewel|Jewel|Moon Rune|Ko Rune|U Rune',
        'Jewel<br>Jewel<br><FONT COLOR="#EED68D">Moon Rune</FONT><br><FONT COLOR="YELLOW">Ko Rune</FONT><br><FONT COLOR="WHITE">U Rune</FONT>'
      )
    );
    expect(result.ingredients).toEqual(['Moon Rune', 'Ko Rune', 'U Rune']);
    expect(result.jewelInfo).toBe('(2) Jewels');
  });

  it('should use the singular for a single required jewel', () => {
    const row = recipeRow(
      'Jewel|Sun Rune|Ko Rune',
      'Jewel<br><FONT COLOR="#EED68D">Sun Rune</FONT><br><FONT COLOR="YELLOW">Ko Rune</FONT>'
    );
    expect(extractIngredients(row).jewelInfo).toBe('(1) Jewel');
  });

  it('should not extract jewel info from non-jewel runewords', () => {
    const result = extractIngredients(
      recipeRow('I Rune|Shi Rune', '<FONT COLOR="WHITE">I Rune</FONT><br><FONT COLOR="WHITE">Shi Rune</FONT>')
    );
    expect(result.jewelInfo).toBeUndefined();
  });
});

describe('classifyIngredients', () => {
  it('adds the required jewels to both ends of the optional range', () => {
    // An ESR 3.3 "(4-6 Socket)" Moonlight row: "(0-2) Jewels" + one "Jewel" line
    expect(classifyIngredients(['(0-2) Jewels', 'Jewel', 'Moon Rune', 'Ko Rune', 'U Rune']).jewelInfo).toBe('(1-3) Jewels');
    expect(classifyIngredients(['(0-1) Jewels', 'Jewel', 'Jewel', 'Moon Rune']).jewelInfo).toBe('(2-3) Jewels');
    expect(classifyIngredients(['Jewel', 'Jewel', 'Jewel', 'Moon Rune']).jewelInfo).toBe('(3) Jewels');
  });

  it('reads a single optional count and ignores lines that are neither a rune, a gem nor a jewel line', () => {
    const result = classifyIngredients(['(2) Jewels', 'Moon Rune', 'Something Else', 'Jewelry', 'Perfect Ruby']);
    expect(result).toEqual({
      runes: ['Moon Rune'],
      gems: ['Perfect Ruby'],
      ingredients: ['Moon Rune', 'Perfect Ruby'],
      jewelInfo: '(2) Jewels',
    });
  });
});

describe('extractAllowedItems', () => {
  const allowedCell = (content: string): Element =>
    createElementFromHtml(`<div class="dg-c" data-label="Allowed Items"><div>${content}</div></div>`);

  it('should extract single item type', () => {
    expect(extractAllowedItems(allowedCell('Weapon'))).toEqual({ allowedItems: ['Weapon'], excludedItems: [] });
  });

  it('should extract multiple item types', () => {
    expect(extractAllowedItems(allowedCell('Body Armor<br>Any Shield'))).toEqual({
      allowedItems: ['Body Armor', 'Any Shield'],
      excludedItems: [],
    });
  });

  it('should filter empty strings', () => {
    expect(extractAllowedItems(allowedCell('Weapon<br><br>Missile<br>'))).toEqual({
      allowedItems: ['Weapon', 'Missile'],
      excludedItems: [],
    });
  });

  it('should strip tags around the item types', () => {
    expect(extractAllowedItems(allowedCell('<font size="-1">Helm<br><span>Gloves</span><br></font>'))).toEqual({
      allowedItems: ['Helm', 'Gloves'],
      excludedItems: [],
    });
  });

  it('should extract excluded items', () => {
    expect(extractAllowedItems(allowedCell('Staff<br><br>Excluded:<br>Orb<br>Sorceress Mana Blade'))).toEqual({
      allowedItems: ['Staff'],
      excludedItems: ['Orb', 'Sorceress Mana Blade'],
    });
  });

  it('should handle excluded with multiple allowed items', () => {
    expect(extractAllowedItems(allowedCell('2H Swing Weapon<br><br>Excluded:<br>Hammer<br>Polearm<br>Spear<br>'))).toEqual({
      allowedItems: ['2H Swing Weapon'],
      excludedItems: ['Hammer', 'Polearm', 'Spear'],
    });
  });

  it('should collapse internal whitespace in item names split across lines', () => {
    expect(
      extractAllowedItems(allowedCell('Staff<br><br>Excluded:<br>Orb<br>Sorceress Mana\n                            Blade<br>'))
    ).toEqual({
      allowedItems: ['Staff'],
      excludedItems: ['Orb', 'Sorceress Mana Blade'],
    });
  });

  it('should read one item type per block as well', () => {
    expect(extractAllowedItems(allowedCell('<div>Staff</div><div>Excluded:</div><div>Orb</div>'))).toEqual({
      allowedItems: ['Staff'],
      excludedItems: ['Orb'],
    });
  });
});

describe('calculateReqLevel', () => {
  it('should return 0 for empty runes array', () => {
    const lookup: RuneReqLevelLookup = new Map();
    expect(calculateReqLevel([], lookup)).toBe(0);
  });

  it('should return 0 for runes not in lookup', () => {
    const lookup: RuneReqLevelLookup = new Map();
    expect(calculateReqLevel(['Unknown Rune'], lookup)).toBe(0);
  });

  it('should return the reqLevel for a single rune', () => {
    const lookup: RuneReqLevelLookup = new Map([['I Rune', 2]]);
    expect(calculateReqLevel(['I Rune'], lookup)).toBe(2);
  });

  it('should return the max reqLevel from multiple runes', () => {
    const lookup: RuneReqLevelLookup = new Map([
      ['I Rune', 2],
      ['Shi Rune', 4],
      ['Chi Rune', 6],
    ]);
    expect(calculateReqLevel(['I Rune', 'Shi Rune', 'Chi Rune'], lookup)).toBe(6);
  });

  it('should handle mix of known and unknown runes', () => {
    const lookup: RuneReqLevelLookup = new Map([
      ['I Rune', 2],
      ['Chi Rune', 6],
    ]);
    expect(calculateReqLevel(['I Rune', 'Unknown Rune', 'Chi Rune'], lookup)).toBe(6);
  });

  it('should return max when first rune has highest level', () => {
    const lookup: RuneReqLevelLookup = new Map([
      ['El Rune', 11],
      ['Zod Rune', 69],
    ]);
    expect(calculateReqLevel(['Zod Rune', 'El Rune'], lookup)).toBe(69);
  });

  it('should consider gem reqLevel when provided', () => {
    const runeReqLevel: RuneReqLevelLookup = new Map([['Ru Rune', 10]]);
    const gemReqLevel: GemReqLevelLookup = new Map([['Perfect Topaz', 25]]);
    expect(calculateReqLevel(['Ru Rune'], runeReqLevel, ['Perfect Topaz', 'Perfect Topaz'], gemReqLevel)).toBe(25);
  });

  it('should return rune reqLevel when it is higher than gem reqLevel', () => {
    const runeReqLevel: RuneReqLevelLookup = new Map([['Ru Rune', 50]]);
    const gemReqLevel: GemReqLevelLookup = new Map([['Perfect Topaz', 25]]);
    expect(calculateReqLevel(['Ru Rune'], runeReqLevel, ['Perfect Topaz'], gemReqLevel)).toBe(50);
  });
});

describe('isLodRuneword', () => {
  it('should be false for ESR-only runes', () => {
    const lookup: RunePriorityLookup = new Map([
      ['esrRunes:I Rune', 100],
      ['esrRunes:Shi Rune', 100],
    ]);
    expect(isLodRuneword(['I Rune', 'Shi Rune'], lookup)).toBe(false);
  });

  it('should be false for Kanji-only runes', () => {
    const lookup: RunePriorityLookup = new Map([['kanjiRunes:Moon Rune', 800]]);
    expect(isLodRuneword(['Moon Rune'], lookup)).toBe(false);
  });

  it('should be true for LoD-exclusive runes', () => {
    // El and Zod only exist in LoD (no esrRunes or kanjiRunes keys)
    const lookup: RunePriorityLookup = new Map([
      ['lodRunes:El Rune', 901],
      ['lodRunes:Zod Rune', 933],
    ]);
    expect(isLodRuneword(['El Rune', 'Zod Rune'], lookup)).toBe(true);
  });

  it('should be false for shared rune (Ko) that exists in both ESR and LoD', () => {
    // Ko exists in both ESR and LoD — not LoD-exclusive, so ESR classification
    const lookup: RunePriorityLookup = new Map([
      ['esrRunes:Ko Rune', 300],
      ['lodRunes:Ko Rune', 918],
    ]);
    expect(isLodRuneword(['Ko Rune'], lookup)).toBe(false);
  });

  it('should be true when at least one rune is LoD-exclusive', () => {
    // Zod is LoD-exclusive (no ESR or Kanji entry), Ko is shared
    const lookup: RunePriorityLookup = new Map([
      ['esrRunes:Ko Rune', 300],
      ['lodRunes:Ko Rune', 918],
      ['lodRunes:Zod Rune', 933],
    ]);
    expect(isLodRuneword(['Ko Rune', 'Zod Rune'], lookup)).toBe(true);
  });

  it('should be false for ESR + Kanji mix', () => {
    const lookup: RunePriorityLookup = new Map([
      ['esrRunes:Ko Rune', 300],
      ['kanjiRunes:Moon Rune', 800],
    ]);
    expect(isLodRuneword(['Ko Rune', 'Moon Rune'], lookup)).toBe(false);
  });

  it('should be false for empty runes array', () => {
    expect(isLodRuneword([], new Map())).toBe(false);
  });

  it('should be false for unknown runes (not in lookup)', () => {
    expect(isLodRuneword(['Unknown Rune'], new Map())).toBe(false);
  });
});

describe('runewordIsLod', () => {
  it('should use the stored isLod flag', () => {
    expect(runewordIsLod({ isLod: true, sortKey: 69 })).toBe(true);
    expect(runewordIsLod({ isLod: false, sortKey: 10069 })).toBe(false);
  });

  it('should read the legacy LoD sort key from old cached rows without isLod', () => {
    expect(runewordIsLod({ sortKey: 10069 })).toBe(true);
    expect(runewordIsLod({ sortKey: 69 })).toBe(false);
    expect(runewordIsLod({})).toBe(false);
  });
});

describe('calculateTierPointTotals', () => {
  it('should return empty array for empty runes array', () => {
    const lookup: RunePointsLookup = new Map();
    expect(calculateTierPointTotals([], lookup)).toEqual([]);
  });

  it('should return empty array for runes not in lookup', () => {
    const lookup: RunePointsLookup = new Map();
    expect(calculateTierPointTotals(['Unknown Rune'], lookup)).toEqual([]);
  });

  it('should calculate points for a single ESR rune', () => {
    const lookup: RunePointsLookup = new Map([['I Rune', { points: 1, tier: 1, category: 'esrRunes' }]]);
    const result = calculateTierPointTotals(['I Rune'], lookup);
    expect(result).toEqual([{ tier: 1, category: 'esrRunes', totalPoints: 1 }]);
  });

  it('should calculate points for a single LoD rune', () => {
    const lookup: RunePointsLookup = new Map([['El Rune', { points: 1, tier: 1, category: 'lodRunes' }]]);
    const result = calculateTierPointTotals(['El Rune'], lookup);
    expect(result).toEqual([{ tier: 1, category: 'lodRunes', totalPoints: 1 }]);
  });

  it('should sum points for multiple runes in the same tier and category', () => {
    const lookup: RunePointsLookup = new Map([
      ['I Rune', { points: 1, tier: 1, category: 'esrRunes' }],
      ['Shi Rune', { points: 2, tier: 1, category: 'esrRunes' }],
    ]);
    const result = calculateTierPointTotals(['I Rune', 'Shi Rune'], lookup);
    expect(result).toEqual([{ tier: 1, category: 'esrRunes', totalPoints: 3 }]);
  });

  it('should separate points by tier within same category', () => {
    const lookup: RunePointsLookup = new Map([
      ['I Rune', { points: 1, tier: 1, category: 'esrRunes' }],
      ['Chi Rune', { points: 5, tier: 2, category: 'esrRunes' }],
    ]);
    const result = calculateTierPointTotals(['I Rune', 'Chi Rune'], lookup);
    expect(result).toEqual([
      { tier: 1, category: 'esrRunes', totalPoints: 1 },
      { tier: 2, category: 'esrRunes', totalPoints: 5 },
    ]);
  });

  it('should separate points by category', () => {
    const lookup: RunePointsLookup = new Map([
      ['I Rune', { points: 1, tier: 1, category: 'esrRunes' }],
      ['El Rune', { points: 1, tier: 1, category: 'lodRunes' }],
    ]);
    const result = calculateTierPointTotals(['I Rune', 'El Rune'], lookup);
    // Should be sorted by category (esrRunes before lodRunes alphabetically)
    expect(result).toEqual([
      { tier: 1, category: 'esrRunes', totalPoints: 1 },
      { tier: 1, category: 'lodRunes', totalPoints: 1 },
    ]);
  });

  it('should handle mix of known and unknown runes', () => {
    const lookup: RunePointsLookup = new Map([['I Rune', { points: 1, tier: 1, category: 'esrRunes' }]]);
    const result = calculateTierPointTotals(['I Rune', 'Unknown Rune', 'Moon Rune'], lookup);
    // Unknown and Kanji runes are skipped
    expect(result).toEqual([{ tier: 1, category: 'esrRunes', totalPoints: 1 }]);
  });

  it('should sort results by category then tier', () => {
    const lookup: RunePointsLookup = new Map([
      ['Zod Rune', { points: 50, tier: 3, category: 'lodRunes' }],
      ['I Rune', { points: 1, tier: 1, category: 'esrRunes' }],
      ['El Rune', { points: 1, tier: 1, category: 'lodRunes' }],
      ['Chi Rune', { points: 5, tier: 2, category: 'esrRunes' }],
    ]);
    const result = calculateTierPointTotals(['Zod Rune', 'I Rune', 'El Rune', 'Chi Rune'], lookup);
    // esrRunes comes before lodRunes, then sorted by tier within each category
    expect(result).toEqual([
      { tier: 1, category: 'esrRunes', totalPoints: 1 },
      { tier: 2, category: 'esrRunes', totalPoints: 5 },
      { tier: 1, category: 'lodRunes', totalPoints: 1 },
      { tier: 3, category: 'lodRunes', totalPoints: 50 },
    ]);
  });

  it('should sum duplicate runes correctly', () => {
    const lookup: RunePointsLookup = new Map([['I Rune', { points: 1, tier: 1, category: 'esrRunes' }]]);
    // Runeword with same rune used multiple times
    const result = calculateTierPointTotals(['I Rune', 'I Rune', 'I Rune'], lookup);
    expect(result).toEqual([{ tier: 1, category: 'esrRunes', totalPoints: 3 }]);
  });
});

describe('parseRunewordsHtml integration', () => {
  const html = readFileSync(resolve(__dirname, '../../../../test-fixtures/runewords.htm'), 'utf-8');

  it('should parse all runeword rows (approximately 380-400)', () => {
    const runewords = parseRunewordsHtml(html);
    // 384 as of ESR 3.4 (409 in 3.2–3.3): the page folded the 25 per-socket-count jewel rows into their range rows
    expect(runewords.length).toBeGreaterThanOrEqual(380);
    expect(runewords.length).toBeLessThanOrEqual(400);
  });

  it('should parse Boar runeword correctly', () => {
    const runewords = parseRunewordsHtml(html);
    const boar = runewords.find((r) => r.name === 'Boar' && r.variant === 1);

    expect(boar).toBeDefined();
    expect(boar!.sockets).toBe(1);
    expect(boar!.runes).toEqual(['I Rune']);
    expect(boar!.allowedItems).toContain('Weapon');
    expect(boar!.excludedItems).toEqual([]);
    expect(boar!.affixes.length).toBeGreaterThan(0);
  });

  it('should parse Stone runeword correctly', () => {
    const runewords = parseRunewordsHtml(html);
    const stone = runewords.find((r) => r.name === 'Stone' && r.variant === 1);

    expect(stone).toBeDefined();
    expect(stone!.sockets).toBe(2);
    expect(stone!.runes).toEqual(['I Rune', 'Shi Rune']);
    expect(stone!.affixes.length).toBeGreaterThan(0);
  });

  it('should parse Airship runeword with correct runes', () => {
    const runewords = parseRunewordsHtml(html);
    const airship = runewords.find((r) => r.name === 'Airship' && r.variant === 1);

    expect(airship).toBeDefined();
    expect(airship!.runes).toEqual(['Hi Rune', 'Ko Rune', 'U Rune', 'Se Rune', 'N Rune']);
    expect(airship!.sockets).toBe(5);
  });

  it('should keep multi-variant runewords as separate entries', () => {
    const runewords = parseRunewordsHtml(html);
    const feminineVariants = runewords.filter((r) => r.name === 'Feminine');

    // Feminine has 3 variants
    expect(feminineVariants.length).toBe(3);
    expect(feminineVariants.map((v) => v.variant).sort()).toEqual([1, 2, 3]);

    // Each variant should have different allowed items
    const variant1 = feminineVariants.find((v) => v.variant === 1)!;
    const variant2 = feminineVariants.find((v) => v.variant === 2)!;
    const variant3 = feminineVariants.find((v) => v.variant === 3)!;

    expect(variant1.allowedItems).toContain('Staff');
    expect(variant1.excludedItems.length).toBeGreaterThan(0);
    expect(variant2.allowedItems).toContain('Missile Weapon');
    expect(variant3.allowedItems).toContain('Assassin 2H Katana');
  });

  it('should parse excluded items correctly', () => {
    const runewords = parseRunewordsHtml(html);
    const withExcluded = runewords.filter((r) => r.excludedItems.length > 0);

    // There should be several runewords with excluded items
    expect(withExcluded.length).toBeGreaterThan(0);

    // Check Feminine variant 1 specifically
    const feminine1 = runewords.find((r) => r.name === 'Feminine' && r.variant === 1)!;
    expect(feminine1.excludedItems).toContain('Orb');
    expect(feminine1.excludedItems).toContain('Sorceress Mana Blade');
  });

  it('should have normalized whitespace in affixes', () => {
    const runewords = parseRunewordsHtml(html);

    // Check that no affixes contain newlines or excessive spaces
    for (const runeword of runewords.slice(0, 50)) {
      for (const affix of runeword.affixes) {
        expect(affix.rawText).not.toMatch(/\n/);
        expect(affix.rawText).not.toMatch(/\s{2,}/);
        expect(affix.pattern).not.toMatch(/\n/);
        expect(affix.pattern).not.toMatch(/\s{2,}/);
      }
    }
  });

  it('should parse affixes with correct value types', () => {
    const runewords = parseRunewordsHtml(html);
    const withAffixes = runewords.filter((r) => r.affixes.length > 0);

    expect(withAffixes.length).toBeGreaterThan(200);

    // Check some common affix patterns
    for (const runeword of withAffixes.slice(0, 20)) {
      for (const affix of runeword.affixes) {
        if (affix.rawText.includes('%')) {
          expect(affix.valueType).toBe('percent');
        }
        if (affix.rawText.match(/\d+-\d+/)) {
          expect(affix.valueType).toBe('range');
        }
      }
    }
  });

  it('should not include rune bonuses in runeword affixes', () => {
    const runewords = parseRunewordsHtml(html);
    const boar = runewords.find((r) => r.name === 'Boar' && r.variant === 1);

    // Boar uses I Rune which gives +15% Enhanced Damage as rune bonus
    // The runeword itself should not include this as it's after the separator
    expect(boar).toBeDefined();
    const affixTexts = boar!.affixes.map((a) => a.rawText);

    // Check that runeword affixes are present
    expect(affixTexts.some((t) => t.includes('Minimum Damage') || t.includes('Maximum Damage'))).toBe(true);
  });

  it('should assign variant numbers to all runewords', () => {
    const runewords = parseRunewordsHtml(html);

    for (const runeword of runewords) {
      expect(runeword.variant).toBeGreaterThanOrEqual(1);
    }
  });

  it('should include excludedItems field on all runewords', () => {
    const runewords = parseRunewordsHtml(html);

    for (const runeword of runewords) {
      expect(Array.isArray(runeword.excludedItems)).toBe(true);
    }
  });

  it('should have valid socket counts', () => {
    const runewords = parseRunewordsHtml(html);

    for (const runeword of runewords) {
      expect(runeword.sockets).toBeGreaterThanOrEqual(1);
      expect(runeword.sockets).toBeLessThanOrEqual(6);
    }
  });

  it('should set socketsMax only for runewords shown with a socket range', () => {
    const runewords = parseRunewordsHtml(html);
    const withRange = runewords.filter((rw) => rw.socketsMax !== undefined);

    // Recipes accepting optional jewels are displayed as "(N-M Socket)" by the ESR site
    expect(withRange.length).toBeGreaterThan(0);
    for (const rw of withRange) {
      expect(rw.socketsMax, `${rw.name} v${String(rw.variant)}: socketsMax`).toBeGreaterThan(rw.sockets);
      expect(rw.socketsMax, `${rw.name} v${String(rw.variant)}: socketsMax`).toBeLessThanOrEqual(6);
      // Only jewel-accepting recipes have a range
      expect(rw.jewelInfo, `${rw.name} v${String(rw.variant)}: jewelInfo`).toBeDefined();
    }
  });

  it('should parse Moonlight with a socket range and optional jewels', () => {
    const runewords = parseRunewordsHtml(html);
    const moonlight = runewords.find((r) => r.name === 'Moonlight' && r.variant === 1);

    expect(moonlight).toBeDefined();
    // Base sockets = number of runes; the extra sockets come from the optional jewels
    expect(moonlight!.sockets).toBe(3);
    expect(moonlight!.ingredients).toEqual(['Moon Rune', 'Ko Rune', 'U Rune']);
    expect(moonlight!.socketsMax).toBe(6);
    expect(moonlight!.jewelInfo).toBe('(0-3) Jewels');
  });

  it('should list a jewel runeword once, with its whole socket range (ESR 3.4 dropped the per-jewel-count rows)', () => {
    const runewords = parseRunewordsHtml(html);

    // ESR 3.2–3.3 listed "(4-6 Socket)", "(5-6 Socket)" and "(6 Socket)" Moonlight rows below the range row
    expect(runewords.filter((r) => r.name === 'Moonlight').map((r) => [r.variant, r.sockets, r.socketsMax, r.jewelInfo])).toEqual([
      [1, 3, 6, '(0-3) Jewels'],
    ]);
    // Shinigami keeps one row per base (two-handed and other melee weapons), each with the whole range
    expect(runewords.filter((r) => r.name === 'Shinigami').map((r) => [r.variant, r.sockets, r.socketsMax, r.jewelInfo])).toEqual([
      [1, 2, 6, '(0-4) Jewels'],
      [2, 2, 6, '(0-4) Jewels'],
    ]);
  });

  it('should parse Void as a fixed 2-socket runeword (no optional jewel since ESR 3.2)', () => {
    const runewords = parseRunewordsHtml(html);
    const voidRw = runewords.find((r) => r.name === 'Void' && r.variant === 1);

    expect(voidRw).toBeDefined();
    expect(voidRw!.sockets).toBe(2);
    expect(voidRw!.socketsMax).toBeUndefined();
    expect(voidRw!.jewelInfo).toBeUndefined();
  });

  it('should not set socketsMax for fixed-socket runewords', () => {
    const runewords = parseRunewordsHtml(html);
    const stone = runewords.find((r) => r.name === 'Stone' && r.variant === 1);

    expect(stone).toBeDefined();
    expect(stone!.socketsMax).toBeUndefined();
    expect('socketsMax' in stone!).toBe(false);
  });

  it('should have all rune names ending with " Rune"', () => {
    const runewords = parseRunewordsHtml(html);

    for (const runeword of runewords) {
      for (const rune of runeword.runes) {
        expect(rune.endsWith(' Rune')).toBe(true);
      }
    }
  });

  it('should parse Call to Arms (LoD runeword) with 5 separate runes', () => {
    const runewords = parseRunewordsHtml(html);
    const callToArms = runewords.find((r) => r.name === 'Call to Arms');

    expect(callToArms).toBeDefined();
    expect(callToArms!.sockets).toBe(5);
    expect(callToArms!.runes).toHaveLength(5);
    expect(callToArms!.runes).toEqual(['Amn Rune', 'Ral Rune', 'Mal Rune', 'Ist Rune', 'Ohm Rune']);
  });

  it('should parse LoD runewords with plain text runes separated by br', () => {
    const runewords = parseRunewordsHtml(html);

    // Call to Arms is a LoD runeword with plain text runes separated by <br>
    const callToArms = runewords.find((r) => r.name === 'Call to Arms');

    expect(callToArms).toBeDefined();
    expect(callToArms!.runes.length).toBe(5);
    for (const rune of callToArms!.runes) {
      expect(rune.endsWith(' Rune')).toBe(true);
      expect(rune).not.toContain('<br>');
      expect(rune).not.toContain('\n');
    }
  });
});

describe('runeword category classification integration', () => {
  const runewordsHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/runewords.htm'), 'utf-8');
  const gemsHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/gems.htm'), 'utf-8');

  // Parse all rune types to build name sets and lookups
  const esrRunes = parseEsrRunesHtml(gemsHtml);
  const lodRunes = parseLodRunesHtml(gemsHtml);
  const kanjiRunes = parseKanjiRunesHtml(gemsHtml);

  const esrRuneNames = new Set(esrRunes.map((r) => r.name));
  const lodRuneNames = new Set(lodRunes.map((r) => r.name));
  const kanjiRuneNames = new Set(kanjiRunes.map((r) => r.name));

  // Build lookups same as dataSyncSaga does
  const runePointsLookup: RunePointsLookup = new Map();
  for (const rune of esrRunes) {
    const info =
      rune.points !== undefined
        ? { points: rune.points, tier: rune.tier, category: 'esrRunes' as const }
        : rune.name in DEFAULT_ESR_RUNE_POINTS
          ? { points: DEFAULT_ESR_RUNE_POINTS[rune.name], tier: rune.tier, category: 'esrRunes' as const }
          : null;
    if (info) {
      runePointsLookup.set(rune.name, info);
      runePointsLookup.set(`esrRunes:${rune.name}`, info);
    }
  }
  for (const rune of lodRunes) {
    const info =
      rune.points !== undefined
        ? { points: rune.points, tier: rune.tier, category: 'lodRunes' as const }
        : rune.name in DEFAULT_LOD_RUNE_POINTS
          ? { points: DEFAULT_LOD_RUNE_POINTS[rune.name], tier: rune.tier, category: 'lodRunes' as const }
          : null;
    if (info) {
      runePointsLookup.set(rune.name, info);
      runePointsLookup.set(`lodRunes:${rune.name}`, info);
    }
  }

  const runeReqLevelLookup: RuneReqLevelLookup = new Map();
  for (const rune of esrRunes) runeReqLevelLookup.set(rune.name, rune.reqLevel);
  for (const rune of lodRunes) runeReqLevelLookup.set(rune.name, rune.reqLevel);
  for (const rune of kanjiRunes) runeReqLevelLookup.set(rune.name, rune.reqLevel);

  const runePriorityLookup: RunePriorityLookup = new Map();
  for (const rune of esrRunes) {
    runePriorityLookup.set(rune.name, rune.tier * 100);
    runePriorityLookup.set(`esrRunes:${rune.name}`, rune.tier * 100);
  }
  for (const rune of kanjiRunes) {
    runePriorityLookup.set(rune.name, 800);
    runePriorityLookup.set(`kanjiRunes:${rune.name}`, 800);
  }
  for (const rune of lodRunes) {
    runePriorityLookup.set(rune.name, 900 + rune.order);
    runePriorityLookup.set(`lodRunes:${rune.name}`, 900 + rune.order);
  }

  const runewords = parseRunewordsHtml(runewordsHtml, runePointsLookup, runeReqLevelLookup, runePriorityLookup);

  it('should parse runewords with full lookups', () => {
    expect(runewords.length).toBeGreaterThanOrEqual(380);
  });

  it('should never mix LoD-exclusive runes with ESR runes in a single runeword', () => {
    for (const rw of runewords) {
      const hasEsrOnlyRune = rw.runes.some((r) => esrRuneNames.has(r) && !lodRuneNames.has(r));
      const hasLodExclusiveRune = rw.runes.some((r) => lodRuneNames.has(r) && !esrRuneNames.has(r) && !kanjiRuneNames.has(r));

      expect(
        hasEsrOnlyRune && hasLodExclusiveRune,
        `${rw.name} v${String(rw.variant)} mixes ESR-only and LoD-exclusive runes: ${rw.runes.join(', ')}`
      ).toBe(false);
    }
  });

  it('should never mix LoD-exclusive runes with Kanji runes in a single runeword', () => {
    for (const rw of runewords) {
      const hasKanjiRune = rw.runes.some((r) => kanjiRuneNames.has(r));
      const hasLodExclusiveRune = rw.runes.some((r) => lodRuneNames.has(r) && !esrRuneNames.has(r) && !kanjiRuneNames.has(r));

      expect(
        hasKanjiRune && hasLodExclusiveRune,
        `${rw.name} v${String(rw.variant)} mixes Kanji and LoD-exclusive runes: ${rw.runes.join(', ')}`
      ).toBe(false);
    }
  });

  it('should classify LoD runewords (isLod) only when they have LoD-exclusive runes', () => {
    for (const rw of runewords) {
      const hasLodExclusiveRune = rw.runes.some((r) => lodRuneNames.has(r) && !esrRuneNames.has(r) && !kanjiRuneNames.has(r));

      expect(
        rw.isLod,
        `${rw.name} v${String(rw.variant)} isLod=${String(rw.isLod)} but hasLodExclusiveRune=${String(hasLodExclusiveRune)}`
      ).toBe(hasLodExclusiveRune);
    }
  });

  it('takes the required level the page prints over the rune lookup (the lookup reads Ko as the LoD rune)', () => {
    // Fortune: Ko U U N; ESR Ko is level 27, LoD Ko 39. The page says "Req Lvl: 27"
    const fortune = runewords.find((r) => r.name === 'Fortune' && r.variant === 1);
    expect(fortune?.reqLevel).toBe(27);
    expect(fortune?.sortKey).toBe(27);
  });

  it('should classify Gold Scarab (Ko, Metal, Mu, Shi) as ESR, not LoD', () => {
    const goldScarab = runewords.find((r) => r.name === 'Gold Scarab');
    expect(goldScarab).toBeDefined();
    expect(goldScarab!.isLod).toBe(false);
  });

  it('should classify Call to Arms as LoD', () => {
    const cta = runewords.find((r) => r.name === 'Call to Arms');
    expect(cta).toBeDefined();
    expect(cta!.isLod).toBe(true);
    expect(cta!.sortKey).toBe(cta!.reqLevel);
  });

  it('should have consistent tierPointTotals categories with the isLod classification', () => {
    for (const rw of runewords) {
      for (const tpt of rw.tierPointTotals) {
        if (rw.isLod) {
          expect(tpt.category, `LoD runeword ${rw.name} v${String(rw.variant)} has non-LoD tier points`).toBe('lodRunes');
        } else {
          expect(tpt.category, `ESR runeword ${rw.name} v${String(rw.variant)} has LoD tier points`).not.toBe('lodRunes');
        }
      }
    }
  });

  it('should have every rune in a runeword be recognized as ESR, LoD, or Kanji', () => {
    for (const rw of runewords) {
      for (const rune of rw.runes) {
        const isKnown = esrRuneNames.has(rune) || lodRuneNames.has(rune) || kanjiRuneNames.has(rune);
        expect(isKnown, `${rw.name} v${String(rw.variant)} has unknown rune: ${rune}`).toBe(true);
      }
    }
  });
});

describe('hard-wrapped runeword affixes (fixture)', () => {
  const runewords = parseRunewordsHtml(readFileSync(resolve(__dirname, '../../../../test-fixtures/runewords.htm'), 'utf-8'));
  const find = (name: string, variant = 1) => {
    const rw = runewords.find((r) => r.name === name && r.variant === variant);
    if (!rw) throw new Error(`${name} v${String(variant)} not found in fixture`);
    return rw;
  };

  it('Obsession: the 3-line orange affix is a single affix', () => {
    const affixes = find('Obsession').affixes.map((a) => a.rawText);
    // ESR 3.4 wording ("12% of the aimed"; 3.3 had "12% the aimed")
    expect(affixes[0]).toBe(
      "Each cast lowers 12% of the aimed target's and surrounding enemies elemental, magic, and physical resists, but you lose 4% total resists for 1 second. Maximum stacks: 25"
    );
    expect(affixes[1]).toBe('25% Chance to Cast Level 60 Elemental Surge when you Kill an Enemy');
  });

  it('Mosaic: upstream line order is reversed, so the two lines are left as they are', () => {
    const affixes = find('Mosaic').affixes.map((a) => a.rawText);
    expect(affixes).toContain('have a 25% chance to release twice on discharge.');
    expect(affixes).toContain('Fists of Fire, Claws of Thunder and Blades of Ice');
  });

  it('no affix should start with a lowercase letter, except the known upstream Mosaic quirk', () => {
    for (const rw of runewords) {
      for (const column of [rw.columnAffixes.weaponsGloves, rw.columnAffixes.helmsBoots, rw.columnAffixes.armorShieldsBelts]) {
        for (const { rawText } of column) {
          if (rw.name === 'Mosaic' && rawText.startsWith('have a 25% chance')) continue;
          expect(rawText, `${rw.name} v${String(rw.variant)}: "${rawText}"`).not.toMatch(/^[a-z]/);
        }
      }
    }
  });
});

describe('parseRunewordsHtml: Bonuses / Socketable Bonuses columns', () => {
  const runewords = parseRunewordsHtml(readFileSync(resolve(__dirname, '../../../../test-fixtures/runewords.htm'), 'utf-8'));
  const find = (name: string, variant = 1) => runewords.find((r) => r.name === name && r.variant === variant);
  const groupTexts = (name: string, variant = 1) =>
    find(name, variant)?.socketableBonuses?.map((group) => [group.label, group.affixes.map((affix) => affix.rawText)]);

  it('reads the required level the page prints when no lookups are given', () => {
    expect(find('Boar')?.reqLevel).toBe(2);
    expect(find('Stone')?.reqLevel).toBe(4);
    expect(find('Moonlight')?.reqLevel).toBe(60);
  });

  it('keeps the runeword bonuses in every column its bases use, and leaves the others empty', () => {
    const boar = find('Boar');
    const texts = [
      '+10 to Minimum Damage to Attacks',
      '+20 to Maximum Damage to Attacks',
      '+15% Chance of Crushing Blow',
      '+20 to Strength',
    ];
    expect(boar?.affixes.map((affix) => affix.rawText)).toEqual(texts);
    expect(boar?.columnAffixes.weaponsGloves.map((affix) => affix.rawText)).toEqual(texts);
    expect(boar?.columnAffixes.helmsBoots.map((affix) => affix.rawText)).toEqual(texts);
    expect(boar?.columnAffixes.armorShieldsBelts).toEqual([]);
  });

  it('keeps every group of the Bonuses column (Able: "Requirements -100%" after a blank line)', () => {
    expect(find('Able')?.affixes.at(-1)?.rawText).toBe('Requirements -100%');
  });

  it('stores the three socketable bonus groups of Stone', () => {
    expect(groupTexts('Stone')).toEqual([
      ['Any Shield / Body Armor / Belt', ['+30 Defense', '+5 to Mana after each Kill']],
      ['Helm / Boots', ['+30 Defense', '+5 to Mana after each Kill']],
      ['Gloves', ['+15% Enhanced Damage', '+5 to Mana after each Kill']],
    ]);
  });

  it('stores the Boar groups with their item types and exceptions', () => {
    expect(groupTexts('Boar')).toEqual([
      ['Weapon (except Orb, Staff, Wand) / Missile / Mythical Arcane Staff', ['+15% Enhanced Damage']],
      ['Staff / Wand / Orb', ['+30 Defense']],
    ]);
    expect(find('Boar')?.socketableBonuses?.map((group) => group.itemTypes)).toEqual([
      [
        { name: 'Weapon', except: ['Orb', 'Staff', 'Wand'] },
        { name: 'Missile', except: [] },
        { name: 'Mythical Arcane Staff', except: [] },
      ],
      [
        { name: 'Staff', except: [] },
        { name: 'Wand', except: [] },
        { name: 'Orb', except: [] },
      ],
    ]);
  });

  it('stores one unlabelled group when the bonuses apply to every allowed base (Moonlight)', () => {
    expect(groupTexts('Moonlight')).toEqual([
      [
        '',
        [
          '+1 to All Skills',
          '+75% Damage to Undead',
          '+75 to Attack Rating against Undead',
          '+15% to Magic Spell Damage',
          '+50 to Strength',
        ],
      ],
    ]);
  });

  it('gives every runeword at least one socketable bonus group', () => {
    for (const runeword of runewords) {
      expect(runeword.socketableBonuses?.length, `${runeword.name} #${String(runeword.variant)}`).toBeGreaterThan(0);
    }
  });
});

describe('parseRunewordsHtml: page markup', () => {
  const row = (name: string, extra: string): string =>
    '<div class="dg-r recipeRow" data-runes="I Rune|Shi Rune" data-itypes="helm" data-etypes="">' +
    `<div class="dg-c k"><div><span class="gold rw-name">${name}</span><br>(2 Socket)<br>Req Lvl: 4</div></div>` +
    '<div class="dg-c ingredients" data-label="Runes"><div class="gold"><FONT COLOR="WHITE">I Rune</FONT><br><FONT COLOR="WHITE">Shi Rune</FONT></div></div>' +
    `<div class="dg-c" data-label="Allowed Items"><div>Helm<br><br>Excluded:<br>Circlet</div></div>${extra}</div>`;
  const bonuses = '<div class="dg-c w" data-label="Bonuses"><div class="s">+100 Defense <br>+30 to Strength </div></div>';
  const socketable =
    '<div class="dg-c w" data-label="Socketable Bonuses"><div class="rws"><div class="rws-set"><div class="s">+30 Defense</div>' +
    '<div class="s">Fire Resist +40% <span class="rws-x">&times;2</span></div></div></div></div>';
  const page = (rows: string): string => `<main><div class="dg"><div class="dg-h"><div>Runeword</div></div>${rows}</div></main>`;

  it('parses a row into the stored shape', () => {
    expect(parseRunewordsHtml(page(row('Stone', bonuses + socketable)))).toEqual([
      {
        name: 'Stone',
        variant: 1,
        sockets: 2,
        reqLevel: 4,
        sortKey: 4,
        isLod: false,
        runes: ['I Rune', 'Shi Rune'],
        gems: [],
        ingredients: ['I Rune', 'Shi Rune'],
        allowedItems: ['Helm'],
        excludedItems: ['Circlet'],
        affixes: [expect.objectContaining({ rawText: '+100 Defense' }), expect.objectContaining({ rawText: '+30 to Strength' })],
        columnAffixes: {
          weaponsGloves: [],
          helmsBoots: [expect.objectContaining({ rawText: '+100 Defense' }), expect.objectContaining({ rawText: '+30 to Strength' })],
          armorShieldsBelts: [],
        },
        tierPointTotals: [],
        socketableBonuses: [
          {
            label: '',
            itemTypes: [],
            affixes: ['+30 Defense', 'Fire Resist +40%', 'Fire Resist +40%'].map(
              (rawText) => expect.objectContaining({ rawText }) as unknown
            ),
          },
        ],
      },
    ]);
  });

  it('numbers the rows of one name in page order and skips a row without a name', () => {
    const html = page(row('Stone', bonuses) + row('', bonuses) + row('Boar', bonuses) + row('Stone', bonuses));
    expect(parseRunewordsHtml(html).map((r) => `${r.name}:${String(r.variant)}`)).toEqual(['Stone:1', 'Boar:1', 'Stone:2']);
  });

  it('reads a row without bonus cells as a runeword without bonuses', () => {
    const [stone] = parseRunewordsHtml(page(row('Stone', '')));
    expect(stone.affixes).toEqual([]);
    expect(stone.socketableBonuses).toEqual([]);
    expect(stone.runes).toEqual(['I Rune', 'Shi Rune']);
  });

  it('finds nothing on the table markup the page had before ESR 3.4, or on a page without rows', () => {
    const table =
      '<table><tr class="recipeRow"><td><font color="#908858"><b>Stone</b></font><br><br>(2 Socket)</td>' +
      '<td class="ingredients"><FONT COLOR="WHITE">I Rune</FONT></td><td>Helm</td><td>+100 Defense</td><td>+30 Defense</td></tr></table>';
    expect(parseRunewordsHtml(table)).toEqual([]);
    expect(parseRunewordsHtml('<main><h1>Runewords</h1></main>')).toEqual([]);
    expect(parseRunewordsHtml('')).toEqual([]);
  });
});
