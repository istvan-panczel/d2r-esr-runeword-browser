// A jewel's Sanctification in the planner against the committed bundles (ESR 3.3.04). PINNED to the jewel affixes of
// plannerJewels.test.ts (p846 Ruby, p220 Scintillating, s73 of Fervor) and sanctification roll 36 (+1 to All Skills,
// +(2 to 3)% Bonus to All Attributes, +1% to Maximum Fire Resist). When it fails after an ESR update: look the outcome
// up on /enhancements (Sanctification tab) and the affixes in affixes.json, then re-pin.
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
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
import { asSocketed, plannedItemForBuild, refHasJewelCrafts, type CraftAnnotation, type ItemRef } from '@/features/builds/buildData';
import {
  addCraft,
  craftLookups,
  craftPickerGroups,
  enhancementTarget,
  NOT_SANCTIFIABLE,
  SECOND_SANCTIFICATION,
  type CraftLookups,
} from '@/features/builds/utils/crafts';
import { variantHasCrafts } from '@/features/builds/utils/buildVariants';
import { plannerDataOf } from '../hooks/usePlannerData';
import { asPlannedItem, asPlannedJewel, type PlannedItem, type PlannedJewel } from '../model/plannedItem';
import { decodePlannedItem, encodePlannedItem } from './plannerCode';
import { enhancementSources, outcomeMods } from './plannerEnhancementStats';
import { enhancementBlocks, setOutcomeRoll } from './plannerEnhancements';
import { renderPlannedItem } from './plannerItemText';
import { itemProblems, plannerEnhancementTarget, toPlannedAffix } from './plannerLegality';
import { plannerActions, reducePlanner, type PlannerRules } from './plannerReducer';
import { baseChangeMessage } from './plannerPreview';
import { diffPlannedRef, plannedFillerIssues, plannedItemIssues } from '@/features/builds/utils/plannedItems';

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
const planned = (key: string) => {
  const found = affixes.find((entry) => `${entry.kind}${String(entry.id)}` === key);
  if (found === undefined) throw new Error(`no affix ${key}`);
  return toPlannedAffix(found, affixes);
};
const problemsOf = (item: PlannedItem) => itemProblems(item, byCode(item.base), affixes, types, bundles.runewords.runewords, planner);

/** Roll 36 at 2% Bonus to All Attributes (its mods: +1% max fire resist, 2–3% all attributes, +1 all skills) */
const SANCTIFIED: CraftAnnotation = { kind: 'sanctification', roll: 36, rolls: [1, 2, 1] };
/** Gloom Eye (Ruby, Scintillating, of Fervor), sanctified */
const GLOOM_EYE: PlannedJewel = {
  v: 1,
  base: 'jew',
  q: 'rare',
  ilvl: 90,
  affixes: [planned('p846'), planned('p220'), planned('s73')],
  crafts: [SANCTIFIED],
  name: 'Gloom Eye',
};
/** A magic Crystal Sword (no affixes) with Gloom Eye in its one socket */
const SWORD: PlannedItem = { v: 1, base: 'crs', q: 'magic', ilvl: 99, affixes: [], sockets: 1, socketed: [GLOOM_EYE] };

describe('the model', () => {
  it('takes a jewel with a sanctification, on its own and in a socket; any other kind on a jewel is malformed', () => {
    expect(asPlannedJewel(GLOOM_EYE)).toEqual(GLOOM_EYE);
    expect(asPlannedItem(SWORD)).toEqual(SWORD);
    expect(asPlannedJewel({ ...GLOOM_EYE, crafts: [{ kind: 'corruption', slot: 'weapon', roll: 1 }] })).toBeUndefined();
    expect(
      asPlannedItem({ ...SWORD, socketed: [{ ...GLOOM_EYE, crafts: [{ kind: 'dstone', material: 'ppp', uses: 1 }] }] })
    ).toBeUndefined();
  });

  it('round-trips through the share code with the nested sanctification', () => {
    expect(decodePlannedItem(encodePlannedItem(SWORD))).toEqual({ ok: true, item: SWORD });
  });

  it('the reducer sets a jewel crafts like any item', () => {
    const plain: PlannedItem = { ...GLOOM_EYE, crafts: undefined };
    expect(reducePlanner(plain, plannerActions.setCrafts([SANCTIFIED]), rules)?.crafts).toEqual([SANCTIFIED]);
  });
});

