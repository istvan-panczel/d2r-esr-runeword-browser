import { describe, it, expect } from 'vitest';
import { extractRecipeRowBonuses, recipeIngredientLines, recipeNameCell, socketableBonusCategories } from './recipeRowBonuses';

/** A recipe row of the ESR 3.4 grid: the given cells after the name cell. */
function rowFrom(cells: string, attributes = 'data-runes="I Rune"'): Element {
  const doc = new DOMParser().parseFromString(
    `<div class="dg"><div class="dg-r recipeRow" ${attributes}><div class="dg-c k"><div><span class="gold rw-name">Stone</span><br>(2 Socket)<br>Req Lvl: 4</div></div>${cells}</div></div>`,
    'text/html'
  );
  const row = doc.querySelector('.recipeRow');
  if (!row) throw new Error('no row');
  return row;
}

const bonusesCell = (content: string): string => `<div class="dg-c w" data-label="Bonuses"><div class="s">${content}</div></div>`;
const socketableCell = (sets: string): string => `<div class="dg-c w" data-label="Socketable Bonuses"><div class="rws">${sets}</div></div>`;
const set = (label: string, lines: readonly string[]): string =>
  `<div class="rws-set">${label ? `<div class="rws-label">${label}</div>` : ''}${lines.map((line) => `<div class="s">${line}</div>`).join('')}</div>`;
const texts = (affixes: readonly { rawText: string }[]): string[] => affixes.map((affix) => affix.rawText);

describe('recipeNameCell', () => {
  it("returns the row's own cell around the name", () => {
    const cell = recipeNameCell(rowFrom(''));
    expect(cell?.className).toBe('dg-c k');
    expect(cell?.textContent).toContain('(2 Socket)');
  });

  it('returns null for a row without a name', () => {
    const doc = new DOMParser().parseFromString('<div class="dg-r recipeRow"><div class="dg-c k">(2 Socket)</div></div>', 'text/html');
    const row = doc.querySelector('.recipeRow');
    expect(row && recipeNameCell(row)).toBeNull();
  });
});

describe('recipeIngredientLines', () => {
  const gemsCell =
    '<div class="dg-c ingredients" data-label="Gems"><div class="gold">Jewel<br><FONT COLOR="RED">Perfect Ruby</FONT><br>Perfect Diamond</div></div>';

  it('splits the data-runes list', () => {
    expect(recipeIngredientLines(rowFrom(gemsCell, 'data-runes="Jewel|Perfect Sapphire|Perfect Ruby"'), 'Gems')).toEqual([
      'Jewel',
      'Perfect Sapphire',
      'Perfect Ruby',
    ]);
  });

  it('reads the lines of the labelled cell when the row has no list', () => {
    expect(recipeIngredientLines(rowFrom(gemsCell, ''), 'Gems')).toEqual(['Jewel', 'Perfect Ruby', 'Perfect Diamond']);
    expect(recipeIngredientLines(rowFrom(gemsCell, 'data-runes=""'), 'Gems')).toEqual(['Jewel', 'Perfect Ruby', 'Perfect Diamond']);
  });

  it('returns nothing for a row with neither', () => {
    expect(recipeIngredientLines(rowFrom(gemsCell, ''), 'Runes')).toEqual([]);
  });
});

