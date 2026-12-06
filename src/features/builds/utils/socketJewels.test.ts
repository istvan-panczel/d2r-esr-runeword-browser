import { describe, expect, it } from 'vitest';
import { MAGIC_MYTHICAL_JEWEL, OUTDATED_AFFIX, RARE_JEWEL, TEXT_DATA } from './plannedItems.mock';
import { currentJewel, fillerQueryOffers, jewelQuickName, runewordJewelBases, runewordJewelProblem } from './socketJewels';

describe('jewelQuickName', () => {
  it('names a rare jewel by its own name and a magic one by its affixes around the base name', () => {
    expect(jewelQuickName(RARE_JEWEL)).toBe('Gloom Eye');
    expect(jewelQuickName(MAGIC_MYTHICAL_JEWEL)).toBe('Mythical Jewel of Might');
  });
});

describe('currentJewel', () => {
  it('keeps the jewel as it is without the planner data', () => {
    expect(currentJewel(RARE_JEWEL, null)).toBe(RARE_JEWEL);
  });

  it('gives a jewel back with the data (the planner load: an outdated affix stays as stored)', () => {
    const outdated = { ...RARE_JEWEL, affixes: [OUTDATED_AFFIX] };
    expect(currentJewel(outdated, TEXT_DATA)).toMatchObject({ base: 'jew', affixes: [OUTDATED_AFFIX] });
  });
});

describe('runeword jewel sockets', () => {
  // Gold Scarab (ESR 3.3.04) has both orders of a Jewel and a Mythical Jewel; America one Jewel or one Mythical Jewel
  const scarab = [{ codes: ['jew', 'mjw', 'r19', 'r88'] }, { codes: ['mjw', 'jew', 'r19', 'r88'] }];
  const america = [{ codes: ['jew', 'gbb'] }, { codes: ['mjw', 'gbb'] }];

  it('offers both jewel bases for a socket of either kind, then what the rows take after the first', () => {
    expect(runewordJewelBases(america, [], 0)).toEqual(['jew', 'mjw']);
    expect(runewordJewelBases(scarab, [], 0)).toEqual(['jew', 'mjw']);
    expect(runewordJewelBases(scarab, [RARE_JEWEL], 1)).toEqual(['mjw']);
    expect(runewordJewelBases(scarab, [MAGIC_MYTHICAL_JEWEL], 1)).toEqual(['jew']);
    // a name (a unique jewel, free text) fits any socket
    expect(runewordJewelBases(scarab, ['Rainbow Facet'], 1)).toEqual(['jew', 'mjw']);
  });

  it('checks the replaced socket against the others only', () => {
    expect(runewordJewelBases(scarab, [RARE_JEWEL, RARE_JEWEL], 1)).toEqual(['mjw']);
    expect(runewordJewelBases(scarab, [RARE_JEWEL, MAGIC_MYTHICAL_JEWEL], 0)).toEqual(['jew']);
  });

  it('offers both bases when no row is known or none has that many jewel sockets', () => {
    expect(runewordJewelBases([], [], 0)).toEqual(['jew', 'mjw']);
    expect(runewordJewelBases(america, [RARE_JEWEL], 1)).toEqual(['jew', 'mjw']);
  });

  it('reports planned jewels no row takes socket by socket', () => {
    expect(runewordJewelProblem('Gold Scarab', scarab, [RARE_JEWEL, MAGIC_MYTHICAL_JEWEL])).toBeNull();
    expect(runewordJewelProblem('Gold Scarab', scarab, [RARE_JEWEL])).toBeNull();
    expect(runewordJewelProblem('Gold Scarab', scarab, [RARE_JEWEL, RARE_JEWEL])).toBe(
      'These jewels fit no recipe of Gold Scarab socket by socket: its jewel sockets take Jewel, Mythical Jewel or Mythical Jewel, Jewel'
    );
    expect(runewordJewelProblem('America', america, [RARE_JEWEL, 'Rainbow Facet'])).toBe(
      'These jewels fit no recipe of America socket by socket: its jewel sockets take Jewel or Mythical Jewel'
    );
  });

  it('says nothing without rows or without a planned jewel', () => {
    expect(runewordJewelProblem('America', [], [RARE_JEWEL, RARE_JEWEL])).toBeNull();
    expect(runewordJewelProblem('America', america, ['Rainbow Facet', 'Ko Rune'])).toBeNull();
  });
});

describe('fillerQueryOffers', () => {
  it('offers "Add a jewel…" for an empty search or one that reads as a jewel, a custom name otherwise', () => {
    expect(fillerQueryOffers('')).toEqual({ addJewel: true, custom: false });
    for (const query of ['jew', 'Jewel', ' jewels ', 'a jewel', 'add a jewel', 'Add a jew'])
      expect(fillerQueryOffers(query), query).toEqual({ addJewel: true, custom: false });
    for (const query of ['ko', 'je', 'Rainbow Facet', 'jewelry box', 'ber'])
      expect(fillerQueryOffers(query), query).toEqual({ addJewel: false, custom: true });
  });
});