describe('the jewel on its own', () => {
  const target = plannerEnhancementTarget(byCode('jew'), planner.typeByCode, lookups, GLOOM_EYE);

  it('has one Enhancements block, Sanctification, with every outcome, and roll inputs for its ranged mods', () => {
    if (target === undefined) throw new Error('no jewel target');
    const blocks = enhancementBlocks(target, lookups, GLOOM_EYE.crafts ?? []);
    expect(blocks.map((block) => block.kind)).toEqual(['sanctification']);
    expect(blocks[0]?.label).toBe('Sanctification');
    expect(blocks[0]?.picker.flatMap((group) => group.options)).toHaveLength(217);
    const mods = outcomeMods(SANCTIFIED, 'rare', lookups);
    expect(mods.map((mod) => [mod.code, mod.min, mod.max])).toEqual([
      ['res-fire-max', 1, 1],
      ['all-stats-percent', 2, 3],
      ['allskills', 1, 1],
    ]);
    // a roll is clamped to its range, like an affix roll
    expect(setOutcomeRoll([SANCTIFIED], 0, mods, 1, 9)).toEqual([{ ...SANCTIFIED, rolls: [1, 3, 1] }]);
  });

  it('sums the outcome at its rolls (By source and Added up), no problem', () => {
    if (target === undefined) throw new Error('no jewel target');
    const [source] = enhancementSources(GLOOM_EYE.crafts ?? [], { target, quality: 'rare' }, lookups);
    expect(source?.name).toBe('Sanctification');
    expect(source?.notAdded).toEqual([]);
    const sum = (id: number) => (source?.stats ?? []).filter((stat) => stat.id === id).reduce((total, stat) => total + stat.value, 0);
    // +1% max fire resist (40), +2% to each attribute percent (255–258), +1 all skills (127)
    expect([sum(40), sum(255), sum(256), sum(257), sum(258), sum(127)]).toEqual([1, 2, 2, 2, 2, 1]);
    const view = renderPlannedItem(GLOOM_EYE, planner);
    expect(view.enhancements.map((entry) => [entry.kind, entry.title, entry.stale])).toEqual([['sanctification', 'Sanctification', false]]);
    expect(view.enhancements[0]?.lines).toContain('+1 to All Skills');
    expect(view.addedUp.lines).toContain('+1 to All Skills');
    expect(view.addedUp.sources).toEqual(['Sanctification']);
    expect(view.notes).toEqual([]);
    expect(problemsOf(GLOOM_EYE)).toEqual([]);
  });

  it('a second sanctification adds nothing and is a problem', () => {
    const twice: PlannedItem = { ...GLOOM_EYE, crafts: [SANCTIFIED, { kind: 'sanctification', roll: 1 }] };
    const view = renderPlannedItem(twice, planner);
    expect(view.enhancements[1]?.stale).toBe(true);
    expect(view.addedUp.notAdded).toEqual([`Sanctification: ${SECOND_SANCTIFICATION}`]);
    expect(problemsOf(twice)).toEqual(['Sanctification: an item can be sanctified once, so nothing is added.']);
  });
});

describe('a sanctified jewel in a socket', () => {
  it("adds its sanctification into the host: the socket's lines, Added up and its name under Includes", () => {
    const view = renderPlannedItem(SWORD, planner);
    const socket = view.socketed[0];
    expect(socket?.kind).toBe('jewel');
    expect(socket?.lines).toContain('+1 to All Skills');
    expect(socket?.jewel?.enhancements.map((entry) => entry.title)).toEqual(['Sanctification']);
    expect(view.addedUp.lines).toContain('+1 to All Skills');
    expect(view.addedUp.sources).toEqual(['Gloom Eye']);
    // the host's own enhancements are untouched
    expect(view.enhancements).toEqual([]);
    expect(problemsOf(SWORD)).toEqual([]);
    // without the sanctification the host has no +1 to All Skills
    const plain = renderPlannedItem({ ...SWORD, socketed: [{ ...GLOOM_EYE, crafts: undefined }] }, planner);
    expect(plain.addedUp.lines).not.toContain('+1 to All Skills');
  });

  it("lists the jewel's problem with its socket", () => {
    const twice: PlannedItem = { ...SWORD, socketed: [{ ...GLOOM_EYE, crafts: [SANCTIFIED, SANCTIFIED] }] };
    expect(problemsOf(twice)).toEqual(['Socket 1, jewel: Sanctification: an item can be sanctified once, so nothing is added.']);
  });
});

