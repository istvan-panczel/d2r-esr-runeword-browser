import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EnhanceBundle, SpecializationsBundle } from '@/features/game-data/engine/schema';
import { hasSanctimonious, SANCTIMONIOUS_PERK } from './sanctimonious';

describe('hasSanctimonious', () => {
  it('pins the perk id against specializations.json: the Blacksmith perk that allows a second anointment', () => {
    const bundle = JSON.parse(readFileSync(resolve('public/game-data/specializations.json'), 'utf8')) as SpecializationsBundle;
    const matches = bundle.trees.flatMap((tree) =>
      tree.perks.filter((perk) => perk.statName === SANCTIMONIOUS_PERK).map((perk) => ({ tree: tree.slug, perk }))
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]?.tree).toBe('blacksmith');
    expect(matches[0]?.perk.title).toBe('Sanctimonious');
    expect(matches[0]?.perk.description).toMatch(/anoint your weapon and armor an additional time/i);
  });

  it('is the perk every second anointment pool of enhance.json names, and only weapon and armour pools have one', () => {
    const enhance = JSON.parse(readFileSync(resolve('public/game-data/enhance.json'), 'utf8')) as EnhanceBundle;
    const withPerk = enhance.anointmentSlots.filter((slot) => slot.secondPerk !== undefined);
    expect(withPerk.length).toBeGreaterThan(0);
    expect(new Set(withPerk.map((slot) => `${slot.secondPerk?.tree ?? ''}/${slot.secondPerk?.title ?? ''}`))).toEqual(
      new Set(['Blacksmith/Sanctimonious'])
    );
    const without = enhance.anointmentSlots.filter((slot) => slot.secondPerk === undefined).map((slot) => slot.group);
    expect(new Set(without)).toEqual(new Set(['ring', 'amulet']));
  });

  it('is true only when the stored perks include it; undefined without a specialization', () => {
    expect(hasSanctimonious({})).toBeUndefined();
    expect(hasSanctimonious({ specialization: { tree: 'blacksmith', perks: ['blacksmithing_1'] } })).toBe(false);
    expect(hasSanctimonious({ specialization: { tree: 'blacksmith', perks: ['blacksmithing_1', SANCTIMONIOUS_PERK] } })).toBe(true);
  });
});
