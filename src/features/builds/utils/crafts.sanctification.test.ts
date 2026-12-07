// Sanctification (Lucion's Relic) in the builds' craft logic, against the committed bundles (ESR 3.3.04: 217 outcomes,
// jewels; amulets and rings with the Jeweler perk Hallowed Accessories). PINNED to roll 36 (+1 to All Skills, +(2 to
// 3)% Bonus to All Attributes, +1% to Maximum Fire Resist): when it fails after an ESR update, look the outcome up on
// /enhancements (Sanctification tab) and re-pin the roll.
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { BaseItem, BasesBundle, CraftingBundle, EnhanceBundle, TypesBundle } from '@/features/game-data/engine/schema';
import { asCraftAnnotation, asCraftList, type CraftAnnotation, type ItemRef } from '../buildData';
import {
  addCraft,
  baseEnhancementTarget,
  craftIdentity,
  craftLookups,
  craftPickerGroups,
  craftUnfitReason,
  craftUnfitReasonAt,
  enhancementTarget,
  filterPickerGroups,
  itemEnhancementTarget,
  jewelEnhancementTarget,
  NOT_SANCTIFIABLE,
  renderCraft,
  renderCrafts,
  sanctificationOrderReason,
  SECOND_SANCTIFICATION,
  type EnhancementTarget,
} from './crafts';

const gameData = <T>(file: string): T => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;
const enhance = gameData<EnhanceBundle>('enhance.json');
const bases = gameData<BasesBundle>('bases.json').bases;
const lookups = craftLookups(gameData<CraftingBundle>('crafting.json'), enhance, bases);
const typeByCode = new Map(gameData<TypesBundle>('types.json').types.map((type) => [type.code, type]));
const base = (code: string): BaseItem => {
  const found = bases.find((entry) => entry.code === code);
  if (found === undefined) throw new Error(code);
  return found;
};
const targetOf = (code: string): EnhancementTarget => {
  const target = baseEnhancementTarget(base(code), typeByCode, lookups);
  if (target === undefined) throw new Error(code);
  return target;
};

const ROLL = 36;
const SANCTIFY: CraftAnnotation = { kind: 'sanctification', roll: ROLL };
const groupsOf = (target: EnhancementTarget, existing: readonly CraftAnnotation[] = []) =>
  craftPickerGroups(target, lookups, existing).map((group) => group.heading);

describe('the sanctification annotation', () => {
  it('validates like a corruption: a positive roll and optional rolls, unknown keys dropped', () => {
    expect(asCraftAnnotation({ kind: 'sanctification', roll: 36, rolls: [1, 3, 1], extra: 1 })).toEqual({
      kind: 'sanctification',
      roll: 36,
      rolls: [1, 3, 1],
    });
    expect(asCraftAnnotation({ kind: 'sanctification', roll: 0 })).toBeUndefined();
    expect(asCraftAnnotation({ kind: 'sanctification', roll: 3, rolls: [] })).toBeUndefined();
    expect(asCraftList([{ kind: 'sanctification', roll: 'x' }, SANCTIFY])).toEqual([SANCTIFY]);
  });

  it('is one per item: a new pick replaces it', () => {
    expect(craftIdentity(SANCTIFY)).toBe('sanctification');
    const list = addCraft([SANCTIFY], { kind: 'sanctification', roll: 1 });
    expect(list).toEqual([{ kind: 'sanctification', roll: 1 }]);
  });
});

