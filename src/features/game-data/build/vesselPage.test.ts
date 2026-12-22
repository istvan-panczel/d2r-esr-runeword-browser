import { describe, expect, it } from 'vitest';
import { parseVesselPage } from './vesselPage.ts';

const row = (left: string, right: string) =>
  `<div class="dg-r"><div class="dg-c"><div><font size="-1">${left}</font></div></div><div class="dg-c"><div><font size="-1">${right}</font></div></div></div>`;
const grid = (title: string) =>
  `<div class="dg dg-legacy dg-2"><div class="dg-t"><font><b>${title.replace('<br>', '</b><br>')}</font></div>`;
const PAGE = [
  '<div class="dg dg-legacy dg-2"><div class="dg-note">The vessel spawns with 2000 souls and every recipe consumes a number of souls.</div></div>',
  grid('Tier 2<br>Each tier 2 recipe consumes 42 souls per use.<br>Note: You can apply any specific recipe a maximum of two times.'),
  row('Vessel of Souls<br>2x Heart<br>Quill<br>Quill<br>Soul', 'Same Item<br>+(13 to 16)% Bonus to Strength'),
  '</div>',
  grid('Tier 4<br>Recipes here have varying amount of soul cost.'),
  row(
    'Vessel of Souls<br>(with 5 souls remaining)<br>Orb of Anointment',
    'Same Item<br>Stores Weapon Anointment Bonus*<br>-5 Souls<br>*You need to transform the amulet into a weapon to get the bonus.'
  ),
  row('Vessel of Souls<br>2x Heart<br>Horn', 'Same Item<br>Reduces all Vendor Prices 5%<br>-1 Soul<br>(Only works once)'),
  '</div>',
  grid('Completion<br>After you exhausted all souls, you can transform the amulet in 1 out of 8 mythical weapon bases.'),
  row(
    'Vessel of Souls<br>Blemished Diamond<br>Blemished Amethist',
    'Mythical Razor Axe<br>All Applied Bonuses<br>+(50 to 75) Tinkering Points'
  ),
  '</div>',
].join('\n');

describe('parseVesselPage', () => {
  const page = parseVesselPage(PAGE);

  it('reads the start souls, the tier costs and limits, and the recipes (a material listed twice summed)', () => {
    expect(page.startSouls).toBe(2000);
    expect(page.tiers).toEqual([
      {
        tier: 2,
        soulCost: 42,
        maxTimes: 2,
        recipes: [
          {
            materials: [
              { name: 'Heart', qty: 2 },
              { name: 'Quill', qty: 2 },
              { name: 'Soul', qty: 1 },
            ],
            lines: ['+(13 to 16)% Bonus to Strength'],
            once: false,
            storesAnointment: false,
          },
        ],
      },
      {
        tier: 4,
        recipes: [
          { materials: [{ name: 'Orb of Anointment', qty: 1 }], lines: [], soulCost: 5, once: false, storesAnointment: true },
          {
            materials: [
              { name: 'Heart', qty: 2 },
              { name: 'Horn', qty: 1 },
            ],
            lines: ['Reduces all Vendor Prices 5%'],
            soulCost: 1,
            once: true,
            storesAnointment: false,
          },
        ],
      },
    ]);
  });

  it('reads the completion: the number of bases in its sentence and the transforms', () => {
    expect(page.completionBases).toBe(8);
    expect(page.transforms).toEqual([
      {
        materials: [
          { name: 'Blemished Diamond', qty: 1 },
          { name: 'Blemished Amethist', qty: 1 },
        ],
        output: 'Mythical Razor Axe',
        lines: ['+(50 to 75) Tinkering Points'],
      },
    ]);
    expect(page.warnings).toEqual([]);
  });

  it('warns about a page without tiers or completion', () => {
    expect(parseVesselPage('<p>nothing</p>').warnings).toEqual([
      'docs/vessel_of_souls.htm: no tier tables found',
      'docs/vessel_of_souls.htm: no completion rows found',
    ]);
  });
});
