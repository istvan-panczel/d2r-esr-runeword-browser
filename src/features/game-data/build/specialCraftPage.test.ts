import { describe, expect, it } from 'vitest';
import { parseSpecialCraftPage } from './specialCraftPage.ts';

const row = (left: string, right: string) => `<tr><td>${left}</td><td>${right}</td></tr>`;
const section = (title: string, rows: string[]) =>
  `<table><tr><td><b>${title}</b></td></tr></table><table><tr><th>Input(s)</th><th>Possible Outcome(s)</th></tr>${rows.join('')}</table>`;
const PAGE = [
  '<table><tr><td>All items have a 25% chance to be turned into a rare (brick) upon corrupting.<br>',
  'The chance of getting a successful corruption (bonus) is 75% (66% for Unique Charms).</td></tr></table>',
  section('Corruption Outcomes', [
    row('Unique/Set/Rare Weapon<br>Worldstone Shard', 'Same Item<br>+(150 to 200)% Enhanced Damage<br>Corrupted'),
  ]),
  section('Anointment Outcomes', [
    row('Unique Charm<br>Horn<br>Eye', 'Same Item<br>+(8 to 10)% Bonus to All Attributes<br>*** Anointed **'),
  ]),
  section('Sanctification Outcomes', [row('Any Amulet<br>Relic', 'Same Item<br>Sanctified (Jewelry)<br>+1 to All Skills')]),
  section('Standard of Heroes Outcomes', [row('Annihilus<br>Standard of Heroes', 'Same Item<br>*** Upgraded ***<br>+(6 to 9)% Life')]),
].join('\n');

describe('parseSpecialCraftPage', () => {
  const page = parseSpecialCraftPage(PAGE);

  it('reads the rows of each section without the header row, "Same Item" and the markers', () => {
    expect(page.sections).toEqual({
      corruption: [{ inputs: ['Unique/Set/Rare Weapon', 'Worldstone Shard'], lines: ['+(150 to 200)% Enhanced Damage'] }],
      anointment: [{ inputs: ['Unique Charm', 'Horn', 'Eye'], lines: ['+(8 to 10)% Bonus to All Attributes'] }],
      sanctification: [{ inputs: ['Any Amulet', 'Relic'], lines: ['+1 to All Skills'] }],
      standardOfHeroes: [{ inputs: ['Annihilus', 'Standard of Heroes'], lines: ['+(6 to 9)% Life'] }],
    });
    expect(page.warnings).toEqual([]);
  });

  it('reads the corruption rates from the intro', () => {
    expect(page).toMatchObject({ brickPercent: 25, successPercent: 75, charmSuccessPercent: 66 });
  });

  it('warns about missing sections and leaves out missing rates', () => {
    const empty = parseSpecialCraftPage('<table><tr><td>Nothing</td></tr></table>');
    expect(empty.warnings).toHaveLength(4);
    expect(empty.brickPercent).toBeUndefined();
    expect(empty.successPercent).toBeUndefined();
  });
});
