import { describe, expect, it } from 'vitest';
import { MAGIC_BLADE, MAGIC_MYTHICAL_JEWEL, OUTDATED_AFFIX, RARE_BLADE, RARE_JEWEL } from './utils/plannedItems.mock';
import {
  alternativesSection,
  asBuildData,
  asSocketed,
  asCraftAnnotation,
  asItemAlternative,
  asLevel,
  asSkillPoints,
  asSlotFlags,
  asSpecialization,
  asVariantData,
  asVariantList,
  isItemRef,
  magicBaseForBuild,
  refHasPlannedItem,
  sanitizeItemRef,
  SPECIALIZATION_ID_MAX_LENGTH,
  SPECIALIZATION_PERKS_MAX,
} from './buildData';

const columnAffixes = { weaponsGloves: ['+1 skills'], helmsBoots: [], armorShieldsBelts: [] };

const unique = {
  type: 'unique',
  id: 7,
  snapshot: { name: 'Harlequin Crest', baseItem: 'Shako', category: 'Helm', reqLevel: 62, properties: ['+2 skills'] },
};
const runeword = {
  type: 'runeword',
  name: 'Enigma',
  variant: 1,
  snapshot: { sockets: 3, runes: ['Jah', 'Ith', 'Ber'], gems: [], allowedItems: ['Armor'], columnAffixes, reqLevel: 65 },
};
const gemword = {
  type: 'gemword',
  name: 'Gemmy',
  variant: 1,
  snapshot: { sockets: 2, gems: ['Ruby'], allowedItems: ['Helm'], columnAffixes, reqLevel: 10 },
};
const freetext = { type: 'freetext', name: 'Rare circlet' };
const setItem = {
  type: 'set',
  name: "Tal Rasha's Lidless Eye",
  snapshot: {
    name: "Tal Rasha's Lidless Eye",
    setName: "Tal Rasha's Wrappings",
    setId: "Tal Rasha's Wrappings",
    baseItem: 'Swirling Crystal',
    category: 'Orb',
    reqLevel: 65,
    properties: ['+1 to Sorceress Skill Levels'],
    partial: [{ pieces: 2, lines: ['+10% Faster Cast Rate'] }],
  },
};

describe('isItemRef', () => {
  it('accepts every well-formed variant', () => {
    expect([unique, { ...unique, type: 'mythical' }, runeword, gemword, setItem, freetext].every(isItemRef)).toBe(true);
    expect(isItemRef({ ...setItem, snapshot: { ...setItem.snapshot, partial: [] } })).toBe(true);
  });

  it('rejects refs with a missing or mistyped field the UI dereferences', () => {
    const malformed: unknown[] = [
      null,
      'Shako',
      { type: 'bogus', name: 'x' },
      { type: 'freetext' },
      { ...unique, snapshot: null },
      { ...unique, id: '7' },
      { ...unique, snapshot: { ...unique.snapshot, properties: 'not an array' } },
      { ...unique, snapshot: { ...unique.snapshot, specialProperties: [1] } },
      { ...runeword, snapshot: { ...runeword.snapshot, runes: undefined } },
      { ...runeword, snapshot: { ...runeword.snapshot, columnAffixes: { weaponsGloves: [] } } },
      { ...gemword, variant: 'one' },
      { ...setItem, name: undefined },
      { ...setItem, snapshot: null },
      { ...setItem, snapshot: { ...setItem.snapshot, setId: undefined } },
      { ...setItem, snapshot: { ...setItem.snapshot, setName: 3 } },
      { ...setItem, snapshot: { ...setItem.snapshot, reqLevel: '65' } },
      { ...setItem, snapshot: { ...setItem.snapshot, properties: 'x' } },
      { ...setItem, snapshot: { ...setItem.snapshot, partial: undefined } },
      { ...setItem, snapshot: { ...setItem.snapshot, partial: [{ pieces: '2', lines: [] }] } },
      { ...setItem, snapshot: { ...setItem.snapshot, partial: [{ pieces: 2, lines: [1] }] } },
    ];
    expect(malformed.filter(isItemRef)).toEqual([]);
  });
});

describe('asBuildData', () => {
  it('returns an empty object for non-object input', () => {
    expect(asBuildData(null)).toEqual({});
    expect(asBuildData([unique])).toEqual({});
    expect(asBuildData('x')).toEqual({});
  });

  it('keeps valid slots and drops malformed ones', () => {
    const data = asBuildData({
      items: { helmet: unique, armor: { type: 'unique', id: 1 }, weapon: 42, gloves: null },
      weaponSwap: 'garbage',
      mercenary: { armor: runeword },
      itemNotes: { helmet: 'socketed', armor: { evil: true } },
      charms: ['Annihilus', 3, null],
      ascendancy: 5,
      skills: 'Blessed Hammer',
    });
    expect(data.items).toEqual({ helmet: unique });
    expect(data.weaponSwap).toBeUndefined();
    expect(data.mercenary).toEqual({ armor: runeword });
    expect(data.itemNotes).toEqual({ helmet: 'socketed' });
    expect(data.charms).toEqual(['Annihilus']);
    expect(data.ascendancy).toBeUndefined();
    expect(data.skills).toBe('Blessed Hammer');
  });
});