describe('sanctification where it does not belong', () => {
  it('on a sword: an unfit problem, nothing added', () => {
    const sword: PlannedItem = { v: 1, base: 'crs', q: 'magic', ilvl: 99, affixes: [], crafts: [SANCTIFIED] };
    const view = renderPlannedItem(sword, planner);
    expect(view.enhancements[0]?.stale).toBe(true);
    expect(view.addedUp.lines).not.toContain('+1 to All Skills');
    const reason = NOT_SANCTIFIABLE.charAt(0).toLowerCase() + NOT_SANCTIFIABLE.slice(1);
    expect(problemsOf(sword)).toEqual([`Sanctification: ${reason}`]);
  });

  it("on a ring: added (the perk is the builds' warning, not a problem)", () => {
    const ring: PlannedItem = { v: 1, base: 'rin', q: 'magic', ilvl: 99, affixes: [], crafts: [SANCTIFIED] };
    expect(renderPlannedItem(ring, planner).addedUp.lines).toContain('+1 to All Skills');
    expect(problemsOf(ring)).toEqual([]);
  });
});

describe('in builds', () => {
  const unique = (socketed: unknown) =>
    ({ type: 'unique', id: 1, snapshot: { name: 'x', baseItem: 'Crystal Sword' }, socketed }) as unknown as ItemRef;

  it("keeps a socket filler jewel's sanctification and a planned host's jewels' (only the host's crafts are the slot's)", () => {
    expect(asSocketed([GLOOM_EYE, 'r19'])).toEqual([GLOOM_EYE, 'r19']);
    const host: PlannedItem = { ...SWORD, crafts: [{ kind: 'corruption', slot: 'weapon', roll: 1 }] };
    expect(plannedItemForBuild(host)).toEqual(SWORD);
  });

  it('loads the craft data for a variant whose only enhancement is a jewel sanctification', () => {
    expect(refHasJewelCrafts(unique([GLOOM_EYE]))).toBe(true);
    expect(refHasJewelCrafts(unique([{ ...GLOOM_EYE, crafts: undefined }]))).toBe(false);
    expect(refHasJewelCrafts({ type: 'planned', name: 'x', item: SWORD } as unknown as ItemRef)).toBe(true);
    expect(variantHasCrafts({ items: { weapon: unique([GLOOM_EYE]) } } as never)).toBe(true);
    expect(variantHasCrafts({ items: { weapon: unique(['r19']) } } as never)).toBe(false);
  });
});

