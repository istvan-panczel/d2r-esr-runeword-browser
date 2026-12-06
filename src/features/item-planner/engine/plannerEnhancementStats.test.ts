import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { CraftAnnotation } from '@/features/builds/buildData';
import { craftLookups, enhancementTarget } from '@/features/builds/utils/crafts';
import type { BaseItem, BasesBundle, CraftingBundle, EnhanceBundle } from '@/features/game-data/engine/schema';
import type { StashStat } from '@/features/stash/parser/types';
import {
  chanceRolled,
  corruptionBonusFor,
  defaultOutcomeRolls,
  enhancementSources,
  outcomeMods,
  type EnhancementItem,
} from './plannerEnhancementStats';

// The committed bundles (ESR 3.3.04).
// PINNED to ESR 3.3.04's enhance.json / crafting.json values (corruption roll 1 on weapons, the sword anointment
// of Fury, Ri Rune forging, Forging Hammer / Holy Symbol / Perfect Skull steps). When a test fails after an ESR update:
// look the enhancement up on /enhancements (corruption, anointment) or /crafting (forging, D-stoning, melds); when the
// page shows the new value the data changed, not the code: re-pin the number here (the expect's message says which).
const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf8')) as T;
const enhance = json<EnhanceBundle>('enhance.json');
const bases = json<BasesBundle>('bases.json').bases;
const lookups = craftLookups(json<CraftingBundle>('crafting.json'), enhance, bases);
const baseOf = (code: string): BaseItem => {
  const base = bases.find((entry) => entry.code === code);
  if (base === undefined) throw new Error(code);
  return base;
};

/** A magic Dimensional Blade (exceptional one-handed sword), the owner's example */
const SWORD: EnhancementItem = { target: enhancementTarget(baseOf('9cr'), 'weapon', lookups), quality: 'magic' };
const HELM: EnhancementItem = { target: enhancementTarget(baseOf('hlm'), 'helmet', lookups), quality: 'rare' };
/** A magic quiver (Arrows): its slot family is the shield's, its enhancements are its own corruptions only */
const ARROWS: EnhancementItem = { target: enhancementTarget(baseOf('aq2'), 'shield', lookups), quality: 'magic' };

const sumOf = (stats: readonly StashStat[], id: number) =>
  stats.filter((stat) => stat.id === id).reduce((sum, stat) => sum + stat.value, 0);
const ED = 17;
const LEVEL_REQ = 92;

/** The roll of an outcome with this label in the sword pool */
const swordAnointment = (label: string) => {
  const outcome = enhance.anointmentOutcomes.find((entry) => entry.pool === 'swor' && entry.label === label);
  if (outcome === undefined) throw new Error(label);
  return outcome.roll;
};

