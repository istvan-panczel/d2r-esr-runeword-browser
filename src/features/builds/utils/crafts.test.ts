import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import {
  CRAFTING_SLOTS,
  type BaseItem,
  type BasesBundle,
  type CraftingBundle,
  type CraftingSlot,
  type EnhanceBundle,
  type StashNamesBundle,
  type TypesBundle,
} from '@/features/game-data/engine/schema';
import { plannerBases } from '@/features/item-planner/engine/plannerOptions';
import { CRAFTS_MAX_PER_SLOT, type CraftAnnotation, type ItemRef } from '../buildData';
import {
  ENHANCE_SLOT_BY_FAMILY,
  OTHER_KIND_CORRUPTION,
  OUTDATED_ANOINTMENT,
  addCraft,
  baseEnhancementTarget,
  craftUnfitReason,
  RUNEWORD_FORGING,
  itemEnhancementTarget,
  onlyCorruptionText,
  compactCrafts,
  craftLookups,
  craftPickerGroups,
  filterPickerGroups,
  forgingBonus,
  enhancementTarget,
  slotEnhancementTarget,
  type CraftLookups,
  itemBase,
  removeCraft,
  renderCraft,
  renderCrafts,
  setCraftUses,
  anointmentOrderReason,
  craftUnfitReasonAt,
  mapleLeafCount,
  mapleLeafStep,
  NO_SECOND_ANOINTMENT,
  replaceCraft,
  SECOND_SOCKETED,
  secondAnointmentGroups,
  THIRD_ANOINTMENT,
  isSecondAnointment,
  craftIdentity,
  craftChipTitle,
  otherTypeSecondAnointment,
} from './crafts';

const gameData = <T>(file: string): T => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;
const crafting = gameData<CraftingBundle>('crafting.json');
const enhance = gameData<EnhanceBundle>('enhance.json');
const bases = gameData<BasesBundle>('bases.json').bases;
const lookups = craftLookups(crafting, enhance, bases);
const types = gameData<TypesBundle>('types.json').types;
const typeByCode = new Map(types.map((type) => [type.code, type]));

// Small hand-made bundles so the rendering tests do not depend on ESR balance values.
const fakeCrafting: CraftingBundle = {
  forgings: [
    { kind: 'rune', key: 'r19', label: 'Ko Rune', bySlot: { weapon: ['+50 to Strength'] } },
    { kind: 'aura', key: 'au1', label: 'Might Stone', bySlot: { amulet: ['Level 5 Might Aura When Equipped'] } },
  ],
  stacking: [
    {
      kind: 'dstone',
      material: { code: 'ppp', label: 'Dragon Stone' },
      bySlot: { weapon: { lines: ['+5% IAS'], steps: [5, 4, 3, 2, 1], levelReq: 2, cap: 121, capLines: ['+121% IAS'] } },
    },
    {
      kind: 'dstone',
      material: { code: 'ppp', label: 'Dragon Stone' },
      switchItem: { code: 'key', label: 'Key' },
      bySlot: { weapon: { lines: ['+2% to Fire Spell Damage'], steps: [2], levelReq: 2 } },
    },
    { kind: 'meld', material: { code: 'grb', label: 'Perfect Ruby' }, bySlot: { helmet: { lines: ['+10 Life'], levelReq: 3 } } },
  ],
};
const fakeEnhance = {
  corruptionOutcomes: [
    {
      slot: 'body',
      roll: 15,
      mods: [],
      lines: ['Magic Resist +(15 to 20)%'],
      variants: [{ qualities: ['hiq', 'nor', 'low'], mods: [], lines: ['Magic Resist +(25 to 35)%'] }],
    },
    { slot: 'weapon', roll: 1, mods: [], lines: ['+(150 to 200)% Enhanced Damage'] },
  ],
  // ESR 3.3: one pool per item type, class types first
  anointmentSlots: [
    { slot: 'ajav', typeCode: 'ajav', label: 'Amazon Javelin', group: 'weapon', rollRange: 1, socketedRollRange: null },
    { slot: 'jave', typeCode: 'jave', label: 'Javelin', group: 'weapon', rollRange: 1, socketedRollRange: null },
    { slot: 'helm', typeCode: 'helm', label: 'Helm', group: 'helm', rollRange: 1, socketedRollRange: null },
  ],
  anointmentOutcomes: [
    { pool: 'ajav', roll: 1, label: 'of Abyss', mods: [], lines: ['20% Chance to Cast Level 60 Abyss on Melee Attack'] },
    { pool: 'jave', roll: 1, label: 'of Storms', mods: [], lines: ['+5 to Lightning Fury'] },
    { pool: 'helm', roll: 1, label: 'of the Wizard', mods: [], lines: ['+30% Faster Cast Rate'] },
    { pool: 'charm', roll: 2, mods: [], lines: ['+1 to All Skills'] },
  ],
  // ESR 3.3: jewels; amulets and rings with the Jeweler perk Hallowed Accessories (the same outcomes)
  sanctification: {
    reagent: { code: 'u18', name: "Lucion's Relic of Sanctification" },
    item: { code: 'jewl', name: 'Jewel' },
    perkItems: {
      items: [
        { code: 'amul', name: 'Amulet' },
        { code: 'ring', name: 'Ring' },
      ],
      perk: { title: 'Hallowed Accessories', tree: 'Jeweler' },
    },
    rollRange: 2,
    once: true,
  },
  sanctificationOutcomes: [
    { roll: 1, mods: [{ code: 'str', param: null, min: 15, max: 25 }], lines: ['+(15 to 25) to Strength', '+1% to Maximum Fire Resist'] },
    { roll: 2, mods: [{ code: 'mana', param: null, min: 30, max: 50 }], lines: ['+(30 to 50) to Mana'] },
  ],
} as unknown as EnhanceBundle;
const fakeBases = [
  { code: 'am5', name: 'Maiden Javelin', ancestors: ['ajav', 'jave', 'weap'] },
  { code: 'jav', name: 'Javelin', ancestors: ['jave', 'weap'] },
  { code: 'xyz', name: 'Odd Stick', ancestors: ['weap'] },
] as unknown as BaseItem[];
const fake = craftLookups(fakeCrafting, fakeEnhance, fakeBases);
const maidenJavelin = { type: 'unique', id: 1, snapshot: { name: 'Titan', baseItem: 'Maiden Javelin' } } as unknown as ItemRef;
const maidenJavelinBase = itemBase(maidenJavelin, fake);
/** The enhancement target of an item of this family (with this base; unknown when omitted) */
const on = (family: CraftingSlot, from: CraftLookups | undefined = fake, base?: BaseItem) => enhancementTarget(base, family, from);

describe('itemBase', () => {
  it("finds a unique's base by name and a runeword's by code; else undefined", () => {
    expect(maidenJavelinBase?.code).toBe('am5');
    expect(itemBase({ type: 'runeword', id: 1, base: { code: 'xyz' } } as unknown as ItemRef, fake)?.name).toBe('Odd Stick');
    expect(itemBase({ type: 'runeword', id: 1 } as unknown as ItemRef, fake)).toBeUndefined();
    expect(itemBase(null, fake)).toBeUndefined();
    // No lookups yet (bundles loading)
    expect(itemBase(maidenJavelin, undefined)).toBeUndefined();
  });

  it("finds a planned item's base by code (and a magic runeword's by its chosen base)", () => {
    const planned = { type: 'planned', name: 'Sharp Javelin', item: { v: 1, base: 'jav', q: 'magic', ilvl: 30, affixes: [] } } as ItemRef;
    expect(itemBase(planned, fake)?.name).toBe('Javelin');
    const unknown = { type: 'planned', name: 'Lost', item: { v: 1, base: 'zzz', q: 'rare', ilvl: 30, affixes: [] } } as ItemRef;
    expect(itemBase(unknown, fake)).toBeUndefined();
  });
});

describe('enhance slot mapping', () => {
  it('maps every builds slot family to an existing corruption slot in the committed enhance.json', () => {
    const corruptionSlots = new Set(enhance.corruptionSlots.map((slot) => slot.slot));
    for (const family of CRAFTING_SLOTS)
      expect(corruptionSlots.has(ENHANCE_SLOT_BY_FAMILY[family]), `corruption slot for ${family}`).toBe(true);
  });

  it('picks the anointment pool from the base type (class types first), else offers the pools of the slot group', () => {
    const slots = (item: ItemRef | null, family: CraftingSlot, from = fake) =>
      enhancementTarget(itemBase(item, from), family, from).anointmentPools.map((pool) => pool.slot);
    expect(slots(maidenJavelin, 'weapon')).toEqual(['ajav']);
    expect(slots(null, 'weapon')).toEqual(['ajav', 'jave']);
    expect(slots(null, 'helmet')).toEqual(['helm']);
    // A known base no pool matches: none (it cannot be anointed); the group's pools only when the base is unknown
    const oddStick = { type: 'runeword', id: 1, base: { code: 'xyz' } } as unknown as ItemRef;
    expect(slots(oddStick, 'weapon')).toEqual([]);
    // Committed bundles: a circlet rolls the circlet pool; an unknown helmet offers the 4 helm group pools
    const tiara = { type: 'unique', id: 1, snapshot: { baseItem: 'Tiara' } } as unknown as ItemRef;
    expect(slots(tiara, 'helmet', lookups)).toEqual(['circ']);
    expect(slots(null, 'helmet', lookups)).toEqual(['phlm', 'pelt', 'circ', 'helm']);
    for (const family of CRAFTING_SLOTS)
      expect(enhancementTarget(undefined, family, lookups).anointmentPools.length, family).toBeGreaterThan(0);
  });

  it('maps the families to slots of the same item type', () => {
    const typeCodes: Record<string, string> = {
      weapon: 'weap',
      shield: 'shld',
      helmet: 'helm',
      armor: 'tors',
      gloves: 'glov',
      boots: 'boot',
      belt: 'belt',
      amulet: 'amul',
      ring: 'ring',
    };
    for (const family of CRAFTING_SLOTS) {
      expect(enhance.corruptionSlots.find((slot) => slot.slot === ENHANCE_SLOT_BY_FAMILY[family])?.typeCode).toBe(typeCodes[family]);
    }
  });
});

