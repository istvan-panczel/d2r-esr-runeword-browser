import { describe, expect, it } from 'vitest';
import { encodePlannedItem } from '@/features/item-planner/engine/plannerCode';
import { codeErrorText } from '@/features/item-planner/engine/plannerPreview';
import { MAGIC_BLADE, MAGIC_MYTHICAL_JEWEL, OUTDATED_AFFIX, RARE_JEWEL, TEXT_DATA } from './plannedItems.mock';
import {
  currentJewel,
  fillerLabel,
  jewelQuickName,
  NOT_A_JEWEL_CODE_TEXT,
  pastedJewelOffer,
  runewordJewelBases,
  runewordJewelProblem,
} from './socketJewels';

describe('jewelQuickName / fillerLabel', () => {
  it('names a rare jewel by its own name and a magic one by its affixes around the base name', () => {
    expect(jewelQuickName(RARE_JEWEL)).toBe('Gloom Eye');
    expect(jewelQuickName(MAGIC_MYTHICAL_JEWEL)).toBe('Mythical Jewel of Might');
    expect(fillerLabel('Ko Rune')).toBe('Ko Rune');
    expect(fillerLabel(RARE_JEWEL)).toBe('Gloom Eye');
  });
});

describe('pastedJewelOffer', () => {
  const code = encodePlannedItem(RARE_JEWEL);

  it('offers nothing for plain search text', () => {
    expect(pastedJewelOffer('Ko Rune')).toEqual({ kind: 'none' });
  });

  it('decodes a jewel code or link', () => {
    expect(pastedJewelOffer(code)).toEqual({ kind: 'jewel', jewel: RARE_JEWEL });
    expect(pastedJewelOffer(` /item-planner?item=${code} `)).toEqual({ kind: 'jewel', jewel: RARE_JEWEL });
  });

  it("says why a code does not go in: the slot picker's decode errors, another item, another jewel base", () => {
    expect(pastedJewelOffer('ESRI1-@@@')).toEqual({ kind: 'error', text: codeErrorText('format') });
    expect(pastedJewelOffer('ESRI2-abc')).toEqual({ kind: 'error', text: codeErrorText('newer') });
    expect(pastedJewelOffer(encodePlannedItem(MAGIC_BLADE))).toEqual({ kind: 'error', text: NOT_A_JEWEL_CODE_TEXT });
    expect(pastedJewelOffer(code, ['mjw'])).toEqual({
      kind: 'error',
      text: 'This socket takes a Mythical Jewel; the code holds a Jewel.',
    });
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
