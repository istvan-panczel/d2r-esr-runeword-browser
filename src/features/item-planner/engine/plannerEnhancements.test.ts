import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { CraftAnnotation } from '@/features/builds/buildData';
import { craftLookups, enhancementTarget, type CraftPickerGroup } from '@/features/builds/utils/crafts';
import type { BasesBundle, CraftingBundle, EnhanceBundle } from '@/features/game-data/engine/schema';
import {
  anointmentReplacePicker,
  enhancementBlocks,
  entryTitle,
  groupEnhancements,
  isStackingKind,
  setOutcomeChance,
  setOutcomeRoll,
  type EnhancementBlock,
} from './plannerEnhancements';

const gameData = <T>(file: string): T => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;
const bases = gameData<BasesBundle>('bases.json').bases;
const lookups = craftLookups(gameData<CraftingBundle>('crafting.json'), gameData<EnhanceBundle>('enhance.json'), bases);

const CRAFTS: CraftAnnotation[] = [
  { kind: 'dstone', material: 'x', uses: 2 },
  { kind: 'forge', forge: 'rune', key: 'r19' },
  { kind: 'meld', material: 'y', uses: 1 },
  { kind: 'corruption', slot: 'body', roll: 3 },
  { kind: 'dstone', material: 'z', uses: 1 },
];

describe('groupEnhancements', () => {
  it('groups by kind in the fixed order, keeping each entry’s index', () => {
    expect(groupEnhancements(CRAFTS).map((group) => [group.label, group.entries.map((entry) => entry.index)])).toEqual([
      ['Corruption', [3]],
      ['Forging', [1]],
      ['D-stoning (Dragon Stones)', [0, 4]],
      ['Gem melding', [2]],
    ]);
    expect(groupEnhancements([])).toEqual([]);
  });

  it('marks D-stoning and gem melds as stacking kinds', () => {
    expect(
      ['corruption', 'anointment', 'forge', 'dstone', 'meld'].filter((kind) => isStackingKind(kind as CraftAnnotation['kind']))
    ).toEqual(['dstone', 'meld']);
  });
});

describe('enhancementBlocks', () => {
  const armour = bases.find((base) => base.code === 'xtp'); // Mage Plate
  const target = enhancementTarget(armour, 'armor', lookups);

  it('gives each kind a picker of only that kind, in the fixed order', () => {
    const blocks = enhancementBlocks(target, lookups, []);
    expect(blocks.map((block) => block.kind)).toEqual(['corruption', 'anointment', 'forge', 'dstone', 'meld']);
    for (const block of blocks) {
      const kinds = new Set(block.picker.flatMap((group) => group.options.map((option) => option.craft?.kind ?? 'pool')));
      expect([...kinds]).toEqual([block.kind]);
    }
  });

  it('puts every forging kind group in the Forging block', () => {
    const forging = enhancementBlocks(target, lookups, []).find((block) => block.kind === 'forge');
    expect(forging?.picker.map((group) => group.heading)).toEqual(['Skill Forging', 'All Skills Forging', 'Stat Forging', 'Rune Forging']);
    // 59 since ESR 3.4: the Wo rune forging (Indestructible, `rune:r46`) is gone from cubemain
    expect(forging?.picker.find((group) => group.heading === 'Rune Forging')?.options).toHaveLength(59);
  });

  it('keeps offering a one-choice kind that is set (a pick replaces it) and lists the entries in their block', () => {
    const corruption = lookups.corruptionBySlot.get('body')?.[0];
    if (corruption === undefined) throw new Error('no body corruption in the data');
    const crafts: CraftAnnotation[] = [{ kind: 'corruption', slot: 'body', roll: corruption.roll }];
    const block = enhancementBlocks(target, lookups, crafts).find((entry) => entry.kind === 'corruption');
    expect(block?.entries).toEqual([{ craft: crafts[0], index: 0 }]);
    expect(block?.picker.flatMap((group) => group.options).length).toBeGreaterThan(1);
  });

  it('leaves out a kind with nothing to offer and no entry, but shows an entry of it', () => {
    const none = craftLookups(undefined, undefined, bases);
    expect(enhancementBlocks(enhancementTarget(armour, 'armor', none), none, [])).toEqual([]);
    const forge: CraftAnnotation = { kind: 'forge', forge: 'rune', key: 'r19' };
    expect(enhancementBlocks(enhancementTarget(armour, 'armor', none), none, [forge])).toEqual([
      { kind: 'forge', label: 'Forging', entries: [{ craft: forge, index: 0 }], picker: [], second: [] },
    ]);
  });
});

