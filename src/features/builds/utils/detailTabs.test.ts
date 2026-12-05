import { describe, expect, it } from 'vitest';
import type { VariantData } from '../buildData';
import { ascendancyTabLabel, availableDetailTabs, shownDetailTab } from './detailTabs';

const FULL: VariantData = {
  skills: 'Zeal',
  ascendancy: 'Blademaster',
  mercenary: { helmet: { type: 'freetext', name: 'Andariel' } },
  specialization: { tree: 'jeweler', perks: [] },
};

describe('availableDetailTabs', () => {
  it('is only Player for an empty variant', () => {
    expect(availableDetailTabs({})).toEqual(['player']);
  });

  it('orders Player, Skills, the ascendancy, Mercenary, Specialization', () => {
    expect(availableDetailTabs(FULL)).toEqual(['player', 'skills', 'ascendancy', 'mercenary', 'specialization']);
  });

  it('adds the ascendancy tab only for a named ascendancy', () => {
    expect(availableDetailTabs({ ascendancy: null })).toEqual(['player']);
    expect(availableDetailTabs({ ascendancy: '  ' })).toEqual(['player']);
    expect(availableDetailTabs({ ascendancy: 'Warden', specialization: { tree: 'jeweler', perks: [] } })).toEqual([
      'player',
      'ascendancy',
      'specialization',
    ]);
  });
});

describe('shownDetailTab', () => {
  it('keeps an available choice and falls back to Player otherwise', () => {
    expect(shownDetailTab('ascendancy', availableDetailTabs(FULL))).toBe('ascendancy');
    expect(shownDetailTab('ascendancy', availableDetailTabs({ skills: 'Zeal' }))).toBe('player');
    expect(shownDetailTab('player', ['player'])).toBe('player');
  });
});

describe('ascendancyTabLabel', () => {
  it('names the ascendancy like the card title', () => {
    expect(ascendancyTabLabel('Blademaster')).toBe('Blademaster Ascendancy');
    expect(ascendancyTabLabel(' Warden ')).toBe('Warden Ascendancy');
  });

  it('never doubles the word nor drops it', () => {
    expect(ascendancyTabLabel('Blademaster Ascendancy')).toBe('Blademaster Ascendancy');
    expect(ascendancyTabLabel('Blademaster ascendancy')).toBe('Blademaster ascendancy');
    expect(ascendancyTabLabel('Ascendancy')).toBe('Ascendancy');
    expect(ascendancyTabLabel('')).toBe('Ascendancy');
  });
});