/** The spec's "Full build_data Example", extended with a runeword base + fillers and a socketed unique. */
const FULL_EXAMPLE = {
  items: {
    helmet: {
      type: 'unique',
      id: 42,
      snapshot: { name: 'Harlequin Crest', baseItem: 'Shako', category: 'Helm', reqLevel: 62, properties: ['...'] },
      socketed: ['Ber Rune'],
    },
    armor: {
      type: 'runeword',
      name: 'Enigma',
      variant: 1,
      snapshot: { sockets: 3, runes: ['Jah', 'Ith', 'Ber'], gems: [], allowedItems: ['Body Armor'], columnAffixes, reqLevel: 65 },
    },
    weapon: { type: 'unique', id: 105, snapshot: { name: 'Grief', baseItem: 'Phase Blade', properties: ['...'] } },
    gloves: { type: 'freetext', name: '3/20 rare java gloves' },
    ring1: { type: 'unique', id: 210, snapshot: { name: 'Stone of Jordan', baseItem: 'Ring', properties: ['...'] } },
  },
  weaponSwap: {
    shield2: {
      type: 'runeword',
      name: 'Spirit',
      variant: 1,
      snapshot: { sockets: 4, runes: ['Tal', 'Thul', 'Ort', 'Amn'], gems: [], allowedItems: ['Any Shield'], columnAffixes, reqLevel: 25 },
      base: { code: 'uit', name: 'Monarch' },
      socketed: ['Rainbow Facet'],
    },
  },
  mercenary: {
    helmet: { type: 'unique', id: 150, snapshot: { name: "Andariel's Visage", baseItem: 'Demonhead', properties: ['...'] } },
    armor: {
      type: 'runeword',
      name: 'Fortitude',
      variant: 1,
      snapshot: { sockets: 4, runes: ['El', 'Sol', 'Dol', 'Lo'], gems: [], allowedItems: ['Body Armor'], columnAffixes, reqLevel: 59 },
    },
  },
  itemNotes: { helmet: 'Ber socketed' },
  charms: ['Annihilus', 'Hellfire Torch'],
  ascendancy: 'Battlemage',
  skills: '20 Blessed Hammer',
};

describe('asBuildData with author choices', () => {
  it('round-trips the full example (old shape plus base / socketed) unchanged', () => {
    const data = asBuildData(structuredClone(FULL_EXAMPLE));
    expect(data).toEqual({ ...FULL_EXAMPLE, weaponSwapNotes: undefined, mercenaryNotes: undefined });
  });

  it('keeps a pre-choices ref as the very same object', () => {
    const items = { armor: runeword, helmet: unique, gloves: gemword };
    const data = asBuildData({ items });
    expect(data.items?.armor).toBe(runeword);
    expect(data.items?.helmet).toBe(unique);
    expect(data.items?.gloves).toBe(gemword);
  });

  it('drops a malformed base or socketed field but keeps the item', () => {
    const data = asBuildData({
      items: {
        armor: { ...runeword, base: { code: 'xtp' }, socketed: 'Ber Rune' },
        weapon: { ...runeword, base: 'Monarch', socketed: [1, null] },
        shield: { ...runeword, base: { code: '', name: 'Monarch' } },
        helmet: { ...unique, socketed: { 0: 'Ber Rune' } },
        belt: { ...setItem, socketed: ['   '] },
      },
    });
    expect(data.items?.armor).toEqual(runeword);
    expect(data.items?.weapon).toEqual(runeword);
    expect(data.items?.shield).toEqual(runeword);
    expect(data.items?.helmet).toEqual(unique);
    expect(data.items?.belt).toEqual(setItem);
  });

  it('cleans socketed entries: trims, drops blank / non-string / over-long ones, keeps at most six', () => {
    const long = 'x'.repeat(101);
    const data = asBuildData({
      items: {
        armor: { ...runeword, base: { code: ' uit ', name: ' Monarch ' }, socketed: [' Ber Rune ', '', 3, long, 'Ko Rune'] },
        helmet: { ...unique, socketed: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] },
      },
    });
    expect(data.items?.armor).toEqual({ ...runeword, base: { code: 'uit', name: 'Monarch' }, socketed: ['Ber Rune', 'Ko Rune'] });
    expect(data.items?.helmet).toEqual({ ...unique, socketed: ['a', 'b', 'c', 'd', 'e', 'f'] });
  });

  it('keeps base / socketed on mythical and set refs, and ignores them as unknown keys on gemwords and freetext', () => {
    const mythical = { ...unique, type: 'mythical', socketed: ['Perfect Ruby'] };
    const set = { ...setItem, socketed: ['Ist Rune'] };
    const gem = { ...gemword, socketed: 42 };
    const custom = { ...freetext, base: { code: 'cap' } };
    const data = asBuildData({ items: { helmet: mythical, armor: set, gloves: gem, boots: custom } });
    expect(data.items).toEqual({ helmet: mythical, armor: set, gloves: gem, boots: custom });
  });

  it('keeps unknown keys on a ref whose choices were cleaned', () => {
    const data = asBuildData({ items: { armor: { ...runeword, futureField: 1, socketed: ['Ber Rune', ''] } } });
    expect(data.items?.armor).toEqual({ ...runeword, futureField: 1, socketed: ['Ber Rune'] });
  });
});

