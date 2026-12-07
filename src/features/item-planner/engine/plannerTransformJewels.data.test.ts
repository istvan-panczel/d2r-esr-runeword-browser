/**
 * Transformed gloves, belts and boots (plannerTransform.ts) together with planned jewels (plannerJewels.ts), on the
 * committed bundles: the planner's one enhancement target, a jewel that is never transformed or mapled, the problems of
 * a transformed host with a jewel, the slot limits, the reducer's socket handling and Maple Leaves with a jewel's
 * required level.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { craftLookups, mapleLeafStep, type CraftLookups } from '@/features/builds/utils/crafts';
import type {
  AffixesBundle,
  BaseItem,
  BasesBundle,
  CraftingBundle,
  EnhanceBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  TxtRunewordsBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import type { CraftAnnotation } from '@/features/builds/buildData';
import { plannerDataOf } from '../hooks/usePlannerData';
import { asPlannedItem, asPlannedJewel, type PlannedItem, type PlannedJewel } from '../model/plannedItem';
import { renderPlannedItem } from './plannerItemText';
import { affixStatuses, hasFreeSlot, itemProblems, plannerEnhancementTarget, slotLimits, toPlannedAffix } from './plannerLegality';
import { baseChangeMessage, socketLossConfirm, socketLossMessage } from './plannerPreview';
import { plannerActions, reducePlanner, type PlannerRules } from './plannerReducer';
import { affixBaseOf, canBeTransformed, transformOptions } from './plannerTransform';

const json = <T>(file: string) => JSON.parse(readFileSync(resolve(process.cwd(), 'public/game-data', file), 'utf8')) as T;
const bundles = {
  affixes: json<AffixesBundle>('affixes.json'),
  bases: json<BasesBundle>('bases.json'),
  types: json<TypesBundle>('types.json'),
  itemtext: json<ItemTextBundle>('itemtext.json'),
  materials: json<MaterialsBundle>('materials.json'),
  runewords: json<TxtRunewordsBundle>('runewords.json'),
  stash: json<StashBundle>('stash.json'),
};
const affixes = bundles.affixes.affixes;
const bases = bundles.bases.bases;
const types = bundles.types.types;
const lookups: CraftLookups = craftLookups(json<CraftingBundle>('crafting.json'), json<EnhanceBundle>('enhance.json'), bases);
const planner = plannerDataOf(bundles, { status: 'ready', lookups });
const rules: PlannerRules = { bases, affixes, types, runewords: bundles.runewords.runewords };

const byCode = (code: string): BaseItem => {
  const found = bases.find((entry) => entry.code === code);
  if (found === undefined) throw new Error(`no base ${code}`);
  return found;
};
const affix = (key: string) => {
  const found = affixes.find((entry) => `${entry.kind}${String(entry.id)}` === key);
  if (found === undefined) throw new Error(`no affix ${key}`);
  return found;
};
const planned = (key: string) => toPlannedAffix(affix(key), affixes);

// Sharkskin Gloves (xvg, required level 25, 2 sockets) and their belt counterpart Sharkskin Belt (zvb)
const gloves = byCode('xvg');
const sharkBelt = byCode('zvb');
const jewelBase = byCode('jew');
// "of Shielding" (s588): belts, not gloves or boots; "of Speed" (s372): boots only; "Titan's" (p581): a jewel's
// Strength prefix with required level 50 (pinned to ESR 3.3.04)
const SHIELDING = 's588';
const SPEED = 's372';
const TITANS = 'p581';

const TITANS_JEWEL: PlannedJewel = { v: 1, base: 'jew', q: 'magic', ilvl: 99, affixes: [planned(TITANS)] };
const transformedGloves = (over: Partial<PlannedItem> = {}): PlannedItem => ({
  v: 1,
  base: 'xvg',
  rolledAs: 'zvb',
  q: 'rare',
  ilvl: 85,
  affixes: [planned(SHIELDING)],
  sockets: 2,
  socketed: [TITANS_JEWEL],
  ...over,
});

describe('transformed items with planned jewels: the data', () => {
  it('the chosen affixes and bases are what the cases need', () => {
    expect(affix(SHIELDING)).toMatchObject({ name: 'of Shielding' });
    expect(affix(SHIELDING).itypes).toContain('belt');
    expect(affix(SPEED).name).toBe('of Speed');
    expect(affix(TITANS)).toMatchObject({ name: "Titan's", reqLvl: 50, itypes: expect.arrayContaining(['jewl']) as unknown });
    expect(gloves).toMatchObject({ reqLvl: 25, socketCaps: [2, 2, 2] });
    expect(sharkBelt.transforms?.some((entry) => entry.to === 'xvg')).toBe(true);
  });
});

describe('one enhancement target for the planner (plannerEnhancementTarget)', () => {
  it('passes the transformed, runeword and mapled options of the item', () => {
    const target = (item: Partial<Pick<PlannedItem, 'rw' | 'rolledAs' | 'mapled'>>) =>
      plannerEnhancementTarget(gloves, planner.typeByCode, lookups, { q: 'rare', ...item });
    expect(target({})?.families).toEqual(['gloves']);
    expect(target({ rolledAs: 'zvb' })?.families).toEqual(['gloves', 'belt', 'boots']);
    expect(target({ rolledAs: 'zvb', mapled: true })?.mapled).toBe(true);
    expect(target({})?.mapled).toBeUndefined();
    // a runeword target ignores `transformed`
    expect(target({ rolledAs: 'zvb', rw: { key: 'Runeword1', name: 'x', rolls: [] } })?.families).toEqual(['gloves']);
  });

  it('gives a jewel its own target (Sanctification only), whatever it carries: never transformed or mapled', () => {
    for (const item of [{ q: 'rare' as const }, { q: 'rare' as const, rolledAs: 'zvb', mapled: true as const }]) {
      const target = plannerEnhancementTarget(jewelBase, planner.typeByCode, lookups, item);
      expect(target?.sanctification).toBe('jewel');
      expect(target?.transformed).toBe(false);
      expect(target?.mapled).toBeUndefined();
      expect(target?.families).toEqual([]);
      expect(target?.anointmentPools).toEqual([]);
    }
  });

  it('the numbers and the problems use it: a transformed item counts a belt forging, the same item untransformed does not', () => {
    const crafts: CraftAnnotation[] = [{ kind: 'forge', forge: 'rune', key: 'r19', as: 'belt' }];
    const shown = renderPlannedItem(transformedGloves({ crafts, socketed: undefined }), planner);
    expect(shown.enhancements[0]?.notAdded).toEqual([]);
    const plain = transformedGloves({ rolledAs: undefined, affixes: [], crafts, socketed: undefined });
    expect(itemProblems(plain, gloves, affixes, types, undefined, planner).some((problem) => problem.startsWith('Forging:'))).toBe(true);
  });
});

describe('a jewel is never transformed, mapled or twice-anointed', () => {
  it('the model rejects rolledAs and mapled on a jewel base, in a socket too', () => {
    expect(asPlannedJewel(TITANS_JEWEL)).toEqual(TITANS_JEWEL);
    expect(asPlannedItem({ ...TITANS_JEWEL, rolledAs: 'zvb' })).toBeUndefined();
    expect(asPlannedItem({ ...TITANS_JEWEL, mapled: true })).toBeUndefined();
    // (PlannedJewel has neither key, so these are raw stored values)
    expect(asPlannedItem({ ...transformedGloves(), socketed: [{ ...TITANS_JEWEL, rolledAs: 'jew' }] })).toBeUndefined();
    expect(asPlannedItem({ ...transformedGloves(), socketed: [{ ...TITANS_JEWEL, mapled: true }] })).toBeUndefined();
    // two anointments: a jewel takes no enhancement kind yet
    const anointment = { kind: 'anointment', itemType: 'glov', roll: 1 } as const;
    expect(asPlannedItem({ ...TITANS_JEWEL, crafts: [anointment, anointment] })).toBeUndefined();
  });

  it('the crafter offers a jewel no transform choices and no Maple Leaves step (its target is Sanctification only)', () => {
    expect(canBeTransformed(jewelBase)).toBe(false);
    expect(transformOptions(jewelBase, bases)).toEqual([]);
    const target = plannerEnhancementTarget(byCode('mjw'), planner.typeByCode, lookups, { q: 'rare' });
    expect(target?.sanctification).toBe('jewel');
    expect(target === undefined ? 'none' : mapleLeafStep(target)).toBeUndefined();
  });

  it('the reducer refuses setRolledAs and setMapled on a jewel', () => {
    const rare: PlannedItem = { ...TITANS_JEWEL, q: 'rare' };
    expect(reducePlanner(rare, plannerActions.setRolledAs('jew'), rules)).toBe(rare);
    expect(reducePlanner(rare, plannerActions.setRolledAs('zvb'), rules)).toBe(rare);
    expect(reducePlanner(rare, plannerActions.setMapled(true), rules)).toBe(rare);
    // a socketed jewel with rolledAs is not put in
    const host = transformedGloves({ socketed: undefined });
    expect(reducePlanner(host, plannerActions.setSocketJewel(0, { ...TITANS_JEWEL, rolledAs: 'zvb' } as PlannedJewel), rules)).toBe(host);
    expect(reducePlanner(host, plannerActions.setSocketJewel(0, TITANS_JEWEL), rules)?.socketed).toEqual([TITANS_JEWEL]);
  });
});

describe('itemProblems of a transformed host with a planned jewel', () => {
  it('reports the host on its rolled-as base and the jewel on its own base, each with its prefix', () => {
    const outdated = { k: 'p', id: 99_999, name: 'Gone', sig: '0:gone', rolls: [1] } as const;
    const host = transformedGloves({
      affixes: [planned(SHIELDING), planned(SPEED)],
      socketed: ['r01', { ...TITANS_JEWEL, q: 'rare', affixes: [planned(TITANS), outdated] }],
    });
    const problems = itemProblems(host, gloves, affixes, types, bundles.runewords.runewords, planner);
    // the host: of Shielding fits the belt it was rolled as, of Speed does not; the jewel: its own problems, never
    // judged on the host's rolled-as base (a belt cannot roll Titan's)
    expect(problems).toEqual([
      'Suffix "of Speed": Cannot roll on this item type',
      'Socket 2, jewel: Prefix "Gone": Outdated affix: no longer in the game data',
    ]);
    // the same host untransformed: of Shielding is the problem now, the jewel's stays the same
    const own = itemProblems({ ...host, rolledAs: undefined }, gloves, affixes, types, undefined, planner);
    expect(own).toContain('Suffix "of Shielding": Cannot roll on this item type');
    expect(own).toContain('Socket 2, jewel: Prefix "Gone": Outdated affix: no longer in the game data');
  });

  it('a legal transformed host with a legal jewel has no problem', () => {
    expect(itemProblems(transformedGloves(), gloves, affixes, types, bundles.runewords.runewords, planner)).toEqual([]);
  });
});

describe('slot limits read the own base, affix eligibility the affix base', () => {
  it('a transformed glove keeps 3 + 3 slots with the belt as its affix base; a rare jewel has 4 in all', () => {
    expect(slotLimits('rare', gloves)).toEqual({ perKind: 3, total: 6 });
    expect(slotLimits('rare', jewelBase)).toEqual({ perKind: 3, total: 4 });
    const host = transformedGloves();
    expect(affixBaseOf(host, gloves, bases)).toBe(sharkBelt);
    const statuses = affixStatuses(host, gloves, affixes, types, sharkBelt);
    expect(statuses.picked.map((status) => status.reasons)).toEqual([[]]);
    expect(hasFreeSlot(host, gloves, 's')).toBe(true);
  });
});

describe('the reducer: transforms and socketed jewels', () => {
  it('changing "rolled as" changes the affixes only: the sockets and the planned jewel stay', () => {
    const host = transformedGloves({ affixes: [planned(SHIELDING)], socketed: ['r01', TITANS_JEWEL] });
    const asBoots = reducePlanner(host, plannerActions.setRolledAs('xvb'), rules);
    expect(asBoots).toMatchObject({ rolledAs: 'xvb', affixes: [], sockets: 2, socketed: ['r01', TITANS_JEWEL] });
    const cleared = reducePlanner(host, plannerActions.setRolledAs(null), rules);
    expect(cleared).toMatchObject({ sockets: 2, socketed: ['r01', TITANS_JEWEL] });
    // no socket-loss toast or question for it (the rolled-as message says what went)
    if (asBoots === null) throw new Error('no item');
    expect(socketLossMessage(host, asBoots, plannerActions.setRolledAs('xvb'))).toBeNull();
    expect(socketLossConfirm(host, asBoots, plannerActions.setRolledAs('xvb'))).toBeNull();
    const mapled = reducePlanner(host, plannerActions.setMapled(true), rules);
    expect(mapled).toMatchObject({ mapled: true, socketed: ['r01', TITANS_JEWEL] });
  });

  it('a base change to a counterpart keeps the transform and the jewel, clears mapled; to a jewel it drops them all', () => {
    const host = transformedGloves({ mapled: true, crafts: [{ kind: 'meld', material: 'grb', uses: 1 }] });
    const belt = reducePlanner(host, plannerActions.setBase('zvb'), rules);
    expect(belt).toMatchObject({ base: 'zvb', rolledAs: 'zvb', sockets: 2, socketed: [TITANS_JEWEL] });
    expect(belt).not.toHaveProperty('mapled');
    expect(belt).not.toHaveProperty('crafts');
    const jewel = reducePlanner(host, plannerActions.setBase('jew'), rules);
    expect(jewel).toEqual({ v: 1, base: 'jew', q: 'rare', ilvl: 85, affixes: [] });
    if (jewel === null) throw new Error('no item');
    expect(baseChangeMessage(host, jewel, 'Jewel')).toBe(
      'Changed the base to Jewel: removed 1 affix that cannot roll on it, 2 sockets past its limit with 1 planned jewel, the transform (the affixes were rolled on a base it cannot be turned into) and the enhancements (they depend on the item type).'
    );
  });
});

describe("Maple Leaves and a socketed jewel's required level", () => {
  const crafts: CraftAnnotation[] = [
    { kind: 'meld', material: 'grb', uses: 6 },
    { kind: 'meld', material: 'grb', uses: 6, as: 'boots' },
    { kind: 'dstone', material: 'ppp', uses: 2 },
  ];

  it('mapled removes only the enhancements level requirement: the jewel still raises the Required Level', () => {
    // Pinned to ESR 3.3.04: Sharkskin Gloves 25 + 10 melds and 2 D-stone uses at +4 each = 73; Titan's 50 (no host
    // affix, so only the base and the jewel set the level)
    const host = transformedGloves({ affixes: [], crafts });
    expect(renderPlannedItem(host, planner).base).toContain('Required Level: 73');
    expect(renderPlannedItem({ ...host, mapled: true }, planner).base).toContain('Required Level: 50');
    expect(renderPlannedItem({ ...host, mapled: true, sockets: undefined, socketed: undefined }, planner).base).toContain(
      'Required Level: 25'
    );
    expect(itemProblems({ ...host, mapled: true }, gloves, affixes, types, bundles.runewords.runewords, planner)).toEqual([]);
  });
});