describe('renderCraft', () => {
  it('renders a corruption with its lines and mentions quality variants', () => {
    expect(renderCraft({ kind: 'corruption', slot: 'body', roll: 15 }, on('armor', fake), fake)).toEqual({
      title: 'Corruption',
      lines: ['Magic Resist +(15 to 20)%'],
      note: 'Other values on Superior / Normal / Low Quality items',
      stale: false,
    });
    expect(renderCraft({ kind: 'corruption', slot: 'weapon', roll: 1 }, on('weapon', fake), fake)).toEqual({
      title: 'Corruption',
      lines: ['+(150 to 200)% Enhanced Damage'],
      stale: false,
    });
  });

  it('renders an anointment with its label; an ESR 3.2 per-slot anointment is outdated', () => {
    expect(renderCraft({ kind: 'anointment', itemType: 'ajav', roll: 1 }, on('weapon', fake), fake)).toEqual({
      title: 'Anointment · of Abyss',
      lines: ['20% Chance to Cast Level 60 Abyss on Melee Attack'],
      stale: false,
    });
    // a pool the item cannot roll (the unique charm pool on a weapon): outdated
    expect(renderCraft({ kind: 'anointment', itemType: 'charm', roll: 2 }, on('weapon', fake), fake).title).toBe(OUTDATED_ANOINTMENT);
    // Even when the old pool id is also a 3.3 type code (helm, ring): the rolls mean other outcomes now
    expect(renderCraft({ kind: 'anointment', pool: 'helm', roll: 1 }, on('helmet', fake), fake)).toEqual({
      title: OUTDATED_ANOINTMENT,
      lines: [],
      stale: true,
    });
    // An anointment of another item type (the slot's item changed): outdated; with an unknown base any pool of the group fits
    const javelin = { kind: 'anointment', itemType: 'jave', roll: 1 } as const;
    expect(renderCraft(javelin, on('weapon', fake, maidenJavelinBase), fake)).toEqual({
      title: OUTDATED_ANOINTMENT,
      lines: [],
      stale: true,
    });
    expect(renderCraft(javelin, on('weapon', fake, undefined), fake).stale).toBe(false);
    expect(renderCraft(javelin, on('weapon', fake), fake).stale).toBe(false);
  });

  it('renders a forging with the slot family line', () => {
    expect(renderCraft({ kind: 'forge', forge: 'rune', key: 'r19' }, on('weapon', fake), fake)).toEqual({
      title: 'Rune Forging · Ko Rune',
      lines: ['+50 to Strength'],
      stale: false,
    });
    expect(renderCraft({ kind: 'forge', forge: 'aura', key: 'au1' }, on('amulet', fake), fake).title).toBe('Aura Forging · Might Stone');
  });

  it('renders D-stoning with the level requirement times uses, the per-use steps and the cap, never a summed total', () => {
    expect(renderCraft({ kind: 'dstone', material: 'ppp', uses: 3 }, on('weapon', fake), fake)).toEqual({
      title: 'D-stoning · Dragon Stone ×3',
      lines: ['+5% IAS', '+6 Level Required'],
      note: 'per use: 5, 4, 3, 2, 1 · cap: +121% IAS',
      stale: false,
    });
    expect(renderCraft({ kind: 'dstone', material: 'ppp', switchItem: 'key', uses: 1 }, on('weapon', fake), fake)).toEqual({
      title: 'D-stoning · Dragon Stone + Key ×1',
      lines: ['+2% to Fire Spell Damage', '+2 Level Required'],
      stale: false,
    });
  });

  it('adds the level requirement only for the uses a cube row applies to, with the rows (crafting.json stackingRows)', () => {
    // a toy step: +5 then +4 while the cap stat 584 is low, a blocker at 9; untiered, plus an elite-only +3 level row
    const rowsBundle: CraftingBundle = {
      forgings: [],
      stacking: [
        {
          kind: 'dstone',
          material: { code: 'ppp', label: 'Dragon Stone' },
          bySlot: { weapon: { lines: ['+5% IAS'], steps: [5, 4], levelReq: 2, cap: 9, capLines: ['+9% IAS'], rows: [0, 1, 2, 3] } },
        },
        {
          kind: 'meld',
          material: { code: 'grb', label: 'Perfect Ruby' },
          bySlot: { weapon: { lines: ['+10 Life'], levelReq: 3, rows: [4, 5] } },
        },
        {
          kind: 'meld',
          material: { code: 'gbb', label: 'Perfect Sapphire' },
          bySlot: { weapon: { lines: ['+10 Mana'], levelReq: 3, rows: [4, 6] } },
        },
      ],
      stackingRows: [
        {
          tier: 'elite',
          if: [584, 16, 4],
          stats: [
            [93, 0, 5],
            [92, 0, 3],
          ],
          raises: [[584, 5]],
        },
        {
          if: [584, 16, 4],
          stats: [
            [93, 0, 5],
            [92, 0, 2],
          ],
          raises: [[584, 5]],
        },
        {
          if: [584, 16, 8],
          stats: [
            [93, 0, 4],
            [92, 0, 2],
          ],
          raises: [[584, 4]],
        },
        { if: [584, 15, 9], stop: true },
        // the one meld counter (251): two melds in all
        { if: [251, 15, 2], stop: true },
        {
          stats: [
            [7, 0, 10],
            [92, 0, 3],
          ],
          raises: [[251, 1]],
        },
        {
          stats: [
            [9, 0, 10],
            [92, 0, 3],
          ],
          raises: [[251, 1]],
        },
      ],
    };
    const withRows = craftLookups(rowsBundle, undefined);
    const dstone = (uses: number) => renderCraft({ kind: 'dstone', material: 'ppp', uses }, on('weapon', withRows), withRows);
    // within the cap: as without the rows
    expect(dstone(2)).toEqual({
      title: 'D-stoning · Dragon Stone ×2',
      lines: ['+5% IAS', '+4 Level Required'],
      note: 'per use: 5, 4 · cap: +9% IAS',
      stale: false,
    });
    // past it: the level requirement of the two uses that apply, and what the others do
    expect(dstone(5)).toEqual({
      ...dstone(2),
      title: 'D-stoning · Dragon Stone ×5',
      unused: 'Only 2 of the 5 uses add anything: after that no cube recipe applies to this item.',
    });
    // a known elite base takes its tier's rows (the untiered ones without an item)
    const elite = { ...bases[0], tier: 'elite' as const };
    expect(renderCraft({ kind: 'dstone', material: 'ppp', uses: 2 }, on('weapon', withRows, elite), withRows).lines).toEqual([
      '+5% IAS',
      '+5 Level Required',
    ]);
    // the meld counter is shared in the slot's order: the second meld adds nothing at all
    const melds = renderCrafts(
      [
        { kind: 'meld', material: 'grb', uses: 2 },
        { kind: 'meld', material: 'gbb', uses: 1 },
      ],
      on('weapon', withRows),
      withRows
    );
    expect(melds.map((entry) => [entry.lines, entry.unused])).toEqual([
      [['+10 Life', '+6 Level Required'], undefined],
      [[], 'None of the 1 uses adds anything: no cube recipe applies to this item any more.'],
    ]);
  });

  it('renders gem melding', () => {
    expect(renderCraft({ kind: 'meld', material: 'grb', uses: 2 }, on('helmet', fake), fake)).toEqual({
      title: 'Gem melding · Perfect Ruby ×2',
      lines: ['+10 Life', '+6 Level Required'],
      stale: false,
    });
  });

  it('marks unknown ids and missing bundles as stale, titled from the ids; a known option without a row for the family is unfit', () => {
    const cases: [CraftAnnotation, string][] = [
      [{ kind: 'corruption', slot: 'weapon', roll: 7 }, 'Corruption (roll 7)'],
      [{ kind: 'anointment', itemType: 'jave', roll: 4 }, 'Anointment (roll 4)'],
      [{ kind: 'forge', forge: 'rune', key: 'r99' }, 'Forging (rune r99)'],
      [{ kind: 'dstone', material: 'ppp', switchItem: 'vps', uses: 2 }, 'D-stoning (ppp + vps) ×2'],
      [{ kind: 'meld', material: 'zzz', uses: 1 }, 'Gem melding (zzz) ×1'],
    ];
    for (const [craft, title] of cases) {
      expect(renderCraft(craft, on('weapon', fake), fake)).toEqual({ title, lines: [], stale: true });
    }
    expect(renderCraft({ kind: 'forge', forge: 'aura', key: 'au1' }, on('weapon', fake), fake)).toEqual({
      title: 'Aura Forging · Might Stone',
      lines: [],
      stale: false,
      unfit: 'Cannot be applied to a weapon.',
    });
    expect(renderCraft({ kind: 'meld', material: 'grb', uses: 1 }, on('weapon', fake), fake)).toMatchObject({
      title: 'Gem melding · Perfect Ruby ×1',
      unfit: 'Cannot be applied to a weapon.',
    });
    expect(renderCraft({ kind: 'forge', forge: 'rune', key: 'r19' }, on('weapon', undefined), undefined)).toEqual({
      title: 'Forging (rune r19)',
      lines: [],
      stale: true,
    });
    expect(
      renderCraft(
        { kind: 'forge', forge: 'rune', key: 'r19' },
        on('weapon', craftLookups(undefined, undefined)),
        craftLookups(undefined, undefined)
      ).stale
    ).toBe(true);
  });

  it('resolves the spec example against the committed bundles', () => {
    expect(renderCraft({ kind: 'forge', forge: 'rune', key: 'r19' }, on('weapon', lookups), lookups)).toMatchObject({
      title: 'Rune Forging · Ko Rune',
      stale: false,
    });
    const dstone = renderCraft({ kind: 'dstone', material: 'ppp', uses: 3 }, on('weapon', lookups), lookups);
    expect(dstone.stale).toBe(false);
    expect(dstone.title).toBe('D-stoning · Dragon Stone ×3');
  });
});