describe('asBuildData with crafting annotations', () => {
  const crafts = [
    { kind: 'forge', forge: 'rune', key: 'r19' },
    { kind: 'dstone', material: 'ppp', uses: 3 },
    { kind: 'dstone', material: 'ppp', switchItem: 'key', uses: 1 },
    { kind: 'meld', material: 'grb', uses: 2 },
    { kind: 'corruption', slot: 'body', roll: 15 },
    { kind: 'anointment', itemType: 'tors', roll: 3 },
    // ESR 3.2 per-slot anointment: kept as is (shown as outdated)
    { kind: 'anointment', pool: 'body', roll: 3 },
  ];

  it('reads a build without the crafts maps exactly as before', () => {
    const data = asBuildData(structuredClone(FULL_EXAMPLE));
    expect(data.itemCrafts).toBeUndefined();
    expect(data.weaponSwapCrafts).toBeUndefined();
    expect(data.mercenaryCrafts).toBeUndefined();
    expect(JSON.parse(JSON.stringify(data))).toEqual(FULL_EXAMPLE);
  });

  it('round-trips well-formed annotations in all three maps', () => {
    const value = {
      ...FULL_EXAMPLE,
      itemCrafts: { armor: crafts },
      weaponSwapCrafts: { shield2: crafts.slice(0, 1) },
      mercenaryCrafts: { helmet: crafts.slice(4) },
    };
    const data = asBuildData(structuredClone(value));
    expect(JSON.parse(JSON.stringify(data))).toEqual(value);
  });

  it('drops malformed entries but keeps the rest of the slot and the build', () => {
    const malformed: unknown[] = [
      null,
      'forge',
      { kind: 'bogus', key: 'x' },
      { kind: 'forge', forge: 'magic', key: 'r19' },
      { kind: 'forge', forge: 'rune', key: '' },
      { kind: 'forge', forge: 'rune', key: 'x'.repeat(101) },
      { kind: 'corruption', slot: 'body', roll: 0 },
      { kind: 'corruption', slot: 'body', roll: 1.5 },
      { kind: 'corruption', slot: 'body', roll: '3' },
      { kind: 'anointment', pool: 3, roll: 3 },
      { kind: 'anointment', itemType: 'tors', roll: 0 },
      { kind: 'anointment', itemType: '', roll: 3 },
      { kind: 'dstone', material: 'ppp', uses: 100 },
      { kind: 'dstone', material: 'ppp', uses: 0 },
      { kind: 'dstone', material: 'ppp', switchItem: '', uses: 1 },
      { kind: 'meld', material: 'grb' },
    ];
    expect(malformed.map(asCraftAnnotation).filter((craft) => craft !== undefined)).toEqual([]);
    const data = asBuildData({
      items: { helmet: unique },
      itemCrafts: { helmet: [...malformed, crafts[0]], armor: 'forge', gloves: malformed, boots: [] },
      weaponSwapCrafts: [crafts[0]],
      mercenaryCrafts: 'x',
    });
    expect(data.items).toEqual({ helmet: unique });
    expect(data.itemCrafts).toEqual({ helmet: [crafts[0]] });
    expect(data.weaponSwapCrafts).toBeUndefined();
    expect(data.mercenaryCrafts).toBeUndefined();
  });

  it('keeps only the known fields of an annotation', () => {
    expect(asCraftAnnotation({ kind: 'meld', material: 'grb', uses: 2, lines: ['injected'], switchItem: 'key' })).toEqual({
      kind: 'meld',
      material: 'grb',
      uses: 2,
    });
  });

  it('keeps the `as` family of a forging or meld (a transformed item) and rejects an unknown one', () => {
    const forge = { kind: 'forge', forge: 'rune', key: 'r19', as: 'belt' };
    const meld = { kind: 'meld', material: 'grb', uses: 2, as: 'boots' };
    expect(asCraftAnnotation(forge)).toEqual(forge);
    expect(JSON.stringify(asCraftAnnotation(meld))).toBe(JSON.stringify(meld));
    expect(asCraftAnnotation({ ...meld, as: 'helmet' })).toBeUndefined();
    expect(asCraftAnnotation({ ...forge, as: '' })).toBeUndefined();
    // D-stoning has no `as` (the same rows for the three): dropped like any unknown key
    expect(asCraftAnnotation({ kind: 'dstone', material: 'ppp', uses: 1, as: 'belt' })).toEqual({
      kind: 'dstone',
      material: 'ppp',
      uses: 1,
    });
  });

  it('round-trips the optional corruption / anointment rolls byte for byte, and annotations without them unchanged', () => {
    const withRolls = [
      { kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] },
      { kind: 'corruption', slot: 'helm', roll: 19, rolls: [0] },
      { kind: 'anointment', itemType: 'swor', roll: 7, rolls: [25, -3, 25600] },
    ];
    const value = { ...FULL_EXAMPLE, itemCrafts: { weapon: [...crafts, ...withRolls].slice(0, 8) } };
    const data = asBuildData(JSON.parse(JSON.stringify(value)));
    expect(JSON.stringify(data.itemCrafts)).toBe(JSON.stringify(value.itemCrafts));
    expect(JSON.parse(JSON.stringify(data))).toEqual(value);
    // without rolls: the same keys in the same order as before the field existed
    for (const craft of crafts) expect(JSON.stringify(asCraftAnnotation(structuredClone(craft)))).toBe(JSON.stringify(craft));
    // shuffled keys come back in the fixed order, rolls last
    expect(Object.keys(asCraftAnnotation({ rolls: [1], roll: 1, slot: 'weapon', kind: 'corruption' }) ?? {})).toEqual([
      'kind',
      'slot',
      'roll',
      'rolls',
    ]);
  });

  it('rejects malformed rolls and drops them from an ESR 3.2 anointment', () => {
    for (const rolls of [[], [1.5], ['3'], [null], 'x', Array.from({ length: 9 }, () => 1), [1_000_001]]) {
      expect(asCraftAnnotation({ kind: 'corruption', slot: 'weapon', roll: 1, rolls })).toBeUndefined();
      expect(asCraftAnnotation({ kind: 'anointment', itemType: 'swor', roll: 1, rolls })).toBeUndefined();
    }
    expect(asCraftAnnotation({ kind: 'anointment', pool: 'weapon', roll: 1, rolls: [3] })).toEqual({
      kind: 'anointment',
      pool: 'weapon',
      roll: 1,
    });
    expect(asCraftAnnotation({ kind: 'forge', forge: 'rune', key: 'r19', rolls: [3] })).toEqual({
      kind: 'forge',
      forge: 'rune',
      key: 'r19',
    });
  });

  it('keeps at most eight annotations per slot', () => {
    const many = Array.from({ length: 10 }, (_, index) => ({ kind: 'meld', material: `m${String(index)}`, uses: 1 }));
    const list = asBuildData({ itemCrafts: { weapon: many } }).itemCrafts?.weapon;
    expect(list).toEqual(many.slice(0, 8));
  });
});

