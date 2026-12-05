import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BasesBundle, ItemTextBundle, MaterialsBundle, TypesBundle } from '@/features/game-data/engine/schema';
import { fillerName, fillerOptions, plannerBaseOptions, plannerBases } from './plannerOptions';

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
    // charms, jewels and throwing potions are left out
    expect(codes.has('cm1')).toBe(false);
    expect(codes.has('jew')).toBe(false);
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

  it('builds sorted combo options', () => {
    const options = plannerBaseOptions(bases, types, 'amulet');
    expect(options.map((option) => option.label)).toEqual([...options.map((option) => option.label)].sort((a, b) => a.localeCompare(b)));
    expect(options.find((option) => option.id === 'amu')?.search).toContain('amulet');
  });
});

describe('fillerOptions', () => {
  it('names every socket filler through materials.json, the code when it has no row', () => {
    const itemText = read<ItemTextBundle>('itemtext.json');
    const materials = read<MaterialsBundle>('materials.json').items;
    const options = fillerOptions(itemText, materials);
    expect(options).toHaveLength(Object.keys(itemText.socketables).length);
    const ber = options.find((option) => option.label === 'Ber Rune');
    expect(ber?.detail).toMatch(/^Rune · /);
    expect(options.find((option) => option.id === 'gsv')?.detail).toBe('Gem · gsv');
    expect(fillerOptions({ socketables: { zzz: [[], [], []] } }, []).at(0)).toMatchObject({
      id: 'zzz',
      label: 'zzz',
      detail: 'Socket filler · zzz',
    });
    expect(fillerName('gsv', options)).toBe('Amethyst');
    expect(fillerName('nope', options)).toBe('nope');
  });
});
