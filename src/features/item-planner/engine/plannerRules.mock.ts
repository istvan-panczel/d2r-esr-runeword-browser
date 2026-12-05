/** Small hand-made bases and affixes for the item planner tests. */
import type { Affix, AffixMod, BaseItem, TxtRuneword, TxtRunewordRow } from '@/features/game-data/engine/schema';
import type { PlannedAffix, PlannedItem } from '../model/plannedItem';
import { affixSignature } from './plannerStats';
import type { PlannerType } from './plannerLegality';
import type { PlannerRules } from './plannerReducer';

export function base(code: string, extra: Partial<BaseItem> = {}): BaseItem {
  return {
    code,
    name: code.toUpperCase(),
    kind: 'weapon',
    type: 'swor',
    type2: null,
    ancestors: ['swor', 'mele', 'weap'],
    tier: 'normal',
    family: [code, code, code],
    qlvl: 10,
    reqLvl: 1,
    reqStr: 0,
    reqDex: 0,
    gemSockets: 4,
    socketCaps: [2, 3, 4],
    dmg1: [2, 7],
    dmg2: null,
    throwDmg: null,
    speed: 0,
    strBonus: 100,
    dexBonus: 0,
    def: null,
    block: null,
    durability: 20,
    indestructible: false,
    magicLvl: 0,
    autoGroup: null,
    cls: null,
    inv: [1, 3],
    ...extra,
  };
}

/** A mod with one saved-stat entry over its range (stat 0: the legality rules never read the stat); `sock` is text-only */
const mod = (prop: string, min: number, max: number): AffixMod =>
  prop === 'sock'
    ? { prop, param: null, min, max, text: `Socketed (${String(max)})` }
    : { prop, param: null, min, max, stats: [[0, 0, min, max]] };

export function affix(kind: Affix['kind'], id: number, name: string, extra: Partial<Affix> = {}): Affix {
  return {
    id,
    kind,
    name,
    lvl: 1,
    maxLvl: 0,
    reqLvl: 1,
    cls: null,
    reqCls: null,
    clsReqLvl: 0,
    freq: 10,
    group: 1000 + id + (kind === 's' ? 500 : 0),
    rare: true,
    itypes: ['weap'],
    etypes: [],
    mods: [mod('dmg%', 10, 20)],
    stats: [],
    text: [name],
    ...extra,
  };
}

export const SWORD = base('swd', { autoGroup: 5 });
export const ARMOR = base('arm', {
  kind: 'armor',
  type: 'tors',
  ancestors: ['tors', 'armo'],
  def: [100, 120],
  dmg1: null,
  socketCaps: [2, 3, 3],
});
export const RING = base('rin', { kind: 'misc', type: 'ring', ancestors: ['ring', 'misc'], socketCaps: [1, 1, 1], dmg1: null });
export const QUIVER = base('aq2', { type: 'bowq', ancestors: ['arrm', 'bowq', 'misl', 'misc'], socketCaps: [0, 0, 0], dmg1: null });
export const NECRO_HEAD = base('nec', { kind: 'armor', type: 'head', ancestors: ['head', 'armo'], cls: 'nec', def: [10, 20], dmg1: null });
export const CHARM = base('cm1', { kind: 'misc', type: 'scha', ancestors: ['scha', 'misc'], socketCaps: [0, 0, 0], dmg1: null });
/** A throwing potion: its type is normal-only (never magic or rare) */
export const POTION = base('gps', { type: 'tpot', ancestors: ['tpot', 'thro', 'misl', 'misc'], socketCaps: [0, 0, 0], dmg1: null });
/** A made-up weapon type that can be magic but not rare */
export const MAGIC_ONLY = base('mgo', { type: 'mgon', ancestors: ['mgon', 'mele', 'weap'] });

export const P_SHARP = affix('p', 0, 'Sharp', { group: 1, mods: [mod('dmg%', 10, 20), mod('att', 5, 9)] });
export const P_FINE = affix('p', 1, 'Fine', { group: 2, lvl: 40 });
export const P_LOW = affix('p', 2, 'Low', { group: 3, maxLvl: 20 });
export const P_COMMON = affix('p', 3, 'Common', { group: 4, rare: false });
export const P_NECRO = affix('p', 4, 'Necro', { group: 5, itypes: ['weap', 'armo'], cls: 'nec' });
export const P_SHARED = affix('p', 5, 'Shared', { group: 14 });
export const P_ARMOR = affix('p', 6, 'Armored', { group: 6, itypes: ['armo'] });
export const P_EXCLUDED = affix('p', 7, 'Excluded', { group: 7, etypes: ['mele'] });
export const P_MECHANIC = affix('p', 8, "Mechanic's", { group: 8, itypes: ['weap', 'armo'], mods: [mod('sock', 3, 3)] });
export const P_THIRD = affix('p', 9, 'Third', { group: 9 });
export const P_FOURTH = affix('p', 10, 'Fourth', { group: 10 });
export const P_JEWEL = affix('p', 11, 'Jewel', { group: 11, itypes: ['ring', 'amul', 'weap', 'armo', 'misl'] });
export const P_REVERSED = affix('p', 12, 'Reversed', { group: 12, mods: [mod('dmg-ac', -25, -50)] });
export const S_MIGHT = affix('s', 0, 'of Might', { group: 20, mods: [mod('str', 5, 10)] });
export const S_SHARED = affix('s', 1, 'of Shared', { group: 14 });
export const S_TWO = affix('s', 2, 'of Two', { group: 21 });
export const S_THREE = affix('s', 3, 'of Three', { group: 22 });
export const S_FOUR = affix('s', 4, 'of Four', { group: 23 });
export const S_RING = affix('s', 5, 'of the Ring', { group: 24, itypes: ['ring', 'weap'] });
export const S_PLACEHOLDER = affix('s', 99, '', { group: 99, text: [] });
export const A_SWORD = affix('a', 0, 'Auto', { group: 5, mods: [mod('ac', 1, 3)] });
export const A_SWORD_2 = affix('a', 1, 'Auto Two', { group: 5 });
export const A_OTHER = affix('a', 2, 'Auto Other', { group: 6 });