describe('asBuildData with level and skill points', () => {
  const skillPoints = { 'Summon Goatman': 20, 'Demonic Mastery': 1 };

  it('reads a build without level / skillPoints exactly as before', () => {
    const data = asBuildData(structuredClone(FULL_EXAMPLE));
    expect(data.level).toBeUndefined();
    expect(data.skillPoints).toBeUndefined();
    expect(JSON.parse(JSON.stringify(data))).toEqual(FULL_EXAMPLE);
  });

  it('round-trips a valid level and allocation', () => {
    const value = { ...FULL_EXAMPLE, level: 95, skillPoints };
    expect(JSON.parse(JSON.stringify(asBuildData(structuredClone(value))))).toEqual(value);
    expect(asBuildData({ level: 1 }).level).toBe(1);
    expect(asBuildData({ level: 110 }).level).toBe(110);
  });

  it('drops a malformed level', () => {
    for (const level of [0, 111, 9.5, -3, '95', null, Number.NaN, {}]) {
      expect(asLevel(level)).toBeUndefined();
      expect(asBuildData({ skills: 'x', level }).skills).toBe('x');
    }
  });

  it('drops malformed entries individually and an empty result', () => {
    const data = asBuildData({
      items: { helmet: unique },
      skillPoints: {
        Zeal: 20,
        '': 3,
        ['x'.repeat(101)]: 3,
        Zero: 0,
        Negative: -1,
        Fraction: 1.5,
        TooMany: 100,
        Text: '5',
        Nothing: null,
        Max: 99,
      },
    });
    expect(data.items).toEqual({ helmet: unique });
    expect(data.skillPoints).toEqual({ Zeal: 20, Max: 99 });
    expect(asSkillPoints({ Zero: 0 })).toBeUndefined();
    expect(asSkillPoints({})).toBeUndefined();
    expect(asSkillPoints(['Zeal'])).toBeUndefined();
    expect(asSkillPoints('Zeal')).toBeUndefined();
    expect(asSkillPoints(null)).toBeUndefined();
  });

  it('keeps at most 60 entries', () => {
    const many = Object.fromEntries(Array.from({ length: 70 }, (_, index) => [`skill ${String(index)}`, 1]));
    expect(Object.keys(asSkillPoints(many) ?? {})).toHaveLength(60);
  });
});

describe('asItemAlternative', () => {
  it('keeps a valid ref with its note and crafts', () => {
    const crafts = [{ kind: 'meld', material: 'grb', uses: 2 }];
    expect(asItemAlternative({ ref: unique, note: '  for MF  ', crafts })).toEqual({ ref: unique, note: 'for MF', crafts });
    expect(asItemAlternative({ ref: freetext })).toEqual({ ref: freetext });
  });

  it('drops a blank note, malformed crafts and unknown keys but keeps the alternative', () => {
    expect(asItemAlternative({ ref: unique, note: '   ', crafts: [{ kind: 'bogus' }], extra: 1 })).toEqual({ ref: unique });
    expect(asItemAlternative({ ref: unique, note: 5, crafts: 'x' })).toEqual({ ref: unique });
  });

  it('cleans the ref author choices like a main item', () => {
    const alternative = asItemAlternative({ ref: { ...runeword, base: { code: 'xtp' }, socketed: [' Ber Rune ', ''] } });
    expect(alternative?.ref).toEqual({ ...runeword, socketed: ['Ber Rune'] });
  });

  it('rejects entries without a valid ref', () => {
    expect([null, 'x', [unique], unique, { ref: { type: 'unique', id: 1 } }, { note: 'x' }].map(asItemAlternative)).toEqual(
      Array.from({ length: 6 }, () => undefined)
    );
  });
});

describe('alternativesSection', () => {
  it('keeps valid alternatives per slot and drops malformed entries and empty slots', () => {
    const section = alternativesSection({
      helmet: [{ ref: unique }, { ref: 'bad' }, null, { ref: freetext, note: 'budget' }],
      armor: [{ ref: null }],
      gloves: [],
      boots: 'not a list',
    });
    expect(section).toEqual({ helmet: [{ ref: unique }, { ref: freetext, note: 'budget' }] });
  });

  it('keeps at most ten alternatives per slot', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ ref: { type: 'freetext', name: `Item ${String(index)}` } }));
    expect(alternativesSection({ ring1: many })?.ring1).toHaveLength(10);
  });

  it('is undefined for a non-object', () => {
    expect(alternativesSection(undefined)).toBeUndefined();
    expect(alternativesSection([{ ref: unique }])).toBeUndefined();
  });
});

