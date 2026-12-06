// Jewels in the planner against the committed bundles (ESR 3.3.04): a jewel on its own (E1) and a planned jewel in a
// socket of a planned item (E2). PINNED to ESR 3.3.04's affix rows p60 Cruel, s70 of Swiftness (weapons), p846 Ruby,
// p220 Scintillating, s73 of Fervor, p238 Sapphire, p37 Blanched, s343 of Envy (jewels) and Ko Rune's numbers. When a
// test fails after an ESR update: check `pick` still finds those rows (a moved id throws with its id; look the names
// up in affixes.json and change the ids), then compare with /item-planner and re-pin.
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type {
  AffixesBundle,
  BasesBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  TxtRunewordsBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import { asPlannedItem, asPlannedJewel, type PlannedAffix, type PlannedItem, type PlannedJewel } from '../model/plannedItem';
import { decodePlannedItem, encodePlannedItem, PLANNED_ITEM_CODE_MAX_LENGTH } from './plannerCode';
import { isJewelBase, isJewelCode, JEWEL_BASE_CODES, socketedFillers } from './plannerJewels';
import { affixStatuses, hasFreeSlot, isPlannerBase, itemProblems, slotLimits } from './plannerLegality';
import { kindSlots } from './plannerAffixList';
import { renderPlannedItem, type PlannerTextData } from './plannerItemText';
import { plannerActions as act, reducePlanner, type PlannerRules } from './plannerReducer';
import { runewordState } from './plannerRuneword';
import { affixSignature } from './plannerStats';

const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf8')) as T;
const bases = json<BasesBundle>('bases.json').bases;
const types = json<TypesBundle>('types.json').types;
const runewords = json<TxtRunewordsBundle>('runewords.json').runewords;
const DATA: PlannerTextData = {
  bases,
  affixes: json<AffixesBundle>('affixes.json').affixes,
  types,
  itemText: json<ItemTextBundle>('itemtext.json'),
  materials: json<MaterialsBundle>('materials.json').items,
  runewords,
  statSave: json<StashBundle>('stash.json').stats,
};
const RULES: PlannerRules = { bases, affixes: DATA.affixes, types, runewords };
const baseOf = (code: string) => {
  const base = bases.find((entry) => entry.code === code);
  if (base === undefined) throw new Error(code);
  return base;
};
const JEWEL = baseOf('jew');

const pick = (kind: 'p' | 's' | 'a', id: number, rolls?: number[]): PlannedAffix => {
  const affix = DATA.affixes.find((entry) => entry.kind === kind && entry.id === id);
  if (affix === undefined) throw new Error(`${kind}${String(id)}`);
  return { k: kind, id, name: affix.name, sig: affixSignature(affix, DATA.affixes), rolls: rolls ?? affix.mods.map((mod) => mod.max) };
};

/** A rare jewel: +80% Enhanced Damage (Ruby), +15 all resistances (Scintillating), +30% attack speed (of Fervor) */
const GLOOM_EYE: PlannedJewel = {
  v: 1,
  base: 'jew',
  q: 'rare',
  ilvl: 90,
  affixes: [pick('p', 846), pick('p', 220), pick('s', 73)],
  name: 'Gloom Eye',
};
/** A magic Crystal Sword with Cruel (+300% Enhanced Damage) and of Swiftness, a Ko Rune and Gloom Eye in its sockets */
const SWORD: PlannedItem = {
  v: 1,
  base: 'crs',
  q: 'magic',
  ilvl: 99,
  affixes: [pick('p', 60), pick('s', 70)],
  sockets: 2,
  socketed: ['r19', GLOOM_EYE],
};

describe('jewel bases', () => {
  it('are every base of type Jewel (jewl), plannable, magic and rare', () => {
    const jewels = bases.filter((base) => base.ancestors.includes('jewl')).map((base) => base.code);
    expect(jewels.sort()).toEqual([...JEWEL_BASE_CODES].sort());
    for (const code of JEWEL_BASE_CODES) {
      expect(isJewelCode(code)).toBe(true);
      expect(isJewelBase(baseOf(code))).toBe(true);
      expect(isPlannerBase(baseOf(code), types)).toBe(true);
    }
    expect(isJewelCode('r19')).toBe(false);
  });
});

describe('a jewel on its own', () => {
  it('is valid without what only gear has, and malformed with it', () => {
    expect(asPlannedItem(GLOOM_EYE)).toEqual(GLOOM_EYE);
    for (const extra of [{ eth: true }, { def: 5 }, { extra: true }, { sockets: 1 }, { rw: { key: 'Runeword1', name: 'X', rolls: [] } }]) {
      expect(
        asPlannedItem({ ...GLOOM_EYE, ...extra, ...('rw' in extra ? { q: 'magic', name: undefined } : {}) }),
        JSON.stringify(extra)
      ).toBe(undefined);
    }
    expect(asPlannedItem({ ...GLOOM_EYE, crafts: [{ kind: 'corruption', slot: 'weapon', roll: 1 }] })).toBeUndefined();
  });

  it('a rare one has at most 4 affixes, 3 of a kind; a magic one 1 + 1', () => {
    expect(slotLimits('rare', JEWEL)).toEqual({ perKind: 3, total: 4 });
    expect(slotLimits('magic', JEWEL)).toEqual({ perKind: 1, total: 2 });
    expect(slotLimits('rare', baseOf('crs'))).toEqual({ perKind: 3, total: 6 });
    const three = { ...GLOOM_EYE, affixes: [pick('p', 846), pick('p', 220), pick('p', 238)] };
    expect(hasFreeSlot(three, JEWEL, 'p')).toBe(false);
    expect(hasFreeSlot(three, JEWEL, 's')).toBe(true);
    const four = { ...three, affixes: [...three.affixes, pick('s', 73)] };
    expect(hasFreeSlot(four, JEWEL, 's')).toBe(false);
    expect(itemProblems(four, JEWEL, DATA.affixes, types)).toEqual([]);
    // the slot blocks: the suffix block offers no free slot once 4 are on it
    const statuses = affixStatuses(four, JEWEL, DATA.affixes);
    expect(kindSlots(four, JEWEL, statuses.picked, 's')).toMatchObject({ limit: 3, empty: 0, canAddExtra: false });
    expect(kindSlots(three, JEWEL, affixStatuses(three, JEWEL, DATA.affixes).picked, 's')).toMatchObject({ empty: 1 });
    expect(statuses.suffixes.find((status) => status.affix.id === 343)?.reasons).toContain('slots-full');
    // the reducer keeps it within the limit; a fifth affix (loaded) is a problem with the rule in words
    expect(reducePlanner(four, act.addAffix('s', 343), RULES)).toBe(four);
    const five = { ...four, affixes: [...four.affixes, pick('s', 343)] };
    expect(itemProblems(five, JEWEL, DATA.affixes, types)).toContain(
      'Too many affixes: 5 (a rare jewel has at most 4 affixes: up to 3 prefixes and 3 suffixes)'
    );
    expect(affixStatuses(five, JEWEL, DATA.affixes).picked.map((status) => status.reasons.includes('slots-full'))).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it('a base change to a jewel drops what a jewel cannot have', () => {
    const sword: PlannedItem = { ...SWORD, eth: true, socketed: ['r19'], crafts: [{ kind: 'dstone', material: 'hh2', uses: 2 }] };
    const jewel = reducePlanner(sword, act.setBase('jew'), RULES);
    expect(jewel).toEqual({ v: 1, base: 'jew', q: 'magic', ilvl: 99, affixes: [] });
    // and back: nothing of the jewel blocks the gear base
    expect(reducePlanner(jewel, act.setBase('crs'), RULES)).toMatchObject({ base: 'crs', q: 'magic' });
  });

  it('renders like the stash engine shows a jewel: its name, the base name and its required level', () => {
    const view = renderPlannedItem(GLOOM_EYE, DATA);
    expect(view.name).toBe('Gloom Eye');
    expect(view.baseName).toBe('Jewel');
    expect(view.base).toEqual(['Required Level: 58']);
    expect(view.stats).toEqual(['+30% Increased Attack Speed', '+80% Enhanced Damage', 'All Resists +15']);
    const magic = renderPlannedItem({ v: 1, base: 'jew', q: 'magic', ilvl: 90, affixes: [pick('p', 846), pick('s', 73)] }, DATA);
    expect(magic.name).toBe('Ruby Jewel of Fervor');
  });
});

describe('a planned jewel in a socket', () => {
  it('is validated by asPlannedItem, one level deep, and rebuilt in the fixed key order', () => {
    const reordered = {
      ...SWORD,
      socketed: ['r19', { name: 'Gloom Eye', affixes: GLOOM_EYE.affixes, ilvl: 90, q: 'rare', base: 'jew', v: 1 }],
    };
    const item = asPlannedItem(reordered);
    expect(JSON.stringify(item)).toBe(JSON.stringify(SWORD));
    expect(asPlannedJewel(GLOOM_EYE)).toEqual(GLOOM_EYE);
    // not a jewel, a jewel with sockets, more entries than sockets, a malformed jewel
    expect(asPlannedItem({ ...SWORD, socketed: ['r19', { ...GLOOM_EYE, base: 'crs' }] })).toBeUndefined();
    expect(asPlannedItem({ ...SWORD, socketed: ['r19', { ...GLOOM_EYE, sockets: 1, socketed: ['r01'] }] })).toBeUndefined();
    expect(asPlannedItem({ ...SWORD, socketed: ['r19', GLOOM_EYE, 'r01'] })).toBeUndefined();
    expect(asPlannedItem({ ...SWORD, socketed: ['r19', { ...GLOOM_EYE, ilvl: 0 }] })).toBeUndefined();
  });

  it('counts its stats and its required level in the host (By source, Added up, Includes)', () => {
    const view = renderPlannedItem(SWORD, DATA);
    expect(view.socketed.map((entry) => [entry.index, entry.kind, entry.name])).toEqual([
      [0, 'filler', 'Ko Rune'],
      [1, 'jewel', 'Gloom Eye'],
    ]);
    const jewel = view.socketed[1];
    expect(jewel?.lines).toEqual(['+30% Increased Attack Speed', '+80% Enhanced Damage', 'All Resists +15']);
    expect(jewel?.jewel?.quality).toBe('rare');
    expect(jewel?.jewel?.requiredLevel).toBe(58);
    expect(jewel?.problems).toEqual([]);
    expect(view.socketSlots.map((slot) => slot.kind)).toEqual(['filler', 'jewel']);
    // the jewel's Ruby (58) raises the host's required level past Cruel's 46 and Ko's
    expect(view.requiredLevel).toBe(58);
    expect(view.addedUp.sources).toEqual(['Ko Rune', 'Gloom Eye']);
    // +300% (Cruel) and +80% (the jewel) in one Enhanced Damage line, of Swiftness's and the jewel's attack speed in
    // one, Ko Rune's weapon Strength (its gems.txt weapon column in ESR 3.3.04), the jewel's resistances
    expect(view.addedUp.lines).toEqual(['+60% Increased Attack Speed', '+380% Enhanced Damage', '+50 to Strength', 'All Resists +15']);
    // the jewel's Enhanced Damage is in the damage line (Crystal Sword 5 to 15, × (100 + 380) / 100)
    expect(view.base[0]).toBe('One-Hand Damage: 24 to 72');
  });

  it('a socketed jewel left empty sockets after it, and an empty socket is listed as such', () => {
    const view = renderPlannedItem({ ...SWORD, sockets: 3, socketed: [GLOOM_EYE] }, DATA);
    expect(view.socketSlots).toEqual([view.socketed[0], { index: 1, kind: 'empty' }, { index: 2, kind: 'empty' }]);
  });

  it('reports its problems with its socket named, outdated affixes included', () => {
    const outdated: PlannedJewel = { ...GLOOM_EYE, affixes: [{ ...pick('p', 846), sig: 'gone', name: 'Gone' }, pick('s', 73)] };
    const item = { ...SWORD, socketed: ['r19', outdated] };
    expect(itemProblems(item, baseOf('crs'), DATA.affixes, types, runewords, DATA)).toEqual([
      'Socket 2, jewel: Prefix "Gone": Outdated affix: no longer in the game data',
    ]);
    // without the bases (no check data) the jewels are not checked
    expect(itemProblems(item, baseOf('crs'), DATA.affixes, types)).toEqual([]);
  });

  it('reducer: setSocketJewel in socket order, clearFiller empties it, load makes its affix ids current', () => {
    const empty = { ...SWORD, socketed: undefined };
    expect(reducePlanner(empty, act.setSocketJewel(1, GLOOM_EYE), RULES)).toBe(empty); // socket 1 first
    const one = reducePlanner(empty, act.setSocketJewel(0, GLOOM_EYE), RULES);
    expect(one?.socketed).toEqual([GLOOM_EYE]);
    const two = reducePlanner(one, act.setFiller(1, 'r19'), RULES);
    expect(two?.socketed).toEqual([GLOOM_EYE, 'r19']);
    expect(reducePlanner(two, act.setSocketJewel(1, { ...GLOOM_EYE, base: 'crs' } as PlannedJewel), RULES)).toBe(two);
    expect(reducePlanner(two, act.clearFiller(0), RULES)?.socketed).toEqual(['r19']);
    // a stored jewel affix whose row moved (old id, same name and signature) is moved to the current id on load
    const moved = { ...SWORD, socketed: ['r19', { ...GLOOM_EYE, affixes: [{ ...pick('p', 846), id: 1 }, ...GLOOM_EYE.affixes.slice(1)] }] };
    const loaded = reducePlanner(null, act.load(moved), RULES);
    expect(loaded?.socketed?.[1]).toEqual(GLOOM_EYE);
  });

  it('a runeword reads its runes only: a planned jewel never changes the row', () => {
    const ice = runewords.find((runeword) => runeword.name === 'Ice');
    if (ice === undefined) throw new Error('Ice');
    const made = reducePlanner(SWORD, act.setRuneword(ice.key, 0), RULES);
    expect(made?.rw?.name).toBe('Ice');
    expect(socketedFillers([...(made?.socketed ?? []), GLOOM_EYE])).toEqual(made?.socketed);
    const withJewel = { ...(made as PlannedItem), socketed: [GLOOM_EYE, ...(made?.socketed ?? [])] };
    expect(runewordState(withJewel, baseOf('crs'), runewords).status).toBe('ok');
  });

  it('the share code of a 6-socket item full of the longest rare jewels decodes within the limit', () => {
    // the longest jewel affixes of the data (name + signature), 3 prefixes and 1 suffix per jewel, rolls at their max
    const longest = (kind: 'p' | 's', n: number) =>
      DATA.affixes
        .filter((affix) => affix.kind === kind && affix.itypes.includes('jewl'))
        .map((affix) => pick(kind, affix.id))
        .sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)
        .slice(0, n);
    const rare: PlannedJewel = {
      v: 1,
      base: 'mjw',
      q: 'rare',
      ilvl: 99,
      affixes: [...longest('p', 3), ...longest('s', 1)],
      name: 'x'.repeat(60),
    };
    const hostAffixes = (kind: 'p' | 's' | 'a', n: number) =>
      DATA.affixes
        .filter((affix) => affix.kind === kind)
        .map((affix) => pick(kind, affix.id))
        .sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)
        .slice(0, n);
    const worst: PlannedItem = {
      v: 1,
      base: '7cr',
      q: 'rare',
      ilvl: 99,
      eth: true,
      affixes: [...hostAffixes('p', 4), ...hostAffixes('s', 3), ...hostAffixes('a', 1)],
      extra: true,
      sockets: 6,
      socketed: Array.from({ length: 6 }, () => rare),
      crafts: Array.from({ length: 8 }, () => ({ kind: 'corruption' as const, slot: 'weapon', roll: 100, rolls: [1000, 1000, 1000] })),
      name: 'y'.repeat(60),
    };
    const code = encodePlannedItem(worst);
    console.log(`Worst-case share code: ${String(code.length)} characters (limit ${String(PLANNED_ITEM_CODE_MAX_LENGTH)})`);
    expect(code.length).toBeLessThanOrEqual(PLANNED_ITEM_CODE_MAX_LENGTH);
    expect(decodePlannedItem(code)).toEqual({ ok: true, item: asPlannedItem(worst) });
  });
});
