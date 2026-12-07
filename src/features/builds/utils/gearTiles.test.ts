import { describe, expect, it } from 'vitest';
import { UNIQUE_NAME_CLASS } from '@/features/stash/components/shared/classes';
import { GEMWORD_NAME_CLASS, KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import type {
  ColumnAffixesSnapshot,
  EquipmentSlot,
  GemwordItemRef,
  ItemRef,
  RunewordItemRef,
  SetItemRef,
  UniqueItemRef,
} from '../buildData';
import { magicRef, rareRef } from './plannedItems.mock';
import {
  DOLL_EQUIPMENT_SLOTS,
  GEAR_SLOT_AREAS,
  GEAR_SLOT_LABELS,
  WEAPON_SWAP_SLOTS,
  gearSlotKey,
  hasSlotMarkers,
  itemRefNameClass,
  itemRefTile,
  parseGearSlotKey,
  slotMarkers,
  slotTypeIcon,
} from './gearTiles';

const COLUMNS: ColumnAffixesSnapshot = { weaponsGloves: [], helmsBoots: [], armorShieldsBelts: [] };
const UNIQUE_SNAPSHOT = { name: 'Harlequin Crest', baseItem: 'Shako', category: 'Helm', reqLevel: 62, properties: [] };

const unique: UniqueItemRef = { type: 'unique', id: 1, snapshot: UNIQUE_SNAPSHOT };
const mythical: ItemRef = { type: 'mythical', id: 2, snapshot: { ...UNIQUE_SNAPSHOT, name: 'Mythic Crown' } };
const set: SetItemRef = {
  type: 'set',
  name: "Tal Rasha's Horadric Crest",
  snapshot: {
    name: "Tal Rasha's Horadric Crest",
    setName: "Tal Rasha's Wrappings",
    setId: 'Tal',
    baseItem: 'Death Mask',
    category: 'Helm',
    reqLevel: 66,
    properties: [],
    partial: [],
  },
};
const runeword: RunewordItemRef = {
  type: 'runeword',
  name: 'Spirit',
  variant: 1,
  snapshot: { sockets: 4, runes: [], gems: [], allowedItems: [], columnAffixes: COLUMNS, reqLevel: 25 },
};
const gemword: GemwordItemRef = {
  type: 'gemword',
  name: 'Prism',
  variant: 1,
  snapshot: { sockets: 3, gems: [], allowedItems: [], columnAffixes: COLUMNS, reqLevel: 1 },
};
const freetext: ItemRef = { type: 'freetext', name: 'Rare ring, FCR + res' };

describe('slot mapping', () => {
  it('places every slot on the doll like the save import does', () => {
    expect(GEAR_SLOT_AREAS).toEqual({
      helmet: 'head',
      amulet: 'neck',
      armor: 'torso',
      weapon: 'rightHand',
      shield: 'leftHand',
      ring1: 'rightRing',
      ring2: 'leftRing',
      belt: 'belt',
      gloves: 'gloves',
      boots: 'feet',
      weapon2: 'rightHand',
      shield2: 'leftHand',
    });
  });

  it('lists the ten equipment slots once, each on its own area', () => {
    expect(new Set(DOLL_EQUIPMENT_SLOTS).size).toBe(10);
    expect(new Set(DOLL_EQUIPMENT_SLOTS.map((slot) => GEAR_SLOT_AREAS[slot])).size).toBe(10);
    expect(WEAPON_SWAP_SLOTS).toEqual(['weapon2', 'shield2']);
  });

  it('labels the swap hands like the main hands', () => {
    expect(GEAR_SLOT_LABELS.weapon2).toBe(GEAR_SLOT_LABELS.weapon);
    expect(GEAR_SLOT_LABELS.shield2).toBe(GEAR_SLOT_LABELS.shield);
    expect(GEAR_SLOT_LABELS.ring1).toBe('Ring 1');
  });
});

describe('slotTypeIcon', () => {
  it('has generic art for rings and amulets only', () => {
    expect(slotTypeIcon('ring1')).toEqual({ kind: 'type', code: 'ring' });
    expect(slotTypeIcon('ring2')).toEqual({ kind: 'type', code: 'ring' });
    expect(slotTypeIcon('amulet')).toEqual({ kind: 'type', code: 'amul' });
    const others: readonly (EquipmentSlot | 'weapon2' | 'shield2')[] = [
      'helmet',
      'armor',
      'weapon',
      'shield',
      'gloves',
      'belt',
      'boots',
      'weapon2',
      'shield2',
    ];
    for (const slot of others) expect(slotTypeIcon(slot)).toBeUndefined();
  });
});

describe('itemRefTile', () => {
  it('shows uniques and mythicals with their own art in the unique colour', () => {
    expect(itemRefTile(unique, 'helmet')).toEqual({
      name: 'Harlequin Crest',
      nameClass: UNIQUE_NAME_CLASS,
      icon: { kind: 'unique', name: 'Harlequin Crest' },
      placeholderKind: 'unique',
    });
    expect(itemRefTile(mythical, 'helmet')).toMatchObject({
      name: 'Mythic Crown',
      nameClass: UNIQUE_NAME_CLASS,
      icon: { kind: 'unique', name: 'Mythic Crown' },
      placeholderKind: 'mythical',
    });
  });

  it('shows set items with their own art in green', () => {
    expect(itemRefTile(set, 'helmet')).toEqual({
      name: "Tal Rasha's Horadric Crest",
      nameClass: KIND_NAME_CLASS.set,
      icon: { kind: 'set', name: "Tal Rasha's Horadric Crest" },
      placeholderKind: 'set',
    });
  });

  it("shows a runeword with its chosen base's art, else no art", () => {
    const withBase: RunewordItemRef = { ...runeword, base: { code: 'uit', name: 'Monarch' } };
    expect(itemRefTile(withBase, 'shield')).toEqual({
      name: 'Spirit',
      nameClass: KIND_NAME_CLASS.runeword,
      icon: { kind: 'base', code: 'uit' },
      placeholderKind: 'runeword',
    });
    const tile = itemRefTile(runeword, 'shield');
    expect(tile.icon).toBeUndefined();
    expect('icon' in tile).toBe(false);
    expect(tile.placeholderKind).toBe('runeword');
  });

  it('shows gemwords in sky and custom text plain, without art', () => {
    expect(itemRefTile(gemword, 'weapon')).toEqual({ name: 'Prism', nameClass: GEMWORD_NAME_CLASS, placeholderKind: 'gemword' });
    expect(itemRefTile(freetext, 'gloves')).toEqual({
      name: 'Rare ring, FCR + res',
      nameClass: 'text-foreground',
      placeholderKind: 'freetext',
    });
  });

  it("falls back to the slot's generic ring / amulet art", () => {
    expect(itemRefTile(freetext, 'ring2').icon).toEqual({ kind: 'type', code: 'ring' });
    expect(itemRefTile(freetext, 'amulet').icon).toEqual({ kind: 'type', code: 'amul' });
    // Own art wins over the generic art
    expect(itemRefTile(unique, 'ring1').icon).toEqual({ kind: 'unique', name: 'Harlequin Crest' });
  });
});

describe('slotMarkers', () => {
  it('is all zero for an empty slot', () => {
    const markers = slotMarkers({});
    expect(markers).toEqual({ alternatives: 0, crafts: 0, hasNote: false, socketed: 0, diff: undefined });
    expect(hasSlotMarkers(markers)).toBe(false);
    expect(slotMarkers({ ref: null, note: '   ' }).hasNote).toBe(false);
  });

  it('counts alternatives, crafts and socket fillers and sees a note', () => {
    const markers = slotMarkers({
      ref: { ...unique, socketed: ['Ber Rune', 'Jewel'] },
      alternatives: [{ ref: set }, { ref: freetext }],
      crafts: [{ kind: 'forge', forge: 'rune', key: 'r19' }],
      note: 'Corrupt for sockets',
    });
    expect(markers).toEqual({ alternatives: 2, crafts: 1, hasNote: true, socketed: 2, diff: undefined });
    expect(hasSlotMarkers(markers)).toBe(true);
  });

  it("counts a planned item's own socketed entries (with a runeword in it: its jewels only)", () => {
    const jewel = { v: 1, base: 'jew', q: 'magic', ilvl: 80, affixes: [] } as const;
    const socketed = { ...rareRef, item: { ...rareRef.item, sockets: 2, socketed: ['r01', jewel] } };
    expect(slotMarkers({ ref: socketed }).socketed).toBe(2);
    const withRuneword = {
      ...magicRef,
      item: { ...magicRef.item, sockets: 3, socketed: ['r01', 'r02', jewel], rw: { key: 'Runeword1', name: 'X', rolls: [] } },
    };
    expect(slotMarkers({ ref: withRuneword }).socketed).toBe(1);
    expect(slotMarkers({ ref: rareRef }).socketed).toBe(0);
  });

  it('has no socket fillers on refs that cannot carry them', () => {
    expect(slotMarkers({ ref: gemword }).socketed).toBe(0);
    expect(slotMarkers({ ref: freetext }).socketed).toBe(0);
  });

  it('keeps only a changed or missing diff', () => {
    expect(slotMarkers({ ref: unique, diff: { status: 'unchanged' } }).diff).toBeUndefined();
    expect(slotMarkers({ ref: unique, diff: { status: 'changed' } }).diff).toBe('changed');
    const missing = slotMarkers({ ref: unique, diff: { status: 'missing' } });
    expect(missing.diff).toBe('missing');
    expect(hasSlotMarkers(missing)).toBe(true);
  });
});

describe('gear slot keys', () => {
  it('round-trips every section and slot', () => {
    for (const section of ['player', 'merc'] as const) {
      for (const slot of DOLL_EQUIPMENT_SLOTS) expect(parseGearSlotKey(gearSlotKey(section, slot))).toEqual({ section, slot });
    }
    for (const slot of WEAPON_SWAP_SLOTS) expect(parseGearSlotKey(gearSlotKey('swap', slot))).toEqual({ section: 'swap', slot });
    expect(gearSlotKey('player', 'helmet')).toBe('player:helmet');
  });

  it('rejects keys that are not a section slot pair', () => {
    for (const key of ['', 'player', 'player:', 'player:weapon2', 'swap:weapon', 'merc:shield2', 'other:helmet', 'player:helmet:x']) {
      expect(parseGearSlotKey(key)).toBeNull();
    }
  });
});

describe('planned item tiles', () => {
  it("shows a planned item with its base's art, its stored name and its quality colour", () => {
    expect(itemRefTile(magicRef, 'weapon')).toEqual({
      name: 'Sharp Blade of Might',
      nameClass: KIND_NAME_CLASS.magic,
      icon: { kind: 'base', code: 'bld' },
      placeholderKind: 'planned',
    });
    expect(itemRefTile(rareRef, 'ring1')).toMatchObject({
      name: 'Doom Edge',
      nameClass: KIND_NAME_CLASS.rare,
      icon: { kind: 'base', code: 'bld' },
    });
  });

  it('itemRefNameClass keeps the type colours of the other refs', () => {
    expect(itemRefNameClass(magicRef)).toBe(KIND_NAME_CLASS.magic);
    expect(itemRefNameClass(rareRef)).toBe(KIND_NAME_CLASS.rare);
    expect(itemRefNameClass({ type: 'freetext', name: 'x' })).toBe('text-foreground');
  });
});