describe('asVariantData', () => {
  it('reads all three alternative maps', () => {
    const data = asVariantData({
      itemAlternatives: { helmet: [{ ref: unique }] },
      weaponSwapAlternatives: { weapon2: [{ ref: freetext }] },
      mercenaryAlternatives: { armor: [{ ref: runeword, crafts: [{ kind: 'forge', forge: 'rune', key: 'r19' }] }] },
    });
    expect(data.itemAlternatives).toEqual({ helmet: [{ ref: unique }] });
    expect(data.weaponSwapAlternatives).toEqual({ weapon2: [{ ref: freetext }] });
    expect(data.mercenaryAlternatives).toEqual({ armor: [{ ref: runeword, crafts: [{ kind: 'forge', forge: 'rune', key: 'r19' }] }] });
  });

  it('trims the variant name and note, drops blank or non-string ones and caps their length', () => {
    expect(asVariantData({ variantName: '  MF  ', variantNote: ' Hell farming ' })).toMatchObject({
      variantName: 'MF',
      variantNote: 'Hell farming',
    });
    const blank = asVariantData({ variantName: '   ', variantNote: 3 });
    expect(blank.variantName).toBeUndefined();
    expect(blank.variantNote).toBeUndefined();
    const long = asVariantData({ variantName: 'n'.repeat(80), variantNote: 'x'.repeat(700) });
    expect(long.variantName).toHaveLength(50);
    expect(long.variantNote).toHaveLength(500);
    // Capped by code points, so an emoji at the cut is kept whole (Postgres jsonb rejects lone surrogates).
    const emoji = asVariantData({ variantName: `${'n'.repeat(49)}🔥🔥` });
    expect(emoji.variantName).toBe(`${'n'.repeat(49)}🔥`);
  });

  it('never reads a variants key', () => {
    expect(asVariantData({ variants: [{ skills: 'x' }] })).not.toHaveProperty('variants');
  });

  it('reads the specialization and drops a malformed one', () => {
    const specialization = { tree: 'blacksmith', perks: ['blacksmithing_1', 'blacksmithing_13'] };
    expect(asVariantData({ specialization }).specialization).toEqual(specialization);
    expect(asVariantData({ specialization: 'blacksmith' }).specialization).toBeUndefined();
    expect(asVariantData({}).specialization).toBeUndefined();
  });
});

describe('asSpecialization', () => {
  it('keeps only the tree and the valid perk ids, without repeats', () => {
    expect(asSpecialization({ tree: 'jeweler', perks: ['jeweler_1', 7, '', 'jeweler_1', null, 'jeweler_5'], extra: true })).toEqual({
      tree: 'jeweler',
      perks: ['jeweler_1', 'jeweler_5'],
    });
  });

  it('keeps a tree without perks', () => {
    expect(asSpecialization({ tree: 'jeweler' })).toEqual({ tree: 'jeweler', perks: [] });
    expect(asSpecialization({ tree: 'jeweler', perks: 'jeweler_1' })).toEqual({ tree: 'jeweler', perks: [] });
  });

  it('is undefined without a valid tree id', () => {
    expect(asSpecialization(undefined)).toBeUndefined();
    expect(asSpecialization(null)).toBeUndefined();
    expect(asSpecialization([])).toBeUndefined();
    expect(asSpecialization({ perks: ['jeweler_1'] })).toBeUndefined();
    expect(asSpecialization({ tree: '', perks: [] })).toBeUndefined();
    expect(asSpecialization({ tree: 'x'.repeat(SPECIALIZATION_ID_MAX_LENGTH + 1), perks: [] })).toBeUndefined();
  });

  it('caps the number of perks and the id length', () => {
    const perks = Array.from({ length: SPECIALIZATION_PERKS_MAX + 5 }, (_, index) => `p${String(index)}`);
    expect(asSpecialization({ tree: 't', perks })?.perks).toHaveLength(SPECIALIZATION_PERKS_MAX);
    expect(asSpecialization({ tree: 't', perks: ['x'.repeat(SPECIALIZATION_ID_MAX_LENGTH + 1), 'ok'] })?.perks).toEqual(['ok']);
  });
});

describe('asVariantList', () => {
  it('parses each entry like the top level and drops non-objects', () => {
    const list = asVariantList([{ items: { helmet: unique, armor: 'bad' }, variantName: 'Budget' }, null, 'x', [], {}]);
    expect(list).toHaveLength(2);
    expect(list?.[0].items).toEqual({ helmet: unique });
    expect(list?.[0].variantName).toBe('Budget');
  });

  it('keeps at most nine extra variants', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ variantName: `V${String(index)}` }));
    expect(asVariantList(many)?.map((variant) => variant.variantName)).toEqual(['V0', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8']);
  });

  it('is undefined when absent, not an array or empty', () => {
    expect(asVariantList(undefined)).toBeUndefined();
    expect(asVariantList({ 0: {} })).toBeUndefined();
    expect(asVariantList([])).toBeUndefined();
    expect(asVariantList([null])).toBeUndefined();
  });
});

