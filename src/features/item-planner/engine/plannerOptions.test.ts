import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BasesBundle, ItemTextBundle, MaterialsBundle, TypesBundle } from '@/features/game-data/engine/schema';
import { fillerName, socketFillerName, fillerOptions, plannerBaseOptions, plannerBases } from './plannerOptions';

const read = <T>(file: string) => JSON.parse(readFileSync(resolve(process.cwd(), 'public/game-data', file), 'utf8')) as T;
const bases = read<BasesBundle>('bases.json').bases;
const types = read<TypesBundle>('types.json').types;

describe('plannerBases', () => {
  it('keeps the gear the planner covers', () => {
    const codes = new Set(plannerBases(bases, types).map((base) => base.code));
    expect(codes.has('rin')).toBe(true);
    expect(codes.has('amu')).toBe(true);
    expect(codes.has('aq2')).toBe(true);
    expect(codes.has('lsd')).toBe(true);
    // jewels are planner bases (no gear slot); charms and throwing potions are left out
    expect(codes.has('jew')).toBe(true);
    expect(codes.has('mjw')).toBe(true);
    expect(codes.has('cm1')).toBe(false);
    expect(codes.has('gps')).toBe(false);
  });

  it('limits the bases to one slot group', () => {
    const rings = plannerBases(bases, types, 'ring2');
    expect(rings.length).toBeGreaterThan(0);
    expect(rings.every((base) => base.ancestors.includes('ring'))).toBe(true);
    const helmets = plannerBases(bases, types, 'helmet').map((base) => base.code);
    expect(helmets).toContain('cap');
    expect(helmets).not.toContain('lsd');
  });

  it('offers the two jewel bases by "jewel" without a slot, and no jewel for any gear slot', () => {
    const jewels = plannerBaseOptions(bases, types).filter((option) => option.search.includes('jewel'));
    expect(jewels.map((option) => option.id)).toEqual(expect.arrayContaining(['jew', 'mjw']));
    const slots = [
      'helmet',
      'armor',
      'weapon',
      'shield',
      'gloves',
      'boots',
      'belt',
      'amulet',
      'ring1',
      'ring2',
      'weapon2',
      'shield2',
    ] as const;
    for (const slot of slots)
      expect(
        plannerBases(bases, types, slot).filter((base) => base.ancestors.includes('jewl')),
        slot
      ).toEqual([]);
  });

  it('builds sorted combo options', () => {
    const options = plannerBaseOptions(bases, types, 'amulet');
    expect(options.map((option) => option.label)).toEqual([...options.map((option) => option.label)].sort((a, b) => a.localeCompare(b)));
    expect(options.find((option) => option.id === 'amu')?.search).toContain('amulet');
  });
});

describe('fillerOptions', () => {
  it('names every socket filler through materials.json, else its item string, the code when neither has it', () => {
    const itemText = read<ItemTextBundle>('itemtext.json');
    const materials = read<MaterialsBundle>('materials.json').items;
    const options = fillerOptions(itemText, materials);
    expect(options).toHaveLength(Object.keys(itemText.socketables).length);
    const ber = options.find((option) => option.label === 'Ber Rune');
    expect(ber?.detail).toMatch(/^Rune · /);
    expect(options.find((option) => option.id === 'gsv')?.detail).toBe('Gem · gsv');
    // Ko Rune has no materials.json row (ESR 3.3.04): named by its item string
    expect(options.find((option) => option.id === 'r19')).toMatchObject({ label: 'Ko Rune', detail: 'Rune · r19' });
    expect(fillerOptions({ socketables: { zzz: [[], [], []] }, strings: {} }, []).at(0)).toMatchObject({
      id: 'zzz',
      label: 'zzz',
      detail: 'Socket filler · zzz',
    });
    expect(fillerName('gsv', options)).toBe('Amethyst');
    expect(fillerName('nope', options)).toBe('nope');
  });

  it('gives every socket filler of the game data a real name (the picker, the preview and the "Includes" line)', () => {
    const itemText = read<ItemTextBundle>('itemtext.json');
    const materials = read<MaterialsBundle>('materials.json').items;
    const unnamed = Object.keys(itemText.socketables).filter((code) => {
      const name = socketFillerName(code, itemText, materials);
      return name === code || name.trim() === '';
    });
    // After an ESR update: a new socket filler code without a materials.json row or an item string (itemtext.json
    // `strings`); check the materials generator (bundleMaterials.ts) and the strings the itemtext generator keeps
    expect(unnamed, 'socket fillers shown by their code').toEqual([]);
  });
});