describe('enhancementBlocks on a quiver', () => {
  const arrows = bases.find((base) => base.code === 'aq2');
  const target = enhancementTarget(arrows, 'shield', lookups);

  it('offers only the quiver corruptions', () => {
    const blocks = enhancementBlocks(target, lookups, []);
    expect(blocks.map((block) => block.kind)).toEqual(['corruption']);
    const options = blocks[0]?.picker.flatMap((group) => group.options) ?? [];
    expect(options).toHaveLength(30);
    expect(options.every((option) => option.craft?.kind === 'corruption' && option.craft.slot === 'quiver')).toBe(true);
  });

  it('keeps a stored kind the quiver cannot take in its block (to be removed), without a picker', () => {
    const forge: CraftAnnotation = { kind: 'forge', forge: 'rune', key: 'r19' };
    expect(enhancementBlocks(target, lookups, [forge]).map((block) => [block.kind, block.entries.length, block.picker.length])).toEqual([
      ['corruption', 0, 1],
      ['forge', 1, 0],
    ]);
  });
});

describe('entryTitle', () => {
  it('drops the kind its heading already says', () => {
    expect(entryTitle('Corruption')).toBeNull();
    expect(entryTitle('Anointment · of Abyss')).toBe('of Abyss');
    expect(entryTitle("D-stoning · Spider's Silk ×2")).toBe("Spider's Silk ×2");
    expect(entryTitle('Gem melding · Perfect Ruby ×1')).toBe('Perfect Ruby ×1');
    expect(entryTitle('Skill Forging · Amazon')).toBe('Skill Forging · Amazon');
    // stale titles keep their ids
    expect(entryTitle('Corruption (roll 3)')).toBe('Corruption (roll 3)');
    // a transformed item's corruption keeps a title that reads as one; other kinds keep the type after their choice
    expect(entryTitle('Corruption · as Belt')).toBe('Corruption as Belt');
    expect(entryTitle('Gem melding · Perfect Ruby ×6 · as Boots')).toBe('Perfect Ruby ×6 · as Boots');
  });
});

describe('setOutcomeRoll / setOutcomeChance', () => {
  const ranged = { min: 150, max: 200, stats: [[17, 0, 150, 200]] as [number, number, number, number][] };
  const chance = { min: 2, max: 3, chance: 25, stats: [[127, 0, 2, 3]] as [number, number, number, number][] };
  const list: CraftAnnotation[] = [
    { kind: 'meld', material: 'y', uses: 1 },
    { kind: 'corruption', slot: 'weapon', roll: 1 },
  ];

  it('writes every entry, the others at their defaults, and clamps the roll', () => {
    expect(setOutcomeRoll(list, 1, [ranged, chance], 0, 160)[1]).toEqual({ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [160, 0] });
    expect(setOutcomeRoll(list, 1, [ranged], 0, 999)[1]).toEqual({ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [200] });
    expect(setOutcomeRoll(list, 0, [ranged], 0, 160)).toEqual(list);
    expect(setOutcomeRoll(list, 1, [ranged], 3, 160)).toBe(list);
  });

  it('marks a chance mod rolled at its best roll, or not rolled (0)', () => {
    const rolled = setOutcomeChance(list, 1, [ranged, chance], 1, true);
    expect(rolled[1]).toEqual({ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [200, 3] });
    expect(setOutcomeChance(rolled, 1, [ranged, chance], 1, false)[1]).toEqual({
      kind: 'corruption',
      slot: 'weapon',
      roll: 1,
      rolls: [200, 0],
    });
    expect(setOutcomeChance(list, 1, [ranged, chance], 0, true)).toBe(list);
  });

  it('leaves an ESR 3.2 anointment alone (it has no rolls)', () => {
    const legacy: CraftAnnotation[] = [{ kind: 'anointment', pool: 'weapon', roll: 1 }];
    expect(setOutcomeRoll(legacy, 0, [ranged], 0, 160)).toEqual(legacy);
  });
});

describe('anointmentReplacePicker', () => {
  const armour = bases.find((base) => base.code === 'xtp'); // Mage Plate
  const pool = enhancementTarget(armour, 'armor', lookups).anointmentPools[0]?.slot ?? '';
  const anoint = (roll: number): CraftAnnotation => ({ kind: 'anointment', itemType: pool, roll });
  const picker: CraftPickerGroup[] = [{ heading: 'Anointment', options: [] }];

  it('counts only fitting anointments before the entry (isFittingAnointment)', () => {
    // on a runeword every anointment fits its pool but cannot be applied (craftUnfitReason): none is a first one,
    // so the second entry is replaced from the first's picker, not left without one
    const runeword = enhancementTarget(armour, 'armor', lookups, { runeword: 'normal' });
    const block: EnhancementBlock = { kind: 'anointment', label: 'Anointment', entries: [], picker, second: [] };
    expect(anointmentReplacePicker(block, runeword, lookups, [anoint(1), anoint(2)], 1)).toBe(picker);
    // a plain item: the second entry gets the second anointment's picker (or none), never the first's
    const plain = enhancementTarget(armour, 'armor', lookups);
    expect(anointmentReplacePicker(block, plain, lookups, [anoint(1), anoint(2)], 1)).not.toBe(picker);
  });
});
