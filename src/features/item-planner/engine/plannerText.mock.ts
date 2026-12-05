/**
 * A small hand-made game data set for the planner's numbers (plannerItemText.ts): a few bases, affixes with saved-stat
 * ranges and an itemtext.json with the ESR rows (stat ids, columns, strings) the cases need.
 */
import type { Affix, AffixMod, ItemTextBundle, ItemTextStatDef } from '@/features/game-data/engine/schema';
import type { PlannedAffix, PlannedItem } from '../model/plannedItem';
import type { PlannerTextData } from './plannerItemText';
import { affixSignature } from './plannerStats';
import { affix, base } from './plannerRules.mock';

type Entry = [number, number, number, number];

export const mod = (prop: string, min: number, max: number, stats?: Entry[], text?: string): AffixMod => ({
  prop,
  param: null,
  min,
  max,
  ...(stats === undefined ? {} : { stats }),
  ...(text === undefined ? {} : { text }),
});

// --- bases -------------------------------------------------------------------------------------------------------

export const BLADE = base('bld', { name: 'Blade', type: 'swor', dmg1: [10, 20], socketCaps: [2, 3, 4] });
export const PLATE = base('plt', {
  name: 'Plate',
  kind: 'armor',
  type: 'tors',
  ancestors: ['tors', 'armo'],
  def: [100, 120],
  dmg1: null,
  socketCaps: [2, 3, 3],
});
export const WAND = base('wnd', { name: 'Wand', type: 'wand', ancestors: ['wand', 'staf', 'rod', 'weap'], staffMods: 'nec' });
export const QUIVER = base('aq2', {
  name: 'Arrows',
  type: 'arrm',
  ancestors: ['arrm', 'bowq', 'misl', 'misc'],
  dmg1: null,
  socketCaps: [0, 0, 0],
});

// --- affixes (ids are 0-based rows; a save stores id + 1) ---------------------------------------------------------

/** Enhanced damage: one roll for both stats */
export const P_ED = affix('p', 0, 'Sharp', {
  group: 1,
  mods: [
    mod('dmg%', 40, 60, [
      [17, 0, 40, 60],
      [18, 0, 40, 60],
    ]),
  ],
});
/** Enhanced defence + flat defence */
export const P_DEF = affix('p', 1, 'Sturdy', {
  group: 2,
  itypes: ['armo'],
  mods: [mod('ac%', 20, 30, [[16, 0, 20, 30]]), mod('ac', 5, 5, [[31, 0, 5, 5]])],
});
/** A cold damage pair: fixed halves and a fixed length param (that a save does not store on the min / max stats) */
export const P_COLD = affix('p', 2, 'Icy', {
  group: 3,
  mods: [
    mod('dmg-cold', 3, 5, [
      [54, 0, 3, 3],
      [55, 0, 5, 5],
      [56, 0, 50, 50],
    ]),
  ],
});
export const S_COLD = affix('s', 2, 'of Frost', {
  group: 23,
  mods: [
    mod('dmg-cold', 2, 4, [
      [54, 0, 2, 2],
      [55, 0, 4, 4],
      [56, 0, 75, 75],
    ]),
  ],
});
/** A range written high-to-low (`dmg-ac`) */
export const S_REVERSED = affix('s', 0, 'of Puncturing', { group: 20, mods: [mod('dmg-ac', -25, -50, [[120, 0, -25, -50]])] });
export const S_STR = affix('s', 1, 'of Might', { group: 21, reqLvl: 30, mods: [mod('str', 5, 10, [[0, 0, 5, 10]])] });
/** Socketed (3): text only */
export const P_SOCKET = affix('p', 3, "Mechanic's", { group: 4, rare: false, mods: [mod('sock', 3, 3, undefined, 'Socketed (3)')] });
/** Diablo's: ethereal (text) + indestructible (a stat) */
export const P_DIABLO = affix('p', 4, "Diablo's", {
  group: 5,
  mods: [mod('ethereal', 1, 1, undefined, 'Ethereal (Cannot be Repaired)'), mod('indestruct', 1, 1, [[152, 0, 1, 1]])],
});
/** A random class skill: text only */
export const S_RANDOM = affix('s', 3, 'of the Necromancer', {
  group: 24,
  mods: [mod('skill-rand', 1, 3, undefined, '+3 to a random Necromancer Skill')],
});
/** The Poison Enhanced Arrow proc: event skill param `1581 << 6 | 5` (above 16 bits), chance 5 */
export const S_PROC = affix('s', 4, 'of Arrows', { group: 25, mods: [mod('hit-skill', 5, 5, [[198, (1581 << 6) | 5, 5, 5]])] });
export const A_LIFE = affix('a', 0, 'Auto', { group: 7, mods: [mod('hp', 10, 20, [[7, 0, 10, 20]])] });
/** A class affix with a class-specific required level */
export const P_CLASS = affix('p', 5, 'Necro', { group: 6, reqCls: 'nec', clsReqLvl: 5, mods: [mod('hp', 3, 3, [[7, 0, 3, 3]])] });