describe('asBuildData with variants and alternatives', () => {
  const withVariants = {
    ...FULL_EXAMPLE,
    itemAlternatives: { helmet: [{ ref: freetext, note: 'Budget helm' }] },
    variantName: 'Endgame',
    variantNote: 'Needs Enigma',
    variants: [
      {
        items: { armor: runeword },
        mercenaryAlternatives: { armor: [{ ref: unique, crafts: [{ kind: 'meld', material: 'grb', uses: 1 }] }] },
        variantName: 'Starter',
        skills: '20 Zeal',
      },
    ],
  };

  it('round-trips the full example with variants and alternatives unchanged', () => {
    const data = asBuildData(structuredClone(withVariants));
    expect(JSON.parse(JSON.stringify(data))).toEqual(withVariants);
  });

  it('reads a build without variants exactly as before', () => {
    const data = asBuildData(structuredClone(FULL_EXAMPLE));
    expect(data.variants).toBeUndefined();
    expect(data.itemAlternatives).toBeUndefined();
    expect(data.variantName).toBeUndefined();
    expect(JSON.stringify(data)).toBe(JSON.stringify(FULL_EXAMPLE));
  });

  it('ignores a variants key nested inside a variant', () => {
    const data = asBuildData({ variants: [{ skills: 'A', variants: [{ skills: 'B' }] }] });
    expect(data.variants).toHaveLength(1);
    expect(data.variants?.[0]).not.toHaveProperty('variants');
    expect(data.variants?.[0].skills).toBe('A');
  });

  it('keeps at most nine extra variants', () => {
    const data = asBuildData({ variants: Array.from({ length: 15 }, () => ({ skills: 'x' })) });
    expect(data.variants).toHaveLength(9);
  });

  it('drops a malformed alternative but keeps the variant and the build', () => {
    const data = asBuildData({ items: { helmet: unique }, itemAlternatives: { helmet: [{ ref: { type: 'bogus' } }, { ref: freetext }] } });
    expect(data.items).toEqual({ helmet: unique });
    expect(data.itemAlternatives).toEqual({ helmet: [{ ref: freetext }] });
  });
});

describe('planned item refs', () => {
  const planned = { type: 'planned', name: 'Doom Edge', item: RARE_BLADE };
  const crafts = [{ kind: 'forge', forge: 'rune', key: 'r19' }];

  it('accepts a well-formed planned ref and keeps it unchanged', () => {
    expect(isItemRef(planned)).toBe(true);
    const data = asBuildData({ items: { weapon: structuredClone(planned) } });
    expect(JSON.stringify(data.items?.weapon)).toBe(JSON.stringify(planned));
  });

  it('rejects a planned ref with a malformed name or item (the whole ref is dropped)', () => {
    const malformed: unknown[] = [
      { type: 'planned', item: RARE_BLADE },
      { ...planned, name: '   ' },
      { ...planned, name: 'x'.repeat(101) },
      { ...planned, name: 7 },
      { type: 'planned', name: 'Doom Edge' },
      { ...planned, item: null },
      { ...planned, item: { ...RARE_BLADE, v: 2 } },
      { ...planned, item: { ...RARE_BLADE, base: '' } },
      { ...planned, item: { ...RARE_BLADE, q: 'unique' } },
      { ...planned, item: { ...RARE_BLADE, ilvl: 0 } },
      { ...planned, item: { ...RARE_BLADE, affixes: 'Sharp' } },
      { ...planned, item: { ...RARE_BLADE, affixes: [{ ...OUTDATED_AFFIX, k: 'x' }] } },
      { ...planned, item: { ...RARE_BLADE, crafts: [{ kind: 'bogus' }] } },
      { ...planned, item: { ...MAGIC_BLADE, name: 'Magic items have no name' } },
    ];
    expect(malformed.filter(isItemRef)).toEqual([]);
    const data = asBuildData({ items: Object.fromEntries(malformed.map((ref, index) => [`slot${String(index)}`, ref])) });
    expect(data.items).toEqual({});
  });

  it("strips the item's crafts and mapled (the slot's flags hold it), the build-level socketed and unknown keys, and rebuilds the key order", () => {
    const stored = {
      item: { ...RARE_BLADE, crafts, mapled: true },
      socketed: ['Ber Rune'],
      futureField: 1,
      name: ' Doom Edge ',
      type: 'planned',
    };
    expect(isItemRef(stored)).toBe(true);
    const data = asBuildData({ items: { weapon: stored } });
    expect(JSON.stringify(data.items?.weapon)).toBe(JSON.stringify(planned));
  });

  it('keeps the planned item its own socket fillers', () => {
    const socketed = { ...planned, item: { ...RARE_BLADE, sockets: 2, socketed: ['r01'] } };
    expect(asBuildData({ items: { weapon: socketed } }).items?.weapon).toEqual(socketed);
  });

  it('accepts a planned ref as an alternative', () => {
    expect(asItemAlternative({ ref: { ...planned, item: { ...RARE_BLADE, crafts } }, note: 'Budget' })).toEqual({
      ref: planned,
      note: 'Budget',
    });
  });

  it('refHasPlannedItem finds planned refs and magic runeword bases only', () => {
    expect(refHasPlannedItem(planned as never)).toBe(true);
    expect(refHasPlannedItem(runeword as never)).toBe(false);
    expect(refHasPlannedItem(null)).toBe(false);
  });
});

