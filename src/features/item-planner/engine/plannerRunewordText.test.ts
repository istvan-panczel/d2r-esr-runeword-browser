import { describe, expect, it } from 'vitest';
import type { TxtRuneword } from '@/features/game-data/engine/schema';
import { plannedToStashItem, renderPlannedItem, type PlannerTextData } from './plannerItemText';
import { item, mod, TEXT_DATA } from './plannerText.mock';

/** Two El runes in a sword: +20-30% enhanced damage (one roll for both stats) */
const RW: TxtRuneword = {
  key: 'Runeword10',
  name: 'Edge',
  rows: [
    {
      ingredients: ['El Rune', 'El Rune'],
      codes: ['r01', 'r01'],
      jewels: 0,
      sockets: 2,
      itypes: ['swor'],
      etypes: [],
      reqLvl: 11,
      mods: [
        mod('dmg%', 20, 30, [
          [17, 0, 20, 30],
          [18, 0, 20, 30],
        ]),
      ],
      text: ['+20-30% Enhanced Damage'],
    },
  ],
};
const DATA: PlannerTextData = { ...TEXT_DATA, runewords: [RW] };
const MAGIC_EDGE = item({ q: 'magic', sockets: 2, socketed: ['r01', 'r01'], rw: { key: 'Runeword10', name: 'Edge', rolls: [25] } });

describe('a runeword in a magic item', () => {
  it('stores its saved stats at the rolls as the runeword stats', () => {
    const stash = plannedToStashItem(MAGIC_EDGE, DATA);
    expect(stash.runewordStats).toEqual([
      { id: 17, param: 0, value: 25 },
      { id: 18, param: 0, value: 25 },
    ]);
    expect(stash.stats).toEqual([]);
  });

  it('renders the runeword group, adds it into the damage and keeps the magic name', () => {
    const view = renderPlannedItem(MAGIC_EDGE, DATA);
    expect(view.runeword).toEqual({
      key: 'Runeword10',
      name: 'Edge',
      status: 'ok',
      lines: ['+25% Enhanced Damage'],
      mods: RW.rows[0].mods,
      rolls: [25],
      jewels: 0,
      codes: ['r01', 'r01'],
      runeNames: ['El Rune', 'El Rune'],
    });
    // 10-20 with +25% (runeword) +30% (two El runes)
    expect(view.base).toContain('One-Hand Damage: 15 to 31');
    expect(view.base).toContain('Required Level: 11');
    expect(view.name).toBe('Blade');
    expect(view.stats).toEqual([]);
  });

  it('marks the damage line modified when its Enhanced Damage comes only from the runeword', () => {
    // El runes without their weapon column: the +25% is the runeword's alone
    const [, helm, shield] = DATA.itemText.socketables.r01;
    const quiet: PlannerTextData = { ...DATA, itemText: { ...DATA.itemText, socketables: { r01: [[], helm, shield] } } };
    const view = renderPlannedItem(MAGIC_EDGE, quiet);
    expect(view.base[0]).toBe('One-Hand Damage: 12 to 25');
    expect(view.baseModified).toEqual([0]);
    expect(renderPlannedItem(item({ q: 'magic' }), quiet).baseModified).toEqual([]);
  });

  it('shows an outdated or unfit runeword without stats, and says when the data is not loaded', () => {
    const gone = renderPlannedItem({ ...MAGIC_EDGE, rw: { key: 'X', name: 'Gone', rolls: [] } }, DATA);
    expect(gone.runeword).toMatchObject({ name: 'Gone', status: 'outdated', lines: [] });
    expect(renderPlannedItem({ ...MAGIC_EDGE, socketed: ['r01'] }, DATA).runeword?.status).toBe('unfit');
    const unloaded = renderPlannedItem(MAGIC_EDGE, TEXT_DATA);
    expect(unloaded.runeword).toMatchObject({ status: 'unknown', lines: [] });
    expect(unloaded.notes).toContain("The runeword's stats are not loaded here.");
    expect(plannedToStashItem(MAGIC_EDGE, TEXT_DATA).runewordStats).toEqual([]);
    expect(renderPlannedItem(item(), DATA).runeword).toBeNull();
  });
});
