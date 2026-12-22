import { describe, it, expect } from 'vitest';
import { parseSocketableBlocks } from './socketableBlocks';
import { parseGemsHtml } from '../gemsParser';
import { parseEsrRunesHtml } from '../esrRunesParser';
import { parseLodRunesHtml } from '../lodRunesParser';
import { parseKanjiRunesHtml } from '../kanjiRunesParser';
import { parseCrystalsHtml } from '../crystalsParser';
import { categorizeSocketables, extractAllSocketableNames } from './extractSocketableNames';

const LABELS = [
  '<span>Weapon</span> (<span>except</span> <span>Orb</span>) / <span>Gloves</span>',
  '<span>Helm</span> / <span>Boots</span>',
  '<span>Any Shield</span> / <span>Body Armor</span> / <span>Belt</span>',
];

/** One socketable grid of gems.htm (ESR 3.4): the name as given (with or without a <font>), three bonus columns. */
function block(name: string, sub: string, columns: readonly string[]): string {
  return (
    '<div class="dg esr-gem" style="--cols:repeat(3,minmax(0,1fr))">' +
    `<h2 class="dg-t"><span class="esr-gem-name">${name}</span><span class="esr-sub">${sub}</span></h2>` +
    `<div class="dg-h">${LABELS.map((label) => `<div>${label}</div>`).join('')}</div>` +
    `<div class="dg-r">${columns.map((column, index) => `<div class="dg-c"><div class="lbl">${LABELS[index]}</div><div>${column}</div></div>`).join('')}</div>` +
    '</div>'
  );
}

const page = (...blocks: string[]): string => `<main><h1>Gems and Runes</h1>${blocks.join('\n')}</main>`;
const texts = (affixes: readonly { rawText: string }[]): string[] => affixes.map((affix) => affix.rawText);

const RUBY = block('<FONT COLOR="RED">Chipped Ruby</FONT>', 'Req Lvl: 1', [
  '+10% Damage <br>+3 to Strength <br>',
  '+5 Defense',
  '+3% Block',
]);
const DIAMOND = block('Chipped Diamond', 'Req Lvl: 1', ['+20 to Attack Rating', '+20 Defense', 'All Resists +5']);
const ESR_KO = block('<font color="yellow">Ko Rune</font>', 'Req Lvl: 27', ['+10 to Dexterity', '+10 to Dexterity', '+10 to Dexterity']);
const ESR_I = block('<FONT COLOR="WHITE">I Rune (1 points)</FONT>', 'Req Lvl: 2', ['+15% Enhanced Damage', '+30 Defense', '+30 Defense']);
const LOD_EL = block('El Rune', 'Req Lvl: 11', ['+50 to Attack Rating', '+15 Defense', '+15 Defense']);
const LOD_KO = block('Ko Rune', 'Req Lvl: 39', ['+10 to Dexterity', '+10 to Dexterity', '+10 to Dexterity']);
const KANJI = block('<FONT COLOR="#EED68D">Moon Rune</FONT>', 'Req Lvl: 60', ['+1 to All Skills', '+1 to All Skills', '+1 to All Skills']);
const CRYSTAL = block('<FONT COLOR="BLUE">Chipped Frozen Soul</FONT>', 'Req Lvl: 6', ['+5 Cold Damage', '+5 Defense', '']);

