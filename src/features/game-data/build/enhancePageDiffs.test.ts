import { describe, expect, it } from 'vitest';
import type { EnhanceBundle } from '../engine/schema.ts';
import { compareSpecialCraftPage, compareVesselPage, numberKey, resolveName } from './enhancePageDiffs.ts';
import type { SpecialCraftPage } from './specialCraftPage.ts';
import type { VesselPage } from './vesselPage.ts';

const outcome = (slot: string, roll: number, lines: string[], variants?: string[][]) => ({
  slot,
  roll,
  mods: [],
  lines,
  ...(variants === undefined ? {} : { variants: variants.map((entry) => ({ qualities: ['nor'], mods: [], lines: entry })) }),
});
const slot = (id: string, label: string, successRate: number, brickRate: number) => ({
  slot: id,
  label,
  successRate,
  brick: { rolls: 0, rate: brickRate, results: [] },
});
const material = (code: string, name: string, qty = 1) => ({ code, name, qty });

const bundle = {
  corruptionSlots: [slot('weapon', 'Weapon', 0.75, 0.25), slot('charm', 'Unique Charm', 2 / 3, 1 / 3)],
  corruptionOutcomes: [
    outcome('weapon', 1, ['+(150 to 200)% Enhanced Damage']),
    outcome('weapon', 2, ['Attacker Takes Damage of 10 (Based on Character Level)', '+20 to Strength']),
    outcome('weapon', 3, ['Magic Resist +(15 to 20)%'], [['Magic Resist +(25 to 35)%']]),
    outcome('charm', 1, ['+1 to All Skills']),
  ],
  anointmentOutcomes: [
    { pool: 'charm', roll: 1, mods: [], lines: ['+(40 to 50)% Enhanced Damage'] },
    { pool: 'charm', roll: 2, mods: [], lines: ['+(5 to 6)% Bonus to All Attributes'] },
    { pool: 'axe', roll: 1, mods: [], lines: ['+1 to Strength'] },
  ],
  sanctification: {
    item: { code: 'jewl', name: 'Jewel' },
    perkItems: { items: [{ code: 'amul', name: 'Amulet' }], perk: { title: 'Hallowed Accessories', tree: 'Jeweler' } },
  },
  sanctificationOutcomes: [
    { roll: 1, mods: [], lines: ['+1% to All Maximum Resists'] },
    { roll: 2, mods: [], lines: ['+(15 to 25) to Strength'] },
  ],
  standardOfHeroesOutcomes: [{ charm: { code: 'Annihilus', name: 'Annihilus' }, mods: [], lines: ['Increase Maximum Life +(6 to 9)%'] }],
  vessel: { item: 'Vessel of Souls', startSouls: 2000 },
  vesselRecipes: [
    {
      tier: 2,
      materials: [material('hrt', 'Heart', 2), material('brz', 'Brain')],
      soulCost: 42,
      maxTimes: 2,
      mods: [],
      lines: ['+5 to Strength'],
    },
    { tier: 2, materials: [material('hrt', 'Heart', 2), material('eyz', 'Eye')], soulCost: 42, mods: [], lines: ['+5 to Dexterity'] },
    {
      tier: 4,
      materials: [material('hrt', 'Heart', 2), material('sol', 'Soul')],
      soulCost: 2,
      maxTimes: 1,
      mods: [],
      lines: ['Cannot Be Frozen'],
    },
    { tier: 4, materials: [material('um7', 'Orb of Anointment')], soulCost: 5, storesAnointment: true, mods: [], lines: [] },
  ],
  vesselTransforms: [
    {
      materials: [material('gpw', 'Blemished Diamond'), material('gpv', 'Blemished Amethyst')],
      output: { code: 'm21', name: 'Mythical Razor Axe' },
      keepsMods: true,
      tinkering: { min: 50, max: 75 },
    },
    {
      materials: [material('gpr', 'Blemished Ruby'), material('gpg', 'Blemished Emerald')],
      output: { code: 'm27', name: 'Mythical Balanced Dagger' },
      keepsMods: true,
      tinkering: { min: 50, max: 75 },
    },
  ],
} as unknown as EnhanceBundle;

