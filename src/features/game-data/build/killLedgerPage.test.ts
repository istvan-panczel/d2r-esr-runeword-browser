import { describe, expect, it } from 'vitest';
import { parseKillLedgerPage } from './killLedgerPage.ts';

const row = (left: string, right: string) =>
  `<div class="dg-r"><div class="dg-c"><div><font size="-1">${left}</font></div></div><div class="dg-c"><div><font size="-1">${right}</font></div></div></div>`;
const grid = (title: string, rows: string) => `<div class="dg dg-legacy dg-2"><div class="dg-t"><font>${title}</font></div>${rows}</div>`;
const PAGE = `${grid(
  '<b>Kill Bonuses</b><br>',
  `
  ${row('<font>Kill Ledger</font><br>(At least 5000 kills)<br>Any Blemished Gem<br>', 'Kill Ledger<br>+10% to All Speeds<br>')}
  ${row('Kill Ledger<br>(At least 50000 kills)<br>Any Perfect Gem x2<br>', 'Kill Ledger<br>Increase Maximum Life +10%<br>Increase Maximum Mana +10%<br>')}`
)}
${grid(
  '<b>Boss Bonuses</b><br>You have 60 seconds to transmute your Kill Ledger after you kill the boss.',
  row(
    'Kill Ledger<br>2x Flawed Burning Sulphur<br>Perfect Topaz<br>Mephisto the Invincible just killed<br>',
    'Kill Ledger<br>Lightning Absorb +2%<br>'
  )
)}`;

describe('parseKillLedgerPage', () => {
  const page = parseKillLedgerPage(PAGE);

  it('reads the kill bonus rows', () => {
    expect(page.tiers).toEqual([
      { kills: 5000, ingredients: ['Any Blemished Gem'], bonus: ['+10% to All Speeds'] },
      { kills: 50000, ingredients: ['Any Perfect Gem x2'], bonus: ['Increase Maximum Life +10%', 'Increase Maximum Mana +10%'] },
    ]);
  });

  it('reads the boss bonus rows and the window', () => {
    expect(page.bosses).toEqual([
      { name: 'Mephisto the Invincible', ingredients: ['2x Flawed Burning Sulphur', 'Perfect Topaz'], bonus: ['Lightning Absorb +2%'] },
    ]);
    expect(page.windowSeconds).toBe(60);
    expect(page.warnings).toEqual([]);
  });

  it('warns about rows of neither kind and about an empty page', () => {
    expect(parseKillLedgerPage(grid('<b>Kill Bonuses</b>', row('Something else', 'x'))).warnings).toEqual([
      'docs/kill_ledger.htm: row "Something else" is neither a kill nor a boss bonus',
      'docs/kill_ledger.htm: no kill bonuses found',
      'docs/kill_ledger.htm: no boss bonuses found',
    ]);
  });
});