export const AFFIXES: Affix[] = [P_ED, P_DEF, P_COLD, S_COLD, S_REVERSED, S_STR, P_SOCKET, P_DIABLO, S_RANDOM, S_PROC, A_LIFE, P_CLASS];

// --- itemtext.json ------------------------------------------------------------------------------------------------

const STATS: Record<number, ItemTextStatDef> = {
  0: { stat: 'strength', descpriority: 67, descfunc: 19, descstrpos: 'ModStr1a' },
  7: { stat: 'maxhp', descpriority: 59, descfunc: 19, descstrpos: 'ModStr1u' },
  16: { stat: 'item_armor_percent', descpriority: 74, descfunc: 19, descstrpos: 'Modstr2v' },
  17: { stat: 'item_maxdamage_percent', op: 13, descpriority: 129, descfunc: 19, descstrpos: 'ModStr2j' },
  18: { stat: 'item_mindamage_percent', op: 13, descpriority: 130, descfunc: 19, descstrpos: 'ModStr2k' },
  31: { stat: 'armorclass', descpriority: 71, descfunc: 19, descstrpos: 'ModStr1i' },
  54: { stat: 'coldmindam', descpriority: 96, descfunc: 19, descstrpos: 'ModStr1t' },
  55: { stat: 'coldmaxdam', descpriority: 95, descfunc: 19, descstrpos: 'ModStr1s' },
  56: { stat: 'coldlength' },
  92: { stat: 'item_levelreq', descfunc: 19, descstrpos: 'moditemreqflat' },
  120: { stat: 'item_fractionaltargetac', descpriority: 70, descfunc: 20, descstrpos: 'ModStr2g' },
  152: { stat: 'item_indesctructible', descpriority: 160, descfunc: 19, descstrpos: 'ModStre9s' },
  198: { stat: 'item_skillonhit', descpriority: 160, descfunc: 15, descstrpos: 'ItemExpansiveChanc1' },
};

const STRINGS: Record<string, string> = {
  ItemExpansiveChanc1: '%d%% Chance to Cast Level %d %s on Striking',
  ModStr1a: '%+d to Strength',
  ModStr1i: '%+d Defense',
  ModStr1s: '%+d to Maximum Cold Damage to Attacks',
  ModStr1t: '%+d to Minimum Cold Damage to Attacks',
  ModStr1u: '%+d to Life',
  ModStr2g: '%d%% Target Defense',
  ModStr2j: '%+d%% Enhanced Maximum Damage',
  ModStr2k: '%+d%% Enhanced Minimum Damage',
  ModStre9s: 'Indestructible',
  Modstr2v: '%+d%% Enhanced Defense',
  strModColdDamageRange: 'Adds %d-%d Cold Damage to Attacks',
  strModEnhancedDamage: '%+d%% Enhanced Damage',
};

export const ITEM_TEXT: ItemTextBundle = {
  stats: Array.from({ length: 200 }, (_, id) => STATS[id] ?? null),
  strings: STRINGS,
  skills: [{ id: 1581, name: 'Poison Enhanced Arrow' }],
  classes: [],
  monsters: [],
  monTypes: [],
  // by save id (Affix.id + 1)
  magicPrefixes: [null, 'Sharp', 'Sturdy', 'Icy', "Mechanic's", "Diablo's", 'Necro'],
  magicSuffixes: [null, 'of Puncturing', 'of Might', 'of Frost', 'of the Necromancer', 'of Arrows'],
  autoAffixes: [null, 'Auto'],
  rareNames: [null],
  lowQuality: [],
  superior: 'Superior',
  bases: {
    bld: { d1: [10, 20], str: 50, lvl: 5 },
    plt: { str: 60, lvl: 10, gem: 2 },
    r01: { lvl: 11 },
  },
  socketables: {
    // weapon column: +15% ED; shield column (gem apply type 2): +30 defence
    r01: [
      [
        [17, 0, 15],
        [18, 0, 15],
      ],
      [[0, 0, 7]],
      [[31, 0, 30]],
    ],
  },
  levels: { uniques: [], setItems: [], magicPrefixes: [0, 12, 8, 3, 1, 1, 1], magicSuffixes: [0, 4, 30, 2, 1, 1], autoAffixes: [0, 3] },
};

export const TEXT_DATA: PlannerTextData = {
  bases: [BLADE, PLATE, WAND, QUIVER],
  affixes: AFFIXES,
  types: [
    { code: 'swor', thresholds: [25, 40], magic: false, rare: true, normal: false },
    { code: 'tors', thresholds: [25, 40], magic: false, rare: true, normal: false },
  ],
  itemText: ITEM_TEXT,
  materials: [{ code: 'r01', name: 'El Rune' }],
  // no storage limits in the mock (the real ones: plannerAddedUp.test.ts)
  statSave: [],
};

export const pickAt = (a: Affix, rolls: number[] = a.mods.map((m) => m.max)): PlannedAffix => ({
  k: a.kind,
  id: a.id,
  name: a.name,
  sig: affixSignature(a, AFFIXES),
  rolls,
});

export function item(extra: Partial<PlannedItem> = {}): PlannedItem {
  return { v: 1, base: 'bld', q: 'rare', ilvl: 99, affixes: [], ...extra };
}