const row = (inputs: string[], lines: string[]) => ({ inputs, lines });

describe('numberKey and resolveName', () => {
  it('compares distinct numbers, without the per-level thorns line', () => {
    expect(numberKey(['+1% to Maximum Fire Resist', '+1% to Maximum Cold Resist'])).toBe(numberKey(['+1% to All Maximum Resists']));
    expect(numberKey(['+1.25 to Maximum Damage', 'Attacker Takes Damage of 80 (Based on Character Level)'])).toBe('1.25');
  });

  it('takes the same name, or the one name at most two letters away', () => {
    const gems = ['Blemished Amethyst', 'Blemished Sapphire', 'Blemished Ruby'];
    expect(resolveName('blemished ruby', gems)).toBe('Blemished Ruby');
    expect(resolveName('Blemished Amethist', gems)).toBe('Blemished Amethyst');
    expect(resolveName('Blemished Saphire', gems)).toBe('Blemished Sapphire');
    expect(resolveName('Blemished Topaz', gems)).toBeNull();
  });
});

describe('compareSpecialCraftPage', () => {
  const page: SpecialCraftPage = {
    brickPercent: 25,
    successPercent: 75,
    charmSuccessPercent: 66,
    sections: {
      corruption: [
        row(['Unique/Set Weapon', 'Shard'], ['+(150 to 200)% Enhanced Damage']),
        // The raw thorns parameter is not compared; the variant is written into the row
        row(['Unique/Set Weapon', 'Shard'], ['Attacker Takes Damage of 80 (Based on Character Level)', '+20 to Strength']),
        row(['Unique/Set Weapon', 'Shard'], ['Magic Resist: +(15 to 20)%, (+(25 to 35)% on Low Quality/Normal/Superior items)']),
        row(['Unique Charm', 'Shard'], ['+1 to All Skills']),
      ],
      anointment: [
        row(['Normal/Magic Equippable Gear', 'Orb'], ['Random highest tier suffix']),
        row(['Unique Charm', 'Horn'], ['+(40 to 50)% Enhanced Damage']),
        row(['Unique Charm', 'Horn'], ['+(8 to 10)% Bonus to All Attributes']),
      ],
      sanctification: [
        row(['Any Amulet', 'Relic'], ['+1% to Maximum Fire Resist', '+1% to Maximum Cold Resist']),
        row(['Any Amulet', 'Relic'], ['+(15 to 25) to Strength']),
        row(['Any Jewel', 'Relic'], ['+(15 to 25) to Strength']),
        row(['Any Jewel', 'Relic'], ['+(10 to 15) to Life']),
        row(['Any Jewel', 'Relic'], ['+(20 to 30) to Mana']),
      ],
      standardOfHeroes: [row(['Annihilus', 'Standard'], ['Increase Maximum Life (6 to 10)%']), row(['Nobody', 'Standard'], ['+1'])],
    },
    text: 'Sanctifications are bonuses obtained through Lucion’s Relic.',
    warnings: [],
  };

  it('flags a single leftover as that row, several leftovers together, the unnamed perk and a charm upgrade', () => {
    const warnings: string[] = [];
    expect(compareSpecialCraftPage(page, bundle, (message) => warnings.push(message))).toEqual([
      {
        subject: 'Unique Charm anointment roll 2',
        files: '+(5 to 6)% Bonus to All Attributes',
        page: '+(8 to 10)% Bonus to All Attributes',
        tab: 'anointment',
        row: 'anointment:charm:2',
      },
      {
        subject: 'Jewel sanctification not on both',
        files: '+1% to All Maximum Resists',
        page: '+(10 to 15) to Life; +(20 to 30) to Mana',
        tab: 'sanctification',
      },
      {
        subject: 'Amulet sanctification',
        files: 'needs the Jeweler perk Hallowed Accessories',
        page: 'names no perk',
        tab: 'sanctification',
      },
      {
        subject: 'Standard of Heroes on Annihilus',
        files: 'Increase Maximum Life +(6 to 9)%',
        page: 'Increase Maximum Life (6 to 10)%',
        tab: 'standard',
        row: 'standard:Annihilus',
      },
    ]);
    expect(warnings).toEqual(['docs/special_crafting_outcomes.htm: Standard of Heroes row "Nobody" matches no charm']);
  });

  it('flags a corruption rate a whole point off (the page rounds 2/3 to 66%) and keeps quiet when the page names the perk', () => {
    const diffs = compareSpecialCraftPage({ ...page, successPercent: 70, text: 'needs Hallowed Accessories' }, bundle, () => undefined);
    expect(diffs.filter((diff) => diff.tab === 'corruption')).toEqual([
      { subject: 'Weapon corruption success rate', files: '75%', page: '70%', tab: 'corruption' },
    ]);
    expect(diffs.some((diff) => diff.subject === 'Amulet sanctification')).toBe(false);
  });
});