describe('crafting list edits', () => {
  const forge: CraftAnnotation = { kind: 'forge', forge: 'rune', key: 'r19' };
  const dstone: CraftAnnotation = { kind: 'dstone', material: 'ppp', uses: 1 };

  it('increments the uses of a D-stoning / meld already in the list, per (material, switch item)', () => {
    const list = addCraft(addCraft([dstone], dstone), { kind: 'dstone', material: 'ppp', switchItem: 'key', uses: 1 });
    expect(list).toEqual([
      { kind: 'dstone', material: 'ppp', uses: 2 },
      { kind: 'dstone', material: 'ppp', switchItem: 'key', uses: 1 },
    ]);
    expect(addCraft([{ kind: 'meld', material: 'grb', uses: 99 }], { kind: 'meld', material: 'grb', uses: 1 })).toEqual([
      { kind: 'meld', material: 'grb', uses: 99 },
    ]);
  });

  it('keeps one forging, corruption and anointment per slot', () => {
    expect(addCraft([forge, dstone], { kind: 'forge', forge: 'stat', key: 'gcr' })).toEqual([
      { kind: 'forge', forge: 'stat', key: 'gcr' },
      dstone,
    ]);
  });

  it('ignores a new entry past the cap', () => {
    const full = Array.from({ length: CRAFTS_MAX_PER_SLOT }, (_, index): CraftAnnotation => ({
      kind: 'meld',
      material: `m${String(index)}`,
      uses: 1,
    }));
    expect(addCraft(full, forge)).toBe(full);
  });

  it('sets uses within 1..99 and removes entries', () => {
    expect(setCraftUses([forge, dstone], 1, 0)).toEqual([forge, dstone]);
    expect(setCraftUses([forge, dstone], 1, 120)).toEqual([forge, { ...dstone, uses: 99 }]);
    expect(setCraftUses([forge, dstone], 0, 5)).toEqual([forge, dstone]);
    expect(removeCraft([forge, dstone], 0)).toEqual([dstone]);
  });

  it("keeps the planner's corruption / anointment rolls through the editor's edits (it never writes them)", () => {
    const corruption: CraftAnnotation = { kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] };
    const anointment: CraftAnnotation = { kind: 'anointment', itemType: 'swor', roll: 7, rolls: [25] };
    const list = [corruption, anointment, dstone];
    expect(setCraftUses(list, 2, 4)).toEqual([corruption, anointment, { ...dstone, uses: 4 }]);
    expect(addCraft(list, forge)).toEqual([...list, forge]);
    expect(addCraft(list, dstone)).toEqual([corruption, anointment, { ...dstone, uses: 2 }]);
    expect(removeCraft(list, 2)).toEqual([corruption, anointment]);
    // a new pick replaces the corruption, rolls included (a new outcome starts at its best roll)
    expect(addCraft(list, { kind: 'corruption', slot: 'weapon', roll: 2 })[0]).toEqual({ kind: 'corruption', slot: 'weapon', roll: 2 });
  });

  it('compactCrafts drops empty and missing lists', () => {
    expect(compactCrafts({ weapon: [forge], helmet: [], belt: undefined })).toEqual({ weapon: [forge] });
  });
});