describe('review fixes', () => {
  const jewelWith = (craft: CraftAnnotation): PlannedJewel => ({ ...GLOOM_EYE, crafts: [craft] });

  it('lists an outcome the data does not have, a rolls list of another length and a roll out of range (all kinds)', () => {
    expect(problemsOf(jewelWith({ kind: 'sanctification', roll: 999 }))).toEqual([
      'Sanctification: not in the current game data, so nothing is added.',
    ]);
    expect(problemsOf(jewelWith({ kind: 'sanctification', roll: 36, rolls: [1, 2] }))).toEqual([
      'Sanctification: 2 rolls stored, the outcome has 3 mods',
    ]);
    expect(problemsOf(jewelWith({ kind: 'sanctification', roll: 36, rolls: [1, 9, 1] }))).toEqual([
      'Sanctification: roll 9 is outside its range (2 to 3)',
    ]);
    const sword = (craft: CraftAnnotation): PlannedItem => ({ v: 1, base: 'crs', q: 'magic', ilvl: 99, affixes: [], crafts: [craft] });
    expect(problemsOf(sword({ kind: 'corruption', slot: 'weapon', roll: 999 }))).toEqual([
      'Corruption: not in the current game data, so nothing is added.',
    ]);
    expect(problemsOf(sword({ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] }))).toEqual([]);
    expect(problemsOf(sword({ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [999] }))).toEqual([
      'Corruption: roll 999 is outside its range (150 to 200)',
    ]);
  });

  it("counts a nested jewel's stale enhancement like an outdated affix in the builds' version diff", () => {
    const stale = jewelWith({ kind: 'sanctification', roll: 999 });
    const host: PlannedItem = { ...SWORD, socketed: [stale] };
    expect(plannedItemIssues(host, planner).outdatedAffixes).toEqual(['Sanctification']);
    expect(plannedItemIssues(SWORD, planner).outdatedAffixes).toEqual([]);
    // without the craft data it is not checked
    expect(plannedItemIssues(host, { ...planner, craftLookups: undefined }).outdatedAffixes).toEqual([]);
    expect(plannedFillerIssues([stale, 'r19'], planner)).toEqual(['Sanctification']);
    expect(plannedFillerIssues([GLOOM_EYE], planner)).toEqual([]);
    expect(diffPlannedRef({ type: 'planned', name: 'x', item: host }, planner).status).toBe('changed');
    expect(diffPlannedRef({ type: 'planned', name: 'x', item: SWORD }, planner).status).toBe('unchanged');
  });

  it('the reducer refuses a jewel any kind but a sanctification', () => {
    expect(reducePlanner(GLOOM_EYE, plannerActions.setCrafts([{ kind: 'corruption', slot: 'weapon', roll: 1 }]), rules)).toBe(GLOOM_EYE);
    expect(reducePlanner(GLOOM_EYE, plannerActions.setCrafts([SANCTIFIED, { kind: 'dstone', material: 'ppp', uses: 1 }]), rules)).toBe(
      GLOOM_EYE
    );
    expect(reducePlanner(GLOOM_EYE, plannerActions.setCrafts([]), rules)?.crafts).toBeUndefined();
  });

  it('keeps a sanctification on a base change among jewels, rings and amulets, and says what it removed', () => {
    const toMythical = reducePlanner(GLOOM_EYE, plannerActions.setBase('mjw'), rules) as PlannedItem;
    expect(toMythical.crafts).toEqual([SANCTIFIED]);
    expect(baseChangeMessage(GLOOM_EYE, toMythical, 'Mythical Jewel')).toBeNull();
    const ring: PlannedItem = {
      v: 1,
      base: 'rin',
      q: 'magic',
      ilvl: 99,
      affixes: [],
      crafts: [{ kind: 'corruption', slot: 'ring', roll: 1 }, SANCTIFIED],
    };
    const amulet = reducePlanner(ring, plannerActions.setBase('amu'), rules) as PlannedItem;
    expect(amulet.crafts).toEqual([SANCTIFIED]);
    expect(baseChangeMessage(ring, amulet, 'Amulet')).toBe(
      'Changed the base to Amulet: removed 1 enhancement (they depend on the item type; the sanctification stays).'
    );
    const sword = reducePlanner(GLOOM_EYE, plannerActions.setBase('crs'), rules) as PlannedItem;
    expect(sword.crafts).toBeUndefined();
    expect(baseChangeMessage(GLOOM_EYE, sword, 'Crystal Sword')).toContain('the enhancements (they depend on the item type)');
  });

  it("gives the card the perk a ring's sanctification needs (a build draws it as a warning when the variant lacks it)", () => {
    const ring: PlannedItem = { v: 1, base: 'rin', q: 'magic', ilvl: 99, affixes: [], crafts: [SANCTIFIED] };
    expect(renderPlannedItem(ring, planner).enhancements[0]?.perk).toEqual({
      kind: 'sanctification',
      perk: { title: 'Hallowed Accessories', tree: 'Jeweler' },
    });
    expect(renderPlannedItem(GLOOM_EYE, planner).enhancements[0]?.perk).toBeUndefined();
  });
});