describe('extractRecipeRowBonuses', () => {
  it('normalizes whitespace in the bonuses', () => {
    const row = rowFrom(bonusesCell('+2% Enhanced Maximum Damage (Based on\n                                Character Level) <br>'));
    const { affixes } = extractRecipeRowBonuses(row, ['Weapon']);

    expect(affixes).toHaveLength(1);
    expect(affixes[0].rawText).toBe('+2% Enhanced Maximum Damage (Based on Character Level)');
    // Note: +2 becomes # (the + is part of the number pattern)
    expect(affixes[0].pattern).toBe('#% Enhanced Maximum Damage (Based on Character Level)');
  });

  it('puts the bonuses into the columns of the socketable bonus groups, and leaves the others empty', () => {
    const row = rowFrom(
      bonusesCell('+100 Defense <br>+30 to Strength ') +
        socketableCell(
          set('<span>Helm</span> / <span>Boots</span>', ['+30 Defense']) + set('<span>Gloves</span>', ['+15% Enhanced Damage'])
        )
    );
    const { affixes, columnAffixes, socketableBonuses } = extractRecipeRowBonuses(row, ['Helm', 'Boots', 'Gloves']);

    expect(texts(affixes)).toEqual(['+100 Defense', '+30 to Strength']);
    expect(texts(columnAffixes.weaponsGloves)).toEqual(['+100 Defense', '+30 to Strength']);
    expect(texts(columnAffixes.helmsBoots)).toEqual(['+100 Defense', '+30 to Strength']);
    expect(columnAffixes.armorShieldsBelts).toEqual([]);
    expect(socketableBonuses.map((group) => [group.label, texts(group.affixes)])).toEqual([
      ['Helm / Boots', ['+30 Defense']],
      ['Gloves', ['+15% Enhanced Damage']],
    ]);
  });

  it('uses the allowed items for a row whose one group has no label', () => {
    const row = rowFrom(bonusesCell('+50 Defense') + socketableCell(set('', ['+1 to All Skills'])));
    const { columnAffixes, socketableBonuses } = extractRecipeRowBonuses(row, ['Body Armor']);

    expect(columnAffixes.weaponsGloves).toEqual([]);
    expect(columnAffixes.helmsBoots).toEqual([]);
    expect(texts(columnAffixes.armorShieldsBelts)).toEqual(['+50 Defense']);
    expect(socketableBonuses).toHaveLength(1);
    expect(socketableBonuses[0].label).toBe('');
  });

  it('keeps the random pools apart from the bonuses, in the same columns', () => {
    const row = rowFrom(
      bonusesCell(
        '+1 to All Skills<br><br><FONT COLOR="WHITE">1-2 of the following:</FONT><br>+(20 to 30) Defense <br>All Resists +(5 to 7) '
      ) + socketableCell(set('<span>Helm</span>', ['+30 Defense']))
    );
    const { affixes, columnBonusPools } = extractRecipeRowBonuses(row, ['Helm']);

    expect(texts(affixes)).toEqual(['+1 to All Skills']);
    expect(columnBonusPools.weaponsGloves).toEqual([]);
    expect(columnBonusPools.helmsBoots.map((pool) => [pool.label, texts(pool.affixes)])).toEqual([
      ['1-2 of the following:', ['+(20 to 30) Defense', 'All Resists +(5 to 7)']],
    ]);
  });

  it('reads a row without the two cells as a recipe without bonuses', () => {
    const { affixes, columnAffixes, columnBonusPools, socketableBonuses } = extractRecipeRowBonuses(rowFrom(''), ['Helm']);
    expect(affixes).toEqual([]);
    expect(columnAffixes).toEqual({ weaponsGloves: [], helmsBoots: [], armorShieldsBelts: [] });
    expect(columnBonusPools).toEqual({ weaponsGloves: [], helmsBoots: [], armorShieldsBelts: [] });
    expect(socketableBonuses).toEqual([]);
  });

  it('finds the cells by their label, in any order', () => {
    const row = rowFrom(socketableCell(set('<span>Gloves</span>', ['+15% Enhanced Damage'])) + bonusesCell('+100 Defense'));
    const { affixes, socketableBonuses } = extractRecipeRowBonuses(row, ['Gloves']);
    expect(texts(affixes)).toEqual(['+100 Defense']);
    expect(socketableBonuses.map((group) => texts(group.affixes))).toEqual([['+15% Enhanced Damage']]);
  });
});

describe('socketableBonusCategories', () => {
  it('falls back to all three categories when neither the groups nor the allowed items name a known one', () => {
    expect([...socketableBonusCategories([], ['Unheard Of'])].sort()).toEqual(['armorShieldsBelts', 'helmsBoots', 'weaponsGloves']);
  });
});