describe('craftPickerGroups', () => {
  it('lists the options for the slot family and hides the single-use groups once set', () => {
    const groups = craftPickerGroups(on('weapon', fake, maidenJavelinBase), fake, []);
    expect(groups.map((group) => group.heading)).toEqual(['Corruption', 'Anointment · Amazon Javelin', 'Rune Forging', 'D-stoning']);
    expect(groups[1]?.options.map((option) => option.craft)).toEqual([{ kind: 'anointment', itemType: 'ajav', roll: 1 }]);
    // Without a known base: first the item type, then its outcomes
    const choose = craftPickerGroups(on('weapon'), fake, []);
    expect(choose.map((group) => group.heading)).toEqual(['Corruption', 'Anointment: pick the item type', 'Rune Forging', 'D-stoning']);
    expect(choose[1]?.options.map((option) => [option.label, option.pool, option.craft])).toEqual([
      ['Amazon Javelin', 'ajav', null],
      ['Javelin', 'jave', null],
    ]);
    expect(craftPickerGroups(on('weapon'), fake, [], 'jave')[1]?.options.map((option) => option.craft)).toEqual([
      { kind: 'anointment', itemType: 'jave', roll: 1 },
    ]);
    const runes = groups.find((group) => group.heading === 'Rune Forging')?.options;
    expect(runes?.map((option) => [option.label, option.detail])).toEqual([['Ko Rune', '+50 to Strength']]);
    expect(runes?.[0]?.search).toBe('rune forging ko rune +50 to strength');
    expect(groups.find((group) => group.heading === 'D-stoning')?.options.map((option) => option.craft)).toEqual([
      { kind: 'dstone', material: 'ppp', uses: 1 },
      { kind: 'dstone', material: 'ppp', switchItem: 'key', uses: 1 },
    ]);
    expect(groups.find((group) => group.heading === 'D-stoning')?.options.map((option) => option.detail)).toEqual([
      '+5% IAS, cap +121% IAS',
      '+2% to Fire Spell Damage',
    ]);
    const withSingles = craftPickerGroups(on('weapon', fake, maidenJavelinBase), fake, [
      { kind: 'forge', forge: 'rune', key: 'r19' },
      { kind: 'corruption', slot: 'weapon', roll: 1 },
      { kind: 'anointment', itemType: 'ajav', roll: 1 },
    ]);
    expect(withSingles.map((group) => group.heading)).toEqual(['D-stoning']);
    // An outdated anointment does not hide the group: a new pick replaces it
    const outdated: CraftAnnotation = { kind: 'anointment', pool: 'weapon', roll: 1 };
    expect(craftPickerGroups(on('weapon', fake, maidenJavelinBase), fake, [outdated]).map((group) => group.heading)).toContain(
      'Anointment · Amazon Javelin'
    );
    expect(addCraft([outdated], { kind: 'anointment', itemType: 'ajav', roll: 1 })).toEqual([
      { kind: 'anointment', itemType: 'ajav', roll: 1 },
    ]);
    // Nor does one of another item type (the slot's item changed)
    const otherType: CraftAnnotation = { kind: 'anointment', itemType: 'jave', roll: 1 };
    expect(craftPickerGroups(on('weapon', fake, maidenJavelinBase), fake, [otherType]).map((group) => group.heading)).toContain(
      'Anointment · Amazon Javelin'
    );
  });

  it('uses the enhance slot of the family and the outcome lines for search', () => {
    const armor = craftPickerGroups(on('armor'), fake, []);
    const corruption = armor.find((group) => group.heading === 'Corruption');
    expect(corruption?.options.map((option) => option.craft)).toEqual([{ kind: 'corruption', slot: 'body', roll: 15 }]);
    expect(corruption?.options[0]?.search).toContain('magic resist');
    expect(craftPickerGroups(on('helmet'), fake, []).map((group) => group.heading)).toEqual(['Anointment · Helm', 'Gem melding']);
  });

  it('offers options for every slot family from the committed bundles', () => {
    for (const slot of ['helmet', 'armor', 'weapon', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring1'] as const) {
      const headings = craftPickerGroups(slotEnhancementTarget(slot, undefined, lookups), lookups, []).map((group) =>
        group.heading.replace(/ · .*$/, '')
      );
      // Without a base: the slot's pools to choose from (a single pool: its outcomes directly)
      expect(headings, slot).toEqual(expect.arrayContaining(['Corruption', 'Rune Forging', 'D-stoning']));
      expect(
        headings.some((heading) => heading.startsWith('Anointment')),
        slot
      ).toBe(true);
    }
  });
});

describe('enhancement target (committed bundles)', () => {
  const base = (code: string) => {
    const found = bases.find((entry) => entry.code === code);
    if (found === undefined) throw new Error(code);
    return found;
  };
  const arrows = baseEnhancementTarget(base('aq2'), typeByCode, lookups);
  const bolts = baseEnhancementTarget(base('cq2'), typeByCode, lookups);

  it('gives quivers their own corruption table and nothing else', () => {
    for (const target of [arrows, bolts]) {
      expect(target).toMatchObject({ corruptionSlot: 'quiver', families: [], anointmentPools: [] });
    }
    if (arrows === undefined) throw new Error('no target');
    const groups = craftPickerGroups(arrows, lookups, []);
    expect(groups.map((group) => group.heading)).toEqual(['Corruption']);
    expect(groups[0]?.options).toHaveLength(30);
    expect(groups[0]?.options.every((option) => option.craft?.kind === 'corruption' && option.craft.slot === 'quiver')).toBe(true);
    expect(onlyCorruptionText(arrows)).toBe('Quivers can only be corrupted.');
  });

  it('judges every planner base by its own types: the corruption slot is one of its types, the family the slot family', () => {
    const planner = plannerBases(bases, types);
    expect(planner.length).toBeGreaterThan(600);
    for (const entry of planner) {
      const target = baseEnhancementTarget(entry, typeByCode, lookups);
      if (target === undefined) continue;
      const slot = enhance.corruptionSlots.find((corruption) => corruption.slot === target.corruptionSlot);
      expect(slot !== undefined && entry.ancestors.includes(slot.typeCode), `${entry.code} ${target.corruptionSlot}`).toBe(true);
      const quiver = entry.code === 'aq2' || entry.code === 'cq2';
      expect(target.families.length, entry.code).toBe(quiver ? 0 : 1);
      if (!quiver) {
        const family = target.families[0];
        expect(target.corruptionSlot, entry.code).toBe(ENHANCE_SLOT_BY_FAMILY[family]);
      }
      // a known base: at most its one pool, never the group's choice
      expect(target.anointmentPools.length, entry.code).toBeLessThanOrEqual(1);
    }
  });

  it("takes a build slot's item by its base: a quiver or a sword in the off hand, else the slot family", () => {
    const quiver = { type: 'unique', id: 1, snapshot: { baseItem: 'Arrows' } } as unknown as ItemRef;
    expect(itemEnhancementTarget('shield', quiver, lookups)).toMatchObject({ corruptionSlot: 'quiver', families: [] });
    const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
    expect(itemEnhancementTarget('shield2', sword, lookups)).toMatchObject({ corruptionSlot: 'weapon', families: ['weapon'] });
    const freetext = { type: 'freetext', name: 'Something' } as unknown as ItemRef;
    const unknown = itemEnhancementTarget('shield', freetext, lookups);
    expect(unknown).toMatchObject({ corruptionSlot: 'shield', families: ['shield'] });
    expect(unknown.anointmentPools.length).toBeGreaterThan(1);
  });

  it('keeps crafts that do not fit a quiver visible, without lines, and says why', () => {
    if (arrows === undefined) throw new Error('no target');
    const shieldCorruption: CraftAnnotation = { kind: 'corruption', slot: 'shield', roll: 1 };
    const quiverCorruption: CraftAnnotation = { kind: 'corruption', slot: 'quiver', roll: 1 };
    const anointment: CraftAnnotation = { kind: 'anointment', itemType: 'shie', roll: 1 };
    const forge: CraftAnnotation = { kind: 'forge', forge: 'rune', key: 'r19' };
    const dstone: CraftAnnotation = { kind: 'dstone', material: 'ppp', uses: 2 };
    expect(craftUnfitReason(shieldCorruption, arrows)).toBe(OTHER_KIND_CORRUPTION);
    expect(craftUnfitReason(quiverCorruption, arrows)).toBeUndefined();
    for (const craft of [anointment, forge, dstone]) expect(craftUnfitReason(craft, arrows)).toBe('Cannot be applied to a quiver.');
    expect(renderCraft(shieldCorruption, arrows, lookups)).toEqual({
      title: 'Corruption',
      lines: [],
      stale: false,
      unfit: OTHER_KIND_CORRUPTION,
    });
    expect(renderCraft(forge, arrows, lookups)).toEqual({
      title: 'Rune Forging · Ko Rune',
      lines: [],
      stale: false,
      unfit: 'Cannot be applied to a quiver.',
    });
    expect(renderCraft(dstone, arrows, lookups)).toMatchObject({ title: 'D-stoning · Dragon Stone ×2', lines: [] });
    const quiverLines = renderCraft(quiverCorruption, arrows, lookups);
    expect(quiverLines.unfit).toBeUndefined();
    expect(quiverLines.lines.length).toBeGreaterThan(0);
    // an unfit corruption does not hide the group: a new pick replaces it
    expect(craftPickerGroups(arrows, lookups, [shieldCorruption]).map((group) => group.heading)).toEqual(['Corruption']);
    expect(craftPickerGroups(arrows, lookups, [quiverCorruption])).toEqual([]);
    // the general sentence for a known base no anointment pool takes
    const oddStick = enhancementTarget(fakeBases[2], 'weapon', fake);
    expect(craftUnfitReason({ kind: 'anointment', itemType: 'jave', roll: 1 }, oddStick)).toBe('Cannot be applied to this item.');
  });

  it('says an option with no row for the item family cannot be applied to it, and lists it as unfit', () => {
    const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
    const target = itemEnhancementTarget('shield', sword, lookups);
    const holyStamina: CraftAnnotation = { kind: 'dstone', material: 'hly', switchItem: 'vps', uses: 1 };
    expect(craftUnfitReason(holyStamina, target, lookups)).toBe('Cannot be applied to a weapon.');
    // without the lookups only the family decides
    expect(craftUnfitReason(holyStamina, target)).toBeUndefined();
    expect(renderCraft(holyStamina, target, lookups)).toMatchObject({ lines: [], stale: false, unfit: 'Cannot be applied to a weapon.' });
    // an amulet-only aura forging on a weapon
    const aura: CraftAnnotation = { kind: 'forge', forge: 'aura', key: 'an3' };
    expect(craftUnfitReason(aura, target, lookups)).toBe('Cannot be applied to a weapon.');
    // on a shield the same D-stoning fits; an unknown option stays stale, not unfit
    const shield = itemEnhancementTarget('shield', { type: 'freetext', name: 'Shield' } as unknown as ItemRef, lookups);
    expect(craftUnfitReason(holyStamina, shield, lookups)).toBeUndefined();
    expect(craftUnfitReason({ kind: 'dstone', material: 'zzz', uses: 1 }, target, lookups)).toBeUndefined();
  });
});

describe('filterPickerGroups', () => {
  const groups = craftPickerGroups(on('weapon', fake, maidenJavelinBase), fake, []);
  const labels = (query: string) =>
    filterPickerGroups(groups, query).map((group) => [group.heading, group.options.map((entry) => entry.label)]);

  it('keeps every option for an empty query', () => {
    expect(filterPickerGroups(groups, '  ')).toEqual(groups);
  });

  it('matches every typed word in any order, over the kind, label and lines, and drops empty groups', () => {
    expect(labels('ko rune')).toEqual([['Rune Forging', ['Ko Rune']]]);
    expect(labels('strength rune')).toEqual([['Rune Forging', ['Ko Rune']]]);
    expect(labels('forging')).toEqual([['Rune Forging', ['Ko Rune']]]);
    expect(labels('ko fire')).toEqual([]);
    expect(labels('"rune ko"')).toEqual([]);
    expect(labels('IAS')).toEqual([['D-stoning', ['Dragon Stone']]]);
  });
});

describe('filterPickerGroups (committed bundles)', () => {
  const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
  const groups = craftPickerGroups(itemEnhancementTarget('weapon', sword, lookups), lookups, []);
  const labels = (query: string, heading: string) =>
    filterPickerGroups(groups, query)
      .find((group) => group.heading === heading)
      ?.options.map((entry) => entry.label) ?? [];
  const headings = (query: string) => filterPickerGroups(groups, query).map((group) => group.heading);

  it('narrows to a one-letter rune: the letter is a whole word', () => {
    for (const rune of ['I', 'U', 'N', 'A', 'E', 'O']) {
      expect(labels(`${rune.toLowerCase()} rune`, 'Rune Forging'), rune).toEqual([`${rune} Rune`]);
    }
    expect(labels('ko rune', 'Rune Forging')).toEqual(['Ko Rune']);
    // a longer word still matches anywhere: "ru" is in every rune's name
    expect(labels('ru', 'Rune Forging')).toContain('Ru Rune');
    expect(labels('rune fire', 'Rune Forging').length).toBeGreaterThan(0);
    expect(headings('strength').length).toBeGreaterThan(0);
    expect(labels('amazon', 'Skill Forging').length).toBeGreaterThan(0);
  });

  it('finds every kind by its name', () => {
    expect(headings('corruption')).toEqual(['Corruption']);
    expect(headings('anointment')).toEqual([expect.stringMatching(/^Anointment/)]);
    expect(headings('d-stoning')).toEqual(['D-stoning']);
    expect(headings('gem melding')).toEqual(['Gem melding']);
  });

  it('ignores a quote still being typed', () => {
    expect(labels('"ko', 'Rune Forging')).toEqual(['Ko Rune']);
    expect(filterPickerGroups(groups, '"')).toEqual(groups);
  });
});

describe('forging on a runeword (committed bundles)', () => {
  const runeword = { type: 'runeword', id: 1, base: { code: 'crs', name: 'Crystal Sword' } } as unknown as ItemRef;
  const magicRuneword = { ...runeword, magicBase: { v: 1, base: 'crs', q: 'magic', ilvl: 30, affixes: [] } } as unknown as ItemRef;
  const normal = itemEnhancementTarget('weapon', runeword, lookups);
  const magic = itemEnhancementTarget('weapon', magicRuneword, lookups);
  const forge = (kind: 'rune' | 'skill' | 'all' | 'stat'): CraftAnnotation => {
    const found = lookups.forgingList.find((entry) => entry.kind === kind && entry.bySlot.weapon !== undefined);
    if (found === undefined) throw new Error(kind);
    return { kind: 'forge', forge: kind, key: found.key };
  };

  it('marks the target of a runeword ref, magic with a magic base', () => {
    expect(normal.runeword).toBe('normal');
    expect(magic.runeword).toBe('magic');
    const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
    expect(itemEnhancementTarget('weapon', sword, lookups).runeword).toBeUndefined();
  });

  it('rejects every forging on a runeword, a magic one too (ESR 3.4: every weapon and armour row has nru)', () => {
    // cubemain 3.4: "Mag Stat Forging" and "All Skill Forging Magic" (weap / armo) gained nru, with their remove and
    // Crucible rows; patch note "You can no longer forge or unforge runewords, regardless if they're magic or not"
    for (const target of [normal, magic]) {
      for (const kind of ['rune', 'skill', 'all', 'stat'] as const) {
        expect(craftUnfitReason(forge(kind), target, lookups), kind).toBe(RUNEWORD_FORGING);
        expect(renderCraft(forge(kind), target, lookups), kind).toMatchObject({ lines: [], unfit: RUNEWORD_FORGING });
      }
    }
    // the same forgings fit the sword when it is no runeword
    const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
    for (const kind of ['rune', 'skill', 'all', 'stat'] as const) {
      expect(craftUnfitReason(forge(kind), itemEnhancementTarget('weapon', sword, lookups), lookups), kind).toBeUndefined();
    }
  });

  it('leaves the forging groups out of the picker, also with a stored forging (it stays listed, nothing replaces it)', () => {
    const forging = (target: typeof normal, existing: readonly CraftAnnotation[] = []) =>
      craftPickerGroups(target, lookups, existing)
        .map((group) => group.heading)
        .filter((heading) => heading.includes('Forging'));
    expect(forging(normal)).toEqual([]);
    expect(forging(magic)).toEqual([]);
    expect(forging(magic, [forge('all')])).toEqual([]);
    expect(forging(magic, [forge('stat')])).toEqual([]);
  });

  it('rejects any corruption and anointment on a runeword, magic ones too (every cubemain row has nru); D-stoning and melds fit', () => {
    const corruption: CraftAnnotation = { kind: 'corruption', slot: 'weapon', roll: 1 };
    const anointment: CraftAnnotation = { kind: 'anointment', itemType: normal.anointmentPools[0]?.slot ?? 'swor', roll: 1 };
    const dstone: CraftAnnotation = { kind: 'dstone', material: 'ppp', uses: 1 };
    const meld = lookups.stackingList.find((entry) => entry.kind === 'meld' && entry.bySlot.weapon !== undefined);
    for (const target of [normal, magic]) {
      expect(craftUnfitReason(corruption, target, lookups)).toBe(RUNEWORD_FORGING);
      expect(craftUnfitReason(anointment, target, lookups)).toBe(RUNEWORD_FORGING);
      expect(craftUnfitReason(dstone, target, lookups)).toBeUndefined();
      expect(craftUnfitReason({ kind: 'meld', material: meld?.material.code ?? '', uses: 1 }, target, lookups)).toBeUndefined();
      const headings = craftPickerGroups(target, lookups, []).map((group) => group.heading);
      expect(headings.some((heading) => heading.startsWith('Corruption') || heading.includes('nointment'))).toBe(false);
      expect(headings).toContain('D-stoning');
      expect(headings).toContain('Gem melding');
    }
    expect(renderCraft(corruption, normal, lookups)).toMatchObject({ lines: [], unfit: RUNEWORD_FORGING });
    // the same sword as a unique keeps both
    const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
    expect(craftUnfitReason(corruption, itemEnhancementTarget('weapon', sword, lookups), lookups)).toBeUndefined();
  });

  it('a gemword is a runeword (runes.txt): no corruption, no anointment, no forging, none of them offered', () => {
    const gemword = { type: 'gemword', id: 1, name: 'Holy', variant: 1 } as unknown as ItemRef;
    const target = itemEnhancementTarget('weapon', gemword, lookups);
    expect(target.runeword).toBe('normal');
    expect(craftUnfitReason({ kind: 'corruption', slot: 'weapon', roll: 1 }, target, lookups)).toBe(RUNEWORD_FORGING);
    expect(craftUnfitReason({ kind: 'anointment', itemType: 'swor', roll: 1 }, target, lookups)).toBe(RUNEWORD_FORGING);
    for (const kind of ['rune', 'skill', 'all', 'stat'] as const) {
      expect(craftUnfitReason(forge(kind), target, lookups), kind).toBe(RUNEWORD_FORGING);
    }
    const headings = craftPickerGroups(target, lookups, []).map((group) => group.heading);
    expect(
      headings.some((heading) => heading.startsWith('Corruption') || heading.includes('nointment') || heading.includes('Forging'))
    ).toBe(false);
    expect(headings).toContain('D-stoning');
  });
});

describe('forging groups and weapon subtypes (committed bundles)', () => {
  const base = (code: string) => {
    const found = bases.find((entry) => entry.code === code);
    if (found === undefined) throw new Error(code);
    return found;
  };
  const target = (code: string) => {
    const result = baseEnhancementTarget(base(code), typeByCode, lookups);
    if (result === undefined) throw new Error(code);
    return result;
  };
  const iRune: CraftAnnotation = { kind: 'forge', forge: 'rune', key: 'r01' };
  const option = lookups.forgings.get('rune:r01');

  it('splits the forgings into one group per kind and lists every rune, the Kanji runes included', () => {
    const groups = craftPickerGroups(slotEnhancementTarget('weapon', undefined, lookups), lookups, []);
    expect(groups.map((group) => group.heading).filter((heading) => heading.includes('Forging'))).toEqual([
      'Skill Forging',
      'All Skills Forging',
      'Stat Forging',
      'Rune Forging',
    ]);
    const runes = groups.find((group) => group.heading === 'Rune Forging')?.options ?? [];
    // 59 since ESR 3.4: the Wo rune forging (Indestructible, `rune:r46`) is gone from cubemain
    expect(runes).toHaveLength(59);
    expect(runes.at(-1)?.label).toBe('God Rune');
    expect(runes.every((entry) => entry.craft?.kind === 'forge')).toBe(true);
    const amulet = craftPickerGroups(slotEnhancementTarget('amulet', undefined, lookups), lookups, []).map((group) => group.heading);
    expect(amulet).toContain('Aura Forging');
  });

  it('gives a wand, a staff and an orb their own rune forging bonus, and a sword or the Mythical Arcane Staff the weapon one', () => {
    if (option === undefined) throw new Error('no I Rune forging');
    const weapon = ['+15% Enhanced Damage'];
    const caster = ['+30 Defense'];
    for (const [code, lines] of [
      ['wnd', caster],
      ['cst', caster],
      ['ob1', caster],
      ['m11', weapon],
      ['crs', weapon],
    ] as const) {
      expect(forgingBonus(option, target(code))?.lines, code).toEqual(lines);
      expect(renderCraft(iRune, target(code), lookups).lines, code).toEqual(lines);
      const runes = craftPickerGroups(target(code), lookups, []).find((group) => group.heading === 'Rune Forging')?.options;
      expect(runes?.find((entry) => entry.label === 'I Rune')?.detail, code).toBe(lines.join(', '));
    }
    expect(forgingBonus(option, target('wnd'))?.stats).toEqual([[31, 0, 30, 30]]);
    // A rune without a wand row falls through to the weapon row, as in the cube
    const ko = lookups.forgings.get('rune:r19');
    if (ko === undefined) throw new Error('no Ko Rune forging');
    expect(forgingBonus(ko, target('wnd'))?.lines).toEqual(ko.bySlot.weapon);
  });

  it('keeps the weapon bonus for an unknown base and says which items get another', () => {
    const unknown = renderCraft(iRune, slotEnhancementTarget('weapon', undefined, lookups), lookups);
    expect(unknown.lines).toEqual(['+15% Enhanced Damage']);
    expect(unknown.note).toBe('Wands, staves and orbs get another bonus (the Mythical Arcane Staff does not).');
    // FCR is the same on every weapon: no note
    expect(
      renderCraft({ kind: 'forge', forge: 'rune', key: 'r23' }, slotEnhancementTarget('weapon', undefined, lookups), lookups).note
    ).toBe(undefined);
    expect(renderCraft(iRune, target('wnd'), lookups).note).toBeUndefined();
  });
});

describe('a transformed glove, belt or boot (committed bundles)', () => {
  const base = (code: string): BaseItem => {
    const found = bases.find((entry) => entry.code === code);
    if (found === undefined) throw new Error(code);
    return found;
  };
  const sash = base('lbl');
  const target = enhancementTarget(sash, 'belt', lookups, { transformed: true });
  const plain = enhancementTarget(sash, 'belt', lookups);

  it('holds the three types, the item own first; other items and a false flag stay as they were', () => {
    expect(target).toMatchObject({
      transformed: true,
      corruptionSlot: 'belt',
      corruptionSlots: ['belt', 'gloves', 'boots'],
      families: ['belt', 'gloves', 'boots'],
    });
    expect(target.anointmentPools.map((pool) => pool.slot)).toEqual(['belt', 'glov', 'boot']);
    expect(plain).toMatchObject({ transformed: false, corruptionSlots: ['belt'], families: ['belt'] });
    // a helm or a quiver is never transformed, flag or not
    expect(enhancementTarget(base('cap'), 'helmet', lookups, { transformed: true })).toEqual(
      enhancementTarget(base('cap'), 'helmet', lookups)
    );
    expect(baseEnhancementTarget(base('aq2'), typeByCode, lookups, { transformed: true })?.transformed).toBe(false);
    // an unknown base in a build's boots slot (a custom item marked transformed)
    expect(slotEnhancementTarget('boots', undefined, lookups, { transformed: true })).toMatchObject({
      families: ['boots', 'gloves', 'belt'],
      transformed: true,
    });
    expect(itemEnhancementTarget('gloves', null, lookups, { transformed: true }).corruptionSlots).toEqual(['gloves', 'belt', 'boots']);
  });

  it('offers each kind once per type, own first, D-stoning once; picks of another type carry `as`', () => {
    const groups = craftPickerGroups(target, lookups, []);
    const headings = groups.map((group) => group.heading);
    expect(headings.slice(0, 6)).toEqual([
      'Corruption: as Belt',
      'Corruption: as Gloves',
      'Corruption: as Boots',
      'Anointment: as Belt',
      'Anointment: as Gloves',
      'Anointment: as Boots',
    ]);
    expect(headings).toContain('Rune Forging: as Gloves');
    expect(headings.filter((heading) => heading.startsWith('D-stoning'))).toEqual(['D-stoning']);
    expect(headings.slice(-3)).toEqual(['Gem melding: as Belt', 'Gem melding: as Gloves', 'Gem melding: as Boots']);
    const first = (heading: string) => groups.find((group) => group.heading === heading)?.options[0]?.craft;
    expect(first('Corruption: as Gloves')).toMatchObject({ kind: 'corruption', slot: 'gloves' });
    expect(first('Anointment: as Boots')).toMatchObject({ kind: 'anointment', itemType: 'boot' });
    expect(first('Gem melding: as Belt')).not.toHaveProperty('as');
    expect(first('Gem melding: as Boots')).toMatchObject({ kind: 'meld', as: 'boots' });
    expect(first('Rune Forging: as Gloves')).toMatchObject({ kind: 'forge', forge: 'rune', as: 'gloves' });
    expect(first('Rune Forging: as Belt')).not.toHaveProperty('as');
    // option ids stay unique across the groups (cmdk values)
    const ids = groups.flatMap((group) => group.options.map((option) => option.id));
    expect(new Set(ids).size).toBe(ids.length);
    // still one corruption, anointment and forging in all
    const has = craftPickerGroups(target, lookups, [
      { kind: 'corruption', slot: 'boots', roll: 1 },
      { kind: 'forge', forge: 'rune', key: 'r19', as: 'gloves' },
    ]).map((group) => group.heading);
    expect(has.some((heading) => heading.startsWith('Corruption') || heading.includes('Forging'))).toBe(false);
    expect(has).toContain('Anointment: as Belt');
    // the plain target keeps its headings
    expect(craftPickerGroups(plain, lookups, []).map((group) => group.heading)[0]).toBe('Corruption');
  });

  it('renders and fits each type: titles say "as Gloves", the plain item says why another type adds nothing', () => {
    const forge: CraftAnnotation = { kind: 'forge', forge: 'rune', key: 'r19', as: 'gloves' };
    const ko = lookups.forgings.get('rune:r19');
    expect(renderCraft(forge, target, lookups)).toMatchObject({ title: 'Rune Forging · Ko Rune · as Gloves', lines: ko?.bySlot.gloves });
    expect(forgingBonus(ko ?? crafting.forgings[0], target, 'gloves')?.lines).toEqual(ko?.bySlot.gloves);
    expect(renderCraft({ kind: 'corruption', slot: 'boots', roll: 1 }, target, lookups).title).toBe('Corruption · as Boots');
    expect(renderCraft({ kind: 'corruption', slot: 'belt', roll: 1 }, target, lookups).title).toBe('Corruption');
    const anointment = renderCraft({ kind: 'anointment', itemType: 'glov', roll: 1 }, target, lookups);
    expect(anointment.stale).toBe(false);
    expect(anointment.title).toMatch(/ · as Gloves$/);
    expect(craftUnfitReason(forge, plain)).toBe('Made as Gloves, and this item is not transformed, so nothing is added.');
    expect(craftUnfitReason({ kind: 'corruption', slot: 'boots', roll: 1 }, plain)).toBe(OTHER_KIND_CORRUPTION);
    expect(craftUnfitReason({ kind: 'corruption', slot: 'helm', roll: 1 }, target)).toBe(OTHER_KIND_CORRUPTION);
    expect(renderCraft(forge, plain, lookups)).toMatchObject({ title: 'Rune Forging · Ko Rune · as Gloves', lines: [] });
  });

  it('D-stoning has the same rows for the three types (no `as` needed)', () => {
    for (const option of crafting.stacking.filter((entry) => entry.kind === 'dstone')) {
      const [gloves, belt, boots] = (['gloves', 'belt', 'boots'] as const).map((family) => JSON.stringify(option.bySlot[family]));
      expect([belt, boots], option.material.code).toEqual([gloves, gloves]);
    }
  });

  it('counts melds of every type on one counter (10 on a non-weapon), +4 level requirement each, other rows per type', () => {
    const ruby = lookups.stacking.get('meld:grb:');
    expect(ruby?.bySlot.gloves?.lines).not.toEqual(ruby?.bySlot.boots?.lines);
    const crafts: CraftAnnotation[] = [
      { kind: 'meld', material: 'grb', uses: 4 },
      { kind: 'meld', material: 'grb', uses: 4, as: 'gloves' },
      { kind: 'meld', material: 'grb', uses: 4, as: 'boots' },
    ];
    const rendered = renderCrafts(crafts, target, lookups);
    expect(rendered.map((entry) => entry.title)).toEqual([
      'Gem melding · Perfect Ruby ×4',
      'Gem melding · Perfect Ruby ×4 · as Gloves',
      'Gem melding · Perfect Ruby ×4 · as Boots',
    ]);
    expect(rendered[0].lines).toEqual([...(ruby?.bySlot.belt?.lines ?? []), '+16 Level Required']);
    expect(rendered[1].lines).toEqual([...(ruby?.bySlot.gloves?.lines ?? []), '+16 Level Required']);
    // 4 + 4 + 2: the eleventh meld finds no row
    expect(rendered[2].lines.at(-1)).toBe('+8 Level Required');
    expect(rendered[2].unused).toBe('Only 2 of the 4 uses add anything: after that no cube recipe applies to this item.');
  });

  it('keeps melds of different types apart and one forging in all', () => {
    const meld: CraftAnnotation = { kind: 'meld', material: 'grb', uses: 1 };
    let list = addCraft([], meld);
    list = addCraft(list, { ...meld, as: 'boots' });
    list = addCraft(list, { ...meld, as: 'boots' });
    expect(list).toEqual([meld, { ...meld, as: 'boots', uses: 2 }]);
    const forged = addCraft(addCraft([], { kind: 'forge', forge: 'rune', key: 'r19' }), {
      kind: 'forge',
      forge: 'rune',
      key: 'r20',
      as: 'gloves',
    });
    expect(forged).toEqual([{ kind: 'forge', forge: 'rune', key: 'r20', as: 'gloves' }]);
  });
});

describe('transformed items meet the runeword and family-row rules (committed bundles)', () => {
  const sharkGloves = bases.find((entry) => entry.code === 'xvg');
  if (sharkGloves === undefined) throw new Error('xvg');
  // Perfect Ruby melding without its belt row: an option a transformed item's `as` family has no row for
  const ruby = crafting.stacking.find((entry) => entry.kind === 'meld' && entry.material.code === 'grb');
  if (ruby === undefined) throw new Error('grb');
  const { belt: _belt, ...noBelt } = ruby.bySlot;
  const trimmed = craftLookups(
    { ...crafting, stacking: crafting.stacking.map((entry) => (entry === ruby ? { ...ruby, bySlot: noBelt } : entry)) },
    enhance,
    bases
  );
  const target = enhancementTarget(sharkGloves, 'gloves', trimmed, { transformed: true });

  it('judges a forging or meld by the family it was made as, naming that family', () => {
    expect(craftUnfitReason({ kind: 'meld', material: 'grb', uses: 1 }, target, trimmed)).toBeUndefined();
    expect(craftUnfitReason({ kind: 'meld', material: 'grb', uses: 1, as: 'boots' }, target, trimmed)).toBeUndefined();
    expect(craftUnfitReason({ kind: 'meld', material: 'grb', uses: 1, as: 'belt' }, target, trimmed)).toBe('Cannot be applied to a belt.');
    // with the real data a belt meld on transformed gloves fits (not "Cannot be applied to gloves.")
    expect(
      craftUnfitReason(
        { kind: 'meld', material: 'grb', uses: 1, as: 'belt' },
        enhancementTarget(sharkGloves, 'gloves', lookups, { transformed: true }),
        lookups
      )
    ).toBeUndefined();
    const groups = craftPickerGroups(target, trimmed, []);
    const labels = (heading: string) => groups.find((group) => group.heading === heading)?.options.map((option) => option.label) ?? [];
    expect(labels('Gem melding: as Belt')).not.toContain(ruby.material.label);
    expect(labels('Gem melding: as Boots')).toContain(ruby.material.label);
  });

  it('a runeword is never transformed: the flag is ignored and the runeword forging rule holds', () => {
    const runeword = { type: 'runeword', id: 1, base: { code: 'xvg', name: 'Sharkskin Gloves' } } as unknown as ItemRef;
    const rw = itemEnhancementTarget('gloves', runeword, lookups, { transformed: true });
    expect(rw).toMatchObject({ transformed: false, runeword: 'normal', families: ['gloves'], corruptionSlots: ['gloves'] });
    expect(craftUnfitReason({ kind: 'forge', forge: 'rune', key: 'r19' }, rw, lookups)).toBe('Cannot be applied to a runeword.');
    expect(craftPickerGroups(rw, lookups, []).some((group) => / as /.test(group.heading) || group.heading === 'Rune Forging')).toBe(false);
    expect(baseEnhancementTarget(sharkGloves, typeByCode, lookups, { transformed: true, runeword: 'magic' })?.transformed).toBe(false);
  });

  it('finds the groups of one type by "belt" / "as belt" and keeps the one-letter rule', () => {
    const groups = craftPickerGroups(enhancementTarget(sharkGloves, 'gloves', lookups, { transformed: true }), lookups, []);
    const headings = (query: string) => filterPickerGroups(groups, query).map((group) => group.heading);
    const asBelt = headings('as belt');
    expect(asBelt).toContain('Corruption: as Belt');
    expect(asBelt).toContain('Anointment: as Belt');
    expect(asBelt).toContain('Rune Forging: as Belt');
    expect(asBelt).toContain('Gem melding: as Belt');
    expect(asBelt.some((heading) => heading.endsWith('as Gloves') || heading.endsWith('as Boots'))).toBe(false);
    expect(headings('melding as boots')).toEqual(['Gem melding: as Boots']);
    const iRune = filterPickerGroups(groups, 'i rune as belt').flatMap((group) => group.options.map((option) => option.label));
    expect(iRune).toEqual(['I Rune']);
  });
});

describe('Maple Leaves (committed bundles)', () => {
  const base = (code: string) => {
    const found = bases.find((entry) => entry.code === code);
    if (found === undefined) throw new Error(code);
    return found;
  };
  const target = (code: string, mapled = false) => {
    const found = baseEnhancementTarget(base(code), typeByCode, lookups, { mapled });
    if (found === undefined) throw new Error(code);
    return found;
  };

  it('marks the target only when asked, also for a runeword or a transformed item', () => {
    expect(target('crs').mapled).toBeUndefined();
    expect(target('crs', true).mapled).toBe(true);
    expect(baseEnhancementTarget(base('xvg'), typeByCode, lookups, { mapled: true, transformed: true })).toMatchObject({
      mapled: true,
      transformed: true,
    });
    expect(baseEnhancementTarget(base('crs'), typeByCode, lookups, { mapled: true, runeword: 'magic' })).toMatchObject({
      mapled: true,
      runeword: 'magic',
    });
  });

  it('takes 1 per recipe off a weapon and 2 off armour, rings and amulets; no row takes a quiver', () => {
    expect(mapleLeafStep(target('crs'))).toBe(1);
    expect(mapleLeafStep(target('xvg'))).toBe(2);
    expect(mapleLeafStep(target('rin'))).toBe(2);
    expect(mapleLeafStep(target('amu'))).toBe(2);
    expect(mapleLeafStep(target('aq2'))).toBeUndefined();
    expect(mapleLeafCount(12, target('crs'))).toBe(12);
    expect(mapleLeafCount(48, target('xvg'))).toBe(24);
    expect(mapleLeafCount(7, target('xvg'))).toBe(4);
    // an unknown base: by the slot family
    expect(mapleLeafStep(slotEnhancementTarget('weapon', undefined, lookups))).toBe(1);
    expect(mapleLeafStep(slotEnhancementTarget('helmet', undefined, lookups))).toBe(2);
  });

  it("says the D-stoning's level requirement was removed", () => {
    const dstone: CraftAnnotation = { kind: 'dstone', material: 'hh2', uses: 6 };
    const plain = renderCrafts([dstone], target('crs'), lookups)[0];
    const mapled = renderCrafts([dstone], target('crs', true), lookups)[0];
    const level = plain?.lines.at(-1) ?? '';
    expect(level).toMatch(/^\+\d+ Level Required$/);
    expect(mapled?.lines.at(-1)).toBe(`${level}: removed with Maple Leaves`);
    expect(mapled?.lines.slice(0, -1)).toEqual(plain?.lines.slice(0, -1));
  });
});

describe('second anointment (committed bundles)', () => {
  const sword = { type: 'unique', id: 1, snapshot: { baseItem: 'Crystal Sword' } } as unknown as ItemRef;
  const target = itemEnhancementTarget('weapon', sword, lookups);
  const pool = target.anointmentPools[0];
  if (pool === undefined) throw new Error('no sword pool');
  const outcomes = lookups.anointmentByPool.get(pool.slot) ?? [];
  const anoint = (roll: number, itemType = pool.slot): CraftAnnotation => ({ kind: 'anointment', itemType, roll });
  const socketed = pool.socketedRollRange ?? 0;

  it('pools of weapons and armour have the Sanctimonious second anointment, rings and amulets none', () => {
    expect(pool.secondPerk).toEqual({ title: 'Sanctimonious', tree: 'Blacksmith' });
    expect(socketed).toBe(pool.rollRange - 1);
    const ring = itemEnhancementTarget('ring1', { type: 'unique', id: 1, snapshot: { baseItem: 'Ring' } } as unknown as ItemRef, lookups);
    expect(ring.anointmentPools[0]?.secondPerk).toBeUndefined();
  });

  it('offers the first pool again once the item has one anointment, as second picks', () => {
    expect(secondAnointmentGroups(target, lookups, [])).toEqual([]);
    const groups = craftPickerGroups(target, lookups, [anoint(1)]);
    const second = groups.filter((group) => group.heading.startsWith('Second anointment'));
    expect(second.map((group) => group.heading)).toEqual([`Second anointment · ${pool.label}`]);
    expect(second[0]?.options).toHaveLength(outcomes.length);
    expect(second[0]?.options.every((option) => option.second === true && option.craft?.kind === 'anointment')).toBe(true);
    // the first anointment's own groups stay out (it is there)
    expect(groups.some((group) => group.heading.startsWith('Anointment'))).toBe(false);
    // two: nothing more to add
    expect(craftPickerGroups(target, lookups, [anoint(1), anoint(2)]).some((group) => /anointment/i.test(group.heading))).toBe(false);
  });

  it('leaves the Socketed outcome out of the second pick when the first is the Socketed outcome', () => {
    const options = secondAnointmentGroups(target, lookups, [anoint(pool.rollRange)])[0]?.options ?? [];
    expect(options).toHaveLength(socketed);
    expect(options.some((option) => option.craft?.kind === 'anointment' && option.craft.roll > socketed)).toBe(false);
  });

  it('adds a second pick after the first, replaces the second when there are two, a plain pick replaces the first', () => {
    const one = [anoint(1)];
    const two = addCraft(one, anoint(2), { second: true });
    expect(two).toEqual([anoint(1), anoint(2)]);
    expect(addCraft(two, anoint(3), { second: true })).toEqual([anoint(1), anoint(3)]);
    expect(addCraft(two, anoint(3))).toEqual([anoint(3), anoint(2)]);
    expect(replaceCraft(two, 1, anoint(4))).toEqual([anoint(1), anoint(4)]);
    // a full list takes no new entry
    const full: CraftAnnotation[] = [
      anoint(1),
      ...Array.from({ length: CRAFTS_MAX_PER_SLOT - 1 }, () => ({ kind: 'dstone', material: 'hh2', uses: 1 }) as const),
    ];
    expect(addCraft(full, anoint(2), { second: true })).toBe(full);
  });

  describe('only anointments that fit the item count as first and second', () => {
    // an anointment of another item's pool (left from an untransformed item, another base)
    const otherPool = lookups.anointmentSlots.find((entry) => entry.slot !== pool.slot && entry.group !== pool.group);
    if (otherPool === undefined) throw new Error('no other pool');
    const unfit = anoint(1, otherPool.slot);
    const fitting = anoint(2);
    const titles = (crafts: readonly CraftAnnotation[]) => renderCrafts(crafts, target, lookups).map((entry) => entry.title);
    const anointmentHeadings = (crafts: readonly CraftAnnotation[]) =>
      craftPickerGroups(target, lookups, crafts)
        .map((group) => group.heading)
        .filter((heading) => /anointment/i.test(heading));

    it('[unfit, fitting]: the fitting one is the first; the second pick is added, the unfit one stays', () => {
      const list = [unfit, fitting];
      expect(isSecondAnointment(list, 1, target)).toBe(false);
      expect(isSecondAnointment(list, 0, target)).toBe(false);
      expect(titles(list)[1]?.startsWith('Anointment')).toBe(true);
      expect(renderCrafts(list, target, lookups)[1]?.perk).toBeUndefined();
      expect(anointmentHeadings(list)).toEqual([`Second anointment · ${pool.label}`]);
      expect(addCraft(list, anoint(3), { second: true, target })).toEqual([unfit, fitting, anoint(3)]);
      // a first pick replaces the fitting one, never the unfit one
      expect(addCraft(list, anoint(3), { target })).toEqual([unfit, anoint(3)]);
    });

    it('[fitting, unfit]: the unfit one is no second anointment', () => {
      const list = [fitting, unfit];
      expect(isSecondAnointment(list, 1, target)).toBe(false);
      expect(titles(list)[1]?.startsWith('Second')).toBe(false);
      expect(anointmentOrderReason(list, 1, target)).toBeUndefined();
      expect(addCraft(list, anoint(3), { second: true, target })).toEqual([fitting, unfit, anoint(3)]);
    });

    it('[unfit, unfit]: no first anointment; a first pick is added after them', () => {
      const list = [unfit, unfit];
      expect(anointmentHeadings(list)).toEqual([`Anointment · ${pool.label}`]);
      expect(addCraft(list, fitting, { target })).toEqual([unfit, unfit, fitting]);
      expect(titles([...list, fitting])[2]?.startsWith('Anointment')).toBe(true);
    });

    it('three entries: [fitting, unfit, fitting] has its second at index 2, a second pick replaces it', () => {
      const list = [fitting, unfit, anoint(3)];
      expect(isSecondAnointment(list, 2, target)).toBe(true);
      expect(titles(list)[2]?.startsWith('Second anointment')).toBe(true);
      expect(addCraft(list, anoint(4), { second: true, target })).toEqual([fitting, unfit, anoint(4)]);
      // a third fitting one is the third
      expect(anointmentOrderReason([...list, anoint(5)], 3, target)).toBe(THIRD_ANOINTMENT);
    });
  });

  it('titles the second "Second anointment" with the perk note, and both add', () => {
    const [first, second] = renderCrafts([anoint(1), anoint(2)], target, lookups);
    expect(first?.title.startsWith('Anointment')).toBe(true);
    expect(first?.perk).toBeUndefined();
    expect(second?.title.startsWith('Second anointment')).toBe(true);
    expect(second).toMatchObject({
      perk: { title: 'Sanctimonious', tree: 'Blacksmith' },
      note: 'A second anointment needs the Blacksmith perk Sanctimonious.',
    });
    expect(second?.unfit).toBeUndefined();
    expect(second?.lines.length).toBeGreaterThan(0);
    // the same outcome twice is allowed by the rows
    expect(anointmentOrderReason([anoint(1), anoint(1)], 1, target)).toBeUndefined();
  });

  it('rejects a third anointment, a second on a ring, two Socketed outcomes', () => {
    const three = [anoint(1), anoint(2), anoint(3)];
    expect(anointmentOrderReason(three, 2, target)).toBe(THIRD_ANOINTMENT);
    expect(renderCrafts(three, target, lookups)[2]).toMatchObject({ lines: [], unfit: THIRD_ANOINTMENT });
    expect(craftUnfitReasonAt(three, 2, target, lookups)).toBe(THIRD_ANOINTMENT);
    const ring = itemEnhancementTarget('ring1', { type: 'unique', id: 1, snapshot: { baseItem: 'Ring' } } as unknown as ItemRef, lookups);
    const ringPool = ring.anointmentPools[0]?.slot ?? '';
    expect(anointmentOrderReason([anoint(1, ringPool), anoint(2, ringPool)], 1, ring)).toBe(NO_SECOND_ANOINTMENT);
    const sockets = [anoint(pool.rollRange), anoint(pool.rollRange)];
    expect(anointmentOrderReason(sockets, 1, target)).toBe(SECOND_SOCKETED);
    expect(anointmentOrderReason([anoint(pool.rollRange), anoint(1)], 1, target)).toBeUndefined();
  });

  it("a transformed glove, belt or boot offers each type's pool for the second (not verified in game)", () => {
    const sharkGloves = bases.find((entry) => entry.code === 'xvg');
    const gloves = enhancementTarget(sharkGloves, 'gloves', lookups, { transformed: true });
    const own = gloves.anointmentPools[0]?.slot ?? '';
    const headings = secondAnointmentGroups(gloves, lookups, [anoint(1, own)]).map((group) => group.heading);
    expect(headings).toEqual(['Second anointment: as Gloves', 'Second anointment: as Belt', 'Second anointment: as Boots']);
    const belt = gloves.anointmentPools[1]?.slot ?? '';
    expect(anointmentOrderReason([anoint(1, own), anoint(1, belt)], 1, gloves)).toBeUndefined();
    expect(renderCrafts([anoint(1, own), anoint(1, belt)], gloves, lookups)[1]?.title).toMatch(/^Second anointment.* · as Belt$/);
    // the "not verified" line: offered (one anointment) or chosen (two); never without the flag or an anointment
    expect(otherTypeSecondAnointment(gloves, lookups, [anoint(1, own)])).toBe(true);
    expect(otherTypeSecondAnointment(gloves, lookups, [anoint(1, own), anoint(1, belt)])).toBe(true);
    expect(otherTypeSecondAnointment(gloves, lookups, [])).toBe(false);
    const plainGloves = enhancementTarget(sharkGloves, 'gloves', lookups);
    expect(otherTypeSecondAnointment(plainGloves, lookups, [anoint(1, own)])).toBe(false);
  });
});

describe('one meld, one identity: `as` the own family is no `as` (committed bundles)', () => {
  const sash = { type: 'unique', id: 1, snapshot: { baseItem: 'Sash', category: 'Belt' } } as unknown as ItemRef;
  const belt = itemEnhancementTarget('belt', sash, lookups, { transformed: true });
  const meld = (as?: 'belt' | 'boots'): CraftAnnotation => ({
    kind: 'meld',
    material: 'ggb',
    uses: 1,
    ...(as === undefined ? {} : { as }),
  });

  it('keys a meld as the target own family like one without `as`; another type stays its own entry', () => {
    expect(belt.families).toEqual(['belt', 'gloves', 'boots']);
    expect(craftIdentity(meld('belt'), belt)).toBe(craftIdentity(meld(), belt));
    expect(craftIdentity(meld('boots'), belt)).not.toBe(craftIdentity(meld(), belt));
    // without the target, as stored
    expect(craftIdentity(meld('belt'))).not.toBe(craftIdentity(meld()));
  });

  it('adds a use to the entry made as the own family, whichever way it was stored', () => {
    expect(addCraft([meld('belt')], meld(), { target: belt })).toEqual([{ ...meld('belt'), uses: 2 }]);
    expect(addCraft([meld()], meld('boots'), { target: belt })).toEqual([meld(), meld('boots')]);
    // the picker never writes the own family
    const melds = craftPickerGroups(belt, lookups, []).find((group) => group.heading === 'Gem melding: as Belt');
    expect(melds?.options.every((option) => option.craft?.kind === 'meld' && option.craft.as === undefined)).toBe(true);
  });
});

describe('an unfit corruption keeps its type in the title (committed bundles)', () => {
  it('a boots corruption on a belt that is no longer transformed: "Corruption · as Boots", nothing added', () => {
    const sash = { type: 'unique', id: 1, snapshot: { baseItem: 'Sash', category: 'Belt' } } as unknown as ItemRef;
    const plain = itemEnhancementTarget('belt', sash, lookups);
    const corruption: CraftAnnotation = { kind: 'corruption', slot: 'boots', roll: 1 };
    expect(renderCraft(corruption, plain, lookups)).toMatchObject({ title: 'Corruption · as Boots', unfit: OTHER_KIND_CORRUPTION });
    // a weapon corruption on the belt is of no glove, belt or boot type: no type in the title
    expect(renderCraft({ kind: 'corruption', slot: 'weapon', roll: 1 }, plain, lookups).title).toBe('Corruption');
  });
});

describe('craftChipTitle', () => {
  it("adds a corruption's or sanctification's first line; other kinds keep their title", () => {
    const rendered = { title: 'Corruption', lines: ['+1 to All Skills', '+10% FCR'] };
    expect(craftChipTitle({ kind: 'corruption', slot: 'weapon', roll: 1 }, rendered)).toBe('Corruption · +1 to All Skills');
    expect(craftChipTitle({ kind: 'sanctification', roll: 3 }, { title: 'Sanctification', lines: ['+5 to Life'] })).toBe(
      'Sanctification · +5 to Life'
    );
    expect(craftChipTitle({ kind: 'corruption', slot: 'weapon', roll: 1 }, { title: 'Corruption', lines: [] })).toBe('Corruption');
    expect(craftChipTitle({ kind: 'anointment', itemType: 'jave', roll: 1 }, { title: 'Anointment · of Storms', lines: ['x'] })).toBe(
      'Anointment · of Storms'
    );
  });
});

describe('unique-only bases bases.json leaves out (committed bundles)', () => {
  const names = gameData<StashNamesBundle>('stashnames.json').bases;
  const full = craftLookups(crafting, enhance, bases, { names, types });
  const azurewrath = { type: 'unique', id: 989, snapshot: { name: 'Azurewrath', baseItem: 'Phase Blade', category: 'Sword' } };
  const shako = { type: 'unique', id: 1, snapshot: { name: 'Harlequin Crest', baseItem: 'Shako', category: 'Helm' } };

  it('knows the base names bases.json lacks by their types, and none it has', () => {
    expect(bases.some((base) => base.name === 'Phase Blade')).toBe(false);
    expect(full.typesByBaseName.get('phase blade')?.at(0)).toBe('swor');
    expect(full.typesByBaseName.get('shako')?.at(0)).toBe('helm');
    expect(full.typesByBaseName.has('crystal sword')).toBe(false);
    expect(lookups.typesByBaseName.size).toBe(0);
  });

  it("gives a unique on one its type's anointment pool instead of the slot's every pool", () => {
    const target = itemEnhancementTarget('weapon', azurewrath as unknown as ItemRef, full);
    expect(target.base).toBeUndefined();
    expect(target.anointmentPools.map((pool) => pool.slot)).toEqual(['swor']);
    expect(target.families).toEqual(['weapon']);
    expect(itemEnhancementTarget('helmet', shako as unknown as ItemRef, full).anointmentPools.map((pool) => pool.slot)).toEqual(['helm']);
    // without the two bundles: the slot family's pools to choose from, as before
    expect(itemEnhancementTarget('weapon', azurewrath as unknown as ItemRef, lookups).anointmentPools.length).toBeGreaterThan(1);
  });
});