describe('with the transform and anointment rules (merged with feat/item-transforms)', () => {
  const amuletTarget = (item: PlannedItem) => {
    const target = plannerEnhancementTarget(byCode('amu'), planner.typeByCode, lookups, item);
    if (target === undefined) throw new Error('no amulet target');
    return target;
  };

  it('a sanctified amulet with a corruption and an anointment: three entries in order, all summed, no second anointment', () => {
    const base: PlannedItem = { v: 1, base: 'amu', q: 'rare', ilvl: 99, affixes: [] };
    const target = amuletTarget(base);
    // the amulet's own pool (`amul`; the class amulets have their own)
    const pool = target.anointmentPools.at(0);
    if (pool === undefined) throw new Error('no amulet pool');
    let crafts: readonly CraftAnnotation[] = [];
    for (const craft of [
      { kind: 'corruption', slot: 'amulet', roll: 1 },
      { kind: 'anointment', itemType: pool.slot, roll: 1 },
      SANCTIFIED,
    ] as CraftAnnotation[])
      crafts = addCraft(crafts, craft, { target });
    expect(crafts.map((craft) => craft.kind)).toEqual(['corruption', 'anointment', 'sanctification']);
    // a pick replaces the sanctification, the others stay
    expect(addCraft(crafts, { kind: 'sanctification', roll: 1 }, { target }).map((craft) => craft.kind)).toEqual([
      'corruption',
      'anointment',
      'sanctification',
    ]);
    const amulet: PlannedItem = { ...base, crafts };
    const view = renderPlannedItem(amulet, planner);
    expect(view.enhancements.map((entry) => [entry.kind, entry.stale])).toEqual([
      ['corruption', false],
      ['anointment', false],
      ['sanctification', false],
    ]);
    expect(view.addedUp.lines).toContain('+1 to All Skills');
    expect(problemsOf(amulet)).toEqual([]);
    // rings and amulets take no second anointment
    expect(craftPickerGroups(target, lookups, crafts).map((group) => group.heading)).not.toContain(
      expect.stringContaining('Second anointment')
    );
  });

  it('a transformed glove is never sanctified: the stored one is unfit and a problem', () => {
    const gloves: PlannedItem = { v: 1, base: 'xvg', rolledAs: 'zvb', q: 'rare', ilvl: 99, affixes: [], crafts: [SANCTIFIED] };
    const target = plannerEnhancementTarget(byCode('xvg'), planner.typeByCode, lookups, gloves);
    expect(target?.transformed).toBe(true);
    expect(target?.sanctification).toBeUndefined();
    expect(problemsOf(gloves)).toContain(`Sanctification: ${NOT_SANCTIFIABLE.charAt(0).toLowerCase()}${NOT_SANCTIFIABLE.slice(1)}`);
  });

  it("the runeword flag does not hide a ring's sanctification (its rows have no nru; rings are never runewords anyway)", () => {
    const ring = enhancementTarget(byCode('rin'), 'ring', lookups, { runeword: 'magic' });
    expect(ring.sanctification).toBe('perk');
    expect(craftPickerGroups(ring, lookups, []).map((group) => group.heading)).toContain('Sanctification');
  });

  it('a base change keeps the sanctification with the transform and Maple Leaves rules', () => {
    // a mapled ring with a sanctification and a meld to an amulet: the sanctification stays, the meld and mapled go
    const ring: PlannedItem = {
      v: 1,
      base: 'rin',
      q: 'rare',
      ilvl: 99,
      affixes: [],
      crafts: [{ kind: 'meld', material: 'grb', uses: 1 }, SANCTIFIED],
      mapled: true,
    };
    const amulet = reducePlanner(ring, plannerActions.setBase('amu'), rules) as PlannedItem;
    expect(amulet.crafts).toEqual([SANCTIFIED]);
    expect(amulet.mapled).toBeUndefined();
    // a jewel takes no Maple Leaves and no transform, before or after
    const mythical = reducePlanner(GLOOM_EYE, plannerActions.setBase('mjw'), rules) as PlannedItem;
    expect(reducePlanner(mythical, plannerActions.setMapled(true), rules)).toBe(mythical);
    expect(reducePlanner(mythical, plannerActions.setRolledAs('zvb'), rules)).toBe(mythical);
    // transformed gloves to a ring: the transform and every enhancement go (a glove takes no sanctification)
    const gloves: PlannedItem = { v: 1, base: 'xvg', rolledAs: 'zvb', q: 'rare', ilvl: 99, affixes: [], crafts: [SANCTIFIED] };
    const toRing = reducePlanner(gloves, plannerActions.setBase('rin'), rules) as PlannedItem;
    expect(toRing.rolledAs).toBeUndefined();
    expect(toRing.crafts).toBeUndefined();
  });
});