describe('planned jewels among the socket fillers', () => {
  const crafts = [{ kind: 'forge', forge: 'rune', key: 'r19' }];

  it('keeps names and planned jewels in socket order on unique, mythical, set and runeword refs', () => {
    const items = {
      helmet: { ...unique, socketed: ['Ber Rune', RARE_JEWEL] },
      amulet: { ...unique, type: 'mythical', socketed: [MAGIC_MYTHICAL_JEWEL] },
      armor: { ...setItem, socketed: [RARE_JEWEL, 'Rainbow Facet'] },
      weapon: { ...runeword, base: { code: 'uit', name: 'Monarch' }, socketed: [MAGIC_MYTHICAL_JEWEL] },
    };
    const data = asBuildData(structuredClone({ items }));
    expect(JSON.stringify(data.items)).toBe(JSON.stringify(items));
    for (const ref of Object.values(items)) expect(refHasPlannedItem(ref as never)).toBe(true);
  });

  it('round-trips stored name-only fillers byte for byte', () => {
    const items = { helmet: { ...unique, socketed: ['Ber Rune', 'Perfect Ruby'] }, armor: { ...runeword, socketed: ['Rainbow Facet'] } };
    expect(JSON.stringify(asBuildData(JSON.parse(JSON.stringify({ items }))).items)).toBe(JSON.stringify(items));
    expect(refHasPlannedItem(items.helmet as never)).toBe(false);
  });

  it('rebuilds a jewel in its fixed key order and keeps its own crafts (they belong to the jewel)', () => {
    const { name, ...rest } = RARE_JEWEL;
    const shuffled = { name, ...rest, futureField: 1 };
    expect(JSON.stringify(asSocketed([shuffled]))).toBe(JSON.stringify([RARE_JEWEL]));
    // no enhancement kind a jewel can take yet (JEWEL_CRAFT_KINDS is empty): a jewel with one is malformed
    expect(asSocketed([{ ...RARE_JEWEL, crafts }])).toBeUndefined();
  });

  it('drops a malformed jewel, a planned item that is no jewel and anything else, keeping the rest', () => {
    const socketed = [
      'Ko Rune',
      { ...RARE_JEWEL, ilvl: 0 },
      RARE_BLADE,
      { ...RARE_JEWEL, sockets: 1 },
      { ...RARE_JEWEL, eth: true },
      [RARE_JEWEL],
      null,
      7,
      RARE_JEWEL,
    ];
    expect(asSocketed(socketed)).toEqual(['Ko Rune', RARE_JEWEL]);
    expect(asBuildData({ items: { helmet: { ...unique, socketed: [RARE_BLADE] } } }).items?.helmet).toEqual(unique);
  });

  it("keeps a runeword's jewel sockets in place: a malformed planned jewel becomes the name of its jewel kind", () => {
    const socketed = [{ ...RARE_JEWEL, ilvl: 0 }, { ...RARE_JEWEL, base: 'mjw', ilvl: 0 }, '  ', RARE_BLADE, RARE_JEWEL];
    expect(asSocketed(socketed, true)).toEqual(['Jewel', 'Mythical Jewel', 'Jewel', RARE_JEWEL]);
    expect(asSocketed(socketed)).toEqual([RARE_JEWEL]);
    const stored = asBuildData({ items: { armor: { ...runeword, socketed } } }).items?.armor;
    expect(stored).toEqual({ ...runeword, socketed: ['Jewel', 'Mythical Jewel', 'Jewel', RARE_JEWEL] });
  });

  it('keeps at most six fillers, jewels counted', () => {
    expect(asSocketed(Array.from({ length: 8 }, () => RARE_JEWEL))).toHaveLength(6);
  });

  it('keeps the jewels of an alternative', () => {
    const ref = { ...unique, socketed: [RARE_JEWEL] };
    expect(asItemAlternative({ ref })).toEqual({ ref });
  });
});

describe('planned jewels together with slot flags (transformed, Maple Leaves)', () => {
  const crafts = [{ kind: 'meld', material: 'grb', uses: 1, as: 'belt' }];
  // a transformed planned item with a rune and a planned jewel in its sockets, in the stored key order
  const item = {
    v: 1,
    base: RARE_BLADE.base,
    rolledAs: 'bld',
    q: RARE_BLADE.q,
    ilvl: RARE_BLADE.ilvl,
    affixes: RARE_BLADE.affixes,
    sockets: 2,
    socketed: ['r01', RARE_JEWEL],
    name: RARE_BLADE.name,
  };

  it('strips crafts and mapled from a transformed planned item, keeping its planned jewels in the sockets', () => {
    const stored = asBuildData({ items: { gloves: { type: 'planned', name: 'Doom Edge', item: { ...item, crafts, mapled: true } } } });
    expect(stored.items?.gloves).toEqual({ type: 'planned', name: 'Doom Edge', item });
  });

  it('round-trips a build with jewels in the sockets and the slot flags byte for byte', () => {
    const value = {
      items: {
        gloves: { type: 'planned', name: 'Doom Edge', item },
        belt: { ...unique, socketed: ['Ber Rune', RARE_JEWEL] },
      },
      itemCrafts: { gloves: crafts },
      itemAlternatives: { belt: [{ ref: { ...unique, socketed: [MAGIC_MYTHICAL_JEWEL] }, flags: { transformed: true, mapled: true } }] },
      itemFlags: { gloves: { mapled: true }, belt: { transformed: true } },
    };
    expect(JSON.stringify(asBuildData(structuredClone(value)))).toBe(JSON.stringify(value));
  });

  it('drops a jewel with rolledAs or mapled from the fillers (a jewel is never transformed or mapled)', () => {
    expect(asSocketed(['Ko Rune', { ...RARE_JEWEL, rolledAs: 'jew' }, { ...RARE_JEWEL, mapled: true }, RARE_JEWEL])).toEqual([
      'Ko Rune',
      RARE_JEWEL,
    ]);
  });
});

