import { describe, expect, it } from 'vitest';
import { asPlannedItem, type PlannedItem } from './plannedItem';

const FULL: PlannedItem = {
  v: 1,
  base: 'arm',
  q: 'rare',
  ilvl: 85,
  eth: true,
  def: 110,
  affixes: [
    { k: 'p', id: 3, name: 'Sharp', sig: '1:x', rolls: [20, 9] },
    { k: 's', id: 0, name: 'of Might', sig: '1:x', rolls: [-5] },
    { k: 'a', id: 1, name: 'Auto', sig: '1:x', rolls: [] },
  ],
  extra: true,
  sockets: 3,
  socketed: ['r01', 'gpw'],
  crafts: [
    { kind: 'corruption', slot: 'body', roll: 2, rolls: [18] },
    { kind: 'dstone', material: 'x', uses: 3 },
  ],
  name: 'Grim Shell',
};

const without = (key: keyof PlannedItem): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...FULL };
  Reflect.deleteProperty(copy, key);
  return copy;
};

describe('asPlannedItem', () => {
  it('accepts a full item unchanged', () => {
    expect(asPlannedItem(FULL)).toEqual(FULL);
  });

  it('accepts a minimal item', () => {
    const item = { v: 1, base: 'swd', q: 'magic', ilvl: 1, affixes: [] };
    expect(asPlannedItem(item)).toEqual(item);
  });

  it('drops unknown keys, also inside affixes', () => {
    const result = asPlannedItem({ ...FULL, extraKey: 1, affixes: [{ ...FULL.affixes[0], junk: true }] });
    expect(result).toBeDefined();
    expect(Object.keys(result ?? {})).not.toContain('extraKey');
    expect(Object.keys(result?.affixes[0] ?? {})).toEqual(['k', 'id', 'name', 'sig', 'rolls']);
  });

  it('writes the keys in a fixed order, so the JSON round trips', () => {
    const shuffled = Object.fromEntries(Object.entries(FULL).reverse());
    const result = asPlannedItem(shuffled);
    expect(Object.keys(result ?? {})).toEqual([
      'v',
      'base',
      'q',
      'ilvl',
      'eth',
      'def',
      'affixes',
      'extra',
      'sockets',
      'socketed',
      'crafts',
      'name',
    ]);
    expect(JSON.stringify(result)).toBe(JSON.stringify(FULL));
    expect(asPlannedItem(JSON.parse(JSON.stringify(result)))).toEqual(result);
  });

  it('drops empty optional lists and zero sockets', () => {
    const result = asPlannedItem({ ...without('name'), sockets: 0, socketed: [], crafts: [] });
    expect(result).toBeDefined();
    expect(result && 'sockets' in result).toBe(false);
    expect(result && 'socketed' in result).toBe(false);
    expect(result && 'crafts' in result).toBe(false);
  });

  it.each([
    ['not an object', null],
    ['an array', [FULL]],
    ['another version', { ...FULL, v: 2 }],
    ['a missing version', without('v')],
    ['an empty base', { ...FULL, base: '' }],
    ['a numeric base', { ...FULL, base: 5 }],
    ['an unknown quality', { ...FULL, q: 'unique' }],
    ['item level 0', { ...FULL, ilvl: 0 }],
    ['item level 100', { ...FULL, ilvl: 100 }],
    ['a fractional item level', { ...FULL, ilvl: 50.5 }],
    ['a missing item level', without('ilvl')],
    ['eth false', { ...FULL, eth: false }],
    ['extra 1', { ...FULL, extra: 1 }],
    ['negative defence', { ...FULL, def: -1 }],
    ['a string defence', { ...FULL, def: '100' }],
    ['affixes missing', without('affixes')],
    ['an affix of another kind', { ...FULL, affixes: [{ k: 'x', id: 1, name: 'a', rolls: [] }] }],
    ['a negative affix id', { ...FULL, affixes: [{ k: 'p', id: -1, name: 'a', sig: '1:x', rolls: [] }] }],
    ['an affix without a name', { ...FULL, affixes: [{ k: 'p', id: 1, sig: '1:x', rolls: [] }] }],
    ['an affix without a signature', { ...FULL, affixes: [{ k: 'p', id: 1, name: 'a', rolls: [] }] }],
    ['an empty signature', { ...FULL, affixes: [{ k: 'p', id: 1, name: 'a', sig: '', rolls: [] }] }],
    ['a numeric signature', { ...FULL, affixes: [{ k: 'p', id: 1, name: 'a', sig: 12, rolls: [] }] }],
    ['a fractional roll', { ...FULL, affixes: [{ k: 'p', id: 1, name: 'a', sig: '1:x', rolls: [1.5] }] }],
    ['a string roll', { ...FULL, affixes: [{ k: 'p', id: 1, name: 'a', sig: '1:x', rolls: ['1'] }] }],
    ['too many rolls', { ...FULL, affixes: [{ k: 'p', id: 1, name: 'a', sig: '1:x', rolls: [1, 2, 3, 4, 5, 6, 7, 8, 9] }] }],
    ['two automods', { ...FULL, affixes: [FULL.affixes[2], { ...FULL.affixes[2], id: 2 }] }],
    ['five prefixes', { ...FULL, affixes: [0, 1, 2, 3, 4].map((id) => ({ k: 'p', id, name: 'a', sig: '1:x', rolls: [] })) }],
    [
      'nine affixes',
      { ...FULL, affixes: Array.from({ length: 9 }, (_, id) => ({ k: id % 2 ? 'p' : 's', id, name: 'a', sig: '1:x', rolls: [] })) },
    ],
    ['7 sockets', { ...FULL, sockets: 7 }],
    ['more fillers than sockets', { ...FULL, sockets: 1 }],
    ['fillers without sockets', without('sockets')],
    ['an empty filler', { ...FULL, socketed: ['r01', ''] }],
    ['a malformed craft', { ...FULL, crafts: [{ kind: 'corruption', slot: 'body' }] }],
    ['too many crafts', { ...FULL, crafts: Array.from({ length: 9 }, () => FULL.crafts?.[0]) }],
    ['an empty name', { ...FULL, name: '' }],
    ['a 61-character name', { ...FULL, name: 'x'.repeat(61) }],
    ['a name on a magic item', { ...FULL, q: 'magic' }],
  ])('rejects %s', (_, value) => {
    expect(asPlannedItem(value)).toBeUndefined();
  });

  it('keeps a 60-character name and non-ASCII text', () => {
    const name = 'Ünïcødé ✦ '.padEnd(60, 'x');
    expect(asPlannedItem({ ...FULL, name })?.name).toBe(name);
  });
});