export const AFFIXES: Affix[] = [
  P_SHARP,
  P_FINE,
  P_LOW,
  P_COMMON,
  P_NECRO,
  P_SHARED,
  P_ARMOR,
  P_EXCLUDED,
  P_MECHANIC,
  P_THIRD,
  P_FOURTH,
  P_JEWEL,
  P_REVERSED,
  S_MIGHT,
  S_SHARED,
  S_TWO,
  S_THREE,
  S_FOUR,
  S_RING,
  S_PLACEHOLDER,
  A_SWORD,
  A_SWORD_2,
  A_OTHER,
];

export const BASES: BaseItem[] = [SWORD, ARMOR, RING, QUIVER, NECRO_HEAD, CHARM, POTION, MAGIC_ONLY];

const type = (code: string, flags: Partial<PlannerType> = {}): PlannerType => ({
  code,
  thresholds: [25, 40],
  magic: false,
  rare: true,
  normal: false,
  ...flags,
});

export const TYPES: PlannerType[] = [
  type('swor'),
  type('tors'),
  type('ring', { magic: true }),
  type('bowq'),
  type('head'),
  type('scha', { magic: true, rare: false }),
  type('tpot', { rare: false, normal: true }),
  type('mgon', { rare: false }),
];

const row = (codes: string[], itypes: string[], mods: AffixMod[] = [], etypes: string[] = []): TxtRunewordRow => ({
  ingredients: codes,
  codes,
  jewels: codes.filter((code) => code === 'jew' || code === 'mjw').length,
  sockets: codes.length,
  itypes,
  etypes,
  reqLvl: 1,
  mods,
  text: [],
});

/** Two runes, swords and armour; one rolled mod and one fixed */
export const RW_STEEL: TxtRuneword = {
  key: 'Runeword1',
  name: 'Steel',
  rows: [
    row(['r01', 'r02'], ['weap', 'tors'], [mod('dmg%', 20, 30), { prop: 'ias', param: null, min: 25, max: 25, stats: [[93, 0, 25, 25]] }]),
  ],
};
/** Four runes, weapons only: needs a 4-socket item */
export const RW_FOUR: TxtRuneword = { key: 'Runeword2', name: 'Four', rows: [row(['r03', 'r04', 'r05', 'r06'], ['weap'])] };
/** Three sockets: a jewel socket first, then two runes */
export const RW_JEWEL: TxtRuneword = {
  key: 'Runeword3',
  name: 'Jeweled',
  rows: [row(['jew', 'r07', 'r08'], ['weap']), row(['mjw', 'r07', 'r08'], ['weap'])],
};
/** A gemword (a gem ingredient): not for magic items */
export const RW_GEM: TxtRuneword = { key: 'Runeword4', name: 'Gemmy', rows: [row(['gsw', 'r01'], ['weap'])] };
/** Same name as Steel, another key and recipe */
export const RW_STEEL_2: TxtRuneword = { key: 'Runeword5', name: 'Steel', rows: [row(['r09', 'r10'], ['armo'])] };
/** Three rows: the first for melee weapons, then any weapon with other mods */
export const RW_ROWS: TxtRuneword = {
  key: 'Runeword6',
  name: 'Rows',
  rows: [row(['r11', 'r12'], ['mele'], [mod('str', 1, 5)]), row(['r11', 'r12'], ['weap'], [mod('dex', 1, 9)])],
};

export const RUNEWORDS: TxtRuneword[] = [RW_STEEL, RW_FOUR, RW_JEWEL, RW_GEM, RW_STEEL_2, RW_ROWS];

export const RULES: PlannerRules = {
  bases: BASES,
  affixes: AFFIXES,
  types: TYPES,
  runewords: RUNEWORDS,
};

export const THRESHOLDS: [number, number] = [25, 40];

export function planned(extra: Partial<PlannedItem> = {}): PlannedItem {
  return { v: 1, base: 'swd', q: 'rare', ilvl: 99, affixes: [], ...extra };
}

export const pick = (a: Affix, rolls: number[] = a.mods.map((m) => m.max)): PlannedAffix => ({
  k: a.kind,
  id: a.id,
  name: a.name,
  sig: affixSignature(a, AFFIXES),
  rolls,
});
