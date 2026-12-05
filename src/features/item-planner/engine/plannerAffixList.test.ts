import { describe, expect, it } from 'vitest';
import { affixStatuses } from './plannerLegality';
import { affixPickerList, affixPickerSource, affixTitle, isOtherTypeEntry, kindSlots } from './plannerAffixList';
import { AFFIXES, ARMOR, P_ARMOR, P_FINE, P_SHARP, P_THIRD, P_FOURTH, pick, planned, S_MIGHT, SWORD, A_SWORD } from './plannerRules.mock';

const names = (entries: readonly { status: { affix: { name: string } } }[]) => entries.map((entry) => entry.status.affix.name);

describe('affixPickerSource', () => {
  it('marks the affixes already on the item as not selectable', () => {
    const item = planned({ affixes: [pick(P_SHARP)] });
    const { entries } = affixPickerSource(item, SWORD, AFFIXES, 'p');
    const sharp = entries.find((entry) => entry.status.affix.id === P_SHARP.id);
    expect(sharp).toMatchObject({ onItem: true, selectable: false, current: false });
    // also when its stored id is an old one an ESR update moved
    const moved = affixPickerSource(planned({ affixes: [{ ...pick(P_SHARP), id: 40 }] }), SWORD, AFFIXES, 'p');
    expect(moved.entries.find((entry) => entry.status.affix.id === P_SHARP.id)).toMatchObject({ onItem: true, selectable: false });
  });

  it('judges a replacement without the replaced affix: its group and slot do not block, it is the current one', () => {
    const item = planned({ q: 'magic', affixes: [pick(P_SHARP), pick(S_MIGHT)] });
    const add = affixPickerSource(item, SWORD, AFFIXES, 'p');
    expect(add.entries.find((entry) => entry.status.affix.id === P_THIRD.id)?.status.reasons).toContain('slots-full');
    const replace = affixPickerSource(item, SWORD, AFFIXES, 'p', 0);
    expect(replace.entries.find((entry) => entry.status.affix.id === P_THIRD.id)?.selectable).toBe(true);
    expect(replace.entries.find((entry) => entry.status.affix.id === P_SHARP.id)).toMatchObject({ current: true, selectable: false });
  });

  it('lists the automods for kind a', () => {
    const { entries } = affixPickerSource(planned(), SWORD, AFFIXES, 'a');
    expect(entries.every((entry) => entry.status.affix.kind === 'a')).toBe(true);
    expect(entries.find((entry) => entry.status.affix.id === A_SWORD.id)?.selectable).toBe(true);
  });
});

describe('affixPickerList', () => {
  const source = affixPickerSource(planned({ ilvl: 10 }), SWORD, AFFIXES, 'p');

  it('puts the selectable affixes first and hides the other-item-type ones unless asked', () => {
    const list = affixPickerList(source.entries, { query: '', showOtherTypes: false });
    const firstBlocked = list.entries.findIndex((entry) => !entry.selectable);
    expect(list.entries.slice(firstBlocked).every((entry) => !entry.selectable)).toBe(true);
    expect(names(list.entries)).not.toContain(P_ARMOR.name);
    expect(list.hiddenOtherTypes).toBeGreaterThan(0);
    // Fine needs affix level 40: blocked but shown
    expect(names(list.entries)).toContain(P_FINE.name);
    expect(list.entries.find((entry) => entry.status.affix.name === P_FINE.name)?.selectable).toBe(false);
    const all = affixPickerList(source.entries, { query: '', showOtherTypes: true });
    expect(names(all.entries)).toContain(P_ARMOR.name);
    expect(all.hiddenOtherTypes).toBe(0);
    expect(all.selectableCount).toBe(list.selectableCount);
  });

  it('matches every search term in the name or the stat text', () => {
    const list = affixPickerList(source.entries, { query: 'SHA', showOtherTypes: true });
    expect(names(list.entries)).toEqual(['Sharp', 'Shared']);
    expect(affixPickerList(source.entries, { query: 'sharp xyz', showOtherTypes: true }).entries).toEqual([]);
  });

  it('counts only matching entries as hidden', () => {
    expect(affixPickerList(source.entries, { query: 'armored', showOtherTypes: false })).toMatchObject({
      entries: [],
      hiddenOtherTypes: 1,
    });
  });

  it('treats affixes for other item types and other automod pools as noise', () => {
    const armor = affixPickerSource(planned({ base: ARMOR.code }), ARMOR, AFFIXES, 'a');
    expect(armor.entries.every(isOtherTypeEntry)).toBe(true);
  });
});

describe('kindSlots', () => {
  it('counts the free slots of the quality', () => {
    const item = planned({ affixes: [pick(P_SHARP), pick(S_MIGHT)] });
    const { picked } = affixStatuses(item, SWORD, AFFIXES);
    expect(kindSlots(item, SWORD, picked, 'p')).toMatchObject({ limit: 3, empty: 2, canAddExtra: false });
    expect(kindSlots(item, SWORD, picked, 'p').rows.map((row) => row.status.planned.name)).toEqual(['Sharp']);
  });

  it('offers the perk’s extra affix once the slots are full, and marks it', () => {
    const full = [pick(P_SHARP), pick(P_THIRD), pick(P_FOURTH), pick(S_MIGHT)];
    const item = planned({ extra: true, affixes: full });
    const { picked } = affixStatuses(item, SWORD, AFFIXES);
    expect(kindSlots(item, SWORD, picked, 'p')).toMatchObject({ empty: 0, canAddExtra: true });
    expect(kindSlots(planned({ affixes: full }), SWORD, picked, 'p').canAddExtra).toBe(false);

    const withExtra = planned({ extra: true, affixes: [...full, pick(P_FINE)] });
    const statuses = affixStatuses(withExtra, SWORD, AFFIXES).picked;
    const slots = kindSlots(withExtra, SWORD, statuses, 'p');
    expect(slots.rows.map((row) => row.extra)).toEqual([false, false, false, true]);
    expect(slots.canAddExtra).toBe(false);
    // the perk is used: no extra suffix either
    expect(kindSlots(withExtra, SWORD, statuses, 's')).toMatchObject({ empty: 2, canAddExtra: false });
    const magic = planned({ q: 'magic', extra: true, affixes: [pick(S_MIGHT)] });
    expect(kindSlots(magic, SWORD, affixStatuses(magic, SWORD, AFFIXES).picked, 's').canAddExtra).toBe(true);
  });
});

describe('affixTitle', () => {
  it('titles a nameless automatic modifier "Automatic modifier" (its stat text shows under the title)', () => {
    expect(affixTitle({ name: 'Sharp', kind: 'p' })).toBe('Sharp');
    expect(affixTitle({ name: '', kind: 'a' })).toBe('Automatic modifier');
    expect(affixTitle({ name: '', kind: 's' })).toBe('(unnamed)');
  });
});
