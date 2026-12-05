import { describe, expect, it } from 'vitest';
import type { VariantData } from '../buildData';
import { ascendancyTabLabel, availableDetailTabs, hasDescriptionText, shownDetailTab } from './detailTabs';

const FULL: VariantData = {
  skills: 'Zeal',
  ascendancy: 'Blademaster',
  mercenary: { helmet: { type: 'freetext', name: 'Andariel' } },
  specialization: { tree: 'jeweler', perks: [] },
};

describe('availableDetailTabs', () => {
  it('is only Player for an empty variant', () => {
    expect(availableDetailTabs({}, null)).toEqual(['player']);
  });

  it('orders Player, Skills, the ascendancy, Mercenary, Specialization', () => {
    expect(availableDetailTabs(FULL, null)).toEqual(['player', 'skills', 'ascendancy', 'mercenary', 'specialization']);
  });

  it('adds the ascendancy tab only for a named ascendancy', () => {
    expect(availableDetailTabs({ ascendancy: null }, null)).toEqual(['player']);
    expect(availableDetailTabs({ ascendancy: '  ' }, null)).toEqual(['player']);
    expect(availableDetailTabs({ ascendancy: 'Warden', specialization: { tree: 'jeweler', perks: [] } }, null)).toEqual([
      'player',
      'ascendancy',
      'specialization',
    ]);
  });

  it('puts the build description last, in any variant', () => {
    expect(availableDetailTabs({}, 'Farm Cows.\nThen Baal.')).toEqual(['player', 'description']);
    expect(availableDetailTabs(FULL, 'Farm Cows.')).toEqual([
      'player',
      'skills',
      'ascendancy',
      'mercenary',
      'specialization',
      'description',
    ]);
  });

  it('adds no description tab for a missing or blank description', () => {
    expect(availableDetailTabs({ skills: 'Zeal' }, null)).toEqual(['player', 'skills']);
    expect(availableDetailTabs({ skills: 'Zeal' }, '')).toEqual(['player', 'skills']);
    expect(availableDetailTabs({ skills: 'Zeal' }, ' \n\t ')).toEqual(['player', 'skills']);
  });
});

describe('hasDescriptionText', () => {
  it('is true only for a description with visible text', () => {
    expect(hasDescriptionText('Notes')).toBe(true);
    expect(hasDescriptionText('  Notes\n')).toBe(true);
    expect(hasDescriptionText(null)).toBe(false);
    expect(hasDescriptionText('   ')).toBe(false);
  });
});

describe('shownDetailTab', () => {
  it('keeps an available choice and falls back to Player otherwise', () => {
    expect(shownDetailTab('ascendancy', availableDetailTabs(FULL, null))).toBe('ascendancy');
    expect(shownDetailTab('ascendancy', availableDetailTabs({ skills: 'Zeal' }, null))).toBe('player');
    expect(shownDetailTab('player', ['player'])).toBe('player');
  });

  it('keeps the Description tab across variants of a described build', () => {
    expect(shownDetailTab('description', availableDetailTabs({}, 'Notes'))).toBe('description');
    expect(shownDetailTab('description', availableDetailTabs(FULL, 'Notes'))).toBe('description');
    expect(shownDetailTab('description', availableDetailTabs(FULL, null))).toBe('player');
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