describe('magic runeword bases (magicBase)', () => {
  const base = { code: 'bld', name: 'Blade' };
  const magicRuneword = { ...runeword, base, magicBase: MAGIC_BLADE };

  it('keeps a valid magic base as the last key', () => {
    const stored = { ...runeword, magicBase: MAGIC_BLADE, socketed: ['Ber Rune'], base };
    const ref = asBuildData({ items: { weapon: stored } }).items?.weapon;
    expect(ref).toEqual({ ...runeword, base, socketed: ['Ber Rune'], magicBase: MAGIC_BLADE });
    expect(Object.keys(ref ?? {}).slice(-3)).toEqual(['base', 'socketed', 'magicBase']);
    expect(refHasPlannedItem(ref)).toBe(true);
  });

  it('round-trips a build with a magic runeword byte for byte', () => {
    const value = { items: { weapon: magicRuneword } };
    expect(JSON.stringify(asBuildData(structuredClone(value)))).toBe(JSON.stringify(value));
  });

  it("strips the magic base's crafts", () => {
    const stored = { ...magicRuneword, magicBase: { ...MAGIC_BLADE, crafts: [{ kind: 'meld', material: 'grb', uses: 1 }] } };
    expect(asBuildData({ items: { weapon: stored } }).items?.weapon).toEqual(magicRuneword);
  });

  it("strips the magic base's own runeword and its socket fillers (the ref is the runeword, the runes are its)", () => {
    const rw = { key: 'Runeword789', name: 'Grand Leon', rolls: [] };
    const runes = ['r33', 'r15', 'r40', 'r41'];
    const stored = { ...magicRuneword, magicBase: { ...MAGIC_BLADE, sockets: 4, socketed: runes, rw } };
    const ref = asBuildData({ items: { weapon: stored } }).items?.weapon;
    expect(ref).toEqual({ ...magicRuneword, magicBase: { ...MAGIC_BLADE, sockets: 4 } });
    expect(magicBaseForBuild({ ...MAGIC_BLADE, sockets: 4, socketed: runes })).toEqual({ ...MAGIC_BLADE, sockets: 4 });
    expect(magicBaseForBuild({ ...MAGIC_BLADE, rw, crafts: [{ kind: 'meld', material: 'grb', uses: 1 }] })).toEqual(MAGIC_BLADE);
  });

  it('drops a magic base without a base, of another base, rare, or malformed, but keeps the runeword', () => {
    const cases: unknown[] = [
      { ...runeword, magicBase: MAGIC_BLADE },
      { ...runeword, base: { code: 'plt', name: 'Plate' }, magicBase: MAGIC_BLADE },
      { ...runeword, base, magicBase: { ...RARE_BLADE, name: undefined } },
      { ...runeword, base, magicBase: { ...MAGIC_BLADE, ilvl: 100 } },
      { ...runeword, base, magicBase: 'Sharp Blade' },
    ];
    const data = asBuildData({ items: Object.fromEntries(cases.map((ref, index) => [`slot${String(index)}`, ref])) });
    expect(data.items).toEqual({
      slot0: runeword,
      slot1: { ...runeword, base: { code: 'plt', name: 'Plate' } },
      slot2: { ...runeword, base },
      slot3: { ...runeword, base },
      slot4: { ...runeword, base },
    });
  });

  it('leaves magicBase alone on other ref types (an unknown key there)', () => {
    const custom = { ...freetext, magicBase: MAGIC_BLADE };
    expect(sanitizeItemRef(custom as never)).toBe(custom);
  });
});

describe('slot flags (transformed, Maple Leaves)', () => {
  it('keeps each flag only when it is true, and nothing when none is left', () => {
    expect(asSlotFlags({ transformed: true, mapled: true })).toEqual({ transformed: true, mapled: true });
    expect(asSlotFlags({ mapled: true, other: 1 })).toEqual({ mapled: true });
    expect(asSlotFlags({ transformed: 'yes', mapled: false })).toBeUndefined();
    expect(asSlotFlags({})).toBeUndefined();
    expect(asSlotFlags([true])).toBeUndefined();
    expect(asSlotFlags(null)).toBeUndefined();
  });

  it("reads the three flag maps and an alternative's flags, dropping malformed entries and empty maps", () => {
    const data = asVariantData({
      items: { gloves: unique },
      itemFlags: { gloves: { transformed: true }, belt: { mapled: 'no' }, boots: 7 },
      weaponSwapFlags: { weapon2: { mapled: true } },
      mercenaryFlags: { helmet: {} },
      itemAlternatives: {
        gloves: [
          { ref: freetext, flags: { mapled: true, bogus: true } },
          { ref: freetext, flags: { mapled: 1 } },
        ],
      },
    });
    expect(data.itemFlags).toEqual({ gloves: { transformed: true } });
    expect(data.weaponSwapFlags).toEqual({ weapon2: { mapled: true } });
    expect(data.mercenaryFlags).toBeUndefined();
    expect(data.itemAlternatives?.gloves).toEqual([{ ref: freetext, flags: { mapled: true } }, { ref: freetext }]);
  });

  it('round-trips flags byte for byte, and a build without them exactly as before', () => {
    const value = {
      items: { boots: unique },
      itemAlternatives: {
        boots: [{ ref: freetext, note: 'Budget', crafts: [{ kind: 'meld', material: 'grb', uses: 1 }], flags: { mapled: true } }],
      },
      itemFlags: { boots: { transformed: true, mapled: true } },
      mercenaryFlags: { weapon: { mapled: true } },
    };
    expect(JSON.stringify(asBuildData(structuredClone(value)))).toBe(JSON.stringify(value));
    expect(JSON.stringify(asBuildData({ items: { boots: unique } }))).toBe(JSON.stringify({ items: { boots: unique } }));
  });
});