describe('enhancementSources (committed enhance.json / crafting.json)', () => {
  it("adds up the owner's sword: corruption at its roll, anointment, rune forging, D-stonings and a meld, in craft order", () => {
    const crafts: CraftAnnotation[] = [
      { kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] },
      { kind: 'anointment', itemType: 'swor', roll: swordAnointment('of Fury') },
      { kind: 'forge', forge: 'rune', key: 'r09' },
      { kind: 'dstone', material: 'hh2', uses: 6 },
      { kind: 'dstone', material: 'hly', uses: 9 },
      { kind: 'meld', material: 'skb', uses: 1 },
    ];
    const sources = enhancementSources(crafts, SWORD, lookups);
    expect(sources.map((source) => source.name)).toEqual([
      'Corruption',
      'Anointment of Fury',
      'Rune Forging: Ri Rune',
      'Forging Hammer ×6',
      'Holy Symbol ×9',
      'Perfect Skull ×1',
    ]);
    expect(sources.map((source) => source.notAdded)).toEqual([[], [], [], [], [], []]);
    const [corruption, anointment, forging, hammer, holy, skull] = sources;
    // corruption roll 1: +(150 to 200)% Enhanced Damage at 175, both halves
    expect(corruption?.stats, 'weapon corruption roll 1 is no longer +(150 to 200)% Enhanced Damage: re-pin').toEqual([
      { id: 17, param: 0, value: 175 },
      { id: 18, param: 0, value: 175 },
    ]);
    // 25% Chance to Cast Level 60 Fury on Melee Attack: skill 627 << 6 | 60, value = the chance
    expect(anointment?.stats).toEqual([{ id: 195, param: 40188, value: 25 }]);
    expect(forging?.stats).toEqual([
      { id: 50, param: 0, value: 1 },
      { id: 51, param: 0, value: 125 },
    ]);
    // Forging Hammer has no cap condition on a weapon: 6 × +12%, 6 × +2 required level
    expect([sumOf(hammer?.stats ?? [], ED), sumOf(hammer?.stats ?? [], LEVEL_REQ)]).toEqual([72, 12]);
    // Holy Symbol: +12% to demons and undead per use while the cap allows
    expect([sumOf(holy?.stats ?? [], 121), sumOf(holy?.stats ?? [], 122), sumOf(holy?.stats ?? [], LEVEL_REQ)]).toEqual([108, 108, 18]);
    expect(sumOf(skull?.stats ?? [], 21)).toBe(2);
    expect(sumOf(skull?.stats ?? [], LEVEL_REQ)).toBe(2);
  });

  it('takes a ranged outcome mod at its best roll without rolls, and clamps a stored roll to the range', () => {
    const at = (rolls?: number[]) =>
      enhancementSources([{ kind: 'corruption', slot: 'weapon', roll: 1, ...(rolls === undefined ? {} : { rolls }) }], SWORD, lookups)[0]
        ?.stats;
    expect(sumOf(at() ?? [], ED)).toBe(200);
    expect(sumOf(at([150]) ?? [], ED)).toBe(150);
    expect(sumOf(at([999]) ?? [], ED)).toBe(200);
    expect(sumOf(at([1]) ?? [], ED)).toBe(150);
  });

  it('adds a chance bonus only when its roll entry says it rolled', () => {
    // helm corruption 19: "+(2 to 3) to All Skills (25% chance)"
    const at = (rolls?: number[]) =>
      enhancementSources([{ kind: 'corruption', slot: 'helm', roll: 19, ...(rolls === undefined ? {} : { rolls }) }], HELM, lookups)[0];
    expect(at()?.stats).toEqual([]);
    expect(at()?.notAdded).toEqual(['+(2 to 3) to All Skills (25% chance): not rolled, so not added.']);
    expect(at([0])?.stats).toEqual([]);
    expect(at([2])?.stats).toEqual([{ id: 127, param: 0, value: 2 }]);
    expect(at([3])?.notAdded).toEqual([]);
    expect([chanceRolled({}, undefined), chanceRolled({ chance: 25 }, undefined), chanceRolled({ chance: 25 }, 3)]).toEqual([
      true,
      false,
      true,
    ]);
    expect(defaultOutcomeRolls([{ max: 200 }, { chance: 25, max: 3 }])).toEqual([200, 0]);
  });

  it('keeps a text-only outcome out of the numbers and says so', () => {
    const [sockets] = enhancementSources([{ kind: 'anointment', itemType: 'swor', roll: swordAnointment('Sockets') }], SWORD, lookups);
    expect(sockets).toMatchObject({ name: 'Anointment (Sockets)', stats: [], text: ['Socketed (3)'] });
    expect(sockets?.notAdded).toEqual(['Socketed (3): not added to the numbers.']);
  });

  it('says which uses add nothing once no cube row applies (20 gem melds on a weapon, shared by all gems)', () => {
    const [ruby, sapphire] = enhancementSources(
      [
        { kind: 'meld', material: 'grb', uses: 15 },
        { kind: 'meld', material: 'gbb', uses: 8 },
      ],
      SWORD,
      lookups
    );
    expect(ruby?.notAdded).toEqual([]);
    expect(sumOf(sapphire?.stats ?? [], LEVEL_REQ)).toBe(10);
    expect(sapphire?.notAdded).toEqual(['Only 5 of the 8 uses add anything: after that no cube recipe applies to this item.']);
    const [full] = enhancementSources([{ kind: 'meld', material: 'grb', uses: 25 }], HELM, lookups);
    expect(full?.notAdded).toEqual(['Only 10 of the 25 uses add anything: after that no cube recipe applies to this item.']);
  });

  it('adds nothing for an annotation the data or the item does not take', () => {
    const sources = enhancementSources(
      [
        { kind: 'corruption', slot: 'weapon', roll: 999 },
        { kind: 'corruption', slot: 'helm', roll: 1 },
        { kind: 'anointment', itemType: 'axe', roll: 1 },
        { kind: 'anointment', pool: 'weapon', roll: 1 },
        { kind: 'forge', forge: 'rune', key: 'zzz' },
        { kind: 'dstone', material: 'zzz', uses: 2 },
      ],
      SWORD,
      lookups
    );
    expect(sources.map((source) => [source.stats.length, source.notAdded])).toEqual([
      [0, ['Not in the current game data, so nothing is added.']],
      [0, ['Made for another kind of item, so nothing is added.']],
      [0, ['Outdated for this item (pick it again), so nothing is added.']],
      [0, ['Outdated for this item (pick it again), so nothing is added.']],
      [0, ['Not in the current game data for this item, so nothing is added.']],
      [0, ['Not in the current game data for this item, so nothing is added.']],
    ]);
  });

  it('adds the rune forging bonus of a wand, a staff and an orb, and the weapon one on a sword and the Mythical Arcane Staff', () => {
    // I Rune: cubemain's wand / staf / orb rows (+30 Defense) come before the weap row (+15% Enhanced Damage); the
    // Mythical Arcane Staff's own rows (base m11, before the staf rows) repeat the weapon bonuses
    const forge: CraftAnnotation[] = [{ kind: 'forge', forge: 'rune', key: 'r01' }];
    const DEFENSE = 31;
    for (const [code, defense, ed] of [
      ['wnd', 30, 0],
      ['8ws', 30, 0],
      ['ob1', 30, 0],
      ['m11', 0, 15],
      ['9cr', 0, 15],
    ] as const) {
      const item: EnhancementItem = { target: enhancementTarget(baseOf(code), 'weapon', lookups), quality: 'magic' };
      const stats = enhancementSources(forge, item, lookups).flatMap((source) => source.stats);
      expect([sumOf(stats, DEFENSE), sumOf(stats, ED)], `${code}: I Rune forging changed, re-pin`).toEqual([defense, ed]);
    }
    // An unknown base (a custom item) keeps the weapon bonus
    const custom: EnhancementItem = { target: enhancementTarget(undefined, 'weapon', lookups), quality: 'magic' };
    expect(
      sumOf(
        enhancementSources(forge, custom, lookups).flatMap((source) => source.stats),
        ED
      )
    ).toBe(15);
  });

  it('adds a quiver corruption to a quiver and nothing of the kinds a quiver cannot take', () => {
    const quiverOutcome = enhance.corruptionOutcomes.find((outcome) => outcome.slot === 'quiver' && outcome.mods.some((mod) => mod.stats));
    if (quiverOutcome === undefined) throw new Error('no quiver corruption with stats');
    const sources = enhancementSources(
      [
        { kind: 'corruption', slot: 'quiver', roll: quiverOutcome.roll },
        { kind: 'corruption', slot: 'shield', roll: 1 },
        { kind: 'anointment', itemType: 'shie', roll: 1 },
        { kind: 'forge', forge: 'rune', key: 'r09' },
        { kind: 'dstone', material: 'hh2', uses: 2 },
        { kind: 'meld', material: 'grb', uses: 1 },
      ],
      ARROWS,
      lookups
    );
    expect(sources[0]?.stats.length).toBeGreaterThan(0);
    expect(sources[0]?.notAdded).toEqual([]);
    expect(sources.slice(1).map((source) => [source.stats.length, source.notAdded])).toEqual([
      [0, ['Made for another kind of item, so nothing is added.']],
      [0, ['Cannot be applied to a quiver.']],
      [0, ['Cannot be applied to a quiver.']],
      [0, ['Cannot be applied to a quiver.']],
      [0, ['Cannot be applied to a quiver.']],
    ]);
    expect(sources.map((source) => source.name)).toEqual([
      'Corruption',
      'Corruption',
      expect.stringMatching(/^Anointment/),
      'Rune Forging · Ri Rune',
      'D-stoning · Forging Hammer ×2',
      'Gem melding · Perfect Ruby ×1',
    ]);
  });

  it('uses the main corruption outcome for magic and rare items (the variants are Superior / Normal / Low Quality)', () => {
    const qualities = new Set(
      enhance.corruptionOutcomes.flatMap((outcome) => (outcome.variants ?? []).flatMap((variant) => variant.qualities))
    );
    expect([...qualities].sort()).toEqual(['hiq', 'low', 'nor']);
    const body = enhance.corruptionOutcomes.find((outcome) => outcome.slot === 'body' && outcome.roll === 15);
    expect(body?.variants).toHaveLength(1);
    if (body === undefined) return;
    expect(corruptionBonusFor(body, 'magic')).toBe(body);
    expect(corruptionBonusFor(body, 'rare')).toBe(body);
    const asMagicVariant = { ...body, variants: [{ ...body, lines: ['x'], qualities: ['mag' as const] }] };
    expect(corruptionBonusFor(asMagicVariant, 'magic').lines).toEqual(['x']);
  });

  it('gives the roll inputs the outcome mods (none for the other kinds or an unknown outcome)', () => {
    expect(
      outcomeMods({ kind: 'corruption', slot: 'weapon', roll: 1 }, 'magic', lookups).map((mod) => [mod.code, mod.min, mod.max])
    ).toEqual([['dmg%', 150, 200]]);
    expect(outcomeMods({ kind: 'corruption', slot: 'weapon', roll: 999 }, 'magic', lookups)).toEqual([]);
    expect(outcomeMods({ kind: 'anointment', pool: 'weapon', roll: 1 }, 'magic', lookups)).toEqual([]);
    expect(outcomeMods({ kind: 'forge', forge: 'rune', key: 'r09' }, 'magic', lookups)).toEqual([]);
  });
});
