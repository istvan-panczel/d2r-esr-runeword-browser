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
import {
  isJewelBase,
  isJewelCode,
  JEWEL_BASE_CODES,
  JEWEL_BASE_NAMES,
  socketedFillers,
  socketJewelPrefix,
  socketPlace,
} from './plannerJewels';
import { affixStatuses, baseThresholds, hasFreeSlot, isPlannerBase, itemProblems, slotLimits } from './plannerLegality';
import { kindSlots, kindSlotsHeading } from './plannerAffixList';
import { renderPlannedItem, type PlannerTextData } from './plannerItemText';
import { plannerActions as act, reducePlanner, type PlannerRules } from './plannerReducer';
import { jewelsFitRow, rowJewelChoices, rowJewels, rowRunes, runewordJewelSockets, runewordState } from './plannerRuneword';
import {
  baseChangeMessage,
  runewordJewelsMessage,
  runewordRemovedMessage,
  socketLoss,
  socketLossConfirm,
  socketLossMessage,
} from './plannerPreview';
import { plannerSocketCap } from './plannerSockets';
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
    // the names the texts use without the game data
    for (const code of JEWEL_BASE_CODES) expect(JEWEL_BASE_NAMES[code]).toBe(baseOf(code).name);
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
    // the headings show the total too; a kind with room of its own says the total is reached (2 + 2)
    const twoTwo = { ...GLOOM_EYE, affixes: [pick('p', 846), pick('p', 220), pick('s', 73), pick('s', 343)] };
    const twoTwoSlots = kindSlots(twoTwo, JEWEL, affixStatuses(twoTwo, JEWEL, DATA.affixes).picked, 'p');
    expect(twoTwoSlots).toMatchObject({ empty: 0, total: { used: 4, limit: 4 }, totalFull: true });
    expect(kindSlotsHeading('Prefixes', twoTwoSlots)).toBe('Prefixes (2 of 3 · 4 of 4 in total)');
    expect(kindSlots(four, JEWEL, statuses.picked, 'p')).toMatchObject({ totalFull: false }); // 3 of 3: full of its own
    const oneSlots = kindSlots(GLOOM_EYE, JEWEL, affixStatuses(GLOOM_EYE, JEWEL, DATA.affixes).picked, 's');
    expect(oneSlots).toMatchObject({ empty: 1, totalFull: false });
    expect(kindSlotsHeading('Suffixes', oneSlots)).toBe('Suffixes (1 of 3 · 3 of 4 in total)');
    // a magic jewel and gear: no total of their own
    const magic = { ...GLOOM_EYE, q: 'magic' as const, affixes: [pick('p', 846)] };
    expect(kindSlotsHeading('Prefixes', kindSlots(magic, JEWEL, affixStatuses(magic, JEWEL, DATA.affixes).picked, 'p'))).toBe(
      'Prefixes (1 of 1)'
    );
    // the reducer keeps it within the limit; a fifth affix (loaded) is a problem with the rule in words
    expect(reducePlanner(four, act.addAffix('s', 343), RULES)).toBe(four);
    const five = { ...four, affixes: [...four.affixes, pick('s', 343)] };
    expect(itemProblems(five, JEWEL, DATA.affixes, types)).toContain(
      'Too many affixes: 5 (the planner allows a rare jewel at most 4 affixes: up to 3 prefixes and 3 suffixes)'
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

  it("a magic quiver's one socket takes a planned jewel like any socket", () => {
    const quiver: PlannedItem = { v: 1, base: 'aq2', q: 'magic', ilvl: 30, affixes: [], sockets: 1 };
    const filled = reducePlanner(quiver, act.setSocketJewel(0, GLOOM_EYE), RULES) as PlannedItem;
    expect(filled.socketed).toEqual([GLOOM_EYE]);
    expect(reducePlanner(filled, act.setSocketJewel(1, GLOOM_EYE), RULES)).toBe(filled);
    expect(renderPlannedItem(filled, DATA).addedUp.lines).toContain('All Resists +15');
  });

  it('the share code of a 6-socket item full of the longest sanctified rare jewels decodes within the limit', () => {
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
      // its sanctification (a jewel's only enhancement), rolls past the data's to be safe
      crafts: [{ kind: 'sanctification', roll: 217, rolls: [1000, 1000, 1000] }],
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

/**
 * Runeword jewel sockets (owner decision: a magic or rare planned jewel of the recipe's kind fills a runeword's jewel
 * socket; its stats count). Gold Scarab (Runeword967, body armour, Ko + Metal + Mu + Shi): rows with no jewel (4
 * sockets), one Jewel or one Mythical Jewel (5), and two jewels in every order of kinds (6). Sunlight (Runeword972,
 * shields, Sun + Ko + U): one Jewel or one Mythical Jewel (4 sockets).
 */
describe('runeword jewel sockets', () => {
  const runewordNamed = (name: string) => {
    const runeword = runewords.find((entry) => entry.name === name);
    if (runeword === undefined) throw new Error(name);
    return runeword;
  };
  const SCARAB = runewordNamed('Gold Scarab');
  const SUNLIGHT = runewordNamed('Sunlight');
  const MYTHIC: PlannedJewel = { ...GLOOM_EYE, base: 'mjw', name: 'Dread Star' };
  const ARMOUR = baseOf('scl'); // Scale Mail: 6 sockets at item level 99
  const rowIndex = (runeword: typeof SCARAB, codes: string) => runeword.rows.findIndex((row) => row.codes.join(',') === codes);
  /** A magic Scale Mail with Gold Scarab in 6 sockets (row 2 picked: two Jewels), its jewel sockets empty */
  const scarab = (): PlannedItem => {
    const bare: PlannedItem = { v: 1, base: 'scl', q: 'magic', ilvl: 99, def: 77, affixes: [] };
    const made = reducePlanner(bare, act.setRuneword(SCARAB.key, rowIndex(SCARAB, 'jew,jew,r19,r88,r40,r03')), RULES);
    if (made === null || made.rw === undefined) throw new Error('Gold Scarab');
    return made;
  };
  const row = (item: PlannedItem | null) => {
    const state = item === null ? undefined : runewordState(item, ARMOUR, runewords);
    return state?.status === 'ok' ? rowJewels(state.row).join(',') : state?.status;
  };

  it('the data: rows that differ only by jewel kind have the same mods, and every order of kinds has a row', () => {
    let groups = 0;
    for (const runeword of runewords) {
      const byRecipe = new Map<string, (typeof runeword.rows)[number][]>();
      for (const entry of runeword.rows) {
        if (rowJewels(entry).length === 0) continue;
        const key = JSON.stringify([rowRunes(entry), entry.sockets, entry.itypes, entry.etypes]);
        byRecipe.set(key, [...(byRecipe.get(key) ?? []), entry]);
      }
      for (const [key, rows] of byRecipe) {
        groups++;
        const first = rows[0];
        for (const entry of rows)
          expect(JSON.stringify([entry.mods, entry.reqLvl]), `${runeword.name} ${key}`).toBe(JSON.stringify([first?.mods, first?.reqLvl]));
        const count = rowJewels(first ?? { codes: [] }).length;
        expect(rows.length, `${runeword.name} ${key}: ${rows.map((entry) => entry.codes.join(',')).join(' / ')}`).toBe(2 ** count);
      }
    }
    expect(groups).toBeGreaterThan(20);
  });

  it("rowJewelChoices: the n-th jewel socket's kinds given the other fills, a null fill (a named filler) fitting any", () => {
    const rows = SCARAB.rows.filter((entry) => entry.sockets === 6 && rowJewels(entry).length === 2);
    expect(rowJewelChoices(rows, [], 0)).toEqual(['jew', 'mjw']);
    expect(rowJewelChoices(rows, ['jew'], 1)).toEqual(['jew', 'mjw']);
    expect(rowJewelChoices(rows, [null, 'mjw'], 0)).toEqual(['jew', 'mjw']);
    // only the Jewel rows left: the second socket of a Jewel + ? item takes a Jewel; no third jewel socket
    const jewOnly = rows.filter((entry) => !entry.codes.includes('mjw'));
    expect(rowJewelChoices(jewOnly, ['jew'], 1)).toEqual(['jew']);
    expect(rowJewelChoices(rows, ['jew', 'jew'], 2)).toEqual([]);
    expect(jewelsFitRow(jewOnly[0] ?? { codes: [] }, [null, 'jew'])).toBe(true);
    expect(jewelsFitRow(jewOnly[0] ?? { codes: [] }, ['mjw'])).toBe(false);
  });

  it('picking a runeword with jewel sockets: the runes from socket 1, the jewel sockets empty after them, the first row', () => {
    const item = scarab();
    expect(item.sockets).toBe(6);
    expect(item.socketed).toEqual(['r19', 'r88', 'r40', 'r03']);
    expect(row(item)).toBe('jew,jew');
    expect(runewordJewelSockets(item, ARMOUR, runewords)).toEqual({ count: 2, choices: [['jew', 'mjw']] });
    expect(runewordJewelSockets({ ...item, socketed: [...(item.socketed ?? []), GLOOM_EYE] }, ARMOUR, runewords)).toEqual({
      count: 2,
      choices: [
        ['jew', 'mjw'],
        ['jew', 'mjw'],
      ],
    });
  });

  it('a jewel goes into the first empty jewel socket, of either kind; the row follows the jewels in order', () => {
    const item = scarab();
    const one = reducePlanner(item, act.setSocketJewel(4, MYTHIC), RULES);
    expect(one?.socketed).toEqual([...(item.socketed ?? []), MYTHIC]);
    expect(row(one)).toBe('mjw,mjw');
    const two = reducePlanner(one, act.setSocketJewel(5, GLOOM_EYE), RULES);
    expect(row(two)).toBe('mjw,jew');
    expect(two?.rw?.rolls).toEqual(item.rw?.rolls); // the rows have the same mods: the rolls stay
    expect(itemProblems(two as PlannedItem, ARMOUR, DATA.affixes, types, runewords, DATA)).toEqual([]);
    // editing a jewel in place, either kind
    const edited = reducePlanner(two, act.setSocketJewel(4, GLOOM_EYE), RULES);
    expect(row(edited)).toBe('jew,jew');
    // not into a rune socket, not past the first empty socket, not past the sockets; no filler into a jewel socket
    expect(reducePlanner(item, act.setSocketJewel(3, GLOOM_EYE), RULES)).toBe(item);
    expect(reducePlanner(item, act.setSocketJewel(5, GLOOM_EYE), RULES)).toBe(item);
    expect(reducePlanner(two, act.setSocketJewel(6, GLOOM_EYE), RULES)).toBe(two);
    expect(reducePlanner(item, act.setFiller(4, 'r01'), RULES)).toBe(item);
  });

  it('removing a jewel empties its socket, the later one moves up; the runes stay', () => {
    const two = reducePlanner(reducePlanner(scarab(), act.setSocketJewel(4, MYTHIC), RULES), act.setSocketJewel(5, GLOOM_EYE), RULES);
    const removed = reducePlanner(two, act.clearFiller(4), RULES);
    expect(removed?.socketed).toEqual(['r19', 'r88', 'r40', 'r03', GLOOM_EYE]);
    expect(row(removed)).toBe('jew,jew');
    expect(reducePlanner(two, act.clearFiller(0), RULES)).toBe(two); // a rune
  });

  it('a recipe with one jewel socket takes one jewel of the kind its rows ask for', () => {
    const shield: PlannedItem = { v: 1, base: 'kit', q: 'magic', ilvl: 99, def: 45, affixes: [] };
    const made = reducePlanner(shield, act.setRuneword(SUNLIGHT.key, rowIndex(SUNLIGHT, 'jew,r90,r19,r02')), RULES);
    expect(made?.socketed).toEqual(['r90', 'r19', 'r02']);
    const withJewel = reducePlanner(made, act.setSocketJewel(3, MYTHIC), RULES);
    expect(runewordState(withJewel as PlannedItem, baseOf('kit'), runewords)).toMatchObject({ status: 'ok' });
    expect(runewordJewelSockets(withJewel as PlannedItem, baseOf('kit'), runewords)).toEqual({ count: 1, choices: [['jew', 'mjw']] });
    // with only the Jewel row in the data, a Mythical Jewel is not taken, and a loaded one is a problem
    const jewOnly = runewords.map((entry) =>
      entry === SUNLIGHT ? { ...entry, rows: entry.rows.filter((r) => !r.codes.includes('mjw')) } : entry
    );
    const rules = { ...RULES, runewords: jewOnly };
    expect(reducePlanner(made, act.setSocketJewel(3, MYTHIC), rules)).toBe(made);
    expect(runewordJewelSockets(made as PlannedItem, baseOf('kit'), jewOnly)).toEqual({ count: 1, choices: [['jew']] });
    expect(itemProblems(withJewel as PlannedItem, baseOf('kit'), DATA.affixes, types, jewOnly, DATA)).toEqual([
      'Runeword "Sunlight": jewel socket 1 holds a Mythical Jewel, but its recipe takes a Jewel there',
    ]);
    // a rune or gem in the jewel socket (a loaded item)
    expect(
      itemProblems(
        { ...(made as PlannedItem), socketed: ['r90', 'r19', 'r02', 'r01'] },
        baseOf('kit'),
        DATA.affixes,
        types,
        runewords,
        DATA
      )
    ).toEqual(['Runeword "Sunlight": jewel socket 1 holds a rune or gem (only a jewel goes there)']);
    // a jewel's own problems in a runeword's jewel socket name it in the recipe's jewel order, as the socket list does
    const outdated: PlannedJewel = { ...MYTHIC, affixes: [{ ...pick('p', 846), name: 'Gone', sig: 'x', id: 99999 }] };
    const withOutdated = { ...(withJewel as PlannedItem), socketed: ['r90', 'r19', 'r02', outdated] };
    expect(itemProblems(withOutdated, baseOf('kit'), DATA.affixes, types, runewords, DATA)).toContain(
      'Jewel socket 1: Prefix "Gone": Outdated affix: no longer in the game data'
    );
    expect([socketPlace(withOutdated, 3), socketJewelPrefix(withOutdated, 3)]).toEqual(['jewel socket 1', 'Jewel socket 1']);
    expect([socketPlace(SWORD, 1), socketJewelPrefix(SWORD, 1)]).toEqual(['socket 2', 'Socket 2, jewel']);
  });

  it("a jewel's stats and required level count in a runeword's jewel socket", () => {
    const item = reducePlanner(scarab(), act.setSocketJewel(4, GLOOM_EYE), RULES) as PlannedItem;
    const without = renderPlannedItem(scarab(), DATA);
    const view = renderPlannedItem(item, DATA);
    expect(view.runeword?.status).toBe('ok');
    expect(view.socketed.map((entry) => [entry.index, entry.kind, entry.name])).toEqual([
      [0, 'filler', 'Ko Rune'],
      [1, 'filler', 'Metal Rune'],
      [2, 'filler', 'Mu Rune'],
      [3, 'filler', 'Shi Rune'],
      [4, 'jewel', 'Gloom Eye'],
    ]);
    expect(view.socketSlots.map((slot) => slot.kind)).toEqual(['filler', 'filler', 'filler', 'filler', 'jewel', 'empty']);
    expect(view.addedUp.sources).toEqual(['Runeword Gold Scarab', 'Ko Rune', 'Metal Rune', 'Mu Rune', 'Shi Rune', 'Gloom Eye']);
    expect(view.addedUp.lines).toContain('All Resists +15');
    expect(without.addedUp.lines).not.toContain('All Resists +15');
    expect(view.requiredLevel).toBeGreaterThanOrEqual(58);
  });

  it('removing the runeword, a change to rare, an item level or base that drops it: every socket empty, jewels too', () => {
    const two = reducePlanner(
      reducePlanner(scarab(), act.setSocketJewel(4, MYTHIC), RULES),
      act.setSocketJewel(5, GLOOM_EYE),
      RULES
    ) as PlannedItem;
    const removed = reducePlanner(two, act.removeRuneword(), RULES) as PlannedItem;
    expect(removed).toMatchObject({ sockets: 6 });
    expect(removed.socketed).toBeUndefined();
    expect(runewordRemovedMessage(two, removed)).toBe(
      'Removed the runeword Gold Scarab. The sockets are empty now (the 2 planned jewels were removed too).'
    );
    const rare = reducePlanner(two, act.setQuality('rare'), RULES) as PlannedItem;
    expect([rare.rw, rare.socketed]).toEqual([undefined, undefined]);
    const low = reducePlanner(two, act.setItemLevel(20), RULES) as PlannedItem;
    expect([low.rw, low.socketed]).toEqual([undefined, undefined]);
    expect(runewordRemovedMessage(two, low)).toContain('(the 2 planned jewels were removed too)');
    // Ring Mail has at most 5 sockets: Gold Scarab stays in its 5-socket recipe with the first jewel
    const ring = reducePlanner(two, act.setBase('rng'), RULES) as PlannedItem;
    expect([ring.rw?.name, ring.sockets, ring.socketed]).toEqual(['Gold Scarab', 5, [...(two.socketed ?? []).slice(0, 5)]]);
    expect(baseChangeMessage(two, ring, 'Ring Mail')).toBe(
      'Changed the base to Ring Mail: removed 1 socket past its limit with 1 planned jewel.'
    );
    // a shield: no row fits, the runeword goes and the sockets are emptied; Plate Mail (6 sockets) keeps it all
    const shield = reducePlanner(two, act.setBase('kit'), RULES) as PlannedItem;
    expect([shield.rw, shield.socketed]).toEqual([undefined, undefined]);
    expect(baseChangeMessage(two, shield, 'Kite Shield')).toContain('the sockets are empty now, its planned jewels too');
    const kept = reducePlanner(two, act.setBase('plt'), RULES) as PlannedItem;
    expect(kept.rw?.name).toBe('Gold Scarab');
    expect(kept.socketed).toEqual(two.socketed);
  });

  it('replacing the runeword keeps the jewels where the new recipe has jewel sockets of their kinds, else drops them', () => {
    const two = reducePlanner(
      reducePlanner(scarab(), act.setSocketJewel(4, MYTHIC), RULES),
      act.setSocketJewel(5, GLOOM_EYE),
      RULES
    ) as PlannedItem;
    // Gold Scarab in 5 sockets: one jewel socket, two jewels: both dropped
    const five = reducePlanner(two, act.setRuneword(SCARAB.key, rowIndex(SCARAB, 'jew,r19,r88,r40,r03')), RULES) as PlannedItem;
    expect(five.socketed).toEqual(['r19', 'r88', 'r40', 'r03']);
    expect(runewordJewelsMessage(two, five)).toBe(
      'Removed the 2 planned jewels: the recipe of Gold Scarab has no jewel sockets of their kind for them.'
    );
    // one Mythical Jewel into the 5-socket recipe: kept, the Mythical Jewel row applies
    const one = { ...two, socketed: [...(two.socketed ?? []).slice(0, 5)] };
    const keptOne = reducePlanner(one, act.setRuneword(SCARAB.key, rowIndex(SCARAB, 'jew,r19,r88,r40,r03')), RULES) as PlannedItem;
    expect(keptOne.socketed).toEqual(['r19', 'r88', 'r40', 'r03', MYTHIC]);
    expect(row(keptOne)).toBe('mjw');
    expect(runewordJewelsMessage(one, keptOne)).toBeNull();
    // an item without a runeword: its planned jewel goes into the recipe's jewel socket, its fillers are replaced
    const plain: PlannedItem = { v: 1, base: 'scl', q: 'magic', ilvl: 99, def: 77, affixes: [], sockets: 5, socketed: ['r01', GLOOM_EYE] };
    const made = reducePlanner(plain, act.setRuneword(SCARAB.key, rowIndex(SCARAB, 'jew,r19,r88,r40,r03')), RULES) as PlannedItem;
    expect(made.socketed).toEqual(['r19', 'r88', 'r40', 'r03', GLOOM_EYE]);
  });

  it('an item level that lowers the socket limit keeps the runeword on a shorter recipe and says which jewels went', () => {
    const two = reducePlanner(
      reducePlanner(scarab(), act.setSocketJewel(4, MYTHIC), RULES),
      act.setSocketJewel(5, GLOOM_EYE),
      RULES
    ) as PlannedItem;
    const thresholds = baseThresholds(ARMOUR, types);
    const ilvl = Array.from({ length: 99 }, (_, i) => i + 1).find((level) => plannerSocketCap(ARMOUR, level, thresholds) === 4);
    if (ilvl === undefined) throw new Error('no item level with 4 sockets');
    const action = act.setItemLevel(ilvl);
    const low = reducePlanner(two, action, RULES) as PlannedItem;
    expect([low.rw?.name, low.sockets, low.socketed]).toEqual(['Gold Scarab', 4, (two.socketed ?? []).slice(0, 4)]);
    expect(runewordRemovedMessage(two, low)).toBeNull();
    expect(socketLossMessage(two, low, action)).toBe(
      `At item level ${String(ilvl)} the base takes at most 4 sockets: removed 2 planned jewels. The runeword Gold Scarab stays, on its 4-socket recipe.`
    );
    // the runeword removed: its own message says it, not this one
    const lower = reducePlanner(two, act.setItemLevel(1), RULES) as PlannedItem;
    expect(lower.rw).toBeUndefined();
    expect(socketLossMessage(two, lower, act.setItemLevel(1))).toBeNull();
    // only the item level path asks nothing: it is a toast
    expect(socketLossConfirm(two, low, action)).toBeNull();
  });

  it('a stored runeword without jewels keeps its row; load makes the nested jewel ids current', () => {
    const item = scarab();
    const loaded = reducePlanner(null, act.load(item), RULES);
    expect(loaded).toEqual(item);
    expect(row(loaded)).toBe('jew,jew');
  });
});

describe('what an action removed from the sockets', () => {
  const MYTHIC: PlannedJewel = { ...GLOOM_EYE, base: 'mjw', name: 'Dread Star' };
  /** A magic Scale Mail with 6 sockets: a rune, three jewels, a rune, a jewel */
  const FULL: PlannedItem = {
    v: 1,
    base: 'scl',
    q: 'magic',
    ilvl: 99,
    def: 77,
    affixes: [],
    sockets: 6,
    socketed: ['r01', GLOOM_EYE, MYTHIC, GLOOM_EYE, 'r02', MYTHIC],
  };

  it('a lower socket count: planned jewels and other fillers counted apart, asked first when a jewel goes', () => {
    const action = act.setSockets(2);
    const after = reducePlanner(FULL, action, RULES) as PlannedItem;
    expect(after.socketed).toEqual(['r01', GLOOM_EYE]);
    expect(socketLoss(FULL, after)).toEqual({ jewels: 3, fillers: 1 });
    expect(socketLossMessage(FULL, after, action)).toBe('Lowered the sockets to 2: removed 3 planned jewels and 1 socket filler.');
    expect(socketLossConfirm(FULL, after, action)).toEqual({
      title: 'Remove planned jewels?',
      description:
        'Lowering the sockets to 2 removes 3 planned jewels and 1 socket filler. A planned jewel is kept only in its socket: to keep a copy, open it with Edit and save it to “My items” first.',
      confirm: 'Remove the jewels',
    });
    // only fillers removed: a toast, no question
    const one = reducePlanner(after, act.setSockets(1), RULES) as PlannedItem;
    expect(socketLossConfirm(after, one, act.setSockets(1))).toEqual(expect.objectContaining({ title: 'Remove a planned jewel?' }));
    const runes: PlannedItem = { ...FULL, socketed: ['r01', 'r02'] };
    const fewer = reducePlanner(runes, act.setSockets(1), RULES) as PlannedItem;
    expect(socketLossMessage(runes, fewer, act.setSockets(1))).toBe('Lowered the sockets to 1: removed 1 socket filler.');
    expect(socketLossConfirm(runes, fewer, act.setSockets(1))).toBeNull();
    // nothing removed
    expect(socketLossMessage(FULL, reducePlanner(FULL, act.setSockets(6), RULES) as PlannedItem, act.setSockets(6))).toBeNull();
  });

  it('a lower item level cuts the sockets to the base limit there', () => {
    const action = act.setItemLevel(1);
    const after = reducePlanner(FULL, action, RULES) as PlannedItem;
    const sockets = after.sockets ?? 0;
    expect(sockets).toBeLessThan(6);
    const loss = socketLoss(FULL, after);
    expect(loss.jewels + loss.fillers).toBe(6 - sockets);
    expect(socketLossMessage(FULL, after, action)).toMatch(/^At item level 1 the base takes at most .*: removed .*\.$/);
    expect(socketLossConfirm(FULL, after, action)).toBeNull();
  });

  it('a Socketed affix of fewer sockets: the message names it, and the pick asks first', () => {
    const socketed = DATA.affixes.find((affix) => affix.kind === 'p' && affix.mods.some((mod) => mod.prop === 'sock' && mod.max === 3));
    if (socketed === undefined) throw new Error('no Socketed (3) prefix');
    const action = act.addAffix('p', socketed.id);
    const after = reducePlanner(FULL, action, RULES) as PlannedItem;
    expect(after.socketed).toEqual(['r01', GLOOM_EYE, MYTHIC]);
    expect(socketLossMessage(FULL, after, action)).toBe('The Socketed affix sets 3 sockets: removed 2 planned jewels and 1 socket filler.');
    expect(socketLossConfirm(FULL, after, action)?.description).toMatch(/^This Socketed affix sets 3 sockets: it removes 2 planned jewels/);
  });

  it('the actions another message covers or the user asked for say nothing here', () => {
    expect(socketLossMessage(FULL, reducePlanner(FULL, act.clearFiller(1), RULES) as PlannedItem, act.clearFiller(1))).toBeNull();
    expect(socketLossMessage(FULL, reducePlanner(FULL, act.setFiller(1, 'r03'), RULES) as PlannedItem, act.setFiller(1, 'r03'))).toBeNull();
    const ring = reducePlanner(FULL, act.setBase('rng'), RULES) as PlannedItem;
    expect(socketLossMessage(FULL, ring, act.setBase('rng'))).toBeNull();
  });

  it('a jewel takes no automod: the reducer refuses one', () => {
    const automod = DATA.affixes.find((affix) => affix.kind === 'a');
    if (automod === undefined) throw new Error('no automod');
    expect(reducePlanner(GLOOM_EYE, act.addAffix('a', automod.id), RULES)).toBe(GLOOM_EYE);
  });
});