describe('asPlannedItem: a runeword in a magic item (rw)', () => {
  const magic: PlannedItem = {
    v: 1,
    base: 'swd',
    q: 'magic',
    ilvl: 99,
    affixes: [],
    sockets: 2,
    socketed: ['r01', 'r02'],
    rw: { key: 'Runeword1', name: 'Steel', rolls: [25, 25] },
  };

  it('accepts it as the last key and round-trips the JSON', () => {
    const result = asPlannedItem(Object.fromEntries(Object.entries(magic).reverse()));
    expect(Object.keys(result ?? {}).at(-1)).toBe('rw');
    expect(JSON.stringify(result)).toBe(JSON.stringify(magic));
  });

  it('drops unknown keys inside it', () => {
    expect(asPlannedItem({ ...magic, rw: { ...magic.rw, junk: 1 } })?.rw).toEqual(magic.rw);
  });

  it.each([
    ['on a rare item', { ...magic, q: 'rare' }],
    ['without a key', { ...magic, rw: { name: 'Steel', rolls: [] } }],
    ['with an empty key', { ...magic, rw: { key: '', name: 'Steel', rolls: [] } }],
    ['with a numeric name', { ...magic, rw: { key: 'Runeword1', name: 1, rolls: [] } }],
    ['with fractional rolls', { ...magic, rw: { key: 'Runeword1', name: 'Steel', rolls: [1.5] } }],
    ['with too many rolls', { ...magic, rw: { key: 'Runeword1', name: 'Steel', rolls: Array<number>(9).fill(1) } }],
    ['as a string', { ...magic, rw: 'Steel' }],
  ])('rejects it %s', (_, value) => {
    expect(asPlannedItem(value)).toBeUndefined();
  });
});

describe('asPlannedItem: a transformed item (rolledAs)', () => {
  const boots: PlannedItem = {
    v: 1,
    base: 'lbt',
    rolledAs: 'lbl',
    q: 'rare',
    ilvl: 99,
    affixes: [],
    crafts: [
      { kind: 'meld', material: 'grb', uses: 2, as: 'gloves' },
      { kind: 'forge', forge: 'rune', key: 'r19', as: 'belt' },
    ],
  };

  it('keeps it right after the base and round-trips the JSON, `as` on the crafts included', () => {
    const result = asPlannedItem(Object.fromEntries(Object.entries(boots).reverse()));
    expect(Object.keys(result ?? {})).toEqual(['v', 'base', 'rolledAs', 'q', 'ilvl', 'affixes', 'crafts']);
    expect(JSON.stringify(result)).toBe(JSON.stringify(boots));
  });

  it('checks only the shape: a code; the quality and the counterpart are itemProblems', () => {
    expect(asPlannedItem({ ...boots, rolledAs: '' })).toBeUndefined();
    expect(asPlannedItem({ ...boots, rolledAs: 3 })).toBeUndefined();
    expect(asPlannedItem({ ...boots, q: 'magic' })?.rolledAs).toBe('lbl');
    expect(asPlannedItem({ ...boots, rolledAs: 'lbt' })?.rolledAs).toBe('lbt');
  });
});