describe('compareVesselPage', () => {
  const recipe = (materials: { name: string; qty: number }[], lines: string[], extra = {}) => ({
    materials,
    lines,
    once: false,
    storesAnointment: false,
    ...extra,
  });
  const page: VesselPage = {
    startSouls: 2000,
    tiers: [
      {
        tier: 2,
        soulCost: 42,
        maxTimes: 2,
        recipes: [
          recipe(
            [
              { name: 'Heart', qty: 2 },
              { name: 'Brain', qty: 1 },
            ],
            ['+5 to Strength']
          ),
          recipe(
            [
              { name: 'Heart', qty: 2 },
              { name: 'Eye', qty: 1 },
            ],
            ['+5 to Dexterity']
          ),
        ],
      },
      {
        tier: 4,
        recipes: [
          recipe(
            [
              { name: 'Heart', qty: 2 },
              { name: 'Soul', qty: 1 },
            ],
            ['Cannot Be Frozen'],
            { soulCost: 1, once: true }
          ),
          recipe([{ name: 'Orb of Anointment', qty: 1 }], [], { soulCost: 5, storesAnointment: true }),
          recipe([{ name: 'Fang', qty: 5 }], ['+1 to nothing'], { soulCost: 2 }),
        ],
      },
    ],
    completionBases: 8,
    transforms: [
      {
        materials: [
          { name: 'Blemished Diamond', qty: 1 },
          { name: 'Blemished Amethist', qty: 1 },
        ],
        output: 'Mythical Razor Axe',
        lines: ['+(50 to 75) Tinkering Points'],
      },
      {
        materials: [
          { name: 'Blemished Diamond', qty: 1 },
          { name: 'Blemished Amethist', qty: 1 },
        ],
        output: 'Mythical Balanced Dagger',
        lines: ['+(50 to 70) Tinkering Points'],
      },
    ],
    warnings: [],
  };

  it('flags costs, limits, the base count, materials (page typos matched) and the tinkering points', () => {
    const warnings: string[] = [];
    expect(compareVesselPage(page, bundle, (message) => warnings.push(message))).toEqual([
      {
        subject: 'Vessel tier 2: 2× Heart + Eye limit',
        files: 'no limit row',
        page: 'max 2× (every tier 2 recipe)',
        tab: 'vessel',
        row: 'vessel:2:hrt*2+eyz*1',
      },
      { subject: 'Vessel tier 4: 2× Heart + Soul soul cost', files: '2', page: '1', tab: 'vessel', row: 'vessel:4:hrt*2+sol*1' },
      { subject: 'Vessel completion: number of mythical weapon bases', files: '2', page: '8', tab: 'vessel' },
      {
        subject: 'Vessel completion: Mythical Balanced Dagger materials',
        files: 'Blemished Ruby + Blemished Emerald',
        page: 'Blemished Diamond + Blemished Amethist',
        tab: 'vessel',
        row: 'completion:m27',
      },
      {
        subject: 'Vessel completion: Mythical Balanced Dagger bonus',
        files: '+(50 to 75) tinkering points',
        page: '+(50 to 70) Tinkering Points',
        tab: 'vessel',
        row: 'completion:m27',
      },
    ]);
    expect(warnings).toEqual(['docs/vessel_of_souls.htm: tier 4 row "5× Fang" matches no recipe']);
  });
});