describe('which items take it (EnhancementTarget.sanctification)', () => {
  it('a jewel: its own target, nothing but Sanctification, all 217 outcomes', () => {
    const jewel = jewelEnhancementTarget(base('jew'));
    expect(jewel.sanctification).toBe('jewel');
    expect(baseEnhancementTarget(base('jew'), typeByCode, lookups)).toBeUndefined();
    const groups = craftPickerGroups(jewel, lookups, []);
    expect(groups.map((group) => group.heading)).toEqual(['Sanctification']);
    expect(groups[0]?.options).toHaveLength(enhance.sanctification.rollRange);
    expect(groups[0]?.options.find((option) => option.craft?.kind === 'sanctification' && option.craft.roll === ROLL)?.label).toBe(
      '+1 to All Skills'
    );
    // once it has one the group is left out (a pick replaces it)
    expect(groupsOf(jewel, [SANCTIFY])).toEqual([]);
    // searchable by its stat text
    expect(filterPickerGroups(groups, 'all skills').flatMap((group) => group.options)).toHaveLength(7);
    expect(filterPickerGroups(groups, 'sanctification life').flatMap((group) => group.options).length).toBeGreaterThan(0);
  });

  it('rings and amulets (known base or slot family): the perk kind, the group after the others', () => {
    for (const code of ['rin', 'amu']) {
      const target = targetOf(code);
      expect(target.sanctification).toBe('perk');
      expect(groupsOf(target).at(-1)).toBe('Sanctification');
    }
    expect(enhancementTarget(undefined, 'ring', lookups).sanctification).toBe('perk');
    expect(enhancementTarget(undefined, 'amulet', lookups).sanctification).toBe('perk');
    const unique = { type: 'unique', id: 1, snapshot: { name: 'x', baseItem: 'Ring' } } as unknown as ItemRef;
    expect(itemEnhancementTarget('ring1', unique, lookups).sanctification).toBe('perk');
  });

  it('every other gear target: unchanged, no Sanctification group, a stored one is unfit (not a crash)', () => {
    for (const code of ['crs', 'cap', 'aq2', 'lgl']) {
      const target = targetOf(code);
      expect(target.sanctification).toBeUndefined();
      expect(groupsOf(target)).not.toContain('Sanctification');
      expect(craftUnfitReason(SANCTIFY, target, lookups)).toBe(NOT_SANCTIFIABLE);
      const rendered = renderCraft(SANCTIFY, target, lookups);
      expect(rendered).toMatchObject({ title: 'Sanctification', lines: [], unfit: NOT_SANCTIFIABLE });
    }
    expect(enhancementTarget(undefined, 'weapon', lookups).sanctification).toBeUndefined();
  });

  it('a jewel takes nothing else: a stored corruption or forging is unfit', () => {
    const jewel = jewelEnhancementTarget(base('jew'));
    expect(craftUnfitReason({ kind: 'forge', forge: 'rune', key: 'r19' }, jewel, lookups)).toBe('Cannot be applied to a jewel.');
    expect(craftUnfitReason({ kind: 'anointment', itemType: 'swor', roll: 1 }, jewel, lookups)).toBe('Cannot be applied to a jewel.');
    expect(craftUnfitReason({ kind: 'corruption', slot: 'weapon', roll: 1 }, jewel, lookups)).toBeDefined();
  });
});

describe('renderCraft / renderCrafts', () => {
  it("renders the outcome's lines; a ring's and an amulet's carry the Jeweler perk, a jewel's none", () => {
    const jewel = renderCraft(SANCTIFY, jewelEnhancementTarget(base('jew')), lookups);
    expect(jewel).toEqual({
      title: 'Sanctification',
      lines: ['+1 to All Skills', '+(2 to 3)% Bonus to All Attributes', '+1% to Maximum Fire Resist'],
      stale: false,
    });
    const ring = renderCraft(SANCTIFY, targetOf('rin'), lookups);
    expect(ring.lines).toEqual(jewel.lines);
    expect(ring.sanctifyPerk).toEqual({ title: 'Hallowed Accessories', tree: 'Jeweler' });
    expect(ring.note).toBe('Sanctifying a ring or amulet needs the Jeweler perk Hallowed Accessories.');
    expect(ring.perk).toBeUndefined();
  });

  it('an unknown roll is stale; a second sanctification adds nothing and says why', () => {
    const jewel = jewelEnhancementTarget(base('jew'));
    expect(renderCraft({ kind: 'sanctification', roll: 999 }, jewel, lookups)).toMatchObject({
      title: 'Sanctification (roll 999)',
      stale: true,
    });
    const two: CraftAnnotation[] = [SANCTIFY, { kind: 'sanctification', roll: 1 }];
    expect(sanctificationOrderReason(two, 0)).toBeUndefined();
    expect(sanctificationOrderReason(two, 1)).toBe(SECOND_SANCTIFICATION);
    expect(craftUnfitReasonAt(two, 1, jewel, lookups)).toBe(SECOND_SANCTIFICATION);
    const rendered = renderCrafts(two, jewel, lookups);
    expect(rendered[0]?.lines).toHaveLength(3);
    expect(rendered[1]).toMatchObject({ lines: [], unfit: SECOND_SANCTIFICATION });
  });
});