describe('parseSocketableBlocks', () => {
  it('reads the name, the uppercased font colour and the required level of a block', () => {
    const [ruby, ko] = parseSocketableBlocks(page(RUBY, ESR_KO));
    expect([ruby.name, ruby.color, ruby.reqLevel]).toEqual(['Chipped Ruby', 'RED', 1]);
    expect([ko.name, ko.color, ko.reqLevel]).toEqual(['Ko Rune', 'YELLOW', 27]);
  });

  it('reads a name without a font as uncoloured', () => {
    const [diamond, el] = parseSocketableBlocks(page(DIAMOND, LOD_EL));
    expect([diamond.name, diamond.color]).toEqual(['Chipped Diamond', null]);
    expect([el.name, el.color, el.reqLevel]).toEqual(['El Rune', null, 11]);
  });

  it('reads the three bonus columns in page order, without the item-type labels', () => {
    const [ruby] = parseSocketableBlocks(page(RUBY));
    expect(texts(ruby.bonuses.weaponsGloves)).toEqual(['+10% Damage', '+3 to Strength']);
    expect(texts(ruby.bonuses.helmsBoots)).toEqual(['+5 Defense']);
    expect(texts(ruby.bonuses.armorShieldsBelts)).toEqual(['+3% Block']);
  });

  it('reads an empty or missing column as no bonuses, and 0 for a missing level', () => {
    const [crystal] = parseSocketableBlocks(page(CRYSTAL));
    expect(crystal.bonuses.armorShieldsBelts).toEqual([]);
    const [bare] = parseSocketableBlocks(
      '<div class="esr-gem"><h2 class="dg-t"><span class="esr-gem-name">Chipped Skull</span></h2></div>'
    );
    expect(bare).toEqual({
      name: 'Chipped Skull',
      color: null,
      reqLevel: 0,
      bonuses: { weaponsGloves: [], helmsBoots: [], armorShieldsBelts: [] },
    });
  });

  it('skips a block without a name, and finds nothing on the table markup the page had before ESR 3.4', () => {
    expect(
      parseSocketableBlocks(page('<div class="dg esr-gem"><h2 class="dg-t"><span class="esr-sub">Req Lvl: 1</span></h2></div>', RUBY))
    ).toHaveLength(1);
    const table =
      '<table><tr><td colspan="3"><font color="GRAY"><b><font color="RED">Chipped Ruby</font></b><br>Req Lvl: 1</font></td></tr>' +
      '<tr><td>Weapons</td><td>Helms</td><td>Armor</td></tr><tr><td>+10% Damage</td><td>+5 Defense</td><td>+3% Block</td></tr></table>';
    expect(parseSocketableBlocks(table)).toEqual([]);
  });
});

describe('socketable parsers on the gems.htm markup', () => {
  const html = page(RUBY, DIAMOND, ESR_I, ESR_KO, LOD_EL, LOD_KO, KANJI, CRYSTAL);

  it('sorts every block into exactly one parser', () => {
    expect(parseGemsHtml(html).map((gem) => [gem.name, gem.color])).toEqual([
      ['Chipped Ruby', 'RED'],
      ['Chipped Diamond', ''],
    ]);
    expect(parseEsrRunesHtml(html).map((rune) => [rune.name, rune.order, rune.tier, rune.color, rune.points, rune.reqLevel])).toEqual([
      ['I Rune', 1, 1, 'WHITE', 1, 2],
      ['Ko Rune', 2, 3, 'YELLOW', undefined, 27],
    ]);
    expect(parseLodRunesHtml(html).map((rune) => [rune.name, rune.order, rune.reqLevel])).toEqual([
      ['El Rune', 1, 11],
      ['Ko Rune', 18, 39],
    ]);
    expect(parseKanjiRunesHtml(html).map((rune) => [rune.name, rune.reqLevel])).toEqual([['Moon Rune', 60]]);
    expect(parseCrystalsHtml(html).map((crystal) => [crystal.name, crystal.type, crystal.quality, crystal.color])).toEqual([
      ['Chipped Frozen Soul', 'Frozen Soul', 'Chipped', 'BLUE'],
    ]);
  });

  it('tells the two Ko Runes apart by the colour of the name', () => {
    expect(texts(parseEsrRunesHtml(html)[1].bonuses.weaponsGloves)).toEqual(['+10 to Dexterity']);
    expect(parseLodRunesHtml(html).find((rune) => rune.name === 'Ko Rune')?.reqLevel).toBe(39);
  });

  it('lists every name for the completeness check, by page order and colour', () => {
    const names = extractAllSocketableNames(html);
    expect(names).toHaveLength(8);
    expect(names[2]).toEqual({ name: 'I Rune', color: 'WHITE', isRune: true });
    expect(categorizeSocketables(names)).toEqual({
      esrRunes: ['I Rune', 'Ko Rune'],
      lodRunes: ['El Rune', 'Ko Rune'],
      kanjiRunes: ['Moon Rune'],
      nonRunes: ['Chipped Ruby', 'Chipped Diamond', 'Chipped Frozen Soul'],
    });
  });
});
